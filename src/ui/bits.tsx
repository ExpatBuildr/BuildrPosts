import {
  Banknote, Bitcoin, Brain, Building2, CandlestickChart, Car, Globe2, Hammer, HeartHandshake, Laptop, Layers, Megaphone, MonitorSmartphone, Palmtree, Rocket, Shield, Sprout, Sunrise, Timer, Users, type LucideIcon,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { UNSORTED, hueFor } from '../lib/defaults'
import type { Pillar } from '../lib/types'
import { getState } from '../store'

const ICONS: Record<string, LucideIcon> = {
  'Remote Work': Laptop, 'Making Money Online': Banknote, Entrepreneurship: Rocket, 'Geo Arbitrage': Globe2,
  'Philippines Living': Palmtree, 'Digital Business': MonitorSmartphone, 'Building in Public': Hammer,
  'Hiring and Outsourcing': Users, 'Sales and Marketing': Megaphone, 'Mindset and Reality': Brain,
  'Bitcoin and Crypto': Bitcoin, 'Trading and Markets': CandlestickChart, 'Lifestyle and Freedom': Car,
  'Quiet Confidence and Self-Respect': Shield, 'Personal Growth and Reinvention': Sprout, 'Patience, Discipline and Success': Timer,
  'Relationships, Loyalty and Life Lessons': HeartHandshake, 'Faith, Hope and Perspective': Sunrise,
}
export function PillarIcon({ name }: { name: string }) {
  const I = ICONS[name] ?? (name === UNSORTED ? Layers : Building2)
  return <I aria-hidden />
}
export function hueStyle(name: string, pillars: Pillar[] = getState().pillars): CSSProperties {
  return { '--h': pillars.find((p) => p.name === name)?.hue ?? hueFor(name), ...(name === UNSORTED ? { '--c': 0 } : {}) } as CSSProperties
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{children}</div>
}
export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <span>{label}{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}
export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>
}
