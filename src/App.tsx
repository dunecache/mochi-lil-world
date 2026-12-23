import { Suspense, lazy, useSyncExternalStore } from 'react'

const Sheet = lazy(() => import('./SheetPage'))
const IslandPage = lazy(() => import('./world/IslandPage'))

/** Two pages: the island, and the character sheet at #sheet. */
const usePage = () =>
  useSyncExternalStore(
    (fn) => {
      window.addEventListener('hashchange', fn)
      return () => window.removeEventListener('hashchange', fn)
    },
    () => (window.location.hash === '#sheet' ? 'sheet' : 'island'),
  )

export default function App() {
  const page = usePage()
  return (
    <main className="fixed inset-0 overflow-hidden">
      <Suspense fallback={null}>{page === 'sheet' ? <Sheet /> : <IslandPage />}</Suspense>
    </main>
  )
}
