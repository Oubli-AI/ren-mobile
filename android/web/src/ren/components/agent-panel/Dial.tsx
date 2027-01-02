/** A dial over its stops: the browser's own slider, drawn as a ruler whose marks fill up to the needle. */
import type { CSSProperties } from 'react'
import { cn } from '@/utils/cn'

export interface DialStop { id: string; label: string }

/** Evenly spaced hairlines from edge to edge, in the colour of the text. */
const marks = (count: number): CSSProperties => ({
  backgroundImage: `repeating-linear-gradient(to right, currentColor 0 1px, transparent 1px calc((100% - 1px) / ${count}))`,
})

export function Dial({ label, stops, value, onChange, needle = 'bg-current', ends = false, className }: {
  label: string
  stops: readonly DialStop[]
  value: string
  onChange: (id: string) => void
  /** The needle's colour; it is the text's unless this dial is the view's one orange mark. */
  needle?: string | undefined
  /** Names only the first and last stop, where there are too many to read. */
  ends?: boolean | undefined
  className?: string | undefined
}) {
  const last = stops.length - 1
  const at = stops.findIndex(({ id }) => id === value)
  const percent = last > 0 ? (Math.max(at, 0) / last) * 100 : 0
  const pick = (index: number) => { const stop = stops[index]; if (stop) onChange(stop.id) }
  const ruler = (count: number, height: string) => <>
    <span className={cn('absolute inset-x-0 bottom-0 opacity-25', height)} style={marks(count)} />
    <span className={cn('absolute inset-x-0 bottom-0 transition-[clip-path] duration-400 ease-smooth', height)}
      style={{ ...marks(count), clipPath: `inset(0 ${100 - percent}% 0 0)` }} />
  </>
  return <div className={className}>
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-[13px] font-medium opacity-65">{label}</span>
      <span className="font-display text-[19px] font-medium leading-none tracking-[-0.02em]">{stops[at]?.label ?? 'Model’s own'}</span>
    </div>
    {last > 0 && <div className="relative mt-3">
      {/* As wide as the ruler plus its own thumb, so each stop's thumb stands over the ruler's mark. */}
      <input type="range" min={0} max={last} step={1} value={Math.max(at, 0)} aria-label={label} aria-valuetext={stops[at]?.label ?? 'Model’s own'}
        onChange={(event) => pick(event.currentTarget.valueAsNumber)} onClick={(event) => pick(event.currentTarget.valueAsNumber)}
        className="peer absolute -inset-x-2.5 inset-y-0 z-10 m-0 h-full w-[calc(100%+20px)] cursor-pointer appearance-none opacity-0 [&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none" />
      <div aria-hidden className="relative h-8">
        {ruler(last * Math.max(2, Math.round(40 / last)), 'h-3')}
        {ruler(last, 'h-5')}
      </div>
      {at >= 0 && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-8 transition-transform duration-400 ease-smooth peer-focus-visible:[&>span]:ring-2 peer-focus-visible:[&>span]:ring-current"
        style={{ transform: `translateX(${percent}%)` }}>
        <span className={cn('absolute -left-[1.5px] top-0 h-full w-[3px] rounded-full', needle)} />
      </div>}
      <div aria-hidden className="relative mt-2 h-4 text-[11px] leading-4">
        {stops.map(({ id, label: name }, index) => (!ends || index === 0 || index === last) && <span key={id}
          className={cn('absolute whitespace-nowrap transition-opacity duration-150', index === at ? 'font-medium' : 'opacity-55',
            index === 0 ? 'left-0' : index === last ? 'right-0' : '-translate-x-1/2')}
          style={index > 0 && index < last ? { left: `${(index / last) * 100}%` } : undefined}>{name}</span>)}
      </div>
    </div>}
  </div>
}
