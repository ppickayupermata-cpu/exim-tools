import { useState } from 'react'
import { AlertTriangle, Eye, EyeOff } from 'lucide-react'
import { api } from '../lib/api.js'

export default function Login({ onLogin, notice }) {
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setErr('')
    setBusy(true)
    try {
      onLogin(await api('/api/login', { body: { username: u.trim(), password: p } }))
    } catch (e2) {
      setErr(e2.status ? e2.message : 'Tidak bisa terhubung ke server.')
    }
    setBusy(false)
  }

  return (
    <div className="login">
      <form className="card login-card rise" onSubmit={submit}>
        <div className="brand dark">
          <span className="brand-mark" aria-hidden="true" />
          <strong>Exim Tools</strong>
        </div>
        <h1>Masuk</h1>
        <div className="field">
          <label htmlFor="lu">Username</label>
          <input id="lu" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" autoCapitalize="none" autoFocus />
        </div>
        <div className="field">
          <label htmlFor="lp">Password</label>
          <div className="input-eye">
            <input id="lp" type={show ? 'text' : 'password'} value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" />
            <button type="button" className="icon-btn" onClick={() => setShow((v) => !v)} aria-label={show ? 'Sembunyikan password' : 'Tampilkan password'}>
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
        {(err || notice) && (
          <div className="notice err" role="alert">
            <AlertTriangle size={18} aria-hidden="true" /> {err || notice}
          </div>
        )}
        <button className="btn primary" disabled={busy || !u || !p}>
          {busy ? 'Memeriksa…' : 'Masuk'}
        </button>
      </form>
    </div>
  )
}
