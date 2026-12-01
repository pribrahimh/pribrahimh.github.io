/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as bank from '../src/core/bank.ts';

const NOW = '2026-06-15T12:00:00.000Z';
let seed = 1;
const rng = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
const ctx = { now: NOW, rng };

function setup() {
  let s = bank.emptyState();
  const creds = { salt: 'aa', hash: 'bb', iterations: 1 };
  s = bank.registerUser(s, { username: 'alice', name: 'Alice Smith', ...creds }, { ...ctx, seed: true });
  s = bank.registerUser(s, { username: 'bob', name: 'Bob Jones', ...creds }, { ...ctx, seed: false });
  const [aCur, aSav] = bank.userAccounts(s, 'alice');
  const [bCur] = bank.userAccounts(s, 'bob');
  return { s, aCur, aSav, bCur };
}

test('parseAmount handles pounds, pence and formatting', () => {
  assert.equal(bank.parseAmount('12'), 1200);
  assert.equal(bank.parseAmount('12.5'), 1250);
  assert.equal(bank.parseAmount('£1,234.56'), 123456);
  assert.equal(bank.parseAmount(' 0.01 '), 1);
  for (const bad of ['', 'abc', '1.234', '-5', '0', '0.00', '1e3', '25000.01']) {
    assert.throws(() => bank.parseAmount(bad), bank.BankError, bad);
  }
});

test('toPence enforces limits on integers too', () => {
  assert.equal(bank.toPence(500), 500);
  assert.throws(() => bank.toPence(0), bank.BankError);
  assert.throws(() => bank.toPence(-1), bank.BankError);
  assert.throws(() => bank.toPence(bank.MAX_SINGLE_AMOUNT + 1), bank.BankError);
});

test('formatMoney', () => {
  assert.equal(bank.formatMoney(0), '£0.00');
  assert.equal(bank.formatMoney(123456789), '£1,234,567.89');
  assert.equal(bank.formatMoney(-1205), '-£12.05');
  assert.equal(bank.formatMoney(500, { sign: true }), '+£5.00');
});

test('validators', () => {
  assert.equal(bank.normaliseSortCode('123456'), '12-34-56');
  assert.equal(bank.normaliseSortCode('12 34 56'), '12-34-56');
  assert.throws(() => bank.normaliseSortCode('12-34-5'));
  assert.equal(bank.normaliseAccountNumber('1234 5678'), '12345678');
  assert.throws(() => bank.normaliseAccountNumber('1234567'));
  assert.throws(() => bank.validatePassword('short1'));
  assert.throws(() => bank.validatePassword('longbutnodigits'));
  assert.equal(bank.validatePassword('longenough1'), 'longenough1');
  assert.throws(() => bank.validateUsername('Al'));
  assert.equal(bank.validateName("  Seán   O'Neil "), "Seán O'Neil");
  assert.throws(() => bank.validateName('<script>'));
  assert.throws(() => bank.validateReference('this reference is far too long'));
  assert.throws(() => bank.validateReference('<b>'));
});

test('register opens two accounts and seeds consistent balances', () => {
  const { s, aCur, aSav, bCur } = setup();
  assert.equal(aCur.type, 'current');
  assert.equal(aSav.type, 'savings');
  assert.notEqual(aCur.number, aSav.number);
  assert.match(aCur.number, /^\d{8}$/);
  assert.equal(bCur.balance, 0);
  for (const acc of [aCur, aSav]) {
    const sum = acc.txns.reduce((t, x) => t + x.amount, 0);
    assert.equal(acc.balance, sum);
    assert.equal(acc.txns[0].balanceAfter, acc.balance);
    for (let i = 1; i < acc.txns.length; i++) assert.ok(acc.txns[i - 1].date >= acc.txns[i].date);
  }
  assert.equal(aSav.balance, 50_000);
  assert.throws(() => bank.registerUser(s, { username: 'alice', name: 'X Y', salt: '', hash: '', iterations: 1 }, ctx), /taken/);
});

