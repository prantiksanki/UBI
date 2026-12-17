import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, FileText, MousePointer2, Send, Upload, X } from 'lucide-react'

// A self-running walkthrough of the dashboard. Everything in it is made-up sample data.
const STEPS = [
  { target: 'client', label: 'Pick a client', hold: 1400 },
  { target: 'upload', label: 'Upload a bill', hold: 1500 },
  { target: 'row', label: 'Watch it process', hold: 1700 },
  { target: 'ask', label: 'Type a question', hold: 1900 },
  { target: 'send', label: 'Get the answer', hold: 2600 },
  { target: 'cite', label: 'Check the proof', hold: 3200 },
  { target: 'close', label: 'Back to work', hold: 1200 },
]
const QUESTION = 'What is the total on the steel bill?'
const WIDTH = 1040
const HEIGHT = 620
const MOVE = 1000 // time the cursor takes to reach its target

function Typed({ text }) {
  const [length, setLength] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setLength((n) => Math.min(n + 1, text.length)), 40)
    return () => clearInterval(timer)
  }, [text])
  return text.slice(0, length)
}

export default function Showcase() {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const [step, setStep] = useState(reduced ? 4 : 0)
  const [clicked, setClicked] = useState(reduced)
  const [visible, setVisible] = useState(false)
  const [scale, setScale] = useState(1)
  const [cursor, setCursor] = useState({ x: WIDTH / 2, y: HEIGHT / 2 })
  const frame = useRef(null)
  const stage = useRef(null)

  // The stage is drawn at a fixed size and scaled to fit the screen.
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / WIDTH)))
    const seen = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 })
    resize.observe(frame.current)
    seen.observe(frame.current)
    return () => { resize.disconnect(); seen.disconnect() }
  }, [])

  // Move to the target, "click", hold so the result can be read, then go on.
  useEffect(() => {
    // people who prefer less motion see one finished frame
    if (reduced || !visible) return
    const timer = setTimeout(() => {
      if (!clicked) return setClicked(true)
      setClicked(false)
      setStep((s) => (s + 1) % STEPS.length)
    }, clicked ? STEPS[step].hold : MOVE)
    return () => clearTimeout(timer)
  }, [step, clicked, reduced, visible])

  useLayoutEffect(() => {
    const target = stage.current.querySelector(`[data-t="${STEPS[step].target}"]`)
    if (!target) return
    const box = target.getBoundingClientRect()
    const base = stage.current.getBoundingClientRect()
    const next = { x: (box.left - base.left + box.width * 0.55) / scale, y: (box.top - base.top + box.height * 0.6) / scale }
    setCursor((last) => ({ ...next, from: last.x }))
  }, [step, scale])

  const done = (n) => step > n || (step === n && clicked)
  const uploaded = done(1)
  const status = done(2) ? 'ready' : step === 2 ? 'processing' : 'queued'
  const typing = done(3) && !done(4)
  const answered = done(4)
  const drawer = done(5) && !done(6)

  return (
    <section className="sc" aria-labelledby="sc-title">
      <h2 id="sc-title">From a pile of bills to <em>a proven answer</em></h2>

      <div className="sc-frame" ref={frame}>
        <div className="sc-fit" style={{ height: HEIGHT * scale }}>
          <div
            className="sc-stage"
            ref={stage}
            style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})` }}
            aria-hidden="true"
          >
            <div className="sc-chrome"><i /><i /><i /><span>Sample data</span></div>
            <div className="sc-app">
              <div className="sc-top">
                <strong><img className="brand-logo small" src="/ubi-logo.png" alt="" /></strong>
                <span className="sc-tab on">Overview</span><span className="sc-tab">Documents</span><span className="sc-tab">Ask</span><span className="sc-tab">Clients &amp; team</span>
                <b className="sc-avatar">NO</b>
              </div>
              <div className="sc-clients">
                <span data-t="client" className={done(0) ? 'on' : ''}>Juniper Transit</span>
                <span className={done(0) ? '' : 'on'}>Meridian Venue Works</span>
              </div>
              <div className="sc-hello">Good morning, Nila.<small>You are working in <strong>{done(0) ? 'Juniper Transit' : 'Meridian Venue Works'}</strong></small></div>

              <div className="sc-grid">
                <div className="sc-col">
                  <div className="sc-stats">
                    <div className="sc-card"><small>Searchable documents</small><b>{uploaded && status === 'ready' ? 13 : 12}</b></div>
                    <div className="sc-card dark"><small>Needs a look</small><b>1</b></div>
                  </div>
                  <div className="sc-card grow">
                    <h3>Documents</h3>
                    <div className="sc-drop" data-t="upload"><Upload size={18} /> Drop files here or click to browse</div>
                    {uploaded && (
                      <div className="sc-row sc-in" data-t="row">
                        <FileText size={16} /><span>apex-steel-bill.pdf</span><em className={`pill ${status}`}>{status}</em>
                      </div>
                    )}
                    {!uploaded && <div data-t="row" />}
                    <div className="sc-row"><FileText size={16} /><span>supply-agreement.pdf</span><em className="pill ready">ready</em></div>
                    <div className="sc-row"><FileText size={16} /><span>gst-certificate.png</span><em className="pill ready">ready</em></div>
                  </div>
                </div>

                <div className="sc-card sc-chat">
                  <h3>Ask about {done(0) ? 'Juniper Transit' : 'this client'}</h3>
                  <div className="sc-turns">
                    {answered ? (
                      <>
                        <p className="sc-q sc-in">{QUESTION}</p>
                        <div className="sc-a sc-in">
                          The grand total is ₹1,900.00. The line items add up to ₹1,500.00, so please check this bill.
                          <span data-t="cite" className="sc-cite">apex-steel-bill.pdf · page 1 <ArrowUpRight size={12} /></span>
                        </div>
                      </>
                    ) : <p className="empty">Answers come with their source.</p>}
                  </div>
                  <div className="sc-ask" data-t="ask">
                    <span className={typing ? '' : 'muted'}>{typing ? <Typed text={QUESTION} /> : 'Ask a question…'}</span>
                    <span className="send" data-t="send"><Send size={15} /></span>
                  </div>
                </div>
              </div>

              <div className={`sc-drawer ${drawer ? 'open' : ''}`}>
                <div className="sc-drawer-head"><strong>apex-steel-bill.pdf · page 1</strong><span data-t="close"><X size={16} /></span></div>
                <p>Apex Steel Traders<br />TAX INVOICE</p>
                <p>Steel rod 12mm — 1,000.00<br />Safety shoes — 500.00</p>
                <p><mark>Grand Total 1,900.00</mark></p>
                <div className="alert warn">Items add up to 1,500.00, total says 1,900.00.</div>
              </div>
            </div>

            <div className={`sc-cursor ${clicked ? 'click' : ''} ${Math.max(cursor.x, cursor.from ?? 0) > WIDTH - 160 ? 'flip' : ''} ${cursor.y > HEIGHT - 60 ? 'up' : ''}`} style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}>
              <MousePointer2 size={26} fill="#10224a" color="#fff" />
              <span>{STEPS[step].label}</span>
            </div>
          </div>
        </div>
      </div>

    </section>
  )
}
