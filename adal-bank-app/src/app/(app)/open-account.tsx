import { router } from 'expo-router';
import { useState } from 'react';

import { api, type AccountType } from '../../api/index.ts';
import { useAuth } from '../../auth/AuthProvider.tsx';
import { accountTypeInfo } from '../../core/bank.ts';
import { errorMessage } from '../../hooks/useData.ts';
import { Group } from '../../ui/bank.tsx';
import { Banner, Button, Field, ListRow, Screen, SectionTitle, T } from '../../ui/components.tsx';

const OPTIONS: { type: AccountType; blurb: string }[] = [
  { type: 'savings', blurb: 'Pay in and take out whenever you like.' },
  { type: 'isa', blurb: 'Tax-free interest. One per tax year.' },
];

export default function OpenAccount() {
  const { call } = useAuth();
  const [type, setType] = useState<AccountType>('savings');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const acc = await call(t => api.openAccount(t, { type, name: name.trim() || undefined }));
      router.replace({ pathname: '/account/[id]', params: { id: acc.id } });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      {error ? <Banner message={error} /> : null}
      <SectionTitle>Account type</SectionTitle>
      <Group>
        {OPTIONS.map((o, i) => {
          const info = accountTypeInfo(o.type);
          return (
            <ListRow
              key={o.type}
              icon={o.type === 'isa' ? 'umbrella' : 'leaf'}
              title={`${info.label} · ${info.rate.toFixed(2)}% AER`}
              subtitle={o.blurb}
              selected={type === o.type}
              onPress={() => setType(o.type)}
              first={i === 0}
              last={i === OPTIONS.length - 1}
            />
          );
        })}
      </Group>
      <Field label="Name it (optional)" value={name} onChangeText={setName} placeholder="e.g. Holiday fund" maxLength={40} />
      <T variant="small">Rates are variable. Interest is calculated daily and paid monthly.</T>
      <Button title="Open account" onPress={open} loading={busy} />
    </Screen>
  );
}
