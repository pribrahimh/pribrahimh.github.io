import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { View } from 'react-native';

import type { Transaction } from '../api/types.ts';
import { formatMoney } from '../core/bank.ts';
import { longDate } from './bank.tsx';
import { Banner, Button, Card, KeyValue, Screen, T } from './components.tsx';
import { space, useColors } from './theme.ts';

/** "Check the details" step before any money moves. */
export function ReviewStep({ amount, rows, warning, error, busy, onBack, onConfirm }: {
  amount: number;
  rows: { label: string; value: string }[];
  warning?: string;
  error?: string | null;
  busy: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.lg }}>
        <T variant="small">You're sending</T>
        <T variant="hero">{formatMoney(amount)}</T>
      </View>
      {error ? <Banner message={error} /> : null}
      <Card>
        {rows.map(r => <KeyValue key={r.label} label={r.label} value={r.value} />)}
      </Card>
      {warning ? <Banner tone="warning" icon="shield-checkmark" message={warning} /> : null}
      <Button title={'Send ' + formatMoney(amount)} onPress={onConfirm} loading={busy} />
      <Button title="Edit details" variant="ghost" onPress={onBack} disabled={busy} />
    </Screen>
  );
}

export function DoneStep({ txn, title }: { txn: Transaction; title: string }) {
  const c = useColors();
  return (
    <Screen scroll={false} contentStyle={{ justifyContent: 'center', gap: space.xl }}>
      <View style={{ alignItems: 'center', gap: space.md }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={46} color={c.primary} />
        </View>
        <T variant="heading" style={{ textAlign: 'center' }}>{title}</T>
        <T variant="hero">{formatMoney(-txn.amount)}</T>
      </View>
      <Card>
        <KeyValue label="To" value={txn.description.replace(/^To /, '')} />
        <KeyValue label="When" value={longDate(txn.date)} />
        <KeyValue label="Reference ID" value={txn.id.replace('txn_', '')} selectable />
      </Card>
      <Button title="Done" onPress={() => router.back()} />
    </Screen>
  );
}
