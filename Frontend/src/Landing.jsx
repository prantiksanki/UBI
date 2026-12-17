import { ClipboardHero } from '@/components/ui/clipboard-hero'
import Showcase from './Showcase'
import Workflows from './Workflows'
import Finale from './Finale'
import Closing from './Closing'
import Footer from './Footer'

const COLLECTIONS = ['All files', 'Invoices', 'Agreements', 'Registrations', 'Notices']

// Made-up sample documents for the preview panel; nothing here is real client data.
const card = (id, kind, title, source, hue, collection, extra = {}) => ({ id, kind, title, value: title, source, hue, collection, addedAgo: 0, ...extra })
const SAMPLES = [
  card('s1', 'file', 'steel-invoice.pdf', 'Upload', 260, 'Invoices', { size: '214 KB', addedAgo: 3 }),
  card('s2', 'text', 'Claim delayed cold-chain shipments within 48 hours.', 'Page 14', 210, 'Agreements', { addedAgo: 8 }),
  card('s3', 'image', 'Scanned bill', 'Scan', 30, 'Invoices', { size: '1.2 MB', tint: ['#ffd7a8', '#6b46e5'], addedAgo: 17 }),
  card('s4', 'code', 'GSTIN 29ABCDE1234F1Z5', 'Register', 150, 'Registrations', { addedAgo: 26 }),
  card('s5', 'file', 'service-notice.pdf', 'Upload', 340, 'Notices', { size: '96 KB', addedAgo: 44 }),
  card('s6', 'text', 'Total payable: INR 18,400.00', 'Page 2', 20, 'Invoices', { addedAgo: 61 }),
]
const INCOMING = [
  card('', 'file', 'credit-note.pdf', 'Upload', 260, 'Invoices', { size: '88 KB' }),
  card('', 'text', 'Payment due within 45 days of invoice.', 'Page 3', 210, 'Agreements'),
  card('', 'image', 'Handwritten note', 'Scan', 30, 'Notices', { tint: ['#bfe4ff', '#2557c4'] }),
]

const STEPS = [
  ['Upload', 'Bills, agreements, scans.'],
  ['We read it', 'Even handwriting.'],
  ['Ask anything', 'Answers with proof.'],
]

const HowItWorks = (
  <div className="text-[#10224a]">
    <h2 className="text-[13px] font-semibold">How it works</h2>
    <ol className="mt-3 flex flex-col gap-3">
      {STEPS.map(([name, text], i) => (
        <li key={name} className="flex gap-2.5">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#10224a] text-[10px] font-bold text-white">{i + 1}</span>
          <span className="text-[12px] leading-snug text-[#10224a]/75"><strong className="block text-[12.5px] text-[#10224a]">{name}</strong>{text}</span>
        </li>
      ))}
    </ol>
  </div>
)

const ExampleAnswer = (
  <div className="text-[#10224a]">
    <h2 className="text-[13px] font-semibold">Example answer</h2>
    <p className="mt-3 ml-auto w-fit rounded-[12px] rounded-br-[4px] bg-[#10224a] px-3 py-2 text-[12px] text-white">When is payment due?</p>
    <div className="mt-2 rounded-[12px] rounded-bl-[4px] bg-white p-3 text-[12px] leading-snug shadow-sm">
      Within 45 days of the invoice date.
      <span className="mt-2 block w-fit rounded-full bg-[#e6eeff] px-2 py-1 text-[10.5px] font-semibold text-[#1d4ed8]">supply-agreement.pdf · page 3</span>
    </div>
  </div>
)

export default function Landing() {
  return (
    <div className="landing">
      <ClipboardHero
        className="rounded-none"
        brand="UBI"
        logo="/ubi-logo.png"
        eyebrow="Document intelligence for accountants"
        title="Upload it once."
        titleAccent="Find the proof."
        description="Ask your clients’ documents. Get the exact file and page."
        ctaLabel="Create your practice"
        ctaHref="#signup"
        navCtaLabel="Get started"
        navLinks={[{ label: 'Sign in', href: '#signin' }]}
        searchLabel="Search sample documents"
        notes={[]}
        collections={COLLECTIONS}
        clips={SAMPLES}
        incoming={INCOMING}
        leftPanel={HowItWorks}
        rightPanel={ExampleAnswer}
        watermark={false}
      />
      <Workflows />
      <Showcase />
      <Finale />
      <Closing />
      <Footer />
    </div>
  )
}
