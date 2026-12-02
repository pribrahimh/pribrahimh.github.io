/*
 * Device-side secrets: the session token and the biometric preference.
 * iOS Keychain / Android Keystore via expo-secure-store; on web (dev preview
 * only) it falls back to AsyncStorage, which is not secure.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const opts: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const secure = {
  get(key: string) {
    return Platform.OS === 'web' ? AsyncStorage.getItem(key) : SecureStore.getItemAsync(key, opts);
  },
  set(key: string, value: string) {
    return Platform.OS === 'web' ? AsyncStorage.setItem(key, value) : SecureStore.setItemAsync(key, value, opts);
  },
  remove(key: string) {
    return Platform.OS === 'web' ? AsyncStorage.removeItem(key) : SecureStore.deleteItemAsync(key, opts);
  },
};

export const KEYS = {
  token: 'adal.session.token',
  biometrics: 'adal.biometrics.enabled',
  lastUsername: 'adal.last.username',
};
