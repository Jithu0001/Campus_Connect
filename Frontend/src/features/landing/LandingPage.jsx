import { motion } from 'motion/react'
import { ArrowDown, ArrowRight, ArrowUpRight, BrainCircuit, Check, ClipboardCheck, GraduationCap, Layers3, LockKeyhole, MessageCircle, ShieldCheck, Sparkles, Workflow } from 'lucide-react'
import { Link } from 'react-router-dom'

const reveal = { hidden: { opacity: 0, y: 22 }, visible: { opacity: 1, y: 0, transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] } } }

const capabilities = [
  { number: '01', icon: ClipboardCheck, title: 'One place for every concern', description: 'Submit a campus complaint, add supporting images, and keep its details together from submission to resolution.' },
  { number: '02', icon: Workflow, title: 'A clearer path to resolution', description: 'Complaints move through a role-based workflow so students, department heads, and administrators know what needs attention.' },
  { number: '03', icon: BrainCircuit, title: 'AI-assisted understanding', description: 'AI support helps analyse incoming complaints and surface useful context for the people handling them.' },
  { number: '04', icon: MessageCircle, title: 'Help when you need it', description: 'Use the Campus AI assistant to ask questions and get guidance while navigating the complaint process.' },
]
const steps = [
  ['01', 'Raise a concern', 'Describe the issue and attach images when they help explain it.'],
  ['02', 'The right team reviews it', 'The complaint is available to the responsible department workflow.'],
  ['03', 'Follow its progress', 'Check the latest status as the team works towards a resolution.'],
]

