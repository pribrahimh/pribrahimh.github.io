/*
 * bank.ts - pure banking rules for Adal Bank.
 *
 * No React, no storage, no network. Every operation takes the current ledger
 * state and returns a new one (the input is never mutated), or throws a
 * BankError with a customer-facing message. Money is always integer pence.
 *
 * In production these rules run on the server (or at the banking provider).
 * The app's mock server uses them so the app behaves like the real thing.
 */

export const SORT_CODE = '40-12-76';
export const DAILY_PAYMENT_LIMIT = 1_000_000; // £10,000.00
export const MAX_SINGLE_AMOUNT = 2_500_000;   // £25,000.00
export const CURRENT_OVERDRAFT = 50_000;      // £500.00 arranged overdraft
export const MAX_ACCOUNTS_PER_USER = 6;
export const MAX_PAYEES = 50;

export const CATEGORIES = [
  'Income', 'Transfers', 'Bills', 'Groceries', 'Eating out',
  'Transport', 'Shopping', 'Entertainment', 'Savings', 'Other',
] as const;
export type Category = (typeof CATEGORIES)[number];

export type AccountType = 'current' | 'savings' | 'isa';

export interface Transaction {
  id: string;
  date: string; // ISO 8601
  description: string;
  amount: number; // signed pence
  balanceAfter: number;
  category: Category;
  counterparty: string;
  /** True when money left the customer's own accounts (counts towards the daily limit). */
  external?: boolean;
}

export interface Account {
  id: string;
  owner: string;
  type: AccountType;
  name: string;
  number: string;
  sortCode: string;
  balance: number;
  overdraft: number;
  rate: number; // AER %
  openedAt: string;
  closed: boolean;
  cardFrozen: boolean;
  txns: Transaction[]; // newest first
}

export interface Payee {
  id: string;
  name: string;
  sortCode: string;
  accountNumber: string;
}

export interface User {
  username: string;
  name: string;
  salt: string;
  hash: string;
  iterations: number;
  createdAt: string;
  lastLogin?: string;
  accountIds: string[];
  payees: Payee[];
  failedLogins: number;
  lockedUntil: string | null;
}

export interface LedgerState {
  version: 1;
  users: Record<string, User>;
  accounts: Record<string, Account>;
}

export interface Ctx {
  now: string;
  rng: () => number; // float in [0, 1)
}

export class BankError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BankError';
  }
}

/* ------------------------------------------------------------------ */
/* Money                                                               */
/* ------------------------------------------------------------------ */

/** Parses a typed amount like "12", "12.5", "£1,234.56" into pence. */
export function parseAmount(input: unknown): number {
  if (typeof input === 'number') input = String(input);
  if (typeof input !== 'string') throw new BankError('Enter an amount.');
  const cleaned = input.trim().replace(/^£/, '').replace(/,/g, '');
  if (cleaned === '') throw new BankError('Enter an amount.');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    throw new BankError('Enter an amount in pounds and pence, like 12.50.');
  }
  const [pounds, frac = ''] = cleaned.split('.');
  const pence = Number(pounds) * 100 + Number(frac.padEnd(2, '0'));
  if (!Number.isSafeInteger(pence)) throw new BankError('That amount is too large.');
  return toPence(pence);
}

/** Accepts integer pence or a typed string; enforces the same limits either way. */
export function toPence(amount: unknown): number {
  if (typeof amount === 'number' && Number.isInteger(amount)) {
    if (amount <= 0) throw new BankError('The amount must be more than £0.00.');
    if (amount > MAX_SINGLE_AMOUNT) {
      throw new BankError('The most you can move in one go is ' + formatMoney(MAX_SINGLE_AMOUNT) + '.');
    }
    return amount;
  }
  return parseAmount(amount);
}

