/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

import { MockBankServer, LOCKOUT_MS } from '../src/api/mockServer.ts';
import { ApiError, AuthError } from '../src/api/types.ts';

function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: async (k: string) => m.get(k) ?? null,
    setItem: async (k: string, v: string) => void m.set(k, v),
    removeItem: async (k: string) => void m.delete(k),
    raw: m,
  };
}

function server(clock = { t: Date.parse('2026-06-15T12:00:00Z') }) {
  const storage = memoryStorage();
  const api = new MockBankServer({
    storage,
    randomBytes: n => new Uint8Array(randomBytes(n)),
    now: () => new Date(clock.t),
    latencyMs: 0,
    iterations: 1000,
  });
  return { api, storage, clock };
}

const ALICE = { username: 'alice', name: 'Alice Smith', password: 'correct-horse-1' };

test('register, then sign in and read accounts', async () => {
  const { api, storage } = server();
  const s1 = await api.register(ALICE);
  assert.match(s1.token, /^[0-9a-f]{64}$/);
  const profile = await api.getProfile(s1.token);
  assert.equal(profile.name, 'Alice Smith');
  const accounts = await api.getAccounts(s1.token);
  assert.equal(accounts.length, 2);
  assert.equal(accounts[0].available, accounts[0].balance + 50_000);

  // Plain password is never stored.
  assert.ok(![...storage.raw.values()].some(v => v.includes(ALICE.password)));

  const s2 = await api.login({ username: 'ALICE ', password: ALICE.password });
  assert.notEqual(s2.token, s1.token);
  await assert.rejects(api.register(ALICE), /taken/);
});

test('register rejects weak or username-containing passwords', async () => {
  const { api } = server();
  await assert.rejects(api.register({ ...ALICE, password: 'short' }), ApiError);
  await assert.rejects(api.register({ ...ALICE, password: 'alice12345678' }), /username/);
});

test('wrong password and unknown user give the same message; lockout after 5', async () => {
  const { api, clock } = server();
  await api.register(ALICE);
  const e1 = await api.login({ username: 'nobody', password: 'x' }).catch(e => e);
  const e2 = await api.login({ username: 'alice', password: 'wrong' }).catch(e => e);
  assert.equal(e1.message, e2.message);
  for (let i = 0; i < 4; i++) await api.login({ username: 'alice', password: 'wrong' }).catch(() => {});
  // Now locked: even the right password is refused.
  await assert.rejects(api.login({ username: 'alice', password: ALICE.password }), /Too many failed attempts/);
  clock.t += LOCKOUT_MS + 1000;
  await api.login({ username: 'alice', password: ALICE.password });
});

test('sessions expire, slide on use, and end on logout', async () => {
  const { api, clock } = server();
  const { token } = await api.register(ALICE);
  clock.t += 20 * 60 * 1000;
  await api.getAccounts(token); // slides expiry
  clock.t += 20 * 60 * 1000;
  await api.getAccounts(token);
  clock.t += 31 * 60 * 1000;
  await assert.rejects(api.getAccounts(token), AuthError);

  const s = await api.login({ username: 'alice', password: ALICE.password });
  await api.logout(s.token);
  await assert.rejects(api.getProfile(s.token), AuthError);
  await assert.rejects(api.getProfile('not-a-token'), AuthError);
});

test('idempotency key prevents double payment', async () => {
  const { api } = server();
  const { token } = await api.register(ALICE);
  const [cur, sav] = await api.getAccounts(token);
  const req = { fromId: cur.id, toId: sav.id, amount: 1000, idempotencyKey: 'key-0123456789abcdef' };
  const [t1, t2] = await Promise.all([api.transfer(token, req), api.transfer(token, req)]);
  assert.equal(t1.id, t2.id);
  const after = await api.getAccount(token, cur.id);
  assert.equal(after.balance, cur.balance - 1000);
  await assert.rejects(api.transfer(token, { ...req, idempotencyKey: 'short' }), /idempotency/);
});

test("customers can't see or touch each other's accounts", async () => {
  const { api } = server();
  const a = await api.register(ALICE);
  const b = await api.register({ username: 'bob', name: 'Bob Jones', password: 'another-pass-2' });
  const [aCur] = await api.getAccounts(a.token);
  const [bCur] = await api.getAccounts(b.token);
  await assert.rejects(api.getTransactions(b.token, aCur.id), /Account not found/);
  await assert.rejects(api.getAccount(b.token, aCur.id), /Account not found/);
  await assert.rejects(api.setCardFrozen(b.token, aCur.id, true), /Account not found/);
  await assert.rejects(
    api.transfer(b.token, { fromId: aCur.id, toId: bCur.id, amount: 1, idempotencyKey: 'k-0123456789abcdef' }),
    /Account not found/,
  );
  // Paying Bob by account number works.
  await api.transfer(a.token, { fromId: aCur.id, toNumber: bCur.number, amount: 4200, idempotencyKey: 'k-aaaaaaaaaaaaaaaa' });
  const bTx = await api.getTransactions(b.token, bCur.id);
  assert.equal(bTx[0].amount, 4200);
  const limits = await api.getLimits(a.token);
  assert.equal(limits.paidToday, 4200);
});

test('changing password signs out other sessions', async () => {
  const { api } = server();
  const s1 = await api.register(ALICE);
  const s2 = await api.login({ username: 'alice', password: ALICE.password });
  await assert.rejects(api.changePassword(s1.token, { current: 'wrong', next: 'new-password-9' }), /incorrect/);
  await api.changePassword(s1.token, { current: ALICE.password, next: 'new-password-9' });
  await api.getProfile(s1.token);
  await assert.rejects(api.getProfile(s2.token), AuthError);
  await assert.rejects(api.login({ username: 'alice', password: ALICE.password }), /incorrect/);
  await api.login({ username: 'alice', password: 'new-password-9' });
});

test('payees and accounts round-trip through the server', async () => {
  const { api } = server();
  const { token } = await api.register(ALICE);
  const p = await api.addPayee(token, { name: 'Gym Co', sortCode: '112233', accountNumber: '12345678' });
  assert.equal((await api.getPayees(token)).length, 1);
  const [cur] = await api.getAccounts(token);
  const txn = await api.payPayee(token, { fromId: cur.id, payeeId: p.id, amount: 3500, category: 'Entertainment', idempotencyKey: 'k-bbbbbbbbbbbbbbbb' });
  assert.equal(txn.amount, -3500);
  await api.removePayee(token, p.id);
  assert.equal((await api.getPayees(token)).length, 0);

  const isa = await api.openAccount(token, { type: 'isa', name: 'Rainy day' });
  assert.equal(isa.name, 'Rainy day');
  await api.closeAccount(token, isa.id);
  assert.equal((await api.getAccounts(token)).length, 2);
});
