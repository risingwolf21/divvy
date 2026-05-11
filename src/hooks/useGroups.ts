import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { GroupWithMembers, CreateGroupInput } from '@/lib/types'

export function useGroups(userId: string | null) {
  const [groups, setGroups] = useState<GroupWithMembers[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchGroups = useCallback(async () => {
    if (!userId) {
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await supabase
      .from('groups')
      .select(`*, group_members(*, profiles(*))`)
      .order('created_at', { ascending: false })

    if (error) setError(error.message)
    else setGroups((data ?? []) as GroupWithMembers[])
    setLoading(false)
  }, [userId])

  useEffect(() => {
    fetchGroups()
  }, [fetchGroups])

  const createGroup = async (input: CreateGroupInput, creatorId: string) => {
    const { data: group, error: groupError } = await supabase
      .from('groups')
      .insert({
        name: input.name,
        description: input.description ?? null,
        currency: input.currency,
        created_by: creatorId,
      })
      .select()
      .single()

    if (groupError || !group) return { error: groupError }

    // Auto-add creator as admin
    await supabase.from('group_members').insert({
      group_id: group.id,
      user_id: creatorId,
      role: 'admin',
    })

    await fetchGroups()
    return { data: group, error: null }
  }

  const addMember = async (groupId: string, userId: string) => {
    const { error } = await supabase.from('group_members').insert({
      group_id: groupId,
      user_id: userId,
      role: 'member',
    })
    if (!error) await fetchGroups()
    return { error }
  }

  const removeMember = async (groupId: string, userId: string) => {
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId)
    if (!error) await fetchGroups()
    return { error }
  }

  return { groups, loading, error, createGroup, addMember, removeMember, refetch: fetchGroups }
}
