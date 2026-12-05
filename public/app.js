// ===================================
// Taekwondo CMK - Lógica Principal
// ===================================

let globalDeferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    globalDeferredPrompt = e;
    if (window.tkdAppInstance) {
        window.tkdAppInstance.deferredPrompt = e;
        window.tkdAppInstance.showInstallBanner = true;
    }
});

// CONFIGURACIÓN SUPABASE
const SUPABASE_URL = 'https://ihxvrsdyxhslwahkklmh.supabase.co';
const SUPABASE_KEY = 'sb_publishable_iCPuyn5_jTXvtPl4zwwbVA_uf-F3W05';

function tkdApp() {
    return {
        view: 'dashboard',
        tabAnimTick: 0,
        search: '',
        
        get hasAnyModalOpen() {
            return !!(this.showProfileModal || 
                      this.showEditModal || 
                      this.showExamModal || 
                      this.showAnnualFeeModal ||
                      this.showPaymentModal || 
                      this.showReceiptModal ||
                      this.showSettingsModal || 
                      this.showStudentProfileModal || 
                      this.showStudentMenuModal ||
                      this.showUpdatePasswordModal ||
                      this.showInstallHelpModal);
        },
        
        // Auth & Supabase
        supabase: null,
        user: null,
        authEmail: '',
        authPassword: '',
        authError: '',
        authLoading: false,
        showPassword: false,
        authMode: 'signin', // 'signin' | 'signup' | 'reset'
        resetEmailSent: false,
        newPassword: '',
        showUpdatePasswordModal: false,
        lastBilled: null,
        
        // Modales
        showProfileModal: false,
        showEditModal: false,
        isEditing: false,
        activeStudent: null,
        showStudentMenuModal: false,
        
        // Modal Examen
        showExamModal: false,
        examPaymentStudent: null,
        examPaymentAmount: 15000,

        // Modal Matrícula / Libreta Anual
        showAnnualFeeModal: false,
        annualFeeStudent: null,
        annualFeeAmount: 15000,
        savingAnnualFee: false,

        // Modal de Cobro (nuevo)
        showPaymentModal: false,
        paymentStudent: null,
        paymentAmount: 0,

        // Modal de Configuración (nuevo)
        showSettingsModal: false,

        // Cuotas escalonadas (nuevo)
        priceTiers: { tier1: 12500, tier2: 15000, tier3: 18000 },
        editTiers: { tier1: 12500, tier2: 15000, tier3: 18000 },

        // Valores de Examen escalonados por cinturón de destino
        examTiers: { amarillos: 12000, azules: 15000, rojos: 18000, negros: 25000 },
        editExamTiers: { amarillos: 12000, azules: 15000, rojos: 18000, negros: 25000 },
        examRequirements: {
            'Blanco': { minMonths: 3, minClasses: 16 },
            'Amarillo': { minMonths: 3, minClasses: 18 },
            'Amarillo Int.': { minMonths: 4, minClasses: 20 },
            'Amarillo Avz.': { minMonths: 4, minClasses: 22 },
            'Azul': { minMonths: 5, minClasses: 26 },
            'Azul Int.': { minMonths: 5, minClasses: 28 },
            'Azul Avz.': { minMonths: 6, minClasses: 32 },
            'Rojo': { minMonths: 6, minClasses: 36 },
            'Rojo Avz.': { minMonths: 12, minClasses: 60 },
            'Negro': { minMonths: 12, minClasses: 60 }
        },
        editExamRequirements: {
            'Blanco': { minMonths: 3, minClasses: 16 },
            'Amarillo': { minMonths: 3, minClasses: 18 },
            'Amarillo Int.': { minMonths: 4, minClasses: 20 },
            'Amarillo Avz.': { minMonths: 4, minClasses: 22 },
            'Azul': { minMonths: 5, minClasses: 26 },
            'Azul Int.': { minMonths: 5, minClasses: 28 },
            'Azul Avz.': { minMonths: 6, minClasses: 32 },
            'Rojo': { minMonths: 6, minClasses: 36 },
            'Rojo Avz.': { minMonths: 12, minClasses: 60 },
            'Negro': { minMonths: 12, minClasses: 60 }
        },
        editSchedules: [],
        settingsTab: 'tuition', // 'tuition' | 'exams' | 'schedules' | 'theme'

        // Métodos de pago y Registro de transacciones
        paymentMethod: 'efectivo', // 'efectivo' | 'transferencia'
        historyTab: 'payments', // 'payments' | 'classes'
        paymentHistory: [],
        openPaymentMonths: {},

        // Misc
        appReady: false,
        isInitialDataLoading: false,
        isFetchingInitialData: false,
        initialSkeletonTimer: null,
        toastMsg: '',
        toastTimer: null,
        confirmReset: false,
        showRevenue: true,
        billingInProgress: false,
        studentPortalLoading: false,
        studentPortalFetching: false,
        studentSkeletonTimer: null,
        adminWhatsapp: '5491138245582',
        editAdminWhatsapp: '',

        // Tema (light / dark / system)
        theme: localStorage.getItem('cmk-theme') || 'light',
        themeMode: localStorage.getItem('cmk-theme') || 'light',

        // Roles y Portal de Alumnos
        userRole: 'admin', // 'admin' | 'student'
        studentView: 'status', // 'status' | 'payments' | 'exam' | 'attendance' | 'schedule'
        linkedStudent: null,
        availableStudentsToLink: [],
        studentAttendanceDates: [],
        inputDni: '',
        linkByDniError: '',
        linkByDniLoading: false,
        studentAttendances: [],
        showStudentProfileModal: false,
        studentProfileForm: { name: '', rank: '', dni: '', phone: '', dob: '', location: '' },
        showInstallBanner: false,
        deferredPrompt: null,
        isPWAInstalled: window.matchMedia('(display-mode: standalone)').matches || (window.navigator && window.navigator.standalone === true),
        studentSchedules: [
            { day: 'Lunes', time: '18:00 - 19:30', location: 'Dojo Principal' },
            { day: 'Miércoles', time: '18:00 - 19:30', location: 'Dojo Principal' },
            { day: 'Viernes', time: '18:00 - 19:30', location: 'Dojo Principal' }
        ],

        form: {
            id: null, name: '', dob: '', rank: 'Blanco', tuition: 12500, debt: 12500,
            phone: '', location: '', dni: '', cuota_fija: false, exam_paid: false,
            exam_paid_amount: 0, archived: false,
            guardian_name: '', guardian_phone: '', family_group_id: '', family_discount_pct: 0,
            emergency_contact_name: '', emergency_contact_phone: '',
            medical_cert_expiry: '', last_exam_date: '',
            annual_fee_year: null, annual_fee_amount: 0
        },
        archiveFilter: 'active',
        
        attendanceBuffer: [],
        savingPayment: false,
        savingExam: false,
        savingAttendance: false,
        savingStudent: false,
        promotingStudents: false,
        syncingOfflineQueue: false,
        voidingPaymentId: null,
        confirmVoidPaymentId: null,
        confirmVoidPaymentTimer: null,
        showReceiptModal: false,
        lastReceiptTx: null,
        recentlyPaidStudentId: null,
        recentlyPaidTimer: null,
        isOnline: navigator.onLine,
        offlineQueue: JSON.parse(localStorage.getItem('cmk-offline-queue') || '[]'),
        
        menu: [
            { id: 'dashboard', label: 'General', icon: 'fa-solid fa-chart-pie' },
            { id: 'students', label: 'Alumnos', icon: 'fa-solid fa-users' },
            { id: 'attendance', label: 'Asistencia', icon: 'fa-solid fa-clipboard-check' },
            { id: 'history', label: 'Historial', icon: 'fa-solid fa-clock-rotate-left' },
            { id: 'exams', label: 'Examen', icon: 'fa-solid fa-graduation-cap' }
        ],

        ranks: ['Blanco', 'Amarillo', 'Amarillo Int.', 'Amarillo Avz.', 'Azul', 'Azul Int.', 'Azul Avz.', 'Rojo', 'Rojo Avz.', 'Negro'],

        students: [],
        historyData: [],
        debtDetails: {},
        graduations: [],

        async init() {
            if (typeof this.$watch === 'function') {
                this.$watch('view', () => { this.tabAnimTick++; });
                this.$watch('archiveFilter', () => { this.tabAnimTick++; });
                this.$watch('historyTab', () => { this.tabAnimTick++; });
                this.$watch('studentView', () => { this.tabAnimTick++; });
            }

            if (SUPABASE_URL === 'TU_URL_AQUI' || !SUPABASE_URL.startsWith('http')) {
                this.authError = "ADVERTENCIA: Debes colocar tus credenciales reales de Supabase en el código para iniciar sesión.";
                this.appReady = true;
                return;
            }

            try {
                this.supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

                // Carga optimista desde cache local
                this.loadLocalCache();

                // Listeners de conexión
                window.addEventListener('online', () => {
                    this.isOnline = true;
                    if (this.offlineQueue.length > 0) {
                        this.showToast('Conexión restaurada. Sincronizando...');
                        this.syncOfflineQueue();
                    }
                });
                window.addEventListener('offline', () => {
                    this.isOnline = false;
                    this.showToast('Mala conexión. Modo Offline activado.');
                });

                // Auto-actualización al regresar a la pestaña (visibilidad)
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible') {
                        if (this.userRole === 'student') {
                            this.loadStudentPortalData();
                        } else if (this.userRole === 'admin' && this.user) {
                            this.loadDataFromDB();
                        }
                    }
                });

                window.tkdAppInstance = this;
                const existingPrompt = globalDeferredPrompt || window.deferredInstallPrompt;
                if (existingPrompt) {
                    this.deferredPrompt = existingPrompt;
                    this.showInstallBanner = true;
                }

                // Registro PWA & Instalación
                if ('serviceWorker' in navigator) {
                    navigator.serviceWorker.register('/sw.js').catch(() => {});
                }
                window.addEventListener('beforeinstallprompt', (e) => {
                    e.preventDefault();
                    globalDeferredPrompt = e;
                    window.deferredInstallPrompt = e;
                    this.deferredPrompt = e;
                    this.showInstallBanner = true;
                });
                window.addEventListener('appinstalled', () => {
                    this.isPWAInstalled = true;
                    this.showInstallBanner = false;
                    this.deferredPrompt = null;
                    globalDeferredPrompt = null;
                    window.deferredInstallPrompt = null;
                });

                // Aplicar tema guardado
                this.themeMode = localStorage.getItem('cmk-theme') || 'dark';
                this.applyTheme();
                // Escuchar cambios del sistema
                window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
                    if (this.themeMode === 'system') this.applyTheme();
                });

                const { data: { session } } = await this.supabase.auth.getSession();
                if (session?.user) {
                    this.startUserSession(session.user);
                } else {
                    this.isInitialDataLoading = false;
                    this.isFetchingInitialData = false;
                    this.studentPortalLoading = false;
                    this.studentPortalFetching = false;
                }

                this.supabase.auth.onAuthStateChange(async (event, session) => {
                    if (event === 'PASSWORD_RECOVERY') {
                        this.showUpdatePasswordModal = true;
                    }
                    if (session?.user) {
                        if (!this.user) {
                            await this.startUserSession(session.user);
                        }
                    } else {
                        if (this.initialSkeletonTimer) { clearTimeout(this.initialSkeletonTimer); this.initialSkeletonTimer = null; }
                        if (this.studentSkeletonTimer) { clearTimeout(this.studentSkeletonTimer); this.studentSkeletonTimer = null; }
                        this.user = null;
                        this.students = [];
                        this.historyData = [];
                        this.isInitialDataLoading = false;
                        this.isFetchingInitialData = false;
                        this.studentPortalLoading = false;
                        this.studentPortalFetching = false;
                    }
                });
            } catch (e) {
                this.authError = "Error al conectar con Supabase. Verifica las credenciales.";
            } finally {
                setTimeout(() => {
                    this.appReady = true;
                }, 750);
            }
        },

        getStudentPaymentTransactions(studentId) {
            if (!studentId || !Array.isArray(this.paymentHistory)) return [];
            const st = this.students.find(s => s.id === studentId) || this.linkedStudent;
            const targetName = (st?.name || '').trim().toLowerCase();
            return this.paymentHistory.filter(tx => {
                if (tx.studentId && tx.studentId === studentId) return true;
                if (targetName && (tx.studentName || '').trim().toLowerCase() === targetName) return true;
                return false;
            });
        },

        isPaymentMonthOpen(key, idx) {
            if (Object.prototype.hasOwnProperty.call(this.openPaymentMonths, key)) {
                return !!this.openPaymentMonths[key];
            }
            return idx === 0;
        },

        togglePaymentMonth(key, idx) {
            const current = this.isPaymentMonthOpen(key, idx);
            this.openPaymentMonths = { ...this.openPaymentMonths, [key]: !current };
        },

        get groupedPaymentHistory() {
            if (!Array.isArray(this.paymentHistory) || this.paymentHistory.length === 0) return [];
            const monthNames = [
                'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
                'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
            ];
            const monthAliasMap = {
                ene: 0, enero: 0, feb: 1, febrero: 1, mar: 2, marzo: 2,
                abr: 3, abril: 3, may: 4, mayo: 4, jun: 5, junio: 5,
                jul: 6, julio: 6, ago: 7, agosto: 7, sep: 8, sept: 8, septiembre: 8,
                oct: 9, octubre: 9, nov: 10, noviembre: 10, dic: 11, diciembre: 11
            };

            const resolveLocalDate = (tx) => {
                if (tx?.created_at) {
                    const d = new Date(tx.created_at);
                    if (!Number.isNaN(d.getTime())) return d;
                }
                if (tx?.timestamp !== undefined && tx?.timestamp !== null && tx?.timestamp !== '') {
                    const num = Number(tx.timestamp);
                    if (!Number.isNaN(num) && num > 0) {
                        const d = new Date(num);
                        if (!Number.isNaN(d.getTime())) return d;
                    }
                }
                if (typeof tx?.date === 'string' && tx.date.trim()) {
                    const raw = tx.date.trim();
                    const isoMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
                    if (isoMatch) {
                        return new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
                    }
                    const esMatch = raw.toLowerCase().match(/(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)\.?\s+(?:de\s+)?(\d{4})/i);
                    if (esMatch && monthAliasMap[esMatch[2]] !== undefined) {
                        return new Date(Number(esMatch[3]), monthAliasMap[esMatch[2]], Number(esMatch[1]));
                    }
                    const parsed = new Date(raw);
                    if (!Number.isNaN(parsed.getTime())) return parsed;
                }
                if (typeof tx?.month === 'string' && tx.month.trim()) {
                    const mMatch = tx.month.toLowerCase().match(/([a-záéíóú]+)\s+(?:de\s+)?(\d{4})/i);
                    if (mMatch && monthAliasMap[mMatch[1]] !== undefined) {
                        return new Date(Number(mMatch[2]), monthAliasMap[mMatch[1]], 1);
                    }
                }
                return new Date(0);
            };

            const groupsMap = new Map();
            this.paymentHistory.forEach((tx) => {
                if (!tx) return;
                const dt = resolveLocalDate(tx);
                const year = dt.getFullYear();
                const monthIdx = dt.getMonth();
                const key = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
                const label = `${monthNames[monthIdx]} ${year}`;
                if (!groupsMap.has(key)) {
                    groupsMap.set(key, {
                        key,
                        label,
                        items: [],
                        activeCount: 0,
                        totalAmount: 0
                    });
                }
                const group = groupsMap.get(key);
                group.items.push({ tx, sortTime: dt.getTime() });
                const isActive = !tx.voided && tx.status !== 'voided';
                if (isActive) {
                    group.activeCount += 1;
                    group.totalAmount += Number(tx.amount || 0);
                }
            });

            return Array.from(groupsMap.values())
                .sort((a, b) => b.key.localeCompare(a.key))
                .map((group) => ({
                    key: group.key,
                    label: group.label,
                    activeCount: group.activeCount,
                    totalAmount: group.totalAmount,
                    items: group.items
                        .sort((a, b) => b.sortTime - a.sortTime)
                        .map((entry) => entry.tx)
                }));
        },

        // --- AUTENTICACIÓN ---
        formatAuthError(msg) {
            if (!msg) return 'Error al procesar la solicitud.';
            const m = String(msg).toLowerCase();
            if (m.includes('anonymous sign-ins are disabled') || m.includes('missing email') || m.includes('cannot be empty')) {
                return 'Por favor ingresá tu email y contraseña.';
            }
            if (m.includes('invalid login credentials') || m.includes('invalid email or password')) {
                return 'Email o contraseña incorrectos.';
            }
            if (m.includes('email not confirmed')) {
                return 'Confirmá tu email antes de entrar (revisá tu casilla de correo).';
            }
            if (m.includes('user already registered') || m.includes('already exists')) {
                return 'Ya existe una cuenta con este email. Probá iniciando sesión.';
            }
            if (m.includes('password should be at least') || m.includes('password is too short')) {
                return 'La contraseña debe tener al menos 6 caracteres.';
            }
            if (m.includes('rate limit')) {
                return 'Demasiados intentos seguidos. Por favor esperá unos minutos.';
            }
            if (m.includes('unable to validate email address') || m.includes('invalid email')) {
                return 'El formato de email no es válido (ej: nombre@correo.com).';
            }
            return 'Verificá tus credenciales e intentá nuevamente.';
        },

        async signIn() {
            if (!this.supabase) return;
            this.authError = '';
            
            const email = (this.authEmail || '').trim();
            const pass = this.authPassword || '';

            if (!email) {
                this.authError = 'Por favor ingresá tu email.';
                return;
            }
            if (!pass) {
                this.authError = 'Por favor ingresá tu contraseña.';
                return;
            }

            this.authLoading = true;
            const { error } = await this.supabase.auth.signInWithPassword({ email, password: pass });
            this.authLoading = false;
            if (error) {
                this.authError = this.formatAuthError(error.message);
            }
        },

        async signUp() {
            if (!this.supabase) return;
            this.authError = '';

            const email = (this.authEmail || '').trim();
            const pass = this.authPassword || '';

            if (!email) {
                this.authError = 'Por favor ingresá un email para registrarte.';
                return;
            }
            if (!pass) {
                this.authError = 'Por favor ingresá una contraseña (mínimo 6 caracteres).';
                return;
            }
            if (pass.length < 6) {
                this.authError = 'La contraseña debe tener al menos 6 caracteres.';
                return;
            }

            this.authLoading = true;
            const { error } = await this.supabase.auth.signUp({ email, password: pass });
            this.authLoading = false;
            if (error) {
                this.authError = this.formatAuthError(error.message);
            } else {
                this.showToast('¡Cuenta creada! Iniciando sesión...');
                await this.signIn();
            }
        },

        async signOut() {
            if (this.supabase) await this.supabase.auth.signOut();
        },

        async sendPasswordReset() {
            if (!this.supabase) return;
            this.authError = '';
            const email = (this.authEmail || '').trim();
            if (!email) {
                this.authError = 'Por favor ingresá tu email para recuperar la contraseña.';
                return;
            }
            this.authLoading = true;
            try {
                const { error } = await this.supabase.auth.resetPasswordForEmail(email, {
                    redirectTo: window.location.origin
                });
                this.authLoading = false;
                if (error) {
                    this.authError = this.formatAuthError(error.message);
                } else {
                    this.resetEmailSent = true;
                    this.showToast('¡Enlace de recuperación enviado! Revisá tu correo.');
                }
            } catch (e) {
                this.authLoading = false;
                this.authError = 'Error al enviar enlace de recuperación.';
            }
        },

        async updatePassword() {
            if (!this.supabase) return;
            this.authError = '';
            const newPass = (this.newPassword || '').trim();
            if (!newPass || newPass.length < 6) {
                this.authError = 'La nueva contraseña debe tener al menos 6 caracteres.';
                return;
            }
            this.authLoading = true;
            try {
                const { error } = await this.supabase.auth.updateUser({ password: newPass });
                this.authLoading = false;
                if (error) {
                    this.authError = this.formatAuthError(error.message);
                } else {
                    this.showUpdatePasswordModal = false;
                    this.newPassword = '';
                    this.showToast('¡Contraseña actualizada exitosamente!');
                }
            } catch (e) {
                this.authLoading = false;
                this.authError = 'Error al actualizar contraseña.';
            }
        },

        showInstallHelpModal: false,


        async startUserSession(user) {
            this.user = user;
            this.authError = '';
            
            // Si es el admin principal
            if (user.email === 'aandres.moreno3@gmail.com') {
                this.userRole = 'admin';
                const hasCachedData = (Array.isArray(this.students) && this.students.length > 0)
                    || (Array.isArray(this.paymentHistory) && this.paymentHistory.length > 0)
                    || (Array.isArray(this.historyData) && this.historyData.length > 0);
                if (hasCachedData) {
                    this.isInitialDataLoading = false;
                    this.isFetchingInitialData = false;
                } else {
                    this.isInitialDataLoading = false;
                    this.isFetchingInitialData = true;
                    if (this.initialSkeletonTimer) clearTimeout(this.initialSkeletonTimer);
                    this.initialSkeletonTimer = setTimeout(() => {
                        if (this.isFetchingInitialData) {
                            this.isInitialDataLoading = true;
                        }
                        this.initialSkeletonTimer = null;
                    }, 180);
                }
                await this.loadDataFromDB();
                if (this.isOnline) this.syncOfflineQueue();
                this.checkNewMonthBilling();
            } else {
                // Cualquier otra cuenta entra en el Portal de Alumno
                this.userRole = 'student';
                this.isInitialDataLoading = false;
                this.isFetchingInitialData = false;
                if (!this.linkedStudent) {
                    this.studentPortalLoading = false;
                    this.studentPortalFetching = true;
                    if (this.studentSkeletonTimer) clearTimeout(this.studentSkeletonTimer);
                    this.studentSkeletonTimer = setTimeout(() => {
                        if (this.studentPortalFetching) {
                            this.studentPortalLoading = true;
                        }
                        this.studentSkeletonTimer = null;
                    }, 180);
                }
                let profile = null;
                try {
                    const { data } = await this.supabase
                        .from('profiles')
                        .select('*')
                        .eq('id', user.id)
                        .maybeSingle();
                    profile = data;
                } catch (e) {
                    console.warn("Profiles check fallback:", e);
                }

                if (!profile) {
                    profile = { id: user.id, role: 'alumno' };
                    try {
                        await this.supabase.from('profiles').upsert(profile);
                    } catch (e) {}
                }

                await this.loadStudentPortalData(profile);
            }

            // Sugerir instalación de App si no está instalada
            if (!this.isPWAInstalled && (this.deferredPrompt || globalDeferredPrompt || window.deferredInstallPrompt)) {
                this.showInstallBanner = true;
            }
        },

        async loadStudentPortalData(profile = null) {
            try {
                let st = null;
                const savedStudentId = profile?.student_id || localStorage.getItem(`cmk-student-link-${this.user?.id}`) || this.linkedStudent?.id;

                // Consultar únicamente la ficha del alumno vinculado (nunca la nómina completa)
                if (savedStudentId) {
                    const { data: singleSt, error: stError } = await this.supabase
                        .from('tkd_students')
                        .select('*')
                        .eq('id', savedStudentId)
                        .maybeSingle();

                    if (stError) {
                        console.error('Error cargando ficha del alumno:', stError);
                        this.showToast('No se pudo cargar tu ficha. Revisá tu conexión.');
                    } else if (singleSt) {
                        st = singleSt;
                    }
                }

                if (st) {
                    const normalizedSt = this.normalizeStudentRecord(st);
                    this.linkedStudent = normalizedSt;
                    this.students = [normalizedSt];
                    this.availableStudentsToLink = [];
                    if (this.user?.id) localStorage.setItem(`cmk-student-link-${this.user?.id}`, st.id);
                } else {
                    this.students = [];
                    this.availableStudentsToLink = [];
                }

                // Cargar configuración segura del portal (sin payment_history ni deudas de terceros)
                let settingsData = null;
                const { data: rpcSettings, error: rpcError } = await this.supabase.rpc('get_student_portal_settings');
                if (!rpcError && rpcSettings && typeof rpcSettings === 'object') {
                    settingsData = rpcSettings;
                } else if (rpcError) {
                    // Fallback compatible si la RPC aún no fue ejecutada en Supabase
                    const { data: settingsRows } = await this.supabase
                        .from('tkd_settings')
                        .select('price_tiers, exam_tiers, schedules, debt_details, history_data, admin_whatsapp');
                    settingsData = this.pickLatestSettingsRow(settingsRows || []);
                }

                if (settingsData) {
                    if (settingsData.price_tiers) this.priceTiers = { ...this.priceTiers, ...settingsData.price_tiers };
                    if (settingsData.exam_tiers) this.examTiers = { ...this.examTiers, ...settingsData.exam_tiers };
                    if (settingsData.exam_requirements && typeof settingsData.exam_requirements === 'object') {
                        this.examRequirements = this.normalizeExamRequirements(settingsData.exam_requirements);
                    }
                    if (Array.isArray(settingsData.schedules) && settingsData.schedules.length > 0) this.studentSchedules = settingsData.schedules;
                    if (settingsData.admin_whatsapp) this.adminWhatsapp = settingsData.admin_whatsapp;

                    // Cargar cargos desde tablas relacionales (RPC o consulta directa con RLS)
                    let loadedChargesFromRel = false;
                    if (st?.id && settingsData.debt_details && typeof settingsData.debt_details === 'object') {
                        const direct = settingsData.debt_details[st.id] || settingsData.debt_details[String(st.id)];
                        if (Array.isArray(direct) && direct.length > 0) {
                            this.debtDetails = { [st.id]: direct };
                            loadedChargesFromRel = true;
                        }
                    }
                    if (st?.id && !loadedChargesFromRel) {
                        try {
                            const { data: chargeRows, error: chargeErr } = await this.supabase
                                .from('tkd_student_charges')
                                .select('*')
                                .eq('student_id', st.id)
                                .order('month_key', { ascending: true });
                            if (!chargeErr && Array.isArray(chargeRows) && chargeRows.length > 0) {
                                this.debtDetails = this.mapDbChargesToDebtDetails(chargeRows);
                            }
                        } catch (_) {}
                    }

                    // Cargar pagos propios y graduaciones propias desde RPC o tablas relacionales (RLS)
                    if (Array.isArray(settingsData.payments) && settingsData.payments.length > 0) {
                        this.paymentHistory = settingsData.payments.map(r => this.mapDbPaymentToUi(r, this.students));
                    } else if (st?.id) {
                        try {
                            const { data: payRows, error: payErr } = await this.supabase
                                .from('tkd_payments')
                                .select('*')
                                .eq('student_id', st.id)
                                .order('created_at', { ascending: false });
                            if (!payErr && Array.isArray(payRows)) {
                                this.paymentHistory = payRows.map(r => this.mapDbPaymentToUi(r, this.students));
                            }
                        } catch (_) {}
                    }

                    if (Array.isArray(settingsData.graduations) && settingsData.graduations.length > 0) {
                        this.graduations = settingsData.graduations;
                    } else if (st?.id) {
                        try {
                            const { data: gradRows, error: gradErr } = await this.supabase
                                .from('tkd_graduations')
                                .select('*')
                                .eq('student_id', st.id)
                                .order('exam_date', { ascending: false });
                            if (!gradErr && Array.isArray(gradRows)) {
                                this.graduations = gradRows;
                            }
                        } catch (_) {}
                    }

                    this.migrateExistingDebts();

                    if (st) {
                        const attendances = [];
                        const seenClassKeys = new Set();
                        let relAttRows = Array.isArray(settingsData.attendance_rows) ? settingsData.attendance_rows : [];

                        if (relAttRows.length === 0) {
                            try {
                                const { data: directAtt, error: attErr } = await this.supabase
                                    .from('tkd_attendance')
                                    .select('class_date, student_id')
                                    .eq('student_id', st.id)
                                    .order('class_date', { ascending: false });
                                if (!attErr && Array.isArray(directAtt) && directAtt.length > 0) {
                                    relAttRows = directAtt;
                                }
                            } catch (_) {}
                        }

                        if (relAttRows.length > 0) {
                            relAttRows.forEach(row => {
                                const iso = String(row?.class_date || '').slice(0, 10);
                                if (!iso || seenClassKeys.has(iso)) return;
                                seenClassKeys.add(iso);
                                const parts = this.formatIsoDateToDisplayParts(iso);
                                attendances.push({
                                    date: parts.displayDate,
                                    day: parts.dayOfWeek,
                                    month: parts.monthName,
                                    isCurrent: false
                                });
                            });
                        } else if (Array.isArray(settingsData.history_data)) {
                            const stNameLower = (st.name || '').trim().toLowerCase();
                            const stIdStr = String(st.id || '');

                            const checkAndAdd = (c, monthName, isCurrent) => {
                                if (!c) return;
                                const key = `${c.id || c.date}-${c.dayOfWeek || ''}-${monthName}`;
                                if (seenClassKeys.has(key)) return;

                                const hasAttendeeLists = Array.isArray(c.attendeeIds) || Array.isArray(c.attendees);
                                const matchedById = Array.isArray(c.attendeeIds) && c.attendeeIds.some(id => String(id) === stIdStr);
                                const matchedByName = Array.isArray(c.attendees) && c.attendees.some(name => String(name).trim().toLowerCase() === stNameLower);

                                if (!hasAttendeeLists || matchedById || matchedByName) {
                                    seenClassKeys.add(key);
                                    attendances.push({
                                        date: c.date,
                                        day: c.dayOfWeek || 'Clase',
                                        month: monthName || 'Mes en curso',
                                        isCurrent: !!isCurrent
                                    });
                                }
                            };

                            const history = this.normalizeHistoryData(settingsData.history_data);
                            history.forEach(m => {
                                if (Array.isArray(m.classes)) {
                                    m.classes.forEach(c => checkAndAdd(c, m.name, false));
                                }
                            });
                        }
                        this.studentAttendanceDates = attendances;
                    }
                }
            } catch (err) {
                console.error("Error loading student portal data:", err);
                this.showToast('Error al cargar los datos del portal.');
            } finally {
                if (this.studentSkeletonTimer) {
                    clearTimeout(this.studentSkeletonTimer);
                    this.studentSkeletonTimer = null;
                }
                this.studentPortalFetching = false;
                this.studentPortalLoading = false;
            }
        },

        async linkStudentByDni(dniInput) {
            this.linkByDniError = '';
            const cleanDni = String(dniInput || '').replace(/\D/g, '').trim();
            if (!cleanDni || cleanDni.length < 6) {
                this.linkByDniError = 'Por favor ingresá un número de DNI válido (mínimo 6 dígitos).';
                return;
            }

            this.linkByDniLoading = true;
            try {
                let st = null;

                if (this.supabase) {
                    // 1. Vincular de forma segura vía RPC (no expone la nómina completa)
                    const { data: rpcData, error: rpcError } = await this.supabase.rpc('link_student_by_dni', { p_dni: cleanDni });
                    if (!rpcError && Array.isArray(rpcData) && rpcData.length > 0) {
                        st = rpcData[0];
                    } else if (rpcError) {
                        // Fallback si la RPC aún no fue desplegada
                        const { data } = await this.supabase
                            .from('tkd_students')
                            .select('*')
                            .eq('dni', cleanDni)
                            .limit(1);
                        if (data && data.length > 0) {
                            st = data[0];
                        }
                    }
                }

                if (!st) {
                    this.linkByDniError = 'No encontramos ningún alumno registrado con el DNI ingresado. Verificá los números o pedile a tu profesor que registre tu ficha.';
                    this.linkByDniLoading = false;
                    return;
                }

                // 2. Guardar vinculación
                this.linkedStudent = this.normalizeStudentRecord(st);
                if (this.user?.id) {
                    localStorage.setItem(`cmk-student-link-${this.user.id}`, st.id);
                    try {
                        await this.supabase.from('profiles').upsert({
                            id: this.user.id,
                            role: 'alumno',
                            student_id: st.id
                        });
                    } catch (e) {
                        console.warn("Could not persist student_id:", e);
                    }
                }

                this.showToast(`🥋 ¡Hola ${st.name}! Cuenta vinculada con éxito.`);
                await this.loadStudentPortalData({ student_id: st.id });
            } catch (err) {
                console.error("Error linking student by DNI:", err);
                this.linkByDniError = 'Ocurrió un error al verificar tu DNI. Intentá nuevamente.';
            } finally {
                this.linkByDniLoading = false;
            }
        },

        // --- GESTIÓN DE PERFIL PROPIO (ALUMNO) ---
        openStudentSelfProfile() {
            if (!this.linkedStudent) {
                const savedStudentId = localStorage.getItem(`cmk-student-link-${this.user?.id}`);
                if (savedStudentId) {
                    this.linkedStudent = this.availableStudentsToLink?.find(s => s.id === savedStudentId) || this.students?.find(s => s.id === savedStudentId) || null;
                }
            }
            if (!this.linkedStudent) {
                this.showToast('Primero identificá tu DNI para vincular tu perfil.');
                return;
            }
            this.studentProfileForm = {
                name: this.linkedStudent.name || '',
                rank: this.linkedStudent.rank || 'Blanco',
                dni: this.linkedStudent.dni || '',
                phone: this.linkedStudent.phone || '',
                dob: this.linkedStudent.dob || '',
                location: this.linkedStudent.location || ''
            };
            this.showStudentProfileModal = true;
        },

        async saveStudentSelfProfile() {
            if (!this.linkedStudent) return;
            const cleanPhone = (this.studentProfileForm.phone || '').trim();
            const cleanLocation = (this.studentProfileForm.location || '').trim();
            const prevPhone = this.linkedStudent.phone;
            const prevLocation = this.linkedStudent.location;

            this.linkedStudent.phone = cleanPhone;
            this.linkedStudent.location = cleanLocation;

            try {
                if (this.supabase) {
                    const { error } = await this.supabase
                        .from('tkd_students')
                        .update({
                            phone: cleanPhone,
                            location: cleanLocation
                        })
                        .eq('id', this.linkedStudent.id);

                    if (error) {
                        this.linkedStudent.phone = prevPhone;
                        this.linkedStudent.location = prevLocation;
                        this.showToast('No se pudieron actualizar tus datos de contacto.');
                        return;
                    }
                }

                // Sincronizar en array local
                const idx = this.students.findIndex(s => s.id === this.linkedStudent.id);
                if (idx !== -1) {
                    this.students[idx] = { ...this.students[idx], phone: cleanPhone, location: cleanLocation };
                }

                this.showStudentProfileModal = false;
                this.triggerHaptic('success');
                this.showToast('✅ ¡Tus datos de contacto se actualizaron correctamente!');
            } catch (err) {
                console.error("Error saving personal data:", err);
                this.linkedStudent.phone = prevPhone;
                this.linkedStudent.location = prevLocation;
                this.showToast('Error al guardar datos personales.');
            }
        },

        // --- INSTALACIÓN PWA ---
        async installPWA() {
            const promptEvent = this.deferredPrompt || globalDeferredPrompt || window.deferredInstallPrompt;
            if (promptEvent) {
                try {
                    promptEvent.prompt();
                    const choiceResult = await promptEvent.userChoice;
                    if (choiceResult && choiceResult.outcome === 'accepted') {
                        this.isPWAInstalled = true;
                        this.showInstallBanner = false;
                        localStorage.setItem('cmk-pwa-installed', 'true');
                        this.showToast('🥋 ¡Gracias por instalar la app de Taekwondo CMK!');
                    }
                    this.deferredPrompt = null;
                    globalDeferredPrompt = null;
                    window.deferredInstallPrompt = null;
                } catch (err) {
                    console.warn('PWA prompt error:', err);
                    this.showInstallHelpModal = true;
                }
            } else {
                this.showInstallHelpModal = true;
            }
        },

        // --- CONEXIÓN A DB ESTRICTA (SUPABASE - TABLAS RELACIONALES FASE 3) ---
        async loadDataFromDB() {
            try {
                const { data: studentsData, error: studentsError } = await this.supabase.from('tkd_students').select('*').eq('user_id', this.user.id).order('name');
                if (studentsError) {
                    console.error('Error cargando alumnos:', studentsError);
                    this.showToast('Error al cargar alumnos desde Supabase');
                } else if (studentsData) {
                    this.students = studentsData.map(s => this.normalizeStudentRecord(s));
                }

                // Cargar configuración pura + 4 tablas relacionales en paralelo
                const [settingsRes, paymentsRes, attendanceRes, chargesRes, graduationsRes] = await Promise.all([
                    this.supabase.from('tkd_settings').select('*').eq('user_id', this.user.id),
                    this.supabase.from('tkd_payments').select('*').eq('user_id', this.user.id).order('created_at', { ascending: false }),
                    this.supabase.from('tkd_attendance').select('*').eq('user_id', this.user.id).order('class_date', { ascending: false }),
                    this.supabase.from('tkd_student_charges').select('*').eq('user_id', this.user.id).order('month_key', { ascending: true }),
                    this.supabase.from('tkd_graduations').select('*').eq('user_id', this.user.id).order('exam_date', { ascending: false })
                ]);

                if (settingsRes.error) {
                    console.error('Error cargando configuración:', settingsRes.error);
                    this.showToast('Error al cargar configuración desde Supabase');
                }
                const settingsData = this.pickLatestSettingsRow(settingsRes.data || []);

                if (settingsData) {
                    this.lastBilled = settingsData.last_billed;

                    if (settingsData.price_tiers && typeof settingsData.price_tiers === 'object') {
                        this.priceTiers = {
                            tier1: Number(settingsData.price_tiers.tier1) || 12500,
                            tier2: Number(settingsData.price_tiers.tier2) || 15000,
                            tier3: Number(settingsData.price_tiers.tier3) || 18000,
                            lastApplied: Number(settingsData.price_tiers.lastApplied) || 1
                        };
                    }

                    if (settingsData.exam_tiers && typeof settingsData.exam_tiers === 'object') {
                        this.examTiers = {
                            amarillos: Number(settingsData.exam_tiers.amarillos) || 12000,
                            azules: Number(settingsData.exam_tiers.azules) || 15000,
                            rojos: Number(settingsData.exam_tiers.rojos) || 18000,
                            negros: Number(settingsData.exam_tiers.negros) || 25000
                        };
                    }

                    if (settingsData.exam_requirements && typeof settingsData.exam_requirements === 'object') {
                        this.examRequirements = this.normalizeExamRequirements(settingsData.exam_requirements);
                    }

                    if (Array.isArray(settingsData.schedules) && settingsData.schedules.length > 0) {
                        this.studentSchedules = settingsData.schedules;
                    }

                    if (settingsData.admin_whatsapp) {
                        this.adminWhatsapp = settingsData.admin_whatsapp;
                    }

                    this.editTiers = { ...this.priceTiers };
                    this.editExamTiers = { ...this.examTiers };
                    this.editExamRequirements = JSON.parse(JSON.stringify(this.examRequirements));
                    this.editSchedules = JSON.parse(JSON.stringify(this.studentSchedules || []));
                } else {
                    if (this.isOnline) await this.supabase.from('tkd_settings').insert({ user_id: this.user.id });
                }

                // Verificar disponibilidad de tablas relacionales (compatibilidad si falta ejecutar migración SQL)
                const relAvailable = !paymentsRes.error && !attendanceRes.error && !chargesRes.error;
                const relPayments = Array.isArray(paymentsRes.data) ? paymentsRes.data : [];
                const relAttendance = Array.isArray(attendanceRes.data) ? attendanceRes.data : [];
                const relCharges = Array.isArray(chargesRes.data) ? chargesRes.data : [];
                const relGraduations = !graduationsRes.error && Array.isArray(graduationsRes.data) ? graduationsRes.data : [];

                const hasRelData = relPayments.length > 0 || relAttendance.length > 0 || relCharges.length > 0;
                const hasLegacyData = !!(
                    settingsData && (
                        (Array.isArray(settingsData.payment_history) && settingsData.payment_history.length > 0) ||
                        (Array.isArray(settingsData.history_data) && settingsData.history_data.some(m => Array.isArray(m?.classes) && m.classes.length > 0)) ||
                        (settingsData.debt_details && typeof settingsData.debt_details === 'object' && Object.keys(settingsData.debt_details).length > 0)
                    )
                );

                if (relAvailable && (hasRelData || !hasLegacyData)) {
                    this.paymentHistory = relPayments.map(r => this.mapDbPaymentToUi(r, this.students));
                    this.debtDetails = this.mapDbChargesToDebtDetails(relCharges);
                    this.historyData = this.buildHistoryDataFromRelational(relAttendance, relPayments, this.students);
                    this.graduations = relGraduations;
                } else if (settingsData) {
                    // Respaldo de lectura si las tablas de Fase 3 todavía no fueron migradas/pobladas
                    this.historyData = this.normalizeHistoryData(settingsData.history_data || []);
                    if (Array.isArray(settingsData.payment_history)) {
                        this.paymentHistory = settingsData.payment_history;
                    }
                    if (settingsData.debt_details && typeof settingsData.debt_details === 'object' && Object.keys(settingsData.debt_details).length > 0) {
                        this.debtDetails = settingsData.debt_details;
                    }
                    if (relGraduations.length > 0) {
                        this.graduations = relGraduations;
                    }
                }

                this.updateLocalCache();
                this.migrateExistingDebts();
            } catch (e) {
                console.error('Error de red en loadDataFromDB:', e);
                this.showToast('Error de conexión al sincronizar datos');
            } finally {
                if (this.initialSkeletonTimer) {
                    clearTimeout(this.initialSkeletonTimer);
                    this.initialSkeletonTimer = null;
                }
                this.isFetchingInitialData = false;
                this.isInitialDataLoading = false;
            }
        },

        loadLocalCache() {
            try {
                const cachedDocs = localStorage.getItem('cmk-cache-students');
                if (cachedDocs) {
                    const parsedDocs = JSON.parse(cachedDocs);
                    if (Array.isArray(parsedDocs)) {
                        this.students = parsedDocs.map(s => this.normalizeStudentRecord(s));
                    }
                }
                const cachedHis = localStorage.getItem('cmk-cache-history');
                if (cachedHis) this.historyData = JSON.parse(cachedHis);
                const cachedTiers = localStorage.getItem('cmk-cache-tiers');
                if (cachedTiers) this.priceTiers = JSON.parse(cachedTiers);
                const cachedExamTiers = localStorage.getItem('cmk-cache-exam-tiers');
                if (cachedExamTiers) this.examTiers = JSON.parse(cachedExamTiers);
                const cachedExamReqs = localStorage.getItem('cmk-cache-exam-reqs');
                if (cachedExamReqs) this.examRequirements = this.normalizeExamRequirements(JSON.parse(cachedExamReqs));
                const cachedSchedules = localStorage.getItem('cmk-cache-schedules');
                if (cachedSchedules) this.studentSchedules = JSON.parse(cachedSchedules);
                const cachedPayments = localStorage.getItem('cmk-cache-payments');
                if (cachedPayments) this.paymentHistory = JSON.parse(cachedPayments);
                const cachedDebts = localStorage.getItem('cmk-cache-debts');
                if (cachedDebts) this.debtDetails = JSON.parse(cachedDebts);
                const cachedGrads = localStorage.getItem('cmk-cache-graduations');
                if (cachedGrads) this.graduations = JSON.parse(cachedGrads);
                if (
                    (Array.isArray(this.students) && this.students.length > 0) ||
                    (Array.isArray(this.paymentHistory) && this.paymentHistory.length > 0) ||
                    (Array.isArray(this.historyData) && this.historyData.length > 0)
                ) {
                    this.isInitialDataLoading = false;
                    this.isFetchingInitialData = false;
                }
            } catch(e) {}
        },

        updateLocalCache() {
            try {
                localStorage.setItem('cmk-cache-students', JSON.stringify(this.students));
                localStorage.setItem('cmk-cache-history', JSON.stringify(this.historyData));
                localStorage.setItem('cmk-cache-tiers', JSON.stringify(this.priceTiers));
                localStorage.setItem('cmk-cache-exam-tiers', JSON.stringify(this.examTiers));
                localStorage.setItem('cmk-cache-exam-reqs', JSON.stringify(this.examRequirements));
                localStorage.setItem('cmk-cache-schedules', JSON.stringify(this.studentSchedules));
                localStorage.setItem('cmk-cache-payments', JSON.stringify(this.paymentHistory));
                localStorage.setItem('cmk-cache-debts', JSON.stringify(this.debtDetails));
                localStorage.setItem('cmk-cache-graduations', JSON.stringify(this.graduations || []));
            } catch (e) {
                console.warn('No se pudo actualizar caché local (cuota/modo privado):', e);
            }
        },

        enqueueOfflineAction(action) {
            this.offlineQueue.push(action);
            try {
                localStorage.setItem('cmk-offline-queue', JSON.stringify(this.offlineQueue));
            } catch (e) {
                console.warn('No se pudo persistir cola offline:', e);
            }
        },

        async syncOfflineQueue() {
            if (this.syncingOfflineQueue || this.offlineQueue.length === 0 || !this.isOnline || !this.user) return;
            this.syncingOfflineQueue = true;

            const queue = [...this.offlineQueue];
            const remaining = [];
            let succeededCount = 0;
            let needsSettingsSync = false;

            try {
                for (let i = 0; i < queue.length; i++) {
                    const action = queue[i];
                    try {
                        if (action.type === 'saveSettings') {
                            needsSettingsSync = true;
                            succeededCount++;
                            continue;
                        }

                        let res = null;
                        if (action.type === 'upsertStudent') {
                            res = await this.supabase.from('tkd_students').upsert(action.payload);
                        } else if (action.type === 'updateStudent') {
                            res = await this.supabase.from('tkd_students').update(action.payload).eq('id', action.id);
                        } else if (action.type === 'deleteStudent') {
                            res = await this.supabase.from('tkd_students').delete().eq('id', action.id);
                        } else if (action.type === 'insertPayment') {
                            res = await this.supabase.from('tkd_payments').upsert(action.payload, { onConflict: 'id' });
                        } else if (action.type === 'voidPayment') {
                            res = await this.supabase.from('tkd_payments').update(action.payload).eq('id', action.id);
                        } else if (action.type === 'upsertCharges') {
                            if (Array.isArray(action.payload) && action.payload.length > 0) {
                                res = await this.supabase.from('tkd_student_charges').upsert(action.payload, { onConflict: 'student_id,month_key' });
                            }
                        } else if (action.type === 'upsertAttendance') {
                            if (Array.isArray(action.payload) && action.payload.length > 0) {
                                res = await this.supabase.from('tkd_attendance').upsert(action.payload, { onConflict: 'user_id,class_date,student_id' });
                            }
                        } else if (action.type === 'deleteAttendanceByDate') {
                            res = await this.supabase.from('tkd_attendance').delete().eq('user_id', action.userId || this.user.id).eq('class_date', action.classDate);
                        } else if (action.type === 'insertGraduations') {
                            if (Array.isArray(action.payload) && action.payload.length > 0) {
                                res = await this.supabase.from('tkd_graduations').insert(action.payload);
                            }
                        }

                        if (res && res.error) {
                            console.error('Sync error en acción:', action.type, res.error);
                            remaining.push(action);
                        } else {
                            succeededCount++;
                        }
                    } catch (e) {
                        console.error('Error de red sincronizando acción:', action.type, e);
                        remaining.push(action);
                    }
                }

                if (needsSettingsSync) {
                    const settingsOk = await this.saveSettingsToDB(true);
                    if (!settingsOk) {
                        remaining.push({ type: 'saveSettings' });
                    }
                }

                this.offlineQueue = remaining;
                try {
                    localStorage.setItem('cmk-offline-queue', JSON.stringify(remaining));
                } catch (e) {
                    console.warn('No se pudo actualizar cola offline en localStorage:', e);
                }

                if (remaining.length === 0 && succeededCount > 0) {
                    this.showToast('Sincronización completada');
                } else if (remaining.length > 0 && succeededCount > 0) {
                    this.showToast(`Sincronización parcial: ${remaining.length} operación${remaining.length > 1 ? 'es' : ''} pendiente${remaining.length > 1 ? 's' : ''}`);
                } else if (remaining.length > 0) {
                    this.showToast('No se pudo sincronizar con Supabase. Se reintentará al recuperar señal.');
                }
            } finally {
                this.syncingOfflineQueue = false;
            }
        },

        pickLatestSettingsRow(rows) {
            if (!Array.isArray(rows) || rows.length === 0) return null;
            if (rows.length === 1) return this.unwrapSettingsMeta(rows[0]);

            const rowTime = (row) => {
                const updated = Date.parse(row?.updated_at || '');
                if (!Number.isNaN(updated)) return updated;
                const created = Date.parse(row?.created_at || '');
                if (!Number.isNaN(created)) return created;
                return -1;
            };

            const withTime = rows.filter(r => rowTime(r) >= 0);
            const bestRow = withTime.length > 0
                ? withTime.reduce((best, row) => rowTime(row) > rowTime(best) ? row : best, withTime[0])
                : rows.reduce((best, row) => {
                    const bestHistory = Array.isArray(best?.history_data) ? best.history_data.length : 0;
                    const rowHistory = Array.isArray(row?.history_data) ? row.history_data.length : 0;
                    if (rowHistory > bestHistory) return row;
                    if (Number(row?.revenue || 0) > Number(best?.revenue || 0)) return row;
                    return best;
                }, rows[0]);

            return this.unwrapSettingsMeta(bestRow);
        },

        unwrapSettingsMeta(row) {
            if (!row) return null;
            const res = { ...row };
            // Extraer metadatos resilientes de history_data si están presentes
            const meta = Array.isArray(res.history_data) && res.history_data[0]?._cmk_meta ? res.history_data[0]._cmk_meta : null;
            if (meta) {
                if (!res.price_tiers && meta.price_tiers) res.price_tiers = meta.price_tiers;
                if (!res.exam_tiers && meta.exam_tiers) res.exam_tiers = meta.exam_tiers;
                if (!res.exam_requirements && meta.exam_requirements) res.exam_requirements = meta.exam_requirements;
                if (!res.schedules && meta.schedules) res.schedules = meta.schedules;

                const hasDebtDetails = res.debt_details && typeof res.debt_details === 'object' && Object.keys(res.debt_details).length > 0;
                const hasMetaDebtDetails = meta.debt_details && typeof meta.debt_details === 'object' && Object.keys(meta.debt_details).length > 0;
                if (!hasDebtDetails && hasMetaDebtDetails) {
                    res.debt_details = meta.debt_details;
                } else if (hasMetaDebtDetails) {
                    res.debt_details = { ...meta.debt_details, ...res.debt_details };
                }

                const hasPaymentHistory = Array.isArray(res.payment_history) && res.payment_history.length > 0;
                const hasMetaPaymentHistory = Array.isArray(meta.payment_history) && meta.payment_history.length > 0;
                if (!hasPaymentHistory && hasMetaPaymentHistory) {
                    res.payment_history = meta.payment_history;
                }
            }
            return res;
        },

        normalizeHistoryData(rawHistory) {
            if (!Array.isArray(rawHistory)) return [];
            return rawHistory.map(month => {
                const normalizedMonth = {
                    id: month?.id || this.createId(),
                    name: month?.name || '',
                    open: !!month?.open,
                    revenue: Number(month?.revenue || 0),
                    classes: Array.isArray(month?.classes) ? month.classes.map(clase => ({
                        id: clase?.id || '',
                        date: clase?.date || '',
                        dayOfWeek: clase?.dayOfWeek || 'Clase',
                        open: !!clase?.open,
                        attendees: Array.isArray(clase?.attendees)
                            ? clase.attendees.filter(Boolean)
                            : (typeof clase?.attendees === 'string' ? [clase.attendees] : []),
                        attendeeIds: Array.isArray(clase?.attendeeIds)
                            ? clase.attendeeIds.filter(Boolean)
                            : []
                    })) : []
                };
                normalizedMonth.classes = this.mergeDuplicateClasses(normalizedMonth.classes);
                return normalizedMonth;
            });
        },

        mergeDuplicateClasses(classes) {
            if (!Array.isArray(classes)) return [];
            const map = new Map();
            classes.forEach(clase => {
                const dateKey = (clase?.date || '').toString().trim().toLowerCase();
                const idKey = (clase?.id || '').toString().trim();
                const key = idKey !== '' ? ('id:' + idKey) : ('date:' + dateKey);
                if (!map.has(key)) {
                    map.set(key, {
                        id: idKey,
                        date: clase?.date || '',
                        dayOfWeek: clase?.dayOfWeek || 'Clase',
                        open: !!clase?.open,
                        attendees: Array.isArray(clase?.attendees) ? [...new Set(clase.attendees.filter(Boolean))] : [],
                        attendeeIds: Array.isArray(clase?.attendeeIds) ? [...new Set(clase.attendeeIds.filter(Boolean))] : []
                    });
                    return;
                }
                const current = map.get(key);
                const merged = {
                    id: current.id || idKey,
                    date: current.date || clase?.date || '',
                    dayOfWeek: current.dayOfWeek || clase?.dayOfWeek || 'Clase',
                    open: current.open || !!clase?.open,
                    attendees: [...new Set([...(current.attendees || []), ...((Array.isArray(clase?.attendees) ? clase.attendees : []).filter(Boolean))])],
                    attendeeIds: [...new Set([...(current.attendeeIds || []), ...((Array.isArray(clase?.attendeeIds) ? clase.attendeeIds : []).filter(Boolean))])]
                };
                map.set(key, merged);
            });
            return Array.from(map.values());
        },

        createId() {
            if (window.crypto && typeof window.crypto.randomUUID === 'function') {
                return window.crypto.randomUUID();
            }
            return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
        },

        // --- MAPEADORES Y OPERACIONES RELACIONALES ATÓMICAS (FASE 3) ---
        formatIsoDateToDisplayParts(isoDate) {
            const safeIso = String(isoDate || '').trim().slice(0, 10);
            const dt = /^\d{4}-\d{2}-\d{2}$/.test(safeIso)
                ? new Date(safeIso + 'T12:00:00Z')
                : new Date();
            const arOpts = { timeZone: 'America/Argentina/Buenos_Aires' };
            const rawMonth = dt.toLocaleDateString('es-AR', { ...arOpts, month: 'long', year: 'numeric' });
            const rawDisplay = dt.toLocaleDateString('es-AR', { ...arOpts, day: '2-digit', month: 'short' });
            const rawDay = dt.toLocaleDateString('es-AR', { ...arOpts, weekday: 'long' });
            return {
                monthName: rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1),
                displayDate: rawDisplay,
                dayOfWeek: rawDay.charAt(0).toUpperCase() + rawDay.slice(1)
            };
        },

        mapDbPaymentToUi(row = {}, studentsList = null) {
            const list = Array.isArray(studentsList) ? studentsList : (this.students || []);
            const createdDt = row.created_at ? new Date(row.created_at) : new Date();
            const safeCreated = Number.isNaN(createdDt.getTime()) ? new Date() : createdDt;
            const arOpts = { timeZone: 'America/Argentina/Buenos_Aires' };
            const displayDate = safeCreated.toLocaleDateString('es-AR', { ...arOpts, day: '2-digit', month: 'short', year: 'numeric' });
            const dayOfWeekRaw = safeCreated.toLocaleDateString('es-AR', { ...arOpts, weekday: 'long' });
            const monthRaw = safeCreated.toLocaleDateString('es-AR', { ...arOpts, month: 'long', year: 'numeric' });

            const matchedStudent = row.student_id
                ? list.find(s => s && String(s.id) === String(row.student_id))
                : null;
            const studentName = row.student_name || matchedStudent?.name || 'Alumno';
            const isVoided = row.status === 'voided';
            let voidedAtFormatted = null;
            let voidedTimestamp = null;
            if (isVoided && row.voided_at) {
                const vDt = new Date(row.voided_at);
                if (!Number.isNaN(vDt.getTime())) {
                    voidedTimestamp = vDt.getTime();
                    voidedAtFormatted = vDt.toLocaleDateString('es-AR', { ...arOpts, day: '2-digit', month: 'short', year: 'numeric' });
                }
            }

            const paymentType = row.payment_type || row.concept || 'Cuota Mensual';
            const concept = row.concept || paymentType;
            let annualFeeYear = null;
            if (paymentType === 'Matrícula / Libreta Anual') {
                const ym = String(concept).match(/\b(20\d{2})\b/);
                if (ym) annualFeeYear = Number(ym[1]);
            }

            return {
                id: row.id,
                receiptNumber: row.receipt_number || String(row.id || '').slice(-6).toUpperCase(),
                studentId: row.student_id ?? null,
                studentName,
                amount: Number(row.amount || 0),
                method: row.method || 'efectivo',
                type: paymentType,
                concept,
                ...(annualFeeYear ? { annualFeeYear } : {}),
                date: displayDate,
                dayOfWeek: dayOfWeekRaw.charAt(0).toUpperCase() + dayOfWeekRaw.slice(1),
                month: monthRaw.charAt(0).toUpperCase() + monthRaw.slice(1),
                balanceAfter: row.balance_after !== undefined && row.balance_after !== null ? Number(row.balance_after) : null,
                affectedMonthKeys: Array.isArray(row.months_covered) ? row.months_covered : [],
                voided: isVoided,
                ...(voidedAtFormatted ? { voidedAt: voidedAtFormatted } : {}),
                ...(voidedTimestamp ? { voidedTimestamp } : {}),
                timestamp: safeCreated.getTime()
            };
        },

        mapUiPaymentToDb(tx, userId = null) {
            const uid = userId || this.user?.id || null;
            const createdIso = tx.timestamp
                ? new Date(tx.timestamp).toISOString()
                : new Date().toISOString();
            const voidedIso = tx.voided
                ? (tx.voidedTimestamp ? new Date(tx.voidedTimestamp).toISOString() : new Date().toISOString())
                : null;
            return {
                id: String(tx.id || this.createId()),
                user_id: uid,
                student_id: tx.studentId ?? null,
                student_name: tx.studentName || null,
                receipt_number: tx.receiptNumber || String(tx.id || '').slice(-6).toUpperCase(),
                amount: Number(tx.amount || 0),
                method: tx.method || 'efectivo',
                concept: tx.concept || tx.type || 'Cuota Mensual',
                payment_type: tx.type || 'Cuota Mensual',
                months_covered: Array.isArray(tx.affectedMonthKeys) ? tx.affectedMonthKeys : [],
                balance_after: tx.balanceAfter !== undefined && tx.balanceAfter !== null ? Number(tx.balanceAfter) : null,
                status: tx.voided ? 'voided' : 'active',
                voided_at: voidedIso,
                created_at: createdIso
            };
        },

        mapDbChargesToDebtDetails(rows = []) {
            const map = {};
            (Array.isArray(rows) ? rows : []).forEach(r => {
                if (!r || !r.student_id || !r.month_key) return;
                const sid = r.student_id;
                if (!map[sid]) map[sid] = [];
                map[sid].push({
                    month: r.month_key,
                    label: r.label || this.getMonthLabel(r.month_key),
                    amount: Number(r.amount || 0),
                    paidAmount: Number(r.paid_amount || 0),
                    creditApplied: Number(r.credit_applied || 0),
                    ...(Number(r.family_discount_pct || 0) > 0 ? { familyDiscountPct: Number(r.family_discount_pct) } : {}),
                    ...(r.enrolled_this_month ? { enrolledThisMonth: true } : {}),
                    paid: !!r.paid,
                    ...(r.paid_at ? { paidAt: r.paid_at } : {})
                });
            });
            Object.keys(map).forEach(sid => {
                map[sid].sort((a, b) => String(a.month).localeCompare(String(b.month)));
            });
            return map;
        },

        mapStudentChargesToDbRows(studentId, entries = [], userId = null) {
            const uid = userId || this.user?.id || null;
            const byMonth = new Map();
            (Array.isArray(entries) ? entries : []).forEach(e => {
                if (!e || !/^\d{4}-\d{2}$/.test(String(e.month || ''))) return;
                byMonth.set(e.month, {
                    user_id: uid,
                    student_id: studentId,
                    month_key: e.month,
                    label: e.label || this.getMonthLabel(e.month),
                    amount: Number(e.amount || 0),
                    paid_amount: Number(e.paidAmount || 0),
                    credit_applied: Number(e.creditApplied || 0),
                    family_discount_pct: Number(e.familyDiscountPct || 0),
                    enrolled_this_month: !!e.enrolledThisMonth,
                    paid: !!e.paid,
                    paid_at: e.paid ? (e.paidAt || new Date().toISOString()) : null
                });
            });
            return Array.from(byMonth.values());
        },

        buildHistoryDataFromRelational(attendanceRows = [], paymentRows = [], studentsList = null) {
            const list = Array.isArray(studentsList) ? studentsList : (this.students || []);
            const nameById = new Map(list.map(s => [String(s.id), s.name]));
            const monthsMap = new Map(); // key: 'YYYY-MM' -> { key, id, name, open, revenue, classesMap }

            const ensureMonth = (monthKey, sampleIsoDate = null) => {
                if (!monthsMap.has(monthKey)) {
                    const labelDate = sampleIsoDate || `${monthKey}-15`;
                    const parts = this.formatIsoDateToDisplayParts(labelDate);
                    monthsMap.set(monthKey, {
                        key: monthKey,
                        id: 'month-' + monthKey,
                        name: parts.monthName,
                        open: false,
                        revenue: 0,
                        classesMap: new Map()
                    });
                }
                return monthsMap.get(monthKey);
            };

            // 1. Agrupar asistencias por fecha de clase
            (Array.isArray(attendanceRows) ? attendanceRows : []).forEach(row => {
                if (!row || !row.class_date || !row.student_id) return;
                const iso = String(row.class_date).trim().slice(0, 10);
                if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
                const monthKey = iso.slice(0, 7);
                const monthObj = ensureMonth(monthKey, iso);

                if (!monthObj.classesMap.has(iso)) {
                    const parts = this.formatIsoDateToDisplayParts(iso);
                    monthObj.classesMap.set(iso, {
                        id: iso,
                        date: parts.displayDate,
                        dayOfWeek: parts.dayOfWeek,
                        open: false,
                        attendeeIds: [],
                        attendees: []
                    });
                }
                const cls = monthObj.classesMap.get(iso);
                const sid = row.student_id;
                if (!cls.attendeeIds.some(x => String(x) === String(sid))) {
                    cls.attendeeIds.push(sid);
                    const sName = nameById.get(String(sid));
                    if (sName) cls.attendees.push(sName);
                }
            });

            // 2. Sumar recaudación mensual de pagos activos (no anulados)
            (Array.isArray(paymentRows) ? paymentRows : []).forEach(pay => {
                if (!pay || pay.status === 'voided' || pay.voided) return;
                const amt = Number(pay.amount || 0);
                if (amt <= 0) return;
                const dt = pay.created_at
                    ? new Date(pay.created_at)
                    : (pay.timestamp ? new Date(pay.timestamp) : new Date());
                if (Number.isNaN(dt.getTime())) return;
                const { monthKey, isoDate } = this.getArgentinaDateParts(dt);
                const monthObj = ensureMonth(monthKey, isoDate);
                monthObj.revenue = Number(monthObj.revenue || 0) + amt;
            });

            // 3. Ordenar meses y clases de más reciente a más antiguo
            const sortedMonths = Array.from(monthsMap.values())
                .sort((a, b) => b.key.localeCompare(a.key))
                .map((m, idx) => {
                    const classes = Array.from(m.classesMap.values())
                        .sort((a, b) => String(b.id).localeCompare(String(a.id)));
                    return {
                        id: m.id,
                        name: m.name,
                        open: idx === 0,
                        revenue: m.revenue,
                        classes
                    };
                });

            return sortedMonths;
        },

        async persistPayment(tx) {
            if (!this.user) return { ok: true };
            const dbRow = this.mapUiPaymentToDb(tx, this.user.id);
            if (!this.isOnline) {
                this.enqueueOfflineAction({ type: 'insertPayment', payload: dbRow });
                return { ok: true, offline: true };
            }
            const { error } = await this.supabase.from('tkd_payments').upsert(dbRow, { onConflict: 'id' });
            if (error) {
                console.error('Error guardando pago en tkd_payments:', error);
                return { ok: false, error };
            }
            return { ok: true };
        },

        async persistPaymentVoid(txId, voidedAtIso = null) {
            if (!this.user || !txId) return { ok: true };
            const payload = { status: 'voided', voided_at: voidedAtIso || new Date().toISOString() };
            if (!this.isOnline) {
                this.enqueueOfflineAction({ type: 'voidPayment', id: String(txId), payload });
                return { ok: true, offline: true };
            }
            const { error } = await this.supabase.from('tkd_payments').update(payload).eq('id', String(txId));
            if (error) {
                console.error('Error anulando pago en tkd_payments:', error);
                return { ok: false, error };
            }
            return { ok: true };
        },

        async persistStudentCharges(studentId, entries = null) {
            if (!this.user || !studentId) return { ok: true };
            const list = entries !== null ? entries : (this.debtDetails[studentId] || []);
            const rows = this.mapStudentChargesToDbRows(studentId, list, this.user.id);
            if (rows.length === 0) return { ok: true };
            if (!this.isOnline) {
                this.enqueueOfflineAction({ type: 'upsertCharges', payload: rows });
                return { ok: true, offline: true };
            }
            const { error } = await this.supabase.from('tkd_student_charges').upsert(rows, { onConflict: 'student_id,month_key' });
            if (error) {
                console.error('Error guardando cargos en tkd_student_charges:', error);
                return { ok: false, error };
            }
            return { ok: true };
        },

        async persistAttendanceRows(classDateIso, studentIds = []) {
            if (!this.user || !classDateIso || !Array.isArray(studentIds) || studentIds.length === 0) return { ok: true };
            const uniqueIds = [...new Set(studentIds.filter(Boolean))];
            const rows = uniqueIds.map(sid => ({
                user_id: this.user.id,
                class_date: classDateIso,
                student_id: sid
            }));
            if (!this.isOnline) {
                this.enqueueOfflineAction({ type: 'upsertAttendance', payload: rows });
                return { ok: true, offline: true };
            }
            const { error } = await this.supabase.from('tkd_attendance').upsert(rows, { onConflict: 'user_id,class_date,student_id' });
            if (error) {
                console.error('Error guardando asistencia en tkd_attendance:', error);
                return { ok: false, error };
            }
            return { ok: true };
        },

        async deleteAttendanceByDate(classDateIso) {
            if (!this.user || !classDateIso) return { ok: true };
            if (!this.isOnline) {
                this.enqueueOfflineAction({ type: 'deleteAttendanceByDate', userId: this.user.id, classDate: classDateIso });
                return { ok: true, offline: true };
            }
            const { error } = await this.supabase
                .from('tkd_attendance')
                .delete()
                .eq('user_id', this.user.id)
                .eq('class_date', classDateIso);
            if (error) {
                console.error('Error eliminando asistencia en tkd_attendance:', error);
                return { ok: false, error };
            }
            return { ok: true };
        },

        async persistGraduations(rows = []) {
            if (!this.user || !Array.isArray(rows) || rows.length === 0) return { ok: true };
            if (!this.isOnline) {
                this.enqueueOfflineAction({ type: 'insertGraduations', payload: rows });
                return { ok: true, offline: true };
            }
            const { error } = await this.supabase.from('tkd_graduations').insert(rows);
            if (error) {
                console.error('Error registrando graduaciones en tkd_graduations:', error);
                return { ok: false, error };
            }
            return { ok: true };
        },

        async saveSettingsToDB(force = false) {
            this.updateLocalCache();
            if (!this.user) return false;

            if (!this.isOnline && !force) {
                this.enqueueOfflineAction({ type: 'saveSettings' });
                return true;
            }

            const targetUserId = (this.userRole === 'student' && this.adminUserId) ? this.adminUserId : this.user.id;

            // Solo configuración pura — sin duplicar paymentHistory, debtDetails, historyData ni _cmk_meta
            const payload = {
                user_id: targetUserId,
                price_tiers: this.priceTiers,
                exam_tiers: this.examTiers,
                exam_requirements: this.examRequirements,
                schedules: this.studentSchedules,
                last_billed: this.lastBilled,
                admin_whatsapp: this.adminWhatsapp
            };

            const fallbackPayload = {
                user_id: targetUserId,
                price_tiers: this.priceTiers,
                exam_tiers: this.examTiers,
                schedules: this.studentSchedules,
                last_billed: this.lastBilled
            };

            try {
                const { data: updatedRows, error: updateError } = await this.supabase
                    .from('tkd_settings')
                    .update(payload)
                    .eq('user_id', targetUserId)
                    .select('user_id');

                if (updateError) {
                    const retryRes = await this.supabase
                        .from('tkd_settings')
                        .update(fallbackPayload)
                        .eq('user_id', targetUserId)
                        .select('user_id');

                    if (retryRes.error || !retryRes.data?.length) {
                        const { error: fallbackInsertErr } = await this.supabase.from('tkd_settings').insert(fallbackPayload);
                        if (fallbackInsertErr) {
                            console.error('Error guardando configuración (fallback):', fallbackInsertErr);
                            this.showToast('Error al guardar configuración en Supabase');
                            return false;
                        }
                    }
                } else if (!updatedRows || updatedRows.length === 0) {
                    const { error: insertError } = await this.supabase.from('tkd_settings').insert(payload);
                    if (insertError) {
                        const { error: simpleInsertError } = await this.supabase.from('tkd_settings').insert(fallbackPayload);
                        if (simpleInsertError) {
                            console.error('Error insertando configuración:', simpleInsertError);
                            this.showToast('Error al guardar configuración en Supabase');
                            return false;
                        }
                    }
                }
                return true;
            } catch (err) {
                console.error('Error de red en saveSettingsToDB:', err);
                this.showToast('Sin conexión: no se pudo guardar en Supabase');
                return false;
            }
        },

        getExamFeeForStudent(student) {
            if (!student) return Number(this.examTiers?.amarillos || 12000);
            const nextRank = (this.getNextRank(student.rank) || '').toLowerCase();
            if (nextRank.includes('amarillo')) return Number(this.examTiers?.amarillos || 12000);
            if (nextRank.includes('azul')) return Number(this.examTiers?.azules || 15000);
            if (nextRank.includes('rojo')) return Number(this.examTiers?.rojos || 18000);
            if (nextRank.includes('negro') || nextRank.includes('dan')) return Number(this.examTiers?.negros || 25000);
            return Number(this.examTiers?.amarillos || 12000);
        },

        openSettingsModal() {
            this.editTiers = {
                tier1: Number(this.priceTiers?.tier1) || 12500,
                tier2: Number(this.priceTiers?.tier2) || 15000,
                tier3: Number(this.priceTiers?.tier3) || 18000
            };
            this.editExamTiers = {
                amarillos: Number(this.examTiers?.amarillos) || 12000,
                azules: Number(this.examTiers?.azules) || 15000,
                rojos: Number(this.examTiers?.rojos) || 18000,
                negros: Number(this.examTiers?.negros) || 25000
            };
            this.editExamRequirements = JSON.parse(JSON.stringify(this.normalizeExamRequirements(this.examRequirements)));
            this.editSchedules = JSON.parse(JSON.stringify(this.studentSchedules || []));
            this.editAdminWhatsapp = this.adminWhatsapp || '5491138245582';
            this.settingsTab = 'tuition';
            this.showSettingsModal = true;
        },

        addScheduleRow() {
            this.editSchedules.push({ day: 'Sábado', time: '10:00 - 11:30', location: 'Dojo Principal' });
        },

        removeScheduleRow(index) {
            this.editSchedules.splice(index, 1);
        },

        async saveSettings() {
            this.priceTiers = {
                tier1: Number(this.editTiers.tier1) || 12500,
                tier2: Number(this.editTiers.tier2) || 15000,
                tier3: Number(this.editTiers.tier3) || 18000,
                lastApplied: Number(this.priceTiers.lastApplied) || 1
            };
            this.examTiers = {
                amarillos: Number(this.editExamTiers.amarillos) || 12000,
                azules: Number(this.editExamTiers.azules) || 15000,
                rojos: Number(this.editExamTiers.rojos) || 18000,
                negros: Number(this.editExamTiers.negros) || 25000
            };
            this.examRequirements = this.normalizeExamRequirements(this.editExamRequirements);
            this.studentSchedules = JSON.parse(JSON.stringify(this.editSchedules));
            // Guardar número de WhatsApp del profe (solo dígitos)
            const cleanWa = String(this.editAdminWhatsapp || '').replace(/\D/g, '');
            if (cleanWa.length >= 10) this.adminWhatsapp = cleanWa;
            this.editTiers = { ...this.priceTiers };
            this.editExamTiers = { ...this.examTiers };
            this.editExamRequirements = JSON.parse(JSON.stringify(this.examRequirements));
            
            this.updateLocalCache();
            const ok = await this.saveSettingsToDB(true);
            if (ok) {
                this.showSettingsModal = false;
                this.triggerHaptic('success');
                this.showToast('Ajustes guardados correctamente');
            }
        },

        showToast(msg, duration = 3500) {
            if (this.toastTimer) clearTimeout(this.toastTimer);
            this.toastMsg = msg;
            this.toastTimer = setTimeout(() => { this.toastMsg = ''; this.toastTimer = null; }, duration);
        },

        // --- CUOTAS ESCALONADAS Y DESCUENTO FAMILIAR ---
        applyFamilyDiscount(baseAmount, student) {
            const base = Number(baseAmount) || 0;
            if (base <= 0) return 0;
            const rawPct = Number(student?.family_discount_pct || 0);
            const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0;
            if (pct <= 0) return Math.round(base);
            return Math.round((base * (100 - pct)) / 100);
        },

        buildMonthlyFeeLabel(monthKey, student) {
            const baseLabel = this.getMonthLabel(monthKey);
            const rawPct = Number(student?.family_discount_pct || 0);
            const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0;
            if (pct > 0) {
                return `Cuota ${baseLabel} (Desc. familiar ${pct}%)`;
            }
            return baseLabel;
        },

        getCurrentTierAmount(student) {
            // Alumnos con cuota fija siempre usan su tuition como base
            let base = 0;
            if (student && student.cuota_fija) {
                base = Number(student.tuition) || 0;
            } else {
                const day = new Date().getDate();
                if (day <= 10) base = Number(this.priceTiers.tier1) || 12500;
                else if (day <= 20) base = Number(this.priceTiers.tier2) || 15000;
                else base = Number(this.priceTiers.tier3) || 18000;
            }
            return this.applyFamilyDiscount(base, student);
        },

        getCurrentTierLabel() {
            const day = new Date().getDate();
            if (day <= 10) return 'Días 1-10';
            if (day <= 20) return 'Días 11-20';
            return 'Días 21+';
        },

        // --- RECAUDACIÓN MENSUAL ---
        getCurrentMonthRevenue() {
            try {
                const dateObj = new Date();
                const currentMonthIdx = dateObj.getMonth();
                const currentYear = dateObj.getFullYear();
                const currentMonthName = dateObj.toLocaleDateString('es-AR', { month: 'long' }).toLowerCase();

                let total = 0;

                // 1. Buscar en historyData (caja por mes)
                const historyArray = Array.isArray(this.historyData) ? this.historyData : [];
                const monthGroup = historyArray.find(m => {
                    if (!m || typeof m.name !== 'string') return false;
                    const nameLower = m.name.toLowerCase();
                    return nameLower.includes(currentMonthName) || (nameLower.includes(String(currentYear)) && nameLower.includes(currentMonthName.slice(0, 4)));
                });

                if (monthGroup && typeof monthGroup.revenue === 'number' && monthGroup.revenue > 0) {
                    total = monthGroup.revenue;
                }

                // 2. Si historyData es 0 o hay transacciones en paymentHistory del mes actual
                if (total === 0 && Array.isArray(this.paymentHistory)) {
                    this.paymentHistory.forEach(tx => {
                        if (!tx || tx.voided) return;
                        const txDate = tx.timestamp ? new Date(tx.timestamp) : null;
                        if (txDate && txDate.getMonth() === currentMonthIdx && txDate.getFullYear() === currentYear) {
                            total += Number(tx.amount || 0);
                        } else if (tx.month && tx.month.toLowerCase().includes(currentMonthName)) {
                            total += Number(tx.amount || 0);
                        }
                    });
                }

                return total;
            } catch (error) {
                console.error("Error in getCurrentMonthRevenue:", error);
                return 0;
            }
        },


        addMonthlyRevenue(amount) {
            try {
                const dateObj = new Date();
                const monthName = dateObj.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
                if (!Array.isArray(this.historyData)) this.historyData = [];
                let monthGroup = this.historyData.find(m => m && typeof m.name === 'string' && m.name.toLowerCase() === monthName.toLowerCase());
                if (!monthGroup) {
                    monthGroup = { id: this.createId(), name: monthName, open: true, revenue: 0, classes: [] };
                    this.historyData.unshift(monthGroup);
                }
                monthGroup.revenue = Number(monthGroup.revenue || 0) + Number(amount);
                this.historyData = [...this.historyData];
            } catch (error) {
                console.error("Error in addMonthlyRevenue:", error);
            }
        },

        // --- UTILIDADES GLOBALES / HAPTICS ---
        triggerHaptic(type = 'light') {
            try {
                if (navigator.vibrate) {
                    if (type === 'light') navigator.vibrate(20);
                    else if (type === 'heavy') navigator.vibrate([30, 50, 30]);
                    else if (type === 'success') navigator.vibrate([10, 30, 20, 30, 10, 50, 20]);
                }
            } catch(e) {}
        },

        // --- DESGLOSE DE DEUDA MENSUAL Y SALDO A FAVOR ---
        findStudentById(studentId) {
            if (!studentId) return null;
            return this.students.find(st => st.id === studentId)
                || (this.linkedStudent?.id === studentId ? this.linkedStudent : null)
                || this.availableStudentsToLink?.find(st => st.id === studentId)
                || null;
        },

        getStudentCredit(studentId) {
            const s = this.findStudentById(studentId);
            const debt = Number(s?.debt || 0);
            return debt < 0 ? Math.abs(debt) : 0;
        },

        getTotalDojoDebt() {
            return (this.students || [])
                .filter(s => !s.archived && Number(s.debt || 0) > 0)
                .reduce((sum, s) => sum + Number(s.debt || 0), 0);
        },

        getMonthlyCollectionProgress() {
            const collected = Number(this.getCurrentMonthRevenue() || 0);
            const pendingDebt = Number(this.getTotalDojoDebt() || 0);
            const totalExpected = collected + pendingDebt;
            if (totalExpected <= 0) return 0;
            return Math.min(100, Math.round((collected / totalExpected) * 100));
        },

        markRecentlyPaid(studentId) {
            if (!studentId) return;
            this.recentlyPaidStudentId = studentId;
            if (this.recentlyPaidTimer) clearTimeout(this.recentlyPaidTimer);
            this.recentlyPaidTimer = setTimeout(() => {
                this.recentlyPaidStudentId = null;
                this.recentlyPaidTimer = null;
            }, 1500);
        },

        getProjectedPaymentCredit() {
            if (!this.paymentStudent) return 0;
            const currentBalance = Number(this.paymentStudent.debt || 0);
            const payAmt = Number(this.paymentAmount) || 0;
            if (payAmt <= 0) return 0;
            const resultingBalance = currentBalance - payAmt;
            return resultingBalance < 0 ? Math.abs(resultingBalance) : 0;
        },

        getStudentMonthlyDebts(studentId) {
            if (!studentId) return [];
            const s = this.findStudentById(studentId);
            const actualDebt = Number(s?.debt || 0);

            const hasDirectKey = Array.isArray(this.debtDetails[studentId]);
            const rawEntries = hasDirectKey
                ? this.debtDetails[studentId]
                : (Array.isArray(this.debtDetails[String(studentId)]) ? this.debtDetails[String(studentId)] : []);

            const isValidMonthKey = (m) => typeof m === 'string' && /^\d{4}-\d{2}$/.test(m);

            // Agrupar y consolidar entradas válidas por mes (YYYY-MM)
            const byMonth = new Map();
            const existingMonthKeys = new Set();
            let needsSync = !hasDirectKey && rawEntries.length > 0;

            for (const item of rawEntries) {
                if (!item || !isValidMonthKey(item.month)) {
                    needsSync = true;
                    continue;
                }
                const monthKey = item.month;
                const hasFamilyDiscountLabel = Number(item.familyDiscountPct || 0) > 0
                    || String(item.label || '').includes('Desc. familiar');
                const expectedLabel = hasFamilyDiscountLabel
                    ? (item.label || this.buildMonthlyFeeLabel(monthKey, { family_discount_pct: item.familyDiscountPct }))
                    : this.getMonthLabel(monthKey);
                const amount = Number(item.amount || 0);
                const paidAmount = Number(item.paidAmount || 0);
                const isPaid = !!item.paid;

                existingMonthKeys.add(monthKey);

                if (!byMonth.has(monthKey)) {
                    if (item.label !== expectedLabel) {
                        item.label = expectedLabel;
                    }
                    byMonth.set(monthKey, item);
                } else {
                    needsSync = true;
                    const existing = byMonth.get(monthKey);
                    existing.amount = Number(existing.amount || 0) + amount;
                    if (paidAmount > 0) {
                        existing.paidAmount = Number(existing.paidAmount || 0) + paidAmount;
                    }
                    existing.paid = !!existing.paid && isPaid;
                    existing.label = expectedLabel;
                }
            }

            let entries = Array.from(byMonth.values());
            const isSorted = entries.every((e, i) => i === 0 || entries[i - 1].month.localeCompare(e.month) <= 0);
            if (!isSorted) {
                entries.sort((a, b) => a.month.localeCompare(b.month));
                needsSync = true;
            }

            const unpaidEntries = entries.filter(d => !d.paid && Number(d.amount || 0) > 0);
            const unpaidTotal = unpaidEntries.reduce((sum, d) => sum + Number(d.amount || 0), 0);

            if (actualDebt <= 0 && unpaidTotal > 0) {
                // Alumno al día (0) o con saldo a favor (< 0): marcar cuotas anteriores como pagadas sin borrar el saldo a favor
                entries.forEach(e => { e.paid = true; });
                needsSync = true;
            } else if (actualDebt > 0 && unpaidTotal === 0) {
                // Reconstruir el desglose mes a mes en lugar de agrupar todo en 'Deuda anterior'
                const refKey = isValidMonthKey(this.lastBilled)
                    ? this.lastBilled
                    : this.getArgentinaDateParts().monthKey;
                const [refYear, refMonth] = refKey.split('-').map(Number);

                const currentTier = Number(this.priceTiers?.lastApplied) || 1;
                const monthlyFee = s?.cuota_fija
                    ? Number(s.tuition || 0)
                    : Number(this.priceTiers?.[`tier${currentTier}`] || this.priceTiers?.tier1 || s?.tuition || 0);

                let remaining = actualDebt;
                const generated = [];
                let offset = 0;

                while (remaining > 0 && offset < 24) {
                    const d = new Date(refYear, refMonth - 1 - offset, 1);
                    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                    offset++;

                    if (existingMonthKeys.has(monthKey)) continue;

                    const chunk = (monthlyFee > 0 && remaining > monthlyFee) ? monthlyFee : remaining;
                    generated.push({
                        month: monthKey,
                        label: this.getMonthLabel(monthKey),
                        amount: chunk,
                        paid: false
                    });
                    remaining -= chunk;
                }

                entries = [...entries, ...generated].sort((a, b) => a.month.localeCompare(b.month));
                needsSync = true;
            } else if (actualDebt > 0 && unpaidTotal > 0 && actualDebt !== unpaidTotal) {
                // Reconciliar diferencia entre BD (s.debt) y desglose mensual para que tarjeta y panel coincidan siempre
                if (actualDebt > unpaidTotal) {
                    let diff = actualDebt - unpaidTotal;
                    const currentTier = Number(this.priceTiers?.lastApplied) || 1;
                    const monthlyFee = s?.cuota_fija
                        ? Number(s.tuition || 0)
                        : Number(this.priceTiers?.[`tier${currentTier}`] || this.priceTiers?.tier1 || s?.tuition || 0);

                    const refKey = isValidMonthKey(this.lastBilled)
                        ? this.lastBilled
                        : this.getArgentinaDateParts().monthKey;
                    const [refYear, refMonth] = refKey.split('-').map(Number);

                    const generated = [];
                    let offset = 0;
                    while (monthlyFee > 0 && diff >= monthlyFee && offset < 24) {
                        const d = new Date(refYear, refMonth - 1 - offset, 1);
                        const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                        offset++;
                        if (existingMonthKeys.has(monthKey)) continue;
                        existingMonthKeys.add(monthKey);
                        generated.push({
                            month: monthKey,
                            label: this.getMonthLabel(monthKey),
                            amount: monthlyFee,
                            paid: false
                        });
                        diff -= monthlyFee;
                    }

                    if (diff > 0) {
                        const latestUnpaid = unpaidEntries[unpaidEntries.length - 1];
                        if (latestUnpaid) {
                            latestUnpaid.amount = Number(latestUnpaid.amount || 0) + diff;
                        }
                    }

                    if (generated.length > 0) {
                        entries = [...entries, ...generated].sort((a, b) => a.month.localeCompare(b.month));
                    }
                } else {
                    // actualDebt < unpaidTotal: descontar excedente FIFO sobre las cuotas impagas más antiguas
                    let excess = unpaidTotal - actualDebt;
                    for (const entry of unpaidEntries) {
                        if (excess <= 0) break;
                        const amt = Number(entry.amount || 0);
                        if (excess >= amt) {
                            excess -= amt;
                            entry.paid = true;
                            entry.paidAmount = Number(entry.paidAmount || 0) + amt;
                        } else {
                            entry.amount = amt - excess;
                            entry.paidAmount = Number(entry.paidAmount || 0) + excess;
                            excess = 0;
                        }
                    }
                }
                needsSync = true;
            }

            if (needsSync) {
                this.debtDetails[studentId] = entries;
            }

            return hasDirectKey && !needsSync ? rawEntries : entries;
        },

        getUnpaidMonths(studentId) {
            if (!studentId) return [];
            return this.getStudentMonthlyDebts(studentId).filter(d => !d.paid && Number(d.amount || 0) > 0);
        },

        getPaidMonths(studentId) {
            if (!studentId) return [];
            return this.getStudentMonthlyDebts(studentId).filter(d => d.paid);
        },

        calcStudentDebt(studentId) {
            if (!studentId) return 0;
            const s = this.findStudentById(studentId);
            const actualDebt = Number(s?.debt || 0);
            if (actualDebt <= 0) return 0;
            const unpaidEntries = this.getUnpaidMonths(studentId);
            const unpaidTotal = unpaidEntries.reduce((sum, d) => sum + Number(d.amount || 0), 0);
            return unpaidTotal > 0 ? unpaidTotal : actualDebt;
        },

        // --- SISTEMA DE TEMAS (LIGHT / DARK / SYSTEM) ---
        applyTheme() {
            let isDark = false;
            const mode = this.themeMode || 'light';
            this.theme = mode;
            if (mode === 'dark') isDark = true;
            else if (mode === 'system') isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            
            document.documentElement.classList.toggle('dark', isDark);
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) meta.setAttribute('content', isDark ? '#0f172a' : '#ffffff');
            localStorage.setItem('cmk-theme', mode);
        },

        setTheme(mode) {
            this.themeMode = mode;
            this.applyTheme();
        },

        toggleTheme() {
            const isDark = document.documentElement.classList.contains('dark');
            const next = isDark ? 'light' : 'dark';
            this.themeMode = next;
            this.applyTheme();
            this.showToast(`Modo ${next === 'dark' ? 'Oscuro' : 'Claro'} activado`);
        },

        getMonthLabel(monthKey) {
            if (monthKey === 'legacy') return 'Deuda anterior';
            const [year, month] = monthKey.split('-');
            const date = new Date(Number(year), Number(month) - 1);
            const formatted = date.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
            return formatted.charAt(0).toUpperCase() + formatted.slice(1);
        },

        migrateExistingDebts() {
            let migrated = false;
            const studentsToCheck = [...(this.students || [])];
            if (this.linkedStudent && !studentsToCheck.some(s => s.id === this.linkedStudent.id)) {
                studentsToCheck.push(this.linkedStudent);
            }
            for (let s of studentsToCheck) {
                const currentDebt = Number(s.debt || 0);
                const existingEntries = Array.isArray(this.debtDetails[s.id]) ? this.debtDetails[s.id] : [];
                const hasOnlyLegacy = existingEntries.some(d => d.month === 'legacy');
                const unpaidValidSum = existingEntries
                    .filter(d => !d.paid && /^\d{4}-\d{2}$/.test(d.month || '') && Number(d.amount || 0) > 0)
                    .reduce((sum, d) => sum + Number(d.amount || 0), 0);

                if (
                    (currentDebt > 0 && (unpaidValidSum !== currentDebt || hasOnlyLegacy))
                    || (currentDebt <= 0 && (unpaidValidSum > 0 || hasOnlyLegacy))
                ) {
                    this.debtDetails[s.id] = this.getStudentMonthlyDebts(s.id);
                    migrated = true;
                }
            }
            if (migrated) {
                this.debtDetails = { ...this.debtDetails };
            }
        },

        // --- NORMALIZACIÓN DE TELÉFONOS ARGENTINA PARA WHATSAPP ---
        normalizeArgentinaPhone(phone) {
            if (!phone) return '';
            let p = String(phone).replace(/\D/g, '');
            if (!p) return '';

            // Quitar prefijo internacional 00 si existe
            if (p.startsWith('00')) p = p.slice(2);

            // Si ya viene con 549 + 10 dígitos (ej: 5491138245582)
            if (p.startsWith('549')) {
                let rest = p.slice(3);
                if (rest.startsWith('0')) rest = rest.slice(1);
                // Quitar "15" intermedio tras código de área de 2, 3 o 4 dígitos si sobran 2 dígitos
                if (rest.length === 12) {
                    const m = rest.match(/^(\d{2,4})15(\d{6,8})$/);
                    if (m && (m[1].length + m[2].length === 10)) {
                        rest = m[1] + m[2];
                    }
                }
                return '549' + rest;
            }

            // Quitar 54 sin 9 para normalizar el resto de forma uniforme
            if (p.startsWith('54') && p.length >= 11) {
                p = p.slice(2);
            }

            // Quitar 0 inicial de larga distancia nacional (ej: 011, 0351)
            if (p.startsWith('0')) p = p.slice(1);

            // Quitar "15" inicial (ej: 15-5555-6666 -> 1155556666 en AMBA)
            if (p.startsWith('15') && p.length === 10) {
                p = '11' + p.slice(2);
            }

            // Quitar "15" intermedio tras código de área (ej: 351-15-6123456 o 11-15-55556666 -> 10 dígitos)
            if (p.length === 12) {
                const m = p.match(/^(\d{2,4})15(\d{6,8})$/);
                if (m && (m[1].length + m[2].length === 10)) {
                    p = m[1] + m[2];
                }
            }

            // Si tiene 8 dígitos locales sin código de área (AMBA), anteponer 11
            if (p.length === 8) {
                p = '11' + p;
            }

            return p.length >= 8 ? ('549' + p) : p;
        },

        buildWhatsAppUrl(phone, message = '') {
            const normalized = this.normalizeArgentinaPhone(phone);
            if (!normalized) return '#';
            return message
                ? 'https://wa.me/' + normalized + '?text=' + encodeURIComponent(message)
                : 'https://wa.me/' + normalized;
        },

        buildTelUrl(phone) {
            if (!phone) return '#';
            const raw = String(phone).trim();
            const hasPlus = raw.startsWith('+');
            const digits = raw.replace(/\D/g, '');
            if (digits.length < 6) return '#';
            return 'tel:' + (hasPlus ? '+' : '') + digits;
        },

        // --- NORMALIZACIÓN Y HELPERS DE FASE 2 ---
        normalizeStudentRecord(s = {}) {
            const yearRaw = s.annual_fee_year;
            const parsedYear = (yearRaw !== null && yearRaw !== undefined && yearRaw !== '' && !Number.isNaN(Number(yearRaw)))
                ? Number(yearRaw)
                : null;
            const discountRaw = Number(s.family_discount_pct || 0);
            const safeDiscount = Number.isFinite(discountRaw) ? Math.max(0, Math.min(100, discountRaw)) : 0;

            return {
                ...s,
                dni: s.dni || '',
                phone: s.phone || '',
                location: s.location || '',
                cuota_fija: !!s.cuota_fija,
                exam_paid: !!s.exam_paid,
                exam_paid_amount: Number(s.exam_paid_amount || 0),
                debt: Number(s.debt || 0),
                archived: !!s.archived,
                guardian_name: s.guardian_name || '',
                guardian_phone: s.guardian_phone || '',
                family_group_id: s.family_group_id || '',
                family_discount_pct: safeDiscount,
                emergency_contact_name: s.emergency_contact_name || '',
                emergency_contact_phone: s.emergency_contact_phone || '',
                medical_cert_expiry: s.medical_cert_expiry || '',
                last_exam_date: s.last_exam_date || '',
                annual_fee_year: parsedYear,
                annual_fee_amount: Number(s.annual_fee_amount || 0)
            };
        },

        getExistingFamilyGroups() {
            const set = new Set();
            (this.students || []).forEach(s => {
                const g = (s?.family_group_id || '').trim();
                if (g) set.add(g);
            });
            return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
        },

        onFamilyGroupChange() {
            const targetGroup = (this.form?.family_group_id || '').trim().toLowerCase();
            if (!targetGroup) return;
            const match = (this.students || []).find(s =>
                s &&
                s.id !== this.form.id &&
                (s.family_group_id || '').trim().toLowerCase() === targetGroup &&
                ((s.guardian_name || '').trim() || (s.guardian_phone || '').trim())
            );
            if (!match) return;
            if (!(this.form.guardian_name || '').trim() && (match.guardian_name || '').trim()) {
                this.form.guardian_name = match.guardian_name;
            }
            if (!(this.form.guardian_phone || '').trim() && (match.guardian_phone || '').trim()) {
                this.form.guardian_phone = match.guardian_phone;
            }
        },

        get familyGroups() {
            const map = new Map();
            (this.students || []).forEach(s => {
                if (!s || s.archived) return;
                const rawGroup = (s.family_group_id || '').trim();
                if (!rawGroup) return;
                const key = rawGroup.toLowerCase();
                if (!map.has(key)) {
                    map.set(key, {
                        id: key,
                        name: rawGroup,
                        guardianName: '',
                        guardianPhone: '',
                        members: [],
                        totalDebt: 0,
                        totalCredit: 0,
                        netBalance: 0
                    });
                }
                const grp = map.get(key);
                if (!grp.guardianName && (s.guardian_name || '').trim()) grp.guardianName = s.guardian_name.trim();
                if (!grp.guardianPhone && (s.guardian_phone || '').trim()) grp.guardianPhone = s.guardian_phone.trim();

                const debt = this.calcStudentDebt(s.id);
                const credit = this.getStudentCredit(s.id);
                const unpaidMonths = this.getUnpaidMonths(s.id);
                grp.members.push({
                    student: s,
                    debt,
                    credit,
                    unpaidMonths,
                    discountPct: Number(s.family_discount_pct || 0)
                });
                grp.totalDebt += debt;
                grp.totalCredit += credit;
                grp.netBalance = grp.totalDebt - grp.totalCredit;
            });

            const q = (this.search || '').trim().toLowerCase();
            return Array.from(map.values())
                .filter(grp => {
                    if (!q) return true;
                    if (grp.name.toLowerCase().includes(q)) return true;
                    if (grp.guardianName.toLowerCase().includes(q)) return true;
                    return grp.members.some(m => (m.student.name || '').toLowerCase().includes(q));
                })
                .sort((a, b) => a.name.localeCompare(b.name, 'es'));
        },

        buildFamilyWhatsAppMessage(familyGroupId) {
            const targetKey = (familyGroupId || '').trim().toLowerCase();
            if (!targetKey) return '';
            const allGroups = [];
            const map = new Map();
            (this.students || []).forEach(s => {
                if (!s || s.archived) return;
                const rawGroup = (s.family_group_id || '').trim();
                if (!rawGroup || rawGroup.toLowerCase() !== targetKey) return;
                if (!map.has(targetKey)) {
                    const g = {
                        name: rawGroup,
                        guardianName: '',
                        guardianPhone: '',
                        members: [],
                        totalDebt: 0,
                        totalCredit: 0
                    };
                    map.set(targetKey, g);
                    allGroups.push(g);
                }
                const grp = map.get(targetKey);
                if (!grp.guardianName && (s.guardian_name || '').trim()) grp.guardianName = s.guardian_name.trim();
                if (!grp.guardianPhone && (s.guardian_phone || '').trim()) grp.guardianPhone = s.guardian_phone.trim();
                const debt = this.calcStudentDebt(s.id);
                const credit = this.getStudentCredit(s.id);
                const unpaidMonths = this.getUnpaidMonths(s.id);
                grp.members.push({ student: s, debt, credit, unpaidMonths });
                grp.totalDebt += debt;
                grp.totalCredit += credit;
            });

            const group = allGroups[0];
            if (!group || group.members.length === 0) return '';

            const greetingName = group.guardianName
                ? group.guardianName.trim().split(' ')[0]
                : group.name;

            const memberBlocks = group.members.map(m => {
                const header = `👤 *${m.student.name}* (${m.student.rank || 'Alumno'})`;
                if (m.debt > 0) {
                    const detailLines = m.unpaidMonths.length > 0
                        ? m.unpaidMonths.map(d => `   • ${d.label}: ${this.formatMoney(d.amount)}`).join('\n')
                        : `   • Saldo pendiente: ${this.formatMoney(m.debt)}`;
                    return `${header}\n${detailLines}\n   Subtotal: *${this.formatMoney(m.debt)}*`;
                }
                if (m.credit > 0) {
                    return `${header}\n   • Al día ✓ (Saldo a favor: ${this.formatMoney(m.credit)})`;
                }
                return `${header}\n   • Al día ✓`;
            });

            const net = group.totalDebt - group.totalCredit;
            let totalLine = '✅ *Estado familiar:* Toda la familia está al día.';
            if (net > 0) {
                totalLine = `*Total consolidado a abonar:* ${this.formatMoney(net)}`;
            } else if (net < 0) {
                totalLine = `*Saldo a favor consolidado:* ${this.formatMoney(Math.abs(net))}`;
            }

            return `🥋 *Taekwondo Chang Moo Kwan*\n`
                + `*Resumen Familiar — ${group.name}*\n\n`
                + `Hola ${greetingName}! Te comparto el estado de cuotas actualizado de tu grupo familiar:\n\n`
                + memberBlocks.join('\n\n') + `\n\n`
                + `${totalLine}\n\n`
                + `¡Muchas gracias! 🙏🥋`;
        },

        buildFamilyWhatsAppUrl(familyGroupId) {
            const targetKey = (familyGroupId || '').trim().toLowerCase();
            if (!targetKey) return '#';
            const memberWithGuardianPhone = (this.students || []).find(s =>
                s && !s.archived &&
                (s.family_group_id || '').trim().toLowerCase() === targetKey &&
                (s.guardian_phone || '').trim()
            );
            if (!memberWithGuardianPhone) return '#';
            const msg = this.buildFamilyWhatsAppMessage(familyGroupId);
            if (!msg) return '#';
            return this.buildWhatsAppUrl(memberWithGuardianPhone.guardian_phone, msg);
        },

        // --- MOTOR DE ELEGIBILIDAD PARA EXÁMENES ---
        normalizeExamRequirements(raw = {}) {
            const defaults = {
                'Blanco': { minMonths: 3, minClasses: 16 },
                'Amarillo': { minMonths: 3, minClasses: 18 },
                'Amarillo Int.': { minMonths: 4, minClasses: 20 },
                'Amarillo Avz.': { minMonths: 4, minClasses: 22 },
                'Azul': { minMonths: 5, minClasses: 26 },
                'Azul Int.': { minMonths: 5, minClasses: 28 },
                'Azul Avz.': { minMonths: 6, minClasses: 32 },
                'Rojo': { minMonths: 6, minClasses: 36 },
                'Rojo Avz.': { minMonths: 12, minClasses: 60 },
                'Negro': { minMonths: 12, minClasses: 60 }
            };
            const result = {};
            const rankKeys = Array.isArray(this.ranks) && this.ranks.length > 0 ? this.ranks : Object.keys(defaults);
            rankKeys.forEach(rank => {
                const def = defaults[rank] || { minMonths: 3, minClasses: 16 };
                const src = raw && typeof raw === 'object' ? raw[rank] : null;
                result[rank] = {
                    minMonths: src && src.minMonths !== undefined && src.minMonths !== '' ? Math.max(0, Number(src.minMonths) || 0) : def.minMonths,
                    minClasses: src && src.minClasses !== undefined && src.minClasses !== '' ? Math.max(0, Number(src.minClasses) || 0) : def.minClasses
                };
            });
            return result;
        },

        getExamEligibility(student, referenceIsoDate = null) {
            const rank = student?.rank || 'Blanco';
            const reqMap = this.examRequirements || this.normalizeExamRequirements();
            const req = reqMap[rank] || { minMonths: 3, minClasses: 16 };
            const requiredMonths = Math.max(0, Number(req.minMonths) || 0);
            const requiredClasses = Math.max(0, Number(req.minClasses) || 0);

            if (!student || !student.last_exam_date) {
                return {
                    status: 'missing_date',
                    attendedClasses: 0,
                    requiredClasses,
                    monthsInRank: 0,
                    requiredMonths,
                    missingClasses: requiredClasses,
                    missingMonths: requiredMonths
                };
            }

            const lastExamIso = String(student.last_exam_date).trim().slice(0, 10);
            const examMs = this.parseIsoDateToUtcMs(lastExamIso);
            const refIso = referenceIsoDate || this.getArgentinaDateParts().isoDate;
            const refMs = this.parseIsoDateToUtcMs(refIso);

            if (examMs === null || refMs === null) {
                return {
                    status: 'missing_date',
                    attendedClasses: 0,
                    requiredClasses,
                    monthsInRank: 0,
                    requiredMonths,
                    missingClasses: requiredClasses,
                    missingMonths: requiredMonths
                };
            }

            const [ey, em, ed] = lastExamIso.split('-').map(Number);
            const [ry, rm, rd] = refIso.split('-').map(Number);
            let monthsInRank = (ry - ey) * 12 + (rm - em) - (rd < ed ? 1 : 0);
            if (monthsInRank < 0) monthsInRank = 0;

            const studentId = student.id;
            const studentNameNorm = (student.name || '').trim().toLowerCase();
            const countedClassDates = new Set();

            (this.historyData || []).forEach(month => {
                if (!month || !Array.isArray(month.classes)) return;
                month.classes.forEach(clase => {
                    if (!clase) return;
                    const classIso = typeof clase.id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(clase.id.trim())
                        ? clase.id.trim()
                        : null;
                    if (!classIso) return;
                    const classMs = this.parseIsoDateToUtcMs(classIso);
                    if (classMs === null || classMs < examMs || classMs > refMs) return;

                    let attended = false;
                    if (Array.isArray(clase.attendeeIds) && clase.attendeeIds.length > 0) {
                        attended = clase.attendeeIds.includes(studentId) || clase.attendeeIds.includes(String(studentId));
                    } else if (studentNameNorm && Array.isArray(clase.attendees)) {
                        attended = clase.attendees.some(n => (n || '').trim().toLowerCase() === studentNameNorm);
                    }
                    if (attended) {
                        countedClassDates.add(classIso);
                    }
                });
            });

            const attendedClasses = countedClassDates.size;
            const missingClasses = Math.max(0, requiredClasses - attendedClasses);
            const missingMonths = Math.max(0, requiredMonths - monthsInRank);
            const status = (missingClasses === 0 && missingMonths === 0) ? 'eligible' : 'partial';

            return {
                status,
                attendedClasses,
                requiredClasses,
                monthsInRank,
                requiredMonths,
                missingClasses,
                missingMonths
            };
        },

        getExamEligibilityBadgeText(elig) {
            if (!elig || elig.status === 'missing_date') return 'Sin fecha de último examen';
            if (elig.status === 'eligible') return 'Apto para rendir';
            const parts = [];
            if (elig.missingClasses > 0) {
                parts.push(`${elig.missingClasses} ${elig.missingClasses === 1 ? 'clase' : 'clases'}`);
            }
            if (elig.missingMonths > 0) {
                parts.push(`${elig.missingMonths} ${elig.missingMonths === 1 ? 'mes' : 'meses'}`);
            }
            return `Faltan ${parts.join(' / ')}`;
        },

        getCurrentYear() {
            return this.getArgentinaDateParts().year;
        },

        parseIsoDateToUtcMs(isoDate) {
            if (!isoDate || typeof isoDate !== 'string') return null;
            const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (!m) return null;
            const year = Number(m[1]);
            const month = Number(m[2]);
            const day = Number(m[3]);
            const dt = new Date(Date.UTC(year, month - 1, day));
            if (
                dt.getUTCFullYear() !== year ||
                dt.getUTCMonth() !== month - 1 ||
                dt.getUTCDate() !== day
            ) {
                return null;
            }
            return dt.getTime();
        },

        getMedicalCertStatus(student, referenceIsoDate = null) {
            if (!student || !student.medical_cert_expiry) return 'missing';
            const expiryMs = this.parseIsoDateToUtcMs(String(student.medical_cert_expiry).slice(0, 10));
            if (expiryMs === null) return 'missing';

            const refIso = referenceIsoDate || this.getArgentinaDateParts().isoDate;
            const refMs = this.parseIsoDateToUtcMs(refIso);
            if (refMs === null) return 'missing';

            const diffDays = Math.floor((expiryMs - refMs) / 86400000);
            if (diffDays < 0) return 'expired';
            if (diffDays <= 30) return 'expiring';
            return 'valid';
        },

        formatIsoDateShort(isoDate) {
            if (!isoDate || typeof isoDate !== 'string') return '';
            const m = isoDate.trim().slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (!m) return isoDate;
            return `${m[3]}/${m[2]}/${m[1]}`;
        },

        getMedicalCertBadgeInfo(student, referenceIsoDate = null) {
            const status = this.getMedicalCertStatus(student, referenceIsoDate);
            const expiryFormatted = this.formatIsoDateShort(student?.medical_cert_expiry);
            if (status === 'valid') {
                return {
                    status,
                    label: `Apto vigente (${expiryFormatted})`,
                    shortLabel: 'Apto OK',
                    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/40',
                    dotClass: 'bg-emerald-500',
                    icon: 'fa-solid fa-heart-circle-check',
                    expiryFormatted
                };
            }
            if (status === 'expiring') {
                return {
                    status,
                    label: `Apto por vencer (${expiryFormatted})`,
                    shortLabel: 'Apto ≤30d',
                    badgeClass: 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-400/50',
                    dotClass: 'bg-amber-500',
                    icon: 'fa-solid fa-heart-circle-exclamation',
                    expiryFormatted
                };
            }
            if (status === 'expired') {
                return {
                    status,
                    label: `Apto vencido (${expiryFormatted})`,
                    shortLabel: 'Apto Vencido',
                    badgeClass: 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-400/40',
                    dotClass: 'bg-red-500',
                    icon: 'fa-solid fa-heart-circle-xmark',
                    expiryFormatted
                };
            }
            return {
                status: 'missing',
                label: 'Sin apto físico cargado',
                shortLabel: 'Sin Apto',
                badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/30',
                dotClass: 'bg-slate-400',
                icon: 'fa-solid fa-file-medical',
                expiryFormatted: ''
            };
        },

        isAnnualFeePaid(student, currentYear = null) {
            if (!student) return false;
            const targetYear = currentYear !== null && currentYear !== undefined
                ? Number(currentYear)
                : this.getCurrentYear();
            return Number(student.annual_fee_year) === targetYear;
        },

        getAnnualFeeStatus(student, currentYear = null) {
            const targetYear = currentYear !== null && currentYear !== undefined
                ? Number(currentYear)
                : this.getCurrentYear();
            const paid = this.isAnnualFeePaid(student, targetYear);
            const amount = paid ? Number(student?.annual_fee_amount || 0) : 0;
            return {
                paid,
                year: targetYear,
                amount,
                label: paid ? `Matrícula ${targetYear} Paga` : `Matrícula ${targetYear} Pendiente`
            };
        },

        buildAnnualFeePaymentRecord(student, amount, method = 'efectivo', currentYear = null, dateObj = new Date()) {
            const targetYear = currentYear !== null && currentYear !== undefined
                ? Number(currentYear)
                : this.getArgentinaDateParts(dateObj).year;
            const numAmount = Number(amount) || 0;
            const arOpts = { timeZone: 'America/Argentina/Buenos_Aires' };
            const displayDate = dateObj.toLocaleDateString('es-AR', { ...arOpts, day: '2-digit', month: 'short', year: 'numeric' });
            const dayOfWeek = dateObj.toLocaleDateString('es-AR', { ...arOpts, weekday: 'long' });
            const monthName = dateObj.toLocaleDateString('es-AR', { ...arOpts, month: 'long', year: 'numeric' });
            const txId = this.createId();

            return {
                studentPatch: {
                    annual_fee_year: targetYear,
                    annual_fee_amount: numAmount
                },
                tx: {
                    id: txId,
                    receiptNumber: String(txId).slice(-6).toUpperCase(),
                    studentId: student.id,
                    studentName: student.name,
                    amount: numAmount,
                    type: 'Matrícula / Libreta Anual',
                    concept: `Matrícula / Libreta Anual ${targetYear}`,
                    annualFeeYear: targetYear,
                    method: method || 'efectivo',
                    date: displayDate,
                    dayOfWeek: dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1),
                    month: monthName.charAt(0).toUpperCase() + monthName.slice(1),
                    timestamp: dateObj.getTime()
                }
            };
        },

        buildWhatsAppDebtUrl(student) {
            if (!student || !student.phone) return '#';
            const firstName = (student.name || '').trim().split(' ')[0];
            const credit = this.getStudentCredit(student.id);

            if (credit > 0) {
                const msg = `🥋 *Taekwondo Chang Moo Kwan*\n\n`
                    + `Hola ${firstName}! Te confirmamos que estás al día con tus cuotas y contás con un *saldo a favor de ${this.formatMoney(credit)}* para la próxima cuota.\n\n`
                    + `¡Muchas gracias! 🙏🥋`;
                return this.buildWhatsAppUrl(student.phone, msg);
            }

            const unpaid = this.getUnpaidMonths(student.id);
            if (unpaid.length === 0) return '#';

            const lines = unpaid.map(d => `• ${d.label}: ${this.formatMoney(d.amount)}`);
            const total = unpaid.reduce((sum, d) => sum + Number(d.amount || 0), 0);

            const msg = `🥋 *Taekwondo Chang Moo Kwan*\n\n`
                + `Hola ${firstName}! Te paso el detalle de tus cuotas pendientes:\n\n`
                + lines.join('\n') + `\n\n`
                + `*Total a abonar:* ${this.formatMoney(total)}\n\n`
                + `¡Muchas gracias! 🙏🥋`;

            return this.buildWhatsAppUrl(student.phone, msg);
        },

        // --- COMPROBANTE DIGITAL DE PAGO POR WHATSAPP ---
        buildWhatsAppReceiptUrl(tx) {
            if (!tx) return '#';
            const student = this.findStudentById(tx.studentId)
                || this.students.find(s => (s.name || '').trim().toLowerCase() === (tx.studentName || '').trim().toLowerCase());
            if (!student || !student.phone) return '#';

            const firstName = (student.name || tx.studentName || '').trim().split(' ')[0];
            const methodLabel = tx.method === 'transferencia' ? 'Transferencia' : 'Efectivo';
            const conceptLabel = tx.concept || tx.type || 'Cuota Mensual';
            const receiptCode = tx.receiptNumber || String(tx.id || '').slice(-6).toUpperCase();
            const balance = (tx.balanceAfter !== undefined && tx.balanceAfter !== null)
                ? Number(tx.balanceAfter)
                : Number(student.debt || 0);

            let balanceLine = '• *Estado:* Cuota al día ✓';
            if (tx.type === 'Matrícula / Libreta Anual') {
                balanceLine = `• *Estado:* Matrícula ${tx.annualFeeYear || ''} abonada ✓`;
            } else if (balance < 0) {
                balanceLine = `• *Saldo a favor:* ${this.formatMoney(Math.abs(balance))} (para la próxima cuota)`;
            } else if (balance > 0) {
                balanceLine = `• *Saldo restante:* ${this.formatMoney(balance)}`;
            }

            const msg = `🥋 *COMPROBANTE DE PAGO*\n`
                + `*Taekwondo Chang Moo Kwan*\n\n`
                + `Hola ${firstName}! Confirmamos la recepción de tu pago:\n\n`
                + `• *Recibo:* #${receiptCode}\n`
                + `• *Fecha:* ${tx.date || '-'}\n`
                + `• *Alumno:* ${tx.studentName || student.name}\n`
                + `• *Concepto:* ${conceptLabel}\n`
                + `• *Monto abonado:* ${this.formatMoney(tx.amount)}\n`
                + `• *Método:* ${methodLabel}\n`
                + `${balanceLine}\n\n`
                + `¡Muchas gracias! 🙏🥋`;

            return this.buildWhatsAppUrl(student.phone, msg);
        },

        // --- EXPORTACIÓN A CSV / EXCEL (UTF-8 CON BOM) ---
        downloadCSV(filename, headers, rows) {
            const escapeCell = (val) => {
                const str = val === null || val === undefined ? '' : String(val);
                if (/[",;\n\r]/.test(str)) {
                    return '"' + str.replace(/"/g, '""') + '"';
                }
                return str;
            };
            const csvLines = [
                headers.map(escapeCell).join(','),
                ...rows.map(row => row.map(escapeCell).join(','))
            ];
            const csvContent = '\uFEFF' + csvLines.join('\r\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        },

        exportStudentsCSV() {
            const { isoDate } = this.getArgentinaDateParts();
            const headers = ['Nombre', 'DNI', 'Cinturón', 'Teléfono', 'Cuota Mensual', 'Deuda', 'Saldo a Favor', 'Estado'];
            const rows = (this.students || []).map(s => {
                const debt = this.calcStudentDebt(s.id);
                const credit = this.getStudentCredit(s.id);
                const status = s.archived ? 'Archivado' : (debt > 0 ? 'Con deuda' : (credit > 0 ? 'Saldo a favor' : 'Al día'));
                const fee = s.cuota_fija ? Number(s.tuition || 0) : this.getCurrentTierAmount(s);
                return [
                    s.name || '',
                    s.dni || '',
                    s.rank || '',
                    s.phone || '',
                    fee,
                    debt,
                    credit,
                    status
                ];
            });
            this.downloadCSV(`alumnos-taekwondo-${isoDate}.csv`, headers, rows);
            this.showToast(`Nómina exportada (${rows.length} alumnos)`);
        },

        exportPaymentsCSV(onlyCurrentMonth = false) {
            const { isoDate, year: curYear, month: curMonth } = this.getArgentinaDateParts();
            const currentMonthLabel = new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' }).toLowerCase();
            const list = (this.paymentHistory || []).filter(tx => {
                if (!tx) return false;
                if (!onlyCurrentMonth) return true;
                if (tx.timestamp) {
                    const p = this.getArgentinaDateParts(new Date(tx.timestamp));
                    if (p.year === curYear && p.month === curMonth) return true;
                }
                return (tx.month || '').toLowerCase() === currentMonthLabel;
            });

            const headers = ['Recibo', 'Fecha', 'Día', 'Mes', 'Alumno', 'Concepto', 'Método', 'Monto', 'Estado', 'Fecha Anulación'];
            const rows = list.map(tx => [
                tx.receiptNumber || String(tx.id || '').slice(-6).toUpperCase(),
                tx.date || '',
                tx.dayOfWeek || '',
                tx.month || '',
                tx.studentName || '',
                tx.concept || tx.type || '',
                tx.method === 'transferencia' ? 'Transferencia' : 'Efectivo',
                Number(tx.amount || 0),
                tx.voided ? 'Anulado' : 'Activo',
                tx.voidedAt || ''
            ]);
            const suffix = onlyCurrentMonth ? 'mes-actual' : 'completo';
            this.downloadCSV(`caja-cobros-${suffix}-${isoDate}.csv`, headers, rows);
            this.showToast(`Caja exportada (${rows.length} movimientos)`);
        },

        exportAttendanceCSV() {
            const { isoDate } = this.getArgentinaDateParts();
            const headers = ['Mes', 'Fecha', 'Fecha ISO', 'Día', 'Cantidad Presentes', 'Alumnos Presentes'];
            const rows = [];
            for (const month of (this.historyData || [])) {
                if (!Array.isArray(month.classes)) continue;
                for (const clase of month.classes) {
                    const names = this.getClassAttendeeNames(clase);
                    rows.push([
                        month.name || '',
                        clase.date || '',
                        clase.id || '',
                        clase.dayOfWeek || '',
                        names.length,
                        names.join(' | ')
                    ]);
                }
            }
            this.downloadCSV(`asistencias-taekwondo-${isoDate}.csv`, headers, rows);
            this.showToast(`Asistencias exportadas (${rows.length} clases)`);
        },

        // --- MOTOR DE MESES ---
        getMonthsBetweenKeys(fromKey, toKey) {
            const isValid = (k) => typeof k === 'string' && /^\d{4}-\d{2}$/.test(k);
            if (!isValid(toKey)) return [];
            if (!isValid(fromKey)) return [toKey];
            const [fy, fm] = fromKey.split('-').map(Number);
            const [ty, tm] = toKey.split('-').map(Number);
            const startTotal = fy * 12 + (fm - 1);
            const endTotal = ty * 12 + (tm - 1);
            if (endTotal <= startTotal) return [];

            const months = [];
            const maxMonths = Math.min(endTotal - startTotal, 12);
            const firstTotal = endTotal - maxMonths + 1;
            for (let t = firstTotal; t <= endTotal; t++) {
                const y = Math.floor(t / 12);
                const m = (t % 12) + 1;
                months.push(`${y}-${String(m).padStart(2, '0')}`);
            }
            return months;
        },

        async checkNewMonthBilling() {
            if (this.billingInProgress || !this.isOnline) return;
            this.billingInProgress = true;
            const { monthKey: currentMonthKey } = this.getArgentinaDateParts();

            try {
                if (this.lastBilled && this.lastBilled !== currentMonthKey && this.students.length > 0) {
                    const monthsToBill = this.getMonthsBetweenKeys(this.lastBilled, currentMonthKey);
                    if (monthsToBill.length > 0) {
                        const previousDebts = new Map(this.students.map(s => [s.id, Number(s.debt || 0)]));
                        const previousDebtDetails = JSON.parse(JSON.stringify(this.debtDetails || {}));
                        const previousLastBilled = this.lastBilled;

                        for (const s of this.students) {
                            if (s.archived) continue; // No facturar a archivados
                            const baseMonthlyAmount = s.cuota_fija ? Number(s.tuition) : Number(this.priceTiers.tier1);
                            const monthlyAmount = this.applyFamilyDiscount(baseMonthlyAmount, s);
                            const discountPct = Number(s.family_discount_pct || 0);
                            if (!Array.isArray(this.debtDetails[s.id])) this.debtDetails[s.id] = [];

                            let studentChanged = false;
                            for (const mKey of monthsToBill) {
                                const alreadyExists = this.debtDetails[s.id].some(d => d && d.month === mKey);
                                if (alreadyExists) continue;

                                const prevBalance = Number(s.debt || 0);
                                const availableCredit = prevBalance < 0 ? Math.abs(prevBalance) : 0;
                                const monthLabel = this.buildMonthlyFeeLabel(mKey, s);
                                s.debt = prevBalance + monthlyAmount;

                                if (availableCredit >= monthlyAmount) {
                                    // El saldo a favor cubre toda la cuota del nuevo mes
                                    this.debtDetails[s.id].push({
                                        month: mKey,
                                        label: monthLabel,
                                        amount: 0,
                                        paid: true,
                                        paidAmount: monthlyAmount,
                                        creditApplied: monthlyAmount,
                                        ...(discountPct > 0 ? { familyDiscountPct: discountPct } : {})
                                    });
                                } else if (availableCredit > 0) {
                                    // El saldo a favor cubre parcialmente la cuota nueva
                                    const remainingToPay = monthlyAmount - availableCredit;
                                    this.debtDetails[s.id].push({
                                        month: mKey,
                                        label: monthLabel,
                                        amount: remainingToPay,
                                        paid: false,
                                        paidAmount: availableCredit,
                                        creditApplied: availableCredit,
                                        ...(discountPct > 0 ? { familyDiscountPct: discountPct } : {})
                                    });
                                } else {
                                    this.debtDetails[s.id].push({
                                        month: mKey,
                                        label: monthLabel,
                                        amount: monthlyAmount,
                                        paid: false,
                                        ...(discountPct > 0 ? { familyDiscountPct: discountPct } : {})
                                    });
                                }
                                studentChanged = true;
                            }

                            if (studentChanged) {
                                const { error } = await this.supabase.from('tkd_students').update({ debt: s.debt }).eq('id', s.id);
                                if (error) {
                                    console.error('Error facturando alumno:', s.id, error);
                                } else {
                                    await this.persistStudentCharges(s.id, this.debtDetails[s.id]);
                                }
                            }
                        }

                        this.debtDetails = { ...this.debtDetails };
                        this.lastBilled = currentMonthKey;
                        // Resetear tier aplicado al empezar mes nuevo
                        this.priceTiers.lastApplied = 1;
                        const saved = await this.saveSettingsToDB();
                        if (!saved) {
                            this.students = this.students.map(s => ({ ...s, debt: previousDebts.get(s.id) ?? s.debt }));
                            this.debtDetails = previousDebtDetails;
                            this.lastBilled = previousLastBilled;
                            return;
                        }
                        const msg = monthsToBill.length > 1
                            ? `Cuotas agregadas para ${monthsToBill.length} meses pendientes`
                            : 'Nuevo mes: cuotas agregadas a la deuda';
                        this.showToast(msg);
                    }
                } else if (!this.lastBilled) {
                    this.lastBilled = currentMonthKey;
                    this.priceTiers.lastApplied = 1;
                    const saved = await this.saveSettingsToDB();
                    if (!saved) this.lastBilled = null;
                }

                // Aplicar ajuste de tier si cambió el rango de días
                await this.applyTierAdjustment();
            } finally {
                this.billingInProgress = false;
            }
        },

        // Ajuste automático: si pasamos de tier (días 11-20 o días 21+), sumar la diferencia a quienes no pagaron la cuota actual
        async applyTierAdjustment() {
            if (!this.isOnline) return;
            const { day, monthKey: currentMonthKey } = this.getArgentinaDateParts();

            let currentTier = 1;
            if (day > 20) currentTier = 3;
            else if (day > 10) currentTier = 2;

            const lastApplied = Number(this.priceTiers.lastApplied) || 1;

            if (currentTier > lastApplied && this.students.length > 0) {
                const tierValues = { 
                    1: Number(this.priceTiers.tier1) || 12500, 
                    2: Number(this.priceTiers.tier2) || 15000, 
                    3: Number(this.priceTiers.tier3) || 18000 
                };
                const diff = tierValues[currentTier] - tierValues[lastApplied];

                if (diff > 0) {
                    const previousDebts = new Map(this.students.map(s => [s.id, Number(s.debt || 0)]));
                    const previousDebtDetails = JSON.parse(JSON.stringify(this.debtDetails || {}));
                    let adjusted = 0;

                    for (let s of this.students) {
                        if (s.archived || s.cuota_fija) continue; // No aplicar recargo a archivados ni cuota fija
                        if (Number(s.debt || 0) <= 0) continue; // No aplicar recargo si está al día o con saldo a favor

                        // Evitar recargo de mora a alumnos recién inscriptos en el mes actual
                        if (s.created_at) {
                            const createdParts = this.getArgentinaDateParts(new Date(s.created_at));
                            if (createdParts.monthKey === currentMonthKey) continue;
                        }

                        const monthEntries = this.getStudentMonthlyDebts(s.id);
                        const currentMonthEntry = monthEntries.find(d => d.month === currentMonthKey);
                        if (currentMonthEntry?.enrolledThisMonth) continue;

                        // Aplica recargo si existe la entrada del mes actual y no está pagada completamente
                        if (currentMonthEntry && !currentMonthEntry.paid) {
                            const studentDiff = this.applyFamilyDiscount(tierValues[currentTier], s) - this.applyFamilyDiscount(tierValues[lastApplied], s);
                            if (studentDiff <= 0) continue;
                            s.debt = Number(s.debt || 0) + studentDiff;
                            currentMonthEntry.amount = Number(currentMonthEntry.amount || 0) + studentDiff;

                            const { error } = await this.supabase.from('tkd_students').update({ debt: s.debt }).eq('id', s.id);
                            if (!error) {
                                await this.persistStudentCharges(s.id, [currentMonthEntry]);
                                adjusted++;
                            }
                        }
                    }

                    this.debtDetails = { ...this.debtDetails };
                    this.priceTiers.lastApplied = currentTier;
                    const saved = await this.saveSettingsToDB();
                    if (!saved) {
                        // Revertir
                        this.students.forEach(s => {
                            if (previousDebts.has(s.id)) s.debt = previousDebts.get(s.id);
                        });
                        this.debtDetails = previousDebtDetails;
                        return;
                    }

                    if (adjusted > 0) {
                        const tierRangeName = currentTier === 2 ? 'días 11-20' : 'días 21+';
                        this.showToast(`Recargo (${tierRangeName}) aplicado: +${this.formatMoney(diff)} a ${adjusted} alumno${adjusted > 1 ? 's' : ''}`);
                    }
                }
            }
        },

        // --- PAGOS MENSUALES (MODAL DE COBRO) ---
        openPaymentModal(student) {
            if (!student) return;
            this.paymentStudent = student;
            // Si tiene deuda sugerir el total adeudado; si está al día o con saldo a favor sugerir 1 cuota para pago adelantado
            const currentDebt = this.calcStudentDebt(student.id);
            this.paymentAmount = currentDebt > 0 ? currentDebt : this.getCurrentTierAmount(student);
            this.paymentMethod = 'efectivo';
            this.showPaymentModal = true;
        },

        async confirmPayment() {
            if (this.savingPayment || !this.paymentStudent) return;
            const amount = Number(this.paymentAmount) || 0;
            if (amount <= 0) {
                this.showToast('Ingresá un monto válido');
                return;
            }

            this.savingPayment = true;
            const previousDebt = Number(this.paymentStudent.debt || 0);
            const previousDebtDetails = JSON.parse(JSON.stringify(this.debtDetails || {}));
            const previousPaymentHistory = JSON.parse(JSON.stringify(this.paymentHistory || []));

            try {
                // Restar el pago del saldo actual; si el pago supera la deuda queda saldo negativo (a favor)
                const newDebt = previousDebt - amount;
                this.paymentStudent.debt = newDebt;

                // Aplicar pago FIFO a desglose mensual y registrar qué meses se cubrieron
                let remaining = amount;
                const entries = this.getStudentMonthlyDebts(this.paymentStudent.id);
                const affectedMonths = [];
                const affectedMonthKeys = [];
                let hadPartial = false;

                for (let entry of entries) {
                    if (entry.paid || remaining <= 0) continue;
                    const prevEntryAmount = Number(entry.amount || 0);
                    const monthLabel = entry.label || this.getMonthLabel(entry.month);

                    if (remaining >= prevEntryAmount) {
                        remaining -= prevEntryAmount;
                        entry.paid = true;
                        entry.paidAmount = (entry.paidAmount || 0) + prevEntryAmount;
                        affectedMonths.push(monthLabel);
                        affectedMonthKeys.push({ month: entry.month, amountApplied: prevEntryAmount, wasFullPaid: true });
                    } else {
                        entry.amount = prevEntryAmount - remaining;
                        entry.paidAmount = (entry.paidAmount || 0) + remaining;
                        hadPartial = true;
                        affectedMonths.push(`${monthLabel} (Parcial)`);
                        affectedMonthKeys.push({ month: entry.month, amountApplied: remaining, wasFullPaid: false });
                        remaining = 0;
                    }
                }
                this.debtDetails = { ...this.debtDetails };

                this.addMonthlyRevenue(amount);

                // Registrar transacción en el historial de cobros con fecha en zona horaria Argentina (UTC-3)
                const dateObj = new Date();
                const arOpts = { timeZone: 'America/Argentina/Buenos_Aires' };
                const displayDate = dateObj.toLocaleDateString('es-AR', { ...arOpts, day: '2-digit', month: 'short', year: 'numeric' });
                const dayOfWeek = dateObj.toLocaleDateString('es-AR', { ...arOpts, weekday: 'long' });
                const currentMonthName = dateObj.toLocaleDateString('es-AR', { ...arOpts, month: 'long', year: 'numeric' });
                const currentMonthCapitalized = currentMonthName.charAt(0).toUpperCase() + currentMonthName.slice(1);

                let typeLabel = 'Cuota Mensual';
                if (newDebt < 0) {
                    const creditLabel = `Saldo a favor (${this.formatMoney(Math.abs(newDebt))})`;
                    typeLabel = affectedMonths.length > 0
                        ? `Cuota ${affectedMonths.join(', ')} + ${creditLabel}`
                        : `Pago Adelantado - ${creditLabel}`;
                } else if (affectedMonths.length > 0) {
                    typeLabel = hadPartial ? `Pago Parcial - ${affectedMonths.join(', ')}` : `Cuota ${affectedMonths.join(', ')}`;
                } else {
                    typeLabel = `Cuota ${currentMonthCapitalized}`;
                }

                const tx = {
                    id: this.createId(),
                    receiptNumber: 'REC-' + String(Date.now()).slice(-6),
                    studentId: this.paymentStudent.id,
                    studentName: this.paymentStudent.name,
                    amount: amount,
                    type: typeLabel,
                    concept: typeLabel,
                    method: this.paymentMethod || 'efectivo',
                    date: displayDate,
                    dayOfWeek: dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1),
                    month: currentMonthCapitalized,
                    balanceAfter: newDebt,
                    affectedMonthKeys,
                    voided: false,
                    timestamp: Date.now()
                };
                if (!Array.isArray(this.paymentHistory)) this.paymentHistory = [];
                this.paymentHistory.unshift(tx);

                // Actualizar en la lista de students
                const index = this.students.findIndex(s => s.id === this.paymentStudent.id);
                if (index !== -1) this.students[index] = { ...this.paymentStudent };

                const rollback = () => {
                    this.addMonthlyRevenue(-amount);
                    this.paymentStudent.debt = previousDebt;
                    this.debtDetails = previousDebtDetails;
                    this.paymentHistory = previousPaymentHistory;
                    if (index !== -1) this.students[index] = { ...this.paymentStudent };
                };

                if (this.user) {
                    if (!this.isOnline) {
                        this.enqueueOfflineAction({ type: 'updateStudent', id: this.paymentStudent.id, payload: { debt: newDebt } });
                        await this.persistStudentCharges(this.paymentStudent.id, entries);
                        await this.persistPayment(tx);
                    } else {
                        const { error } = await this.supabase.from('tkd_students').update({ debt: newDebt }).eq('id', this.paymentStudent.id);
                        if (error) {
                            rollback();
                            this.showToast('Error al actualizar deuda en Supabase');
                            return;
                        }
                        const chargesRes = await this.persistStudentCharges(this.paymentStudent.id, entries);
                        const payRes = await this.persistPayment(tx);
                        if (!chargesRes.ok || !payRes.ok) {
                            rollback();
                            this.showToast('Error al guardar el pago en las tablas relacionales');
                            return;
                        }
                    }
                }
                this.updateLocalCache();

                // Actualizar activeStudent si está abierto el perfil
                if (this.activeStudent && this.activeStudent.id === this.paymentStudent.id) {
                    this.activeStudent.debt = newDebt;
                }

                this.showPaymentModal = false;
                // Cerrar también el perfil del alumno al confirmar cobro y abrir comprobante digital
                this.closeProfileModal();
                this.markRecentlyPaid(this.paymentStudent.id);
                this.lastReceiptTx = tx;
                this.showReceiptModal = true;
                this.triggerHaptic('success');
                if (newDebt < 0) {
                    this.showToast('Pago registrado. Saldo a favor: ' + this.formatMoney(Math.abs(newDebt)));
                } else if (newDebt > 0) {
                    this.showToast('Pago parcial registrado. Resta: ' + this.formatMoney(newDebt));
                } else {
                    this.showToast('Cobro registrado. Cuota al día');
                }
            } catch (err) {
                console.error('Error confirmando pago:', err);
                this.addMonthlyRevenue(-amount);
                this.paymentStudent.debt = previousDebt;
                this.debtDetails = previousDebtDetails;
                this.paymentHistory = previousPaymentHistory;
                const index = this.students.findIndex(s => s.id === this.paymentStudent.id);
                if (index !== -1) this.students[index] = { ...this.paymentStudent };
                this.showToast('Error de red al registrar el cobro');
            } finally {
                this.savingPayment = false;
            }
        },

        async voidPayment(tx) {
            if (!tx || tx.voided || this.voidingPaymentId) return;
            const amount = Number(tx.amount || 0);
            if (amount <= 0) return;

            const txKey = tx.id || tx.timestamp;
            if (this.confirmVoidPaymentId !== txKey) {
                this.confirmVoidPaymentId = txKey;
                if (this.confirmVoidPaymentTimer) clearTimeout(this.confirmVoidPaymentTimer);
                this.confirmVoidPaymentTimer = setTimeout(() => {
                    if (this.confirmVoidPaymentId === txKey) {
                        this.confirmVoidPaymentId = null;
                    }
                    this.confirmVoidPaymentTimer = null;
                }, 3500);
                return;
            }

            if (this.confirmVoidPaymentTimer) {
                clearTimeout(this.confirmVoidPaymentTimer);
                this.confirmVoidPaymentTimer = null;
            }
            this.confirmVoidPaymentId = null;
            this.voidingPaymentId = txKey;
            const student = this.findStudentById(tx.studentId)
                || this.students.find(s => (s.name || '').trim().toLowerCase() === (tx.studentName || '').trim().toLowerCase());

            const previousHistoryData = JSON.parse(JSON.stringify(this.historyData || []));
            const previousDebtDetails = JSON.parse(JSON.stringify(this.debtDetails || {}));
            const previousPaymentHistory = JSON.parse(JSON.stringify(this.paymentHistory || []));
            const previousStudentSnapshot = student ? { ...student } : null;
            const studentIdx = student ? this.students.findIndex(s => s.id === student.id) : -1;

            const rollback = () => {
                this.historyData = previousHistoryData;
                this.debtDetails = previousDebtDetails;
                this.paymentHistory = previousPaymentHistory;
                if (student && previousStudentSnapshot) {
                    Object.assign(student, previousStudentSnapshot);
                    if (studentIdx !== -1) this.students[studentIdx] = { ...student };
                }
            };

            try {
                const isExam = tx.type === 'Derecho a Examen';
                const isAnnualFee = tx.type === 'Matrícula / Libreta Anual';
                let dbPayload = null;

                if (student) {
                    if (isExam) {
                        student.exam_paid = false;
                        student.exam_paid_amount = 0;
                        dbPayload = { exam_paid: false, exam_paid_amount: 0 };
                    } else if (isAnnualFee) {
                        student.annual_fee_year = null;
                        student.annual_fee_amount = 0;
                        dbPayload = { annual_fee_year: null, annual_fee_amount: 0 };
                    } else {
                        const restoredDebt = Number(student.debt || 0) + amount;
                        student.debt = restoredDebt;
                        dbPayload = { debt: restoredDebt };

                        // Revertir meses afectados en debtDetails
                        const entries = Array.isArray(this.debtDetails[student.id]) ? this.debtDetails[student.id] : [];
                        if (Array.isArray(tx.affectedMonthKeys) && tx.affectedMonthKeys.length > 0 && entries.length > 0) {
                            for (const item of tx.affectedMonthKeys) {
                                const target = entries.find(e => e && e.month === item.month);
                                if (!target) continue;
                                const applied = Number(item.amountApplied || 0);
                                target.paidAmount = Math.max(0, Number(target.paidAmount || 0) - applied);
                                if (item.wasFullPaid) {
                                    target.amount = applied;
                                    target.paid = false;
                                } else {
                                    target.amount = Number(target.amount || 0) + applied;
                                    target.paid = false;
                                }
                            }
                            this.debtDetails = { ...this.debtDetails };
                        } else {
                            // Para pagos anteriores sin affectedMonthKeys, reconciliar automáticamente con la nueva deuda
                            this.debtDetails[student.id] = this.getStudentMonthlyDebts(student.id);
                            this.debtDetails = { ...this.debtDetails };
                        }
                    }

                    if (studentIdx !== -1) this.students[studentIdx] = { ...student };
                }

                // Descontar de la caja del mes correspondiente al pago
                let deducted = false;
                if (tx.month && Array.isArray(this.historyData)) {
                    const targetMonth = this.historyData.find(m => m && (m.name || '').toLowerCase() === tx.month.toLowerCase());
                    if (targetMonth) {
                        targetMonth.revenue = Math.max(0, Number(targetMonth.revenue || 0) - amount);
                        this.historyData = [...this.historyData];
                        deducted = true;
                    }
                }
                if (!deducted) {
                    this.addMonthlyRevenue(-amount);
                }

                // Marcar la transacción como anulada sin borrarla del historial
                const voidedNow = new Date();
                const voidedAtIso = voidedNow.toISOString();
                const voidedDate = voidedNow.toLocaleDateString('es-AR', {
                    timeZone: 'America/Argentina/Buenos_Aires',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                });
                const txIndex = this.paymentHistory.findIndex(item => item && (item.id === tx.id || item.timestamp === tx.timestamp));
                if (txIndex !== -1) {
                    this.paymentHistory[txIndex] = {
                        ...this.paymentHistory[txIndex],
                        voided: true,
                        voidedAt: voidedDate,
                        voidedTimestamp: voidedNow.getTime()
                    };
                    this.paymentHistory = [...this.paymentHistory];
                }

                if (this.user) {
                    if (student && dbPayload) {
                        if (!this.isOnline) {
                            this.enqueueOfflineAction({ type: 'updateStudent', id: student.id, payload: dbPayload });
                            if (!isExam && !isAnnualFee) {
                                await this.persistStudentCharges(student.id, this.debtDetails[student.id]);
                            }
                            await this.persistPaymentVoid(tx.id, voidedAtIso);
                        } else {
                            const { error } = await this.supabase.from('tkd_students').update(dbPayload).eq('id', student.id);
                            if (error) {
                                rollback();
                                this.showToast('Error al revertir el saldo en Supabase');
                                return;
                            }
                            if (!isExam && !isAnnualFee) {
                                const chRes = await this.persistStudentCharges(student.id, this.debtDetails[student.id]);
                                if (!chRes.ok) {
                                    rollback();
                                    this.showToast('Error al revertir cuotas en Supabase');
                                    return;
                                }
                            }
                            const voidRes = await this.persistPaymentVoid(tx.id, voidedAtIso);
                            if (!voidRes.ok) {
                                rollback();
                                this.showToast('Error al anular el pago en Supabase');
                                return;
                            }
                        }
                    } else {
                        const voidRes = await this.persistPaymentVoid(tx.id, voidedAtIso);
                        if (!voidRes.ok) {
                            rollback();
                            this.showToast('Error al anular el pago en Supabase');
                            return;
                        }
                    }
                }
                this.updateLocalCache();

                this.triggerHaptic('heavy');
                this.showToast('Pago anulado. Deuda y caja actualizadas.');
            } catch (err) {
                console.error('Error anulando pago:', err);
                rollback();
                this.showToast('Error de red al anular el pago');
            } finally {
                this.voidingPaymentId = null;
            }
        },

        async resetCaja() {
            const dateObj = new Date();
            const { year: currentYear, month: currentMonthNum } = this.getArgentinaDateParts(dateObj);
            const monthName = dateObj.toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' });
            const monthNameLower = monthName.toLowerCase();
            let monthGroup = this.historyData.find(m => m.name.toLowerCase() === monthNameLower);
            
            if (!monthGroup) return;
            
            const previousRevenue = Number(monthGroup.revenue || 0);
            const previousPaymentHistory = Array.isArray(this.paymentHistory) ? [...this.paymentHistory] : [];
            monthGroup.revenue = 0;
            this.historyData = [...this.historyData];

            // Identificar pagos activos del mes y año actual para anularlos en tkd_payments
            const voidedNow = new Date();
            const voidedAtIso = voidedNow.toISOString();
            const toVoidIds = [];
            if (Array.isArray(this.paymentHistory)) {
                this.paymentHistory = this.paymentHistory.filter(tx => {
                    if (!tx) return true;
                    let isCurrentMonthTx = false;
                    if (tx.timestamp) {
                        const txParts = this.getArgentinaDateParts(new Date(tx.timestamp));
                        if (txParts.year === currentYear && txParts.month === currentMonthNum) isCurrentMonthTx = true;
                    }
                    if (!isCurrentMonthTx && tx.month && tx.month.toLowerCase() === monthNameLower) {
                        isCurrentMonthTx = true;
                    }
                    if (isCurrentMonthTx) {
                        if (!tx.voided && tx.id) toVoidIds.push(tx.id);
                        return false;
                    }
                    return true;
                });
            }

            this.confirmReset = false;
            if (this.user && toVoidIds.length > 0) {
                for (const txId of toVoidIds) {
                    const res = await this.persistPaymentVoid(txId, voidedAtIso);
                    if (!res.ok) {
                        monthGroup.revenue = previousRevenue;
                        this.paymentHistory = previousPaymentHistory;
                        this.historyData = [...this.historyData];
                        this.showToast('Error al reiniciar caja mensual en Supabase');
                        return;
                    }
                }
            }
            this.updateLocalCache();
            this.showToast('Caja mensual reiniciada a cero');
        },

        // --- PERFIL Y CRUD ---
        openStudentProfile(student) {
            this.activeStudent = { ...student };
            this.showProfileModal = true;
        },
        closeProfileModal() {
            this.showProfileModal = false;
            setTimeout(() => {
                if (!this.showProfileModal) {
                    this.activeStudent = null;
                }
            }, 350);
        },

        openEditModal(student = null) {
            this.showProfileModal = false;
            const baseAmount = Number(this.priceTiers.tier1) || 15000;
            if (student) {
                this.isEditing = true;
                const norm = this.normalizeStudentRecord(student);
                this.form = {
                    ...norm,
                    tuition: norm.tuition ? Number(norm.tuition) : baseAmount
                };
            } else {
                this.isEditing = false;
                this.form = this.normalizeStudentRecord({
                    id: this.createId(),
                    name: '',
                    dob: '',
                    rank: 'Blanco',
                    tuition: baseAmount,
                    debt: baseAmount,
                    phone: '',
                    location: '',
                    dni: '',
                    cuota_fija: false,
                    exam_paid: false,
                    exam_paid_amount: 0,
                    archived: false
                });
            }
            setTimeout(() => { this.showEditModal = true; }, 100);
        },
        closeEditModal() { 
            this.showEditModal = false; 
        },

        async saveStudent() {
            if (this.savingStudent) return;
            if (!this.form.name) {
                this.showToast("El nombre es obligatorio");
                return;
            }

            this.savingStudent = true;
            try {
                this.form.debt = Number(this.form.debt) || 0;
                this.form.tuition = Number(this.form.tuition) || 0;
                this.form.exam_paid_amount = Number(this.form.exam_paid_amount || 0);
                this.form.family_discount_pct = Math.max(0, Math.min(100, Number(this.form.family_discount_pct) || 0));
                this.form.annual_fee_amount = Number(this.form.annual_fee_amount || 0);
                this.form.annual_fee_year = (this.form.annual_fee_year !== null && this.form.annual_fee_year !== undefined && this.form.annual_fee_year !== '')
                    ? Number(this.form.annual_fee_year)
                    : null;

                // Si se cambió el cinturón manualmente en edición, resetear el pago de examen
                const previousStudent = this.isEditing ? this.students.find(s => s.id === this.form.id) : null;
                if (previousStudent && previousStudent.rank !== this.form.rank) {
                    this.form.exam_paid = false;
                    this.form.exam_paid_amount = 0;
                }

                if (this.user) {
                    const dbPayload = {
                        id: this.form.id,
                        user_id: this.user.id,
                        name: this.form.name,
                        dob: this.form.dob || null,
                        rank: this.form.rank,
                        tuition: this.form.tuition,
                        debt: this.form.debt,
                        phone: this.form.phone,
                        location: this.form.location,
                        dni: this.form.dni || '',
                        cuota_fija: this.form.cuota_fija || false,
                        exam_paid: this.form.exam_paid || false,
                        exam_paid_amount: this.form.exam_paid_amount,
                        archived: this.form.archived || false,
                        guardian_name: (this.form.guardian_name || '').trim() || null,
                        guardian_phone: (this.form.guardian_phone || '').trim() || null,
                        family_group_id: (this.form.family_group_id || '').trim() || null,
                        family_discount_pct: this.form.family_discount_pct,
                        emergency_contact_name: (this.form.emergency_contact_name || '').trim() || null,
                        emergency_contact_phone: (this.form.emergency_contact_phone || '').trim() || null,
                        medical_cert_expiry: this.form.medical_cert_expiry || null,
                        last_exam_date: this.form.last_exam_date || null,
                        annual_fee_year: this.form.annual_fee_year,
                        annual_fee_amount: this.form.annual_fee_amount
                    };

                    if (!this.isOnline) {
                        this.enqueueOfflineAction({ type: 'upsertStudent', payload: dbPayload });
                    } else {
                        let { error } = await this.supabase.from('tkd_students').upsert(dbPayload);
                        if (error) {
                            const fallbackPayload = { ...dbPayload };
                            delete fallbackPayload.guardian_name;
                            delete fallbackPayload.guardian_phone;
                            delete fallbackPayload.family_group_id;
                            delete fallbackPayload.family_discount_pct;
                            delete fallbackPayload.emergency_contact_name;
                            delete fallbackPayload.emergency_contact_phone;
                            delete fallbackPayload.medical_cert_expiry;
                            delete fallbackPayload.last_exam_date;
                            delete fallbackPayload.annual_fee_year;
                            delete fallbackPayload.annual_fee_amount;
                            let retry = await this.supabase.from('tkd_students').upsert(fallbackPayload);
                            if (retry.error) {
                                delete fallbackPayload.exam_paid_amount;
                                delete fallbackPayload.dni;
                                delete fallbackPayload.cuota_fija;
                                retry = await this.supabase.from('tkd_students').upsert(fallbackPayload);
                            }
                            error = retry.error;
                        }
                        if (error) {
                            console.error('Error guardando alumno en BD:', error);
                            this.showToast("Error guardando alumno en BD");
                            return;
                        }
                    }
                }

                const normalizedSaved = this.normalizeStudentRecord(this.form);
                if (this.isEditing) {
                    const index = this.students.findIndex(s => s.id === normalizedSaved.id);
                    if (index !== -1) this.students[index] = normalizedSaved;
                    if (this.activeStudent && this.activeStudent.id === normalizedSaved.id) {
                        this.activeStudent = normalizedSaved;
                    }
                } else {
                    this.students.push(normalizedSaved);
                }

                // Sincronizar debtDetails mes a mes (YYYY-MM) sin usar 'legacy' / 'Deuda anterior'
                const inputDebt = Number(this.form.debt) || 0;
                const existingEntries = Array.isArray(this.debtDetails[this.form.id]) ? this.debtDetails[this.form.id] : [];
                const paidEntries = existingEntries.filter(e => e && e.paid && /^\d{4}-\d{2}$/.test(e.month || ''));
                const currentUnpaidSum = existingEntries
                    .filter(e => e && !e.paid && /^\d{4}-\d{2}$/.test(e.month || '') && Number(e.amount || 0) > 0)
                    .reduce((sum, e) => sum + Number(e.amount || 0), 0);

                if (inputDebt <= 0) {
                    // Al día (0) o saldo a favor (< 0): marcar cuotas anteriores como pagadas y conservar el crédito en form.debt
                    const allEntries = this.getStudentMonthlyDebts(this.form.id);
                    allEntries.forEach(e => { e.paid = true; });
                    this.debtDetails = { ...this.debtDetails };
                } else if (!this.isEditing) {
                    // Alumno nuevo: asignar deuda inicial al mes actual sin recargo de mora
                    const { monthKey } = this.getArgentinaDateParts();
                    this.debtDetails[this.form.id] = [{
                        month: monthKey,
                        label: this.getMonthLabel(monthKey),
                        amount: inputDebt,
                        paid: false,
                        enrolledThisMonth: true
                    }];
                    this.debtDetails = { ...this.debtDetails };
                } else if (inputDebt !== currentUnpaidSum) {
                    // Edición manual de deuda: preservar meses pagados y reconstruir desglose mensual
                    this.debtDetails[this.form.id] = paidEntries;
                    this.debtDetails[this.form.id] = this.getStudentMonthlyDebts(this.form.id);
                    this.debtDetails = { ...this.debtDetails };
                }

                if (this.user && Array.isArray(this.debtDetails[this.form.id]) && this.debtDetails[this.form.id].length > 0) {
                    await this.persistStudentCharges(this.form.id, this.debtDetails[this.form.id]);
                }
                this.updateLocalCache();
                this.showToast(this.isEditing ? 'Cambios guardados' : 'Alumno registrado');
                this.triggerHaptic('success');
                this.closeEditModal();
            } catch (err) {
                console.error('Error en saveStudent:', err);
                this.showToast('Error de red al guardar alumno');
            } finally {
                this.savingStudent = false;
            }
        },

        async deleteStudentConfirmed() {
            if (!this.activeStudent) return;
            const targetId = this.activeStudent.id;
            try {
                if (this.user) {
                    if (!this.isOnline) {
                        this.enqueueOfflineAction({ type: 'deleteStudent', id: targetId });
                    } else {
                        const { error } = await this.supabase.from('tkd_students').delete().eq('id', targetId);
                        if (error) {
                            console.error('Error eliminando alumno en Supabase:', error);
                            this.showToast('Error al eliminar el alumno en Supabase');
                            return;
                        }
                    }
                }
                this.students = this.students.filter(s => s.id !== targetId);
                // Limpiar clave huérfana de debtDetails (FK CASCADE limpia tkd_student_charges; pagos se conservan con ON DELETE SET NULL)
                if (this.debtDetails && Object.prototype.hasOwnProperty.call(this.debtDetails, targetId)) {
                    delete this.debtDetails[targetId];
                    this.debtDetails = { ...this.debtDetails };
                }
                this.updateLocalCache();
                this.triggerHaptic('heavy');
                this.closeProfileModal();
                this.showToast('Alumno eliminado con éxito');
            } catch (err) {
                console.error('Error de red al eliminar alumno:', err);
                this.showToast('Error de red al eliminar alumno');
            }
        },

        async toggleArchiveStudent(student) {
            if (!student) return;
            const newArchived = !student.archived;
            student.archived = newArchived;

            // Actualizar en el array reactivo
            const index = this.students.findIndex(s => s.id === student.id);
            if (index !== -1) {
                this.students[index] = { ...student };
            }

            if (this.user) {
                if (!this.isOnline) {
                    this.enqueueOfflineAction({ type: 'updateStudent', id: student.id, payload: { archived: newArchived } });
                } else {
                    const { error } = await this.supabase.from('tkd_students').update({ archived: newArchived }).eq('id', student.id);
                    if (error) {
                        this.showToast('Error al actualizar estado en Supabase');
                        student.archived = !newArchived;
                        if (index !== -1) this.students[index] = { ...student };
                        return;
                    }
                }
            }
            this.updateLocalCache();

            // Actualizar activeStudent si está abierto el perfil
            if (this.activeStudent && this.activeStudent.id === student.id) {
                this.activeStudent.archived = newArchived;
            }

            this.triggerHaptic('heavy');
            this.closeProfileModal();
            this.showToast(newArchived ? 'Alumno archivado con éxito' : 'Alumno desarchivado con éxito');
        },

        // --- ASISTENCIA INTELIGENTE Y FECHAS ARGENTINA (UTC-3) ---
        getArgentinaDateParts(dateObj = new Date()) {
            const safeDate = (dateObj instanceof Date && !Number.isNaN(dateObj.getTime())) ? dateObj : new Date();
            const formatter = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Argentina/Buenos_Aires',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
                hour: '2-digit',
                hour12: false
            });
            const parts = formatter.formatToParts(safeDate);
            const map = {};
            for (const p of parts) map[p.type] = p.value;
            const year = Number(map.year);
            const month = Number(map.month);
            const day = Number(map.day);
            const hour = Number(map.hour) % 24;
            const monthStr = String(month).padStart(2, '0');
            const dayStr = String(day).padStart(2, '0');
            return {
                year,
                month,
                day,
                hour,
                isoDate: `${year}-${monthStr}-${dayStr}`,
                monthKey: `${year}-${monthStr}`
            };
        },

        getLocalISODate() {
            return this.getArgentinaDateParts().isoDate;
        },

        hasAttendanceToday() {
            const localISOTime = this.getLocalISODate();
            return this.historyData.some(month =>
                Array.isArray(month.classes) && month.classes.some(c => c.id === localISOTime)
            );
        },

        async clearTodayAttendance() {
            if (!confirm('¿Estás seguro de que querés eliminar toda la asistencia registrada hoy?')) {
                return;
            }
            const localISOTime = this.getLocalISODate();
            const previousHistory = JSON.parse(JSON.stringify(this.historyData || []));
            this.historyData = this.historyData.map(month => ({
                ...month,
                classes: Array.isArray(month.classes) ? month.classes.filter(c => c.id !== localISOTime) : []
            }));
            this.historyData = this.historyData.filter(month => (Array.isArray(month.classes) && month.classes.length > 0) || Number(month.revenue || 0) > 0);

            if (this.user) {
                const delRes = await this.deleteAttendanceByDate(localISOTime);
                if (!delRes.ok) {
                    this.historyData = previousHistory;
                    this.showToast('Error al eliminar asistencia en Supabase');
                    return;
                }
            }
            this.updateLocalCache();
            this.attendanceBuffer = [];
            this.showToast('Asistencia de hoy eliminada');
        },

        getAttendeeIds(clase) {
            if (!clase) return [];
            if (Array.isArray(clase.attendeeIds) && clase.attendeeIds.length > 0) {
                return clase.attendeeIds;
            }
            // Compatibilidad con historial antiguo guardado por nombres.
            const attendeeNames = Array.isArray(clase.attendees) ? clase.attendees : [];
            return this.students
                .filter(s => attendeeNames.includes(s.name))
                .map(s => s.id);
        },

        getClassAttendeeNames(clase) {
            if (!clase) return [];
            const names = Array.isArray(clase.attendees) ? clase.attendees.filter(Boolean) : [];
            if (names.length > 0) return names;
            const ids = Array.isArray(clase.attendeeIds) ? clase.attendeeIds : [];
            if (ids.length === 0) return [];
            const byId = new Map(this.students.map(s => [s.id, s.name]));
            return ids.map(id => byId.get(id) || ('Alumno eliminado (' + String(id).slice(0, 8) + ')'));
        },

        get studentsForAttendance() {
            const localISOTime = this.getLocalISODate();
            
            let todaysAttendeeIds = [];
            this.historyData.forEach(month => {
                if (!Array.isArray(month.classes)) return;
                const todaysClass = month.classes.find(c => c.id === localISOTime);
                if (!todaysClass) return;
                const ids = this.getAttendeeIds(todaysClass);
                const names = this.getClassAttendeeNames(todaysClass);
                if (ids.length > 0 || names.length > 0) {
                    todaysAttendeeIds.push(...ids);
                }
            });
            
            return this.students.filter(s => !s.archived && !todaysAttendeeIds.includes(s.id));
        },

        toggleBuffer(id) {
            if (this.attendanceBuffer.includes(id)) {
                this.attendanceBuffer = this.attendanceBuffer.filter(sid => sid !== id);
            } else {
                this.attendanceBuffer.push(id);
            }
        },

        async saveAttendance() {
            if (this.savingAttendance || this.attendanceBuffer.length === 0) return;

            this.savingAttendance = true;
            const previousHistory = JSON.parse(JSON.stringify(this.historyData || []));
            try {
                const dateObj = new Date();
                const localISOTime = this.getLocalISODate();
                const arOpts = { timeZone: 'America/Argentina/Buenos_Aires' };
                const monthName = dateObj.toLocaleDateString('es-AR', { ...arOpts, month: 'long', year: 'numeric' });
                const displayDate = dateObj.toLocaleDateString('es-AR', { ...arOpts, day: '2-digit', month: 'short' });
                const dayOfWeek = dateObj.toLocaleDateString('es-AR', { ...arOpts, weekday: 'long' }); 
                
                const selectedStudents = this.students.filter(s => this.attendanceBuffer.includes(s.id));
                const names = selectedStudents.map(s => s.name);
                const ids = selectedStudents.map(s => s.id);

                let monthGroup = this.historyData.find(m => m.name.toLowerCase() === monthName.toLowerCase());
                if (!monthGroup) {
                    monthGroup = { id: this.createId(), name: monthName, open: true, classes: [] };
                    this.historyData.unshift(monthGroup);
                }
                monthGroup.open = true;
                monthGroup.classes = this.mergeDuplicateClasses(monthGroup.classes);
                
                let todaysClass = monthGroup.classes.find(c => c.id === localISOTime || c.date === displayDate);
                if (todaysClass) {
                    todaysClass.id = localISOTime;
                    todaysClass.open = true;
                    names.forEach(n => {
                        if (!todaysClass.attendees.includes(n)) todaysClass.attendees.push(n);
                    });
                    if (!Array.isArray(todaysClass.attendeeIds)) todaysClass.attendeeIds = [];
                    ids.forEach(id => {
                        if (!todaysClass.attendeeIds.includes(id)) todaysClass.attendeeIds.push(id);
                    });
                } else {
                    monthGroup.classes.unshift({
                        id: localISOTime,
                        date: displayDate,
                        dayOfWeek: dayOfWeek,
                        open: true,
                        attendees: names,
                        attendeeIds: ids
                    });
                }
                monthGroup.classes = this.mergeDuplicateClasses(monthGroup.classes);
                
                // Forzar reactividad profunda en Alpine.js
                this.historyData = JSON.parse(JSON.stringify(this.historyData));
                if (this.user) {
                    const attRes = await this.persistAttendanceRows(localISOTime, ids);
                    if (!attRes.ok) {
                        this.historyData = previousHistory;
                        this.showToast('Error al guardar asistencia en Supabase');
                        return;
                    }
                }
                this.updateLocalCache();
                this.attendanceBuffer = [];
                this.showToast('Asistencia guardada con éxito');
                this.view = 'history';
            } finally {
                this.savingAttendance = false;
            }
        },

        // --- PAGOS DE EXAMEN (CUSTOM UI MODAL) ---
        get examList() {
            return this.students
                .filter(student => !student.archived)
                .map(student => ({
                    id: student.id,
                    name: student.name,
                    current: student.rank,
                    next: this.getNextRank(student.rank),
                    exam_paid: !!student.exam_paid,
                    eligibility: this.getExamEligibility(student)
                }));
        },

        async promotePaidStudents() {
            if (this.promotingStudents) return;
            const paidStudents = this.students.filter(s => !s.archived && s.exam_paid);
            if (paidStudents.length === 0) {
                this.showToast('No hay ningún alumno activo con examen pagado para promocionar');
                return;
            }

            if (!confirm('¿Estás seguro de que querés promocionar a los ' + paidStudents.length + ' alumnos que pagaron al siguiente cinturón?')) {
                return;
            }

            this.promotingStudents = true;
            try {
                let promotedCount = 0;
                let failedCount = 0;
                const examIsoDate = this.getLocalISODate();
                const graduationRows = [];
                for (let s of paidStudents) {
                    const prevRank = s.rank;
                    const prevPaid = s.exam_paid;
                    const prevPaidAmount = Number(s.exam_paid_amount || 0);
                    const prevLastExamDate = s.last_exam_date || '';

                    const nextRank = this.getNextRank(s.rank);
                    if (nextRank && nextRank !== 'Dan (Máximo)') {
                        s.rank = nextRank;
                    }
                    s.exam_paid = false;
                    s.exam_paid_amount = 0;
                    s.last_exam_date = examIsoDate;

                    const gradRow = {
                        user_id: this.user?.id || null,
                        student_id: s.id,
                        from_rank: prevRank,
                        to_rank: s.rank,
                        exam_date: examIsoDate,
                        fee_amount: prevPaidAmount
                    };

                    // Actualizar en Supabase / Offline
                    const payload = { rank: s.rank, exam_paid: false, exam_paid_amount: 0, last_exam_date: examIsoDate };
                    if (this.user) {
                        if (!this.isOnline) {
                            this.enqueueOfflineAction({ type: 'updateStudent', id: s.id, payload: payload });
                            graduationRows.push(gradRow);
                            promotedCount++;
                        } else {
                            let { error } = await this.supabase.from('tkd_students').update(payload).eq('id', s.id);
                            if (error && String(error.message || '').toLowerCase().includes('last_exam_date')) {
                                const retry = await this.supabase
                                    .from('tkd_students')
                                    .update({ rank: s.rank, exam_paid: false, exam_paid_amount: 0 })
                                    .eq('id', s.id);
                                error = retry.error;
                            }
                            if (error) {
                                console.error('Error promocionando alumno:', s.id, error);
                                s.rank = prevRank;
                                s.exam_paid = prevPaid;
                                s.exam_paid_amount = prevPaidAmount;
                                s.last_exam_date = prevLastExamDate;
                                failedCount++;
                            } else {
                                graduationRows.push(gradRow);
                                promotedCount++;
                            }
                        }
                    } else {
                        graduationRows.push(gradRow);
                        promotedCount++;
                    }
                }

                if (graduationRows.length > 0) {
                    if (!Array.isArray(this.graduations)) this.graduations = [];
                    this.graduations = [...graduationRows, ...this.graduations];
                    if (this.user) {
                        await this.persistGraduations(graduationRows);
                    }
                }

                this.updateLocalCache();
                this.students = [...this.students];
                this.triggerHaptic('success');
                if (failedCount > 0) {
                    this.showToast(`Promoción parcial: ${promotedCount} actualizados, ${failedCount} con error en BD`);
                } else {
                    this.showToast('Promoción completada: ' + promotedCount + ' alumnos pasaron al siguiente cinturón');
                }
            } catch (err) {
                console.error('Error de red en promotePaidStudents:', err);
                this.showToast('Error de red durante la promoción de cinturones');
            } finally {
                this.promotingStudents = false;
            }
        },

        openExamPayment(student) {
            if (!student) return;
            const elig = this.getExamEligibility(student);
            if (elig.status !== 'eligible') {
                let reason = '';
                if (elig.status === 'missing_date') {
                    reason = `${student.name} todavía no tiene cargada la fecha de su último examen (requisito para ${student.rank}: ${elig.requiredClasses} clases y ${elig.requiredMonths} meses).`;
                } else {
                    const missingParts = [];
                    if (elig.missingClasses > 0) {
                        missingParts.push(`${elig.missingClasses} ${elig.missingClasses === 1 ? 'clase' : 'clases'} (${elig.attendedClasses}/${elig.requiredClasses})`);
                    }
                    if (elig.missingMonths > 0) {
                        missingParts.push(`${elig.missingMonths} ${elig.missingMonths === 1 ? 'mes' : 'meses'} (${elig.monthsInRank}/${elig.requiredMonths})`);
                    }
                    reason = `${student.name} todavía no cumple los requisitos mínimos para rendir: le faltan ${missingParts.join(' y ')}.`;
                }
                if (!confirm(`${reason}\n\n¿Querés registrar el cobro de examen igual como excepción del instructor?`)) {
                    return;
                }
            }
            this.examPaymentStudent = student;
            this.examPaymentAmount = this.getExamFeeForStudent(student);
            this.paymentMethod = 'efectivo';
            this.showExamModal = true;
        },

        openAnnualFeeModal(student) {
            if (!student) return;
            this.annualFeeStudent = student;
            const suggested = Number(student.annual_fee_amount || 0) > 0
                ? Number(student.annual_fee_amount)
                : (Number(this.priceTiers.tier1) || 15000);
            this.annualFeeAmount = suggested;
            this.paymentMethod = 'efectivo';
            this.showAnnualFeeModal = true;
        },

        async confirmAnnualFeePayment() {
            if (this.savingAnnualFee || !this.annualFeeStudent) return;
            const amount = Number(this.annualFeeAmount) || 0;
            if (amount <= 0) {
                this.showToast('Ingresá un monto válido');
                return;
            }

            this.savingAnnualFee = true;
            const targetStudent = this.annualFeeStudent;
            const previousYear = targetStudent.annual_fee_year ?? null;
            const previousAmount = Number(targetStudent.annual_fee_amount || 0);
            const previousPaymentHistory = JSON.parse(JSON.stringify(this.paymentHistory || []));

            const rollback = () => {
                this.addMonthlyRevenue(-amount);
                targetStudent.annual_fee_year = previousYear;
                targetStudent.annual_fee_amount = previousAmount;
                this.paymentHistory = previousPaymentHistory;
            };

            try {
                const currentYear = this.getCurrentYear();
                const { studentPatch, tx } = this.buildAnnualFeePaymentRecord(
                    targetStudent,
                    amount,
                    this.paymentMethod || 'efectivo',
                    currentYear
                );

                // Registrar ingreso en caja mensual y paymentHistory SIN tocar debt ni debtDetails
                this.addMonthlyRevenue(amount);
                targetStudent.annual_fee_year = studentPatch.annual_fee_year;
                targetStudent.annual_fee_amount = studentPatch.annual_fee_amount;

                if (!Array.isArray(this.paymentHistory)) this.paymentHistory = [];
                this.paymentHistory.unshift(tx);

                if (this.user) {
                    if (!this.isOnline) {
                        this.enqueueOfflineAction({
                            type: 'updateStudent',
                            id: targetStudent.id,
                            payload: studentPatch
                        });
                        await this.persistPayment(tx);
                    } else {
                        const { error } = await this.supabase
                            .from('tkd_students')
                            .update(studentPatch)
                            .eq('id', targetStudent.id);
                        if (error) {
                            rollback();
                            console.error('Error al registrar matrícula anual:', error);
                            this.showToast('Error al registrar matrícula anual (verificá la migración SQL)');
                            return;
                        }
                        const payRes = await this.persistPayment(tx);
                        if (!payRes.ok) {
                            rollback();
                            this.showToast('Error al registrar el pago en tkd_payments');
                            return;
                        }
                    }
                }
                this.updateLocalCache();

                this.students = [...this.students];
                if (this.activeStudent && this.activeStudent.id === targetStudent.id) {
                    this.activeStudent = { ...targetStudent };
                }
                this.showAnnualFeeModal = false;
                this.markRecentlyPaid(targetStudent.id);
                this.lastReceiptTx = tx;
                this.showReceiptModal = true;
                this.triggerHaptic('success');
                this.showToast(`Matrícula ${currentYear} registrada exitosamente`);
            } catch (err) {
                console.error('Error en confirmAnnualFeePayment:', err);
                rollback();
                this.showToast('Error de red al registrar matrícula anual');
            } finally {
                this.savingAnnualFee = false;
            }
        },

        async confirmExamPayment() {
            if (this.savingExam || !this.examPaymentStudent) return;
            const amount = Number(this.examPaymentAmount) || 0;
            if (amount <= 0) {
                this.showToast('Ingresá un monto válido');
                return;
            }

            this.savingExam = true;
            const previousPaid = !!this.examPaymentStudent.exam_paid;
            const previousPaidAmount = Number(this.examPaymentStudent.exam_paid_amount || 0);
            const previousPaymentHistory = JSON.parse(JSON.stringify(this.paymentHistory || []));

            const rollback = () => {
                this.addMonthlyRevenue(-amount);
                this.examPaymentStudent.exam_paid = previousPaid;
                this.examPaymentStudent.exam_paid_amount = previousPaidAmount;
                this.paymentHistory = previousPaymentHistory;
            };

            try {
                this.addMonthlyRevenue(amount);
                this.examPaymentStudent.exam_paid = true;
                this.examPaymentStudent.exam_paid_amount = amount;

                // Registrar transacción de examen en el historial de cobros (zona horaria Argentina)
                const dateObj = new Date();
                const arOpts = { timeZone: 'America/Argentina/Buenos_Aires' };
                const displayDate = dateObj.toLocaleDateString('es-AR', { ...arOpts, day: '2-digit', month: 'short', year: 'numeric' });
                const dayOfWeek = dateObj.toLocaleDateString('es-AR', { ...arOpts, weekday: 'long' });
                const monthName = dateObj.toLocaleDateString('es-AR', { ...arOpts, month: 'long', year: 'numeric' });

                const tx = {
                    id: this.createId(),
                    studentId: this.examPaymentStudent.id,
                    studentName: this.examPaymentStudent.name,
                    amount: amount,
                    type: 'Derecho a Examen',
                    rank: this.getNextRank(this.examPaymentStudent.rank),
                    method: this.paymentMethod || 'efectivo',
                    date: displayDate,
                    dayOfWeek: dayOfWeek.charAt(0).toUpperCase() + dayOfWeek.slice(1),
                    month: monthName.charAt(0).toUpperCase() + monthName.slice(1),
                    timestamp: Date.now()
                };
                if (!Array.isArray(this.paymentHistory)) this.paymentHistory = [];
                this.paymentHistory.unshift(tx);
                
                if (this.user) {
                    if (!this.isOnline) {
                        this.enqueueOfflineAction({ type: 'updateStudent', id: this.examPaymentStudent.id, payload: { exam_paid: true, exam_paid_amount: amount } });
                        await this.persistPayment(tx);
                    } else {
                        let { error } = await this.supabase
                            .from('tkd_students')
                            .update({ exam_paid: true, exam_paid_amount: amount })
                            .eq('id', this.examPaymentStudent.id);
                        if (error && String(error.message || '').toLowerCase().includes('exam_paid_amount')) {
                            const retry = await this.supabase
                                .from('tkd_students')
                                .update({ exam_paid: true })
                                .eq('id', this.examPaymentStudent.id);
                            error = retry.error;
                        }
                        if (error) {
                            rollback();
                            this.showToast('Error al registrar pago de examen');
                            return;
                        }
                        const payRes = await this.persistPayment(tx);
                        if (!payRes.ok) {
                            rollback();
                            this.showToast('Error al guardar pago de examen en tkd_payments');
                            return;
                        }
                    }
                }
                this.updateLocalCache();

                this.students = [...this.students];
                this.markRecentlyPaid(this.examPaymentStudent.id);
                this.showExamModal = false;
                this.triggerHaptic('success');
                this.showToast('Pago de examen registrado exitosamente');
            } catch (err) {
                console.error('Error en confirmExamPayment:', err);
                rollback();
                this.showToast('Error de red al registrar pago de examen');
            } finally {
                this.savingExam = false;
            }
        },

        async cancelExamPay(student) {
            if (!student) return;
            const paidAmount = Number(student.exam_paid_amount);
            const discount = paidAmount > 0 ? paidAmount : 15000;
            const previousPaid = !!student.exam_paid;
            const previousPaidAmount = Number(student.exam_paid_amount || 0);
            const previousPaymentHistory = JSON.parse(JSON.stringify(this.paymentHistory || []));
            const activeExamTxIdx = Array.isArray(this.paymentHistory)
                ? this.paymentHistory.findIndex(tx => tx && !tx.voided && tx.type === 'Derecho a Examen' && String(tx.studentId) === String(student.id))
                : -1;
            const voidedNow = new Date();
            const voidedAtIso = voidedNow.toISOString();
            const activeExamTxId = activeExamTxIdx !== -1 ? this.paymentHistory[activeExamTxIdx].id : null;

            student.exam_paid = false;
            student.exam_paid_amount = 0;
            this.addMonthlyRevenue(-discount);

            if (activeExamTxIdx !== -1) {
                const voidedDate = voidedNow.toLocaleDateString('es-AR', {
                    timeZone: 'America/Argentina/Buenos_Aires',
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                });
                this.paymentHistory[activeExamTxIdx] = {
                    ...this.paymentHistory[activeExamTxIdx],
                    voided: true,
                    voidedAt: voidedDate,
                    voidedTimestamp: voidedNow.getTime()
                };
                this.paymentHistory = [...this.paymentHistory];
            }

            const rollbackExamCancel = () => {
                this.addMonthlyRevenue(discount);
                student.exam_paid = previousPaid;
                student.exam_paid_amount = previousPaidAmount;
                this.paymentHistory = previousPaymentHistory;
            };

            if (this.user) {
                if (!this.isOnline) {
                    this.enqueueOfflineAction({ type: 'updateStudent', id: student.id, payload: { exam_paid: false, exam_paid_amount: 0 } });
                    if (activeExamTxId) await this.persistPaymentVoid(activeExamTxId, voidedAtIso);
                } else {
                    let { error } = await this.supabase
                        .from('tkd_students')
                        .update({ exam_paid: false, exam_paid_amount: 0 })
                        .eq('id', student.id);
                    if (error && String(error.message || '').toLowerCase().includes('exam_paid_amount')) {
                        const retry = await this.supabase
                            .from('tkd_students')
                            .update({ exam_paid: false })
                            .eq('id', student.id);
                        error = retry.error;
                    }
                    if (error) {
                        rollbackExamCancel();
                        this.showToast('Error al anular pago de examen');
                        return;
                    }
                    if (activeExamTxId) {
                        const voidRes = await this.persistPaymentVoid(activeExamTxId, voidedAtIso);
                        if (!voidRes.ok) {
                            rollbackExamCancel();
                            this.showToast('Error al anular pago de examen en tkd_payments');
                            return;
                        }
                    }
                }
            }
            this.updateLocalCache();
            this.students = [...this.students];
            this.showToast('Pago anulado y descontado de caja');
            this.triggerHaptic('heavy');
        },

        // --- UTILIDADES ---
        get filteredStudents() {
            const showArchived = this.archiveFilter === 'archived';
            const baseList = this.students.filter(s => !!s.archived === showArchived);
            if (this.search === '') return baseList;
            return baseList.filter(s => s.name.toLowerCase().includes(this.search.toLowerCase()));
        },

        getUpcomingExamDate() {
            const today = new Date();
            const year = today.getFullYear();
            
            // Meses en JS son 0-indexados: 3 = Abril, 7 = Agosto, 11 = Diciembre
            const dates = [
                new Date(year, 3, 10),
                new Date(year, 7, 10),
                new Date(year, 11, 10)
            ];
            
            // Buscamos la primera fecha de examen del año que todavía no haya pasado
            for (let i = 0; i < dates.length; i++) {
                if (today <= dates[i]) {
                    return dates[i];
                }
            }
            
            // Si ya pasaron los 3 del año, el próximo es abril del año que viene
            return new Date(year + 1, 3, 10);
        },

        formatExamDate(date) {
            if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '-';
            const formatted = date.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
            return formatted.charAt(0).toUpperCase() + formatted.slice(1);
        },



        getGreeting() {
            const h = new Date().getHours();
            if (h < 12) return '☀️ Buen día';
            if (h < 19) return '🌤️ Buenas tardes';
            return '🌙 Buenas noches';
        },

        getPageTitle() {
            const map = { 'dashboard': 'General', 'students': 'Alumnos', 'attendance': 'Tomar Lista', 'history': 'Historial', 'exams': 'Examen' };
            return map[this.view];
        },
        getPageSubtitle() {
            if (this.view === 'attendance') return 'Seleccioná a los presentes';
            if (this.view === 'students') return 'Tocá un alumno para ver su perfil';
            return new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
        },

        calculateAge(dob) {
            if (!dob) return '-';
            const match = String(dob).match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (match) {
                const birthYear = Number(match[1]);
                const birthMonth = Number(match[2]);
                const birthDay = Number(match[3]);
                const { year, month, day } = this.getArgentinaDateParts();
                let age = year - birthYear;
                if (month < birthMonth || (month === birthMonth && day < birthDay)) {
                    age--;
                }
                return age >= 0 ? age : 0;
            }
            const diff = Date.now() - new Date(dob).getTime();
            return Math.floor(diff / (1000 * 60 * 60 * 24 * 365.25));
        },

        countSaturdays(targetDate) {
            let count = 0; let current = new Date();
            while (current <= targetDate) {
                if (current.getDay() === 6) count++;
                current.setDate(current.getDate() + 1);
            }
            return count;
        },

        getNextRank(rank) {
            const idx = this.ranks.indexOf(rank);
            return (idx !== -1 && idx < this.ranks.length - 1) ? this.ranks[idx+1] : 'Dan (Máximo)';
        },

        formatMoney(amount) { 
            return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 0 }).format(amount || 0); 
        },

        getCardStyle(rank) {
            if (!rank) return 'card-Blanco';
            let isAvz = rank.includes('Avz');
            
            if (rank.includes('Blanco')) return 'card-Blanco';
            if (rank.includes('Amarillo')) return isAvz ? 'card-Amarillo-Avz' : 'card-Amarillo';
            if (rank.includes('Azul')) return isAvz ? 'card-Azul-Avz' : 'card-Azul';
            if (rank.includes('Rojo')) return isAvz ? 'card-Rojo-Avz' : 'card-Rojo';
            if (rank.includes('Negro')) return 'card-Negro';
            
            return 'card-Blanco';
        }
    };
}

