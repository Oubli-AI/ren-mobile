/**
 * The opening sequence's scenes (docs/brand.md § Opening): one SVG illustration per sidebar destination, each acting
 * out its word on a 400 × 400 stage. Drawn here rather than as image files so they animate with framer-motion and stay
 * crisp at any size. The ids are prefixed so they can't collide with another SVG on the page.
 */
import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { LOGOTYPE_DOT } from './logotype'

const V = '#8D98FE'
const VD = '#5543FF'
const W = '#F7F7FF'
const SOFT = 'rgba(141,152,254,0.22)'
const FAINT = 'rgba(141,152,254,0.10)'
const EXPO = [0.19, 1, 0.22, 1] as const
const MONO = 'JetBrains Mono, monospace'
const SANS = 'Inter Variable, sans-serif'
const DISPLAY = 'Bricolage Grotesque Variable, sans-serif'
const C = 200

const pol = (r: number, deg: number) => [C + r * Math.cos((deg * Math.PI) / 180), C + r * Math.sin((deg * Math.PI) / 180)] as const

export function OpeningDefs() {
  return (
    <defs>
      <radialGradient id="ren-open-orb" cx="50%" cy="42%" r="60%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="35%" stopColor={V} />
        <stop offset="100%" stopColor={VD} />
      </radialGradient>
      <linearGradient id="ren-open-volt" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#B3BDFF" />
        <stop offset="100%" stopColor={VD} />
      </linearGradient>
      <radialGradient id="ren-open-halo" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor={VD} stopOpacity="0.55" />
        <stop offset="100%" stopColor={VD} stopOpacity="0" />
      </radialGradient>
      <filter id="ren-open-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="4" result="b" />
        <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
      </filter>
    </defs>
  )
}

const draw = (delay = 0, duration = 0.9) => ({
  initial: { pathLength: 0, opacity: 0 },
  animate: { pathLength: 1, opacity: 1 },
  transition: { pathLength: { delay, duration, ease: EXPO }, opacity: { delay, duration: 0.2 } },
})
const pop = (delay = 0) => ({
  initial: { scale: 0, opacity: 0 },
  animate: { scale: 1, opacity: 1 },
  transition: { delay, type: 'spring' as const, stiffness: 420, damping: 16 },
  style: { transformBox: 'fill-box' as const, transformOrigin: 'center' },
})

function Discover() {
  const stars = [[-60, 120], [-20, 135], [20, 98], [65, 130], [110, 112], [160, 140], [205, 118], [250, 132], [300, 104]] as const
  return (
    <g>
      <circle cx={C} cy={C} r={170} fill="url(#ren-open-halo)" opacity={0.5} />
      <motion.g initial={{ rotate: -40 }} animate={{ rotate: 0 }} transition={{ duration: 1.6, ease: EXPO }} style={{ transformOrigin: '200px 200px' }}>
        {Array.from({ length: 72 }, (_, i) => {
          const [x1, y1] = pol(i % 6 === 0 ? 150 : 158, i * 5)
          const [x2, y2] = pol(166, i * 5)
          return <motion.line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i % 18 === 0 ? W : V} strokeWidth={i % 6 === 0 ? 2.5 : 1.2} strokeLinecap="round" {...draw(i * 0.006, 0.4)} />
        })}
      </motion.g>
      <motion.circle cx={C} cy={C} r={128} fill="none" stroke={SOFT} strokeWidth={1.5} strokeDasharray="2 7" {...draw(0.1, 1.2)} />
      <motion.circle cx={C} cy={C} r={92} fill="none" stroke={V} strokeWidth={1.5} {...draw(0.2, 1)} />
      {['N', 'E', 'S', 'W'].map((l, i) => {
        const [x, y] = pol(110, i * 90 - 90)
        return <motion.text key={l} x={x} y={y + 5} textAnchor="middle" fill={l === 'N' ? W : V} fontFamily={MONO} fontSize={14} fontWeight={600} {...pop(0.3 + i * 0.06)}>{l}</motion.text>
      })}
      {stars.map(([deg, r], i) => {
        const [x, y] = pol(r, deg)
        const [nx, ny] = i < stars.length - 1 ? pol(stars[i + 1][1], stars[i + 1][0]) : [x, y]
        return (
          <g key={i}>
            {i < stars.length - 1 && <motion.line x1={x} y1={y} x2={nx} y2={ny} stroke={V} strokeWidth={1} opacity={0.6} {...draw(0.55 + i * 0.05, 0.4)} />}
            <motion.circle cx={x} cy={y} r={i % 3 === 0 ? 5 : 3} fill={i % 3 === 0 ? W : V} filter="url(#ren-open-glow)" {...pop(0.5 + i * 0.05)} />
          </g>
        )
      })}
      <motion.g initial={{ rotate: -150 }} animate={{ rotate: 28 }} transition={{ delay: 0.2, type: 'spring', stiffness: 60, damping: 7 }} style={{ transformOrigin: '200px 200px' }}>
        <polygon points="200,112 214,200 200,200" fill={W} />
        <polygon points="200,112 186,200 200,200" fill="#DADDFF" />
        <polygon points="200,288 214,200 200,200" fill={VD} />
        <polygon points="200,288 186,200 200,200" fill="#3B2BD0" />
      </motion.g>
      <circle cx={C} cy={C} r={11} fill="#06071A" stroke={W} strokeWidth={3} />
    </g>
  )
}