/** Formats pence as "£1,234.56" or "-£12.00" (with sign: "+£12.00"). */
export function formatMoney(pence: number, { sign = false } = {}): string {
  const neg = pence < 0;
  const abs = Math.abs(pence);
  const pounds = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const p = String(abs % 100).padStart(2, '0');
  const prefix = neg ? '-' : sign && pence > 0 ? '+' : '';
  return prefix + '£' + pounds + '.' + p;
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

export function validateUsername(u: unknown): string {
  if (typeof u !== 'string' || !/^[a-z0-9_]{3,20}$/.test(u)) {
    throw new BankError('Username must be 3-20 characters: lowercase letters, numbers or _.');
  }
  return u;
}

export function validatePassword(p: unknown): string {
  if (typeof p !== 'string' || p.length < 10) {
    throw new BankError('Password must be at least 10 characters.');
  }
  if (p.length > 128) throw new BankError('Password must be 128 characters or fewer.');
  if (!/[a-zA-Z]/.test(p) || !/\d/.test(p)) {
    throw new BankError('Password must contain at least one letter and one number.');
  }
  return p;
}

export function validateName(n: unknown, what = 'Name'): string {
  const v = typeof n === 'string' ? n.trim().replace(/\s+/g, ' ') : '';
  if (v.length < 2 || v.length > 40) throw new BankError(what + ' must be 2-40 characters.');
  if (!/^[\p{L}\p{N} .,'&()-]+$/u.test(v)) {
    throw new BankError(what + " can only contain letters, numbers, spaces and . , ' & ( ) -");
  }
  return v;
}

export function normaliseSortCode(s: unknown): string {
  const digits = String(s ?? '').replace(/[\s-]/g, '');
  if (!/^\d{6}$/.test(digits)) throw new BankError('Sort code must be 6 digits, like 12-34-56.');
  return digits.slice(0, 2) + '-' + digits.slice(2, 4) + '-' + digits.slice(4);
}

export function normaliseAccountNumber(a: unknown): string {
  const digits = String(a ?? '').replace(/\s/g, '');
  if (!/^\d{8}$/.test(digits)) throw new BankError('Account number must be 8 digits.');
  return digits;
}

export function validateReference(r: unknown): string {
  const v = typeof r === 'string' ? r.trim() : '';
  if (v.length > 18) throw new BankError('Reference must be 18 characters or fewer.');
  if (v && !/^[A-Za-z0-9 ./&-]+$/.test(v)) {
    throw new BankError('Reference can only contain letters, numbers, spaces and . / & -');
  }
  return v;
}

/* ------------------------------------------------------------------ */
/* State helpers                                                       */
/* ------------------------------------------------------------------ */

export function emptyState(): LedgerState {
  return { version: 1, users: {}, accounts: {} };
}

function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v));
}

function randomDigits(rng: () => number, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += Math.floor(rng() * 10);
  return s;
}

function newId(rng: () => number, prefix: string): string {
  return prefix + '_' + randomDigits(rng, 12);
}

function uniqueAccountNumber(state: LedgerState, rng: () => number): string {
  for (let i = 0; i < 100; i++) {
    const n = String(1 + Math.floor(rng() * 9)) + randomDigits(rng, 7);
    if (!Object.values(state.accounts).some(a => a.number === n)) return n;
  }
  throw new BankError('Could not allocate an account number. Try again.');
}

export function getUser(state: LedgerState, username: string): User {
  const u = state.users[username];
  if (!u) throw new BankError('User not found.');
  return u;
}

export function userAccounts(state: LedgerState, username: string): Account[] {
  return getUser(state, username).accountIds.map(id => state.accounts[id]).filter(Boolean);
}

/** Returns the account only if this user owns it. Other users' accounts read as "not found". */
export function requireOwner(state: LedgerState, username: string, accountId: string, { allowClosed = false } = {}): Account {
  const acc = state.accounts[accountId];
  if (!acc || acc.owner !== username) throw new BankError('Account not found.');
  if (acc.closed && !allowClosed) throw new BankError('That account is closed.');
  return acc;
}

export function availableBalance(acc: Account): number {
  return acc.balance + (acc.overdraft || 0);
}

interface PostArgs {
  date: string;
  description: string;
  amount: number;
  category: Category;
  counterparty?: string;
  external?: boolean;
  rng: () => number;
}

function post(acc: Account, { date, description, amount, category, counterparty = '', external, rng }: PostArgs): Transaction {
  acc.balance += amount;
  const txn: Transaction = {
    id: newId(rng, 'txn'),
    date,
    description,
    amount,
    balanceAfter: acc.balance,
    category,
    counterparty,
  };
  if (external) txn.external = true;
  acc.txns.unshift(txn);
  return txn;
}

/** Total paid to other people today (moves between own accounts excluded). */
export function paidToday(state: LedgerState, username: string, now: string): number {
  const day = now.slice(0, 10);
  let total = 0;
  for (const acc of userAccounts(state, username)) {
    for (const t of acc.txns) {
      if (t.date.slice(0, 10) === day && t.amount < 0 && t.external) total += -t.amount;
    }
  }
  return total;
}

/* ------------------------------------------------------------------ */
/* Operations                                                          */
/* ------------------------------------------------------------------ */

const ACCOUNT_TYPES: Record<AccountType, { label: string; overdraft: number; rate: number }> = {
  current: { label: 'Current Account', overdraft: CURRENT_OVERDRAFT, rate: 0 },
  savings: { label: 'Easy Access Saver', overdraft: 0, rate: 3.75 },
  isa: { label: 'Cash ISA', overdraft: 0, rate: 4.1 },
};

