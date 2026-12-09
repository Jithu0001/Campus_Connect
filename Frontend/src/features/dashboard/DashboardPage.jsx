import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bot, Building2, CheckCircle2, ChevronDown, CircleHelp, ClipboardList, Clock3, Command, FilePlus2, Filter, LayoutDashboard, LogOut, Menu, MessageCircle, MoreHorizontal, Settings2, ShieldCheck, Sparkles, Users, X } from 'lucide-react'
import { api, messageFromError } from '../../lib/api.js'
import { NewComplaintPage, StudentAssistantPage, StudentComplaintsPage } from '../student/StudentPages.jsx'
import { AdminComplaintsPage, AdminDepartmentsPage, AdminPeoplePage, HodComplaintsPage, StaffInsightsPage } from '../staff/StaffPages.jsx'

const roleMeta = {
  student: { title: 'Student workspace', greeting: 'Your campus, a little better.', description: 'Keep track of your concerns and stay in the loop.', nav: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'My complaints', icon: ClipboardList }, { label: 'New complaint', icon: FilePlus2 }, { label: 'Campus assistant', icon: Bot }] },
  hod: { title: 'Department workspace', greeting: 'Good work starts with clarity.', description: 'Review assigned concerns and move them forward.', nav: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'Assigned complaints', icon: ClipboardList }, { label: 'AI insights', icon: Sparkles }] },
  admin: { title: 'Administration', greeting: 'A clearer view of campus.', description: 'Monitor concerns, teams, and the health of your campus.', nav: [{ label: 'Overview', icon: LayoutDashboard }, { label: 'All complaints', icon: ClipboardList }, { label: 'People', icon: Users }, { label: 'Departments', icon: Building2 }, { label: 'AI insights', icon: Sparkles }] },
}
const statusClass = (status = '') => status.toLowerCase().replace(/[^a-z]+/g, '-')
const dateLabel = (date) => date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

function Sidebar({ role, active, onNavigate, onLogout, open, onClose }) {
  const meta = roleMeta[role] || roleMeta.student
  return <><div className={`sidebar-backdrop ${open ? 'show' : ''}`} onClick={onClose}/><aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
    <div className="sidebar-brand"><span className="brand-mark"><span>c</span><i /></span><span className="brand-word">Campus<span className="brand-light">Connect</span></span><button className="icon-button mobile-close" onClick={onClose}><X size={18}/></button></div>
    <div className="workspace-label">WORKSPACE</div><div className="workspace-switch"><div className="workspace-avatar">{role === 'admin' ? 'A' : role === 'hod' ? 'D' : 'S'}</div><div className="workspace-copy"><strong>{meta.title}</strong><span>{role === 'student' ? 'Student account' : role === 'hod' ? 'Department head' : 'Administrator'}</span></div><ChevronDown size={15}/></div>
    <div className="nav-label">MENU</div><nav className="side-nav">{meta.nav.map((item) => <button key={item.label} className={`nav-item ${active === item.label ? 'selected' : ''}`} onClick={() => { onNavigate(item.label); onClose() }}><item.icon size={17}/><span>{item.label}</span>{item.label === 'New complaint' && <span className="nav-plus">+</span>}</button>)}</nav>
    <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><p>Find answers about how Campus Connect works.</p><button onClick={() => onNavigate('Campus assistant')}>Visit help centre <ArrowUpRight size={13}/></button></div><button className="nav-item logout-item" onClick={onLogout}><LogOut size={17}/><span>Sign out</span></button><div className="sidebar-version">CAMPUS CONNECT <span>v1.0</span></div></div>
  </aside></>
}

function StatCard({ label, value, note, icon: Icon, accent = '' }) {
  return <motion.div className="stat-card" whileHover={{ y: -3, transition: { duration: .2 } }}><div className="stat-top"><span>{label}</span><span className={`stat-icon ${accent}`}><Icon size={17}/></span></div><div className="stat-value">{value}</div><div className="stat-note">{note}</div></motion.div>
}

