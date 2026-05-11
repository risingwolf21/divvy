import { Trash2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { formatCurrency } from '@/lib/utils'
import type { ExpenseWithDetails } from '@/lib/types'

interface ExpenseListProps {
  expenses: ExpenseWithDetails[]
  loading: boolean
  currentUserId: string
  onDelete: (id: string) => Promise<void>
}

export function ExpenseList({ expenses, loading, currentUserId, onDelete }: ExpenseListProps) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <Skeleton key={i} className="h-20" />
        ))}
      </div>
    )
  }

  if (expenses.length === 0) {
    return (
      <div className="rounded-lg border border-dashed py-12 text-center">
        <p className="text-muted-foreground text-sm">No expenses yet. Add the first one!</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {expenses.map((expense) => {
        const myShare = expense.expense_splits.find((s) => s.user_id === currentUserId)
        const iPaid = expense.paid_by === currentUserId
        const payerName = expense.payer?.display_name ?? 'Unknown'

        return (
          <Card key={expense.id}>
            <CardContent className="flex items-start justify-between p-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-medium text-sm">{expense.description}</p>
                  <Badge variant="secondary" className="text-xs">
                    {new Date(expense.date).toLocaleDateString()}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {iPaid ? 'You paid' : `${payerName} paid`}{' '}
                  {formatCurrency(expense.amount, expense.currency)}
                </p>
                {myShare && (
                  <p className="text-xs mt-0.5">
                    {iPaid ? (
                      <span className="text-green-600">
                        You are owed {formatCurrency(expense.amount - myShare.amount, expense.currency)}
                      </span>
                    ) : (
                      <span className="text-red-600">
                        Your share: {formatCurrency(myShare.amount, expense.currency)}
                      </span>
                    )}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 ml-4 shrink-0">
                <span className="text-sm font-semibold">
                  {formatCurrency(expense.amount, expense.currency)}
                </span>
                {expense.created_by === currentUserId && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete expense?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This will permanently delete "{expense.description}" and all its splits. This cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          onClick={() => onDelete(expense.id)}
                        >
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
