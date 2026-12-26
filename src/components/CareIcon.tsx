import type { CareMomentId } from '../game/care'

const INK = '#392522'
const BLUSH = '#F598A5'
const LEAF = '#7FB069'

/** Small line-and-fill icon for each daily-care moment, matching the HUD's warm ink style. */
export function CareIcon({ id, className }: { id: CareMomentId; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {id === 'berry' && (
        <g>
          <path d="M12 7.5c3.6-2.2 7.8-.4 8 4.2.2 4.4-3.6 8.6-8 9.8-4.4-1.2-8.2-5.4-8-9.8.2-4.6 4.4-6.4 8-4.2z" fill={BLUSH} stroke={INK} strokeWidth="1.6" />
          <path d="M12 7.5c-1.2-2-3-2.8-5.2-2.4 1 1.9 2.6 2.9 5.2 3 2.6-.1 4.2-1.1 5.2-3-2.2-.4-4 .4-5.2 2.4z" fill={LEAF} stroke={INK} strokeWidth="1.3" />
          <path d="M12 8v12" stroke={INK} strokeWidth="1.1" opacity=".45" />
          <circle cx="9" cy="12" r=".9" fill="#FFF8EC" />
          <circle cx="14.5" cy="14.5" r=".9" fill="#FFF8EC" />
        </g>
      )}
      {id === 'flower' && (
        <g>
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <ellipse key={deg} cx="12" cy="6.6" rx="2.4" ry="3.6" fill="#FFD7E4" stroke={INK} strokeWidth="1.2" transform={`rotate(${deg} 12 12)`} />
          ))}
          <circle cx="12" cy="12" r="2.7" fill="#FFE39A" stroke={INK} strokeWidth="1.3" />
        </g>
      )}
      {id === 'kiss' && (
        <path d="M12 20.2c-4.6-2.9-8.2-5.5-8.2-9.4C3.8 8 5.8 6 8.5 6c1.5 0 2.8.8 3.5 2 .7-1.2 2-2 3.5-2 2.7 0 4.7 2 4.7 4.8 0 3.9-3.6 6.5-8.2 9.4z" fill={BLUSH} stroke={INK} strokeWidth="1.6" />
      )}
      {id === 'carry' && (
        <g>
          <path d="M4.2 13.2c0-2 1.6-3.4 3.6-3.4h8.4c2 0 3.6 1.4 3.6 3.4 0 2.8-2.6 4.8-5.6 4.8H9.8c-3 0-5.6-2-5.6-4.8z" fill="#FFE7C8" stroke={INK} strokeWidth="1.6" />
          <path d="M8.4 9.8c.2-1.9 1.6-3 3.6-3s3.4 1.1 3.6 3" stroke={INK} strokeWidth="1.5" />
          <path d="M7.6 14.2c1.2.5 2.2.5 3.4 0m5.4 0c-1.2.5-2.2.5-3.4 0" stroke={INK} strokeWidth="1.2" opacity=".55" />
        </g>
      )}
      {id === 'stroll' && (
        <g>
          <ellipse cx="8.2" cy="8.4" rx="2.3" ry="3.4" fill={INK} transform="rotate(-14 8.2 8.4)" />
          <ellipse cx="15.8" cy="15.4" rx="2.3" ry="3.4" fill={INK} transform="rotate(-14 15.8 15.4)" />
          <path d="M6.6 14.2h4.2M13.4 19.8h4.2" stroke={INK} strokeWidth="1.3" opacity=".5" />
          <path d="M16.8 5.6c1.7.3 2.9 1.2 3.6 2.8" stroke={LEAF} strokeWidth="1.5" />
        </g>
      )}
      {id === 'cozy' && (
        <g>
          <path d="M4 12.2 12 5l8 7.2" stroke={INK} strokeWidth="1.6" />
          <path d="M6.2 11v7.2c0 .8.6 1.4 1.4 1.4h8.8c.8 0 1.4-.6 1.4-1.4V11" fill="#FFE7C8" stroke={INK} strokeWidth="1.6" />
          <path d="M12 17.4c-1.6-1-2.8-1.9-2.8-3.2 0-.9.7-1.6 1.5-1.6.6 0 1 .3 1.3.8.3-.5.7-.8 1.3-.8.8 0 1.5.7 1.5 1.6 0 1.3-1.2 2.2-2.8 3.2z" fill={BLUSH} stroke={INK} strokeWidth="1.1" />
        </g>
      )}
    </svg>
  )
}