function ComplaintTable({ complaints, role, onStatus }) {
  if (!complaints.length) return <div className="empty-state"><div className="empty-icon"><ClipboardList size={22}/></div><strong>Nothing here just yet</strong><p>When complaints are available, they’ll appear here.</p></div>
  return <div className="table-scroll"><table className="complaint-table"><thead><tr><th>COMPLAINT</th><th>DEPARTMENT</th><th>DATE</th><th>STATUS</th>{role !== 'student' && <th>PRIORITY</th>}</tr></thead><tbody>{[...complaints].sort((a,b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 7).map((item) => <tr key={item._id}><td><div className="complaint-name complaint-title-strong">{item.complaintTitle || 'Untitled complaint'}</div><div className="complaint-id">#{String(item._id || '').slice(-7).toUpperCase()}</div></td><td>{item.branchName || '—'}</td><td>{dateLabel(item.createdAt)}</td><td><span className={`status-pill status-strong ${statusClass(item.status)}`}><i/>{item.status || 'Submitted'}</span></td>{role !== 'student' && <td><span className={`priority ${String(item.ai?.urgency || 'normal').toLowerCase()}`}>{item.ai?.urgency || '—'}</span></td>}</tr>)}</tbody></table></div>
}

function DashboardOverview({ role, session, onNavigate }) {
  const [complaints, setComplaints] = useState([])
  const [departments, setDepartments] = useState([])
  const [people, setPeople] = useState([])
  const [digest, setDigest] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const requests = role === 'student'
        ? [api.get(`/my-complaints/${encodeURIComponent(session.pinNo)}`), api.get('/all-departments')]
        : role === 'hod'
          ? [api.get(`/my-assigned-complaints/${encodeURIComponent(session.userId)}`), api.get('/all-departments'), api.get('/insights/digest?days=7')]
          : [api.get('/all-complaints'), api.get('/all-departments'), api.get('/students'), api.get('/hods'), api.get('/insights/digest?days=7')]
      const results = await Promise.all(requests)
      const complaintPayload = results[0].data
      setComplaints(complaintPayload.myComplaints || complaintPayload.complaints || [])
      setDepartments(results[1].data.departments || results[1].data.allDepartments || [])
      if (role === 'admin') setPeople([...(results[2].data.students || []), ...(results[3].data.hods || [])])
      if (role === 'hod') setDigest(results[2].data)
      if (role === 'admin') setDigest(results[4].data)
    } catch (err) { setError(messageFromError(err)) }
    finally { setLoading(false) }
  }, [role, session.pinNo, session.userId])

  useEffect(() => { load() }, [load])
  const resolved = complaints.filter((c) => ['resolved', 'closed'].includes(String(c.status).toLowerCase())).length
  const active = complaints.filter((c) => !['resolved', 'closed'].includes(String(c.status).toLowerCase())).length
  const stats = role === 'student'
    ? [{ label: 'Total complaints', value: complaints.length, note: 'Submitted by you', icon: ClipboardList }, { label: 'In progress', value: complaints.filter(c => String(c.status).toLowerCase() === 'in-progress').length, note: 'Being looked into', icon: Clock3, accent: 'warm' }, { label: 'Resolved', value: resolved, note: 'Successfully closed', icon: CheckCircle2, accent: 'green' }, { label: 'Departments', value: departments.length, note: 'Available on campus', icon: Building2 }]
    : role === 'hod'
      ? [{ label: 'Assigned to you', value: complaints.length, note: 'All assigned concerns', icon: ClipboardList }, { label: 'Needs attention', value: active, note: 'Not yet closed', icon: Clock3, accent: 'warm' }, { label: 'Resolved', value: resolved, note: 'Closed successfully', icon: CheckCircle2, accent: 'green' }, { label: 'AI digest', value: digest ? 'Ready' : '—', note: 'Latest staff insights', icon: Sparkles }]
      : [{ label: 'Total complaints', value: complaints.length, note: 'Across all departments', icon: ClipboardList }, { label: 'Open concerns', value: active, note: 'Need follow-up', icon: Clock3, accent: 'warm' }, { label: 'Resolved', value: resolved, note: 'Resolved or closed', icon: CheckCircle2, accent: 'green' }, { label: 'Campus people', value: people.length, note: 'Students and HODs', icon: Users }]

  return <>
    <section className="welcome-row"><div><div className="eyebrow muted">YOUR OVERVIEW <span className="eyebrow-line"/></div><h1>{roleMeta[role].greeting}</h1><p>{roleMeta[role].description}</p></div><div className="welcome-actions"><button className="secondary-button" onClick={load}><Activity size={15}/> Refresh data</button>{role === 'student' && <button className="primary-button" onClick={() => onNavigate('New complaint')}><FilePlus2 size={16}/> Raise a concern</button>}</div></section>
    {error && <div className="api-error"><div><strong>Couldn’t load the latest data</strong><span>{error}</span></div><button className="text-button" onClick={load}>Try again <ArrowRight size={14}/></button></div>}
    <section className="stats-grid">{stats.map((stat) => <StatCard key={stat.label} {...stat}/>)}</section>
    <section className="dashboard-grid"><div className="panel complaints-panel"><div className="panel-heading"><div><div className="eyebrow muted">ACTIVITY</div><h2>{role === 'student' ? 'Your recent complaints' : role === 'hod' ? 'Your assigned complaints' : 'Recent campus concerns'}</h2></div><button className="subtle-button" onClick={() => onNavigate(role === 'student' ? 'My complaints' : role === 'hod' ? 'Assigned complaints' : 'All complaints')}>View all <ArrowUpRight size={14}/></button></div>{loading ? <div className="loading-state"><span className="spinner"/> Loading live data…</div> : <ComplaintTable complaints={complaints} role={role}/>}</div>
      <div className="right-stack"><div className="panel quick-panel"><div className="panel-heading"><div><div className="eyebrow muted">QUICK ACCESS</div><h2>Make a move</h2></div><span className="panel-icon"><Command size={16}/></span></div>{(role === 'student' ? [{ icon: FilePlus2, title: 'Raise a complaint', desc: 'Tell us what needs attention', action: 'New complaint' }, { icon: Bot, title: 'Ask Campy', desc: 'Get help with campus questions', action: 'Campus assistant' }] : role === 'hod' ? [{ icon: ClipboardList, title: 'Review assignments', desc: 'See concerns assigned to you', action: 'Assigned complaints' }, { icon: Sparkles, title: 'View AI insights', desc: 'Understand emerging patterns', action: 'AI insights' }] : [{ icon: Users, title: 'Manage people', desc: 'View campus accounts', action: 'People' }, { icon: Building2, title: 'Departments', desc: 'Manage department ownership', action: 'Departments' }]).map((item) => <button className="quick-link" key={item.title} onClick={() => onNavigate(item.action)}><span className="quick-link-icon"><item.icon size={17}/></span><span className="quick-link-copy"><strong>{item.title}</strong><small>{item.desc}</small></span><ArrowUpRight size={15}/></button>)}</div>
      <div className="insight-card"><div className="insight-glow"/><div className="insight-head"><span><Sparkles size={14}/> CAMPUS INTELLIGENCE</span><span className="live-label"><i/> AI</span></div><h3>{role === 'student' ? 'A little help goes a long way.' : 'See the bigger picture.'}</h3><p>{role === 'student' ? 'Ask the campus assistant about policies, departments, or how to raise a concern.' : 'AI insights help staff spot recurring concerns and decide what needs attention.'}</p><button onClick={() => onNavigate(role === 'student' ? 'Campus assistant' : 'AI insights')}>Explore AI <ArrowUpRight size={14}/></button></div></div>
    </section>
  </>
}

