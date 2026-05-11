import { useState } from 'react'
import { Search } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { supabase } from '@/lib/supabase'
import { getInitials } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'
import type { Profile } from '@/lib/types'

interface AddMemberDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: string
  existingMemberIds: string[]
  onAdd: (userId: string) => Promise<void>
}

export function AddMemberDialog({
  open,
  onOpenChange,
  existingMemberIds,
  onAdd,
}: AddMemberDialogProps) {
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Profile[]>([])
  const [searching, setSearching] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)

  const search = async () => {
    if (query.length < 2) return
    setSearching(true)
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .or(`email.ilike.%${query}%,display_name.ilike.%${query}%`)
      .limit(10)
    setResults(
      ((data ?? []) as Profile[]).filter((p) => !existingMemberIds.includes(p.id))
    )
    setSearching(false)
  }

  const handleAdd = async (profile: Profile) => {
    setAdding(profile.id)
    try {
      await onAdd(profile.id)
      setResults((prev) => prev.filter((p) => p.id !== profile.id))
      toast({ title: `${profile.display_name} added to group` })
    } catch {
      toast({ title: 'Error', description: 'Failed to add member.', variant: 'destructive' })
    }
    setAdding(null)
  }

  const handleClose = () => {
    setQuery('')
    setResults([])
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add member</DialogTitle>
          <DialogDescription>Search by name or email address.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input
            placeholder="Search by name or email..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
          />
          <Button variant="outline" size="icon" onClick={search} disabled={searching}>
            <Search className="h-4 w-4" />
          </Button>
        </div>
        <div className="space-y-2 max-h-60 overflow-y-auto">
          {results.length === 0 && query.length >= 2 && !searching && (
            <p className="text-sm text-muted-foreground text-center py-4">No users found.</p>
          )}
          {results.map((profile) => (
            <div
              key={profile.id}
              className="flex items-center justify-between rounded-md border p-3"
            >
              <div className="flex items-center gap-3">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs bg-secondary">
                    {getInitials(profile.display_name)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="text-sm font-medium">{profile.display_name}</p>
                  <p className="text-xs text-muted-foreground">{profile.email}</p>
                </div>
              </div>
              <Button
                size="sm"
                onClick={() => handleAdd(profile)}
                disabled={adding === profile.id}
              >
                {adding === profile.id ? 'Adding...' : 'Add'}
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
