import { useState } from 'react'
import { motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAppStore } from '../../store/useAppStore'
import { btnMotionProps, drillInVariants, drillInTransition } from '../../utils/fluentMotion'

export default function LoginOverlay() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { setUser, setProfile } = useAppStore()
  const navigate = useNavigate()

  async function handleLogin() {
    setError('')
    setLoading(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      setUser(data.user)

      let currentRole = 'alumno'
      try {
        const { data: profile } = await supabase
          .from('profiles').select('*').eq('id', data.user.id).maybeSingle()

        if (email === 'aandres.moreno3@gmail.com' || profile?.role === 'admin') {
          currentRole = 'admin'
          if (!profile || profile.role !== 'admin') {
            await supabase.from('profiles').upsert({ id: data.user.id, role: 'admin' })
          }
        } else if (!profile) {
          await supabase.from('profiles').upsert({ id: data.user.id, role: 'alumno' })
        } else {
          currentRole = profile.role || 'alumno'
        }

        setProfile({ id: data.user.id, role: currentRole, ...(profile || {}) })
      } catch (err) {
        if (email === 'aandres.moreno3@gmail.com') currentRole = 'admin'
        setProfile({ id: data.user.id, role: currentRole })
      }

      if (currentRole === 'admin') {
        navigate('/admin/dashboard', { replace: true })
      } else {
        navigate('/portal/status', { replace: true })
      }
    } catch (err) {
      const msgs = {
        'Invalid login credentials': 'Email o contraseña incorrectos.',
        'Email not confirmed': 'Confirma tu email antes de entrar.',
        'User already registered': 'Ya existe una cuenta con ese email.',
      }
      setError(msgs[err.message] || err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleRegister() {
    setError('')
    setLoading(true)
    try {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      setError('')
      alert('Cuenta creada. Revisa tu email para confirmarla.')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    /* Overlay — backdrop-blur intacto */
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4"
         style={{ background: 'rgba(2,6,23,0.80)', backdropFilter: 'blur(8px)' }}>

      {/* Drill-In con física de resortes WinUI 3 */}
      <motion.div
        variants={drillInVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        transition={drillInTransition}
        className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-8 bg-slate-900 text-white text-center">
          <img
            src="/logo chang moo kwan.jpeg"
            alt="Chang Moo Kwan"
            onError={e => {
              e.target.onerror = null
              e.target.src = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Crect width='96' height='96' rx='18' fill='%230f172a'/%3E%3Ctext x='48' y='40' font-size='14' text-anchor='middle' fill='%23ffffff' font-family='Arial'%3ECMK%3C/text%3E%3Ctext x='48' y='62' font-size='10' text-anchor='middle' fill='%23cbd5e1' font-family='Arial'%3ETaekwondo%3C/text%3E%3C/svg%3E"
            }}
            className="w-24 h-24 rounded-2xl mx-auto object-cover shadow-lg mb-4 border border-white/20"
          />
          <h2 className="text-2xl font-extrabold">Taekwondo</h2>
          <p className="text-sm text-slate-300 mt-1">CHANG MOO KWAN</p>
        </div>

        {/* Body */}
        <div className="p-8 space-y-5">
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block ml-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleLogin()}
              className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium text-slate-700"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-1 block ml-1">Contraseña</label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                className="w-full p-4 pr-24 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none font-medium text-slate-700"
              />
              <motion.button
                type="button"
                onClick={() => setShowPass(!showPass)}
                {...btnMotionProps}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-600 bg-slate-200 hover:bg-slate-300 px-3 py-1.5 rounded-lg transition-colors"
              >
                {showPass ? 'Ocultar' : 'Ver'}
              </motion.button>
            </div>
          </div>

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.1, 0.9, 0.2, 1] }}
              className="text-sm font-bold text-red-500 text-center bg-red-50 border border-red-200 py-3 px-2 rounded-xl"
            >
              {error}
            </motion.p>
          )}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <motion.button
              onClick={handleLogin}
              disabled={loading}
              {...btnMotionProps}
              className="py-4 rounded-xl bg-slate-900 text-white font-bold disabled:opacity-50 hover:bg-slate-800 transition-colors"
            >
              {loading ? <i className="fa-solid fa-spinner fa-spin" /> : 'Entrar'}
            </motion.button>
            <motion.button
              onClick={handleRegister}
              disabled={loading}
              {...btnMotionProps}
              className="py-4 rounded-xl bg-indigo-600 text-white font-bold disabled:opacity-50 hover:bg-indigo-700 transition-colors"
            >
              Crear cuenta
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