function SimpleSection({ active, role }) {
  const copy = {
    'My complaints': ['Your complaints', 'Track every concern you have submitted.'],
    'Assigned complaints': ['Assigned to your department', 'Review, update, and resolve concerns assigned to you.'],
    'All complaints': ['Campus complaints', 'A consolidated view of concerns across the institution.'],
    'New complaint': ['Raise a concern', 'The complaint form will be connected to the verified upload contract in the next build phase.'],
    'Campus assistant': ['Campus assistant', 'Ask questions about campus information and the complaint process.'],
    'AI insights': ['AI insights', 'Review the latest staff digest generated by the backend.'],
    People: ['People', 'Manage student, HOD, and administrator accounts.'],
    Departments: ['Departments', 'Manage department ownership and escalation settings.'],
  }
  const [title, description] = copy[active] || ['Workspace', 'Choose an area from the navigation.']
  return <div className="panel coming-panel"><div className="coming-icon"><Settings2 size={21}/></div><div className="eyebrow muted">{role.toUpperCase()} WORKSPACE</div><h2>{title}</h2><p>{description}</p><span className="phase-tag">NEXT IMPLEMENTATION SLICE</span></div>
}

export default function DashboardPage({ session, onLogout }) {
  const [active, setActive] = useState('Overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const role = session?.role || 'student'
  const [firstName] = (session?.name || 'Campus member').split(' ')
  return <div className="app-shell">
    <Sidebar role={role} active={active} onNavigate={setActive} onLogout={onLogout} open={menuOpen} onClose={() => setMenuOpen(false)}/>
    <main className="main-area"><header className="top-header"><div className="header-left"><button className="icon-button menu-trigger" onClick={() => setMenuOpen(true)}><Menu size={19}/></button><div className="breadcrumb">Workspace <span>/</span> <strong>{active}</strong></div></div><div className="header-right"><div className="header-divider"/><div className="profile-menu-wrap"><button className="profile-chip" aria-expanded={profileOpen} onClick={() => setProfileOpen(v => !v)}><div className="profile-avatar">{firstName.slice(0,1).toUpperCase()}</div><div><strong>{session?.name || 'Campus member'}</strong><span>{role === 'hod' ? 'Department head' : role[0].toUpperCase()+role.slice(1)}</span></div><ChevronDown size={14}/></button><AnimatePresence>{profileOpen && <motion.div className="profile-dropdown" initial={{opacity:0,y:7,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:5}}><div className="profile-dropdown-person"><strong>{session?.name || 'Campus member'}</strong><small>{session?.email || (role === 'student' ? session?.pinNo : role === 'hod' ? session?.hodId : session?.adminId) || role}</small></div><button onClick={() => { setProfileOpen(false); onLogout() }}><LogOut size={15}/> Sign out</button></motion.div>}</AnimatePresence></div></div></header>
      <div className="page-content"><AnimatePresence mode="wait"><motion.div key={active} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} transition={{ duration: .2 }}>{active === 'Overview' ? <DashboardOverview role={role} session={session} onNavigate={setActive}/> : role === 'student' && active === 'My complaints' ? <StudentComplaintsPage session={session} onNavigate={setActive}/> : role === 'student' && active === 'New complaint' ? <NewComplaintPage session={session} onNavigate={setActive}/> : role === 'student' && active === 'Campus assistant' ? <StudentAssistantPage onOpenAssistant={() => setChatOpen(true)}/> : role === 'hod' && active === 'Assigned complaints' ? <HodComplaintsPage session={session}/> : role === 'hod' && active === 'AI insights' ? <StaffInsightsPage role={role} session={session}/> : role === 'admin' && active === 'All complaints' ? <AdminComplaintsPage/> : role === 'admin' && active === 'People' ? <AdminPeoplePage/> : role === 'admin' && active === 'Departments' ? <AdminDepartmentsPage/> : role === 'admin' && active === 'AI insights' ? <StaffInsightsPage role={role} session={session}/> : <SimpleSection active={active} role={role}/>}</motion.div></AnimatePresence><footer className="content-footer"><span>© {new Date().getFullYear()} Campus Connect</span><span>Made for a better campus <span className="footer-heart">✳</span></span></footer></div>
    </main>
    <button className={`floating-assistant ${chatOpen ? 'assistant-open' : ''}`} onClick={() => setChatOpen(!chatOpen)} aria-label="Ask Campy"><span className="buddy-icon"><MessageCircle size={18}/><i/></span><span className="buddy-copy"><strong>Ask Campy</strong><small>Your campus buddy</small></span>{chatOpen && <X size={15}/>}</button>
    {chatOpen && <ChatPanel onClose={() => setChatOpen(false)}/>}
  </div>
}

