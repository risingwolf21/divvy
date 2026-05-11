import { useNavigate } from 'react-router-dom'
import { Users } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, getInitials } from '@/lib/utils'
import type { GroupWithMembers } from '@/lib/types'

interface GroupCardProps {
  group: GroupWithMembers
  userBalance?: number
}

export function GroupCard({ group, userBalance }: GroupCardProps) {
  const navigate = useNavigate()
  const memberCount = group.group_members.length
  const displayMembers = group.group_members.slice(0, 4)
  const overflow = memberCount - 4

  return (
    <Card
      className="cursor-pointer hover:shadow-md transition-shadow"
      onClick={() => navigate(`/groups/${group.id}`)}
    >
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{group.name}</CardTitle>
        {group.description && (
          <p className="text-xs text-muted-foreground line-clamp-1">{group.description}</p>
        )}
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex -space-x-2">
              {displayMembers.map((m) => (
                <Avatar key={m.id} className="h-7 w-7 border-2 border-background">
                  <AvatarFallback className="text-xs bg-secondary">
                    {getInitials(m.profiles.display_name)}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
            {overflow > 0 && (
              <span className="text-xs text-muted-foreground">+{overflow}</span>
            )}
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Users className="h-3 w-3" />
              {memberCount}
            </span>
          </div>
          {userBalance !== undefined && Math.abs(userBalance) > 0.01 && (
            <Badge variant={userBalance > 0 ? 'success' : 'destructive'}>
              {userBalance > 0 ? 'owed' : 'owes'}{' '}
              {formatCurrency(Math.abs(userBalance), group.currency)}
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