export default function LandingPage() {
  return <main className="landing-page">
    <header className="landing-nav">
      <a className="brand" href="#home" aria-label="Campus Connect home"><span className="brand-mark"><span>c</span><i /></span><span className="brand-word">Campus<span className="brand-light">Connect</span></span></a>
      <nav className="landing-nav-links" aria-label="Main navigation"><a href="#why-campus">Why Campus Connect</a><a href="#how-it-works">How it works</a></nav>
      <div className="landing-nav-actions"><Link className="landing-signin" to="/login">Sign in</Link><Link className="primary-button landing-nav-cta" to="/login">Open workspace <ArrowUpRight size={15} /></Link></div>
    </header>

    <section className="landing-hero" id="home">
      <div className="landing-hero-copy">
        <motion.div className="landing-eyebrow" initial="hidden" animate="visible" variants={reveal}><span className="landing-eyebrow-dot" /> A brighter, more connected campus</motion.div>
        <motion.h1 initial="hidden" animate="visible" variants={reveal} transition={{ delay: 0.08 }}>Every concern deserves <span>a clear way forward.</span></motion.h1>
        <motion.p className="landing-hero-description" initial="hidden" animate="visible" variants={reveal} transition={{ delay: 0.16 }}>Campus Connect brings students and campus teams together to raise, manage, and resolve concerns — with clarity at every step.</motion.p>
        <motion.div className="landing-hero-actions" initial="hidden" animate="visible" variants={reveal} transition={{ delay: 0.24 }}><Link to="/login" className="primary-button">Get started <ArrowRight size={16} /></Link><a href="#how-it-works" className="landing-secondary-link">See how it works <ArrowRight size={15} /></a></motion.div>
        <motion.div className="landing-trust-note" initial="hidden" animate="visible" variants={reveal} transition={{ delay: 0.32 }}><span className="landing-trust-icon"><ShieldCheck size={15} /></span>Designed for students, department heads, and administrators</motion.div>
      </div>

      <motion.div className="landing-visual" initial={{ opacity: 0, scale: 0.96, y: 18 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}>
        <div className="landing-visual-top"><span className="visual-window-dots"><i /><i /><i /></span><span>CAMPUS CONNECT / LIVE OVERVIEW</span><span className="visual-live"><i /> WORKSPACE</span></div>
        <div className="landing-visual-body">
          <div className="visual-greeting"><div><span className="visual-kicker">A BETTER WAY TO STAY IN THE LOOP</span><h3>Your campus, connected.</h3><p>Bring every concern into focus.</p></div><div className="visual-glyph"><Layers3 size={24} /></div></div>
          <div className="visual-summary-grid"><div className="visual-summary-card"><span>REPORT</span><div className="visual-summary-icon"><ClipboardCheck size={17} /></div><strong>Raise a concern</strong><small>Share what needs attention</small></div><div className="visual-summary-card"><span>REVIEW</span><div className="visual-summary-icon"><Workflow size={17} /></div><strong>Team workflow</strong><small>Keep the right people in sync</small></div></div>
          <div className="visual-progress-card"><div className="visual-progress-head"><span>From concern to resolution</span><span>THE PROCESS</span></div><div className="visual-progress-line"><i /><i /><i /></div><div className="visual-progress-labels"><span>Submitted</span><span>In review</span><span>Resolved</span></div></div>
          <div className="visual-ai-note"><span><Sparkles size={15} /></span><div><strong>AI-assisted support</strong><small>Useful context for clearer decisions</small></div><ArrowUpRight size={15} /></div>
        </div>
        <div className="landing-visual-caption"><span>One campus. Clearer conversations. Better outcomes.</span><span>01 — 03</span></div>
      </motion.div>
      <a className="landing-scroll-cue" href="#why-campus"><ArrowDown size={14} /> SCROLL TO EXPLORE</a>
    </section>

    <section className="landing-intro" id="why-campus"><motion.div className="landing-section-heading" initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={reveal}><span className="landing-section-label">A BETTER CAMPUS EXPERIENCE</span><h2>Less uncertainty.<br /><span>More forward movement.</span></h2></motion.div><motion.p className="landing-intro-copy" initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={reveal}>When reporting an issue is simple and the process is visible, people can focus on what matters: making the campus better for everyone.</motion.p></section>

    <section className="landing-capabilities" aria-label="Campus Connect capabilities">{capabilities.map((item, index) => { const Icon = item.icon; return <motion.article className="landing-capability" key={item.number} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} variants={reveal} transition={{ delay: index * 0.07 }}><div className="capability-top"><span>{item.number} / 04</span><span className="capability-icon"><Icon size={19} strokeWidth={1.7} /></span></div><h3>{item.title}</h3><p>{item.description}</p><span className="capability-rule" /></motion.article> })}</section>

    <section className="landing-workflow" id="how-it-works"><div className="workflow-heading"><span className="landing-section-label">SIMPLE BY DESIGN</span><h2>A clearer journey,<br /><span>from start to finish.</span></h2><p>Keep the process understandable for the people raising concerns and the teams responding to them.</p><Link className="landing-text-cta" to="/login">Enter Campus Connect <ArrowUpRight size={16} /></Link></div><div className="workflow-steps">{steps.map(([number, title, description], index) => <motion.div className="workflow-step" key={number} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={reveal} transition={{ delay: index * 0.1 }}><div className="workflow-step-number">{number}</div><div className="workflow-step-copy"><h3>{title}</h3><p>{description}</p></div><Check className="workflow-step-check" size={17} /></motion.div>)}</div></section>

    <section className="landing-roles"><div><span className="landing-section-label">ONE SHARED WORKSPACE</span><h2>Different roles.<br /><span>One connected campus.</span></h2></div><div className="landing-role-list"><div><span className="role-icon"><GraduationCap size={18} /></span><span><strong>Students</strong><small>Raise concerns and follow progress.</small></span></div><div><span className="role-icon"><ClipboardCheck size={18} /></span><span><strong>Department heads</strong><small>Review and update assigned complaints.</small></span></div><div><span className="role-icon"><LockKeyhole size={18} /></span><span><strong>Administrators</strong><small>Oversee complaints, users, and departments.</small></span></div></div></section>

    <section className="landing-final-cta"><div className="final-cta-orb" /><span className="landing-section-label">MAKE YOUR VOICE PART OF THE CHANGE</span><h2>A better campus<br />starts with <span>a conversation.</span></h2><p>Bring your campus community into one clear, connected process.</p><Link to="/login" className="final-cta-button">Open Campus Connect <ArrowUpRight size={16} /></Link></section>

    <footer className="landing-footer"><a className="brand" href="#home"><span className="brand-mark"><span>c</span><i /></span><span className="brand-word">Campus<span className="brand-light">Connect</span></span></a><span>Built to make campus communication clearer.</span><Link to="/login">Sign in <ArrowUpRight size={13} /></Link><span className="landing-copyright">© {new Date().getFullYear()} Campus Connect</span></footer>
  </main>
}
