-- ==============================================================================
-- TAEKWONDO CHANG MOO KWAN - MIGRACIÓN FASE 3 (ESQUEMA RELACIONAL NORMALIZADO)
-- ==============================================================================
-- Script 100% idempotente y no destructivo:
-- 1) Crea las tablas relacionales tkd_payments, tkd_attendance,
--    tkd_student_charges y tkd_graduations detectando dinámicamente el tipo real
--    de tkd_students.id y tkd_students.user_id para garantizar claves foráneas
--    compatibles en cualquier despliegue existente.
-- 2) Agrega columnas de configuración pura faltantes en tkd_settings
--    (exam_requirements, admin_whatsapp) sin borrar payment_history,
--    debt_details ni history_data (se conservan como respaldo).
-- 3) Configura RLS estricto en las 4 tablas (instructor: acceso total a sus
--    registros; alumno vinculado: solo lectura de sus propios registros).
-- 4) Actualiza get_student_portal_settings() para leer de las tablas normalizadas
--    con fallback a columnas legacy si aún no hubiera registros migrados.
-- 5) Ejecuta un backfill idempotente desde tkd_settings hacia las 4 tablas.

-- ------------------------------------------------------------------------------
-- 1. Columnas de configuración pura en tkd_settings (se preservan las legacy)
-- ------------------------------------------------------------------------------
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS exam_requirements JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.tkd_settings ADD COLUMN IF NOT EXISTS admin_whatsapp TEXT;

