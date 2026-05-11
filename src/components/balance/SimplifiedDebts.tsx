import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { RecordPaymentDialog } from '@/components/payments/RecordPaymentDialog'
import { formatCurrency } from '@/lib/utils'
import type { Profile, SimplifiedTransaction } from '@/lib/types'

interface SimplifiedDebtsProps {
  transactions: SimplifiedTransaction[]
  loading: boolean
  currentUserId: string
  allProfiles: Profile[]
  groupId?: string | null
  currency: string
  onPaymentRecorded: () => void
}

export function SimplifiedDebts({
  transactions,
  loading,
  currentUserId,
  allProfiles,
  groupId,
  currency,
  onPaymentRecorded,
}: SimplifiedDebtsProps) {
  const [paymentTarget, setPaymentTarget] = useState<{ profile: Profile; amount: number } | null>(null)

  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(2)].map((_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    )
  }

  if (transactions.length === 0) {
    return (
      <div className="rounded-lg border border-dashed py-12 text-center">
        <p className="text-green-600 font-medium text-sm">All settled up!</p>
        <p className="text-muted-foreground text-xs mt-1">No outstanding debts.</p>
      </div>
    )
  }

  return (
    <>
      <div className="space-y-3">
        {transactions.map((tx, i) => {
          const iAmDebtor = tx.from.id === currentUserId
          const iAmCreditor = tx.to.id === currentUserId

          return (
            <Card key={i} className={iAmDebtor ? 'border-red-200 bg-red-50/50' : iAmCreditor ? 'border-green-200 bg-green-50/50' : ''}>
              <CardContent className="flex items-center justify-between p-4">
                <div className="flex items-center gap-2 text-sm flex-wrap">
                  <span className="font-medium">
                    {iAmDebtor ? 'You' : tx.from.display_name}
                  </span>
                  <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="font-medium">
                    {iAmCreditor ? 'you' : tx.to.display_name}
                  </span>
                  <span className="font-semibold ml-1">
                    {formatCurrency(tx.amount, currency)}
                  </span>
                </div>
                {iAmDebtor && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-4 shrink-0"
                    onClick={() => setPaymentTarget({ profile: tx.to, amount: tx.amount })}
                  >
                    Pay
                  </Button>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {paymentTarget && (
        <RecordPaymentDialog
          open={!!paymentTarget}
          onOpenChange={(open) => !open && setPaymentTarget(null)}
          payees={allProfiles}
          currentUserId={currentUserId}
          groupId={groupId}
          currency={currency}
          defaultToUser={paymentTarget.profile}
          onSuccess={onPaymentRecorded}
        />
      )}
    </>
  )
}
