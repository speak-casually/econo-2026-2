import type { ReactNode } from 'react'

// A bottom sheet for one job (a letter, some photos, a record). Escape or a tap on the backdrop closes it.
export function GiftSheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  return (
    <dialog
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal()
      }}
      aria-label={title}
      onClose={onClose}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="mx-auto mt-auto mb-0 w-full max-w-app rounded-t-2xl p-0 backdrop:bg-backdrop"
    >
      <div className="flex max-h-[92vh] flex-col gap-3 overflow-y-auto px-4 pt-6 pb-8">
        <h2 className="text-center text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
