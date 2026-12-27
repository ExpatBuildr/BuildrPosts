import type { Post } from './types'

const STORE = 'https://expatbuildr.com/learn'
export interface Product { slug: string; name: string; stage: string; url: string }
const at = (stage: string, path: string, name: string): Product => ({ slug: path.split('/').pop()!, name, stage, url: `${STORE}/${path}` })

/** Products on sale in the ExpatBuildr Learn store. A post belongs to one when its source is that product's page. */
export const PRODUCTS: Product[] = [
  at('Start', 'start/playbooks/first-customer', 'First Customer Playbook'),
  at('Start', 'start/playbooks/philippines-relocation', 'Philippines Relocation Playbook'),
  at('Start', 'start/playbooks/remote-resume', 'Remote Resume Playbook'),
  at('Start', 'start/playbooks/remote-job-search', 'Remote Job Search Playbook'),
  at('Start', 'start/playbooks/remote-interview', 'Remote Interview Playbook'),
  at('Start', 'start/playbooks/va-starter', 'Virtual Assistant Starter Playbook'),
  at('Start', 'start/playbooks/va-services', 'VA Services Playbook'),
  at('Start', 'start/playbooks/va-pricing', 'VA Pricing Playbook'),
  at('Start', 'start/playbooks/freelancing-starter', 'Freelancing Starter Playbook'),
  at('Start', 'start/courses/geo-arbitrage-business', 'Geo-Arbitrage Business course'),
  at('Grow', 'grow/playbooks/lead-generation', 'Lead Generation Playbook'),
  at('Grow', 'grow/playbooks/cold-outreach', 'Cold Outreach Playbook'),
  at('Grow', 'grow/playbooks/one-person-business', 'One-Person Business Playbook'),
  at('Grow', 'grow/playbooks/freelance-service', 'Freelance Service Playbook'),
  at('Grow', 'grow/playbooks/freelance-pricing', 'Freelance Pricing Playbook'),
  at('Optimize', 'optimize/playbooks/agency-starter', 'Agency Starter Playbook'),
  at('Optimize', 'optimize/playbooks/business-systems', 'Business Systems Playbook'),
  at('Student Picks', 'student-picks/playbooks/ai-powered-amazon-fba', 'Amazon FBA Playbook + AI Assistants'),
]
export const STAGES = [...new Set(PRODUCTS.map((p) => p.stage))]
export const promotes = (post: Post, product: Product) => post.source === product.url
export const hasLink = (post: Post, product: Product) => post.text.includes(product.url)