-- ------------------------------------------------------------------------------
-- 2. Creación de las 4 tablas normalizadas con FKs e índices
-- ------------------------------------------------------------------------------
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
    WHERE n.nspname = 'public'
      AND c.relname = 'tkd_students'
      AND a.attname = 'id'
      AND a.attnum > 0
      AND NOT a.attisdropped;

    v_student_id_type := COALESCE(v_student_id_type, 'TEXT');

    SELECT format_type(a.atttypid, a.atttypmod)
    INTO v_user_id_type
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname = 'tkd_students'
      AND a.attname = 'user_id'
      AND a.attnum > 0
      AND NOT a.attisdropped;

    v_user_id_type := COALESCE(v_user_id_type, 'UUID');

    -- A) Pagos / Cobros (preserva historial contable con ON DELETE SET NULL)
    EXECUTE format($sql$
        CREATE TABLE IF NOT EXISTS public.tkd_payments (
            id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
            user_id %s NOT NULL,
            student_id %s REFERENCES public.tkd_students(id) ON DELETE SET NULL,
            student_name TEXT,
            receipt_number TEXT,
            amount NUMERIC NOT NULL DEFAULT 0,
            method TEXT NOT NULL DEFAULT 'efectivo',
            concept TEXT,
            payment_type TEXT,
            months_covered JSONB DEFAULT '[]'::jsonb,
            balance_after NUMERIC,
            status TEXT NOT NULL DEFAULT 'active',
            voided_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    $sql$, v_user_id_type, v_student_id_type);

    -- B) Asistencias (1 fila por alumno y fecha de clase)
    EXECUTE format($sql$
        CREATE TABLE IF NOT EXISTS public.tkd_attendance (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id %s NOT NULL,
            class_date DATE NOT NULL,
            student_id %s NOT NULL REFERENCES public.tkd_students(id) ON DELETE CASCADE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_tkd_attendance_user_date_student UNIQUE (user_id, class_date, student_id)
        )
    $sql$, v_user_id_type, v_student_id_type);

    -- C) Cargos mensuales / cuotas por alumno
    EXECUTE format($sql$
        CREATE TABLE IF NOT EXISTS public.tkd_student_charges (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id %s NOT NULL,
            student_id %s NOT NULL REFERENCES public.tkd_students(id) ON DELETE CASCADE,
            month_key TEXT NOT NULL,
            label TEXT,
            amount NUMERIC NOT NULL DEFAULT 0,
            paid_amount NUMERIC NOT NULL DEFAULT 0,
            credit_applied NUMERIC NOT NULL DEFAULT 0,
            family_discount_pct NUMERIC NOT NULL DEFAULT 0,
            enrolled_this_month BOOLEAN NOT NULL DEFAULT FALSE,
            paid BOOLEAN NOT NULL DEFAULT FALSE,
            paid_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_tkd_student_charges_student_month UNIQUE (student_id, month_key)
        )
    $sql$, v_user_id_type, v_student_id_type);

    -- D) Historial de graduaciones / exámenes aprobados
    EXECUTE format($sql$
        CREATE TABLE IF NOT EXISTS public.tkd_graduations (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id %s NOT NULL,
            student_id %s NOT NULL REFERENCES public.tkd_students(id) ON DELETE CASCADE,
            from_rank TEXT NOT NULL,
            to_rank TEXT NOT NULL,
            exam_date DATE NOT NULL,
            fee_amount NUMERIC NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    $sql$, v_user_id_type, v_student_id_type);
END $$;

-- Índices por (user_id, student_id) y por fechas
CREATE INDEX IF NOT EXISTS idx_tkd_payments_user_student ON public.tkd_payments (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_payments_user_created ON public.tkd_payments (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tkd_payments_status ON public.tkd_payments (user_id, status);

CREATE INDEX IF NOT EXISTS idx_tkd_attendance_user_student ON public.tkd_attendance (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_attendance_user_date ON public.tkd_attendance (user_id, class_date DESC);

CREATE INDEX IF NOT EXISTS idx_tkd_student_charges_user_student ON public.tkd_student_charges (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_student_charges_user_month ON public.tkd_student_charges (user_id, month_key);

CREATE INDEX IF NOT EXISTS idx_tkd_graduations_user_student ON public.tkd_graduations (user_id, student_id);
CREATE INDEX IF NOT EXISTS idx_tkd_graduations_user_date ON public.tkd_graduations (user_id, exam_date DESC);

-- ------------------------------------------------------------------------------
-- 3. RLS Estricto en las 4 tablas relacionales
-- ------------------------------------------------------------------------------
ALTER TABLE public.tkd_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tkd_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tkd_student_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tkd_graduations ENABLE ROW LEVEL SECURITY;

-- Limpiar políticas previas si se re-ejecuta el script
DROP POLICY IF EXISTS "Admin Full Access Payments" ON public.tkd_payments;
DROP POLICY IF EXISTS "Student Self Read Payments" ON public.tkd_payments;
DROP POLICY IF EXISTS "Admin Full Access Attendance" ON public.tkd_attendance;
DROP POLICY IF EXISTS "Student Self Read Attendance" ON public.tkd_attendance;
DROP POLICY IF EXISTS "Admin Full Access Charges" ON public.tkd_student_charges;
DROP POLICY IF EXISTS "Student Self Read Charges" ON public.tkd_student_charges;
DROP POLICY IF EXISTS "Admin Full Access Graduations" ON public.tkd_graduations;
DROP POLICY IF EXISTS "Student Self Read Graduations" ON public.tkd_graduations;

-- A) tkd_payments
CREATE POLICY "Admin Full Access Payments"
ON public.tkd_payments
FOR ALL
TO authenticated
USING (auth.uid() = user_id OR public.is_tkd_admin())
WITH CHECK (auth.uid() = user_id OR public.is_tkd_admin());

CREATE POLICY "Student Self Read Payments"
ON public.tkd_payments
FOR SELECT
TO authenticated
USING (
    student_id IS NOT NULL
    AND student_id::text = (
        SELECT p.student_id::text
        FROM public.profiles p
        WHERE p.id = auth.uid()
        LIMIT 1
    )
);

-- B) tkd_attendance
CREATE POLICY "Admin Full Access Attendance"
ON public.tkd_attendance
FOR ALL
TO authenticated
USING (auth.uid() = user_id OR public.is_tkd_admin())
WITH CHECK (auth.uid() = user_id OR public.is_tkd_admin());

CREATE POLICY "Student Self Read Attendance"
ON public.tkd_attendance
FOR SELECT
TO authenticated
USING (
    student_id::text = (
        SELECT p.student_id::text
        FROM public.profiles p
        WHERE p.id = auth.uid()
        LIMIT 1
    )
);

-- C) tkd_student_charges
CREATE POLICY "Admin Full Access Charges"
ON public.tkd_student_charges
FOR ALL
TO authenticated
USING (auth.uid() = user_id OR public.is_tkd_admin())
WITH CHECK (auth.uid() = user_id OR public.is_tkd_admin());

CREATE POLICY "Student Self Read Charges"
ON public.tkd_student_charges
FOR SELECT
TO authenticated
USING (
    student_id::text = (
        SELECT p.student_id::text
        FROM public.profiles p
        WHERE p.id = auth.uid()
        LIMIT 1
    )
);

-- D) tkd_graduations
CREATE POLICY "Admin Full Access Graduations"
ON public.tkd_graduations
FOR ALL
TO authenticated
USING (auth.uid() = user_id OR public.is_tkd_admin())
WITH CHECK (auth.uid() = user_id OR public.is_tkd_admin());

CREATE POLICY "Student Self Read Graduations"
ON public.tkd_graduations
FOR SELECT
TO authenticated
USING (
    student_id::text = (
        SELECT p.student_id::text
        FROM public.profiles p
        WHERE p.id = auth.uid()
        LIMIT 1
    )
);

-- ------------------------------------------------------------------------------
-- 4. RPC actualizada del Portal de Alumno (lee de tablas normalizadas)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_student_portal_settings()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_student_id TEXT;
    v_student_name TEXT;
    v_settings RECORD;
    v_meta JSONB;
    v_debt_map JSONB;
    v_student_debt JSONB;
    v_rel_charges JSONB;
    v_rel_attendance JSONB;
    v_rel_payments JSONB;
    v_rel_graduations JSONB;
    v_legacy_history JSONB;
    v_result JSONB;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'No autenticado';
    END IF;

    SELECT p.student_id::text, s.name
    INTO v_student_id, v_student_name
    FROM public.profiles p
    LEFT JOIN public.tkd_students s ON s.id::text = p.student_id::text
    WHERE p.id = auth.uid()
    LIMIT 1;

    SELECT *
    INTO v_settings
    FROM public.tkd_settings
    ORDER BY COALESCE(updated_at, created_at) DESC NULLS LAST
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN '{}'::jsonb;
    END IF;

    v_meta := CASE
        WHEN jsonb_typeof(v_settings.history_data) = 'array' AND jsonb_array_length(v_settings.history_data) > 0
        THEN COALESCE(v_settings.history_data -> 0 -> '_cmk_meta', '{}'::jsonb)
        ELSE '{}'::jsonb
    END;

    -- 1. Cargos del alumno desde tkd_student_charges (con fallback a debt_details legacy)
    IF v_student_id IS NOT NULL THEN
        SELECT jsonb_agg(
            jsonb_build_object(
                'month', c.month_key,
                'label', c.label,
                'amount', c.amount,
                'paidAmount', c.paid_amount,
                'creditApplied', c.credit_applied,
                'familyDiscountPct', c.family_discount_pct,
                'enrolledThisMonth', c.enrolled_this_month,
                'paid', c.paid,
                'paidAt', c.paid_at
            )
            ORDER BY c.month_key ASC
        )
        INTO v_rel_charges
        FROM public.tkd_student_charges c
        WHERE c.student_id::text = v_student_id;
    END IF;

    IF v_student_id IS NOT NULL AND v_rel_charges IS NOT NULL THEN
        v_student_debt := jsonb_build_object(v_student_id, v_rel_charges);
    ELSE
        v_debt_map := COALESCE(v_meta -> 'debt_details', '{}'::jsonb) || COALESCE(v_settings.debt_details, '{}'::jsonb);
        v_student_debt := CASE
            WHEN v_student_id IS NOT NULL AND v_debt_map ? v_student_id
            THEN jsonb_build_object(v_student_id, v_debt_map -> v_student_id)
            ELSE '{}'::jsonb
        END;
    END IF;

    -- 2. Asistencias del alumno desde tkd_attendance
    IF v_student_id IS NOT NULL THEN
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'class_date', to_char(a.class_date, 'YYYY-MM-DD'),
                    'student_id', a.student_id::text
                )
                ORDER BY a.class_date DESC
            ),
            '[]'::jsonb
        )
        INTO v_rel_attendance
        FROM public.tkd_attendance a
        WHERE a.student_id::text = v_student_id;

        -- 3. Pagos propios del alumno desde tkd_payments
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', pay.id,
                    'student_id', pay.student_id::text,
                    'student_name', pay.student_name,
                    'receipt_number', pay.receipt_number,
                    'amount', pay.amount,
                    'method', pay.method,
                    'concept', pay.concept,
                    'payment_type', pay.payment_type,
                    'months_covered', pay.months_covered,
                    'balance_after', pay.balance_after,
                    'status', pay.status,
                    'voided_at', pay.voided_at,
                    'created_at', pay.created_at
                )
                ORDER BY pay.created_at DESC
            ),
            '[]'::jsonb
        )
        INTO v_rel_payments
        FROM public.tkd_payments pay
        WHERE pay.student_id::text = v_student_id;

        -- 4. Graduaciones propias desde tkd_graduations
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'id', g.id,
                    'student_id', g.student_id::text,
                    'from_rank', g.from_rank,
                    'to_rank', g.to_rank,
                    'exam_date', to_char(g.exam_date, 'YYYY-MM-DD'),
                    'fee_amount', g.fee_amount,
                    'created_at', g.created_at
                )
                ORDER BY g.exam_date DESC
            ),
            '[]'::jsonb
        )
        INTO v_rel_graduations
        FROM public.tkd_graduations g
        WHERE g.student_id::text = v_student_id;
    ELSE
        v_rel_attendance := '[]'::jsonb;
        v_rel_payments := '[]'::jsonb;
        v_rel_graduations := '[]'::jsonb;
    END IF;

    -- Fallback de historial de asistencias solo si aún no hay registros en tkd_attendance
    IF jsonb_array_length(COALESCE(v_rel_attendance, '[]'::jsonb)) = 0 THEN
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    'name', m ->> 'name',
                    'classes', COALESCE(
                        (
                            SELECT jsonb_agg(
                                jsonb_build_object(
                                    'id', c ->> 'id',
                                    'date', c ->> 'date',
                                    'dayOfWeek', c ->> 'dayOfWeek'
                                )
                            )
                            FROM jsonb_array_elements(COALESCE(m -> 'classes', '[]'::jsonb)) c
                            WHERE v_student_id IS NOT NULL AND (
                                (jsonb_typeof(c -> 'attendeeIds') = 'array' AND (c -> 'attendeeIds') ? v_student_id)
                                OR (
                                    v_student_name IS NOT NULL
                                    AND jsonb_typeof(c -> 'attendees') = 'array'
                                    AND EXISTS (
                                        SELECT 1
                                        FROM jsonb_array_elements_text(c -> 'attendees') att(val)
                                        WHERE lower(trim(att.val)) = lower(trim(v_student_name))
                                    )
                                )
                            )
                        ),
                        '[]'::jsonb
                    )
                )
            ),
            '[]'::jsonb
        )
        INTO v_legacy_history
        FROM jsonb_array_elements(COALESCE(v_settings.history_data, '[]'::jsonb)) m;
    ELSE
        v_legacy_history := '[]'::jsonb;
    END IF;

    v_result := jsonb_build_object(
        'price_tiers', COALESCE(v_settings.price_tiers, v_meta -> 'price_tiers'),
        'exam_tiers', COALESCE(v_settings.exam_tiers, v_meta -> 'exam_tiers'),
        'exam_requirements', COALESCE(
            NULLIF(v_settings.exam_requirements, '{}'::jsonb),
            v_meta -> 'exam_requirements',
            '{}'::jsonb
        ),
        'schedules', COALESCE(v_settings.schedules, v_meta -> 'schedules', '[]'::jsonb),
        'admin_whatsapp', v_settings.admin_whatsapp,
        'debt_details', v_student_debt,
        'attendance_rows', COALESCE(v_rel_attendance, '[]'::jsonb),
        'payments', COALESCE(v_rel_payments, '[]'::jsonb),
        'graduations', COALESCE(v_rel_graduations, '[]'::jsonb),
        'history_data', COALESCE(v_legacy_history, '[]'::jsonb)
    );

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_portal_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_portal_settings() TO authenticated;

