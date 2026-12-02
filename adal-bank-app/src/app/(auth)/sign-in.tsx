import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { useAuth } from '../../auth/AuthProvider.tsx';
import { errorMessage } from '../../hooks/useData.ts';
import { Banner, Button, Field, Screen, T, type TextInputRef } from '../../ui/components.tsx';

export default function SignIn() {
  const { signIn, lastUsername } = useAuth();
  const [username, setUsername] = useState(lastUsername ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pwRef = useRef<TextInputRef>(null);

  const submit = async () => {
    if (!username.trim() || !password) return setError('Enter your username and password.');
    setBusy(true);
    setError(null);
    try {
      await signIn(username, password);
    } catch (e) {
      setError(errorMessage(e));
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <T variant="heading">Sign in</T>
        {error ? <Banner message={error} /> : null}
        <Field
          label="Username"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
          onSubmitEditing={() => pwRef.current?.focus()}
        />
        <Field
          ref={pwRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <Button title="Sign in" onPress={submit} loading={busy} />
        <Button title="New to Adal Bank? Open an account" variant="ghost" onPress={() => router.replace('/register')} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
