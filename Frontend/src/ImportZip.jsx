import { useState } from 'react'
import { Folder, FolderArchive, LoaderCircle } from 'lucide-react'
import { api } from './api'

// Step 1: pick a ZIP and see its folders. Step 2: tick the folders that are clients, fix the names, import.
export default function ImportZip({ firm, onDone }) {
  const [file, setFile] = useState(null)
  const [folders, setFolders] = useState(null) // [{ path, files, sample, exists, name, on }]
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null) // { results, createdClients }
  const url = `/firms/${firm.id}/import`

  const body = (fields = {}) => {
    const form = new FormData()
    form.append('file', file)
    for (const [key, value] of Object.entries(fields)) form.append(key, value)
    return form
  }

  async function choose(picked) {
    if (!picked || busy) return
    setBusy(true)
    setError('')
    setDone(null)
    setFolders(null)
    try {
      const form = new FormData()
      form.append('file', picked)
      form.append('preview', '1')
      const preview = await api(url, { method: 'POST', body: form })
      // If some folders are named "Client_...", those are the clients; otherwise every folder is offered.
      const marked = preview.folders.some((f) => /^client/i.test(f.path.split('/').at(-1)))
      setFile(picked)
      // A folder inside another listed folder (like an edge-case subfolder) is not a client unless asked for.
      const paths = new Set(preview.folders.map((f) => f.path))
      const nested = (path) => paths.has(path.split('/').slice(0, -1).join('/'))
      setFolders(preview.folders.map((f) => ({ ...f, name: f.suggestedName, on: marked ? /^client/i.test(f.path.split('/').at(-1)) : !nested(f.path) })))
      if (!preview.folders.length) setError('No folders with documents were found in this ZIP. Put files inside folders named after the clients.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function run() {
    const plan = folders.filter((f) => f.on).map((f) => ({ folder: f.path, client: f.name }))
    if (!plan.length || busy) return
    setBusy(true)
    setError('')
    try {
      setDone(await api(url, { method: 'POST', body: body({ plan: JSON.stringify(plan) }) }))
      setFolders(null)
      setFile(null)
      onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const update = (path, change) => setFolders((list) => list.map((f) => (f.path === path ? { ...f, ...change } : f)))
  const chosen = folders?.filter((f) => f.on) ?? []
  const groups = done ? Object.entries(done.results.reduce((acc, r) => ({ ...acc, [r.client ?? 'Not imported']: [...(acc[r.client ?? 'Not imported'] ?? []), r] }), {})) : []

  return (
    <section className="card import-zip">
      <h3>Import a ZIP</h3>
      <p className="muted">Choose a ZIP, then tick the folders that are clients. Each ticked folder becomes a client workspace in {firm.name} (or fills one that already has that name).</p>

      {!folders && (
        <label
          className={`dropzone ${over ? 'over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]) }}
        >
          <input type="file" accept=".zip,application/zip" disabled={busy} onChange={(e) => { choose(e.target.files[0]); e.target.value = '' }} />
          {busy ? <LoaderCircle className="spin" size={26} /> : <FolderArchive size={26} />}
          <strong>{busy ? 'Working…' : 'Drop a ZIP here or click to browse'}</strong>
          <small>Up to 60 MB · 300 files · 15 MB per document</small>
        </label>
      )}

      {error && <p className="alert error">{error}</p>}

      {folders?.length > 0 && (
        <div className="zip-folders">
          <p><strong>{file.name}</strong> has {folders.length} folder{folders.length === 1 ? '' : 's'} with documents.</p>
          <ul>
            {folders.map((f) => (
              <li key={f.path} className={f.on ? 'on' : ''}>
                <input type="checkbox" checked={f.on} onChange={(e) => update(f.path, { on: e.target.checked })} aria-label={`Import ${f.path}`} />
                <div className="grow">
                  <span className="zip-path"><Folder size={14} /> {f.path}</span>
                  <small>{f.files} file{f.files === 1 ? '' : 's'}: {f.sample.join(', ')}{f.files > 3 ? '…' : ''}</small>
                </div>
                <label className="zip-name">
                  <small>Client name{f.exists ? ' (exists)' : ''}</small>
                  <input value={f.name} disabled={!f.on} onChange={(e) => update(f.path, { name: e.target.value })} maxLength={80} />
                </label>
              </li>
            ))}
          </ul>
          <div className="row">
            <button className="btn primary" disabled={busy || !chosen.length || chosen.some((f) => !f.name.trim())} onClick={run}>
              {busy ? <LoaderCircle className="spin" size={16} /> : null} Import {chosen.length} folder{chosen.length === 1 ? '' : 's'}
            </button>
            <button className="btn" disabled={busy} onClick={() => { setFolders(null); setFile(null); setError('') }}>Choose another ZIP</button>
          </div>
        </div>
      )}

      {done && (
        <div className="import-results">
          <p className="alert success">
            {done.results.filter((r) => r.accepted && !r.duplicate).length} added
            {done.createdClients ? `, ${done.createdClients} new client${done.createdClients === 1 ? '' : 's'}` : ''}
            {done.results.some((r) => r.duplicate) ? `, ${done.results.filter((r) => r.duplicate).length} already there` : ''}
            {done.results.some((r) => !r.accepted) ? `, ${done.results.filter((r) => !r.accepted).length} skipped` : ''}
          </p>
          {groups.map(([client, rows]) => (
            <div key={client}>
              <strong>{client}</strong>
              <ul>
                {rows.map((r, i) => (
                  <li key={i} className={r.accepted ? '' : 'danger'}>
                    {r.filename}: {!r.accepted ? r.error : r.duplicate ? 'already uploaded' : 'received, being read'}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