function ChatPanel({ onClose }) {
  const [intro, setIntro] = useState(null)
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { api.get('/chat/intro').then(({ data }) => setIntro(data.assistant)).catch(() => setIntro({ name: 'Campy', greeting: 'Hi! How can I help you today?' })) }, [])
  async function send(event) {
    event.preventDefault(); const value = message.trim(); if (!value || sending) return
    const next = [...messages, { role: 'user', content: value }].slice(-6); setMessages(next); setMessage(''); setSending(true); setError('')
    try { const { data } = await api.post('/chat', { message: value, history: messages.slice(-6) }); setMessages((current) => [...current, { role: 'assistant', content: data.reply || 'I could not generate a response.' }].slice(-7)) }
    catch (err) { setError(messageFromError(err)) }
    finally { setSending(false) }
  }
  return <motion.aside className="chat-panel" initial={{ opacity: 0, y: 12, scale: .97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}><div className="chat-header"><div className="chat-avatar"><Bot size={18}/></div><div><strong>{intro?.name || 'Campy'}</strong><span><i/> Here to help</span></div><button className="icon-button" onClick={onClose}><X size={17}/></button></div><div className="chat-messages">{messages.length === 0 && <div className="chat-welcome"><div className="chat-welcome-icon"><Sparkles size={19}/></div><strong>{intro?.greeting || 'Hi! How can I help you today?'}</strong><p>Ask about campus information or how to raise a concern.</p></div>}{messages.map((item, i) => <div className={`chat-bubble ${item.role}`} key={i}>{item.content}</div>)}{sending && <div className="chat-bubble assistant typing">Thinking…</div>}{error && <p className="chat-error">{error}</p>}</div><form className="chat-input" onSubmit={send}><input value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ask Campy…" maxLength={500}/><button disabled={sending || !message.trim()}><ArrowUpRight size={17}/></button></form><div className="chat-disclaimer">AI can make mistakes. Verify important information.</div></motion.aside>
}
