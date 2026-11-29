import { useCallback, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/auth'
import { NotifyChannelSheet } from './NotifyChannelSheet'
import { NotifySheetContext, type NotifySheetRequest } from './notify'

type OpenSheet = NotifySheetRequest & { resolve(goOn: boolean): void }

// Mounted in the layout, above the routes, so a sheet opened just before a navigate stays up on the next screen.
export function NotifySheetProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [sheet, setSheet] = useState<OpenSheet | null>(null)

  const open = useCallback(
    (request: NotifySheetRequest = {}) => new Promise<boolean>((resolve) => setSheet({ ...request, resolve })),
    [],
  )

  return (
    <NotifySheetContext value={open}>
      {children}
      {sheet && session && (
        <NotifyChannelSheet
          userId={session.user.id}
          accountEmail={session.user.email ?? ''}
          consent={sheet.consent}
          returnState={sheet.returnState}
          onDone={(goOn) => {
            setSheet(null)
            sheet.resolve(goOn)
          }}
        />
      )}
    </NotifySheetContext>
  )
}
