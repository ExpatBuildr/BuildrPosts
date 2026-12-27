export type NetworkId = 'threads' | 'x' | 'linkedin' | 'facebook' | 'bluesky'
export interface Network { id: NetworkId; name: string; limit: number; web: (text: string) => string }

const q = encodeURIComponent
/** Limits are for free accounts. `web` is only used when the network's app is not installed. */
export const NETWORKS: Network[] = [
  { id: 'threads', name: 'Threads', limit: 500, web: (t) => `https://www.threads.com/intent/post?text=${q(t)}` },
  { id: 'x', name: 'X (Twitter)', limit: 280, web: (t) => `https://x.com/intent/post?text=${q(t)}` },
  { id: 'linkedin', name: 'LinkedIn', limit: 3000, web: (t) => `https://www.linkedin.com/feed/?shareActive=true&text=${q(t)}` },
  { id: 'facebook', name: 'Facebook', limit: 63206, web: () => 'https://www.facebook.com/' },
  { id: 'bluesky', name: 'Bluesky', limit: 300, web: (t) => `https://bsky.app/intent/compose?text=${q(t)}` },
]
export const networkName = (id: string) => NETWORKS.find((n) => n.id === id)?.name ?? id

const graphemes = new Intl.Segmenter()
/** Length as the network counts it: X charges 23 for any link and 2 for emoji and CJK, the others count characters. */
export function lengthOn(id: NetworkId, text: string): number {
  if (id !== 'x') return [...graphemes.segment(text)].length
  let n = 0
  const rest = text.replace(/https?:\/\/\S+/g, () => { n += 23; return '' })
  for (const { segment } of graphemes.segment(rest)) {
    const c = segment.codePointAt(0)!
    n += c <= 0x10ff || (c >= 0x2000 && c <= 0x200d) || (c >= 0x2010 && c <= 0x201f) || (c >= 0x2032 && c <= 0x2037) ? 1 : 2
  }
  return n
}
