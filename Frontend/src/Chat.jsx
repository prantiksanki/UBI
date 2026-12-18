import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpRight, Plus, Trash2, TriangleAlert } from 'lucide-react'
import { AskComposer } from '@/components/ui/ask-composer'
import { RunCheck } from '@/components/ui/run-check'
import { api } from './api'

const STEP_LABEL = {
  search: 'Searching the documents',
  widen: 'Trying related words',
  answer: 'Writing the answer from the passages',
}

// "Today", "Yesterday" or the date, so the history reads like a chat app.
function when(iso) {
  const day = new Date(iso)
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(day).setHours(0, 0, 0, 0)) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return day.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

export default function Chat({ client, docs, refresh, onView }) {
  const [threads, setThreads] = useState([])
  const [active, setActive] = useState(null) // null is a new, empty chat
  const [turns, setTurns] = useState([])
  const [question, setQuestion] = useState('')
  const [documentId, setDocumentId] = useState('')
  const [pending, setPending] = useState('')
  const [steps, setSteps] = useState([]) // what the server is doing right now
  const [error, setError] = useState('')
  const [slot, setSlot] = useState(null) // where the history goes, under Chatbot in the sidebar
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState('')
  const list = useRef(null)
  const base = `/clients/${client.id}`
  const ready = docs.filter((d) => d.status === 'ready')
  // A deleted document must not stay selected.
  const selected = ready.some((d) => d.id === documentId) ? documentId : ''

  const loadThreads = useCallback(
    () => api(`${base}/conversations`).then(setThreads).catch((e) => setError(e.message)),
    [base],
  )
  useEffect(() => { loadThreads() }, [loadThreads])
  useEffect(() => { setSlot(document.getElementById('side-history')) }, [])

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [turns, pending])

  function newChat() {
    setActive(null)
    setTurns([])
    setError('')
  }

  async function open(id) {
    if (id === active) return
    try {
      const thread = await api(`${base}/conversations/${id}`)
      setTurns(thread.messages.map((m) => ({ id: m.id, question: m.question, answer: m.answer })))
      setActive(id)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(id) {
    if (!window.confirm('Delete this chat?')) return
    try {
      await api(`${base}/conversations/${id}`, { method: 'DELETE' })
      if (id === active) newChat()
      loadThreads()
    } catch (err) {
      setError(err.message)
    }
  }

  // Files added from the composer go to the same place as the Documents page.
  async function addFiles(files) {
    if (uploading) return
    const form = new FormData()
    for (const file of files) form.append('files', file)
    setUploading(true)
    setError('')
    try {
      const { results } = await api(`${base}/documents`, { method: 'POST', body: form })
      setNotice(results.map((r) => `${r.filename}: ${!r.accepted ? r.error : r.duplicate ? 'already uploaded' : 'received, being read'}`).join(' · '))
      refresh?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  async function ask(text) {
    const asked = text.trim()
    if (!asked || pending) return
    setPending(asked)
    setError('')
    setNotice('')
    setSteps([{ key: 'search', status: 'running' }])
    const reach = (stage) => setSteps((s) => s.some((x) => x.key === stage) ? s : [...s.map((x) => (x.status === 'running' ? { ...x, status: 'done' } : x)), { key: stage, status: 'running' }])
    try {
      const res = await fetch(`/api${base}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: asked, documentId: selected || null, conversationId: active, stream: true }),
      })
      if (!(res.headers.get('content-type') ?? '').includes('ndjson')) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || `Request failed (${res.status})`)
      }
      // One JSON object per line: each step reached, then the result.
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let answer = null
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop()
        for (const line of lines.filter((l) => l.trim())) {
          const event = JSON.parse(line)
          if (event.stage) reach(event.stage)
          else if (event.error) throw new Error(event.error)
          else if (event.result) answer = event.result
        }
      }
      if (!answer) throw new Error('The answer did not arrive. Please try again.')
      // Let the last check finish drawing before the answer replaces the steps.
      setSteps((s) => s.map((x) => ({ ...x, status: 'done' })))
      await new Promise((r) => setTimeout(r, 650))
      setTurns((t) => [...t, { id: Date.now(), question: asked, answer }])
      setActive(answer.conversation.id)
      setQuestion('')
      loadThreads()
    } catch (err) {
      setSteps((s) => s.map((x) => (x.status === 'running' ? { ...x, status: 'error' } : x)))
      setError(err.message)
    } finally {
      setPending('')
    }
  }

  const history = (
    <>
      <button className="sub-new" onClick={newChat}><Plus size={15} /> New chat</button>
      <small className="sub-label">History</small>
      <ul>
        {threads.map((t) => (
          <li key={t.id} className={t.id === active ? 'active' : ''}>
            <button className="thread" onClick={() => open(t.id)} title={t.title}>
              <span className="truncate">{t.title}</span>
              <small>{when(t.updated_at)}</small>
            </button>
            <button className="icon-btn" onClick={() => remove(t.id)} aria-label={`Delete chat: ${t.title}`}><Trash2 size={14} /></button>
          </li>
        ))}
        {!threads.length && <li className="sub-empty">Your chats will appear here.</li>}
      </ul>
    </>
  )

  return (
    <>
      {slot && createPortal(history, slot)}
      <section className="card chat-page">
      <div className="chat">
        <div className="turns" ref={list}>
          {turns.map((t) => (
            <article key={t.id}>
              <p className="bubble question">{t.question}</p>
              <div className="bubble answer">
                <p className="answer-text">{t.answer.answer}</p>
                {t.answer.conflict && <p className="alert warn"><TriangleAlert size={15} /> <span>Sources differ: {t.answer.conflict}</span></p>}
                {t.answer.notice && <p className="alert info">{t.answer.notice}</p>}
                {t.answer.evidence.length > 0 && (
                  <details className="sources">
                    <summary>
                      Sources ({t.answer.evidence.length}) · page {[...new Set(t.answer.evidence.map((e) => e.page))].sort((a, b) => a - b).join(', ')}
                    </summary>
                    {t.answer.evidence.map((e) => (
                      <div key={e.ref} className="evidence">
                        <button className="source-link" onClick={() => onView({ id: e.documentId, page: e.page, anchor: e.passage })}>
                          <span className="page-tag">{e.ref}</span> {e.filename}, page {e.page} <ArrowUpRight size={14} />
                        </button>
                        {e.section && <small>{e.section}</small>}
                        <blockquote>{e.passage}</blockquote>
                        <details><summary>Surrounding text</summary><pre>{e.context}</pre></details>
                      </div>
                    ))}
                    <small className="muted">Evidence {t.answer.cache?.status} (index v{t.answer.cache?.indexVersion})</small>
                  </details>
                )}
              </div>
            </article>
          ))}
          {pending && (
            <article>
              <p className="bubble question">{pending}</p>
              <ol className="bubble answer steps" aria-live="polite">
                {steps.map((s) => (
                  <li key={s.key}>
                    <RunCheck status={s.status} size={16} />
                    <span className={s.status === 'running' ? 'now' : ''}>{STEP_LABEL[s.key]}</span>
                  </li>
                ))}
              </ol>
            </article>
          )}
        </div>

        <div className="composer-wrap">
          {error && <p className="alert error">{error}</p>}
          {notice && <p className="alert success"><RunCheck status="done" size={16} /> {notice}</p>}
          <AskComposer
            value={question}
            onChange={setQuestion}
            onSubmit={() => ask(question)}
            busy={Boolean(pending)}
            documents={ready}
            scope={selected}
            onScope={setDocumentId}
            onFiles={addFiles}
            uploading={uploading}
          />
        </div>
      </div>
      </section>
    </>
  )
}
