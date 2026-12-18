// One line of feedback above the tab bar, shown by <Toaster> (design/ui.tsx) in the layout.
let show: ((message: string) => void) | null = null

export const toast = (message: string) => show?.(message)

export const onToast = (listener: typeof show) => {
  show = listener
}

// The top layer stacks in opening order, so open it again to sit above a sheet opened since the last toast.
// Without the Popover API (Safari < 17) the element is a plain fixed box and the .on class alone shows it.
export function raiseToast(el: HTMLElement) {
  if (!('showPopover' in el)) return
  if (el.matches(':popover-open')) el.hidePopover()
  el.showPopover()
}
