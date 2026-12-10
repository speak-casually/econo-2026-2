import { DEFAULT_SPOT } from './boxShape'
import { draftProblem, type DraftProblem, type GiftDraft } from './gift'

// The six steps of making a box, in order. The form holds one step id and everything else follows from this table.
export const STEPS = [
  { id: 'template', label: '상자 고르기', title: '기본 상자를 골라요' },
  { id: 'size', label: '크기 조절', title: '크기를 맞춰요' },
  { id: 'faces', label: '면에 그리기', title: '면마다 그려요' },
  { id: 'fill', label: '물품 넣기', title: '상자 안을 채워요' },
  { id: 'lid', label: '뚜껑 닫기', title: '뚜껑을 닫아요' },
  { id: 'place', label: '트리 옆에 두기', title: '트리 옆에 놓아요' },
] as const

export type StepId = (typeof STEPS)[number]['id']

export const FIRST_STEP: StepId = STEPS[0].id
export const LAST_STEP: StepId = STEPS[STEPS.length - 1].id

export const stepIndex = (step: StepId): number => STEPS.findIndex((s) => s.id === step)

export const stepBefore = (step: StepId): StepId => STEPS[Math.max(0, stepIndex(step) - 1)].id

// What keeps a draft from leaving a step forward. Only 물품 넣기 asks for anything: the box must hold a letter, a
// photo or a record, and nothing may still be uploading or over its limit.
export const stepProblem = (step: StepId, draft: GiftDraft): DraftProblem | null => (step === 'fill' ? draftProblem(draft) : null)

// The last step this draft may stand on. Past 물품 넣기 only an empty or unfinished box is held back, so one that
// was filled in and then emptied cannot slip to the lid or the floor.
export function reachableStep(draft: GiftDraft): StepId {
  return STEPS.find((s) => stepProblem(s.id, draft))?.id ?? LAST_STEP
}

export const canEnter = (step: StepId, draft: GiftDraft): boolean => stepIndex(step) <= stepIndex(reachableStep(draft))

// The step after this one, or this one again when the draft may not leave it yet.
export function stepAfter(step: StepId, draft: GiftDraft): StepId {
  if (stepProblem(step, draft)) return step
  return STEPS[Math.min(STEPS.length - 1, stepIndex(step) + 1)].id
}

// Step 6 shows a box with no spot at DEFAULT_SPOT, so entering it puts the box there: it lands where it was seen,
// not on a free spot the house would pick.
export const enterStep = (step: StepId, draft: GiftDraft): GiftDraft =>
  step === 'place' && !draft.spot ? { ...draft, spot: DEFAULT_SPOT } : draft
