import { raisedMessage } from '../../lib/errors'
import { supabase } from '../../lib/supabase'
import { countChars } from '../../lib/text'

export const NICKNAME_MAX = 12
export const AVATAR_MAX_EDGE = 512

export type NicknameProblem = 'empty' | 'too_long'

export function validateNickname(raw: string): NicknameProblem | null {
  const nickname = raw.trim()
  if (!nickname) return 'empty'
  return countChars(nickname) > NICKNAME_MAX ? 'too_long' : null
}

export async function uploadAvatar(userId: string, jpeg: Blob): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

// A profile that already exists (another tab finished first) counts as done.
export async function completeProfile(nickname: string, avatarPath: string | null): Promise<void> {
  const { error } = await supabase.rpc('complete_profile', {
    p_nickname: nickname.trim(),
    // Generated types mark every RPC arg non-null; the function takes null for "default image".
    p_avatar_path: avatarPath as string,
    // ponytail: placeholder until the BE-01 change in #12 drops this arg; remove it then.
    p_kakao_notify: false,
  })
  if (error && raisedMessage(error) !== 'profile_exists') throw error
}
