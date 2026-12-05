-- ==============================================================================
-- TAEKWONDO CHANG MOO KWAN - AGREGAR COLUMNAS NUEVAS SIN TOCAR TUS DATOS
-- ==============================================================================
-- Este script NO borra alumnos, NO borra pagos, NO borra asistencias ni tablas.
-- Únicamente AGREGA las columnas nuevas si todavía no existen.

-- 1. Agregar campos nuevos a la tabla de alumnos si faltan
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS dni TEXT;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS cuota_fija BOOLEAN DEFAULT FALSE;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS exam_paid BOOLEAN DEFAULT FALSE;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS exam_paid_amount NUMERIC DEFAULT 0;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS archived BOOLEAN DEFAULT FALSE;
-- Fase 2: Tutor / Grupo Familiar, Emergencia, Apto Físico, Último Examen y Matrícula Anual
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS guardian_name TEXT;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS guardian_phone TEXT;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS family_group_id TEXT;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS family_discount_pct NUMERIC DEFAULT 0;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS medical_cert_expiry DATE;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS last_exam_date DATE;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS annual_fee_year INT;
ALTER TABLE public.tkd_students ADD COLUMN IF NOT EXISTS annual_fee_amount NUMERIC DEFAULT 0;

-- 2. Agregar campos nuevos a la tabla de configuración si faltan
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS exam_tiers JSONB DEFAULT '{"amarillos": 12000, "azules": 15000, "rojos": 18000, "negros": 25000}'::jsonb;
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS schedules JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS debt_details JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS payment_history JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS price_tiers JSONB DEFAULT '{"tier1": 12500, "tier2": 15000, "tier3": 18000, "lastApplied": 1}'::jsonb;
-- Fase 3: columnas de configuración pura + tablas relacionales normalizadas
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS exam_requirements JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS admin_whatsapp TEXT;

-- 3. Tablas relacionales normalizadas (Fase 3)
-- Nota: para migración con detección automática de tipos de FK, RLS y backfill
-- desde tkd_settings, ejecutar supabase_phase3_migration.sql.
DO $$
DECLARE
    v_student_id_type TEXT;
    v_user_id_type TEXT;
BEGIN
    SELECT format_type(a.atttypid, a.atttypmod)
    INTO v_student_id_type
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'tkd_students' AND a.attname = 'id' AND a.attnum > 0 AND NOT a.attisdropped;
    v_student_id_type := COALESCE(v_student_id_type, 'TEXT');

    SELECT format_type(a.atttypid, a.atttypmod)
    INTO v_user_id_type
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'tkd_students' AND a.attname = 'user_id' AND a.attnum > 0 AND NOT a.attisdropped;
    v_user_id_type := COALESCE(v_user_id_type, 'UUID');

    EXECUTE format('CREATE TABLE IF NOT EXISTS public.tkd_payments (id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text, user_id %s NOT NULL, student_id %s REFERENCES public.tkd_students(id) ON DELETE SET NULL, student_name TEXT, receipt_number TEXT, amount NUMERIC NOT NULL DEFAULT 0, method TEXT NOT NULL DEFAULT ''efectivo'', concept TEXT, payment_type TEXT, months_covered JSONB DEFAULT ''[]''::jsonb, balance_after NUMERIC, status TEXT NOT NULL DEFAULT ''active'', voided_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())', v_user_id_type, v_student_id_type);
    EXECUTE format('CREATE TABLE IF NOT EXISTS public.tkd_attendance (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id %s NOT NULL, class_date DATE NOT NULL, student_id %s NOT NULL REFERENCES public.tkd_students(id) ON DELETE CASCADE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CONSTRAINT uq_tkd_attendance_user_date_student UNIQUE (user_id, class_date, student_id))', v_user_id_type, v_student_id_type);
    EXECUTE format('CREATE TABLE IF NOT EXISTS public.tkd_student_charges (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id %s NOT NULL, student_id %s NOT NULL REFERENCES public.tkd_students(id) ON DELETE CASCADE, month_key TEXT NOT NULL, label TEXT, amount NUMERIC NOT NULL DEFAULT 0, paid_amount NUMERIC NOT NULL DEFAULT 0, credit_applied NUMERIC NOT NULL DEFAULT 0, family_discount_pct NUMERIC NOT NULL DEFAULT 0, enrolled_this_month BOOLEAN NOT NULL DEFAULT FALSE, paid BOOLEAN NOT NULL DEFAULT FALSE, paid_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CONSTRAINT uq_tkd_student_charges_student_month UNIQUE (student_id, month_key))', v_user_id_type, v_student_id_type);
    EXECUTE format('CREATE TABLE IF NOT EXISTS public.tkd_graduations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), user_id %s NOT NULL, student_id %s NOT NULL REFERENCES public.tkd_students(id) ON DELETE CASCADE, from_rank TEXT NOT NULL, to_rank TEXT NOT NULL, exam_date DATE NOT NULL, fee_amount NUMERIC NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())', v_user_id_type, v_student_id_type);
END $$;

CREATE INDEX IF NOT EXISTS idx_tkd_payments_user_student ON public.tkd_payments (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_payments_user_created ON public.tkd_payments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tkd_attendance_user_student ON public.tkd_attendance (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_attendance_user_date ON public.tkd_attendance (user_id, class_date DESC);
CREATE INDEX IF NOT EXISTS idx_tkd_student_charges_user_student ON public.tkd_student_charges (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_student_charges_user_month ON public.tkd_student_charges (user_id, month_key);
CREATE INDEX IF NOT EXISTS idx_tkd_graduations_user_student ON public.tkd_graduations (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_graduations_user_date ON public.tkd_graduations (user_id, exam_date DESC);
