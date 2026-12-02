/*
 * mockServer.ts - an in-app stand-in for the Adal Bank backend.
 *
 * It behaves like a server: opaque session tokens, hashed passwords, account
 * lockout, ownership checks on every request, idempotent payments, and a
 * little artificial latency. Its "database" is a JSON blob in key-value
 * storage on the device. It holds no real money and talks to no network.
 *
 * Swap it for HttpBankApi (see ./index.ts) once the real backend exists.
 */

import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

import * as bank from '../core/bank.ts';
import { ApiError, AuthError } from './types.ts';
import type { AccountView, BankApi, Limits, Profile, Session } from './types.ts';

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface MockServerOptions {
  storage: KeyValueStorage;
  randomBytes: (n: number) => Uint8Array;
  now?: () => Date;
  latencyMs?: number;
  /** PBKDF2 rounds. Kept modest because this runs in JS on the phone; the real server should use Argon2id. */
  iterations?: number;
  sessionTtlMs?: number;
  /** Seed new customers with a month of sample activity. */
  seedNewUsers?: boolean;
}

interface DB {
  ledger: bank.LedgerState;
  sessions: Record<string, { username: string; expiresAt: string }>;
  idempotency: Record<string, bank.Transaction>;
}

const DB_KEY = 'adal-bank:mock-db:v1';
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MS = 15 * 60 * 1000;
const GENERIC_LOGIN_ERROR = 'Username or password is incorrect.';

const toHex = (b: Uint8Array) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => new Uint8Array((h.match(/../g) ?? []).map(x => parseInt(x, 16)));

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function toView(a: bank.Account): AccountView {
  return {
    id: a.id,
    type: a.type,
    name: a.name,
    number: a.number,
    sortCode: a.sortCode,
    balance: a.balance,
    available: bank.availableBalance(a),
    overdraft: a.overdraft,
    rate: a.rate,
    openedAt: a.openedAt,
    closed: a.closed,
    cardFrozen: a.cardFrozen,
  };
}

