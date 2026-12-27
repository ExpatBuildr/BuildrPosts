import type { LibraryData, Pillar } from './types'

export const UNSORTED = 'Unsorted'

export const DEFAULT_PILLARS: Pillar[] = [
  { name: 'Remote Work', hue: 215 },
  { name: 'Making Money Online', hue: 150 },
  { name: 'Entrepreneurship', hue: 45 },
  { name: 'Geo Arbitrage', hue: 190 },
  { name: 'Philippines Living', hue: 90 },
  { name: 'Digital Business', hue: 260 },
  { name: 'Building in Public', hue: 300 },
  { name: 'Hiring and Outsourcing', hue: 125 },
  { name: 'Sales and Marketing', hue: 20 },
  { name: 'Mindset and Reality', hue: 345 },
]

export const DEFAULT_STYLES = [
  'Data Nuggets', 'Contrarian Takes', 'Personal Experiences', 'Educational', 'Short Observations',
  'Questions', 'Controversial Opinions', 'Storytelling', 'Statistics', 'Industry Insights',
  'Engagement Hooks', 'Hot Takes', 'Practical Advice', 'Promotional',
]

export function emptyLibrary(): LibraryData {
  return {
    posts: [],
    pillars: DEFAULT_PILLARS.map((p) => ({ ...p })),
    categories: [],
    styles: DEFAULT_STYLES.map((name) => ({ name })),
    history: [],
    imports: [],
    settings: { hidePublished: true, theme: 'auto', lastBackupAt: null, delivered: [] },
  }
}

/** A stable colour for pillars the user or an import creates. */
export function hueFor(name: string): number {
  let h = 0
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}
