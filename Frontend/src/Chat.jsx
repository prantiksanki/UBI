import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, LoaderCircle, SendHorizontal, Sparkles, TriangleAlert } from 'lucide-react'
import { api } from './api'

const SUGGESTIONS = ['Summarise this document', 'Who is the supplier?', 'What is the total amount?']

export default function Chat({ client, docs, onView }) {
  const [turns, setTurns] = useState([])
  const [question, setQuestion] = useState('')
  const [documentId, setDocumentId] = useState('')
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')
  const list = useRef(null)
  const ready = docs.filter((d) => d.status === 'ready')
  // A deleted document must not stay selected.
  const selected = ready.some((d) => d.id === documentId) ? documentId : ''

  useEffect(() => {
    api(`/clients/${client.id}/chat`).then((rows) => setTurns(rows.reverse())).catch((e) => setError(e.message))
  }, [client.id])

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' })
  }, [turns, pending])

  async function ask(text) {
    const asked = text.trim()
    if (!asked || pending) return
    setPending(asked)
    setError('')
    try {
      const answer = await api(`/clients/${client.id}/chat`, { method: 'POST', body: { question: asked, documentId: selected || null } })
      setTurns((t) => [...t, { id: Date.now(), question: asked, answer }])
      setQuestion('')
    } catch (err) {
      setError(err.message)
    } finally {
      setPending('')
    }
  }

  return (
    <section className="card chat">
      <div className="chat-head">
        <h3><Sparkles size={17} /> Ask about {client.name}</h3>
        <select value={selected} onChange={(e) => setDocumentId(e.target.value)} aria-label="Search in">
          <option value="">All ready documents</option>
          {ready.map((d) => <option key={d.id} value={d.id}>{d.filename}</option>)}
        </select>
      </div>

      <div className="turns" ref={list}>
        {!turns.length && !pending && (
          <div className="empty">
            <p>Ask in your own words. Answers come only from this client’s documents.</p>
            <div className="chips">
              {SUGGESTIONS.map((s) => <button key={s} className="chip" onClick={() => ask(s)}>{s}</button>)}
            </div>
          </div>
        )}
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
                </details>
              )}
              <small className="muted">
                {t.answer.found && (t.answer.mode === 'model' ? 'Written by the model from the cited passages · ' : 'Quoted passages · ')}
                evidence {t.answer.cache.status} (index v{t.answer.cache.indexVersion})
              </small>
            </div>
          </article>
        ))}
        {pending && (
          <article>
            <p className="bubble question">{pending}</p>
            <p className="bubble answer muted"><LoaderCircle className="spin" size={15} /> Searching the documents…</p>
          </article>
        )}
      </div>

      {error && <p className="alert error">{error}</p>}
      <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(question) }}>
        <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a question…" maxLength={500} aria-label="Question" />
        <button className="send" disabled={Boolean(pending) || !question.trim()} aria-label="Ask"><SendHorizontal size={18} /></button>
      </form>
    </section>
  )
}
