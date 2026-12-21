import { raisedMessage } from '../../lib/errors'
import { PICTURE_CACHE_SECONDS } from '../../lib/image'
import { supabase } from '../../lib/supabase'
import { countChars } from '../../lib/text'
import type { Profile } from '../../auth/auth'

export const NICKNAME_MAX = 12
export const AVATAR_MAX_EDGE = 256

export const PHOTO_FAILED_MESSAGE = '사진을 올리지 못했어요. 다시 시도하거나 건너뛰어 주세요'

// The edit sheet can open on the profile kept from the last visit while a newer one loads. When it arrives, what the
// user has not touched follows it, so the sheet shows and compares against what is saved now.
export const photoChoiceOf = (profile: Profile): 'keep' | 'default' => (profile.avatarPath ? 'keep' : 'default')

// photo is null when the user's own choice stays.
export function followNewerProfile(opened: Profile, next: Profile, nickname: string, photo: 'keep' | 'default' | 'new') {
  return {
    nickname: nickname === opened.nickname ? next.nickname : nickname,
    photo: photo === photoChoiceOf(opened) ? photoChoiceOf(next) : null,
  }
}

export type NicknameProblem = 'empty' | 'too_long'

export function validateNickname(raw: string): NicknameProblem | null {
  const nickname = raw.trim()
  if (!nickname) return 'empty'
  return countChars(nickname) > NICKNAME_MAX ? 'too_long' : null
}

export async function uploadAvatar(userId: string, jpeg: Blob): Promise<string> {
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('avatars').upload(path, jpeg, { contentType: 'image/jpeg', cacheControl: PICTURE_CACHE_SECONDS })
  if (error) throw error
  return path
}

export const NICKNAME_RESERVED_MESSAGE = '쓸 수 없는 닉네임이에요'

// After deadline_at a trigger refuses a nickname change (BE-01); another refuses the admin-reset nickname (BE-13).
// complete_profile refuses everyone but admins until service_open_at.
export function profileSaveFailure(e: unknown): 'deadline_passed' | 'nickname_reserved' | 'service_not_open' | 'failed' {
  const code = raisedMessage(e)
  return code === 'deadline_passed' || code === 'nickname_reserved' || code === 'service_not_open' ? code : 'failed'
}

// What changed only: another device may have changed the rest since this one last loaded the profile.
// RLS hides rows I may not update, so single() turns an update that matched nothing into an error.
export async function updateProfile(userId: string, changes: { nickname?: string; avatar_path?: string | null }): Promise<void> {
  if (Object.keys(changes).length === 0) return
  const { error } = await supabase
    .from('profiles')
    .update(changes)
    .eq('id', userId)
    .select('id')
    .single()
  if (error) throw error
}

// Best effort: a photo replaced or skipped after upload would otherwise stay in storage unused. A profile may
// already point to it (complete_profile saved but its reply was lost), so it stays unless that is ruled out.
export async function removeAvatar(path: string): Promise<void> {
  const used = await supabase.from('profiles').select('id').eq('avatar_path', path).limit(1)
  if (used.error || used.data.length > 0) return
  const { error } = await supabase.storage.from('avatars').remove([path])
  if (error) console.error('avatar remove failed', error)
}

// A profile that already exists (another tab finished first) counts as done.
export async function completeProfile(nickname: string, avatarPath: string | null, kakaoNotify: boolean): Promise<void> {
  const { error } = await supabase.rpc('complete_profile', {
    p_nickname: nickname.trim(),
    // Generated types mark every RPC arg non-null; the function takes null for "default image".
    p_avatar_path: avatarPath as string,
    // Until BE-16 drops this arg: Kakao users get the 12/25 notice on by default (FE-03, 기획 F1a-04 "기본 켜짐").
    p_kakao_notify: kakaoNotify,
  })
  if (error && raisedMessage(error) !== 'profile_exists') throw error
}
