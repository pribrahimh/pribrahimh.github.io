import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { useAuth } from '../auth/AuthProvider.tsx';
import { Button, Screen, T } from '../ui/components.tsx';
import { space, useColors } from '../ui/theme.ts';

export default function LockScreen() {
  const { unlock, signOut, biometricLabel, profile } = useAuth();
  const c = useColors();
  const asked = useRef(false);

  useEffect(() => {
    if (!asked.current) {
      asked.current = true;
      unlock();
    }
  }, [unlock]);

  return (
    <Screen scroll={false} edges={['top', 'bottom']} contentStyle={{ justifyContent: 'center', alignItems: 'center', gap: space.xl }}>
      <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="lock-closed" size={40} color={c.primary} />
      </View>
      <View style={{ alignItems: 'center', gap: space.xs }}>
        <T variant="heading">Welcome back{profile ? ', ' + profile.name.split(' ')[0] : ''}</T>
        <T variant="small">Adal Bank is locked</T>
      </View>
      <View style={{ alignSelf: 'stretch', gap: space.md }}>
        <Button title={'Unlock with ' + (biometricLabel ?? 'biometrics')} icon="finger-print" onPress={() => unlock()} />
        <Button title="Sign in with password" variant="ghost" onPress={() => signOut()} />
      </View>
    </Screen>
  );
}
