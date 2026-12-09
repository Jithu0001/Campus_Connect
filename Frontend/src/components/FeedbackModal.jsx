import { AnimatePresence, motion } from 'motion/react'
import { Check, X, AlertTriangle } from 'lucide-react'

export function FeedbackModal({ open, title = 'All done!', message, onClose, kind = 'success', children }) {
  return <AnimatePresence>
    {open && <motion.div className="cc-modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <motion.section className="cc-modal" role="dialog" aria-modal="true" aria-labelledby="cc-modal-title" initial={{ opacity: 0, y: 22, scale: .94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: .97 }} transition={{ type: 'spring', stiffness: 320, damping: 25 }}>
        <button className="cc-modal-close" onClick={onClose} aria-label="Close"><X size={17}/></button>
        <div className={`cc-modal-symbol ${kind}`}>
          {kind === 'confirm' ? <AlertTriangle size={29}/> : <motion.span initial={{ scale: 0, rotate: -35 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 13, delay: .12 }}><Check size={31} strokeWidth={3}/></motion.span>}
          {kind === 'success' && <motion.i className="cc-success-ring" initial={{ scale: .55, opacity: .8 }} animate={{ scale: 1.5, opacity: 0 }} transition={{ duration: .7, delay: .15 }}/>}
        </div>
        <h2 id="cc-modal-title">{title}</h2>
        {message && <p>{message}</p>}
        {children}
      </motion.section>
    </motion.div>}
  </AnimatePresence>
}
