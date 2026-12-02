/*
 * httpApi.ts - BankApi over HTTPS, for when the real Adal Bank backend exists.
 *
 * Expected REST shape (JSON bodies, bearer token, errors as {"message": "..."}):
 *
 *   POST   /v1/auth/register              {username, name, password} -> Session
 *   POST   /v1/auth/login                 {username, password}       -> Session
 *   POST   /v1/auth/logout
 *   POST   /v1/auth/password              {current, next}
 *   GET    /v1/me                                                     -> Profile
 *   GET    /v1/me/limits                                              -> Limits
 *   GET    /v1/accounts                                               -> AccountView[]
 *   POST   /v1/accounts                   {type, name?}              -> AccountView
 *   GET    /v1/accounts/:id                                           -> AccountView
 *   PATCH  /v1/accounts/:id               {name}
 *   DELETE /v1/accounts/:id
 *   PUT    /v1/accounts/:id/card          {frozen}
 *   GET    /v1/accounts/:id/transactions                              -> Transaction[]
 *   GET    /v1/payees                                                 -> Payee[]
 *   POST   /v1/payees                     {name, sortCode, accountNumber} -> Payee
 *   DELETE /v1/payees/:id
 *   POST   /v1/transfers                  (Idempotency-Key header)   -> Transaction
 *   POST   /v1/payments                   (Idempotency-Key header)   -> Transaction
 */

import { ApiError, AuthError } from './types.ts';
import type { BankApi } from './types.ts';

export class HttpBankApi implements BankApi {
  constructor(private baseUrl: string, private timeoutMs = 15_000) {
    if (!/^https:\/\//.test(baseUrl)) throw new Error('The API URL must use https://');
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async req<T>(method: string, path: string, token?: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    let res: Response;
    try {
      res = await fetch(this.baseUrl + path, {
        method,
        signal: ctrl.signal,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError("Can't reach Adal Bank. Check your connection and try again.", 0);
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 401) throw new AuthError();
    const text = await res.text();
    const data = text ? JSON.parse(text) : undefined;
    if (!res.ok) throw new ApiError(data?.message || 'Something went wrong. Please try again.', res.status);
    return data as T;
  }

  register(i: { username: string; name: string; password: string }) { return this.req<any>('POST', '/v1/auth/register', undefined, i); }
  login(i: { username: string; password: string }) { return this.req<any>('POST', '/v1/auth/login', undefined, i); }
  logout(t: string) { return this.req<void>('POST', '/v1/auth/logout', t); }
  changePassword(t: string, i: { current: string; next: string }) { return this.req<void>('POST', '/v1/auth/password', t, i); }

  getProfile(t: string) { return this.req<any>('GET', '/v1/me', t); }
  getLimits(t: string) { return this.req<any>('GET', '/v1/me/limits', t); }
  getAccounts(t: string) { return this.req<any>('GET', '/v1/accounts', t); }
  getAccount(t: string, id: string) { return this.req<any>('GET', '/v1/accounts/' + encodeURIComponent(id), t); }
  getTransactions(t: string, id: string) { return this.req<any>('GET', '/v1/accounts/' + encodeURIComponent(id) + '/transactions', t); }
  getPayees(t: string) { return this.req<any>('GET', '/v1/payees', t); }

  transfer(t: string, { idempotencyKey, ...body }: Parameters<BankApi['transfer']>[1]) {
    return this.req<any>('POST', '/v1/transfers', t, body, { 'Idempotency-Key': idempotencyKey });
  }
  payPayee(t: string, { idempotencyKey, ...body }: Parameters<BankApi['payPayee']>[1]) {
    return this.req<any>('POST', '/v1/payments', t, body, { 'Idempotency-Key': idempotencyKey });
  }
  addPayee(t: string, i: { name: string; sortCode: string; accountNumber: string }) { return this.req<any>('POST', '/v1/payees', t, i); }
  removePayee(t: string, id: string) { return this.req<void>('DELETE', '/v1/payees/' + encodeURIComponent(id), t); }
  openAccount(t: string, i: { type: any; name?: string }) { return this.req<any>('POST', '/v1/accounts', t, i); }
  renameAccount(t: string, id: string, name: string) { return this.req<void>('PATCH', '/v1/accounts/' + encodeURIComponent(id), t, { name }); }
  closeAccount(t: string, id: string) { return this.req<void>('DELETE', '/v1/accounts/' + encodeURIComponent(id), t); }
  setCardFrozen(t: string, id: string, frozen: boolean) { return this.req<void>('PUT', '/v1/accounts/' + encodeURIComponent(id) + '/card', t, { frozen }); }
}
