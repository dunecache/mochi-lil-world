import { mochiAudio } from '../audio/mochi'
import { useGameStore } from '../store'
import { shareBerryWithHer } from './careAction'
import { giveFlowerToHer } from './giftAction'
import { BerryIcon, FlowerIcon } from './hudIcons'
import { triggerKiss } from './kissAction'
import { input } from './useIslandStore'
import { useCanGiveFlowerHere } from './useCanGiveFlowerHere'

export function MochikoActions({
  open,
  onOpenChange,
  swimming,
  touch,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  swimming: boolean
  touch: boolean
}) {
  const inventory = useGameStore((s) => s.inventory)
  const flowers = useGameStore((s) => s.flowers)
  const carry = useGameStore((s) => s.carry)
  const nearFlowers = useCanGiveFlowerHere()
  const row = 'flex items-center gap-2 px-4 py-2.5 font-display text-[15px] font-semibold'
  return (
    <div className="flex flex-col items-end gap-2">
      {open && (
        <div id="mochiko-actions" role="group" aria-label="Things to do with Mochiko" className="panel flex flex-col items-stretch gap-2 p-2">
          <button
            type="button"
            onClick={() => {
              triggerKiss()
              onOpenChange(false)
            }}
            aria-label="Kiss Mochiko to restore softness"
            className={`key ${row} bg-[#FFE4F0] text-[#A84370] hover:bg-[#FFCBE0]`}
          >
            <span aria-hidden="true">💋</span> Kiss
          </button>
          <button
            type="button"
            aria-pressed={carry}
            aria-label={carry ? 'Put Mochiko down' : 'Carry Mochiko with you'}
            onClick={() => {
              const next = !useGameStore.getState().carry
              useGameStore.getState().carryHer(next)
              mochiAudio.play(next ? 'pickup' : 'thump')
              onOpenChange(false)
            }}
            className={`key ${row}`}
          >
            <span aria-hidden="true">{carry ? '🤲' : '🫶'}</span> {carry ? 'Put down' : 'Carry'}
          </button>
          {inventory > 0 && (
            <button
              type="button"
              onClick={() => {
                shareBerryWithHer()
                onOpenChange(false)
              }}
              aria-label="Share a berry with Mochiko"
              className={`key ${row} [--edge:#C76B8E] [--face:#FFE4F0] [--rim:#E79AB8]`}
            >
              <BerryIcon className="size-5 shrink-0" />
              Share berry
            </button>
          )}
          {flowers > 0 && !swimming && nearFlowers && (
            <button
              type="button"
              onClick={() => {
                giveFlowerToHer()
                onOpenChange(false)
              }}
              aria-label={touch ? 'Give a flower to Mochiko' : 'Give a flower to Mochiko (G)'}
              className={`key ${row} [--edge:#C76B8E] [--face:#FFE4F0] [--rim:#E79AB8]`}
            >
              <FlowerIcon className="size-5 shrink-0" />
              Give flower
              {!touch && (
                <span className="rounded-md border border-cocoa/25 bg-card/70 px-1.5 font-display text-[12px] font-semibold">G</span>
              )}
            </button>
          )}
          {inventory > 0 && (
            <button
              type="button"
              onClick={() => {
                input.feed = true
                onOpenChange(false)
              }}
              className={`coral-btn ${row}`}
            >
              <BerryIcon className="size-5 shrink-0" />
              Feed Mochi
              {!touch && (
                <span className="rounded-md border border-white/40 bg-white/20 px-1.5 font-display text-[12px] font-semibold">E</span>
              )}
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mochiko-actions"
        onClick={() => onOpenChange(!open)}
        className="key flex items-center gap-1.5 px-4 py-2.5 font-display text-[15px] font-semibold"
      >
        Mochiko
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
    </div>
  )
}
