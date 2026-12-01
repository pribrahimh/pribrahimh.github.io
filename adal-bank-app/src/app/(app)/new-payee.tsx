import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';

import { api } from '../../api/index.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { BankError, normaliseAccountNumber, normaliseSortCode, validateName } from '../../core/bank.ts';
import { errorMessage } from '../../hooks/useData.ts';
import { Banner, Button, Field, Screen } from '../../ui/components.tsx';

function check(fn: () => unknown) {
  try { fn(); return undefined; } catch (e) { return e instanceof BankError ? e.message : 'Invalid.'; }
}

/** Formats as the user types: "123456" -> "12-34-56". */
function formatSortCode(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 6);
  return d.replace(/^(\d{2})(\d{1,2})?(\d{1,2})?$/, (_, a, b, c) => [a, b, c].filter(Boolean).join('-'));
}

export default function NewPayee() {
  const { call } = useAuth();
  const [name, setName] = useState('');
  const [sortCode, setSortCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const e = {
      name: check(() => validateName(name, 'Name')),
      sortCode: check(() => normaliseSortCode(sortCode)),
      accountNumber: check(() => normaliseAccountNumber(accountNumber)),
    };
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    setBusy(true);
    setError(null);
    try {
      const payee = await call(t => api.addPayee(t, { name, sortCode, accountNumber }));
      router.replace({ pathname: '/pay', params: { payeeId: payee.id } });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        {error ? <Banner message={error} /> : null}
        <Field label="Name on their account" value={name} onChangeText={setName} autoCapitalize="words" error={errors.name} />
        <Field
          label="Sort code"
          value={sortCode}
          onChangeText={v => setSortCode(formatSortCode(v))}
          keyboardType="number-pad"
          placeholder="00-00-00"
          maxLength={8}
          error={errors.sortCode}
        />
        <Field
          label="Account number"
          value={accountNumber}
          onChangeText={v => setAccountNumber(v.replace(/\D/g, '').slice(0, 8))}
          keyboardType="number-pad"
          placeholder="8 digits"
          error={errors.accountNumber}
        />
        <Banner tone="info" icon="shield-checkmark" message="Check these details with the person you're paying. If someone has changed their bank details by email or text, call them to confirm first." />
        <Button title="Save and continue" onPress={save} loading={busy} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