export function accountTypeInfo(type: AccountType) {
  return ACCOUNT_TYPES[type];
}

function makeAccount(state: LedgerState, owner: string, type: AccountType, name: string | undefined, { now, rng }: Ctx): Account {
  const info = ACCOUNT_TYPES[type];
  if (!info) throw new BankError('Unknown account type.');
  const acc: Account = {
    id: newId(rng, 'acc'),
    owner,
    type,
    name: name || info.label,
    number: uniqueAccountNumber(state, rng),
    sortCode: SORT_CODE,
    balance: 0,
    overdraft: info.overdraft,
    rate: info.rate,
    openedAt: now,
    closed: false,
    cardFrozen: false,
    txns: [],
  };
  state.accounts[acc.id] = acc;
  return acc;
}

export interface NewUser {
  username: string;
  name: string;
  salt: string;
  hash: string;
  iterations: number;
}

/**
 * Registers a customer with a current account and a savings account.
 * The password is hashed by the caller; this module never sees it.
 * With seed: true, the current account gets a month of sample activity.
 */
export function registerUser(state: LedgerState, nu: NewUser, ctx: Ctx & { seed?: boolean }): LedgerState {
  validateUsername(nu.username);
  const fullName = validateName(nu.name, 'Full name');
  if (state.users[nu.username]) throw new BankError('That username is already taken.');
  const s = clone(state);
  s.users[nu.username] = {
    username: nu.username,
    name: fullName,
    salt: nu.salt,
    hash: nu.hash,
    iterations: nu.iterations,
    createdAt: ctx.now,
    accountIds: [],
    payees: [],
    failedLogins: 0,
    lockedUntil: null,
  };
  const current = makeAccount(s, nu.username, 'current', undefined, ctx);
  const savings = makeAccount(s, nu.username, 'savings', undefined, ctx);
  s.users[nu.username].accountIds.push(current.id, savings.id);
  if (ctx.seed) seedActivity(current, savings, ctx);
  return s;
}

/** A month of sample activity with fixed amounts, so balances are predictable. */
function seedActivity(current: Account, savings: Account, { now, rng }: Ctx) {
  const base = new Date(now);
  const day = (n: number, h = 10) => {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() - n);
    d.setUTCHours(h, 0, 0, 0);
    return d.toISOString();
  };
  const items: [number, string, number, Category][] = [
    [29, 'Opening deposit', 150_000, 'Income'],
    [28, 'ACME LTD SALARY', 245_000, 'Income'],
    [27, 'Northside Lettings - rent', -95_000, 'Bills'],
    [26, 'Scottish Power', -6_400, 'Bills'],
    [24, 'Tesco Stores', -4_723, 'Groceries'],
    [22, 'Lothian Buses', -2_000, 'Transport'],
    [21, 'Spotify', -1_199, 'Entertainment'],
    [19, 'Aldi', -3_187, 'Groceries'],
    [17, 'Corner Cafe', -1_450, 'Eating out'],
    [15, 'Amazon Marketplace', -2_899, 'Shopping'],
    [13, 'Vodafone', -1_800, 'Bills'],
    [11, "Sainsbury's", -5_212, 'Groceries'],
    [9, 'ScotRail', -2_460, 'Transport'],
    [7, 'Deliveroo', -2_335, 'Eating out'],
    [5, 'Cineworld', -1_290, 'Entertainment'],
    [3, 'Lidl', -2_718, 'Groceries'],
    [1, 'Uniqlo', -3_990, 'Shopping'],
  ];
  for (const [n, description, amount, category] of items) {
    post(current, { date: day(n), description, amount, category, rng });
  }
  const date = day(20, 9);
  post(current, { date, description: 'To ' + savings.name, amount: -50_000, category: 'Savings', rng });
  post(savings, { date, description: 'From ' + current.name, amount: 50_000, category: 'Savings', rng });
  for (const acc of [current, savings]) {
    acc.txns.sort((a, b) => b.date.localeCompare(a.date));
    let bal = 0;
    for (let i = acc.txns.length - 1; i >= 0; i--) {
      bal += acc.txns[i].amount;
      acc.txns[i].balanceAfter = bal;
    }
    acc.balance = bal;
  }
}

