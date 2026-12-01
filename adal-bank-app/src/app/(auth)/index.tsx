import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { isMockBackend } from '../../api/index.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { Banner, Button, Screen, T } from '../../ui/components.tsx';
import { space, useColors } from '../../ui/theme.ts';

export default function Welcome() {
  const c = useColors();
  const { signOutReason } = useAuth();
  return (
    <Screen scroll={false} edges={['top', 'bottom']} contentStyle={{ justifyContent: 'space-between' }}>
      <View style={{ gap: space.lg, marginTop: space.xxl }}>
        {signOutReason ? <Banner tone="info" message={signOutReason} /> : null}
      </View>
      <View style={{ alignItems: 'center', gap: space.lg }}>
        <View style={{ width: 96, height: 96, borderRadius: 28, backgroundColor: c.hero, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="shield-checkmark" size={48} color={c.accent} />
        </View>
        <T variant="hero" style={{ textAlign: 'center' }}>Adal Bank</T>
        <T style={{ textAlign: 'center', color: c.muted, maxWidth: 300 }}>
          Fair, simple banking. See your money, move it, and stay in control.
        </T>
      </View>
      <View style={{ gap: space.md }}>
        {isMockBackend && (
          <Banner tone="warning" icon="flask" message="Preview build: accounts and money are simulated and stay on this device." />
        )}
        <Button title="Open an account" onPress={() => router.push('/register')} />
        <Button title="Sign in" variant="secondary" onPress={() => router.push('/sign-in')} />
      </View>
    </Screen>
  );
}
