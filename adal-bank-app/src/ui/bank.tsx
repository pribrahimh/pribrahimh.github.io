import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AccountView, Transaction } from '../api/types.ts';
import { formatMoney } from '../core/bank.ts';
import { ListRow, Money, T, tap, type IconName } from './components.tsx';
import { CATEGORY_COLORS, radius, space, useColors } from './theme.ts';

export const CATEGORY_ICONS: Record<string, IconName> = {
  Income: 'arrow-down',
  Transfers: 'swap-horizontal',
  Bills: 'receipt',
  Groceries: 'cart',
  'Eating out': 'restaurant',
  Transport: 'bus',
  Shopping: 'bag-handle',
  Entertainment: 'film',
  Savings: 'trending-up',
  Other: 'ellipsis-horizontal',
};

const ACCOUNT_ICONS: Record<string, IconName> = { current: 'card', savings: 'leaf', isa: 'umbrella' };

export function AccountCard({ account }: { account: AccountView }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${account.name}, balance ${formatMoney(account.balance)}`}
      onPress={() => { tap(); router.push({ pathname: '/account/[id]', params: { id: account.id } }); }}
      style={({ pressed }) => [styles.accountCard, { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={[styles.accIcon, { backgroundColor: c.primarySoft }]}>
        <Ionicons name={ACCOUNT_ICONS[account.type]} size={20} color={c.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontWeight: '700' }} numberOfLines={1}>{account.name}</T>
        <T variant="small">{account.sortCode} · {account.number}</T>
        {account.cardFrozen && <T variant="small" color={c.negative}>Card frozen</T>}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Money pence={account.balance} variant="title" />
        {account.rate > 0 ? <T variant="small">{account.rate.toFixed(2)}% AER</T> : null}
      </View>
    </Pressable>
  );
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function longDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function dayHeading(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function TxnRow({ txn, accountId, showDate, last }: { txn: Transaction; accountId: string; showDate?: boolean; last?: boolean }) {
  const c = useColors();
  const color = CATEGORY_COLORS[txn.category] ?? c.primary;
  return (
    <ListRow
      title={txn.description}
      subtitle={showDate ? `${shortDate(txn.date)} · ${txn.category}` : txn.category}
      icon={CATEGORY_ICONS[txn.category] ?? 'ellipse'}
      iconColor={color}
      last={last}
      accessibilityLabel={`${txn.description}, ${formatMoney(txn.amount)}`}
      onPress={() => router.push({ pathname: '/transaction', params: { accountId, txnId: txn.id } })}
      right={<Money pence={txn.amount} sign colored style={{ fontWeight: '600' }} />}
    />
  );
}

/** Radio list of accounts for payment forms. */
export function AccountPicker({ accounts, value, onChange, exclude }: {
  accounts: AccountView[];
  value: string | null;
  onChange: (id: string) => void;
  exclude?: string | null;
}) {
  const c = useColors();
  const list = accounts.filter(a => a.id !== exclude);
  return (
    <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.border }]} accessibilityRole="radiogroup">
      {list.map((a, i) => (
        <ListRow
          key={a.id}
          title={a.name}
          subtitle={`Available ${formatMoney(a.available)}`}
          selected={a.id === value}
          onPress={() => onChange(a.id)}
          first={i === 0}
          last={i === list.length - 1}
        />
      ))}
    </View>
  );
}

export function Group({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <View style={[styles.group, { backgroundColor: c.surface, borderColor: c.border }]}>{children}</View>;
}

const styles = StyleSheet.create({
  accountCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  accIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
