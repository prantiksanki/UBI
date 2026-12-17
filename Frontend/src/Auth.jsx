import { useState } from 'react'
import { SmokeLogin, fieldCls } from '@/components/ui/smoke-login'
import { api } from './api'

function Field({ label, ...input }) {
  return (
    <label className="block text-[13px] font-medium">
      {label}
      <input className={fieldCls} required {...input} />
    </label>
  )
}

export default function Auth({ onDone, startWithSignup = false }) {
  const invite = new URLSearchParams(window.location.search).get('invite')
  const [signup, setSignup] = useState(startWithSignup || Boolean(invite))
  const [error, setError] = useState('')

  async function submit(values) {
    setError('')
    try {
      if (signup) await api('/auth/signup', { method: 'POST', body: { ...values, inviteToken: invite ?? '' } })
      else {
        await api('/auth/login', { method: 'POST', body: values })
        if (invite) await api('/auth/accept-invite', { method: 'POST', body: { inviteToken: invite } })
      }
      window.history.replaceState(null, '', '/')
      onDone()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <SmokeLogin
      logo="/ubi-logo.png"
      title={signup ? (invite ? 'Join your team' : 'Create your practice') : 'Welcome back'}
      subtitle={invite ? 'You were invited to join a practice. Use the invited email.' : signup ? 'Set up your firm in a minute.' : 'Sign in to your workspace.'}
      submitLabel={signup ? 'Create account' : 'Sign in'}
      newPassword={signup}
      before={signup && <Field label="Your name" name="name" autoComplete="name" />}
      after={signup && !invite && <Field label="Practice name" name="firmName" placeholder="e.g. Northwind Accounting" />}
      error={error}
      switchPrompt={signup ? 'Already have an account?' : 'New here?'}
      switchLabel={signup ? 'Sign in' : 'Create a new practice'}
      onSwitch={() => { setSignup(!signup); setError('') }}
      onSubmit={submit}
    />
  )
}
