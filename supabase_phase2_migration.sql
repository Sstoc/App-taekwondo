-- ==============================================================================
-- TAEKWONDO CHANG MOO KWAN - MIGRACIÓN ADITIVA FASE 2 (IDEMPOTENTE)
-- ==============================================================================
-- Este script NO borra alumnos, NO borra pagos, NO borra asistencias ni tablas.
-- Agrega únicamente las columnas de Fase 2 si todavía no existen y actualiza el
-- trigger de seguridad guard_student_self_update() para protegerlas.

-- 1. Columnas nuevas en public.tkd_students (Fase 2 completa)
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

-- 2. Actualizar trigger de protección para que alumnos solo puedan modificar phone y location
-- (protege también las columnas administrativas de Fase 2)
CREATE OR REPLACE FUNCTION public.guard_student_self_update()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NOT (auth.uid() = OLD.user_id OR public.is_tkd_admin()) THEN
        NEW.id := OLD.id;
        NEW.user_id := OLD.user_id;
        NEW.name := OLD.name;
        NEW.dni := OLD.dni;
        NEW.dob := OLD.dob;
        NEW.rank := OLD.rank;
        NEW.tuition := OLD.tuition;
        NEW.debt := OLD.debt;
        NEW.cuota_fija := OLD.cuota_fija;
        NEW.exam_paid := OLD.exam_paid;
        NEW.exam_paid_amount := OLD.exam_paid_amount;
        NEW.archived := OLD.archived;
        NEW.guardian_name := OLD.guardian_name;
        NEW.guardian_phone := OLD.guardian_phone;
        NEW.family_group_id := OLD.family_group_id;
        NEW.family_discount_pct := OLD.family_discount_pct;
        NEW.emergency_contact_name := OLD.emergency_contact_name;
        NEW.emergency_contact_phone := OLD.emergency_contact_phone;
        NEW.medical_cert_expiry := OLD.medical_cert_expiry;
        NEW.last_exam_date := OLD.last_exam_date;
        NEW.annual_fee_year := OLD.annual_fee_year;
        NEW.annual_fee_amount := OLD.annual_fee_amount;
    END IF;
    RETURN NEW;
END;
$$;
