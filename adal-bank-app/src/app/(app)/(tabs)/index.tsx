import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { api, type AccountView, type Transaction } from '../../../api/index.ts';
import { useAuth } from '../../../auth/AuthProvider.tsx';
import { formatMoney, totalBalance } from '../../../core/bank.ts';
import { useData } from '../../../hooks/useData.ts';
import { AccountCard, Group, TxnRow } from '../../../ui/bank.tsx';
import { Banner, Empty, Loading, Screen, SectionTitle, T, tap, type IconName } from '../../../ui/components.tsx';
import { radius, space, useColors } from '../../../ui/theme.ts';

interface HomeData {
  accounts: AccountView[];
  recent: { txn: Transaction; accountId: string }[];
}

async function loadHome(token: string): Promise<HomeData> {
  const accounts = await api.getAccounts(token);
  const lists = await Promise.all(accounts.map(a => api.getTransactions(token, a.id)));
  const recent = lists
    .flatMap((txns, i) => txns.slice(0, 8).map(txn => ({ txn, accountId: accounts[i].id })))
    .sort((a, b) => b.txn.date.localeCompare(a.txn.date))
    .slice(0, 6);
  return { accounts, recent };
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function QuickAction({ icon, label, href }: { icon: IconName; label: string; href: Href }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => { tap(); router.push(href); }}
      style={({ pressed }) => [styles.qa, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.qaIcon, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
        <Ionicons name={icon} size={22} color={c.heroText} />
      </View>
      <T variant="small" color={c.heroText} style={{ fontWeight: '600' }}>{label}</T>
    </Pressable>
  );
}

export default function Home() {
  const c = useColors();
  const { profile } = useAuth();
  const { data, error, refreshing, reload } = useData(loadHome);
  const [hidden, setHidden] = useState(false);

  if (!data && !error) return <Loading />;
  const total = data ? totalBalance(data.accounts) : 0;

  return (
    <Screen edges={['top']} refreshing={refreshing} onRefresh={reload}>
      <View style={styles.header}>
        <View>
          <T variant="small">{greeting()},</T>
          <T variant="title">{profile?.name.split(' ')[0] ?? ''}</T>
        </View>
        <Pressable
          onPress={() => router.push('/profile')}
          accessibilityRole="button"
          accessibilityLabel="Profile"
          style={[styles.avatar, { backgroundColor: c.primarySoft }]}
        >
          <T style={{ fontWeight: '800', color: c.primary }}>
            {(profile?.name ?? '?').split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()}
          </T>
        </Pressable>
      </View>

      {error ? <Banner message={error} /> : null}

      <View style={[styles.hero, { backgroundColor: c.hero }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T variant="small" color={c.heroMuted}>Total balance</T>
          <Pressable
            onPress={() => setHidden(h => !h)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show balance' : 'Hide balance'}
          >
            <Ionicons name={hidden ? 'eye-off' : 'eye'} size={20} color={c.heroMuted} />
          </Pressable>
        </View>
        <T variant="hero" color={c.heroText} style={{ marginTop: 4 }}>
          {hidden ? '£ • • • •' : formatMoney(total)}
        </T>
        <View style={styles.qaRow}>
          <QuickAction icon="swap-horizontal" label="Move" href="/transfer" />
          <QuickAction icon="paper-plane" label="Pay" href="/pay" />
          <QuickAction icon="people" label="Payees" href="/payments" />
          <QuickAction icon="add" label="Open" href="/open-account" />
        </View>
      </View>

      <SectionTitle action={{ label: 'Open account', onPress: () => router.push('/open-account') }}>Accounts</SectionTitle>
      <View style={{ gap: space.md }}>
        {data?.accounts.map(a => <AccountCard key={a.id} account={a} />)}
      </View>

      <SectionTitle>Recent activity</SectionTitle>
      {data && data.recent.length ? (
        <Group>
          {data.recent.map((r, i) => (
            <TxnRow key={r.txn.id} txn={r.txn} accountId={r.accountId} showDate last={i === data.recent.length - 1} />
          ))}
        </Group>
      ) : (
        <Empty icon="receipt-outline" title="No transactions yet" message="Payments in and out will show up here." />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: radius.lg + 4, padding: space.xl, paddingBottom: space.lg },
  qaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: space.xl },
  qa: { alignItems: 'center', gap: 6, flex: 1 },
  qaIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