export function openAccount(state: LedgerState, username: string, { type, name }: { type: AccountType; name?: string }, ctx: Ctx) {
  const user = getUser(state, username);
  if (type !== 'savings' && type !== 'isa') throw new BankError('You can open a savings account or a Cash ISA.');
  const open = userAccounts(state, username).filter(a => !a.closed);
  if (type === 'isa' && open.some(a => a.type === 'isa')) throw new BankError('You can only hold one Cash ISA.');
  if (open.length >= MAX_ACCOUNTS_PER_USER) {
    throw new BankError('You can have at most ' + MAX_ACCOUNTS_PER_USER + ' open accounts.');
  }
  const accName = name && name.trim() ? validateName(name, 'Account name') : undefined;
  const s = clone(state);
  const acc = makeAccount(s, user.username, type, accName, ctx);
  s.users[username].accountIds.push(acc.id);
  return { state: s, account: acc };
}

export function renameAccount(state: LedgerState, username: string, accountId: string, name: string): LedgerState {
  requireOwner(state, username, accountId);
  const v = validateName(name, 'Account name');
  const s = clone(state);
  s.accounts[accountId].name = v;
  return s;
}

export function closeAccount(state: LedgerState, username: string, accountId: string): LedgerState {
  const acc = requireOwner(state, username, accountId);
  if (acc.type === 'current') throw new BankError("Your current account can't be closed in the app.");
  if (acc.balance !== 0) throw new BankError('Move the balance out before closing this account.');
  const s = clone(state);
  s.accounts[accountId].closed = true;
  return s;
}

export function setCardFrozen(state: LedgerState, username: string, accountId: string, frozen: boolean): LedgerState {
  const acc = requireOwner(state, username, accountId);
  if (acc.type !== 'current') throw new BankError('Only current accounts have a card.');
  const s = clone(state);
  s.accounts[accountId].cardFrozen = frozen;
  return s;
}

export interface TransferInput {
  fromId: string;
  toId?: string;
  toNumber?: string;
  amount: number | string;
  reference?: string;
}

/**
 * Moves money between two Adal Bank accounts: one of the customer's own
 * (toId) or another customer's, found by account number (toNumber).
 */
export function transfer(state: LedgerState, username: string, input: TransferInput, ctx: Ctx) {
  const from = requireOwner(state, username, input.fromId);
  const pence = toPence(input.amount);
  const ref = validateReference(input.reference);

  let to: Account | undefined;
  if (input.toId) {
    to = requireOwner(state, username, input.toId);
  } else {
    const num = normaliseAccountNumber(input.toNumber);
    to = Object.values(state.accounts).find(a => a.number === num && !a.closed);
    if (!to) throw new BankError('No open Adal Bank account has that number.');
  }
  if (to.id === from.id) throw new BankError('Choose two different accounts.');
  if (pence > availableBalance(from)) throw new BankError('Not enough money in ' + from.name + '.');

  const external = to.owner !== username;
  if (external && paidToday(state, username, ctx.now) + pence > DAILY_PAYMENT_LIMIT) {
    throw new BankError('This would take you over your daily payment limit of ' + formatMoney(DAILY_PAYMENT_LIMIT) + '.');
  }

  const s = clone(state);
  const sFrom = s.accounts[from.id];
  const sTo = s.accounts[to.id];
  const fromName = external ? s.users[username].name : sFrom.name;
  const toName = external ? s.users[to.owner].name : sTo.name;
  const debit = post(sFrom, {
    date: ctx.now, amount: -pence, rng: ctx.rng, external,
    category: external ? 'Transfers' : 'Savings',
    description: 'To ' + toName + (ref ? ' - ' + ref : ''),
    counterparty: sTo.sortCode + ' ' + sTo.number,
  });
  post(sTo, {
    date: ctx.now, amount: pence, rng: ctx.rng,
    category: external ? 'Income' : 'Savings',
    description: 'From ' + fromName + (ref ? ' - ' + ref : ''),
    counterparty: sFrom.sortCode + ' ' + sFrom.number,
  });
  return { state: s, txn: debit };
}

export function addPayee(state: LedgerState, username: string, input: { name: string; sortCode: string; accountNumber: string }, { rng }: Pick<Ctx, 'rng'>) {
  const user = getUser(state, username);
  const p: Payee = {
    id: newId(rng, 'pay'),
    name: validateName(input.name, 'Payee name'),
    sortCode: normaliseSortCode(input.sortCode),
    accountNumber: normaliseAccountNumber(input.accountNumber),
  };
  if (user.payees.some(x => x.sortCode === p.sortCode && x.accountNumber === p.accountNumber)) {
    throw new BankError('You already have a payee with those details.');
  }
  if (user.payees.length >= MAX_PAYEES) throw new BankError('You can save up to ' + MAX_PAYEES + ' payees.');
  const s = clone(state);
  s.users[username].payees.push(p);
  return { state: s, payee: p };
}

