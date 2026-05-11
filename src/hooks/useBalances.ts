import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { computeNetBalances, simplifyDebts } from '@/lib/debt-simplification'
import type { Profile, SimplifiedTransaction, NetBalance } from '@/lib/types'

export function useBalances(userId: string | null, groupId?: string | null) {
  const [netBalances, setNetBalances] = useState<NetBalance[]>([])
  const [simplified, setSimplified] = useState<SimplifiedTransaction[]>([])
  const [loading, setLoading] = useState(true)

  const compute = useCallback(async () => {
    if (!userId) {
      setLoading(false)
      return
    }
    setLoading(true)

    // Fetch relevant expenses
    let expenseQuery = supabase.from('expenses').select('id, amount, paid_by, group_id')
    if (groupId !== undefined) {
      if (groupId) expenseQuery = expenseQuery.eq('group_id', groupId)
      else expenseQuery = expenseQuery.is('group_id', null)
    }
    const { data: expenses } = await expenseQuery

    const expenseIds = (expenses ?? []).map((e) => e.id)

    // Fetch splits for those expenses
    const { data: splits } =
      expenseIds.length > 0
        ? await supabase
            .from('expense_splits')
            .select('expense_id, user_id, amount')
            .in('expense_id', expenseIds)
        : { data: [] }

    // Fetch relevant payments
    let paymentQuery = supabase.from('payments').select('from_user, to_user, amount')
    if (groupId !== undefined) {
      if (groupId) paymentQuery = paymentQuery.eq('group_id', groupId)
      else paymentQuery = paymentQuery.is('group_id', null)
    }
    const { data: payments } = await paymentQuery

    // Collect all user IDs involved
    const userIdSet = new Set<string>()
    for (const e of expenses ?? []) userIdSet.add(e.paid_by)
    for (const s of splits ?? []) userIdSet.add(s.user_id)
    for (const p of payments ?? []) {
      userIdSet.add(p.from_user)
      userIdSet.add(p.to_user)
    }
    const allUserIds = Array.from(userIdSet)

    if (allUserIds.length === 0) {
      setNetBalances([])
      setSimplified([])
      setLoading(false)
      return
    }

    // Fetch profiles
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('*')
      .in('id', allUserIds)

    const profileMap = new Map<string, Profile>()
    for (const p of profilesData ?? []) profileMap.set(p.id, p as Profile)

    const balanceMap = computeNetBalances({
      expenses: expenses ?? [],
      splits: splits ?? [],
      payments: payments ?? [],
      userIds: allUserIds,
    })

    const netBalanceArray: NetBalance[] = Array.from(balanceMap.entries())
      .map(([uid, amount]) => ({ userId: uid, profile: profileMap.get(uid)!, amount }))
      .filter((nb) => nb.profile)

    setNetBalances(netBalanceArray)
    setSimplified(simplifyDebts(balanceMap, profileMap))
    setLoading(false)
  }, [userId, groupId])

  useEffect(() => {
    compute()
  }, [compute])

  return { netBalances, simplified, loading, refetch: compute }
}
