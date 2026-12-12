// The gift editor's steps as one machine: which steps a flow has, which can be opened, and where next and
// previous lead. A box that can no longer be sent (after the deadline, or refused for good) has no steps at all;
// GiftForm shows it as one read-only page.
export type StepId = 'to' | 'box' | 'deco' | 'inside' | 'check'

// new: a gift placed from a house or the group home. edit: a gift already placed. entry: the box made while
// creating or joining an all-manito group. Only a new gift chooses who gets it.
export type Flow = 'new' | 'edit' | 'entry'

export const STEP_LABEL: Record<StepId, string> = {
  to: '받는 사람',
  box: '상자',
  deco: '그림·스티커',
  inside: '속 채우기',
  check: '확인',
}

const FLOW_STEPS: Record<Flow, readonly StepId[]> = {
  new: ['to', 'box', 'deco', 'inside', 'check'],
  edit: ['box', 'deco', 'inside', 'check'],
  entry: ['box', 'deco', 'inside', 'check'],
}

// at: the step on screen. seen: the furthest step opened so far; steps up to it can be jumped to.
export type Steps = { steps: readonly StepId[]; at: number; seen: number }

// An edit opens every step at once, since each one was filled in before. atCheck starts on the last step, for a
// box that came back mid-save.
export function startSteps(flow: Flow, { atCheck = false } = {}): Steps {
  const steps = FLOW_STEPS[flow]
  const last = steps.length - 1
  return { steps, at: atCheck ? last : 0, seen: flow === 'edit' || atCheck ? last : 0 }
}

export const currentStep = ({ steps, at }: Steps): StepId => steps[at]

export const followingStep = ({ steps, at }: Steps): StepId | null => steps[at + 1] ?? null

export const canGoTo = ({ steps, seen }: Steps, index: number): boolean =>
  Number.isInteger(index) && index >= 0 && index < steps.length && index <= seen

export const nextStep = (s: Steps): Steps =>
  s.at + 1 < s.steps.length ? { ...s, at: s.at + 1, seen: Math.max(s.seen, s.at + 1) } : s

export const previousStep = (s: Steps): Steps => ({ ...s, at: Math.max(0, s.at - 1) })

export const goToStep = (s: Steps, index: number): Steps => (canGoTo(s, index) ? { ...s, at: index } : s)

// 고치기 on the check step names the step, not its position.
export const goToStepId = (s: Steps, id: StepId): Steps => goToStep(s, s.steps.indexOf(id))
