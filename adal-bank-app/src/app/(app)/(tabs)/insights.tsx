import { useState } from 'react';
import { View } from 'react-native';

import { api } from '../../../api/index.ts';
import { cashflow, formatMoney, spendingByCategory } from '../../../core/bank.ts';
import { useData } from '../../../hooks/useData.ts';
import { CATEGORY_ICONS } from '../../../ui/bank.tsx';
import { Banner, Card, Empty, Loading, Money, Screen, SectionTitle, Segmented, T } from '../../../ui/components.tsx';
import { CATEGORY_COLORS, radius, space, useColors } from '../../../ui/theme.ts';
import { Ionicons } from '@expo/vector-icons';

async function load(token: string) {
  const accounts = await api.getAccounts(token);
  return Promise.all(accounts.map(async a => ({ txns: await api.getTransactions(token, a.id) })));
}

type Period = '7' | '30' | '90';

export default function Insights() {
  const c = useColors();
  const { data, error, refreshing, reload } = useData(load);
  const [period, setPeriod] = useState<Period>('30');

  if (!data && !error) return <Loading />;
  const now = new Date().toISOString();
  const days = Number(period);
  const spend = data ? spendingByCategory(data, now, days) : [];
  const flow = data ? cashflow(data, now, days) : { moneyIn: 0, moneyOut: 0 };
  const max = spend[0]?.total ?? 1;
  const net = flow.moneyIn - flow.moneyOut;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {error ? <Banner message={error} /> : null}
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[{ label: '7 days', value: '7' }, { label: '30 days', value: '30' }, { label: '90 days', value: '90' }]}
      />

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Card style={{ flex: 1 }}>
          <T variant="small">Money in</T>
          <Money pence={flow.moneyIn} variant="title" style={{ color: c.positive }} />
        </Card>
        <Card style={{ flex: 1 }}>
          <T variant="small">Money out</T>
          <Money pence={flow.moneyOut} variant="title" />
        </Card>
      </View>
      <Card>
        <T variant="small">{net >= 0 ? 'You saved' : 'You spent more than came in by'}</T>
        <T variant="heading" color={net >= 0 ? c.positive : c.negative}>{formatMoney(Math.abs(net))}</T>
        <T variant="small">Over the last {days} days, not counting moves between your own accounts.</T>
      </Card>

      <SectionTitle>Spending by category</SectionTitle>
      {spend.length ? (
        <Card style={{ gap: space.lg }}>
          {spend.map(s => {
            const color = CATEGORY_COLORS[s.category] ?? c.primary;
            return (
              <View key={s.category} accessible accessibilityLabel={`${s.category}: ${formatMoney(s.total)}`}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: 6 }}>
                  <Ionicons name={CATEGORY_ICONS[s.category]} size={16} color={color} />
                  <T style={{ flex: 1, fontWeight: '600' }}>{s.category}</T>
                  <Money pence={s.total} style={{ fontWeight: '600' }} />
                </View>
                <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(2, (s.total / max) * 100)}%`, height: '100%', backgroundColor: color, borderRadius: radius.pill }} />
                </View>
              </View>
            );
          })}
        </Card>
      ) : (
        <Empty icon="pie-chart-outline" title="No spending in this period" />
      )}
    </Screen>
  );
}
