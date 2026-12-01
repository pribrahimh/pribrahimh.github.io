import { Stack } from 'expo-router/stack';

export default function AppLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="account/[id]" options={{ title: 'Account' }} />
      <Stack.Screen name="transaction" options={{ title: 'Transaction', presentation: 'modal' }} />
      <Stack.Screen name="transfer" options={{ title: 'Move money', presentation: 'modal' }} />
      <Stack.Screen name="pay" options={{ title: 'Pay someone', presentation: 'modal' }} />
      <Stack.Screen name="new-payee" options={{ title: 'New payee', presentation: 'modal' }} />
      <Stack.Screen name="open-account" options={{ title: 'Open an account', presentation: 'modal' }} />
      <Stack.Screen name="change-password" options={{ title: 'Change password', presentation: 'modal' }} />
    </Stack>
  );
}
