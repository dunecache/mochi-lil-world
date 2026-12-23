import type { Accessory, Expression } from '../store/useDemoStore'

const INK = '#392522'

/** Mini Mochi heads for the expression keys, drawn from the sheet's Expressions row. */
export function FaceIcon({ mood, className }: { mood: Expression; className?: string }) {
  const lid = (cx: number) => <path d={`M${cx - 4} 20.500q4 5 8 0`} fill="none" stroke={INK} strokeWidth="1.800" strokeLinecap="round" />
  const eye = (cx: number, r = 1) => (
    <g>
      <ellipse cx={cx} cy="21" rx={3.7 * r} ry={4.4 * r} fill={INK} />
      {mood === 'Excited' ? (
        <path d={`M${cx - 0.6} 16.800l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9z`} fill="#fff" />
      ) : (
        <circle cx={cx - 1.2} cy="19.200" r="1.250" fill="#fff" />
      )}
    </g>
  )
  const closed = mood === 'Blink' || mood === 'Sleepy'
  const open = mood === 'Happy' || mood === 'Excited'
  return (
    <svg viewBox="0 0 48 40" className={className} aria-hidden="true">
      <g fill="#F2B878">
        <circle cx="11" cy="9" r="6.500" />
        <circle cx="37" cy="9" r="6.500" />
        <path d="M24 5c12 0 20 9 20 20 0 9-8 14-20 14S4 34 4 25C4 14 12 5 24 5z" />
      </g>
      <circle cx="11" cy="9.500" r="3.400" fill="#F598A5" />
      <circle cx="37" cy="9.500" r="3.400" fill="#F598A5" />
      <path d="M24 22.500c3 0 4.500 3 8.500 2.500C37 24 41 25.500 41 30c0 5-7.500 8-17 8S7 35 7 30c0-4.500 4-6 8.500-5 4 .5 5.500-2.500 8.500-2.500z" fill="#FFF0D9" />
      <ellipse cx="11.500" cy="30" rx="3" ry="2" fill="#F598A5" opacity=".45" />
      <ellipse cx="36.500" cy="30" rx="3" ry="2" fill="#F598A5" opacity=".45" />
      {closed ? (
        <>
          {lid(15)}
          {lid(33)}
        </>
      ) : (
        <>
          {eye(15, mood === 'Surprised' ? 1.12 : 1)}
          {eye(33, mood === 'Surprised' ? 1.12 : 1)}
        </>
      )}
      <ellipse cx="24" cy="25.500" rx="2.200" ry="1.500" fill="#F58C9C" />
      {open && <path d={mood === 'Excited' ? 'M19 29.500h10q-.5 6.500-5 6.500t-5-6.500z' : 'M20.500 29.500h7q-.3 4.500-3.500 4.500t-3.500-4.500z'} fill="#8E2F33" />}
      {open && <ellipse cx="24" cy={mood === 'Excited' ? 34 : 32.6} rx="2.400" ry="1.500" fill="#F58C9C" />}
      {mood === 'Surprised' && <ellipse cx="24" cy="31.500" rx="1.800" ry="2.300" fill="#8E2F33" stroke={INK} strokeWidth=".9" />}
      {(closed || mood === 'Neutral') && (
        <path d="M20 29.500q2 2.400 4 0 2 2.400 4 0" fill="none" stroke={INK} strokeWidth="1.300" strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  )
}

export function AccessoryIcon({ kind, className }: { kind: Accessory; className?: string }) {
  return (
    <svg viewBox="0 0 32 28" className={className} aria-hidden="true">
      {kind === 'None' && (
        <g fill="none" stroke="#B4937C" strokeWidth="2.200" strokeLinecap="round">
          <circle cx="16" cy="14" r="8.500" />
          <path d="M10.200 19.800l11.600-11.600" />
        </g>
      )}
      {kind === 'FlowerCrown' && (
        <g>
          <path d="M3 17q13 9 26 0" fill="none" stroke="#9CC98A" strokeWidth="3" strokeLinecap="round" />
          {[['5', '14', '#A9D3E8'], ['16', '19', '#F6B7C6'], ['27', '14', '#C9B6E4']].map(([x, y, c]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              {[0, 72, 144, 216, 288].map((a) => (
                <circle key={a} cx="0" cy="-3" r="2.300" fill={c} transform={`rotate(${a})`} />
              ))}
              <circle r="1.600" fill="#F6CC72" />
            </g>
          ))}
        </g>
      )}
      {kind === 'Glasses' && (
        <g fill="none" stroke="#8A5FB0" strokeWidth="2.600" strokeLinecap="round">
          <circle cx="9" cy="15" r="6" />
          <circle cx="23" cy="15" r="6" />
          <path d="M14.800 13.500q1.200-1.200 2.400 0" />
        </g>
      )}
      {kind === 'WizardHat' && (
        <g>
          <path d="M16.500 1.500q1.500 0 2 1.500l5.500 17.500H8L15 3q.5-1.500 1.500-1.500z" fill="#8E6BBF" />
          <path d="M9.400 16.500h13.300l1.300 4H8z" fill="#F2BE5C" />
          <ellipse cx="16" cy="22" rx="14" ry="3.600" fill="#8E6BBF" />
        </g>
      )}
    </svg>
  )
}

const tool = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const ToolIcon = {
  overlay: (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" {...tool}>
      <rect x="3.500" y="3.500" width="12" height="12" rx="2.500" />
      <path d="M8.500 18.500v0a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2" strokeDasharray="2.600 2.600" />
    </svg>
  ),
  ortho: (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" {...tool}>
      <path d="M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9z" />
      <path d="M4.200 7.500L12 12l7.800-4.500M12 12v9" />
    </svg>
  ),
  wire: (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" {...tool}>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M3.500 12h17M12 3.500c-4.500 5-4.500 12 0 17M12 3.500c4.500 5 4.500 12 0 17" />
    </svg>
  ),
  flat: (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true" {...tool}>
      <path d="M12 3.500c3.500 4 6 7 6 10.200a6 6 0 0 1-12 0C6 10.500 8.500 7.500 12 3.500z" />
      <path d="M12 7v12.700a6 6 0 0 0 0-16.200z" fill="currentColor" stroke="none" opacity=".35" />
    </svg>
  ),
}
