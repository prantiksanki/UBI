import { Fragment, useCallback, useEffect, useState } from 'react'
import { Building2, FileText, LayoutGrid, LogOut, MessageSquare, UserPlus, Users } from 'lucide-react'
import { api } from './api'
import Auth from './Auth'
import Landing from './Landing'
import Team from './Team'
import Dashboard from './Dashboard'
import Brand from './Brand'
import EmptyState from './EmptyState'
import { initials } from './initials'

export default function App() {
  const [me, setMe] = useState(undefined) // undefined: loading, null: signed out
  const [firmId, setFirmId] = useState('')
  const [clientId, setClientId] = useState('')
  const [tab, setTab] = useState('dashboard') // dashboard, documents, chat or team
  // An invite link opened while already signed in still has to be answered.
  const [invite, setInvite] = useState(() => new URLSearchParams(window.location.search).get('invite'))
  const [inviteError, setInviteError] = useState('')
  // '#signin' or '#signup' leaves the landing page for the form.
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const onHash = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function dismissInvite() {
    window.history.replaceState(null, '', '/')
    setInvite(null)
    setInviteError('')
  }

  async function acceptInvite() {
    try {
      const joined = await api('/auth/accept-invite', { method: 'POST', body: { inviteToken: invite } })
      await reload()
      setFirmId(joined.firmId)
      setClientId('')
      setTab('dashboard')
      dismissInvite()
    } catch (e) {
      setInviteError(e.message)
    }
  }

  const reload = useCallback(() => api('/auth/me').then(setMe).catch(() => setMe(null)), [])
  useEffect(() => { reload() }, [reload])

  if (me === undefined) return <p className="center">Loading…</p>
  if (me === null) {
    const form = hash === '#signin' || hash === '#signup'
    if (!invite && !form) return <Landing />
    return <Auth key={hash} startWithSignup={hash === '#signup'} onDone={() => { setInvite(null); setHash(''); reload() }} />
  }

  const firm = me.firms.find((f) => f.id === firmId) ?? me.firms[0]
  const client = firm?.clients.find((c) => c.id === clientId) ?? firm?.clients[0]
  const isAdmin = firm && ['owner', 'admin'].includes(firm.role)
  const showTeam = tab === 'team' && isAdmin

  async function signOut() {
    await api('/auth/logout', { method: 'POST' })
    window.history.replaceState(null, '', invite ? window.location.search : '/')
    setHash('')
    setFirmId('')
    setClientId('')
    setTab('dashboard')
    setMe(null)
  }

  const nav = [
    ['dashboard', LayoutGrid, 'Dashboard'],
    ['documents', FileText, 'Documents'],
    ['chat', MessageSquare, 'Chatbot'],
    ...(isAdmin ? [['team', Users, 'Clients & team']] : []),
  ]
  const current = showTeam ? 'team' : tab

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <select value={firm?.id ?? ''} onChange={(e) => { setFirmId(e.target.value); setClientId('') }} aria-label="Active firm">
          {me.firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>

        <small className="side-label">Menu</small>
        <nav aria-label="Sections">
          {nav.map(([id, Icon, label]) => (
            <Fragment key={id}>
              <button className={`side-link ${id === current ? 'active' : ''}`} aria-current={id === current ? 'page' : undefined} onClick={() => setTab(id)}>
              <Icon size={17} /> {label}
            </button>
              {id === 'chat' && current === 'chat' && <div id="side-history" className="side-sub" />}
            </Fragment>
          ))}
        </nav>

        {firm?.clients.length > 1 && (
          <div className="side-clients">
            <small className="side-label">Clients</small>
            {firm.clients.map((c) => (
              <button
                key={c.id}
                className={`client-pill ${c.id === client?.id ? 'active' : ''}`}
                aria-pressed={c.id === client?.id}
                onClick={() => { setClientId(c.id); if (tab === 'team') setTab('dashboard') }}
              >
                <span className="client-dot">{c.name.trim()[0]?.toUpperCase()}</span>
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
        )}

        <div className="who">
          <span className="avatar" title={`${me.user.name} · ${firm?.role ?? 'no firm'}`}>{initials(me.user.name)}</span>
          <span className="who-name"><strong>{me.user.name}</strong><small>{firm?.role}</small></span>
          <button className="icon-btn" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button>
        </div>
      </aside>

      <div className="main">
      <div className="content">
        {invite && (
          <div className="card banner">
            <p>
              You opened an invite link while signed in as <strong>{me.user.email}</strong>.
              An invite works only for the email it was sent to.
            </p>
            {inviteError && <p className="alert error">{inviteError}</p>}
            <div className="row">
              <button className="btn primary" onClick={acceptInvite}>Accept invite</button>
              <button className="btn" onClick={signOut}>Sign out and use the invited email</button>
              <button className="btn ghost" onClick={dismissInvite}>Ignore</button>
            </div>
          </div>
        )}

        {!firm && (
          <EmptyState icon={Building2} title="You are not part of a firm yet" text="Ask the owner of your firm to send you an invite link, then open it while signed in." />
        )}
        {firm && showTeam && <Team key={firm.id} firm={firm} onChange={reload} />}
        {firm && !showTeam && (
          client
            // The key throws away all state, including chat, when the client changes.
            ? <Dashboard key={client.id} client={client} firm={firm} user={me.user} page={tab === 'team' ? 'dashboard' : tab} setPage={setTab} />
            : isAdmin
              ? (
                <EmptyState
                  icon={Users}
                  title="Create your first client"
                  text="A client is a private workspace for one customer's documents and chat. Add one by name, or import a ZIP where each folder is a client."
                  action={<button className="btn primary large" onClick={() => setTab('team')}><UserPlus size={17} /> Add a client</button>}
                />
              )
              : (
                <EmptyState
                  icon={Users}
                  title="No client has been shared with you yet"
                  text={`Ask an owner or admin at ${firm.name} to give you access to a client. It will appear here as soon as they do.`}
                />
              )
        )}
      </div>
      </div>
    </div>
  )
}
