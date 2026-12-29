import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import pageForest from '../assets/page-forest.webp'
import { defs } from '../design/art'
import { Art, Icon, Snow } from '../design/Svg'
import { Toaster } from '../design/ui'
import { CarolButton } from '../features/carol/CarolButton'
import { GuideButton } from '../features/guide/GuideButton'
import { MyGroupsButton } from '../features/group/MyGroupsButton'
import { NotifySheetProvider } from '../features/notify/NotifySheetProvider'
import { TOSS } from '../lib/toss'
import { AppBarContext, CHROME, chromeFor, type Chrome } from './chrome'
import { useWarmTabs } from './warmTabs'

// The shell of every screen: the evening scene behind, then the app bar, the screen and the tab bar in the phone
// frame. What the bars show for a route comes from chrome.ts.
export function Layout() {
  const { pathname, key } = useLocation()
  const navigate = useNavigate()
  const [notFound, setNotFound] = useState(false)
  const chrome: Chrome = notFound ? CHROME['*'] : chromeFor(pathname)
  const [title, setTitle] = useState<string | null>(null)
  const [extra, setExtra] = useState<HTMLElement | null>(null)
  const bar = useMemo(() => ({ setTitle, setNotFound, extra }), [extra])
  useWarmTabs(chrome.tab !== null)

  const view = useRef<HTMLElement>(null)
  // How far each visited screen was scrolled, so Back from a card finds the same place in the house's list.
  const scrolled = useRef(new Map<string, number>())
  useEffect(() => {
    // Newer browsers return a promise from scrollTo, which an effect must not return.
    view.current?.scrollTo(0, scrolled.current.get(key) ?? 0)
    // Only when the screen changes: key alone also changes when a screen replaces its own state.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [pathname])

  const barTitle = title ?? chrome.title

  return (
    <AppBarContext value={bar}>
      <div id="scene" aria-hidden="true">
        <div className="moon" />
        <Snow density={0.9} speed={0.8} />
        <img className="forest" src={pageForest} alt="" loading="lazy" decoding="async" />
      </div>
      {/* The crayon filters and the glow every piece of art refers to by id. Mounted once, here. */}
      <Art html={defs} />

      <div className="stage">
        <div className={chrome.wide ? 'shell wide' : 'shell'} id="shell">
          {/* Around the app bar too: the guide there waits for the sign-in contact check. */}
          <NotifySheetProvider>
            <header className="appbar">
              {/* Toss draws its own back button above the app; two would fail its review. */}
              {chrome.back && !TOSS && (
                <Link
                  className="iconbtn"
                  to={chrome.back}
                  aria-label="뒤로"
                  onClick={(e) => {
                    // key is 'default' only on the first screen of this visit: there is nothing in the app to go back to.
                    if (!chrome.backToPrevious || key === 'default') return
                    e.preventDefault()
                    navigate(-1)
                  }}
                >
                  <Icon name="back" />
                </Link>
              )}
              {/* The screen's one h1. A screen with no bar title (the 404) carries its own. */}
              {barTitle ? <h1 className="t hand">{barTitle}</h1> : <div className="t" />}
              <span ref={setExtra} className="contents" />
              {!chrome.hideGuide && <GuideButton />}
              <CarolButton />
            </header>

            <main className="view" ref={view} tabIndex={-1} onScroll={(e) => e.target === e.currentTarget && scrolled.current.set(key, e.currentTarget.scrollTop)}>
              <Outlet />
            </main>
          </NotifySheetProvider>

          {chrome.tab && (
            <nav className="tabbar" aria-label="하단 탭">
              <MyGroupsButton current={chrome.tab === 'groups'} />
              <Link to="/me" aria-current={chrome.tab === 'me' ? 'page' : undefined}>
                <Icon name="me" />
                <span>마이</span>
              </Link>
            </nav>
          )}
          <Toaster />
        </div>
      </div>
    </AppBarContext>
  )
}
