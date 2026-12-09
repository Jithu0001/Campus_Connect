import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowUpRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { api, messageFromError } from '../../lib/api.js'
import { saveSession } from '../../lib/auth.js'

const roles = [
  { id: 'student', label: 'Student', endpoint: '/login-student', hint: 'Use your registered college email' },
  { id: 'hod', label: 'Department', endpoint: '/login-hod', hint: 'Sign in as a department head' },
  { id: 'admin', label: 'Admin', endpoint: '/login-admin', hint: 'Sign in to manage the campus' },
]

export default function LoginPage({ onLogin }) {
  const location = useLocation()
  const [role, setRole] = useState('student')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const selected = roles.find((item) => item.id === role)

  async function submit(event) {
    event.preventDefault(); setError(''); setLoading(true)
    try {
      const { data } = await api.post(selected.endpoint, { email: email.trim(), password })
      if (!data.success) throw new Error(data.message || 'Invalid credentials')
      const user = data.student || data.hod || data.admin || {}
      const accessToken = data.accessToken || data.token
      if (!accessToken || !data.refreshToken) throw new Error('The server returned an incomplete login session. Please try again.')
      const session = { role, accessToken, refreshToken: data.refreshToken, name: data.studentName || data.hodName || user.name || 'Campus member', email: user.email || email.trim(), pinNo: data.studentPinNo || user.pinNo || '', userId: user._id || user.id || '', department: user.branch || '', accountId: user.hodId || user.adminId || '' }
      saveSession(session); onLogin(session)
    } catch (err) { setError(messageFromError(err)) }
    finally { setLoading(false) }
  }

  return <main className="login-page">
    <div className="login-topbar"><a className="brand" href="/login"><span className="brand-mark"><span>c</span><i /></span><span className="brand-word">Campus<span className="brand-light">Connect</span></span></a><span className="topbar-note"><span className="online-dot"/> Campus support, made simpler</span></div>
    <section className="login-layout">
      <motion.div className="login-story" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}>
        <div className="eyebrow"><Sparkles size={14}/> A better campus experience</div>
        <h1>Every concern<br/>deserves to be <span>heard.</span></h1>
        <p>One thoughtful space to raise concerns, follow progress, and make campus life better — together.</p>
        <div className="story-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-core"><span className="art-core-icon">C</span><span>Campus<br/>Connect</span></div><div className="art-chip chip-a"><span className="chip-dot green"/> Your voice matters</div><div className="art-chip chip-b"><ShieldCheck size={15}/> Clear, accountable action</div><div className="art-spark spark-a">✳</div><div className="art-spark spark-b">✦</div></div>
        <div className="story-foot"><span>Designed for your campus</span><span>01 — 03</span></div>
      </motion.div>
      <motion.div className="login-card" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55, delay: .12 }}>
        <div className="login-card-heading"><div className="login-icon"><LockKeyhole size={19}/></div><div><div className="eyebrow muted">WELCOME BACK</div><h2>Sign in to continue</h2><p>Choose your account type to get started.</p></div></div>
        <div className="role-switch" role="tablist" aria-label="Account type">{roles.map((item) => <button type="button" key={item.id} role="tab" aria-selected={role === item.id} className={role === item.id ? 'role-tab active' : 'role-tab'} onClick={() => { setRole(item.id); setError('') }}>{item.label}</button>)}</div>
        {location.state?.expired && <div className="form-error form-error-block" role="alert">Your session expired. Please sign in again.</div>}
        <form onSubmit={submit} className="login-form">
          <label htmlFor="email">College email</label><div className="field-wrap"><Mail size={17}/><input id="email" type="email" placeholder="you@college.edu" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></div>
          <div className="password-label"><label htmlFor="password">Password</label><span className="field-hint">Secure sign in</span></div><div className="field-wrap"><LockKeyhole size={17}/><input id="password" type={showPassword ? 'text' : 'password'} placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required/><button className="icon-button" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button className="primary-button login-submit" disabled={loading}>{loading ? 'Signing in…' : 'Continue'}<ArrowUpRight size={17}/></button>
        </form>
        <div className="login-card-bottom"><ShieldCheck size={15}/><span>Your account is protected with secure authentication.</span></div>
      </motion.div>
    </section>
    <footer className="login-footer"><span>© {new Date().getFullYear()} Campus Connect</span><span>Built for a more connected campus.</span></footer>
  </main>
}
