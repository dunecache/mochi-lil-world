import { useEffect, useRef } from 'react'
import { mochiAudio } from '../audio/mochi'
import { CareIcon } from '../components/CareIcon'
import { CARE_MOMENTS, type CareMomentId } from '../game/care'
import { useGameStore } from '../store'
import { shareBerryWithHer } from './careAction'
import { giveFlowerToHer } from './giftAction'
import { triggerKiss } from './kissAction'
import { useCanGiveFlowerHere } from './useCanGiveFlowerHere'

export function CarePanel({ onClose }: { onClose: () => void }) {
  const careMoments = useGameStore((s) => s.careMoments)
  const careDone = useGameStore((s) => s.careDone)
  const inventory = useGameStore((s) => s.inventory)
  const flowers = useGameStore((s) => s.flowers)
  const carry = useGameStore((s) => s.carry)
  const nearFlowers = useCanGiveFlowerHere()
  const close = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    close.current?.focus()
  }, [])
  const full = careMoments.length > 0 && careMoments.every((id) => careDone.includes(id))
  const runAction = (id: CareMomentId) => {
    if (id === 'kiss') triggerKiss()
    else if (id === 'carry') {
      const next = !useGameStore.getState().carry
      useGameStore.getState().carryHer(next)
      mochiAudio.play(next ? 'pickup' : 'thump')
    } else if (id === 'berry') shareBerryWithHer()
    else if (id === 'flower') giveFlowerToHer()
    onClose()
  }
  const actionButton = 'key whitespace-nowrap px-3 py-1.5 font-display text-[13px] font-semibold'
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 grid place-items-center bg-[#4a2a2533] p-3 backdrop-blur-[2px] sm:place-items-center sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="care-panel-title"
        className="panel max-h-[calc(100dvh-24px)] w-full max-w-[440px] overflow-y-auto p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-cocoa-soft">A little at a time</p>
            <h2 id="care-panel-title" className="font-display text-[26px] font-semibold leading-tight">
              Mochiko’s day
            </h2>
          </div>
          <button ref={close} type="button" onClick={onClose} aria-label="Close Mochiko’s day" className="key grid size-10 shrink-0 place-items-center">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <ul className="mt-4 grid gap-2.5">
          {careMoments.map((id) => {
            const def = CARE_MOMENTS[id]
            const done = careDone.includes(id)
            return (
              <li
                key={id}
                className={`flex items-center gap-3 rounded-2xl border-[1.5px] border-line bg-card p-3 ${done ? 'opacity-60' : ''}`}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#FFF6E4] text-cocoa" aria-hidden="true">
                  <CareIcon id={id} className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[16px] font-semibold leading-tight">{def.title}</p>
                  <p className="pt-0.5 text-[13px] leading-snug text-cocoa-soft">{def.blurb}</p>
                </div>
                <div className="shrink-0">
                  {done ? (
                    <span className="flex items-center gap-1 text-[12px] font-semibold text-cocoa-soft">
                      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m5 12.5 4.5 4.5L19 7.5" />
                      </svg>
                      done
                    </span>
                  ) : id === 'kiss' ? (
                    <button type="button" onClick={() => runAction(id)} className={`${actionButton} bg-[#FFE4F0] text-[#A84370] hover:bg-[#FFCBE0]`}>
                      Kiss
                    </button>
                  ) : id === 'carry' ? (
                    <button type="button" aria-pressed={carry} onClick={() => runAction(id)} className={actionButton}>
                      {carry ? 'Put down' : 'Carry'}
                    </button>
                  ) : id === 'berry' ? (
                    inventory > 0 ? (
                      <button type="button" onClick={() => runAction(id)} className={actionButton}>
                        Share berry
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        aria-label="Share a berry — find a berry first"
                        className={`${actionButton} opacity-60`}
                      >
                        Need a berry
                      </button>
                    )
                  ) : id === 'flower' ? (
                    flowers > 0 ? (
                      nearFlowers ? (
                        <button type="button" onClick={() => runAction(id)} className={actionButton}>
                          Give flower
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          aria-label="Give a flower — only near wildflowers"
                          className={`${actionButton} opacity-60`}
                        >
                          Not near flowers
                        </button>
                      )
                    ) : (
                      <button
                        type="button"
                        disabled
                        aria-label="Give a flower — pick a flower first"
                        className={`${actionButton} opacity-60`}
                      >
                        Need a flower
                      </button>
                    )
                  ) : (
                    <span className="whitespace-nowrap rounded-md border border-cocoa/20 bg-[#FFF6E4] px-1.5 py-0.5 text-[12px] font-semibold text-cocoa-soft">
                      {def.hint}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <p aria-live="polite" className="flex items-center justify-center gap-1.5 pt-4 text-[13px] leading-snug text-cocoa-soft">
          {full && <CareIcon id="kiss" className="size-4 shrink-0" />}
          <span>{full ? 'Her day feels full and warm.' : 'Little things, whenever you like.'}</span>
        </p>
      </div>
    </div>
  )
}
