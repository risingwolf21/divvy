import { useState } from 'react'
import { TrendingUp, TrendingDown, Minus, Plus } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { SimplifiedDebts } from '@/components/balance/SimplifiedDebts'
import { AddExpenseDialog } from '@/components/expenses/AddExpenseDialog'
import { useAuth } from '@/hooks/useAuth'
import { useBalances } from '@/hooks/useBalances'
import { useExpenses } from '@/hooks/useExpenses'
import { useFriends } from '@/hooks/useFriends'
import { formatCurrency } from '@/lib/utils'
import type { AddExpenseInput, Profile } from '@/lib/types'
import { supabase } from '@/lib/supabase'

export function Dashboard() {
  const { user, profile } = useAuth()
  const { netBalances, simplified, loading: balancesLoading, refetch: refetchBalances } =
    useBalances(user?.id ?? null) // all contexts
  const { expenses, loading: expensesLoading, refetch: refetchExpenses } =
    useExpenses(undefined, user?.id ?? null) // all expenses
  const { friends } = useFriends(user?.id ?? null)
  const [addExpenseOpen, setAddExpenseOpen] = useState(false)

  const myBalance = netBalances.find((nb) => nb.userId === user?.id)
  const netAmount = myBalance?.amount ?? 0

  // Recent 5 expenses
  const recentExpenses = expenses.slice(0, 5)

  const allProfiles: Profile[] = netBalances.map((nb) => nb.profile)

  const handleAddDirectExpense = async (input: AddExpenseInput) => {
    if (!user) return
    const { data: expense, error: expenseError } = await supabase
      .from('expenses')
      .insert({
        group_id: null,
        description: input.description,
        amount: input.amount,
        currency: input.currency,
        paid_by: input.paid_by,
        date: input.date,
        created_by: user.id,
      })
      .select()
      .single()

    if (expenseError || !expense) throw expenseError

    const { error: splitsError } = await supabase.from('expense_splits').insert(
      input.splits.map((s) => ({
        expense_id: expense.id,
        user_id: s.userId,
        amount: s.amount,
      }))
    )

    if (splitsError) {
      await supabase.from('expenses').delete().eq('id', expense.id)
      throw splitsError
    }

    refetchExpenses()
    refetchBalances()
  }

  const directParticipants: Profile[] = [
    ...(profile ? [profile] : []),
    ...friends.filter((f) => !profile || f.id !== profile.id),
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold">
            Welcome, {profile?.display_name?.split(' ')[0] ?? 'back'}
          </h1>
          <p className="text-sm text-muted-foreground">Overview of all your balances.</p>
        </div>
        <Button onClick={() => setAddExpenseOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add direct expense
        </Button>
      </div>

      {/* Net balance summary card */}
      <Card>
        <CardContent className="flex items-center gap-4 p-6">
          <div
            className={`rounded-full p-3 ${
              netAmount > 0.01
                ? 'bg-green-100 text-green-700'
                : netAmount < -0.01
                  ? 'bg-red-100 text-red-700'
                  : 'bg-muted text-muted-foreground'
            }`}
          >
            {netAmount > 0.01 ? (
              <TrendingUp className="h-6 w-6" />
            ) : netAmount < -0.01 ? (
              <TrendingDown className="h-6 w-6" />
            ) : (
              <Minus className="h-6 w-6" />
            )}
          </div>
          <div>
            {balancesLoading ? (
              <Skeleton className="h-7 w-32" />
            ) : netAmount > 0.01 ? (
              <>
                <p className="text-sm text-muted-foreground">You are owed</p>
                <p className="text-2xl font-bold text-green-600">{formatCurrency(netAmount)}</p>
              </>
            ) : netAmount < -0.01 ? (
              <>
                <p className="text-sm text-muted-foreground">You owe</p>
                <p className="text-2xl font-bold text-red-600">{formatCurrency(Math.abs(netAmount))}</p>
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">You are</p>
                <p className="text-2xl font-bold">All settled up!</p>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Simplified debts */}
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">What to pay / collect</h2>
          <SimplifiedDebts
            transactions={simplified}
            loading={balancesLoading}
            currentUserId={user?.id ?? ''}
            allProfiles={allProfiles}
            groupId={undefined}
            currency="EUR"
            onPaymentRecorded={() => {
              refetchExpenses()
              refetchBalances()
            }}
          />
        </div>

        {/* Recent expenses */}
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Recent expenses</h2>
          {expensesLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : recentExpenses.length === 0 ? (
            <div className="rounded-lg border border-dashed py-8 text-center">
              <p className="text-sm text-muted-foreground">No expenses yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {recentExpenses.map((expense) => (
                <Card key={expense.id}>
                  <CardContent className="flex items-center justify-between p-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{expense.description}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(expense.date).toLocaleDateString()}
                        {expense.group_id ? '' : ' · Direct'}
                      </p>
                    </div>
                    <div className="ml-3 shrink-0 flex items-center gap-2">
                      <span className="text-sm font-semibold">
                        {formatCurrency(expense.amount, expense.currency)}
                      </span>
                      <Badge variant={expense.paid_by === user?.id ? 'success' : 'secondary'} className="text-xs">
                        {expense.paid_by === user?.id ? 'you paid' : 'they paid'}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      <AddExpenseDialog
        open={addExpenseOpen}
        onOpenChange={setAddExpenseOpen}
        groupId={null}
        currency="EUR"
        participants={directParticipants}
        currentUserId={user?.id ?? ''}
        onAdd={handleAddDirectExpense}
      />
    </div>
  )
}
