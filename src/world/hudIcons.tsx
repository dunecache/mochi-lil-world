import type { AccessoryId } from '../game/progression'

export function BerryIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 21.5C7 19 4 14.5 4.6 10.5 5 7.5 8.5 6.8 12 8c3.5-1.2 7-.5 7.4 2.5.6 4-2.4 8.5-7.4 11z" fill="#EC6A66" />
      <path d="M12 8.8 7 9.2l2-3.4L12 3l3 2.8 2 3.4z" fill="#7DBE69" stroke="#7DBE69" strokeWidth="1.2" strokeLinejoin="round" />
      {[[9, 12.5], [14.8, 12.5], [12, 15.5]].map(([x, y]) => (
        <ellipse key={x} cx={x} cy={y} rx=".7" ry="1.1" fill="#FFE3A6" />
      ))}
    </svg>
  )
}

export function FlowerIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 13.5c-.2 3-1.4 5-3.6 6.4" fill="none" stroke="#7DBE69" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 18.8c1.7-.4 3-1.2 3.8-2.2-1.8-.8-3.2-.4-3.8.4z" fill="#8CCB74" />
      {[0, 72, 144, 216, 288].map((r) => (
        <ellipse key={r} cx="12" cy="5.4" rx="2.3" ry="3.4" fill="#F9B6C8" transform={`rotate(${r} 12 9.5)`} />
      ))}
      <circle cx="12" cy="9.5" r="2.4" fill="#FFD978" />
    </svg>
  )
}

export function OutfitIcon({ id, className = '' }: { id: AccessoryId; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      {id === 'flower_crown' && (
        <>
          <path d="M9 32c6 5 24 5 30 0" fill="none" stroke="#7DBE69" strokeWidth="4.5" strokeLinecap="round" />
          {([[13, 27, '#F9B6C8'], [24, 23, '#FFD978'], [35, 27, '#F9B6C8']] as const).map(([x, y, c]) => (
            <g key={x}>
              {[0, 72, 144, 216, 288].map((r) => (
                <ellipse key={r} cx={x} cy={y - 4.6} rx="2.5" ry="3.5" fill={c} transform={`rotate(${r} ${x} ${y})`} />
              ))}
              <circle cx={x} cy={y} r="1.9" fill="#FFF4E0" />
            </g>
          ))}
        </>
      )}
      {id === 'glasses' && (
        <>
          <circle cx="15" cy="25" r="8.5" fill="#E7F4FA" fillOpacity=".7" stroke="#7C5A4D" strokeWidth="3" />
          <circle cx="33" cy="25" r="8.5" fill="#E7F4FA" fillOpacity=".7" stroke="#7C5A4D" strokeWidth="3" />
          <path d="M23.5 25h1M6.5 23 3 20M41.5 23 45 20" fill="none" stroke="#7C5A4D" strokeWidth="3" strokeLinecap="round" />
          <path d="m12 22 3-2M30 22l3-2" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {id === 'wizard_hat' && (
        <>
          <path d="M24 5 11 33c7 3.5 19 3.5 26 0z" fill="#B79AE6" />
          <path d="M11.5 29c7 3 18 3 25 0l1 4c-7 3.2-20 3.2-27 0z" fill="#9C7FD8" />
          <ellipse cx="24" cy="36" rx="17" ry="4.5" fill="#A98BEA" />
          <path d="m27 16 1.7 3.4 3.8.6-2.7 2.6.6 3.7-3.4-1.8-3.4 1.8.6-3.7-2.7-2.6 3.8-.6z" fill="#FFE08A" />
        </>
      )}
    </svg>
  )
}

export function StarIcon({ className = '', filled = true }: { className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2.600l2.900 5.900 6.500.950-4.700 4.580 1.110 6.470L12 17.450 6.190 20.5 7.3 14.03 2.6 9.45l6.5-.95z"
        fill={filled ? '#FFD56E' : '#E7DCCB'}
        stroke={filled ? '#E3A94A' : '#CBBBA4'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {filled && <path d="M12 6.4l1.3 2.7 2.9.4-2.1 2.1.5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2.1 2.9-.4z" fill="#FFF4C8" />}
    </svg>
  )
}
