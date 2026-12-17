import { useCallback, useEffect, useState } from 'react'
import { LayoutGrid, FileText, LogOut, MessageSquare, Users } from 'lucide-react'
import { api } from './api'
import Auth from './Auth'
import Landing from './Landing'
import Team from './Team'
import Dashboard from './Dashboard'
import Brand from './Brand'
import { initials } from './initials'

export default function App() {
  const [me, setMe] = useState(undefined) // undefined: loading, null: signed out
  const [firmId, setFirmId] = useState('')
  const [clientId, setClientId] = useState('')
  const [tab, setTab] = useState('workspace')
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
      setTab('workspace')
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
    setTab('workspace')
    setMe(null)
  }

  const jump = (id) => {
    setTab('workspace')
    // wait for the dashboard to be on screen when coming from the team page
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50)
  }

  return (
    <div className="shell">
      <header className="topbar">
        <Brand />
        <nav aria-label="Sections">
          <button className={`tab ${!showTeam ? 'active' : ''}`} onClick={() => { setTab('workspace'); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
            <LayoutGrid size={15} /> Overview
          </button>
          <button className="tab" onClick={() => jump('card-documents')}><FileText size={15} /> Documents</button>
          <button className="tab" onClick={() => jump('card-chat')}><MessageSquare size={15} /> Ask</button>
          {isAdmin && (
            <button className={`tab ${showTeam ? 'active' : ''}`} onClick={() => setTab('team')}><Users size={15} /> Clients &amp; team</button>
          )}
        </nav>
        <div className="who">
          <span className="avatar" title={`${me.user.name} · ${firm?.role ?? 'no firm'}`}>{initials(me.user.name)}</span>
          <button className="icon-btn" onClick={signOut} title="Sign out" aria-label="Sign out"><LogOut size={17} /></button>
        </div>
      </header>

      <div className="switcher">
        <select value={firm?.id ?? ''} onChange={(e) => { setFirmId(e.target.value); setClientId('') }} aria-label="Active firm">
          {me.firms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        {firm?.clients.map((c) => (
          <button
            key={c.id}
            className={`client-pill ${c.id === client?.id ? 'active' : ''}`}
            aria-pressed={c.id === client?.id}
            onClick={() => { setClientId(c.id); setTab('workspace') }}
          >
            {c.name}
          </button>
        ))}
      </div>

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

        {!firm && <p className="center">You do not belong to a firm yet.</p>}
        {firm && showTeam && <Team key={firm.id} firm={firm} onChange={reload} />}
        {firm && !showTeam && (
          client
            // The key throws away all state, including chat, when the client changes.
            ? <Dashboard key={client.id} client={client} firm={firm} user={me.user} />
            : <p className="center">{isAdmin ? 'Create a client under “Clients & team”.' : 'No client has been assigned to you yet.'}</p>
        )}
      </div>
    </div>
  )
}
