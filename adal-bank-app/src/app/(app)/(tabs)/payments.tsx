import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { api } from '../../../api/index.ts';
import { useAuth } from '../../../auth/AuthProvider.tsx';
import { formatMoney } from '../../../core/bank.ts';
import { errorMessage, useData } from '../../../hooks/useData.ts';
import { Group } from '../../../ui/bank.tsx';
import { Banner, Card, Empty, ListRow, Loading, Screen, SectionTitle, T } from '../../../ui/components.tsx';
import { confirm, notify } from '../../../ui/dialogs.ts';
import { radius, space, useColors } from '../../../ui/theme.ts';

async function load(token: string) {
  const [payees, limits] = await Promise.all([api.getPayees(token), api.getLimits(token)]);
  return { payees, limits };
}

export default function Payments() {
  const c = useColors();
  const { call } = useAuth();
  const { data, error, refreshing, reload } = useData(load);

  if (!data && !error) return <Loading />;

  const remove = async (id: string, name: string) => {
    if (!(await confirm('Remove payee?', `${name} will be removed from your saved payees.`, 'Remove', true))) return;
    try {
      await call(t => api.removePayee(t, id));
      reload();
    } catch (e) {
      notify("Couldn't remove payee", errorMessage(e));
    }
  };

  const used = data ? data.limits.paidToday / data.limits.dailyPaymentLimit : 0;

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {error ? <Banner message={error} /> : null}
      <Group>
        <ListRow icon="swap-horizontal" title="Move money" subtitle="Between your Adal accounts or to another customer" onPress={() => router.push('/transfer')} first right={<Ionicons name="chevron-forward" size={18} color={c.muted} />} />
        <ListRow icon="paper-plane" title="Pay someone" subtitle="Pay a saved payee by bank transfer" onPress={() => router.push('/pay')} right={<Ionicons name="chevron-forward" size={18} color={c.muted} />} />
        <ListRow icon="person-add" title="Add a payee" subtitle="Save someone's sort code and account number" onPress={() => router.push('/new-payee')} last right={<Ionicons name="chevron-forward" size={18} color={c.muted} />} />
      </Group>

      {data && (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T variant="label">Daily payment limit</T>
            <T variant="small">{formatMoney(data.limits.paidToday)} of {formatMoney(data.limits.dailyPaymentLimit)}</T>
          </View>
          <View
            style={{ height: 8, borderRadius: radius.pill, backgroundColor: c.surfaceAlt, marginTop: space.md, overflow: 'hidden' }}
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(used * 100) }}
          >
            <View style={{ width: `${Math.min(100, used * 100)}%`, height: '100%', backgroundColor: used > 0.9 ? c.negative : c.primary }} />
          </View>
          <T variant="small" style={{ marginTop: space.sm }}>
            Payments to other people count towards this. Moving money between your own accounts doesn't.
          </T>
        </Card>
      )}

      <SectionTitle action={{ label: 'Add', onPress: () => router.push('/new-payee') }}>Saved payees</SectionTitle>
      {data && data.payees.length ? (
        <Group>
          {data.payees.map((p, i) => (
            <ListRow
              key={p.id}
              icon="person"
              title={p.name}
              subtitle={`${p.sortCode} · ${p.accountNumber}`}
              first={i === 0}
              last={i === data.payees.length - 1}
              onPress={() => router.push({ pathname: '/pay', params: { payeeId: p.id } })}
              right={
                <Pressable onPress={() => remove(p.id, p.name)} hitSlop={12} accessibilityRole="button" accessibilityLabel={'Remove ' + p.name}>
                  <Ionicons name="trash-outline" size={20} color={c.muted} />
                </Pressable>
              }
            />
          ))}
        </Group>
      ) : (
        <Empty icon="people-outline" title="No saved payees" message="Add someone's bank details once, then pay them in a few taps." />
      )}
    </Screen>
  );
}