-- ------------------------------------------------------------------------------
-- 5. Backfill idempotente desde tkd_settings (sin borrar columnas legacy)
-- ------------------------------------------------------------------------------
DO $$
DECLARE
    r_set RECORD;
    v_meta JSONB;
    v_payments JSONB;
    v_debts JSONB;
    v_history JSONB;
    v_tx JSONB;
    v_tx_id TEXT;
    v_matched_student_id TEXT;
    v_created_at TIMESTAMPTZ;
    v_voided_at TIMESTAMPTZ;
    v_kv RECORD;
    v_charge JSONB;
    v_month JSONB;
    v_class JSONB;
    v_class_iso TEXT;
    v_att_id TEXT;
    v_att_name TEXT;
    v_st RECORD;
BEGIN
    -- 5.0 Copiar exam_requirements desde _cmk_meta a columna dedicada si está vacía
    UPDATE public.tkd_settings
    SET exam_requirements = history_data -> 0 -> '_cmk_meta' -> 'exam_requirements'
    WHERE (exam_requirements IS NULL OR exam_requirements = '{}'::jsonb)
      AND jsonb_typeof(history_data) = 'array'
      AND jsonb_array_length(history_data) > 0
      AND history_data -> 0 -> '_cmk_meta' ? 'exam_requirements';

    FOR r_set IN
        SELECT *
        FROM public.tkd_settings
        WHERE user_id IS NOT NULL
    LOOP
        v_meta := CASE
            WHEN jsonb_typeof(r_set.history_data) = 'array' AND jsonb_array_length(r_set.history_data) > 0
            THEN COALESCE(r_set.history_data -> 0 -> '_cmk_meta', '{}'::jsonb)
            ELSE '{}'::jsonb
        END;

        -- 5.1 Backfill tkd_payments desde payment_history
        v_payments := CASE
            WHEN jsonb_typeof(r_set.payment_history) = 'array' AND jsonb_array_length(r_set.payment_history) > 0
            THEN r_set.payment_history
            WHEN jsonb_typeof(v_meta -> 'payment_history') = 'array'
            THEN v_meta -> 'payment_history'
            ELSE '[]'::jsonb
        END;

        FOR v_tx IN SELECT value FROM jsonb_array_elements(v_payments)
        LOOP
            IF jsonb_typeof(v_tx) <> 'object' THEN
                CONTINUE;
            END IF;

            v_tx_id := COALESCE(
                NULLIF(trim(COALESCE(v_tx ->> 'id', '')), ''),
                'legacy-' || COALESCE(v_tx ->> 'timestamp', md5(v_tx::text))
            );

            v_matched_student_id := NULL;
            IF NULLIF(trim(COALESCE(v_tx ->> 'studentId', '')), '') IS NOT NULL THEN
                SELECT st.id::text
                INTO v_matched_student_id
                FROM public.tkd_students st
                WHERE st.id::text = trim(v_tx ->> 'studentId')
                LIMIT 1;
            END IF;

            IF v_matched_student_id IS NULL AND NULLIF(trim(COALESCE(v_tx ->> 'studentName', '')), '') IS NOT NULL THEN
                SELECT st.id::text
                INTO v_matched_student_id
                FROM public.tkd_students st
                WHERE st.user_id = r_set.user_id
                  AND lower(trim(st.name)) = lower(trim(v_tx ->> 'studentName'))
                LIMIT 1;
            END IF;

            v_created_at := CASE
                WHEN (v_tx ->> 'timestamp') ~ '^\d+$'
                THEN to_timestamp(((v_tx ->> 'timestamp')::numeric) / 1000.0)
                ELSE NOW()
            END;

            v_voided_at := CASE
                WHEN COALESCE((v_tx ->> 'voided')::boolean, FALSE) AND (v_tx ->> 'voidedTimestamp') ~ '^\d+$'
                THEN to_timestamp(((v_tx ->> 'voidedTimestamp')::numeric) / 1000.0)
                WHEN COALESCE((v_tx ->> 'voided')::boolean, FALSE)
                THEN v_created_at
                ELSE NULL
            END;

            INSERT INTO public.tkd_payments (
                id,
                user_id,
                student_id,
                student_name,
                receipt_number,
                amount,
                method,
                concept,
                payment_type,
                months_covered,
                balance_after,
                status,
                voided_at,
                created_at
            )
            SELECT
                v_tx_id,
                r_set.user_id,
                st.id,
                COALESCE(NULLIF(trim(COALESCE(v_tx ->> 'studentName', '')), ''), st.name),
                COALESCE(NULLIF(trim(COALESCE(v_tx ->> 'receiptNumber', '')), ''), upper(right(v_tx_id, 6))),
                CASE WHEN (v_tx ->> 'amount') ~ '^-?\d+(\.\d+)?$' THEN (v_tx ->> 'amount')::numeric ELSE 0 END,
                COALESCE(NULLIF(trim(COALESCE(v_tx ->> 'method', '')), ''), 'efectivo'),
                COALESCE(NULLIF(v_tx ->> 'concept', ''), NULLIF(v_tx ->> 'type', ''), 'Cuota Mensual'),
                COALESCE(NULLIF(v_tx ->> 'type', ''), 'Cuota Mensual'),
                CASE
                    WHEN jsonb_typeof(v_tx -> 'affectedMonthKeys') = 'array' THEN v_tx -> 'affectedMonthKeys'
                    ELSE '[]'::jsonb
                END,
                CASE
                    WHEN (v_tx ->> 'balanceAfter') ~ '^-?\d+(\.\d+)?$' THEN (v_tx ->> 'balanceAfter')::numeric
                    ELSE NULL
                END,
                CASE WHEN COALESCE((v_tx ->> 'voided')::boolean, FALSE) THEN 'voided' ELSE 'active' END,
                v_voided_at,
                v_created_at
            FROM (SELECT 1) AS dummy
            LEFT JOIN public.tkd_students st ON st.id::text = v_matched_student_id
            ON CONFLICT (id) DO NOTHING;
        END LOOP;

        -- 5.2 Backfill tkd_student_charges desde debt_details
        v_debts := COALESCE(v_meta -> 'debt_details', '{}'::jsonb) || COALESCE(r_set.debt_details, '{}'::jsonb);

        IF jsonb_typeof(v_debts) = 'object' THEN
            FOR v_kv IN SELECT key, value FROM jsonb_each(v_debts)
            LOOP
                IF jsonb_typeof(v_kv.value) <> 'array' THEN
                    CONTINUE;
                END IF;

                FOR v_charge IN SELECT value FROM jsonb_array_elements(v_kv.value)
                LOOP
                    IF jsonb_typeof(v_charge) <> 'object' THEN
                        CONTINUE;
                    END IF;
                    IF COALESCE(v_charge ->> 'month', '') !~ '^\d{4}-\d{2}$' THEN
                        CONTINUE;
                    END IF;

                    INSERT INTO public.tkd_student_charges (
                        user_id,
                        student_id,
                        month_key,
                        label,
                        amount,
                        paid_amount,
                        credit_applied,
                        family_discount_pct,
                        enrolled_this_month,
                        paid,
                        paid_at
                    )
                    SELECT
                        r_set.user_id,
                        st.id,
                        v_charge ->> 'month',
                        COALESCE(NULLIF(v_charge ->> 'label', ''), v_charge ->> 'month'),
                        CASE WHEN (v_charge ->> 'amount') ~ '^-?\d+(\.\d+)?$' THEN (v_charge ->> 'amount')::numeric ELSE 0 END,
                        CASE WHEN (v_charge ->> 'paidAmount') ~ '^-?\d+(\.\d+)?$' THEN (v_charge ->> 'paidAmount')::numeric ELSE 0 END,
                        CASE WHEN (v_charge ->> 'creditApplied') ~ '^-?\d+(\.\d+)?$' THEN (v_charge ->> 'creditApplied')::numeric ELSE 0 END,
                        CASE WHEN (v_charge ->> 'familyDiscountPct') ~ '^-?\d+(\.\d+)?$' THEN (v_charge ->> 'familyDiscountPct')::numeric ELSE 0 END,
                        COALESCE((v_charge ->> 'enrolledThisMonth')::boolean, FALSE),
                        COALESCE((v_charge ->> 'paid')::boolean, FALSE),
                        CASE WHEN COALESCE((v_charge ->> 'paid')::boolean, FALSE) THEN NOW() ELSE NULL END
                    FROM public.tkd_students st
                    WHERE st.id::text = v_kv.key
                    ON CONFLICT (student_id, month_key) DO NOTHING;
                END LOOP;
            END LOOP;
        END IF;

        -- 5.3 Backfill tkd_attendance desde history_data
        v_history := CASE
            WHEN jsonb_typeof(r_set.history_data) = 'array' THEN r_set.history_data
            ELSE '[]'::jsonb
        END;

        FOR v_month IN SELECT value FROM jsonb_array_elements(v_history)
        LOOP
            IF jsonb_typeof(v_month -> 'classes') <> 'array' THEN
                CONTINUE;
            END IF;

            FOR v_class IN SELECT value FROM jsonb_array_elements(v_month -> 'classes')
            LOOP
                v_class_iso := trim(COALESCE(v_class ->> 'id', ''));
                IF v_class_iso !~ '^\d{4}-\d{2}-\d{2}$' THEN
                    CONTINUE;
                END IF;

                -- Por attendeeIds (preferido)
                IF jsonb_typeof(v_class -> 'attendeeIds') = 'array' AND jsonb_array_length(v_class -> 'attendeeIds') > 0 THEN
                    FOR v_att_id IN SELECT value FROM jsonb_array_elements_text(v_class -> 'attendeeIds')
                    LOOP
                        INSERT INTO public.tkd_attendance (user_id, class_date, student_id)
                        SELECT r_set.user_id, v_class_iso::date, st.id
                        FROM public.tkd_students st
                        WHERE st.id::text = trim(v_att_id)
                        ON CONFLICT (user_id, class_date, student_id) DO NOTHING;
                    END LOOP;
                -- Fallback por nombres si la clase antigua no tenía attendeeIds
                ELSIF jsonb_typeof(v_class -> 'attendees') = 'array' THEN
                    FOR v_att_name IN SELECT value FROM jsonb_array_elements_text(v_class -> 'attendees')
                    LOOP
                        INSERT INTO public.tkd_attendance (user_id, class_date, student_id)
                        SELECT r_set.user_id, v_class_iso::date, st.id
                        FROM public.tkd_students st
                        WHERE st.user_id = r_set.user_id
                          AND lower(trim(st.name)) = lower(trim(v_att_name))
                        LIMIT 1
                        ON CONFLICT (user_id, class_date, student_id) DO NOTHING;
                    END LOOP;
                END IF;
            END LOOP;
        END LOOP;
    END LOOP;

    -- 5.4 Backfill inicial de tkd_graduations desde tkd_students.last_exam_date
    FOR v_st IN
        SELECT id, user_id, rank, last_exam_date
        FROM public.tkd_students
        WHERE last_exam_date IS NOT NULL
          AND user_id IS NOT NULL
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM public.tkd_graduations g
            WHERE g.student_id = v_st.id
              AND g.exam_date = v_st.last_exam_date
        ) THEN
            INSERT INTO public.tkd_graduations (user_id, student_id, from_rank, to_rank, exam_date, fee_amount)
            VALUES (v_st.user_id, v_st.id, 'Grado anterior', COALESCE(v_st.rank, 'Blanco'), v_st.last_exam_date, 0);
        END IF;
    END LOOP;
END $$;