function Squad() {
  const glyphs: ReactNode[] = [
    <g key="s"><circle cx={-3} cy={-3} r={8} fill="none" stroke={W} strokeWidth={2.5} /><line x1={3} y1={3} x2={10} y2={10} stroke={W} strokeWidth={2.5} strokeLinecap="round" /></g>,
    <g key="c"><rect x={-10} y={0} width={5} height={10} fill={W} /><rect x={-2} y={-6} width={5} height={16} fill={W} /><rect x={6} y={-11} width={5} height={21} fill={W} /></g>,
    <path key="p" d="M-9 9 L-6 -2 L5 -13 L12 -6 L1 5 Z" fill="none" stroke={W} strokeWidth={2.5} strokeLinejoin="round" />,
    <path key="k" d="M-10 0 L-3 7 L11 -8" fill="none" stroke={W} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />,
    <g key="g"><circle r={11} fill="none" stroke={W} strokeWidth={2.2} /><ellipse rx={5} ry={11} fill="none" stroke={W} strokeWidth={2} /><line x1={-11} x2={11} stroke={W} strokeWidth={2} /></g>,
    <path key="x" d="M-6 -8 L-12 0 L-6 8 M6 -8 L12 0 L6 8" fill="none" stroke={W} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />,
  ]
  const nodes = glyphs.map((_, i) => pol(128, i * 60 - 90))
  return (
    <g>
      <circle cx={C} cy={C} r={175} fill="url(#ren-open-halo)" opacity={0.45} />
      <motion.circle cx={C} cy={C} r={128} fill="none" stroke={FAINT} strokeWidth={22} {...draw(0.1, 1)} />
      {nodes.map(([x, y], i) => {
        const [nx, ny] = nodes[(i + 1) % nodes.length]
        return (
          <g key={i}>
            <motion.line x1={C} y1={C} x2={x} y2={y} stroke={V} strokeWidth={1.6} {...draw(0.45 + i * 0.05, 0.5)} />
            <motion.line x1={x} y1={y} x2={nx} y2={ny} stroke={SOFT} strokeWidth={1.4} strokeDasharray="3 5" {...draw(0.7 + i * 0.04, 0.5)} />
            <motion.circle r={4} fill={W} filter="url(#ren-open-glow)" initial={{ cx: C, cy: C, opacity: 0 }} animate={{ cx: [C, x], cy: [C, y], opacity: [0, 1, 1, 0] }} transition={{ delay: 0.9 + i * 0.07, duration: 0.7, repeat: Infinity, repeatDelay: 0.25, ease: 'easeInOut' }} />
          </g>
        )
      })}
      {nodes.map(([x, y], i) => {
        const [fx, fy] = pol(420, i * 60 - 90)
        return (
          <motion.g key={i} initial={{ x: fx - x, y: fy - y, opacity: 0 }} animate={{ x: 0, y: 0, opacity: 1 }} transition={{ delay: 0.05 * i, duration: 0.8, ease: EXPO }}>
            <circle cx={x} cy={y} r={30} fill="#0F1033" stroke={V} strokeWidth={2} />
            <circle cx={x} cy={y} r={36} fill="none" stroke={SOFT} strokeWidth={1} />
            <g transform={`translate(${x} ${y})`}>{glyphs[i]}</g>
          </motion.g>
        )
      })}
      <motion.circle cx={C} cy={C} r={44} fill="none" stroke={V} strokeWidth={1.5} initial={{ scale: 1, opacity: 0.8 }} animate={{ scale: [1, 1.7], opacity: [0.8, 0] }} transition={{ delay: 0.6, duration: 1.2, repeat: Infinity }} style={{ transformOrigin: '200px 200px' }} />
      <motion.circle cx={C} cy={C} r={40} fill="url(#ren-open-orb)" {...pop(0.3)} />
      <motion.path d={LOGOTYPE_DOT} fill="#06071A" transform="translate(186 214) scale(0.15)" {...pop(0.5)} />
    </g>
  )
}

