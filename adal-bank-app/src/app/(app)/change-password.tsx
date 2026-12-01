import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { api } from '../../api/index.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { BankError, validatePassword } from '../../core/bank.ts';
import { errorMessage } from '../../hooks/useData.ts';
import { Banner, Button, Field, Screen } from '../../ui/components.tsx';
import { notify } from '../../ui/dialogs.ts';

export default function ChangePassword() {
  const { call } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const e: Record<string, string | undefined> = {};
    if (!current) e.current = 'Enter your current password.';
    try { validatePassword(next); } catch (x) { e.next = (x as BankError).message; }
    if (next !== confirm) e.confirm = "The new passwords don't match.";
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      await call(t => api.changePassword(t, { current, next }));
      notify('Password changed', "You've been signed out on your other devices.");
      router.back();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        {error ? <Banner message={error} /> : null}
        <Field label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" textContentType="password" error={errors.current} />
        <Field label="New password" value={next} onChangeText={setNext} secureTextEntry autoComplete="new-password" textContentType="newPassword" hint="At least 10 characters, with a letter and a number" error={errors.next} />
        <Field label="Confirm new password" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" textContentType="newPassword" error={errors.confirm} />
        <Button title="Change password" onPress={save} loading={busy} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
