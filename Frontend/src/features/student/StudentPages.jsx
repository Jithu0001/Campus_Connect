import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { AlertCircle, ArrowRight, CheckCircle2, Clock3, FileImage, FilePlus2, Filter, ImagePlus, LoaderCircle, MessageCircle, RefreshCw, ShieldCheck, Trash2, UploadCloud, X } from 'lucide-react'
import { api, messageFromError } from '../../lib/api.js'
import { FeedbackModal } from '../../components/FeedbackModal.jsx'

const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif']
const maxFileBytes = 3 * 1024 * 1024
const dateLabel = (value) => value ? new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'
const statusTone = (status = '') => String(status).toLowerCase().replace(/[^a-z]+/g, '-')
const complaintId = (id = '') => String(id).slice(-7).toUpperCase()

function PageHeading({ eyebrow, title, description, action }) {
  return <section className="welcome-row student-page-heading"><div><div className="eyebrow muted">{eyebrow} <span className="eyebrow-line" /></div><h1>{title}</h1><p>{description}</p></div>{action}</section>
}

function StatusBadge({ status }) {
  return <span className={`status-pill ${statusTone(status)}`}><i />{status || 'Submitted'}</span>
}

export function StudentComplaintsPage({ session, onNavigate }) {
  const [complaints, setComplaints] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [withdrawing, setWithdrawing] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!session?.pinNo) { setError('Your student PIN is missing from this login session. Please sign out and sign in again.'); setLoading(false); return }
    setLoading(true); setError('')
    try {
      const { data } = await api.get(`/my-complaints/${encodeURIComponent(session.pinNo)}`)
      setComplaints(Array.isArray(data.myComplaints) ? data.myComplaints : [])
    } catch (err) { setError(messageFromError(err)) }
    finally { setLoading(false) }
  }, [session?.pinNo])

  useEffect(() => { load() }, [load])
  const filtered = useMemo(() => complaints.filter((item) => {
    const matchesStatus = statusFilter === 'All' || item.status === statusFilter
    const haystack = `${item.complaintTitle || ''} ${item.complaintDescription || ''} ${item.branchName || ''}`.toLowerCase()
    return matchesStatus && haystack.includes(query.toLowerCase())
  }).sort((a,b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)), [complaints, query, statusFilter])

  async function withdraw(item) {
    if (!window.confirm(`Withdraw “${item.complaintTitle}”? This will permanently remove this complaint.`)) return
    setWithdrawing(item._id); setNotice(''); setError('')
    try {
      await api.delete(`/my-complaints/withdraw-complaint/${item._id}`)
      setComplaints((current) => current.filter((entry) => entry._id !== item._id))
      setNotice('Your complaint has been withdrawn.')
    } catch (err) { setError(messageFromError(err)) }
    finally { setWithdrawing('') }
  }

  return <div className="student-page">
    <PageHeading eyebrow="YOUR SUBMISSIONS" title="Your complaints" description="Follow the progress of every concern you have raised." action={<button className="primary-button" onClick={() => onNavigate('New complaint')}><FilePlus2 size={16}/> Raise a concern</button>} />
    {notice && <div className="form-success"><CheckCircle2 size={17}/>{notice}<button className="icon-button" onClick={() => setNotice('')} aria-label="Dismiss"><X size={15}/></button></div>}
    {error && <div className="api-error"><div><strong>We couldn’t complete that request</strong><span>{error}</span></div><button className="text-button" onClick={load}>Try again <ArrowRight size={14}/></button></div>}
    <section className="panel student-list-panel">
      <div className="student-list-toolbar"><div className="student-list-count"><strong>{complaints.length}</strong><span>{complaints.length === 1 ? 'complaint submitted' : 'complaints submitted'}</span></div><div className="student-filters"><div className="student-search"><Filter size={15}/><input aria-label="Search complaints" placeholder="Search your complaints" value={query} onChange={(event) => setQuery(event.target.value)} /></div><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>All</option>{['Submitted', 'In-Progress', 'Resolved', 'Re-Assigned', 'Closed', 'Escalated'].map((value) => <option key={value}>{value}</option>)}</select><button className="icon-button" onClick={load} aria-label="Refresh complaints"><RefreshCw size={16}/></button></div></div>
      {loading ? <div className="loading-state"><span className="spinner"/> Loading your complaints…</div> : filtered.length === 0 ? <div className="empty-state"><div className="empty-icon"><FilePlus2 size={22}/></div><strong>{complaints.length ? 'No matching complaints' : 'Nothing here just yet'}</strong><p>{complaints.length ? 'Try another search term or status filter.' : 'Raise your first concern and it will appear here.'}</p>{!complaints.length && <button className="primary-button" onClick={() => onNavigate('New complaint')}>Raise a complaint <ArrowRight size={15}/></button>}</div> : <div className="student-complaint-list">{filtered.map((item) => <motion.article layout key={item._id} className="student-complaint-card">
        <div className="student-complaint-top"><div><div className="student-complaint-meta"><span>#{complaintId(item._id)}</span><span>·</span><span>{dateLabel(item.createdAt)}</span></div><h3>{item.complaintTitle}</h3></div><StatusBadge status={item.status}/></div>
        <p className="student-complaint-description">{item.complaintDescription}</p>
        <div className="student-complaint-footer"><div className="student-complaint-tags"><span>{item.branchName || 'Department not assigned'}</span>{item.anonymous && <span><ShieldCheck size={12}/> Anonymous</span>}</div><div className="student-complaint-actions"><span className="student-complaint-updated"><Clock3 size={13}/> Updated {dateLabel(item.updatedAt)}</span><button className="danger-text-button" disabled={withdrawing === item._id} onClick={() => withdraw(item)}>{withdrawing === item._id ? <LoaderCircle size={14} className="spin-icon"/> : <Trash2 size={14}/>} Withdraw</button></div></div>
        {Array.isArray(item.images) && item.images.length > 0 && <div className="complaint-attachments">{item.images.map((image, index) => <a href={image.url} target="_blank" rel="noreferrer" key={image.publicId || image.url}><img src={image.url} alt={`Attachment ${index + 1}`} loading="lazy"/><span><FileImage size={12}/> Attachment {index + 1}</span></a>)}</div>}
      </motion.article>)}</div>}
    </section>
    <p className="student-privacy-note"><ShieldCheck size={14}/> Your complaints are visible to you and the staff responsible for handling them. Anonymous submissions hide your identity from HOD and admin views.</p>
  </div>
}

