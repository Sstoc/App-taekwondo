import { useAppStore } from '../../store/useAppStore'
import { motion, AnimatePresence } from 'framer-motion'

const colors = {
  success: 'bg-emerald-500',
  error:   'bg-red-500',
  warning: 'bg-amber-500',
  info:    'bg-indigo-500',
}

const icons = {
  success: '✓',
  error:   '✕',
  warning: '⚠',
}

export default function Toast() {
  const { toast } = useAppStore()

  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          /* Fluent: entra desde abajo con spring, sale con aceleración */
          initial={{ opacity: 0, y: 48, scale: 0.92 }}
          animate={{ opacity: 1, y: 0,  scale: 1 }}
          exit={{
            opacity: 0,
            y: 32,
            scale: 0.94,
            transition: { duration: 0.167, ease: [0.7, 0, 1, 0.5] }, // fluent-accelerate
          }}
          transition={{
            type: 'spring',
            stiffness: 420,
            damping: 32,
            mass: 0.8,
          }}
          className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-[9999] px-6 py-3 rounded-2xl text-white font-semibold text-sm shadow-2xl flex items-center gap-2 ${colors[toast.type] || colors.info}`}
        >
          {icons[toast.type] && <span>{icons[toast.type]}</span>}
          {toast.msg}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