export function removePayee(state: LedgerState, username: string, payeeId: string): LedgerState {
  const user = getUser(state, username);
  if (!user.payees.some(p => p.id === payeeId)) throw new BankError('Payee not found.');
  const s = clone(state);
  s.users[username].payees = s.users[username].payees.filter(p => p.id !== payeeId);
  return s;
}

export interface PayInput {
  fromId: string;
  payeeId: string;
  amount: number | string;
  reference?: string;
  category?: Category;
}

/**
 * Pays a saved payee. An Adal Bank sort code lands the money in that
 * customer's account; anything else leaves the bank (simulated Faster Payment).
 */
export function payPayee(state: LedgerState, username: string, input: PayInput, ctx: Ctx) {
  const user = getUser(state, username);
  const payee = user.payees.find(p => p.id === input.payeeId);
  if (!payee) throw new BankError('Payee not found.');
  const category = input.category ?? 'Bills';
  if (!CATEGORIES.includes(category)) throw new BankError('Unknown category.');

  if (payee.sortCode === SORT_CODE) {
    return transfer(state, username, { fromId: input.fromId, toNumber: payee.accountNumber, amount: input.amount, reference: input.reference }, ctx);
  }

  const from = requireOwner(state, username, input.fromId);
  const pence = toPence(input.amount);
  const ref = validateReference(input.reference);
  if (pence > availableBalance(from)) throw new BankError('Not enough money in ' + from.name + '.');
  if (paidToday(state, username, ctx.now) + pence > DAILY_PAYMENT_LIMIT) {
    throw new BankError('This would take you over your daily payment limit of ' + formatMoney(DAILY_PAYMENT_LIMIT) + '.');
  }
  const s = clone(state);
  const txn = post(s.accounts[from.id], {
    date: ctx.now, amount: -pence, rng: ctx.rng, category, external: true,
    description: payee.name + (ref ? ' - ' + ref : ''),
    counterparty: payee.sortCode + ' ' + payee.accountNumber,
  });
  return { state: s, txn };
}

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

export function totalBalance(accounts: { balance: number; closed: boolean }[]): number {
  return accounts.filter(a => !a.closed).reduce((sum, a) => sum + a.balance, 0);
}

/** Spending by category (positive pence) over the last `days` days. Savings moves don't count. */
export function spendingByCategory(accounts: { txns: Transaction[] }[], now: string, days = 30) {
  const since = new Date(new Date(now).getTime() - days * 86_400_000).toISOString();
  const totals: Partial<Record<Category, number>> = {};
  for (const acc of accounts) {
    for (const t of acc.txns) {
      if (t.date < since || t.amount >= 0 || t.category === 'Savings') continue;
      totals[t.category] = (totals[t.category] || 0) - t.amount;
    }
  }
  return (Object.entries(totals) as [Category, number][])
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}

/** Money in and out over the last `days` days, ignoring moves between own accounts. */
export function cashflow(accounts: { txns: Transaction[] }[], now: string, days = 30) {
  const since = new Date(new Date(now).getTime() - days * 86_400_000).toISOString();
  let moneyIn = 0;
  let moneyOut = 0;
  for (const acc of accounts) {
    for (const t of acc.txns) {
      if (t.date < since || t.category === 'Savings') continue;
      if (t.amount > 0) moneyIn += t.amount;
      else moneyOut -= t.amount;
    }
  }
  return { moneyIn, moneyOut };
}

export interface TxnFilter {
  query?: string;
  direction?: 'all' | 'in' | 'out';
  category?: Category | '';
}

export function filterTransactions(txns: Transaction[], { query = '', direction = 'all', category = '' }: TxnFilter = {}) {
  const q = query.trim().toLowerCase();
  return txns.filter(t => {
    if (direction === 'in' && t.amount < 0) return false;
    if (direction === 'out' && t.amount > 0) return false;
    if (category && t.category !== category) return false;
    if (q && !(t.description.toLowerCase().includes(q) || t.category.toLowerCase().includes(q))) return false;
    return true;
  });
}

/** CSV statement. Text cells are quoted and formula-leading characters neutralised. */
export function toCSV(acc: { txns: Transaction[] }): string {
  const text = (v: string) => {
    let s = v;
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const num = (p: number) => (p / 100).toFixed(2);
  const rows = ['Date,Description,Category,Amount,Balance'];
  for (const t of acc.txns) {
    rows.push([text(t.date.slice(0, 10)), text(t.description), text(t.category), num(t.amount), num(t.balanceAfter)].join(','));
  }
  return rows.join('\r\n') + '\r\n';
}
