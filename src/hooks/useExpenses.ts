import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { ExpenseWithDetails, AddExpenseInput } from '@/lib/types'

export function useExpenses(groupId: string | null | undefined, userId: string | null) {
  const [expenses, setExpenses] = useState<ExpenseWithDetails[]>([])
  const [loading, setLoading] = useState(true)

  const fetchExpenses = useCallback(async () => {
    if (!userId) {
      setLoading(false)
      return
    }
    setLoading(true)

    let query = supabase
      .from('expenses')
      .select(`*, expense_splits(*, profiles(*)), payer:profiles!expenses_paid_by_fkey(*)`)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })

    if (groupId !== undefined) {
      if (groupId) {
        query = query.eq('group_id', groupId)
      } else {
        query = query.is('group_id', null)
      }
    }

    const { data } = await query
    setExpenses((data ?? []) as ExpenseWithDetails[])
    setLoading(false)
  }, [groupId, userId])

  useEffect(() => {
    fetchExpenses()
  }, [fetchExpenses])

  const addExpense = async (input: AddExpenseInput, creatorId: string) => {
    const { data: expense, error: expenseError } = await supabase
      .from('expenses')
      .insert({
        group_id: input.group_id,
        description: input.description,
        amount: input.amount,
        currency: input.currency,
        paid_by: input.paid_by,
        date: input.date,
        created_by: creatorId,
      })
      .select()
      .single()

    if (expenseError || !expense) return { error: expenseError }

    const { error: splitsError } = await supabase.from('expense_splits').insert(
      input.splits.map((s) => ({
        expense_id: expense.id,
        user_id: s.userId,
        amount: s.amount,
      }))
    )

    if (splitsError) {
      // Roll back the expense if splits failed
      await supabase.from('expenses').delete().eq('id', expense.id)
      return { error: splitsError }
    }

    await fetchExpenses()
    return { data: expense, error: null }
  }

  const deleteExpense = async (expenseId: string) => {
    const { error } = await supabase.from('expenses').delete().eq('id', expenseId)
    if (!error) await fetchExpenses()
    return { error }
  }

  return { expenses, loading, addExpense, deleteExpense, refetch: fetchExpenses }
}
