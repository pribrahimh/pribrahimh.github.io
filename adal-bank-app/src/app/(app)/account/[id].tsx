import { File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { Stack } from 'expo-router/stack';
import * as Sharing from 'expo-sharing';
import { useMemo, useState } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { api } from '../../../api/index.ts';
import { useAuth } from '../../../auth/AuthProvider.tsx';
import { filterTransactions, formatMoney, toCSV, type Transaction } from '../../../core/bank.ts';
import { errorMessage, useData } from '../../../hooks/useData.ts';
import { dayHeading, Group, TxnRow } from '../../../ui/bank.tsx';
import { Banner, Button, Card, Empty, Field, KeyValue, ListRow, Loading, Screen, SectionTitle, Segmented, T } from '../../../ui/components.tsx';
import { confirm, notify } from '../../../ui/dialogs.ts';
import { radius, space, useColors } from '../../../ui/theme.ts';

type Dir = 'all' | 'in' | 'out';

function groupByDay(txns: Transaction[]) {
  const groups: { day: string; items: Transaction[] }[] = [];
  for (const t of txns) {
    const day = dayHeading(t.date);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(t);
    else groups.push({ day, items: [t] });
  }
  return groups;
}

export default function AccountScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const { call } = useAuth();
  const { data, error, refreshing, reload } = useData(
    async t => {
      const [account, txns] = await Promise.all([api.getAccount(t, id), api.getTransactions(t, id)]);
      return { account, txns };
    },
    [id],
  );
  const [query, setQuery] = useState('');
  const [dir, setDir] = useState<Dir>('all');
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  const groups = useMemo(
    () => (data ? groupByDay(filterTransactions(data.txns, { query, direction: dir })) : []),
    [data, query, dir],
  );

  if (!data && !error) return <Loading />;
  if (!data) return <Screen><Banner message={error ?? 'Account not found.'} /></Screen>;
  const { account } = data;

  const act = async (fn: (t: string) => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await call(fn);
      after?.();
      reload();
    } catch (e) {
      notify('Something went wrong', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const exportStatement = async () => {
    try {
      const csv = toCSV(data);
      const name = `adal-statement-${account.number}-${new Date().toISOString().slice(0, 10)}.csv`;
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
        notify('Sharing unavailable', 'Statements can be shared from the iOS and Android apps.');
        return;
      }
      const file = new File(Paths.cache, name);
      if (file.exists) file.delete();
      file.create();
      await file.write(csv);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Statement' });
    } catch (e) {
      notify("Couldn't export statement", errorMessage(e));
    }
  };

  const toggleFreeze = (frozen: boolean) =>
    act(t => api.setCardFrozen(t, account.id, frozen));

  const confirmClose = async () => {
    if (await confirm(`Close ${account.name}?`, 'This account will be closed. Its history stays available on request.', 'Close account', true)) {
      act(t => api.closeAccount(t, account.id), () => router.back());
    }
  };

  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Stack.Screen options={{ title: account.name }} />
      {error ? <Banner message={error} /> : null}

      <View style={[styles.hero, { backgroundColor: c.hero }]}>
        <T variant="small" color={c.heroMuted}>Balance</T>
        <T variant="hero" color={c.heroText}>{formatMoney(account.balance)}</T>
        {account.overdraft > 0 && (
          <T variant="small" color={c.heroMuted}>
            {formatMoney(account.available)} available including {formatMoney(account.overdraft)} overdraft
          </T>
        )}
        {account.rate > 0 && <T variant="small" color={c.heroMuted}>{account.rate.toFixed(2)}% AER variable</T>}
      </View>

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <Button title="Move money" icon="swap-horizontal" style={{ flex: 1 }} onPress={() => router.push({ pathname: '/transfer', params: { fromId: account.id } })} />
        <Button title="Statement" icon="download-outline" variant="secondary" style={{ flex: 1 }} onPress={exportStatement} />
      </View>

      <Card>
        <KeyValue label="Sort code" value={account.sortCode} selectable />
        <KeyValue label="Account number" value={account.number} selectable />
        <KeyValue label="Opened" value={new Date(account.openedAt).toLocaleDateString('en-GB')} />
      </Card>

      {account.type === 'current' && (
        <Group>
          <ListRow
            icon={account.cardFrozen ? 'snow' : 'card'}
            iconColor={account.cardFrozen ? c.negative : undefined}
            title={account.cardFrozen ? 'Card frozen' : 'Debit card'}
            subtitle={account.cardFrozen ? 'Card payments and cash withdrawals are blocked' : 'Freeze it if you can’t find it'}
            first
            last
            right={<Switch value={account.cardFrozen} onValueChange={toggleFreeze} disabled={busy} trackColor={{ true: c.negative }} accessibilityLabel="Freeze card" />}
          />
        </Group>
      )}

      <SectionTitle>Transactions</SectionTitle>
      <Field label="Search" value={query} onChangeText={setQuery} placeholder="Merchant or category" clearButtonMode="while-editing" autoCorrect={false} />
      <View style={{ marginTop: -space.md }}>
        <Segmented value={dir} onChange={setDir} options={[{ label: 'All', value: 'all' }, { label: 'Money in', value: 'in' }, { label: 'Money out', value: 'out' }]} />
      </View>
      {groups.length ? (
        groups.map(g => (
          <View key={g.day} style={{ gap: space.sm }}>
            <T variant="small" style={{ fontWeight: '600' }}>{g.day}</T>
            <Group>
              {g.items.map((t, i) => <TxnRow key={t.id} txn={t} accountId={account.id} last={i === g.items.length - 1} />)}
            </Group>
          </View>
        ))
      ) : (
        <Empty icon="search" title={data.txns.length ? 'No matching transactions' : 'No transactions yet'} />
      )}

      <SectionTitle>Manage</SectionTitle>
      {renaming ? (
        <Card>
          <Field label="Account name" value={newName} onChangeText={setNewName} autoFocus maxLength={40} />
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={() => setRenaming(false)} />
            <Button title="Save" style={{ flex: 1 }} loading={busy} onPress={() => act(t => api.renameAccount(t, account.id, newName), () => setRenaming(false))} />
          </View>
        </Card>
      ) : (
        <Button title="Rename account" variant="secondary" icon="create-outline" onPress={() => { setNewName(account.name); setRenaming(true); }} />
      )}
      {account.type !== 'current' && (
        <Button
          title="Close account"
          variant="danger"
          icon="close-circle-outline"
          disabled={busy}
          onPress={account.balance === 0 ? confirmClose : () => notify('Balance not zero', 'Move the money out before closing this account.')}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg + 4, padding: space.xl, gap: 2 },
});
