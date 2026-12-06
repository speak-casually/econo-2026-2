import { useEffect, useEffectEvent } from 'react'
import { supabase } from '../../lib/supabase'

export function startPlazaLive(groupId: string, refresh: () => void, delayMs = 300): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(refresh, delayMs)
  }
  const filter = `group_id=eq.${groupId}`
  const channel = supabase
    .channel(`plaza:${groupId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'gift_boxes', filter }, schedule)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'gift_boxes', filter }, schedule)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'group_trees', filter }, schedule)
    .subscribe()
  // 지운 상자는 DELETE 이벤트를 구독하지 않으므로, 탭이 다시 보일 때 한 번 새로 읽는다.
  const onVisible = () => {
    if (document.visibilityState === 'visible') refresh()
  }
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisible)
    void supabase.removeChannel(channel)
  }
}

export function usePlazaLive(groupId: string, refresh: () => void, delayMs = 300): void {
  const onRefresh = useEffectEvent(refresh)
  useEffect(() => startPlazaLive(groupId, () => onRefresh(), delayMs), [groupId, delayMs])
}
