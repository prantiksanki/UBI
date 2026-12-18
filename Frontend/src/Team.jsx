import { useCallback, useEffect, useState } from 'react'
import { Copy, Link2, Plus, Trash2 } from 'lucide-react'
import { api } from './api'
import { initials } from './initials'
import ImportZip from './ImportZip'

export default function Team({ firm, onChange }) {
  const [members, setMembers] = useState([])
  const [message, setMessage] = useState(null) // { tone, text, link? }
  const [copied, setCopied] = useState(false)

  const fail = (e) => setMessage({ tone: 'error', text: e.message })
  const load = useCallback(() => api(`/firms/${firm.id}/members`).then(setMembers).catch(fail), [firm.id])
  useEffect(() => { load() }, [load])

  async function send(path, body) {
    try {
      const data = await api(`/firms/${firm.id}/${path}`, { method: 'POST', body })
      setCopied(false)
      setMessage(data.inviteToken
        ? { tone: 'success', text: `Invite link for ${data.email}`, link: `${window.location.origin}/?invite=${data.inviteToken}` }
        : { tone: 'success', text: 'Saved' })
      await load()
      onChange()
    } catch (e) {
      fail(e)
    }
  }

  async function remove(clientId) {
    try {
      await api(`/firms/${firm.id}/clients/${clientId}`, { method: 'DELETE' })
      setMessage({ tone: 'success', text: 'Client deleted' })
      await load()
      onChange()
    } catch (e) {
      fail(e)
    }
  }

  const submit = (path) => (e) => {
    e.preventDefault()
    send(path, Object.fromEntries(new FormData(e.target)))
    e.target.reset()
  }

  return (
    <main>
      <header className="page-head">
        <div>
          <span className="eyebrow">{firm.name}</span>
          <h1>Clients &amp; team</h1>
        </div>
      </header>

      {message && (
        <div className={`alert ${message.tone}`}>
          <span className="grow">{message.text}{message.link && <><br /><code>{message.link}</code></>}</span>
          {message.link && (
            <button className="btn" onClick={() => navigator.clipboard.writeText(message.link).then(() => setCopied(true))}>
              <Copy size={14} /> {copied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
      )}

      <ImportZip firm={firm} onDone={onChange} />

      <div className="columns">
        <form className="card" onSubmit={submit('clients')}>
          <h3>New client workspace</h3>
          <p className="muted">Each client gets a private space for documents and chat.</p>
          <div className="row">
            <input name="name" placeholder="Client name" required aria-label="Client name" />
            <button className="btn primary"><Plus size={15} /> Create client</button>
          </div>
          {firm.clients.length > 0 && (
            <ul className="client-list">
              {firm.clients.map((c) => (
                <li key={c.id}>
                  <span className="truncate">{c.name}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Delete client ${c.name}`}
                    title="Delete this client and everything in it"
                    onClick={() => window.confirm(`Delete "${c.name}" with all its documents and chats? This cannot be undone.`) && remove(c.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        <form className="card" onSubmit={submit('invites')}>
          <h3>Invite someone</h3>
          <p className="muted">Creates a link for that email. No email is sent.</p>
          <div className="row">
            <input name="email" type="email" placeholder="Email to invite" required aria-label="Email to invite" />
            <select name="role" aria-label="Role">
              <option value="accountant">Accountant</option>
              <option value="client">Client user</option>
              {firm.role === 'owner' && <option value="admin">Admin</option>}
            </select>
            <select name="clientId" aria-label="Client">
              <option value="">No client yet</option>
              {firm.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="btn primary"><Link2 size={15} /> Create invite link</button>
          </div>
        </form>
      </div>

      <section className="card">
        <h3>Who can see what</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Member</th><th>Role</th>
                {firm.clients.map((c) => <th key={c.id}>{c.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="member">
                      <span className="avatar small">{initials(m.name)}</span>
                      <div>{m.name}<small>{m.email}</small></div>
                    </div>
                  </td>
                  <td><span className="pill">{m.role}</span></td>
                  {firm.clients.map((c) => (
                    <td key={c.id}>
                      {['owner', 'admin'].includes(m.role) ? <span className="muted">all</span> : (
                        <input
                          type="checkbox"
                          aria-label={`${m.name} can access ${c.name}`}
                          checked={m.client_ids.includes(c.id)}
                          onChange={(e) => send('assignments', { clientId: c.id, userId: m.id, assigned: e.target.checked })}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  )
}
