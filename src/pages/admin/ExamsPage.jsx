import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { supabase } from '../../lib/supabase'
import { useAppStore } from '../../store/useAppStore'
import {
  listContainerVariants,
  listItemVariants,
  listItemTransition,
  btnMotionProps,
  cardMotionProps,
  gridContainerVariants,
  gridItemVariants,
  gridItemTransition,
} from '../../utils/fluentMotion'

export default function ExamsPage() {
  const [students, setStudents] = useState([])
  const [examDate, setExamDate] = useState('')
  const [examAmount, setExamAmount] = useState(15000)
  const [saving, setSaving] = useState(false)
  const { showToast } = useAppStore()

  useEffect(() => { load() }, [])

  async function load() {
    const { data } = await supabase.from('tkd_students').select('*').eq('archived', false).order('name')
    setStudents(data || [])
  }

  async function setExamForAll() {
    if (!examDate) return showToast('Ingresá una fecha de examen', 'warning')
    setSaving(true)
    try {
      const { error } = await supabase.from('tkd_students')
        .update({ exam_date: examDate, exam_amount: examAmount, exam_paid: false })
        .eq('archived', false)
      if (error) throw error
      showToast('Examen cargado para todos los alumnos')
      await load()
    } catch (err) {
      showToast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function toggleExamPaid(st) {
    const newVal = !st.exam_paid
    await supabase.from('tkd_students').update({ exam_paid: newVal }).eq('id', st.id)
    if (newVal) {
      await supabase.from('payments').insert({ student_id: st.id, amount: st.exam_amount || examAmount, type: 'examen', paid_at: new Date().toISOString() })
      showToast(`Examen de ${st.name} marcado como pagado`)
    }
    await load()
  }

  const withExam = students.filter(s => s.exam_date)
  const paidCount = withExam.filter(s => s.exam_paid).length

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.1, 0.9, 0.2, 1] }}
        className="mb-6"
      >
        <h2 className="text-2xl font-extrabold text-slate-900">Examen / Grading</h2>
        <p className="text-slate-500 text-sm">Gestión de exámenes de grado</p>
      </motion.div>

      {/* Setup card — spring elevation */}
      <motion.div
        {...cardMotionProps}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.1, 0.9, 0.2, 1] }}
        className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 mb-5 card-item"
      >
        <h3 className="font-bold text-slate-800 mb-4">Configurar próximo examen</h3>
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Fecha</label>
            <input type="date" value={examDate} onChange={e => setExamDate(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-1">Monto ($)</label>
            <input type="number" value={examAmount} onChange={e => setExamAmount(+e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>
        </div>
        <motion.button
          onClick={setExamForAll}
          disabled={saving}
          {...btnMotionProps}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl shadow-lg shadow-indigo-200 transition-colors"
        >
          {saving ? <i className="fa-solid fa-spinner fa-spin" /> : 'Cargar examen a todos los alumnos'}
        </motion.button>
      </motion.div>

      {/* Summary — grid stagger */}
      {withExam.length > 0 && (
        <motion.div
          className="grid grid-cols-3 gap-3 mb-4"
          variants={gridContainerVariants}
          initial="initial"
          animate="animate"
        >
          {[
            { bg: 'bg-indigo-50', val: withExam.length, label: 'Con examen', textColor: 'text-indigo-700', subColor: 'text-indigo-500' },
            { bg: 'bg-emerald-50', val: paidCount, label: 'Pagaron', textColor: 'text-emerald-700', subColor: 'text-emerald-500' },
            { bg: 'bg-amber-50', val: withExam.length - paidCount, label: 'Pendientes', textColor: 'text-amber-700', subColor: 'text-amber-500' },
          ].map(({ bg, val, label, textColor, subColor }) => (
            <motion.div key={label} variants={gridItemVariants} transition={gridItemTransition}
              className={`${bg} rounded-xl p-3 text-center`}>
              <p className={`text-2xl font-extrabold ${textColor}`}>{val}</p>
              <p className={`text-xs font-bold ${subColor}`}>{label}</p>
            </motion.div>
          ))}
        </motion.div>
      )}

      {/* Student list — stagger */}
      <motion.div
        className="space-y-2"
        variants={listContainerVariants}
        initial="initial"
        animate="animate"
      >
        {students.map((st) => (
          <motion.div
            key={st.id}
            variants={listItemVariants}
            transition={listItemTransition}
            layout
            className="bg-white rounded-2xl border border-slate-100 p-4 flex items-center gap-3 shadow-sm card-item"
          >
            <div className="flex-1 min-w-0">
              <p className="font-bold text-slate-900 text-sm">{st.name}</p>
              <p className="text-xs text-slate-500">{st.rank} · {st.exam_date ? new Date(st.exam_date+'T12:00:00').toLocaleDateString('es-AR') : 'Sin examen'}</p>
            </div>
            {st.exam_date && (
              <motion.button
                onClick={() => toggleExamPaid(st)}
                {...btnMotionProps}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  st.exam_paid
                    ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                    : 'bg-amber-100 text-amber-700 hover:bg-amber-200'
                }`}
              >
                <i className={`fa-solid ${st.exam_paid ? 'fa-check' : 'fa-clock'}`} />
                {st.exam_paid ? 'Pagó' : 'Pendiente'}
              </motion.button>
            )}
          </motion.div>
        ))}
      </motion.div>
    </div>
  )
}
