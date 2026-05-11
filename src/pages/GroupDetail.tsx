import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, UserPlus, Crown, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Card, CardContent } from '@/components/ui/card'
import { ExpenseList } from '@/components/expenses/ExpenseList'
import { AddExpenseDialog } from '@/components/expenses/AddExpenseDialog'
import { AddMemberDialog } from '@/components/groups/AddMemberDialog'
import { SimplifiedDebts } from '@/components/balance/SimplifiedDebts'
import { useAuth } from '@/hooks/useAuth'
import { useGroups } from '@/hooks/useGroups'
import { useExpenses } from '@/hooks/useExpenses'
import { useBalances } from '@/hooks/useBalances'
import { getInitials, formatCurrency } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import type { Profile, AddExpenseInput } from '@/lib/types'

export function GroupDetail() {
  const { groupId } = useParams<{ groupId: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { toast } = useToast()
  const { groups, addMember, removeMember } = useGroups(user?.id ?? null)
  const { expenses, loading: expensesLoading, addExpense, deleteExpense, refetch: refetchExpenses } =
    useExpenses(groupId ?? null, user?.id ?? null)
  const { netBalances, simplified, loading: balancesLoading, refetch: refetchBalances } =
    useBalances(user?.id ?? null, groupId ?? null)

  const [addExpenseOpen, setAddExpenseOpen] = useState(false)
  const [addMemberOpen, setAddMemberOpen] = useState(false)

  const group = groups.find((g) => g.id === groupId)
  const myMembership = group?.group_members.find((m) => m.user_id === user?.id)
  const isAdmin = myMembership?.role === 'admin'
  const members: Profile[] = group?.group_members.map((m) => m.profiles) ?? []

  if (!group && groups.length > 0) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground">Group not found.</p>
        <Button variant="link" onClick={() => navigate('/groups')}>
          Back to groups
        </Button>
      </div>
    )
  }

  const handleAddExpense = async (input: AddExpenseInput) => {
    if (!user) return
    const { error } = await addExpense(input, user.id)
    if (error) throw error
    refetchBalances()
  }

  const handleDeleteExpense = async (id: string) => {
    const { error } = await deleteExpense(id)
    if (error) toast({ title: 'Error', description: error.message, variant: 'destructive' })
    else refetchBalances()
  }

  const handleAddMember = async (userId: string) => {
    if (!groupId) return
    const { error } = await addMember(groupId, userId)
    if (error) throw error
  }

  const handleLeave = async () => {
    if (!groupId || !user) return
    const { error } = await removeMember(groupId, user.id)
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' })
    } else {
      navigate('/groups')
    }
  }

  if (!group) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/groups')}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold truncate">{group.name}</h1>
          {group.description && (
            <p className="text-sm text-muted-foreground mt-0.5">{group.description}</p>
          )}
          <p className="text-xs text-muted-foreground mt-1">Currency: {group.currency}</p>
        </div>
      </div>

      <Tabs defaultValue="expenses">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <TabsList>
            <TabsTrigger value="expenses">Expenses</TabsTrigger>
            <TabsTrigger value="balances">Balances</TabsTrigger>
            <TabsTrigger value="members">Members</TabsTrigger>
          </TabsList>
          <Button size="sm" onClick={() => setAddExpenseOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add expense
          </Button>
        </div>

        <TabsContent value="expenses" className="mt-4">
          <ExpenseList
            expenses={expenses}
            loading={expensesLoading}
            currentUserId={user?.id ?? ''}
            onDelete={handleDeleteExpense}
          />
        </TabsContent>

        <TabsContent value="balances" className="mt-4 space-y-6">
          {/* Net balances per person */}
          {!balancesLoading && netBalances.length > 0 && (
            <div>
              <h3 className="text-sm font-medium mb-3 text-muted-foreground">Net balances</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {netBalances.map((nb) => (
                  <Card key={nb.userId} className="text-sm">
                    <CardContent className="flex items-center justify-between p-3">
                      <span>{nb.profile.display_name}</span>
                      <span
                        className={
                          nb.amount > 0.01
                            ? 'text-green-600 font-medium'
                            : nb.amount < -0.01
                              ? 'text-red-600 font-medium'
                              : 'text-muted-foreground'
                        }
                      >
                        {nb.amount > 0.01
                          ? `+${formatCurrency(nb.amount, group.currency)}`
                          : nb.amount < -0.01
                            ? formatCurrency(nb.amount, group.currency)
                            : 'Settled'}
                      </span>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Simplified debts */}
          <div>
            <h3 className="text-sm font-medium mb-3 text-muted-foreground">Simplified debts</h3>
            <SimplifiedDebts
              transactions={simplified}
              loading={balancesLoading}
              currentUserId={user?.id ?? ''}
              allProfiles={members}
              groupId={groupId ?? null}
              currency={group.currency}
              onPaymentRecorded={() => {
                refetchExpenses()
                refetchBalances()
              }}
            />
          </div>
        </TabsContent>

        <TabsContent value="members" className="mt-4">
          <div className="space-y-3">
            {group.group_members.map((m) => (
              <Card key={m.id}>
                <CardContent className="flex items-center justify-between p-3">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="text-xs bg-secondary">
                        {getInitials(m.profiles.display_name)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium">
                        {m.profiles.display_name}
                        {m.user_id === user?.id ? ' (you)' : ''}
                      </p>
                      <p className="text-xs text-muted-foreground">{m.profiles.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {m.role === 'admin' && (
                      <Badge variant="secondary" className="gap-1">
                        <Crown className="h-3 w-3" />
                        Admin
                      </Badge>
                    )}
                    {isAdmin && m.user_id !== user?.id && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => removeMember(group.id, m.user_id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}

            <div className="flex gap-2 pt-2">
              {isAdmin && (
                <Button variant="outline" size="sm" onClick={() => setAddMemberOpen(true)}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Add member
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={handleLeave} className="text-destructive hover:text-destructive">
                Leave group
              </Button>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <AddExpenseDialog
        open={addExpenseOpen}
        onOpenChange={setAddExpenseOpen}
        groupId={groupId ?? null}
        currency={group.currency}
        participants={members}
        currentUserId={user?.id ?? ''}
        onAdd={handleAddExpense}
      />

      <AddMemberDialog
        open={addMemberOpen}
        onOpenChange={setAddMemberOpen}
        groupId={groupId ?? ''}
        existingMemberIds={group.group_members.map((m) => m.user_id)}
        onAdd={handleAddMember}
      />
    </div>
  )
}
