// The outside of a gift box as numbers: its size, the drawings on its faces and where it stands beside the tree
// (backend/spec gift_boxes: size_w/d/h, faces, spot_x/y). Everything here is read from the database or from a
// stored draft, so each parser fixes what it gets instead of trusting it.

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n))

export const BOX_DIM = { min: 80, max: 200 } as const

// w is the front's width, d the depth (세로), h the height; the check constraints allow 80 to 200 for each.
export type BoxSize = { w: number; d: number; h: number }

export const DEFAULT_SIZE: BoxSize = { w: 150, d: 120, h: 100 }

export const clampDim = (n: number): number => clamp(Math.round(n), BOX_DIM.min, BOX_DIM.max)

// Each side on its own: one bad number does not reset the other two.
export function parseSize(json: unknown): BoxSize {
  const side = isRecord(json) ? json : {}
  const dim = (k: keyof BoxSize) => (isNumber(side[k]) ? clampDim(side[k]) : DEFAULT_SIZE[k])
  return { w: dim('w'), d: dim('d'), h: dim('h') }
}

// The lid is the sixth face but a drawing on it is the box's 'top'; the bottom stays blank.
export const FACES = [
  { id: 'front', label: '앞면' },
  { id: 'right', label: '오른쪽' },
  { id: 'back', label: '뒷면' },
  { id: 'left', label: '왼쪽' },
  { id: 'top', label: '뚜껑' },
] as const

export type FaceName = (typeof FACES)[number]['id']

export type Faces<T> = Partial<Record<FaceName, T>>

export const FACE_LABEL = Object.fromEntries(FACES.map((f) => [f.id, f.label])) as Record<FaceName, string>

// How far to turn the box so a face looks at the viewer.
export const FACE_ROT: Record<FaceName, number> = { front: -10, right: -95, back: 175, left: 85, top: -30 }

export const faceSize = (size: BoxSize, face: FaceName): [number, number] =>
  face === 'front' || face === 'back' ? [size.w, size.h] : face === 'left' || face === 'right' ? [size.d, size.h] : [size.w, size.d]

// gift_boxes.faces is jsonb: keep the five known faces whose value is a path.
export function parseFaces(json: unknown): Faces<string> {
  const stored = isRecord(json) ? json : {}
  const faces: Faces<string> = {}
  for (const { id } of FACES) {
    const path = stored[id]
    if (typeof path === 'string' && path) faces[id] = path
  }
  return faces
}

// Where a box stands on the floor next to the tree, as fractions of the floor (x across, y from its back edge
// to the front). The box's bottom center sits on the point.
export type Spot = { x: number; y: number }

// Keeps the whole box inside the band the floor is drawn in; the table itself only asks for 0 to 1.
export const SPOT_BOUNDS = { x: [0.08, 0.92], y: [0.15, 0.95] } as const

// Rounded to three places: a dragged spot is saved as a number a person could have typed.
const third = (n: number) => Math.round(n * 1000) / 1000

export const clampSpot = (s: Spot): Spot => ({
  x: third(clamp(s.x, SPOT_BOUNDS.x[0], SPOT_BOUNDS.x[1])),
  y: third(clamp(s.y, SPOT_BOUNDS.y[0], SPOT_BOUNDS.y[1])),
})

// spot_x and spot_y are both set or both null; anything else reads as "no spot", which means auto layout.
export const spotFrom = (x: unknown, y: unknown): Spot | null => (isNumber(x) && isNumber(y) ? clampSpot({ x, y }) : null)

export const parseSpot = (json: unknown): Spot | null => (isRecord(json) ? spotFrom(json.x, json.y) : null)

// Where the box in step 6 starts, and the spots boxes without one take in turn: beside the trunk first.
export const DEFAULT_SPOT: Spot = { x: 0.62, y: 0.8 }

const AUTO_SPOTS: readonly Spot[] = [
  { x: 0.22, y: 0.55 },
  { x: 0.78, y: 0.55 },
  { x: 0.34, y: 0.9 },
  { x: 0.66, y: 0.9 },
  { x: 0.1, y: 0.9 },
  { x: 0.9, y: 0.9 },
  { x: 0.3, y: 0.25 },
  { x: 0.7, y: 0.25 },
]

// One spot per box, in the order given. Boxes without a spot take the next free place, so the same pile always
// lays out the same way; more than eight wrap around and overlap.
export function resolveSpots(boxes: readonly { spot: Spot | null }[]): Spot[] {
  let auto = 0
  return boxes.map((b) => b.spot ?? AUTO_SPOTS[auto++ % AUTO_SPOTS.length])
}

// ---- 3D geometry -----------------------------------------------------------------------------------------

// One scale for everything: px on screen per unit of box size.
export type BoxGeometry = ReturnType<typeof boxGeometry>

