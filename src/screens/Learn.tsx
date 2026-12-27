import { useMemo, useState } from 'react'
import { ArrowLeft, ExternalLink, Link2 } from 'lucide-react'
import { countBy } from '../lib/filter'
import { hasLink, PRODUCTS, promotes, STAGES, type Product } from '../lib/learn'
import { useStore } from '../store'
import { Chip, Empty } from '../ui/bits'
import { copyText, plural } from '../ui/device'
import { Feed } from '../ui/Feed'
import { notify } from '../ui/toast'

export function Learn({ slug }: { slug: string }) {
  const product = PRODUCTS.find((p) => p.slug === slug)
  return product ? <ProductPosts key={slug} product={product} /> : <Products />
}

const useOpenPosts = () => {
  const { posts, settings } = useStore()
  return useMemo(() => (settings.hidePublished ? posts.filter((p) => !p.published) : posts), [posts, settings.hidePublished])
}

function Products() {
  const counts = countBy(useOpenPosts(), 'source')
  return (
    <>
      <header className="screen-head"><h1>Learn</h1><p>Posts that promote your playbooks and courses</p></header>
      {STAGES.map((stage) => (
        <section key={stage}><h2>{stage}</h2>
          <ul className="list">{PRODUCTS.filter((p) => p.stage === stage).map((p) => (
            <li key={p.slug}><a className="list-main" href={`#/learn/${p.slug}`}>{p.name}<span>{counts.get(p.url) ?? 0}</span></a></li>))}</ul>
        </section>))}
    </>
  )
}

function ProductPosts({ product }: { product: Product }) {
  const open = useOpenPosts()
  const [link, setLink] = useState<boolean | null>(null)
  const all = useMemo(() => open.filter((p) => promotes(p, product)), [open, product])
  const shown = useMemo(() => (link === null ? all : all.filter((p) => hasLink(p, product) === link)), [all, link, product])
  const copy = async () => notify((await copyText(product.url)) ? 'Link copied' : 'Copy was blocked')
  return (
    <>
      <header className="screen-head"><a className="back" href="#/learn"><ArrowLeft aria-hidden />Learn</a><h1>{product.name}</h1><p>{plural(all.length, 'post')}</p></header>
      <div className="wrap">
        <button className="btn" onClick={copy}><Link2 aria-hidden />Copy link</button>
        <a className="btn" href={product.url} target="_blank" rel="noreferrer"><ExternalLink aria-hidden />Open page</a>
      </div>
      <div className="wrap">{([[null, 'All'], [true, 'With link'], [false, 'No link']] as const).map(([v, label]) =>
        <Chip key={label} on={link === v} onClick={() => setLink(v)}>{label}</Chip>)}</div>
      {shown.length ? <Feed key={String(link)} posts={shown} /> : <Empty title="No posts here"><p>Posts you add with this product's page as their source show up here.</p></Empty>}
    </>
  )
}
