import { useEffect, useRef } from 'react'
import { warmthFor } from '../game/stars'
import { useQualityStore } from '../quality/store'
import { useGameStore } from '../store'
import { OutfitIcon, StarIcon } from './hudIcons'
import { useIslandStore } from './useIslandStore'

export function IslandMenu({
  onClose,
  onOpenJournal,
  onOpenWardrobe,
  onOpenQuality,
}: {
  onClose: () => void
  onOpenJournal: () => void
  onOpenWardrobe: () => void
  onOpenQuality: () => void
}) {
  const stars = useGameStore((s) => s.stars)
  const paused = useIslandStore((s) => s.paused)
  const qualityMode = useQualityStore((s) => s.mode)
  const qualityLevel = useQualityStore((s) => s.level)
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
  }, [])
  const doorUnlocked = warmthFor(stars).doorUnlocked
  const qualityLabel = qualityMode === 'auto' ? `Auto · ${qualityLevel}` : qualityMode
  const item = 'key flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left font-display text-[15px] font-semibold'
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 grid place-items-center bg-[#4a2a2533] p-3 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        id="island-menu"
        role="dialog"
        aria-modal="true"
        aria-labelledby="island-menu-title"
        className="panel max-h-[calc(100dvh-24px)] w-full max-w-[360px] overflow-y-auto p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-cocoa-soft">A little corner of the island</p>
            <h2 id="island-menu-title" className="font-display text-[26px] font-semibold leading-tight">Island menu</h2>
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Close island menu" className="key grid size-10 shrink-0 place-items-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <nav aria-label="Island menu" className="mt-4 grid gap-2">
          <button
            type="button"
            className={item}
            onClick={() => {
              useIslandStore.getState().openStarBook()
              onClose()
            }}
          >
            <StarIcon className="size-5 shrink-0" />
            Star Book
          </button>
          <button type="button" className={item} onClick={onOpenJournal}>
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 3.5h13.5v17H5z" />
              <path d="M8.5 8h6.5M8.5 12h6.5M8.5 16h4" />
            </svg>
            Journal
          </button>
          <button type="button" className={item} onClick={onOpenWardrobe}>
            <OutfitIcon id="flower_crown" className="size-5 shrink-0" />
            Wardrobe
          </button>
          <button
            type="button"
            className={item}
            aria-label={`Graphics quality: ${qualityMode === 'auto' ? `automatic, currently ${qualityLevel}` : qualityMode}. Open graphics settings`}
            onClick={onOpenQuality}
          >
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2" />
              <circle cx="12" cy="12" r="3.2" />
            </svg>
            <span className="min-w-0 flex-1">Graphics quality</span>
            <span className="shrink-0 text-[12px] font-medium capitalize text-cocoa-soft">{qualityLabel}</span>
          </button>
          <button
            type="button"
            className={item}
            aria-pressed={paused}
            aria-label={paused ? 'Resume the game' : 'Pause the game (P)'}
            onClick={() => {
              useIslandStore.getState().togglePaused()
              onClose()
            }}
          >
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="currentColor" aria-hidden="true">
              {paused ? <path d="M8 5.5v13l11-6.5z" /> : <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />}
            </svg>
            {paused ? 'Resume' : 'Pause'}
          </button>
          <a href="#sheet" onClick={onClose} className={item}>
            <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 3.5h13.5v17H5z" />
              <path d="M12 7.5a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM8.5 17c.8-2 2-2.8 3.5-2.8s2.7.8 3.5 2.8" />
            </svg>
            Character sheet
          </a>
        </nav>
        {doorUnlocked && (
          <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[13px] font-medium text-[#8A5B3B]">
            <span className="size-2 shrink-0 rounded-full bg-[#FFD56E] shadow-[0_0_0_3px_#FFE9B0]" aria-hidden="true" />
            Cottage door is open.
          </p>
        )}
      </div>
    </div>
  )
}