export function boxGeometry(size: BoxSize, scale: number) {
  const W = size.w * scale
  const D = size.d * scale
  const H = size.h * scale
  // The lid is a shallow box a little wider than the body, sitting over its top edge.
  const lidHeight = Math.max(14, size.h * 0.22) * scale
  const margin = 4 * scale
  const lift = 1.5 * scale
  const lidW = W + 2 * margin
  const lidD = D + 2 * margin
  return {
    scale,
    size,
    W,
    D,
    H,
    lidHeight,
    lidW,
    lidD,
    lift,
    // The lid hinges on the back top edge.
    base: `translate3d(0,${-H / 2}px,${-D / 2 - margin}px)`,
    // Tilting turns around the lid's own center, like a hand holding it.
    pivot: lidD / 2,
    // Room the layout box takes in the flow, a little more than the turned box covers.
    width: Math.round((size.w + size.d) * scale * 0.95),
    height: Math.round((size.h + size.d * 0.45) * scale + 10),
  }
}

// Offsets are in box units so one pose reads the same at any scale.
export type LidPose = { x: number; y: number; rz: number; rx: number }

export const lidTransform = (g: BoxGeometry, p: LidPose): string =>
  `${g.base} translate3d(${p.x * g.scale}px,${-p.y * g.scale}px,0) translateZ(${g.pivot}px) rotateZ(${p.rz}deg) rotateX(${p.rx}deg) translateZ(${-g.pivot}px)`

export const heldPose = (size: BoxSize): LidPose => ({ x: -34, y: size.h * 0.7 + 40, rz: -8, rx: -26 })

// From held up, level off, then press down.
export function lidKeyframes(g: BoxGeometry): Keyframe[] {
  const held = heldPose(g.size)
  const poses: [LidPose, number][] = [
    [held, 0],
    [{ x: -10, y: held.y * 0.45, rz: -4, rx: -10 }, 0.45],
    [{ x: 0, y: 6, rz: -1, rx: -2 }, 0.78],
    [{ x: 0, y: -2, rz: 0, rx: 0 }, 0.9],
    [{ x: 0, y: 0, rz: 0, rx: 0 }, 1],
  ]
  return poses.map(([pose, offset]) => ({ transform: lidTransform(g, pose), offset }))
}

export const LID_TIMING: KeyframeAnimationOptions = { duration: 1300, delay: 350, easing: 'ease-in-out', fill: 'forwards' }

// How a face is banded by the ribbon: 'v' a stripe down it, 'vh' a cross.
export type FaceSpec = {
  key: string
  w: number
  h: number
  transform: string
  ribbon: 'v' | 'vh' | null
  shade: number
  // The drawing this face carries.
  art?: FaceName
  // A body side that the closed lid shades just under its edge.
  shadowed?: boolean
}

const spec = (key: string, w: number, h: number, transform: string, shade: number, rest: Partial<FaceSpec> = {}): FaceSpec => ({
  key,
  w,
  h,
  transform,
  shade,
  ribbon: null,
  ...rest,
})

export function bodyFaces(g: BoxGeometry): FaceSpec[] {
  const { W, D, H } = g
  return [
    spec('front', W, H, `translateZ(${D / 2}px)`, 0, { ribbon: 'v', art: 'front', shadowed: true }),
    spec('back', W, H, `rotateY(180deg) translateZ(${D / 2}px)`, 0.06, { ribbon: 'v', art: 'back', shadowed: true }),
    spec('right', D, H, `rotateY(90deg) translateZ(${W / 2}px)`, 0.1, { ribbon: 'v', art: 'right', shadowed: true }),
    spec('left', D, H, `rotateY(-90deg) translateZ(${W / 2}px)`, 0.12, { ribbon: 'v', art: 'left', shadowed: true }),
    spec('bottom', W, D, `rotateX(-90deg) translateZ(${H / 2}px)`, 0.2),
    // The inside, seen when the lid is up.
    spec('in-floor', W, D, `translateY(${H / 2 - 1}px) rotateX(90deg)`, 0.22),
    spec('in-front', W, H, `translateZ(${D / 2 - 1}px) rotateY(180deg)`, 0.18),
    spec('in-back', W, H, `translateZ(${-D / 2 + 1}px)`, 0.14),
    spec('in-right', D, H, `translateX(${W / 2 - 1}px) rotateY(-90deg)`, 0.2),
    spec('in-left', D, H, `translateX(${-W / 2 + 1}px) rotateY(90deg)`, 0.2),
  ]
}

export function lidFaces(g: BoxGeometry): FaceSpec[] {
  const { lidW: LW, lidD: LD, lidHeight: LH, lift } = g
  const y = -lift + LH / 2
  return [
    spec('top', LW, LD, `translate3d(0,${-lift}px,${LD / 2}px) rotateX(90deg)`, 0, { ribbon: 'vh', art: 'top' }),
    spec('lid-under', LW, LD, `translate3d(0,${-lift + 1}px,${LD / 2}px) rotateX(-90deg)`, 0.16),
    spec('lid-front', LW, LH, `translate3d(0,${y}px,${LD}px)`, 0.04, { ribbon: 'v' }),
    spec('lid-back', LW, LH, `translate3d(0,${y}px,0) rotateY(180deg)`, 0.1, { ribbon: 'v' }),
    spec('lid-right', LD, LH, `translate3d(${LW / 2}px,${y}px,${LD / 2}px) rotateY(90deg)`, 0.14, { ribbon: 'v' }),
    spec('lid-left', LD, LH, `translate3d(${-LW / 2}px,${y}px,${LD / 2}px) rotateY(-90deg)`, 0.16, { ribbon: 'v' }),
  ]
}
