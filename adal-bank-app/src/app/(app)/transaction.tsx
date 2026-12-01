import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { api } from '../../api/index.ts';
import { formatMoney } from '../../core/bank.ts';
import { useData } from '../../hooks/useData.ts';
import { CATEGORY_ICONS, longDate } from '../../ui/bank.tsx';
import { Banner, Card, KeyValue, Loading, Screen, T } from '../../ui/components.tsx';
import { CATEGORY_COLORS, space, useColors } from '../../ui/theme.ts';

export default function TransactionScreen() {
  const { accountId, txnId } = useLocalSearchParams<{ accountId: string; txnId: string }>();
  const c = useColors();
  const { data, error } = useData(async t => {
    const [account, txns] = await Promise.all([api.getAccount(t, accountId), api.getTransactions(t, accountId)]);
    return { account, txn: txns.find(x => x.id === txnId) ?? null };
  }, [accountId, txnId]);

  if (!data && !error) return <Loading />;
  if (!data?.txn) return <Screen><Banner message={error ?? 'Transaction not found.'} /></Screen>;
  const { txn, account } = data;
  const color = CATEGORY_COLORS[txn.category] ?? c.primary;

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.lg }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: color + '22', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={CATEGORY_ICONS[txn.category] ?? 'ellipse'} size={30} color={color} />
        </View>
        <T variant="title" style={{ textAlign: 'center' }}>{txn.description}</T>
        <T variant="hero" color={txn.amount > 0 ? c.positive : undefined}>{formatMoney(txn.amount, { sign: true })}</T>
        <T variant="small">{longDate(txn.date)}</T>
      </View>
      <Card>
        <KeyValue label="Account" value={account.name} />
        <KeyValue label="Category" value={txn.category} />
        {txn.counterparty ? <KeyValue label={txn.amount < 0 ? 'Paid to' : 'Received from'} value={txn.counterparty} selectable /> : null}
        <KeyValue label="Balance after" value={formatMoney(txn.balanceAfter)} />
        <KeyValue label="Reference ID" value={txn.id.replace('txn_', '')} selectable />
      </Card>
      <T variant="small" style={{ textAlign: 'center' }}>Don't recognise this? Freeze your card from the account screen and contact us.</T>
    </Screen>
  );
}