export function NewComplaintPage({ session, onNavigate }) {
  const [departments, setDepartments] = useState([])
  const [departmentsLoading, setDepartmentsLoading] = useState(true)
  const [departmentsError, setDepartmentsError] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [branchName, setBranchName] = useState('')
  const [anonymous, setAnonymous] = useState(false)
  const [files, setFiles] = useState([])
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    api.get('/all-departments').then(({ data }) => {
      if (!active) return
      const list = Array.isArray(data.departments) ? data.departments : []
      setDepartments(list)
      if (list.length) setBranchName((current) => current || list[0].branchName)
    }).catch((err) => { if (active) setDepartmentsError(messageFromError(err)) }).finally(() => { if (active) setDepartmentsLoading(false) })
    return () => { active = false }
  }, [])

  function chooseFiles(event) {
    const selected = Array.from(event.target.files || [])
    setFileError('')
    if (selected.length > 3) { setFileError('You can attach up to 3 images.'); event.target.value = ''; return }
    const invalid = selected.find((file) => !allowedTypes.includes(file.type))
    if (invalid) { setFileError('Only JPEG, PNG, and GIF images are accepted.'); event.target.value = ''; return }
    const tooLarge = selected.find((file) => file.size > maxFileBytes)
    if (tooLarge) { setFileError(`${tooLarge.name} is larger than the 3 MB limit.`); event.target.value = ''; return }
    setFiles(selected)
  }

  async function submit(event) {
    event.preventDefault(); setError(''); setSuccess('')
    if (!branchName) { setError('Choose a department before submitting.'); return }
    if (files.length > 3) { setFileError('You can attach up to 3 images.'); return }
    const form = new FormData()
    form.append('complaintTitle', title.trim())
    form.append('complaintDescription', description.trim())
    form.append('branchName', branchName)
    form.append('anonymous', String(anonymous))
    files.forEach((file) => form.append('images', file))
    setSubmitting(true)
    try {
      const { data } = await api.post('/raise-complaint', form)
      if (data.success === false) throw new Error(data.message || 'The complaint could not be submitted.')
      setSuccess(data.message || 'Your complaint has been submitted successfully.')
      setTitle(''); setDescription(''); setAnonymous(false); setFiles([])
      const picker = document.getElementById('complaint-images'); if (picker) picker.value = ''
    } catch (err) { setError(messageFromError(err)) }
    finally { setSubmitting(false) }
  }

  return <div className="student-page">
    <FeedbackModal open={Boolean(success)} title="Complaint submitted!" message={success || 'Your complaint is now in the campus workflow.'} onClose={() => setSuccess('')} />
    <PageHeading eyebrow="STUDENT SUPPORT" title="Raise a concern" description="Share the issue clearly so the right department can take action." action={<button className="secondary-button" onClick={() => onNavigate('My complaints')}>View my complaints <ArrowRight size={14}/></button>} />
    {error && <div className="form-error form-error-block" role="alert"><AlertCircle size={16}/>{error}</div>}
    <form className="panel complaint-form-panel" onSubmit={submit}>
      <div className="complaint-form-heading"><div><div className="eyebrow muted">COMPLAINT DETAILS</div><h2>Tell us what happened</h2><p>Provide enough detail for the department to understand and resolve the issue.</p></div><span className="form-step-icon"><FilePlus2 size={19}/></span></div>
      <div className="form-field"><label htmlFor="complaint-title">Complaint title <span>Required</span></label><input id="complaint-title" value={title} onChange={(event) => setTitle(event.target.value)} minLength={3} maxLength={200} placeholder="e.g. Projector not working in Room 204" required/><div className="field-counter">{title.length}/200 characters</div></div>
      <div className="form-field"><label htmlFor="complaint-description">Description <span>Required</span></label><textarea id="complaint-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} rows={6} placeholder="Describe the issue, where it happened, and any details that may help…" required/><div className="field-counter">{description.length}/5000 characters</div></div>
      <div className="form-field"><label htmlFor="complaint-department">Department <span>Required</span></label>{departmentsLoading ? <div className="field-loading"><span className="spinner"/> Loading departments…</div> : <select id="complaint-department" value={branchName} onChange={(event) => setBranchName(event.target.value)} required disabled={!departments.length}><option value="">Choose a department</option>{departments.map((department) => <option key={department._id || department.branchName} value={department.branchName}>{department.branchName}</option>)}</select>}{departmentsError && <div className="field-inline-error">{departmentsError} <button type="button" className="text-button" onClick={() => { setDepartmentsLoading(true); setDepartmentsError(''); api.get('/all-departments').then(({ data }) => { setDepartments(data.departments || []); if (data.departments?.length) setBranchName(data.departments[0].branchName) }).catch((err) => setDepartmentsError(messageFromError(err))).finally(() => setDepartmentsLoading(false)) }}>Retry</button></div>}{!departmentsLoading && !departments.length && !departmentsError && <div className="field-inline-error">No departments are available yet. Please contact your administrator.</div>}</div>
      <div className="form-field"><label>Supporting images <span>Optional · up to 3</span></label><label className="upload-dropzone" htmlFor="complaint-images"><UploadCloud size={22}/><strong>Choose images to attach</strong><span>JPEG, PNG or GIF · maximum 3 MB per image</span><input id="complaint-images" type="file" accept="image/jpeg,image/png,image/gif" multiple onChange={chooseFiles}/></label>{fileError && <div className="field-inline-error">{fileError}</div>}{files.length > 0 && <div className="selected-files">{files.map((file) => <div key={`${file.name}-${file.lastModified}`}><ImagePlus size={14}/><span>{file.name}</span><small>{(file.size / 1024 / 1024).toFixed(1)} MB</small><button type="button" className="icon-button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((entry) => entry !== file))}><X size={14}/></button></div>)}</div>}</div>
      <label className="anonymous-option"><input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)}/><span className="anonymous-check"><ShieldCheck size={17}/></span><span><strong>Submit anonymously</strong><small>Your identity will be hidden from HOD and admin complaint views.</small></span></label>
      <div className="complaint-form-actions"><span><ShieldCheck size={14}/> Your submission is handled securely.</span><button className="primary-button" type="submit" disabled={submitting || departmentsLoading || !departments.length}>{submitting ? <><LoaderCircle size={16} className="spin-icon"/> Submitting…</> : <>Submit complaint <ArrowRight size={16}/></>}</button></div>
    </form>
  </div>
}

export function StudentAssistantPage({ onOpenAssistant }) {
  return <div className="student-page"><PageHeading eyebrow="CAMPUS SUPPORT" title="Campy assistant" description="Get guidance about campus information and how to use the complaint process."/><section className="panel assistant-feature-panel"><div className="assistant-feature-icon"><MessageCircle size={25}/></div><div className="eyebrow muted">ASK CAMPY</div><h2>What can I help you with?</h2><p>Ask about college information, departments, or the steps for raising and tracking a concern. The assistant uses the campus information configured by your institution.</p><button className="primary-button" onClick={onOpenAssistant}>Start a conversation <ArrowRight size={16}/></button><div className="assistant-suggestions"><span>Try asking</span><button onClick={onOpenAssistant}>How do I track my complaint?</button><button onClick={onOpenAssistant}>Which department should I contact?</button></div></section></div>
}
