/*
 * Picks the backend. Set EXPO_PUBLIC_API_URL (in eas.json or .env) to an
 * https:// URL to use the real API; leave it unset to use the on-device mock.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

import { HttpBankApi } from './httpApi.ts';
import { MockBankServer } from './mockServer.ts';
import type { BankApi } from './types.ts';

export * from './types.ts';

const apiUrl = process.env.EXPO_PUBLIC_API_URL;

export const isMockBackend = !apiUrl;

const mock = new MockBankServer({
  storage: AsyncStorage,
  randomBytes: n => Crypto.getRandomBytes(n),
});

export const api: BankApi = apiUrl ? new HttpBankApi(apiUrl) : mock;

/** Wipes the on-device mock database. No-op against a real backend. */
export async function resetMockData() {
  if (isMockBackend) await mock.reset();
}

export function newIdempotencyKey() {
  return Crypto.randomUUID();
}
