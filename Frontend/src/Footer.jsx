import HalftoneWordmarkFooter from '@/components/ui/halftone-wordmark-footer'

const COLUMNS = [
  { title: 'Product', links: [{ label: 'What it handles', href: '#wf-title' }, { label: 'See it work', href: '#sc-title' }] },
  { title: 'Account', links: [{ label: 'Sign in', href: '#signin' }, { label: 'Create your practice', href: '#signup' }] },
]
const PALETTE = { background: '#ffffff', ink: '#10224a', warm: '#2456e6' }
const FONT = "'Geist Variable', sans-serif"

export default function Footer() {
  return (
    <HalftoneWordmarkFooter
      // the spaces keep a three-letter word from filling the footer and covering the links
      wordmark={'     UBI     '}
      label="Unified Business Interface"
      meta="Take-home assignment demo"
      columns={COLUMNS}
      palette={PALETTE}
      fontFamily={FONT}
      monoFamily={FONT}
      height="max(400px, calc(240px + 14vw))"
    />
  )
}