function Execute() {
  const cols = [62, 162, 262]
  const labels = ['TO DO', 'DOING', 'DONE']
  return (
    <g>
      <circle cx={C} cy={C} r={175} fill="url(#ren-open-halo)" opacity={0.35} />
      <motion.rect x={60} y={66} width={280} height={6} rx={3} fill={FAINT} {...pop(0)} />
      <motion.rect x={60} y={66} height={6} rx={3} fill="url(#ren-open-volt)" initial={{ width: 0 }} animate={{ width: 280 }} transition={{ delay: 0.3, duration: 1.3, ease: EXPO }} />
      {cols.map((x, i) => (
        <motion.g key={x} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.08, duration: 0.6, ease: EXPO }}>
          <rect x={x} y={90} width={84} height={236} rx={12} fill="#0E0F2E" stroke={SOFT} />
          <text x={x + 12} y={112} fill={V} fontFamily={MONO} fontSize={9} fontWeight={600} letterSpacing={1.5}>{labels[i]}</text>
          {[0, 1, 2].slice(0, 3 - i).map((r) => (
            <g key={r}>
              <rect x={x + 8} y={124 + r * 52} width={68} height={44} rx={8} fill="#17183F" />
              <rect x={x + 16} y={134 + r * 52} width={40} height={5} rx={2.5} fill={V} opacity={0.8} />
              <rect x={x + 16} y={145 + r * 52} width={28} height={4} rx={2} fill={SOFT} />
              <circle cx={x + 66} cy={156 + r * 52} r={5} fill={SOFT} />
            </g>
          ))}
        </motion.g>
      ))}
      <motion.g initial={{ x: 0, y: 0 }} animate={{ x: [0, 0, 100, 100, 200], y: [0, -8, -8, -8, 0] }} transition={{ delay: 0.35, duration: 1.2, times: [0, 0.15, 0.5, 0.65, 1], ease: 'easeInOut' }}>
        <rect x={68} y={176} width={72} height={48} rx={9} fill={VD} stroke={W} strokeWidth={1.5} />
        <rect x={78} y={188} width={44} height={5} rx={2.5} fill={W} />
        <rect x={78} y={199} width={30} height={4} rx={2} fill="#C9CEFF" />
      </motion.g>
      <motion.g {...pop(1.55)}>
        <circle cx={330} cy={182} r={14} fill="#01B568" />
        <path d="M323 182 l5 5 l9 -10" fill="none" stroke="#06071A" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </motion.g>
    </g>
  )
}

