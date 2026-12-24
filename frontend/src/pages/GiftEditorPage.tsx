import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router'
import { useAuth } from '../auth/auth'
import { Icon } from '../design/Svg'
import { fetchMyGift, lookupYoutube, signGiftPhotos } from '../features/gift/api'
import { draftFrom, emptyDraft, isGiftBoxInput, type GiftBoxInput, type GiftKind, type GiftMusic } from '../features/gift/gift'
import { GiftForm, type CarriedGift, type EditorMode } from '../features/gift/GiftForm'
import { fetchGroup, fetchSentBoxes, findMyManitoBox, findMySentBox, giftCandidates } from '../features/group/home'
import { fetchNotifySettings, notifyPrompt } from '../features/notify/notify'
import { fetchMyCard } from '../features/tree/api'
import { NOT_OPEN_MESSAGE } from '../lib/errors'
import { fetchAppConfig, isBeforeOpen, phaseAt } from '../lib/time'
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

// Without previews the photos still show as tiles and still save; a missing bucket must not block editing.
const signPreviews = (paths: string[]) =>
  signGiftPhotos([...new Set(paths)]).catch((e: unknown) => {
    console.error('gift photo signing failed', e)
    return new Map<string, string>()
  })

// The title is a nicety; a slow or failing lookup must not hold the editor.
const lookupMeta = (videoId: string): Promise<GiftMusic['meta']> =>
  Promise.race([
    lookupYoutube(`https://youtu.be/${videoId}`).then(
      (r) => ('music' in r ? r.music.meta : null),
      () => null,
    ),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
  ])

// Both loaders return null when I am not a member of the group. carriedPaths are the photos of a box carried back
// from Kakao's consent screen, signed too so the ones uploaded before the trip do not come back blank.
async function loadNewGift(
  groupId: string,
  to: string | null,
  me: string,
  isAdmin: boolean,
  carriedPaths: string[],
): Promise<GiftLoad | null> {
  const [config, group, sent, settings, myCardId, previews] = await Promise.all([
    fetchAppConfig(),
    fetchGroup(groupId),
    fetchSentBoxes(me),
    fetchNotifySettings(me),
    fetchMyCard(me),
    signPreviews(carriedPaths),
  ])
  if (!group) return null
  const home = `/groups/${groupId}`
  if (isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin)) return { status: 'unavailable', message: NOT_OPEN_MESSAGE, back: home }
  if (phaseAt(config, new Date()) !== 'gifting') return { status: 'unavailable', message: '마감됐어요', back: home }
  const myManitoBoxId = findMyManitoBox(sent, groupId)
  const recipient = to === null ? null : (group.members.find((m) => m.userId === to && m.userId !== me) ?? null)
  if (to !== null && !recipient) return { status: 'unavailable', message: '받을 수 없는 사람이에요', back: home }
  const existing = to === null ? myManitoBoxId : findMySentBox(sent, groupId, to)
  if (existing) return { status: 'redirect', to: `${home}/gifts/${existing}/edit` }
  return {
    status: 'ready',
    mode: {
      kind: 'new',
      groupId,
      groupName: group.name,
      recipient,
      // No house was named, so the 받는 사람 step offers the members to choose from.
      candidates: recipient ? [] : giftCandidates(sent, group, me),
      hasManito: !!myManitoBoxId,
      prompt: notifyPrompt(settings, config, !!myCardId || sent.length > 0),
      deadlineAt: config.deadlineAt,
    },
    stored: null,
    previews,
    musicMeta: null,
    readOnly: false,
  }
}

async function loadEditGift(
  groupId: string,
  boxId: string,
  me: string,
  isAdmin: boolean,
  carriedPaths: string[],
): Promise<GiftLoad | null> {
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
  const { photo_paths: paths, youtube_id: videoId } = gift.box
  const [previews, musicMeta] = await Promise.all([signPreviews([...paths, ...carriedPaths]), videoId ? lookupMeta(videoId) : null])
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
      deadlineAt: config.deadlineAt,
      face: gift.box.faces?.front ?? null,
    },
    stored: gift.box,
    previews,
    musicMeta,
    readOnly: phaseAt(config, new Date()) !== 'gifting' || isBeforeOpen(config.serviceOpenAt, new Date(), isAdmin),
  }
}

// The box the editor passed along when 권한 허용 left for Kakao mid-save; the consent callback returns it here.
function carriedGift(state: unknown): CarriedGift | null {
  const gift: unknown = typeof state === 'object' && state !== null && 'gift' in state ? state.gift : null
  if (typeof gift !== 'object' || gift === null || !('kind' in gift) || !('box' in gift)) return null
  const kind = gift.kind === 'designated' || gift.kind === 'manito' ? gift.kind : null
  const to = 'to' in gift && typeof gift.to === 'string' ? gift.to : undefined
  return kind && isGiftBoxInput(gift.box) ? { kind, box: gift.box, to } : null
}

export function GiftEditorPage() {
  const { groupId = '', boxId } = useParams()
  const [params] = useSearchParams()
  const carried = carriedGift(useLocation().state)
  // A member picked on the 받는 사람 step is not in the address, so a box back from Kakao brings them along.
  const to = params.get('to') ?? carried?.to ?? null
  const { profile, session } = useAuth()
  const me = profile?.id
  const isAdmin = session?.user.app_metadata.role === 'admin'
  const carriedPaths = carried?.box.photo_paths ?? []
  if (!me) return null
  return (
    <GroupLoader
      key={`${groupId}:${boxId ?? `new:${to ?? ''}`}`}
      load={() =>
        boxId ? loadEditGift(groupId, boxId, me, isAdmin, carriedPaths) : loadNewGift(groupId, to, me, isAdmin, carriedPaths)
      }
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
        <div className="pad grid place-content-center justify-items-center text-center" style={{ minHeight: '70%', gap: 12 }}>
          <span
            className="grid place-items-center"
            style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgb(var(--lift) / .06)', color: 'var(--accent)' }}
          >
            <Icon name="lock" style={{ width: 22 }} />
          </span>
          <div className="hand" style={{ fontSize: 28 }}>
            {load.message}
          </div>
          <Link to={load.back} className="btn primary" style={{ marginTop: 6, padding: '0 22px' }}>
            그룹 홈으로
          </Link>
        </div>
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
