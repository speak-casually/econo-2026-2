import type { GiftDraft } from '../gift'

// What every step is given: the draft, a way to change part of it, and the box's turn, which carries from step to
// step so the box does not spin back each time.
export type StepProps = {
  draft: GiftDraft
  edit(next: Partial<GiftDraft>): void
  rotY: number
  onRotate(next: (rotY: number) => number): void
}