test('transfer between own accounts moves money and does not mutate input', () => {
  const { s, aCur, aSav } = setup();
  const before = JSON.stringify(s);
  const { state } = bank.transfer(s, 'alice', { fromId: aCur.id, toId: aSav.id, amount: '100.00', reference: 'rainy day' }, ctx);
  assert.equal(JSON.stringify(s), before);
  assert.equal(state.accounts[aCur.id].balance, aCur.balance - 10_000);
  assert.equal(state.accounts[aSav.id].balance, aSav.balance + 10_000);
  assert.equal(state.accounts[aCur.id].txns[0].external, undefined);
  assert.equal(bank.paidToday(state, 'alice', NOW), 0);
});

test('transfer to another customer by account number', () => {
  const { s, aCur, bCur } = setup();
  const { state } = bank.transfer(s, 'alice', { fromId: aCur.id, toNumber: bCur.number, amount: 2500 }, ctx);
  assert.equal(state.accounts[bCur.id].balance, 2500);
  assert.equal(state.accounts[bCur.id].txns[0].description, 'From Alice Smith');
  assert.equal(state.accounts[aCur.id].txns[0].description, 'To Bob Jones');
  assert.equal(bank.paidToday(state, 'alice', NOW), 2500);
});

test('transfer rules: ownership, funds, overdraft, same account, limits', () => {
  const { s, aCur, aSav, bCur } = setup();
  // Bob can't spend from Alice's account, and the error doesn't confirm it exists.
  assert.throws(() => bank.transfer(s, 'bob', { fromId: aCur.id, toId: bCur.id, amount: 1 }, ctx), /Account not found/);
  assert.throws(() => bank.transfer(s, 'alice', { fromId: aCur.id, toId: aCur.id, amount: 1 }, ctx), /different/);
  assert.throws(() => bank.transfer(s, 'alice', { fromId: aSav.id, toId: aCur.id, amount: aSav.balance + 1 }, ctx), /Not enough/);
  // Current account can use the overdraft.
  const all = aCur.balance + bank.CURRENT_OVERDRAFT;
  const { state } = bank.transfer(s, 'alice', { fromId: aCur.id, toId: aSav.id, amount: Math.min(all, bank.MAX_SINGLE_AMOUNT) }, ctx);
  assert.ok(state.accounts[aCur.id].balance >= -bank.CURRENT_OVERDRAFT);
  assert.throws(() => bank.transfer(s, 'alice', { fromId: aCur.id, toNumber: '00000000', amount: 1 }, ctx), /No open/);
});

test('daily payment limit counts only payments to others', () => {
  let { s, aCur, aSav, bCur } = setup();
  // Fund Alice's savings enough to hit the limit.
  s.accounts[aSav.id].balance = 5_000_000;
  s = bank.transfer(s, 'alice', { fromId: aSav.id, toNumber: bCur.number, amount: bank.DAILY_PAYMENT_LIMIT - 100 }, ctx).state;
  s = bank.transfer(s, 'alice', { fromId: aSav.id, toId: aCur.id, amount: 100_000 }, ctx).state; // own move is fine
  assert.throws(() => bank.transfer(s, 'alice', { fromId: aSav.id, toNumber: bCur.number, amount: 101 }, ctx), /daily payment limit/);
  // Next day the limit resets.
  const tomorrow = { ...ctx, now: '2026-06-16T09:00:00.000Z' };
  assert.doesNotThrow(() => bank.transfer(s, 'alice', { fromId: aSav.id, toNumber: bCur.number, amount: 101 }, tomorrow));
});

test('payees: add, duplicate, pay externally, pay an Adal customer, remove', () => {
  let { s, aCur, bCur } = setup();
  const r1 = bank.addPayee(s, 'alice', { name: 'Landlord Ltd', sortCode: '20 00 00', accountNumber: '55779911' }, ctx);
  s = r1.state;
  assert.equal(r1.payee.sortCode, '20-00-00');
  assert.throws(() => bank.addPayee(s, 'alice', { name: 'Dup', sortCode: '200000', accountNumber: '55779911' }, ctx), /already/);

  const paid = bank.payPayee(s, 'alice', { fromId: aCur.id, payeeId: r1.payee.id, amount: '50', reference: 'June', category: 'Bills' }, ctx);
  assert.equal(paid.state.accounts[aCur.id].balance, aCur.balance - 5000);
  assert.equal(paid.txn.description, 'Landlord Ltd - June');
  assert.equal(paid.txn.external, true);
  s = paid.state;

  const r2 = bank.addPayee(s, 'alice', { name: 'Bob', sortCode: bank.SORT_CODE, accountNumber: bCur.number }, ctx);
  s = bank.payPayee(r2.state, 'alice', { fromId: aCur.id, payeeId: r2.payee.id, amount: 700 }, ctx).state;
  assert.equal(s.accounts[bCur.id].balance, 700);

  s = bank.removePayee(s, 'alice', r1.payee.id);
  assert.equal(s.users.alice.payees.length, 1);
  assert.throws(() => bank.payPayee(s, 'alice', { fromId: aCur.id, payeeId: r1.payee.id, amount: 1 }, ctx), /Payee not found/);
  assert.throws(() => bank.payPayee(s, 'bob', { fromId: bCur.id, payeeId: r2.payee.id, amount: 1 }, ctx), /Payee not found/);
});

