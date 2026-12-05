-- ==============================================================================
-- TAEKWONDO CHANG MOO KWAN - SEGURIDAD Y PROTECCIÓN DE DATOS (RLS ESTRICTO)
-- ==============================================================================
-- Solo el administrador autenticado tiene acceso completo a nómina, pagos y
-- configuración. Los alumnos autenticados únicamente pueden acceder a su propia
-- ficha vinculada por profiles.student_id y editar su teléfono/ubicación.
-- El acceso anónimo queda bloqueado en todas las tablas con datos personales.

-- 1. Función auxiliar para validar administrador
CREATE OR REPLACE FUNCTION public.is_tkd_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
AS $$
    SELECT COALESCE(auth.jwt() ->> 'email', '') = 'aandres.moreno3@gmail.com';
$$;

-- 2. Habilitar RLS en todas las tablas clave
ALTER TABLE public.tkd_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tkd_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 3. Eliminar políticas anteriores para evitar conflictos
DROP POLICY IF EXISTS "Admin Full Access Students" ON public.tkd_students;
DROP POLICY IF EXISTS "Student Self Read" ON public.tkd_students;
DROP POLICY IF EXISTS "Student Self Update Profile" ON public.tkd_students;
DROP POLICY IF EXISTS "Admin Full Access Settings" ON public.tkd_settings;
DROP POLICY IF EXISTS "Authenticated Read Settings" ON public.tkd_settings;
DROP POLICY IF EXISTS "Profiles Self Access" ON public.profiles;

-- 4. Políticas para tkd_students
-- A) Administrador: control total
CREATE POLICY "Admin Full Access Students"
ON public.tkd_students
FOR ALL
TO authenticated
USING (auth.uid() = user_id OR public.is_tkd_admin())
WITH CHECK (auth.uid() = user_id OR public.is_tkd_admin());

-- B) Alumno: solo lectura de su propia ficha vinculada en profiles.student_id
CREATE POLICY "Student Self Read"
ON public.tkd_students
FOR SELECT
TO authenticated
USING (
    id::text = (
        SELECT p.student_id::text
        FROM public.profiles p
        WHERE p.id = auth.uid()
        LIMIT 1
    )
);

-- C) Alumno: solo actualización de su propia fila (las columnas protegidas se bloquean por trigger)
CREATE POLICY "Student Self Update Profile"
ON public.tkd_students
FOR UPDATE
TO authenticated
USING (
    id::text = (
        SELECT p.student_id::text
        FROM public.profiles p
        WHERE p.id = auth.uid()
        LIMIT 1
    )
)
WITH CHECK (
    id::text = (
        SELECT p.student_id::text
        FROM public.profiles p
        WHERE p.id = auth.uid()
        LIMIT 1
    )
);

-- Trigger que restringe a los alumnos a modificar únicamente phone y location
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

DROP TRIGGER IF EXISTS trg_guard_student_self_update ON public.tkd_students;
CREATE TRIGGER trg_guard_student_self_update
BEFORE UPDATE ON public.tkd_students
FOR EACH ROW
EXECUTE FUNCTION public.guard_student_self_update();

-- 5. Políticas para tkd_settings (solo administrador — nunca exponer payment_history ni deudas de terceros)
CREATE POLICY "Admin Full Access Settings"
ON public.tkd_settings
FOR ALL
TO authenticated
USING (auth.uid() = user_id OR public.is_tkd_admin())
WITH CHECK (auth.uid() = user_id OR public.is_tkd_admin());

-- 6. Políticas para profiles
CREATE POLICY "Profiles Self Access"
ON public.profiles
FOR ALL
TO authenticated
USING (auth.uid() = id OR public.is_tkd_admin())
WITH CHECK (auth.uid() = id OR public.is_tkd_admin());

-- 7. RPC segura para vincular alumno por DNI sin exponer la nómina completa
CREATE OR REPLACE FUNCTION public.link_student_by_dni(p_dni TEXT)
RETURNS SETOF public.tkd_students
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_dni TEXT;
    v_student public.tkd_students%ROWTYPE;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'No autenticado';
    END IF;

    v_clean_dni := regexp_replace(COALESCE(p_dni, ''), '\D', '', 'g');
    IF length(v_clean_dni) < 6 THEN
        RETURN;
    END IF;

    SELECT *
    INTO v_student
    FROM public.tkd_students
    WHERE COALESCE(archived, FALSE) = FALSE
      AND regexp_replace(COALESCE(dni, ''), '\D', '', 'g') = v_clean_dni
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN;
    END IF;

    INSERT INTO public.profiles (id, role, student_id)
    VALUES (auth.uid(), 'alumno', v_student.id)
    ON CONFLICT (id) DO UPDATE
    SET student_id = EXCLUDED.student_id,
        role = COALESCE(public.profiles.role, 'alumno');

    RETURN NEXT v_student;
END;
$$;

REVOKE ALL ON FUNCTION public.link_student_by_dni(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_student_by_dni(TEXT) TO authenticated;

-- 8. RPC segura para datos del Portal de Alumno (sin payment_history ni deudas/asistencias de terceros)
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

    v_debt_map := COALESCE(v_meta -> 'debt_details', '{}'::jsonb) || COALESCE(v_settings.debt_details, '{}'::jsonb);
    v_student_debt := CASE
        WHEN v_student_id IS NOT NULL AND v_debt_map ? v_student_id
        THEN jsonb_build_object(v_student_id, v_debt_map -> v_student_id)
        ELSE '{}'::jsonb
    END;

    v_result := jsonb_build_object(
        'price_tiers', COALESCE(v_settings.price_tiers, v_meta -> 'price_tiers'),
        'exam_tiers', COALESCE(v_settings.exam_tiers, v_meta -> 'exam_tiers'),
        'schedules', COALESCE(v_settings.schedules, v_meta -> 'schedules', '[]'::jsonb),
        'debt_details', v_student_debt,
        'history_data', COALESCE(
            (
                SELECT jsonb_agg(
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
                )
                FROM jsonb_array_elements(COALESCE(v_settings.history_data, '[]'::jsonb)) m
            ),
            '[]'::jsonb
        )
    );

    RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_portal_settings() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_student_portal_settings() TO authenticated;