export class MockBankServer implements BankApi {
  private opts: Required<MockServerOptions>;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: MockServerOptions) {
    this.opts = {
      now: () => new Date(),
      latencyMs: 250,
      iterations: 60_000,
      sessionTtlMs: 30 * 60 * 1000,
      seedNewUsers: true,
      ...options,
    };
  }

  /* ---------------- plumbing ---------------- */

  private rng = () => {
    const b = this.opts.randomBytes(4);
    return (((b[0] << 24) >>> 0) + (b[1] << 16) + (b[2] << 8) + b[3]) / 4294967296;
  };

  private ctx(): bank.Ctx {
    return { now: this.opts.now().toISOString(), rng: this.rng };
  }

  private async load(): Promise<DB> {
    const raw = await this.opts.storage.getItem(DB_KEY);
    if (raw) {
      try {
        const db = JSON.parse(raw) as DB;
        if (db?.ledger?.version === 1) return db;
      } catch {
        /* corrupted: start fresh */
      }
    }
    return { ledger: bank.emptyState(), sessions: {}, idempotency: {} };
  }

  private async save(db: DB) {
    await this.opts.storage.setItem(DB_KEY, JSON.stringify(db));
  }

  /** Runs requests one at a time (like a DB transaction) and maps errors to ApiError. */
  private run<T>(fn: (db: DB) => Promise<T> | T): Promise<T> {
    const job = this.queue.then(async () => {
      if (this.opts.latencyMs) await new Promise(r => setTimeout(r, this.opts.latencyMs));
      const db = await this.load();
      try {
        return await fn(db);
      } catch (e) {
        if (e instanceof bank.BankError) throw new ApiError(e.message, 400);
        throw e;
      }
    });
    this.queue = job.catch(() => undefined);
    return job;
  }

  private auth(db: DB, token: string): string {
    const s = token ? db.sessions[token] : undefined;
    if (!s || Date.parse(s.expiresAt) <= this.opts.now().getTime() || !db.ledger.users[s.username]) {
      throw new AuthError();
    }
    // Sliding expiry.
    s.expiresAt = new Date(this.opts.now().getTime() + this.opts.sessionTtlMs).toISOString();
    return s.username;
  }

  private newSession(db: DB, username: string): Session {
    const token = toHex(this.opts.randomBytes(32));
    const expiresAt = new Date(this.opts.now().getTime() + this.opts.sessionTtlMs).toISOString();
    // Drop this user's expired sessions while we're here.
    const nowMs = this.opts.now().getTime();
    for (const [t, s] of Object.entries(db.sessions)) {
      if (Date.parse(s.expiresAt) <= nowMs) delete db.sessions[t];
    }
    db.sessions[token] = { username, expiresAt };
    return { token, expiresAt };
  }

  private async hash(password: string, saltHex?: string, iterations = this.opts.iterations) {
    const salt = saltHex ? fromHex(saltHex) : this.opts.randomBytes(16);
    const key = await pbkdf2Async(sha256, password, salt, { c: iterations, dkLen: 32 });
    return { salt: toHex(salt), hash: toHex(key), iterations };
  }

  /* ---------------- auth ---------------- */

  register(input: { username: string; name: string; password: string }) {
    return this.run(async db => {
      const username = String(input.username ?? '').trim().toLowerCase();
      bank.validateUsername(username);
      bank.validateName(input.name, 'Full name');
      bank.validatePassword(input.password);
      if (input.password.toLowerCase().includes(username)) {
        throw new ApiError('Your password must not contain your username.');
      }
      if (db.ledger.users[username]) throw new ApiError('That username is already taken.', 409);
      const creds = await this.hash(input.password);
      db.ledger = bank.registerUser(db.ledger, { username, name: input.name, ...creds }, { ...this.ctx(), seed: this.opts.seedNewUsers });
      db.ledger.users[username].lastLogin = this.opts.now().toISOString();
      const session = this.newSession(db, username);
      await this.save(db);
      return session;
    });
  }

  login(input: { username: string; password: string }) {
    return this.run(async db => {
      const username = String(input.username ?? '').trim().toLowerCase();
      const password = String(input.password ?? '');
      const user = db.ledger.users[username];
      if (!user) {
        await this.hash(password, '00'.repeat(16)); // same work either way: don't reveal which usernames exist
        throw new ApiError(GENERIC_LOGIN_ERROR, 401);
      }
      const nowMs = this.opts.now().getTime();
      if (user.lockedUntil && nowMs < Date.parse(user.lockedUntil)) {
        const mins = Math.ceil((Date.parse(user.lockedUntil) - nowMs) / 60000);
        throw new ApiError(`Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, 429);
      }
      const { hash } = await this.hash(password, user.salt, user.iterations);
      if (!constantTimeEqual(hash, user.hash)) {
        user.failedLogins = (user.failedLogins || 0) + 1;
        if (user.failedLogins >= MAX_FAILED_LOGINS) {
          user.failedLogins = 0;
          user.lockedUntil = new Date(nowMs + LOCKOUT_MS).toISOString();
        }
        await this.save(db);
        throw new ApiError(GENERIC_LOGIN_ERROR, 401);
      }
      user.failedLogins = 0;
      user.lockedUntil = null;
      user.lastLogin = this.opts.now().toISOString();
      const session = this.newSession(db, username);
      await this.save(db);
      return session;
    });
  }

  logout(token: string) {
    return this.run(async db => {
      delete db.sessions[token];
      await this.save(db);
    });
  }

  changePassword(token: string, input: { current: string; next: string }) {
    return this.run(async db => {
      const username = this.auth(db, token);
      const user = db.ledger.users[username];
      const { hash } = await this.hash(String(input.current ?? ''), user.salt, user.iterations);
      if (!constantTimeEqual(hash, user.hash)) throw new ApiError('Your current password is incorrect.');
      bank.validatePassword(input.next);
      if (input.next === input.current) throw new ApiError("Choose a password you haven't just used.");
      if (input.next.toLowerCase().includes(username)) throw new ApiError('Your password must not contain your username.');
      Object.assign(user, await this.hash(input.next));
      // Sign out every other device.
      for (const [t, s] of Object.entries(db.sessions)) {
        if (s.username === username && t !== token) delete db.sessions[t];
      }
      await this.save(db);
    });
  }

  /* ---------------- reads ---------------- */

  getProfile(token: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      await this.save(db);
      const u = db.ledger.users[username];
      const p: Profile = { username: u.username, name: u.name, createdAt: u.createdAt, lastLogin: u.lastLogin };
      return p;
    });
  }

  getAccounts(token: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      await this.save(db);
      return bank.userAccounts(db.ledger, username).filter(a => !a.closed).map(toView);
    });
  }

  getAccount(token: string, accountId: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      return toView(bank.requireOwner(db.ledger, username, accountId, { allowClosed: true }));
    });
  }

  getTransactions(token: string, accountId: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      return bank.requireOwner(db.ledger, username, accountId, { allowClosed: true }).txns;
    });
  }

  getPayees(token: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      return db.ledger.users[username].payees;
    });
  }

  getLimits(token: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      const l: Limits = {
        dailyPaymentLimit: bank.DAILY_PAYMENT_LIMIT,
        paidToday: bank.paidToday(db.ledger, username, this.opts.now().toISOString()),
        maxSingleAmount: bank.MAX_SINGLE_AMOUNT,
      };
      return l;
    });
  }

  /* ---------------- writes ---------------- */

  private idempotent(db: DB, username: string, key: string, op: () => { state: bank.LedgerState; txn: bank.Transaction }) {
    if (!key || key.length < 16) throw new ApiError('Missing idempotency key.');
    const k = username + ':' + key;
    if (db.idempotency[k]) return db.idempotency[k];
    const { state, txn } = op();
    db.ledger = state;
    db.idempotency[k] = txn;
    return txn;
  }

  transfer(token: string, input: Parameters<BankApi['transfer']>[1]) {
    return this.run(async db => {
      const username = this.auth(db, token);
      const txn = this.idempotent(db, username, input.idempotencyKey, () =>
        bank.transfer(db.ledger, username, input, this.ctx()));
      await this.save(db);
      return txn;
    });
  }

  payPayee(token: string, input: Parameters<BankApi['payPayee']>[1]) {
    return this.run(async db => {
      const username = this.auth(db, token);
      const txn = this.idempotent(db, username, input.idempotencyKey, () =>
        bank.payPayee(db.ledger, username, input, this.ctx()));
      await this.save(db);
      return txn;
    });
  }

  addPayee(token: string, input: { name: string; sortCode: string; accountNumber: string }) {
    return this.run(async db => {
      const username = this.auth(db, token);
      const { state, payee } = bank.addPayee(db.ledger, username, input, this.ctx());
      db.ledger = state;
      await this.save(db);
      return payee;
    });
  }

  removePayee(token: string, payeeId: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      db.ledger = bank.removePayee(db.ledger, username, payeeId);
      await this.save(db);
    });
  }

  openAccount(token: string, input: { type: bank.AccountType; name?: string }) {
    return this.run(async db => {
      const username = this.auth(db, token);
      const { state, account } = bank.openAccount(db.ledger, username, input, this.ctx());
      db.ledger = state;
      await this.save(db);
      return toView(account);
    });
  }

  renameAccount(token: string, accountId: string, name: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      db.ledger = bank.renameAccount(db.ledger, username, accountId, name);
      await this.save(db);
    });
  }

  closeAccount(token: string, accountId: string) {
    return this.run(async db => {
      const username = this.auth(db, token);
      db.ledger = bank.closeAccount(db.ledger, username, accountId);
      await this.save(db);
    });
  }

  setCardFrozen(token: string, accountId: string, frozen: boolean) {
    return this.run(async db => {
      const username = this.auth(db, token);
      db.ledger = bank.setCardFrozen(db.ledger, username, accountId, frozen);
      await this.save(db);
    });
  }

  /** Development helper: wipes the mock database on this device. */
  async reset() {
    await this.opts.storage.removeItem(DB_KEY);
  }
}