test('open, rename, close accounts and card freeze', () => {
  let { s, aCur, aSav } = setup();
  const r = bank.openAccount(s, 'alice', { type: 'isa' }, ctx);
  s = r.state;
  assert.equal(r.account.name, 'Cash ISA');
  assert.throws(() => bank.openAccount(s, 'alice', { type: 'isa' }, ctx), /one Cash ISA/);
  assert.throws(() => bank.openAccount(s, 'alice', { type: 'current' }, ctx));
  s = bank.renameAccount(s, 'alice', r.account.id, 'House deposit');
  assert.equal(s.accounts[r.account.id].name, 'House deposit');
  assert.throws(() => bank.closeAccount(s, 'alice', aCur.id), /can't be closed/);
  assert.throws(() => bank.closeAccount(s, 'alice', aSav.id), /Move the balance/);
  s = bank.closeAccount(s, 'alice', r.account.id);
  assert.equal(s.accounts[r.account.id].closed, true);
  assert.throws(() => bank.transfer(s, 'alice', { fromId: aCur.id, toId: r.account.id, amount: 1 }, ctx), /closed/);
  s = bank.setCardFrozen(s, 'alice', aCur.id, true);
  assert.equal(s.accounts[aCur.id].cardFrozen, true);
  assert.throws(() => bank.setCardFrozen(s, 'alice', aSav.id, true), /Only current/);
  assert.throws(() => bank.renameAccount(s, 'bob', aCur.id, 'Mine now'), /not found/);
});

test('insights: spending by category excludes savings moves and income', () => {
  const { s } = setup();
  const accts = bank.userAccounts(s, 'alice');
  const spend = bank.spendingByCategory(accts, NOW);
  assert.ok(!spend.some(x => x.category === 'Savings' || x.category === 'Income'));
  assert.equal(spend[0].category, 'Bills');
  for (let i = 1; i < spend.length; i++) assert.ok(spend[i - 1].total >= spend[i].total);
  const { moneyIn, moneyOut } = bank.cashflow(accts, NOW);
  assert.equal(moneyOut, spend.reduce((t, x) => t + x.total, 0));
  assert.ok(moneyIn > 0);
});

test('filterTransactions', () => {
  const { aCur } = setup();
  assert.ok(bank.filterTransactions(aCur.txns, { direction: 'in' }).every(t => t.amount > 0));
  assert.ok(bank.filterTransactions(aCur.txns, { direction: 'out' }).every(t => t.amount < 0));
  assert.deepEqual(bank.filterTransactions(aCur.txns, { query: 'tesco' }).map(t => t.description), ['Tesco Stores']);
  assert.ok(bank.filterTransactions(aCur.txns, { category: 'Groceries' }).length >= 4);
});

test('CSV export quotes text and neutralises formulas', () => {
  const { aCur } = setup();
  const acc = structuredClone(aCur);
  acc.txns.unshift({ ...acc.txns[0], description: '=HYPERLINK("x")', amount: -100 });
  const csv = bank.toCSV(acc);
  const lines = csv.trim().split('\r\n');
  assert.equal(lines[0], 'Date,Description,Category,Amount,Balance');
  assert.match(lines[1], /"'=HYPERLINK\(""x""\)"/);
  assert.match(lines[1], /,-1\.00,/);
  assert.equal(lines.length, acc.txns.length + 1);
});
