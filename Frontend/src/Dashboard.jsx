import { useCallback, useEffect, useState } from 'react'
import { CircleCheck, FileText, TriangleAlert, Upload } from 'lucide-react'
import { api } from './api'
import MovableGrid from './Movable'
import Documents from './Documents'
import Viewer from './Viewer'
import Chat from './Chat'

const greeting = () => {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

// Uploads on each of the last seven days, counted from the documents themselves.
function lastWeek(docs) {
  return [...Array(7)].map((_, i) => {
    const day = new Date()
    day.setDate(day.getDate() - (6 - i))
    return {
      label: day.toLocaleDateString(undefined, { weekday: 'short' }),
      count: docs.filter((d) => new Date(d.created_at).toDateString() === day.toDateString()).length,
    }
  })
}

export default function Dashboard({ client, firm, user, page, setPage }) {
  const [docs, setDocs] = useState([])
  const [error, setError] = useState('')
  const [viewing, setViewing] = useState(null) // { id, page, anchor }

  const refresh = useCallback(
    () => api(`/clients/${client.id}/documents`).then((d) => { setDocs(d); setError('') }).catch((e) => setError(e.message)),
    [client.id],
  )
  useEffect(() => {
    refresh()
    const timer = setInterval(refresh, 2500)
    return () => clearInterval(timer)
  }, [refresh])

  const ready = docs.filter((d) => d.status === 'ready')
  const attention = docs.filter((d) => d.status === 'failed' || d.warning_count > 0)
  const pages = ready.reduce((sum, d) => sum + (d.page_count ?? 0), 0)
  const week = lastWeek(docs)
  const peak = Math.max(1, ...week.map((d) => d.count))
  const statuses = [
    ['Ready', 'Searchable now', ready.length],
    ['Processing', 'Being read', docs.filter((d) => d.status === 'processing').length],
    ['Queued', 'Waiting their turn', docs.filter((d) => d.status === 'queued').length],
    ['Failed', 'Can be retried', docs.filter((d) => d.status === 'failed').length],
  ]

  const cards = [
    {
      id: 'ready', span: 4, label: 'searchable documents',
      node: (
        <section className="card glass">
          <div className="card-title"><span className="stat-icon teal"><FileText size={18} /></span><h3>Searchable documents</h3></div>
          <p className="big">{ready.length}</p>
          <p className="muted">{pages} page{pages === 1 ? '' : 's'} indexed · {docs.length} uploaded</p>
          <div className="meter"><span style={{ width: `${docs.length ? (ready.length / docs.length) * 100 : 0}%` }} /></div>
        </section>
      ),
    },
    {
      id: 'week', span: 4, label: 'uploads this week',
      node: (
        <section className="card">
          <h3>Uploads this week</h3>
          <div className="bars">
            {week.map((d, i) => (
              <div key={i} title={`${d.count} on ${d.label}`}>
                <small>{d.count || ''}</small>
                <span className={d.count ? 'on' : ''} style={{ height: `${d.count ? 18 + (d.count / peak) * 82 : 10}%` }} />
                <small>{d.label}</small>
              </div>
            ))}
          </div>
        </section>
      ),
    },
    {
      id: 'attention', span: 4, label: 'items needing attention',
      node: (
        <section className="card insight">
          {attention.length ? <TriangleAlert size={22} /> : <CircleCheck size={22} />}
          <h2>{attention.length ? `${attention.length} need${attention.length === 1 ? 's' : ''} a look.` : docs.length ? 'All clear.' : 'Start with a file.'}</h2>
          <p>
            {attention.length
              ? 'Failed reads, unclear regions or totals that do not add up.'
              : docs.length ? 'Nothing is flagged for review.' : 'Upload a bill or agreement to begin.'}
          </p>
          <button
            className="btn light"
            onClick={() => (attention.length ? setViewing({ id: attention[0].id }) : setPage('documents'))}
          >
            {attention.length ? 'Review now' : 'Go to upload'}
          </button>
        </section>
      ),
    },
    {
      id: 'status', span: 4, label: 'processing status',
      node: (
        <section className="card">
          <h3>Where your files are</h3>
          {statuses.map(([name, hint, count]) => {
            const share = docs.length ? count / docs.length : 0
            return (
              <div key={name} className="split">
                <div><strong>{name}</strong><small>{hint}</small></div>
                <div className="ticks-bar" aria-hidden="true">
                  {[...Array(10)].map((_, i) => <i key={i} className={i < Math.round(share * 10) ? 'on' : ''} />)}
                </div>
                <b>{count}</b>
              </div>
            )
          })}
        </section>
      ),
    },
    {
      id: 'recent', span: 8, label: 'recent activity',
      node: (
        <section className="card">
          <h3>Recent activity</h3>
          {docs.slice(0, 4).map((d) => (
            <button key={d.id} className="activity" onClick={() => setViewing({ id: d.id })}>
              <span className="file-icon"><Upload size={16} /></span>
              <span className="grow">
                <strong className="truncate">{d.filename}</strong>
                <small>{new Date(d.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
              </span>
              <span className={`pill ${d.status}`}>{d.status}</span>
            </button>
          ))}
          {!docs.length && <p className="empty">Nothing uploaded yet.</p>}
        </section>
      ),
    },
  ]

  const title = { dashboard: null, documents: 'Documents', chat: 'Chatbot' }[page]

  return (
    <main key={page} className={page === 'chat' ? 'full' : ''}>
      {page === 'chat' ? null : page === 'dashboard' ? (
        <header className="hello">
          <div>
            <h1>{greeting()}, <em>{user.name.split(' ')[0]}.</em></h1>
            <p>{client.name} · {firm.name}</p>
          </div>
          <div className="row">
            <button className="btn outline" onClick={() => setPage('documents')}>Upload files</button>
            <button className="btn light" onClick={() => setPage('chat')}>Ask UBI</button>
          </div>
        </header>
      ) : (
        <header className="hello">
          <div>
            <h1><em>{title}</em></h1>
            <p>{client.name} · {firm.name}</p>
          </div>
        </header>
      )}

      {error && <p className="alert error">{error}</p>}
      {page === 'dashboard' && <MovableGrid cards={cards} />}
      {page === 'documents' && <Documents client={client} docs={docs} refresh={refresh} onView={setViewing} />}
      {page === 'chat' && <Chat client={client} docs={docs} refresh={refresh} onView={setViewing} />}
      {viewing && <Viewer key={viewing.id} client={client} target={viewing} docs={docs} onClose={() => setViewing(null)} />}
    </main>
  )
}
