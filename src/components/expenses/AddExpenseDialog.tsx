import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import type { Profile, SplitMode, AddExpenseInput } from '@/lib/types'

const schema = z.object({
  description: z.string().min(1, 'Description is required'),
  amount: z
    .string()
    .min(1, 'Amount is required')
    .refine((v) => !isNaN(Number(v)) && Number(v) > 0, 'Amount must be positive'),
  date: z.string().min(1, 'Date is required'),
  paid_by: z.string().min(1, 'Payer is required'),
})

type FormValues = z.infer<typeof schema>

interface AddExpenseDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupId: string | null
  currency: string
  participants: Profile[]
  currentUserId: string
  onAdd: (input: AddExpenseInput) => Promise<void>
}

export function AddExpenseDialog({
  open,
  onOpenChange,
  groupId,
  currency,
  participants,
  currentUserId,
  onAdd,
}: AddExpenseDialogProps) {
  const { toast } = useToast()
  const [splitMode, setSplitMode] = useState<SplitMode>('equal')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({})

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      description: '',
      amount: '',
      date: new Date().toISOString().split('T')[0],
      paid_by: currentUserId,
    },
  })

  const watchAmount = Number(form.watch('amount')) || 0

  // Default: all participants selected
  useEffect(() => {
    if (open) {
      setSelectedIds(participants.map((p) => p.id))
      setSplitMode('equal')
      setExactAmounts({})
      form.reset({
        description: '',
        amount: '',
        date: new Date().toISOString().split('T')[0],
        paid_by: currentUserId,
      })
    }
  }, [open, participants, currentUserId, form])

  const toggleParticipant = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    )
  }

  const computeSplits = (amount: number) => {
    if (selectedIds.length === 0) return []

    if (splitMode === 'equal') {
      const each = Math.round((amount / selectedIds.length) * 100) / 100
      return selectedIds.map((userId, idx) => ({
        userId,
        amount: idx === selectedIds.length - 1
          ? Math.round((amount - each * (selectedIds.length - 1)) * 100) / 100
          : each,
      }))
    }

    if (splitMode === 'exact') {
      return selectedIds.map((userId) => ({
        userId,
        amount: parseFloat(exactAmounts[userId] ?? '0') || 0,
      }))
    }

    // percentage
    return selectedIds.map((userId) => ({
      userId,
      amount: Math.round((amount * (parseFloat(exactAmounts[userId] ?? '0') / 100)) * 100) / 100,
    }))
  }

  const validateSplits = (amount: number) => {
    const splits = computeSplits(amount)
    if (splits.length === 0) return 'Select at least one participant'

    if (splitMode === 'exact') {
      const total = splits.reduce((sum, s) => sum + s.amount, 0)
      if (Math.abs(total - amount) > 0.02) {
        return `Splits total ${total.toFixed(2)} but expense is ${amount.toFixed(2)}`
      }
    }
    if (splitMode === 'percentage') {
      const total = selectedIds.reduce((sum, id) => sum + (parseFloat(exactAmounts[id] ?? '0') || 0), 0)
      if (Math.abs(total - 100) > 0.01) {
        return `Percentages total ${total.toFixed(1)}% — must equal 100%`
      }
    }
    return null
  }

  const onSubmit = async (values: FormValues) => {
    const parsedAmount = Number(values.amount)
    const splitError = validateSplits(parsedAmount)
    if (splitError) {
      toast({ title: 'Invalid splits', description: splitError, variant: 'destructive' })
      return
    }

    const splits = computeSplits(parsedAmount)
    try {
      await onAdd({
        group_id: groupId,
        description: values.description,
        amount: parsedAmount,
        currency,
        paid_by: values.paid_by,
        date: values.date,
        splits,
      })
      onOpenChange(false)
    } catch {
      toast({ title: 'Error', description: 'Failed to add expense.', variant: 'destructive' })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add expense</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Input placeholder="Dinner, groceries..." {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amount ({currency})</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" placeholder="0.00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="paid_by"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Paid by</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Who paid?" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {participants.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.display_name} {p.id === currentUserId ? '(you)' : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Split configuration */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <FormLabel>Split</FormLabel>
                <Tabs value={splitMode} onValueChange={(v) => setSplitMode(v as SplitMode)}>
                  <TabsList className="h-7">
                    <TabsTrigger value="equal" className="text-xs px-2 h-6">Equal</TabsTrigger>
                    <TabsTrigger value="exact" className="text-xs px-2 h-6">Exact</TabsTrigger>
                    <TabsTrigger value="percentage" className="text-xs px-2 h-6">%</TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>

              <div className="space-y-2 rounded-md border p-3">
                {participants.map((p) => {
                  const isSelected = selectedIds.includes(p.id)
                  const equalShare =
                    selectedIds.length > 0 && watchAmount > 0
                      ? (watchAmount / selectedIds.length).toFixed(2)
                      : '0.00'

                  return (
                    <div key={p.id} className="flex items-center gap-3">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleParticipant(p.id)}
                      />
                      <span className="flex-1 text-sm">
                        {p.display_name}
                        {p.id === currentUserId ? ' (you)' : ''}
                      </span>
                      {isSelected && splitMode === 'equal' && (
                        <span className="text-sm text-muted-foreground">{currency} {equalShare}</span>
                      )}
                      {isSelected && (splitMode === 'exact' || splitMode === 'percentage') && (
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          className="w-24 h-7 text-sm"
                          placeholder={splitMode === 'percentage' ? '%' : '0.00'}
                          value={exactAmounts[p.id] ?? ''}
                          onChange={(e) =>
                            setExactAmounts((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Adding...' : 'Add expense'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
