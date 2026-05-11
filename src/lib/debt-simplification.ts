import type { Profile, SimplifiedTransaction } from './types'

const EPSILON = 0.001

/**
 * Compute net balance per user from raw expense/split/payment data.
 * Positive = user is owed money (creditor).
 * Negative = user owes money (debtor).
 */
export function computeNetBalances(params: {
  expenses: Array<{ id: string; amount: number; paid_by: string }>
  splits: Array<{ expense_id: string; user_id: string; amount: number }>
  payments: Array<{ from_user: string; to_user: string; amount: number }>
  userIds: string[]
}): Map<string, number> {
  const { expenses, splits, payments, userIds } = params
  const balances = new Map<string, number>()

  for (const uid of userIds) {
    balances.set(uid, 0)
  }

  // Credit the payer the full expense amount
  for (const expense of expenses) {
    const current = balances.get(expense.paid_by) ?? 0
    balances.set(expense.paid_by, current + Number(expense.amount))
  }

  // Debit each user for their split share
  for (const split of splits) {
    const current = balances.get(split.user_id) ?? 0
    balances.set(split.user_id, current - Number(split.amount))
  }

  // When from_user pays to_user externally:
  //   from_user's debt decreases (+), to_user's credit decreases (-)
  for (const payment of payments) {
    const fromCurrent = balances.get(payment.from_user) ?? 0
    const toCurrent = balances.get(payment.to_user) ?? 0
    balances.set(payment.from_user, fromCurrent + Number(payment.amount))
    balances.set(payment.to_user, toCurrent - Number(payment.amount))
  }

  return balances
}

/**
 * Greedy two-pointer debt simplification.
 * Minimises the number of settlement transactions (heuristic, NP-hard optimal).
 */
export function simplifyDebts(
  balances: Map<string, number>,
  profiles: Map<string, Profile>
): SimplifiedTransaction[] {
  // Filter near-zero balances
  const nonZero = Array.from(balances.entries()).filter(([, amt]) => Math.abs(amt) > EPSILON)

  const debtors: [string, number][] = nonZero
    .filter(([, amt]) => amt < 0)
    .sort((a, b) => a[1] - b[1]) // most negative first

  const creditors: [string, number][] = nonZero
    .filter(([, amt]) => amt > 0)
    .sort((a, b) => b[1] - a[1]) // most positive first

  const transactions: SimplifiedTransaction[] = []
  let di = 0
  let ci = 0

  while (di < debtors.length && ci < creditors.length) {
    const [debtorId, debtorAmt] = debtors[di]
    const [creditorId, creditorAmt] = creditors[ci]

    const settleAmount = Math.min(Math.abs(debtorAmt), creditorAmt)
    const rounded = Math.round(settleAmount * 100) / 100

    const from = profiles.get(debtorId)
    const to = profiles.get(creditorId)

    if (from && to && rounded > EPSILON) {
      transactions.push({ from, to, amount: rounded })
    }

    debtors[di] = [debtorId, debtorAmt + settleAmount]
    creditors[ci] = [creditorId, creditorAmt - settleAmount]

    if (Math.abs(debtors[di][1]) < EPSILON) di++
    if (Math.abs(creditors[ci][1]) < EPSILON) ci++
  }

  return transactions
}