function Documents() {
  const lines = [0.9, 0.75, 0.85, 0.6]
  return (
    <g>
      <circle cx={C} cy={C} r={175} fill="url(#ren-open-halo)" opacity={0.4} />
      <motion.g initial={{ rotate: -10, x: -30, opacity: 0 }} animate={{ rotate: -6, x: 0, opacity: 0.5 }} transition={{ duration: 0.8, ease: EXPO }} style={{ transformOrigin: '200px 220px' }}>
        <rect x={98} y={70} width={200} height={260} rx={14} fill="#12133A" stroke={SOFT} />
      </motion.g>
      <motion.g initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.7, ease: EXPO }}>
        <path d="M110 60 H262 L300 98 V330 a14 14 0 0 1 -14 14 H110 a14 14 0 0 1 -14 -14 V74 a14 14 0 0 1 14 -14 Z" fill={W} />
        <path d="M262 60 V86 a12 12 0 0 0 12 12 H300" fill="#DADDFF" />
        <motion.rect x={118} y={92} height={14} rx={4} fill="#0B0C17" initial={{ width: 0 }} animate={{ width: 112 }} transition={{ delay: 0.3, duration: 0.4, ease: EXPO }} />
        {lines.map((f, i) => (
          <motion.rect key={i} x={118} y={120 + i * 14} height={6} rx={3} fill="#9A9CB0" initial={{ width: 0 }} animate={{ width: 164 * f }} transition={{ delay: 0.45 + i * 0.09, duration: 0.35, ease: EXPO }} />
        ))}
        {Array.from({ length: 12 }, (_, i) => {
          const r = Math.floor(i / 4)
          const c = i % 4
          return <motion.rect key={i} x={118 + c * 42} y={186 + r * 26} width={38} height={22} rx={4} fill={r === 0 ? VD : '#E9EAF5'} {...pop(0.85 + i * 0.03)} />
        })}
        {[0, 1, 2, 3].map((c) => (
          <motion.rect key={c} x={126 + c * 42} y={220} width={18} height={5} rx={2} fill="#4A4C58" {...pop(1.1 + c * 0.03)} />
        ))}
        <motion.rect x={118} y={274} height={6} rx={3} fill="#9A9CB0" initial={{ width: 0 }} animate={{ width: 120 }} transition={{ delay: 1.2, duration: 0.3 }} />
        <motion.rect x={242} y={270} width={2.5} height={14} fill={VD} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0, 1, 0, 1] }} transition={{ delay: 1.2, duration: 1.2 }} />
      </motion.g>
      <motion.g {...pop(0.9)}>
        <circle cx={300} cy={300} r={22} fill="url(#ren-open-orb)" filter="url(#ren-open-glow)" />
        <path d="M291 300 h18 M300 291 v18" stroke="#06071A" strokeWidth={3} strokeLinecap="round" />
      </motion.g>
    </g>
  )
}

