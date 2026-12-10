import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { fetchMyGift, giftFaceUrl, lookupYoutube, signGiftPhotos } from '../features/gift/api'
import { parseFaces } from '../features/gift/boxShape'
import { draftFrom, emptyDraft, isGiftBoxInput, type GiftBoxInput, type GiftKind, type GiftMusic } from '../features/gift/gift'
import { GiftForm, type CarriedGift, type EditorMode } from '../features/gift/GiftForm'
import { fetchGroup, fetchReceivedBoxes, fetchSentBoxes, findMyManitoBox, findMySentBox, type BoxLook } from '../features/group/home'
import { fetchNotifySettings, notifyPrompt } from '../features/notify/notify'
import { fetchMyCard } from '../features/tree/api'
import { fetchAppConfig, phaseAt } from '../lib/time'
import { GroupLoader } from './GroupHomePage'

type GiftLoad =
  | { status: 'redirect'; to: string }
  | { status: 'unavailable'; message: string; back: string }
  | {
      status: 'ready'
      mode: Exclude<EditorMode, { kind: 'entry' }>
      stored: GiftBoxInput | null
      previews: ReadonlyMap<string, string>
      musicMeta: GiftMusic['meta']
      readOnly: boolean
    }

// What shows each stored picture of these boxes: a signed URL for a photo or a letter drawing, the public one for a
// face. Without previews the photos still show as tiles and still save; a missing bucket must not block editing.
async function previewsFor(boxes: (GiftBoxInput | null)[]): Promise<ReadonlyMap<string, string>> {
  const stored = boxes.flatMap((b) => (b ? [...b.photo_paths, ...(b.letter_drawing_path ? [b.letter_drawing_path] : [])] : []))
  const signed = await signGiftPhotos([...new Set(stored)]).catch((e: unknown) => {
    console.error('gift photo signing failed', e)
    return new Map<string, string>()
  })
  const faces = boxes.flatMap((b) => Object.values(parseFaces(b?.faces)).map((path) => [path, giftFaceUrl(path)] as const))
  return new Map([...signed, ...faces])
}

// The boxes already on a house floor. Without them the floor is just empty; it must not block the editor.
const loadNeighbors = (groupId: string, ownerId: string, except?: string): Promise<BoxLook[]> =>
  fetchReceivedBoxes(groupId, ownerId).then(
    (boxes) => boxes.filter((b) => b.id !== except),
    (e: unknown) => {
      console.error('house boxes load failed', e)
      return []
    },
  )

// The title is a nicety; a slow or failing lookup must not hold the editor.
const lookupMeta = (videoId: string): Promise<GiftMusic['meta']> =>
  Promise.race([
    lookupYoutube(`https://youtu.be/${videoId}`).then(
      (r) => ('music' in r ? r.music.meta : null),
      () => null,
    ),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
  ])

// Both loaders return null when I am not a member of the group. carried is a box carried back from Kakao's
// consent screen, previewed too so the pictures uploaded before the trip do not come back blank.
async function loadNewGift(groupId: string, to: string | null, me: string, carried: GiftBoxInput | null): Promise<GiftLoad | null> {
  const [config, group, sent, settings, myCardId, previews] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchSentBoxes(me),
    fetchNotifySettings(me),
    fetchMyCard(me),
    previewsFor([carried]),
  ])
  if (!group) return null
  const home = `/groups/${groupId}`
  if (phaseAt(config, new Date()) !== 'gifting') return { status: 'unavailable', message: '마감됐어요', back: home }
  const myManitoBoxId = findMyManitoBox(sent, groupId)
  const recipient = to === null ? null : (group.members.find((m) => m.userId === to && m.userId !== me) ?? null)
  if (to !== null && !recipient) return { status: 'unavailable', message: '받을 수 없는 사람이에요', back: home }
  const existing = to === null ? myManitoBoxId : findMySentBox(sent, groupId, to)
  if (existing) return { status: 'redirect', to: `${home}/gifts/${existing}/edit` }
  const neighbors = recipient ? await loadNeighbors(groupId, recipient.userId) : []
  return {
    status: 'ready',
    mode: {
      kind: 'new',
      groupId,
      groupName: group.name,
      recipient,
      hasManito: !!myManitoBoxId,
      prompt: notifyPrompt(settings, config, !!myCardId || sent.length > 0),
      neighbors,
    },
    stored: null,
    previews,
    musicMeta: null,
    readOnly: false,
  }
}

