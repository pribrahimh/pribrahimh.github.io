import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { api, newIdempotencyKey, type Transaction } from '../../api/index.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { BankError, CATEGORIES, formatMoney, parseAmount, validateReference, type Category } from '../../core/bank.ts';
import { errorMessage, useData } from '../../hooks/useData.ts';
import { AccountPicker, Group } from '../../ui/bank.tsx';
import { Banner, Button, Chip, Empty, Field, ListRow, Loading, Screen, SectionTitle } from '../../ui/components.tsx';
import { DoneStep, ReviewStep } from '../../ui/payment.tsx';
import { space } from '../../ui/theme.ts';

type Step = 'form' | 'review' | 'done';
const PAY_CATEGORIES = CATEGORIES.filter(c => c !== 'Income' && c !== 'Savings');

export default function Pay() {
  const params = useLocalSearchParams<{ payeeId?: string }>();
  const { call, confirmWithBiometrics, biometricsEnabled, biometricLabel } = useAuth();
  const { data, error: loadError } = useData(async t => {
    const [accounts, payees] = await Promise.all([api.getAccounts(t), api.getPayees(t)]);
    return { accounts, payees };
  });

  const [payeeId, setPayeeId] = useState<string | null>(params.payeeId ?? null);
  const [fromId, setFromId] = useState<string | null>(null);
  const [amountText, setAmountText] = useState('');
  const [reference, setReference] = useState('');
  const [category, setCategory] = useState<Category>('Bills');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [step, setStep] = useState<Step>('form');
  const [pence, setPence] = useState(0);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txn, setTxn] = useState<Transaction | null>(null);

  useEffect(() => {
    if (data && !fromId) setFromId(data.accounts.find(a => a.type === 'current')?.id ?? data.accounts[0]?.id ?? null);
  }, [data, fromId]);

  if (!data) return loadError ? <Screen><Banner message={loadError} /></Screen> : <Loading />;
  if (step === 'done' && txn) return <DoneStep txn={txn} title="Payment sent" />;

  const payee = data.payees.find(p => p.id === payeeId);
  const from = data.accounts.find(a => a.id === fromId);

  if (!data.payees.length) {
    return (
      <Screen>
        <Empty icon="people-outline" title="No payees yet" message="Add someone's sort code and account number first." />
        <Button title="Add a payee" onPress={() => router.replace('/new-payee')} />
      </Screen>
    );
  }

  const review = () => {
    const e: Record<string, string | undefined> = {};
    let p = 0;
    try { p = parseAmount(amountText); } catch (x) { e.amount = (x as BankError).message; }
    if (from && p > from.available) e.amount = `You have ${formatMoney(Math.max(0, from.available))} available.`;
    try { validateReference(reference); } catch (x) { e.reference = (x as BankError).message; }
    if (!payee) e.payee = 'Choose who to pay.';
    if (!from) e.from = 'Choose an account to pay from.';
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setPence(p);
    setKey(newIdempotencyKey());
    setError(null);
    setStep('review');
  };

  const send = async () => {
    if (!(await confirmWithBiometrics('Approve payment'))) return;
    setBusy(true);
    setError(null);
    try {
      const t = await call(tok =>
        api.payPayee(tok, { fromId: fromId!, payeeId: payeeId!, amount: pence, reference, category, idempotencyKey: key }),
      );
      setTxn(t);
      setStep('done');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'review' && payee && from) {
    const rows = [
      { label: 'To', value: payee.name },
      { label: 'Sort code', value: payee.sortCode },
      { label: 'Account number', value: payee.accountNumber },
      { label: 'From', value: from.name },
      { label: 'Category', value: category },
    ];
    if (reference) rows.push({ label: 'Reference', value: reference });
    return (
      <ReviewStep
        amount={pence}
        rows={rows}
        busy={busy}
        error={error}
        onBack={() => setStep('form')}
        onConfirm={send}
        warning={
          'Payments usually arrive within seconds and can’t easily be reversed. If someone has pressured you to pay, stop and call us.' +
          (biometricsEnabled ? ` You'll confirm with ${biometricLabel}.` : '')
        }
      />
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <SectionTitle action={{ label: 'New payee', onPress: () => router.push('/new-payee') }}>Pay</SectionTitle>
        <Group>
          {data.payees.map((p, i) => (
            <ListRow
              key={p.id}
              title={p.name}
              subtitle={`${p.sortCode} · ${p.accountNumber}`}
              selected={p.id === payeeId}
              onPress={() => setPayeeId(p.id)}
              first={i === 0}
              last={i === data.payees.length - 1}
            />
          ))}
        </Group>
        {errors.payee ? <Banner message={errors.payee} /> : null}

        <SectionTitle>From</SectionTitle>
        <AccountPicker accounts={data.accounts} value={fromId} onChange={setFromId} />
        {errors.from ? <Banner message={errors.from} /> : null}

        <Field label="Amount" prefix="£" value={amountText} onChangeText={setAmountText} keyboardType="decimal-pad" placeholder="0.00" error={errors.amount} />
        <Field label="Reference (optional)" value={reference} onChangeText={setReference} maxLength={18} error={errors.reference} />

        <SectionTitle>Category</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {PAY_CATEGORIES.map(cat => <Chip key={cat} label={cat} selected={cat === category} onPress={() => setCategory(cat)} />)}
        </View>

        <Button title="Review" onPress={review} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
