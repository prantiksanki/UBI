import { useState } from 'react'
import { CloudUpload, FileImage, FileText, LoaderCircle, RefreshCw, Trash2 } from 'lucide-react'
import { api } from './api'

const LABEL = { queued: 'Queued', processing: 'Processing', ready: 'Ready', failed: 'Failed' }


export default function Documents({ client, docs, refresh, onView }) {
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const base = `/clients/${client.id}/documents`

  async function upload(files) {
    if (!files.length || busy) return
    const form = new FormData()
    for (const file of files) form.append('files', file)
    setBusy(true)
    setError('')
    try {
      setResults((await api(base, { method: 'POST', body: form })).results)
      refresh()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function act(path, method) {
    try {
      await api(`${base}/${path}`, { method })
      refresh()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <section className="card">
      <h3>Documents</h3>

      <label
        className={`dropzone ${over ? 'over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); upload([...e.dataTransfer.files]) }}
      >
        <input
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.zip"
          disabled={busy}
          onChange={(e) => { upload([...e.target.files]); e.target.value = '' }}
        />
        {busy ? <LoaderCircle className="spin" size={26} /> : <CloudUpload size={26} />}
        <strong>{busy ? 'Uploading…' : 'Drop files here or click to browse'}</strong>
        <small>PDF, PNG, JPEG or a ZIP of them · 15 MB and 60 pages each · 50 PDFs per client</small>
      </label>

      {error && <p className="alert error">{error}</p>}
      {results.map((r, i) => (
        <p key={i} className={`alert ${r.accepted ? 'success' : 'error'}`}>
          {r.filename}: {!r.accepted ? r.error : r.duplicate ? 'already uploaded, not added again' : 'received'}
        </p>
      ))}

      <ul className="docs">
        {docs.map((d) => {
          const Icon = d.mime === 'application/pdf' ? FileText : FileImage
          return (
            <li key={d.id}>
              <span className="file-icon"><Icon size={18} /></span>
              <div className="doc-main">
                <button className="doc-name" onClick={() => onView({ id: d.id })}>{d.filename}</button>
                <div className="doc-meta">
                  <span className={`pill ${d.status}`}>
                    {d.status === 'processing' && <LoaderCircle className="spin" size={11} />}
                    {LABEL[d.status]}
                  </span>
                  {d.page_count && <small>{d.page_count} page{d.page_count > 1 ? 's' : ''}</small>}
                  {d.warning_count > 0 && <span className="pill warn">{d.warning_count} to review</span>}
                  {d.status === 'queued' && d.error && <small>retrying after: {d.error}</small>}
                </div>
                {d.status === 'failed' && <small className="danger">{d.failed_stage} failed after {d.attempts} attempt(s): {d.error}</small>}
              </div>
              {d.status === 'failed' && (
                <button className="btn" onClick={() => act(`${d.id}/retry`, 'POST')}><RefreshCw size={14} /> Retry</button>
              )}
              <button
                className="icon-btn"
                aria-label={`Delete ${d.filename}`}
                title="Delete"
                onClick={() => window.confirm(`Delete ${d.filename}?`) && act(d.id, 'DELETE')}
              >
                <Trash2 size={16} />
              </button>
            </li>
          )
        })}
      </ul>
      {!docs.length && <p className="empty">No documents yet. Upload a bill or agreement to get started.</p>}
    </section>
  )
}
