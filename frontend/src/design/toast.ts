// One line of feedback above the tab bar, shown by <Toaster> (design/ui.tsx) in the layout.
let show: ((message: string) => void) | null = null

export const toast = (message: string) => show?.(message)

export const onToast = (listener: typeof show) => {
  show = listener
}