// Registro global seguro en window y en Alpine
window.tkdApp = tkdApp;
if (window.Alpine) {
    window.Alpine.data('tkdApp', tkdApp);
} else {
    document.addEventListener('alpine:init', () => {
        window.Alpine.data('tkdApp', tkdApp);
    });
}

// --- Registro del Service Worker ---
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
}

// ===================================
// LIQUID GLASS CANVAS SHADER (PERFECT VSYNC & HIDPI)
// ===================================
(function initLiquidCanvas() {
    function startCanvas() {
        const canvas = document.getElementById('bg-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { alpha: true });
        if (!ctx) return;

        let width = 0, height = 0, dpr = 1;

        function resize() {
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = window.innerWidth;
            height = window.innerHeight;
            canvas.width = Math.floor(width * dpr);
            canvas.height = Math.floor(height * dpr);
            canvas.style.width = width + 'px';
            canvas.style.height = height + 'px';
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        window.addEventListener('resize', resize, { passive: true });
        resize();

        let lastTime = performance.now();
        let t = 0;

        function render(now) {
            const dt = Math.min((now - lastTime) / 1000, 0.05);
            lastTime = now;
            t += dt * 0.18; // Delta-time continuo perfecto

            ctx.clearRect(0, 0, width, height);

            const isDark = document.documentElement.classList.contains('dark');

            const r1 = Math.max(width, height) * 0.45;
            const r2 = Math.max(width, height) * 0.40;
            const r3 = Math.max(width, height) * 0.35;

            const x1 = width * 0.3 + Math.sin(t * 0.7) * (width * 0.15);
            const y1 = height * 0.3 + Math.cos(t * 0.5) * (height * 0.15);

            const x2 = width * 0.7 + Math.cos(t * 0.6) * (width * 0.15);
            const y2 = height * 0.7 + Math.sin(t * 0.8) * (height * 0.15);

            const x3 = width * 0.5 + Math.sin(t * 1.0) * (width * 0.1);
            const y3 = height * 0.5 + Math.cos(t * 0.4) * (height * 0.1);

            // Esfera 1 (Indigo)
            const g1 = ctx.createRadialGradient(x1, y1, 10, x1, y1, r1);
            g1.addColorStop(0, isDark ? 'rgba(79, 70, 229, 0.35)' : 'rgba(129, 140, 248, 0.40)');
            g1.addColorStop(1, 'rgba(129, 140, 248, 0)');
            ctx.fillStyle = g1;
            ctx.beginPath(); ctx.arc(x1, y1, r1, 0, Math.PI * 2); ctx.fill();

            // Esfera 2 (Púrpura)
            const g2 = ctx.createRadialGradient(x2, y2, 10, x2, y2, r2);
            g2.addColorStop(0, isDark ? 'rgba(124, 58, 237, 0.30)' : 'rgba(192, 132, 252, 0.38)');
            g2.addColorStop(1, 'rgba(192, 132, 252, 0)');
            ctx.fillStyle = g2;
            ctx.beginPath(); ctx.arc(x2, y2, r2, 0, Math.PI * 2); ctx.fill();

            // Esfera 3 (Celeste)
            const g3 = ctx.createRadialGradient(x3, y3, 10, x3, y3, r3);
            g3.addColorStop(0, isDark ? 'rgba(14, 165, 233, 0.25)' : 'rgba(56, 189, 248, 0.35)');
            g3.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = g3;
            ctx.beginPath(); ctx.arc(x3, y3, r3, 0, Math.PI * 2); ctx.fill();

            requestAnimationFrame(render);
        }

        requestAnimationFrame(render);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startCanvas);
    } else {
        startCanvas();
    }
})();

