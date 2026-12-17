import { useEffect, useState } from 'react'
import { Download, ExternalLink, TriangleAlert, X } from 'lucide-react'
import { api } from './api'

const LABELS = { billTo: 'Bill to', invoiceNumber: 'Invoice number' }
const title = (s) => LABELS[s] ?? s[0].toUpperCase() + s.slice(1)

export default function Viewer({ client, target, docs, onClose }) {
  const [doc, setDoc] = useState(null)
  const [error, setError] = useState('')
  const status = docs.find((d) => d.id === target.id)?.status
  const base = `/clients/${client.id}/documents/${target.id}`

  useEffect(() => {
    api(base).then(setDoc).catch((e) => setError(e.message))
  }, [base, status])

  useEffect(() => {
    document.querySelector('.drawer mark')?.scrollIntoView({ block: 'center' })
  }, [doc, target])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const x = doc?.extraction
  const source = (s) => s && <span className="page-tag">p.{s.page}</span>
  const show = (v) => (v === null || v === undefined ? <em className="muted">not stated</em> : v)

  return (
    <div className="overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()} aria-label="Document details">
        <div className="drawer-head">
          <div>
            {x && <span className="eyebrow">{x.docType.replace('_', ' ')}</span>}
            <h3>{doc?.filename ?? 'Document'}</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        {error && <p className="alert error">{error}</p>}
        {!doc && !error && <p className="muted">Loading…</p>}

        {doc && (
          <>
            <div className="row">
              <a className="btn" href={`/api${base}/file#page=${target.page ?? 1}`} target="_blank" rel="noreferrer">
                <ExternalLink size={15} /> Open original{target.page ? ` at page ${target.page}` : ''}
              </a>
              {doc.status === 'ready' && <a className="btn" href={`/api${base}/export`}><Download size={15} /> JSON</a>}
            </div>
            {doc.status !== 'ready' && <p className="muted">Extraction appears here once the document is ready.</p>}

            {x && (
              <>
                {x.warnings.map((w, i) => (
                  <p key={i} className="alert warn"><TriangleAlert size={15} /> <span>{w.message} {source(w.source)}</span></p>
                ))}
                {(Object.keys(x.fields).length > 0 || x.gstins.length > 0) && (
                  <dl className="fields">
                    {Object.entries(x.fields).map(([name, f]) => (
                      <div key={name}><dt>{title(name)}</dt><dd>{show(f.value)} {source(f.source)}</dd></div>
                    ))}
                    {x.gstins.map((g, i) => (
                      <div key={`g${i}`}><dt>GSTIN</dt><dd>{g.value} {g.owner && `(${g.owner})`} {source(g.source)}</dd></div>
                    ))}
                  </dl>
                )}
                {x.lineItems.length > 0 && (
                  <div className="table-wrap">
                    <table>
                      <thead><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th><th /></tr></thead>
                      <tbody>
                        {x.lineItems.map((r, i) => (
                          <tr key={i}>
                            <td>{show(r.description)}</td><td>{show(r.quantity)}</td><td>{show(r.unitPrice)}</td><td>{show(r.amount)}</td>
                            <td>{source(r.source)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}

            {doc.pages.map((p) => (
              <details key={p.page_no} open={p.page_no === (target.page ?? 1)}>
                <summary>Page {p.page_no} <span className="muted">({p.method})</span></summary>
                <pre>
                  {p.lines.map((l, i) => {
                    const hit = p.page_no === target.page && target.anchor?.includes(l.text)
                    return <div key={i}>{hit ? <mark>{l.text}</mark> : l.text}</div>
                  })}
                </pre>
              </details>
            ))}
          </>
        )}
      </aside>
    </div>
  )
}
