import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { friendshipKey } from '@/lib/utils'
import type { Profile } from '@/lib/types'

export function useFriends(userId: string | null) {
  const [friends, setFriends] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)

  const fetchFriends = useCallback(async () => {
    if (!userId) {
      setLoading(false)
      return
    }
    setLoading(true)

    const { data: friendships } = await supabase
      .from('friendships')
      .select('user_id, friend_id')
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)

    if (!friendships || friendships.length === 0) {
      setFriends([])
      setLoading(false)
      return
    }

    const friendIds = friendships.map((f) => (f.user_id === userId ? f.friend_id : f.user_id))

    const { data: profiles } = await supabase.from('profiles').select('*').in('id', friendIds)

    setFriends((profiles ?? []) as Profile[])
    setLoading(false)
  }, [userId])

  useEffect(() => {
    fetchFriends()
  }, [fetchFriends])

  const addFriend = async (friendId: string) => {
    if (!userId) return { error: new Error('Not authenticated') }
    const [uid, fid] = friendshipKey(userId, friendId)
    const { error } = await supabase.from('friendships').insert({ user_id: uid, friend_id: fid })
    if (!error) await fetchFriends()
    return { error }
  }

  const removeFriend = async (friendId: string) => {
    if (!userId) return { error: new Error('Not authenticated') }
    const [uid, fid] = friendshipKey(userId, friendId)
    const { error } = await supabase
      .from('friendships')
      .delete()
      .eq('user_id', uid)
      .eq('friend_id', fid)
    if (!error) await fetchFriends()
    return { error }
  }

  const searchUsers = async (query: string): Promise<Profile[]> => {
    if (query.length < 2) return []
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .or(`email.ilike.%${query}%,display_name.ilike.%${query}%`)
      .neq('id', userId ?? '')
      .limit(10)
    return (data ?? []) as Profile[]
  }

  return { friends, loading, addFriend, removeFriend, searchUsers, refetch: fetchFriends }
}