function Calendar() {
  const now = new Date()
  const month = now.toLocaleString(undefined, { month: 'long' })
  const offset = new Date(now.getFullYear(), now.getMonth(), 1).getDay()
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const rows = Math.ceil((offset + days) / 7)
  const rowH = Math.min(34, 170 / rows)
  const slot = offset + now.getDate() - 1
  const [tx, ty] = [92 + (slot % 7) * 36, 166 + Math.floor(slot / 7) * rowH]
  return (
    <g>
      <circle cx={C} cy={C} r={175} fill="url(#ren-open-halo)" opacity={0.4} />
      <motion.g initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: EXPO }}>
        <rect x={70} y={78} width={260} height={252} rx={18} fill="#0E0F2E" stroke={SOFT} />
        <path d="M70 96 a18 18 0 0 1 18 -18 H312 a18 18 0 0 1 18 18 V122 H70 Z" fill="url(#ren-open-volt)" />
        <text x={88} y={107} fill={W} fontFamily={DISPLAY} fontWeight={800} fontSize={18}>{month}</text>
        {[120, 280].map((x) => <rect key={x} x={x - 4} y={66} width={8} height={24} rx={4} fill={W} />)}
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <text key={i} x={92 + i * 36} y={142} textAnchor="middle" fill={V} fontFamily={MONO} fontSize={9} fontWeight={600}>{d}</text>)}
      </motion.g>
      {Array.from({ length: rows * 7 }, (_, i) => {
        const r = Math.floor(i / 7)
        const c = i % 7
        const day = i - offset + 1
        return (
          <motion.g key={i} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25 + (r + c) * 0.04, duration: 0.3 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
            <rect x={78 + c * 36} y={152 + r * rowH} width={28} height={rowH - 6} rx={8} fill={i !== slot && (r + c) % 4 === 0 ? '#17183F' : 'transparent'} />
            {day > 0 && day <= days && i !== slot && <text x={92 + c * 36} y={171 + r * rowH} textAnchor="middle" fill="#BDBFD6" fontFamily={SANS} fontSize={11} fontWeight={600}>{day}</text>}
          </motion.g>
        )
      })}
      <motion.circle cx={tx} cy={ty} r={15} fill={V} filter="url(#ren-open-glow)" {...pop(0.85)} />
      <motion.text x={tx} y={ty + 5} textAnchor="middle" fill="#06071A" fontFamily={SANS} fontSize={11} fontWeight={700} {...pop(0.9)}>{now.getDate()}</motion.text>
      <motion.circle cx={tx} cy={ty} r={15} fill="none" stroke={V} strokeWidth={2} initial={{ scale: 1, opacity: 0 }} animate={{ scale: [1, 2.4], opacity: [0.9, 0] }} transition={{ delay: 1, duration: 1, repeat: Infinity }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
      <motion.g initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 1.05, duration: 0.6, ease: EXPO }}>
        <rect x={150} y={300} width={190} height={44} rx={22} fill={W} />
        <circle cx={172} cy={322} r={8} fill={VD} />
        <rect x={188} y={314} width={96} height={6} rx={3} fill="#0B0C17" />
        <rect x={188} y={325} width={64} height={5} rx={2.5} fill="#9A9CB0" />
        <text x={322} y={327} textAnchor="end" fill={VD} fontFamily={MONO} fontSize={10} fontWeight={600}>9:00</text>
      </motion.g>
    </g>
  )
}

function Vibe() {
  const bars = 56
  return (
    <g>
      <circle cx={C} cy={C} r={180} fill="url(#ren-open-halo)" opacity={0.6} />
      {[0, 0.4, 0.8].map((d) => (
        <motion.circle key={d} cx={C} cy={C} r={70} fill="none" stroke={V} strokeWidth={1.5} initial={{ scale: 1, opacity: 0 }} animate={{ scale: [1, 2.5], opacity: [0.7, 0] }} transition={{ delay: d, duration: 1.4, repeat: Infinity, ease: 'easeOut' }} style={{ transformOrigin: '200px 200px' }} />
      ))}
      {Array.from({ length: bars }, (_, i) => {
        const deg = (i * 360) / bars
        const [x1, y1] = pol(84, deg)
        const peak = 22 + 40 * Math.abs(Math.sin(i * 0.9)) + 18 * Math.abs(Math.cos(i * 0.37))
        const [x2, y2] = pol(84 + peak, deg)
        const [x3, y3] = pol(84 + peak * 0.35, deg)
        return <motion.line key={i} x1={x1} y1={y1} stroke={i % 2 ? V : W} strokeWidth={3} strokeLinecap="round" initial={{ x2: x1, y2: y1 }} animate={{ x2: [x1, x2, x3, x2 * 0.98 + x1 * 0.02, x3], y2: [y1, y2, y3, y2 * 0.98 + y1 * 0.02, y3] }} transition={{ delay: 0.1 + (i % 7) * 0.02, duration: 1.3, repeat: Infinity, repeatType: 'mirror', ease: 'easeInOut' }} />
      })}
      <motion.circle cx={C} cy={C} r={62} fill="url(#ren-open-orb)" filter="url(#ren-open-glow)" initial={{ scale: 0 }} animate={{ scale: [0, 1.08, 0.96, 1.04, 1] }} transition={{ duration: 1.4, ease: EXPO }} style={{ transformOrigin: '200px 200px' }} />
      <motion.path d="M168 200 q8 -24 16 0 t16 0 t16 0 t16 0" fill="none" stroke="#06071A" strokeWidth={4} strokeLinecap="round" {...draw(0.4, 0.8)} />
    </g>
  )
}

