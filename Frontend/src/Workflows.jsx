import { WarpCarousel, WARP_CAROUSEL_CARDS } from '@/components/ui/warp-carousel'

// Every number here is a real limit of the app (see the upload box and the worker).
const WORDS = [
  { title: 'PDFs for\neach client', value: '50', unit: '', footer: 'PDF, PNG and JPEG', detail: 'slider', labels: ['Empty', 'Full'] },
  { title: 'Files in\none batch', value: '20', unit: '', footer: 'Read in the background', detail: 'ring', labels: [] },
  { title: 'Pages in\neach file', value: '60', unit: '', footer: 'Cited by page number', detail: 'cross', labels: ['Per file'] },
  { title: 'Attempts before\nit asks you', value: '3', unit: 'x', footer: 'Then retry by hand', detail: 'wave', labels: [] },
]
// Keep the component's colours and swap in our own words.
const CARDS = WORDS.map((words, i) => ({ ...WARP_CAROUSEL_CARDS[i], ...words }))

export default function Workflows() {
  return (
    <section className="wf" aria-labelledby="wf-title">
      <div className="wf-head">
        <h2 id="wf-title">From the files to<br /><em>the full picture.</em></h2>
      </div>
      <WarpCarousel
        cards={CARDS}
        step={1}
        background="#eef4fd"
        glow="#eef4fd" // same as the background, which hides the bands above and below
        ariaLabel="What the workspace handles"
        style={{ height: 'clamp(420px, 40vw, 580px)', aspectRatio: 'auto' }}
      />
    </section>
  )
}
