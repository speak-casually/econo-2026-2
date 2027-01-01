import { useState } from 'react'
import { toast } from '../../design/toast'
import { supabase } from '../../lib/supabase'
import { askTossPush, TOSS, tossAuthCode, tossPushSupported } from '../../lib/toss'

// The Toss push sent when a group's gifts open. null hides it: the website, or a Toss app too old to ask for consent.
export async function fetchPush(userId: string): Promise<boolean | null> {
  if (!TOSS) return null
  const { data, error } = await supabase.from('toss_push_subscriptions').select('user_id').eq('user_id', userId).maybeSingle()
  if (error) throw error
  if (data) return true
  return (await tossPushSupported()) ? false : null
}

// Resolves to false when the user declines. The server needs a fresh code: it keeps only a hash of the login's key.
export async function turnOnPush(onAgreed?: () => void): Promise<boolean> {
  if (!(await askTossPush())) return false
  onAgreed?.()
  const { error } = await supabase.functions.invoke('toss-push-subscribe', { body: { code: await tossAuthCode() } })
  if (error) throw error
  return true
}

export async function turnOffPush(userId: string): Promise<void> {
  const { error } = await supabase.from('toss_push_subscriptions').delete().eq('user_id', userId)
  if (error) throw error
}

// pending covers only the save: a consent sheet closed without an answer must leave the button usable.
export function useTurnOnPush(onDone: () => void): { turnOn(): Promise<void>; pending: boolean } {
  const [pending, setPending] = useState(false)
  async function turnOn() {
    try {
      if (!(await turnOnPush(() => setPending(true)))) return
      toast('선물이 열리면 알려드릴게요')
      onDone()
    } catch (e) {
      console.error('push turn-on failed', e)
      toast('알림을 켜지 못했어요. 다시 눌러 주세요')
    } finally {
      setPending(false)
    }
  }
  return { turnOn, pending }
}
