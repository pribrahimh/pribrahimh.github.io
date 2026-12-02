import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '../auth/AuthProvider.tsx';
import { Loading } from '../ui/components.tsx';
import { useColors, useIsDark } from '../ui/theme.ts';

function RootNavigator() {
  const { status } = useAuth();
  if (status === 'loading') return <Loading />;
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={status === 'signedIn'}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={status === 'locked'}>
        <Stack.Screen name="lock" options={{ animation: 'fade' }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

/** Hides balances in the app switcher / recent apps screenshot. */
function PrivacyCover() {
  const c = useColors();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', s => setHidden(s !== 'active'));
    return () => sub.remove();
  }, []);
  if (!hidden) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.hero, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: c.heroText, fontSize: 28, fontWeight: '800', letterSpacing: 1 }}>Adal Bank</Text>
    </View>
  );
}

export default function RootLayout() {
  const dark = useIsDark();
  const c = useColors();
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.primary, background: c.bg, card: c.surface, text: c.text, border: c.border } };
  return (
    <SafeAreaProvider>
      <ThemeProvider value={theme}>
        <AuthProvider>
          <StatusBar style={dark ? 'light' : 'dark'} />
          <RootNavigator />
          <PrivacyCover />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
