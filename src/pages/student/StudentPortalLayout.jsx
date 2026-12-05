import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '../../lib/supabase'
import { useAppStore } from '../../store/useAppStore'
import {
  pageVariants,
  pageTransition,
  btnMotionProps,
  navPillSpring,
} from '../../utils/fluentMotion'

const NAV = [
  { to: '/portal/status',     icon: 'fa-house',          label: 'Mi estado' },
  { to: '/portal/payments',   icon: 'fa-receipt',        label: 'Mis pagos' },
  { to: '/portal/exam',       icon: 'fa-graduation-cap', label: 'Examen' },
  { to: '/portal/attendance', icon: 'fa-calendar-check', label: 'Asistencia' },
  { to: '/portal/schedule',   icon: 'fa-clock',          label: 'Horarios' },
]

export default function StudentPortalLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const { myStudent, showToast } = useAppStore()

  async function handleSignOut() {
    await supabase.auth.signOut()
    showToast('Sesión cerrada')
    navigate('/login')
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden"
         style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 40%, #0f172a 70%, #1a0a2e 100%)' }}>

      {/* Header — Mica/Acrylic: backdrop-blur solo en fixed elements */}
      <header className="portal-glass border-b px-5 py-4 flex items-center justify-between shrink-0 z-20"
              style={{ borderColor: 'rgba(255,255,255,0.07)' }}>
        <div className="flex items-center gap-3">
          <img src="/logo chang moo kwan.jpeg" alt="CMK"
            onError={e => { e.target.onerror=null; e.target.style.display='none' }}
            className="w-9 h-9 rounded-xl object-cover border border-white/20 shadow" />
          <div>
            <h1 className="text-sm font-extrabold text-white leading-tight">Chang Moo Kwan</h1>
            {myStudent && <p className="text-[11px] text-slate-400 font-medium truncate max-w-40">{myStudent.name}</p>}
          </div>
        </div>
        <motion.button
          onClick={handleSignOut}
          {...btnMotionProps}
          className="w-9 h-9 rounded-xl flex items-center justify-center transition-colors"
          style={{ background: 'rgba(255,255,255,0.08)' }}
          whileHover={{ background: 'rgba(255,255,255,0.15)' }}
        >
          <i className="fa-solid fa-right-from-bracket text-slate-400 text-sm" />
        </motion.button>
      </header>

      {/* Content — Fluent Entrance al cambiar tab */}
      <main className="flex-1 overflow-y-auto min-h-0 pb-24">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={pageTransition}
            className="min-h-full"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Nav flotante — Active Pill con layoutId y resorte fluido */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30">
        <nav className="flex items-center gap-1 px-3 py-2 rounded-2xl relative"
             style={{
               background: 'rgba(20, 30, 60, 0.65)',
               backdropFilter: 'blur(28px) saturate(180%)',
               border: '1px solid rgba(255,255,255,0.07)',
               boxShadow: '0 16px 48px rgba(0,0,0,0.40)',
             }}>
          {NAV.map(({ to, icon, label }) => {
            const isActive = location.pathname === to
            return (
              <NavLink key={to} to={to}
                className={`flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl relative transition-colors duration-150 ${
                  isActive ? 'text-white' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                {/* Pill animado que viaja entre ítems con resorte fluido */}
                {isActive && (
                  <motion.div
                    layoutId="portal-nav-pill"
                    className="absolute inset-0 rounded-xl"
                    style={{ background: 'rgba(99,102,241,0.25)' }}
                    transition={navPillSpring}
                  />
                )}
                <i className={`fa-solid ${icon} text-base relative z-10`} />
                <span className="text-[8px] font-bold uppercase tracking-wide relative z-10">{label}</span>
              </NavLink>
            )
          })}
          <motion.button
            onClick={handleSignOut}
            {...btnMotionProps}
            className="flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl text-slate-500 hover:text-red-400 transition-colors"
          >
            <i className="fa-solid fa-right-from-bracket text-base" />
            <span className="text-[8px] font-bold uppercase tracking-wide">Salir</span>
          </motion.button>
        </nav>
      </div>
    </div>
  )
}
