import { ParticleMarquee } from '@/components/ui/particle-marquee'

// Kept outside the component so the canvas is not rebuilt on every render.
const LINES = [
  { words: 'Invoices · Agreements · Registrations · Notices ·', family: "'Geist Variable'", weight: 600, color: '#10224a', speed: -60 },
  { words: 'Scans · Handwriting · Cited pages · Private by client ·', family: "'Instrument Serif'", style: 'italic', color: '#2456e6', speed: 60 },
]

export default function Finale() {
  return (
    <section className="finale" aria-label="What UBI reads">
      <ParticleMarquee lines={LINES} />
    </section>
  )
}
