import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { api, newIdempotencyKey, type Transaction } from '../../api/index.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { BankError, formatMoney, normaliseAccountNumber, SORT_CODE, parseAmount, validateReference } from '../../core/bank.ts';
import { errorMessage, useData } from '../../hooks/useData.ts';
import { AccountPicker } from '../../ui/bank.tsx';
import { Banner, Button, Field, Loading, Screen, SectionTitle, Segmented } from '../../ui/components.tsx';
import { DoneStep, ReviewStep } from '../../ui/payment.tsx';

type Mode = 'own' | 'customer';
type Step = 'form' | 'review' | 'done';

export default function Transfer() {
  const params = useLocalSearchParams<{ fromId?: string }>();
  const { call, confirmWithBiometrics, biometricLabel, biometricsEnabled } = useAuth();
  const { data: accounts, error: loadError } = useData(t => api.getAccounts(t));

  const [mode, setMode] = useState<Mode>('own');
  const [fromId, setFromId] = useState<string | null>(params.fromId ?? null);
  const [toId, setToId] = useState<string | null>(null);
  const [toNumber, setToNumber] = useState('');
  const [amountText, setAmountText] = useState('');
  const [reference, setReference] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [step, setStep] = useState<Step>('form');
  const [pence, setPence] = useState(0);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txn, setTxn] = useState<Transaction | null>(null);

  useEffect(() => {
    if (accounts && !fromId && accounts[0]) setFromId(accounts[0].id);
  }, [accounts, fromId]);

  if (!accounts) return loadError ? <Screen><Banner message={loadError} /></Screen> : <Loading />;
  if (step === 'done' && txn) return <DoneStep txn={txn} title="Money sent" />;

  const from = accounts.find(a => a.id === fromId);
  const to = accounts.find(a => a.id === toId);

  const review = () => {
    const e: Record<string, string | undefined> = {};
    let p = 0;
    try { p = parseAmount(amountText); } catch (x) { e.amount = (x as BankError).message; }
    if (from && p > from.available) e.amount = `You have ${formatMoney(Math.max(0, from.available))} available.`;
    try { validateReference(reference); } catch (x) { e.reference = (x as BankError).message; }
    if (!from) e.from = 'Choose an account to send from.';
    if (mode === 'own' && !to) e.to = 'Choose an account to send to.';
    if (mode === 'customer') {
      try { normaliseAccountNumber(toNumber); } catch (x) { e.toNumber = (x as BankError).message; }
      if (!e.toNumber && accounts.some(a => a.number === toNumber.replace(/\s/g, ''))) e.toNumber = 'That’s one of your accounts. Use “My accounts” instead.';
    }
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setPence(p);
    setKey(newIdempotencyKey());
    setError(null);
    setStep('review');
  };

  const send = async () => {
    if (mode === 'customer' && !(await confirmWithBiometrics('Approve payment'))) return;
    setBusy(true);
    setError(null);
    try {
      const t = await call(tok =>
        api.transfer(tok, {
          fromId: fromId!,
          ...(mode === 'own' ? { toId: toId! } : { toNumber: toNumber.replace(/\s/g, '') }),
          amount: pence,
          reference,
          idempotencyKey: key,
        }),
      );
      setTxn(t);
      setStep('done');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'review') {
    const rows = [
      { label: 'From', value: from?.name ?? '' },
      mode === 'own'
        ? { label: 'To', value: to?.name ?? '' }
        : { label: 'To account', value: `${SORT_CODE} · ${toNumber.replace(/\s/g, '')}` },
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
          mode === 'customer'
            ? 'Only send money to people you know and trust. Adal Bank will never ask you to move money to a “safe account”.' +
              (biometricsEnabled ? ` You'll confirm with ${biometricLabel}.` : '')
            : undefined
        }
      />
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Segmented
          value={mode}
          onChange={m => { setMode(m); setErrors({}); }}
          options={[{ label: 'My accounts', value: 'own' }, { label: 'Adal customer', value: 'customer' }]}
        />
        <SectionTitle>From</SectionTitle>
        <AccountPicker accounts={accounts} value={fromId} onChange={id => { setFromId(id); if (id === toId) setToId(null); }} />
        {errors.from ? <Banner message={errors.from} /> : null}

        <SectionTitle>To</SectionTitle>
        {mode === 'own' ? (
          accounts.length > 1 ? (
            <AccountPicker accounts={accounts} value={toId} onChange={setToId} exclude={fromId} />
          ) : (
            <Banner tone="info" message="You need a second account to move money between. Open a savings account from Home." />
          )
        ) : (
          <Field
            label="Their Adal Bank account number"
            value={toNumber}
            onChangeText={setToNumber}
            keyboardType="number-pad"
            maxLength={9}
            hint={`Sort code ${SORT_CODE}. To pay another bank, add a payee.`}
            error={errors.toNumber}
          />
        )}
        {errors.to ? <Banner message={errors.to} /> : null}

        <Field
          label="Amount"
          prefix="£"
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="decimal-pad"
          placeholder="0.00"
          error={errors.amount}
        />
        <Field label="Reference (optional)" value={reference} onChangeText={setReference} maxLength={18} error={errors.reference} />
        <Button title="Review" onPress={review} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
