import { useState } from 'react'
import { Search, UserPlus, Users, Plus } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { AddExpenseDialog } from '@/components/expenses/AddExpenseDialog'
import { SimplifiedDebts } from '@/components/balance/SimplifiedDebts'
import { useAuth } from '@/hooks/useAuth'
import { useFriends } from '@/hooks/useFriends'
import { useBalances } from '@/hooks/useBalances'
import { useExpenses } from '@/hooks/useExpenses'
import { getInitials } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import type { Profile, AddExpenseInput } from '@/lib/types'
import { supabase } from '@/lib/supabase'

export function Friends() {
  const { user, profile } = useAuth()
  const { toast } = useToast()
  const { friends, loading, addFriend, searchUsers } = useFriends(user?.id ?? null)
  const { simplified, loading: balancesLoading, refetch: refetchBalances } =
    useBalances(user?.id ?? null, null) // direct expenses only

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Profile[]>([])
  const [searching, setSearching] = useState(false)
  const [addExpenseOpen, setAddExpenseOpen] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)

  const { refetch: refetchExpenses } = useExpenses(null, user?.id ?? null)

  const handleSearch = async () => {
    if (query.length < 2) return
    setSearching(true)
    const found = await searchUsers(query)
    setResults(found.filter((p) => !friends.find((f) => f.id === p.id)))
    setSearching(false)
  }

  const handleAddFriend = async (friendProfile: Profile) => {
    setAdding(friendProfile.id)
    const { error } = await addFriend(friendProfile.id)
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' })
    } else {
      toast({ title: `${friendProfile.display_name} added as friend!` })
      setResults((prev) => prev.filter((p) => p.id !== friendProfile.id))
    }
    setAdding(null)
  }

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
          <h1 className="text-2xl font-bold">Friends</h1>
          <p className="text-sm text-muted-foreground">Manage friends and direct expenses.</p>
        </div>
        <Button onClick={() => setAddExpenseOpen(true)} disabled={friends.length === 0}>
          <Plus className="mr-2 h-4 w-4" />
          Direct expense
        </Button>
      </div>

      {/* Search for new friends */}
      <div className="rounded-lg border p-4 space-y-3">
        <h2 className="text-sm font-medium">Find & add friends</h2>
        <div className="flex gap-2">
          <Input
            placeholder="Search by name or email..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          />
          <Button variant="outline" size="icon" onClick={handleSearch} disabled={searching}>
            <Search className="h-4 w-4" />
          </Button>
        </div>
        {results.length > 0 && (
          <div className="space-y-2">
            {results.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-md border p-3">
                <div className="flex items-center gap-3">
                  <Avatar className="h-8 w-8">
                    <AvatarFallback className="text-xs bg-secondary">
                      {getInitials(p.display_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-medium">{p.display_name}</p>
                    <p className="text-xs text-muted-foreground">{p.email}</p>
                  </div>
                </div>
                <Button size="sm" onClick={() => handleAddFriend(p)} disabled={adding === p.id}>
                  <UserPlus className="mr-1.5 h-3.5 w-3.5" />
                  {adding === p.id ? 'Adding...' : 'Add'}
                </Button>
              </div>
            ))}
          </div>
        )}
        {results.length === 0 && query.length >= 2 && !searching && (
          <p className="text-sm text-muted-foreground">No users found.</p>
        )}
      </div>

      {/* Direct balances */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Direct balances</h2>
        <SimplifiedDebts
          transactions={simplified}
          loading={balancesLoading}
          currentUserId={user?.id ?? ''}
          allProfiles={directParticipants}
          groupId={null}
          currency="EUR"
          onPaymentRecorded={() => {
            refetchExpenses()
            refetchBalances()
          }}
        />
      </div>

      {/* Friends list */}
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Your friends</h2>
        {loading ? (
          <div className="space-y-2">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-16" />
            ))}
          </div>
        ) : friends.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-12 text-center">
            <Users className="mb-3 h-10 w-10 text-muted-foreground" />
            <p className="font-medium text-sm">No friends yet</p>
            <p className="text-xs text-muted-foreground mt-1">
              Search above to find and add friends.
            </p>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {friends.map((f) => (
              <Card key={f.id}>
                <CardContent className="flex items-center gap-3 p-3">
                  <Avatar className="h-9 w-9">
                    <AvatarFallback className="text-sm bg-secondary">
                      {getInitials(f.display_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{f.display_name}</p>
                    <p className="text-xs text-muted-foreground truncate">{f.email}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs shrink-0">Friend</Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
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