function Build() {
  const code = [[0, 70, VD], [1, 110, V], [2, 80, '#BDBFD6'], [2, 120, V], [1, 60, '#BDBFD6'], [1, 96, V], [0, 40, VD]] as const
  return (
    <g>
      <circle cx={C} cy={C} r={175} fill="url(#ren-open-halo)" opacity={0.4} />
      <motion.g initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.6, ease: EXPO }}>
        <rect x={40} y={92} width={230} height={200} rx={14} fill="#0E0F2E" stroke={SOFT} />
        <path d="M40 106 a14 14 0 0 1 14 -14 H256 a14 14 0 0 1 14 14 V118 H40 Z" fill="#17183F" />
        {['#EF2D4A', '#E6C103', '#01B568'].map((c, i) => <circle key={c} cx={58 + i * 14} cy={105} r={4} fill={c} />)}
        {code.map(([indent, w, col], i) => (
          <g key={i}>
            <text x={52} y={146 + i * 20} fill="#4A4C7A" fontFamily={MONO} fontSize={9}>{i + 1}</text>
            <motion.rect x={72 + indent * 16} y={139 + i * 20} height={7} rx={3.5} fill={col} initial={{ width: 0 }} animate={{ width: w }} transition={{ delay: 0.2 + i * 0.1, duration: 0.25, ease: 'linear' }} />
          </g>
        ))}
      </motion.g>
      <motion.g initial={{ x: 80, opacity: 0, rotate: 8 }} animate={{ x: 0, opacity: 1, rotate: 0 }} transition={{ delay: 0.75, duration: 0.7, ease: EXPO }} style={{ transformOrigin: '300px 220px' }}>
        <rect x={250} y={120} width={110} height={210} rx={20} fill={W} />
        <rect x={286} y={128} width={38} height={6} rx={3} fill="#C9CEFF" />
        <motion.rect x={262} y={146} width={86} height={50} rx={10} fill="url(#ren-open-volt)" {...pop(1.0)} />
        {[0, 1].map((c) => [0, 1].map((r) => <motion.rect key={`${c}${r}`} x={262 + c * 45} y={204 + r * 45} width={41} height={39} rx={9} fill="#E9EAF5" {...pop(1.1 + (c + r) * 0.06)} />))}
        <motion.rect x={262} y={296} width={86} height={22} rx={11} fill="#0B0C17" {...pop(1.3)} />
      </motion.g>
      <motion.g {...pop(0.5)}>
        <circle cx={70} cy={300} r={26} fill="url(#ren-open-orb)" filter="url(#ren-open-glow)" />
        <path d="M62 292 L54 300 L62 308 M78 292 L86 300 L78 308" fill="none" stroke="#06071A" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </motion.g>
    </g>
  )
}

export function OpeningAmbient() {
  return (
    <motion.g initial={{ rotate: -12, opacity: 0 }} animate={{ rotate: 18, opacity: 1 }} transition={{ duration: 2.2, ease: 'linear' }} style={{ transformOrigin: '200px 200px' }}>
      {Array.from({ length: 28 }, (_, i) => {
        const [x, y] = pol(182 + (i % 4) * 9, i * 12.86)
        return <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 2.2 : 1.2} fill={i % 5 === 0 ? W : V} opacity={0.35 + (i % 3) * 0.2} />
      })}
    </motion.g>
  )
}

/** One scene per sidebar destination after Home (src/components/navigation/destinations.ts), in its order. */
export const OPENING_SCENES = [
  { word: 'Discover', Scene: Discover },
  { word: 'Squad', Scene: Squad },
  { word: 'Execute', Scene: Execute },
  { word: 'Documents', Scene: Documents },
  { word: 'Calendar', Scene: Calendar },
  { word: 'Vibe', Scene: Vibe },
  { word: 'Build', Scene: Build },
]
