import * as LocalAuthentication from 'expo-local-authentication';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { api, AuthError, type Profile } from '../api/index.ts';
import { KEYS, secure } from './secureStorage.ts';

/** After this long in the background the app locks (biometrics) or signs out. */
export const LOCK_AFTER_MS = 2 * 60 * 1000;

type Status = 'loading' | 'signedOut' | 'locked' | 'signedIn';

interface AuthValue {
  status: Status;
  profile: Profile | null;
  signOutReason: string | null;
  biometricsEnabled: boolean;
  biometricLabel: string | null; // e.g. "Face ID"; null if unavailable
  lastUsername: string | null;
  signIn(username: string, password: string): Promise<void>;
  register(input: { username: string; name: string; password: string }): Promise<void>;
  signOut(reason?: string): Promise<void>;
  unlock(): Promise<boolean>;
  setBiometricsEnabled(on: boolean): Promise<boolean>;
  /** Asks for Face ID / fingerprint before a sensitive action. Resolves true if allowed. */
  confirmWithBiometrics(prompt: string): Promise<boolean>;
  /** Runs an API call with the current token; an expired session signs the user out. */
  call<T>(fn: (token: string) => Promise<T>): Promise<T>;
  refreshProfile(): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth() {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

async function detectBiometrics(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return null;
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
      return Platform.OS === 'ios' ? 'Face ID' : 'face unlock';
    }
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      return Platform.OS === 'ios' ? 'Touch ID' : 'fingerprint';
    }
    return 'biometrics';
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [signOutReason, setSignOutReason] = useState<string | null>(null);
  const [biometricsEnabled, setBioEnabled] = useState(false);
  const [biometricLabel, setBioLabel] = useState<string | null>(null);
  const [lastUsername, setLastUsername] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;

  const clearLocal = useCallback(async () => {
    await secure.remove(KEYS.token);
    setToken(null);
    setProfile(null);
  }, []);

  const signOut = useCallback(async (reason?: string) => {
    const t = tokenRef.current;
    await clearLocal();
    setSignOutReason(reason ?? null);
    setStatus('signedOut');
    if (t) api.logout(t).catch(() => {});
  }, [clearLocal]);

  // Restore a saved session on launch.
  useEffect(() => {
    (async () => {
      const [saved, bio, label, last] = await Promise.all([
        secure.get(KEYS.token),
        secure.get(KEYS.biometrics),
        detectBiometrics(),
        secure.get(KEYS.lastUsername),
      ]);
      setBioLabel(label);
      setLastUsername(last);
      const bioOn = bio === '1' && !!label;
      setBioEnabled(bioOn);
      if (!saved) return setStatus('signedOut');
      try {
        const p = await api.getProfile(saved);
        setToken(saved);
        setProfile(p);
        // With biometrics on, a saved session needs Face ID / fingerprint first.
        // Without, we don't keep sessions across launches.
        if (bioOn) setStatus('locked');
        else {
          await api.logout(saved).catch(() => {});
          await clearLocal();
          setStatus('signedOut');
        }
      } catch {
        await clearLocal();
        setStatus('signedOut');
      }
    })();
  }, [clearLocal]);

  // Lock after time in the background.
  const backgroundedAt = useRef<number | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background') backgroundedAt.current = Date.now();
      if (next === 'active' && backgroundedAt.current) {
        const away = Date.now() - backgroundedAt.current;
        backgroundedAt.current = null;
        if (away > LOCK_AFTER_MS && tokenRef.current) {
          if (biometricsEnabled) setStatus(s => (s === 'signedIn' ? 'locked' : s));
          else signOut('You were signed out because the app was in the background.');
        }
      }
    });
    return () => sub.remove();
  }, [biometricsEnabled, signOut]);

  const startSession = useCallback(async (t: string, username: string) => {
    await secure.set(KEYS.token, t);
    await secure.set(KEYS.lastUsername, username);
    setLastUsername(username);
    setToken(t);
    setProfile(await api.getProfile(t));
    setSignOutReason(null);
    setStatus('signedIn');
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const s = await api.login({ username, password });
    await startSession(s.token, username.trim().toLowerCase());
  }, [startSession]);

  const register = useCallback(async (input: { username: string; name: string; password: string }) => {
    const s = await api.register(input);
    await startSession(s.token, input.username.trim().toLowerCase());
  }, [startSession]);

  const authenticate = useCallback(async (promptMessage: string) => {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Cancel', disableDeviceFallback: false });
    return r.success;
  }, []);

  const unlock = useCallback(async () => {
    if (!tokenRef.current) return false;
    const ok = await authenticate('Unlock Adal Bank');
    if (!ok) return false;
    try {
      setProfile(await api.getProfile(tokenRef.current));
      setStatus('signedIn');
      return true;
    } catch {
      await signOut('Your session has ended. Please sign in again.');
      return false;
    }
  }, [authenticate, signOut]);

  const setBiometricsEnabled = useCallback(async (on: boolean) => {
    if (on) {
      if (!biometricLabel) return false;
      if (!(await authenticate('Turn on ' + biometricLabel))) return false;
    }
    await secure.set(KEYS.biometrics, on ? '1' : '0');
    setBioEnabled(on);
    return true;
  }, [authenticate, biometricLabel]);

  const confirmWithBiometrics = useCallback(async (prompt: string) => {
    if (!biometricsEnabled) return true;
    return authenticate(prompt);
  }, [authenticate, biometricsEnabled]);

  const call = useCallback(async <T,>(fn: (token: string) => Promise<T>) => {
    const t = tokenRef.current;
    if (!t) throw new AuthError();
    try {
      return await fn(t);
    } catch (e) {
      if (e instanceof AuthError) await signOut(e.message);
      throw e;
    }
  }, [signOut]);

  const refreshProfile = useCallback(async () => {
    const p = await call(t => api.getProfile(t));
    setProfile(p);
  }, [call]);

  const value = useMemo<AuthValue>(() => ({
    status, profile, signOutReason, biometricsEnabled, biometricLabel, lastUsername,
    signIn, register, signOut, unlock, setBiometricsEnabled, confirmWithBiometrics, call, refreshProfile,
  }), [status, profile, signOutReason, biometricsEnabled, biometricLabel, lastUsername,
    signIn, register, signOut, unlock, setBiometricsEnabled, confirmWithBiometrics, call, refreshProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
