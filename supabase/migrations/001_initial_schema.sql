-- ============================================================
-- DIVVY - Initial Schema Migration
-- Run this in the Supabase SQL editor
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- TABLES
-- ============================================================

-- profiles: mirrors auth.users, publicly readable for friend search
CREATE TABLE IF NOT EXISTS public.profiles (
  id           UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email        TEXT NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- groups: collections of people sharing bills
CREATE TABLE IF NOT EXISTS public.groups (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  description TEXT,
  created_by  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  currency    TEXT NOT NULL DEFAULT 'EUR',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- group_members: junction between groups and profiles
CREATE TABLE IF NOT EXISTS public.group_members (
  id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id  UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role      TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, user_id)
);

-- expenses: a bill paid by one person, split among several
-- group_id IS NULL means it's a direct expense between specific people
CREATE TABLE IF NOT EXISTS public.expenses (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id    UUID REFERENCES public.groups(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount      NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency    TEXT NOT NULL DEFAULT 'EUR',
  paid_by     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  date        DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by  UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- expense_splits: how each expense is divided among participants
CREATE TABLE IF NOT EXISTS public.expense_splits (
  id         UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  expense_id UUID NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount     NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
  UNIQUE (expense_id, user_id)
);

-- payments: external settlement records (Venmo, bank transfer, cash, etc.)
CREATE TABLE IF NOT EXISTS public.payments (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  from_user   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  to_user     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount      NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency    TEXT NOT NULL DEFAULT 'EUR',
  description TEXT,
  group_id    UUID REFERENCES public.groups(id) ON DELETE SET NULL,
  date        DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (from_user <> to_user)
);

-- friendships: canonical ordering enforced (user_id < friend_id) to avoid duplicates
CREATE TABLE IF NOT EXISTS public.friendships (
  id        UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  friend_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, friend_id),
  CHECK (user_id < friend_id)
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_group_members_group_id    ON public.group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_group_members_user_id     ON public.group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_expenses_group_id         ON public.expenses(group_id);
CREATE INDEX IF NOT EXISTS idx_expenses_paid_by          ON public.expenses(paid_by);
CREATE INDEX IF NOT EXISTS idx_expenses_date             ON public.expenses(date DESC);
CREATE INDEX IF NOT EXISTS idx_expense_splits_expense_id ON public.expense_splits(expense_id);
CREATE INDEX IF NOT EXISTS idx_expense_splits_user_id    ON public.expense_splits(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_from_user        ON public.payments(from_user);
CREATE INDEX IF NOT EXISTS idx_payments_to_user          ON public.payments(to_user);
CREATE INDEX IF NOT EXISTS idx_payments_group_id         ON public.payments(group_id);
CREATE INDEX IF NOT EXISTS idx_friendships_user_id       ON public.friendships(user_id);
CREATE INDEX IF NOT EXISTS idx_friendships_friend_id     ON public.friendships(friend_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email            ON public.profiles(email);

-- ============================================================
-- AUTH TRIGGER: auto-create profile when a user signs up
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data->>'display_name',
      split_part(NEW.email, '@', 1)
    )
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE public.profiles       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships    ENABLE ROW LEVEL SECURITY;

-- ---- profiles ----
-- Any authenticated user can read any profile (needed for friend search)
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid());

CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- ---- groups ----
-- Members of a group can read it
CREATE POLICY "groups_select_member"
  ON public.groups FOR SELECT
  TO authenticated
  USING (
    id IN (
      SELECT group_id FROM public.group_members
      WHERE user_id = auth.uid()
    )
  );

-- Any authenticated user can create a group
CREATE POLICY "groups_insert_authenticated"
  ON public.groups FOR INSERT
  TO authenticated
  WITH CHECK (created_by = auth.uid());

-- Only admins can update a group
CREATE POLICY "groups_update_admin"
  ON public.groups FOR UPDATE
  TO authenticated
  USING (
    id IN (
      SELECT group_id FROM public.group_members
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Only admins can delete a group
CREATE POLICY "groups_delete_admin"
  ON public.groups FOR DELETE
  TO authenticated
  USING (
    id IN (
      SELECT group_id FROM public.group_members
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- ---- group_members ----
-- Members of the group can see the member list
CREATE POLICY "group_members_select_member"
  ON public.group_members FOR SELECT
  TO authenticated
  USING (
    group_id IN (
      SELECT gm2.group_id FROM public.group_members gm2
      WHERE gm2.user_id = auth.uid()
    )
  );

-- Users can join themselves; admins can add others
CREATE POLICY "group_members_insert"
  ON public.group_members FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    OR
    group_id IN (
      SELECT group_id FROM public.group_members
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Only admins can change roles
CREATE POLICY "group_members_update_admin"
  ON public.group_members FOR UPDATE
  TO authenticated
  USING (
    group_id IN (
      SELECT group_id FROM public.group_members
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- Admins can remove members; members can leave
CREATE POLICY "group_members_delete"
  ON public.group_members FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR
    group_id IN (
      SELECT group_id FROM public.group_members
      WHERE user_id = auth.uid() AND role = 'admin'
    )
  );

-- ---- expenses ----
CREATE POLICY "expenses_select"
  ON public.expenses FOR SELECT
  TO authenticated
  USING (
    -- group expense: user is a group member
    (group_id IS NOT NULL AND group_id IN (
      SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
    ))
    OR
    -- direct expense: user paid or has a split
    (group_id IS NULL AND (
      paid_by = auth.uid()
      OR id IN (
        SELECT expense_id FROM public.expense_splits WHERE user_id = auth.uid()
      )
    ))
  );

CREATE POLICY "expenses_insert"
  ON public.expenses FOR INSERT
  TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND (
      (group_id IS NOT NULL AND group_id IN (
        SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
      ))
      OR group_id IS NULL
    )
  );

CREATE POLICY "expenses_update_creator"
  ON public.expenses FOR UPDATE
  TO authenticated
  USING (created_by = auth.uid());

CREATE POLICY "expenses_delete_creator"
  ON public.expenses FOR DELETE
  TO authenticated
  USING (created_by = auth.uid());

-- ---- expense_splits ----
CREATE POLICY "expense_splits_select"
  ON public.expense_splits FOR SELECT
  TO authenticated
  USING (
    expense_id IN (
      SELECT id FROM public.expenses
      WHERE
        (group_id IS NOT NULL AND group_id IN (
          SELECT group_id FROM public.group_members WHERE user_id = auth.uid()
        ))
        OR (group_id IS NULL AND (
          paid_by = auth.uid()
          OR id IN (SELECT expense_id FROM public.expense_splits WHERE user_id = auth.uid())
        ))
    )
  );

CREATE POLICY "expense_splits_insert"
  ON public.expense_splits FOR INSERT
  TO authenticated
  WITH CHECK (
    expense_id IN (
      SELECT id FROM public.expenses WHERE created_by = auth.uid()
    )
  );

CREATE POLICY "expense_splits_delete"
  ON public.expense_splits FOR DELETE
  TO authenticated
  USING (
    expense_id IN (
      SELECT id FROM public.expenses WHERE created_by = auth.uid()
    )
  );

-- ---- payments ----
CREATE POLICY "payments_select"
  ON public.payments FOR SELECT
  TO authenticated
  USING (from_user = auth.uid() OR to_user = auth.uid());

CREATE POLICY "payments_insert"
  ON public.payments FOR INSERT
  TO authenticated
  WITH CHECK (from_user = auth.uid());

CREATE POLICY "payments_delete"
  ON public.payments FOR DELETE
  TO authenticated
  USING (from_user = auth.uid());

-- ---- friendships ----
CREATE POLICY "friendships_select"
  ON public.friendships FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR friend_id = auth.uid());

CREATE POLICY "friendships_insert"
  ON public.friendships FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR friend_id = auth.uid());

CREATE POLICY "friendships_delete"
  ON public.friendships FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR friend_id = auth.uid());
