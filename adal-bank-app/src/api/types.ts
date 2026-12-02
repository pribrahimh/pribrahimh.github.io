/*
 * types.ts - the contract between the app and the Adal Bank backend.
 *
 * The app talks only to this interface. Today MockBankServer implements it on
 * the device; when the real backend (or a Banking-as-a-Service provider
 * behind it) exists, HttpBankApi implements it over HTTPS and nothing in the
 * screens changes.
 */

import type { AccountType, Category, Payee, Transaction } from '../core/bank.ts';

export type { AccountType, Category, Payee, Transaction };

/** Account as the app sees it. Never includes other customers' data. */
export interface AccountView {
  id: string;
  type: AccountType;
  name: string;
  number: string;
  sortCode: string;
  balance: number;
  available: number;
  overdraft: number;
  rate: number;
  openedAt: string;
  closed: boolean;
  cardFrozen: boolean;
}

export interface Profile {
  username: string;
  name: string;
  createdAt: string;
  lastLogin?: string;
}

export interface Session {
  token: string;
  expiresAt: string;
}

export interface Limits {
  dailyPaymentLimit: number;
  paidToday: number;
  maxSingleAmount: number;
}

export interface BankApi {
  // auth
  register(input: { username: string; name: string; password: string }): Promise<Session>;
  login(input: { username: string; password: string }): Promise<Session>;
  logout(token: string): Promise<void>;
  changePassword(token: string, input: { current: string; next: string }): Promise<void>;

  // reads
  getProfile(token: string): Promise<Profile>;
  getAccounts(token: string): Promise<AccountView[]>;
  getAccount(token: string, accountId: string): Promise<AccountView>;
  getTransactions(token: string, accountId: string): Promise<Transaction[]>;
  getPayees(token: string): Promise<Payee[]>;
  getLimits(token: string): Promise<Limits>;

  // writes. Every money movement carries a client-generated idempotency key
  // so a retried request after a dropped connection can't pay twice.
  transfer(token: string, input: { fromId: string; toId?: string; toNumber?: string; amount: number; reference?: string; idempotencyKey: string }): Promise<Transaction>;
  payPayee(token: string, input: { fromId: string; payeeId: string; amount: number; reference?: string; category?: Category; idempotencyKey: string }): Promise<Transaction>;
  addPayee(token: string, input: { name: string; sortCode: string; accountNumber: string }): Promise<Payee>;
  removePayee(token: string, payeeId: string): Promise<void>;
  openAccount(token: string, input: { type: AccountType; name?: string }): Promise<AccountView>;
  renameAccount(token: string, accountId: string, name: string): Promise<void>;
  closeAccount(token: string, accountId: string): Promise<void>;
  setCardFrozen(token: string, accountId: string, frozen: boolean): Promise<void>;
}

/** Error the UI can show as-is. */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Thrown when the session has expired or been revoked: the app returns to sign-in. */
export class AuthError extends ApiError {
  constructor(message = 'Your session has ended. Please sign in again.') {
    super(message, 401);
    this.name = 'AuthError';
  }
}
