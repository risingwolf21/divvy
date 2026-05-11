import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Users, FolderOpen } from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/groups', label: 'Groups', icon: FolderOpen },
  { to: '/friends', label: 'Friends', icon: Users },
]

export function Sidebar({ className }: { className?: string }) {
  return (
    <aside className={cn('flex w-64 flex-shrink-0 flex-col border-r bg-card', className)}>
      <div className="flex h-16 items-center border-b px-6">
        <span className="text-xl font-bold text-primary">Divvy</span>
      </div>
      <nav className="flex-1 space-y-1 p-4">
        {navItems.map(({ to, label, icon: Icon, exact }) => (
          <NavLink
            key={to}
            to={to}
            end={exact}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              )
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
