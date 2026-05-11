// ============================================================
// Database row types — match SQL schema exactly
// ============================================================

export interface Profile {
  id: string
  email: string
  display_name: string
  avatar_url: string | null
  created_at: string
  updated_at: string
}

export interface Group {
  id: string
  name: string
  description: string | null
  created_by: string
  currency: string
  created_at: string
  updated_at: string
}

export interface GroupMember {
  id: string
  group_id: string
  user_id: string
  role: 'admin' | 'member'
  joined_at: string
}

export interface Expense {
  id: string
  group_id: string | null
  description: string
  amount: number
  currency: string
  paid_by: string
  date: string
  created_by: string
  created_at: string
  updated_at: string
}

export interface ExpenseSplit {
  id: string
  expense_id: string
  user_id: string
  amount: number
}

export interface Payment {
  id: string
  from_user: string
  to_user: string
  amount: number
  currency: string
  description: string | null
  group_id: string | null
  date: string
  created_at: string
}

export interface Friendship {
  id: string
  user_id: string
  friend_id: string
  created_at: string
}

// ============================================================
// Augmented/joined types used in the UI
// ============================================================

export interface GroupWithMembers extends Group {
  group_members: (GroupMember & { profiles: Profile })[]
}

export interface ExpenseWithDetails extends Expense {
  expense_splits: (ExpenseSplit & { profiles: Profile })[]
  payer: Profile
}

export interface PaymentWithProfiles extends Payment {
  from_profile: Profile
  to_profile: Profile
}

// ============================================================
// Debt simplification
// ============================================================

export interface NetBalance {
  userId: string
  profile: Profile
  amount: number // positive = is owed money, negative = owes money
}

export interface SimplifiedTransaction {
  from: Profile // debtor
  to: Profile // creditor
  amount: number
}

// ============================================================
// Form input types
// ============================================================

export interface CreateGroupInput {
  name: string
  description?: string
  currency: string
}

export type SplitMode = 'equal' | 'exact' | 'percentage'

export interface SplitEntry {
  userId: string
  amount: number
}

export interface AddExpenseInput {
  group_id: string | null
  description: string
  amount: number
  currency: string
  paid_by: string
  date: string
  splits: SplitEntry[]
}

export interface RecordPaymentInput {
  to_user: string
  amount: number
  currency: string
  description?: string
  group_id?: string | null
  date: string
}