async function loadEditGift(groupId: string, boxId: string, me: string, carried: GiftBoxInput | null): Promise<GiftLoad | null> {
  const [config, group, gift, settings] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchMyGift(boxId, me),
    fetchNotifySettings(me),
  ])
  if (!group) return null
  if (!gift || gift.groupId !== groupId) {
    return { status: 'unavailable', message: '내가 보낸 선물만 고칠 수 있어요', back: `/groups/${groupId}` }
  }
  const videoId = gift.box.youtube_id
  const [previews, musicMeta, neighbors] = await Promise.all([
    previewsFor([gift.box, carried]),
    videoId ? lookupMeta(videoId) : null,
    gift.kind === 'designated' && gift.recipientId ? loadNeighbors(groupId, gift.recipientId, boxId) : [],
  ])
  return {
    status: 'ready',
    mode: {
      kind: 'edit',
      groupId,
      groupName: group.name,
      boxId,
      giftKind: gift.kind,
      recipient: group.members.find((m) => m.userId === gift.recipientId) ?? null,
      // An all-manito group's manito box is the price of membership (BE-08), so it can change but not go.
      deletable: !(group.allManito && gift.kind === 'manito'),
      prompt: notifyPrompt(settings, config, true),
      neighbors,
    },
    stored: gift.box,
    previews,
    musicMeta,
    readOnly: phaseAt(config, new Date()) !== 'gifting',
  }
}

// The box the editor passed along when 권한 허용 left for Kakao mid-save; the consent callback returns it here.
function carriedGift(state: unknown): CarriedGift | null {
  const gift: unknown = typeof state === 'object' && state !== null && 'gift' in state ? state.gift : null
  if (typeof gift !== 'object' || gift === null || !('kind' in gift) || !('box' in gift)) return null
  const kind = gift.kind === 'designated' || gift.kind === 'manito' ? gift.kind : null
  return kind && isGiftBoxInput(gift.box) ? { kind, box: gift.box } : null
}

export function GiftEditorPage() {
  const { groupId = '', boxId } = useParams()
  const [params] = useSearchParams()
  const to = params.get('to')
  const me = useAuth().profile?.id
  const carried = carriedGift(useLocation().state)?.box ?? null
  if (!me) return null
  return (
    <GroupLoader
      key={`${groupId}:${boxId ?? `new:${to ?? ''}`}`}
      load={() => (boxId ? loadEditGift(groupId, boxId, me, carried) : loadNewGift(groupId, to, me, carried))}
    >
      {(load) => <GiftEditorView load={load} />}
    </GroupLoader>
  )
}

function GiftEditorView({ load }: { load: GiftLoad }) {
  const location = useLocation()
  switch (load.status) {
    case 'redirect':
      return <Navigate to={load.to} replace />
    case 'unavailable':
      return (
        <main className="flex flex-col items-center gap-4 px-4 py-16">
          <p>{load.message}</p>
          <Link to={load.back} className="rounded-lg border px-4 py-2">
            그룹 홈으로
          </Link>
        </main>
      )
    case 'ready': {
      const { mode } = load
      const carried = load.readOnly ? null : carriedGift(location.state)
      const box = carried?.box ?? load.stored
      const kind: GiftKind =
        mode.kind === 'edit' ? mode.giftKind : mode.recipient ? (carried?.kind ?? 'designated') : 'manito'
      return (
        <GiftForm
          mode={mode}
          initial={box ? draftFrom(box, load.previews, load.musicMeta) : emptyDraft()}
          initialKind={kind}
          readOnly={load.readOnly}
          resume={!!carried}
        />
      )
    }
  }
}
