import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Switch } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { isMockBackend, resetMockData } from '../../../api/index.ts';
import { useAuth } from '../../../auth/AuthProvider.tsx';
import { Group } from '../../../ui/bank.tsx';
import { Banner, Button, Card, KeyValue, ListRow, Screen, SectionTitle, T } from '../../../ui/components.tsx';
import { confirm, notify } from '../../../ui/dialogs.ts';
import { useColors } from '../../../ui/theme.ts';

export default function Profile() {
  const c = useColors();
  const { profile, signOut, biometricLabel, biometricsEnabled, setBiometricsEnabled } = useAuth();

  const toggleBio = async (on: boolean) => {
    const ok = await setBiometricsEnabled(on);
    if (!ok && on) notify('Not turned on', `We couldn't confirm your ${biometricLabel ?? 'biometrics'}.`);
  };

  const confirmSignOut = async () => {
    if (await confirm('Sign out?', undefined, 'Sign out', true)) signOut();
  };

  const confirmReset = async () => {
    if (!(await confirm('Reset preview data?', 'This deletes every simulated customer, account and payment on this device.', 'Reset', true))) return;
    await resetMockData();
    await signOut('Preview data was reset.');
  };

  return (
    <Screen>
      {profile && (
        <Card>
          <T variant="title">{profile.name}</T>
          <KeyValue label="Username" value={profile.username} />
          <KeyValue label="Customer since" value={new Date(profile.createdAt).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} />
          {profile.lastLogin ? <KeyValue label="Last sign-in" value={new Date(profile.lastLogin).toLocaleString('en-GB')} /> : null}
        </Card>
      )}

      <SectionTitle>Security</SectionTitle>
      <Group>
        <ListRow
          icon="finger-print"
          title={biometricLabel ? `Sign in with ${biometricLabel}` : 'Biometric sign-in'}
          subtitle={biometricLabel ? 'Also used to approve payments' : 'Not set up on this device'}
          first
          right={
            <Switch
              value={biometricsEnabled}
              onValueChange={toggleBio}
              disabled={!biometricLabel}
              trackColor={{ true: c.primary }}
              accessibilityLabel="Biometric sign-in"
            />
          }
        />
        <ListRow
          icon="key"
          title="Change password"
          onPress={() => router.push('/change-password')}
          last
          right={<Ionicons name="chevron-forward" size={18} color={c.muted} />}
        />
      </Group>

      <SectionTitle>Help</SectionTitle>
      <Card>
        <T variant="small">
          Lost your phone or spotted a payment you don't recognise? Freeze your card from the account screen and contact us straight away.
        </T>
      </Card>

      {isMockBackend && (
        <>
          <Banner tone="warning" icon="flask" message="Preview build. Customers, accounts and payments are simulated on this device." />
          <Button title="Reset preview data" variant="danger" onPress={confirmReset} />
        </>
      )}

      <Button title="Sign out" variant="secondary" icon="log-out-outline" onPress={confirmSignOut} />
      <T variant="small" style={{ textAlign: 'center' }}>Adal Bank v{Constants.expoConfig?.version ?? '1.0.0'}</T>
    </Screen>
  );
}
