import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { useAuth } from '../../auth/AuthProvider.tsx';
import { BankError, validateName, validatePassword, validateUsername } from '../../core/bank.ts';
import { errorMessage } from '../../hooks/useData.ts';
import { Banner, Button, Field, Screen, T } from '../../ui/components.tsx';
import { space } from '../../ui/theme.ts';

type Errors = Partial<Record<'name' | 'username' | 'password' | 'confirm', string>>;

function check(fn: () => unknown): string | undefined {
  try {
    fn();
    return undefined;
  } catch (e) {
    return e instanceof BankError ? e.message : 'Invalid value.';
  }
}

export default function Register() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const u = username.trim().toLowerCase();
    const e: Errors = {
      name: check(() => validateName(name, 'Full name')),
      username: check(() => validateUsername(u)),
      password: check(() => validatePassword(password)) ?? (u && password.toLowerCase().includes(u) ? 'Your password must not contain your username.' : undefined),
      confirm: password !== confirm ? "The passwords don't match." : undefined,
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      await register({ username: u, name, password });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ gap: space.xs }}>
          <T variant="heading">Open an account</T>
          <T variant="small">You'll get a current account with a £500 arranged overdraft and an Easy Access Saver.</T>
        </View>
        {error ? <Banner message={error} /> : null}
        <View>
          <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" textContentType="name" error={errors.name} />
          <Field
            label="Username"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username-new"
            textContentType="username"
            hint="3-20 characters: lowercase letters, numbers or _"
            error={errors.username}
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            hint="At least 10 characters, with a letter and a number"
            error={errors.password}
          />
          <Field
            label="Confirm password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={errors.confirm}
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </View>
        <Button title="Open my account" onPress={submit} loading={busy} />
        <T variant="small" style={{ textAlign: 'center' }}>
          By continuing you agree to the Terms and Privacy Policy.
        </T>
      </Screen>
    </KeyboardAvoidingView>
  );
}
