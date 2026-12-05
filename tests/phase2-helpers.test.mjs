import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appJsPath = path.resolve(__dirname, '..', 'app.js');

function createAppInstance() {
    const code = fs.readFileSync(appJsPath, 'utf8');
    const storage = new Map();
    const localStorageMock = {
        getItem: (k) => (storage.has(k) ? storage.get(k) : null),
        setItem: (k, v) => storage.set(k, String(v)),
        removeItem: (k) => storage.delete(k)
    };
    const sandbox = {
        console,
        Date,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Set,
        Map,
        JSON,
        Intl,
        RegExp,
        encodeURIComponent,
        setTimeout,
        clearTimeout,
        localStorage: localStorageMock,
        navigator: { onLine: true, vibrate: () => {} },
        window: {
            addEventListener: () => {},
            matchMedia: () => ({ matches: false }),
            navigator: { onLine: true },
            innerWidth: 1024,
            innerHeight: 768
        },
        document: {
            readyState: 'loading',
            addEventListener: () => {},
            getElementById: () => null,
            documentElement: { classList: { toggle: () => {}, add: () => {}, remove: () => {} } }
        },
        confirm: () => true
    };
    vm.createContext(sandbox);
    vm.runInContext(code, sandbox, { filename: 'app.js' });
    return sandbox.tkdApp();
}

test('getMedicalCertStatus: missing cuando no hay fecha o es inválida', () => {
    const app = createAppInstance();
    assert.equal(app.getMedicalCertStatus(null, '2026-06-15'), 'missing');
    assert.equal(app.getMedicalCertStatus({}, '2026-06-15'), 'missing');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '' }, '2026-06-15'), 'missing');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: null }, '2026-06-15'), 'missing');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: 'fecha-invalida' }, '2026-06-15'), 'missing');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2026-02-30' }, '2026-06-15'), 'missing');
});

test('getMedicalCertStatus: expired cuando ya venció', () => {
    const app = createAppInstance();
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2026-06-14' }, '2026-06-15'), 'expired');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2025-12-31' }, '2026-06-15'), 'expired');
});

test('getMedicalCertStatus: expiring cuando vence hoy o en <= 30 días', () => {
    const app = createAppInstance();
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2026-06-15' }, '2026-06-15'), 'expiring');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2026-06-30' }, '2026-06-15'), 'expiring');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2026-07-15' }, '2026-06-15'), 'expiring');
});

test('getMedicalCertStatus: valid cuando vence en > 30 días', () => {
    const app = createAppInstance();
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2026-07-16' }, '2026-06-15'), 'valid');
    assert.equal(app.getMedicalCertStatus({ medical_cert_expiry: '2027-01-01' }, '2026-06-15'), 'valid');
});

test('getMedicalCertBadgeInfo: devuelve etiquetas y fecha formateada correctamente', () => {
    const app = createAppInstance();
    const validBadge = app.getMedicalCertBadgeInfo({ medical_cert_expiry: '2026-12-20' }, '2026-06-15');
    assert.equal(validBadge.status, 'valid');
    assert.equal(validBadge.expiryFormatted, '20/12/2026');
    assert.equal(validBadge.shortLabel, 'Apto OK');

    const expiringBadge = app.getMedicalCertBadgeInfo({ medical_cert_expiry: '2026-06-25' }, '2026-06-15');
    assert.equal(expiringBadge.status, 'expiring');
    assert.equal(expiringBadge.shortLabel, 'Apto ≤30d');

    const expiredBadge = app.getMedicalCertBadgeInfo({ medical_cert_expiry: '2026-05-01' }, '2026-06-15');
    assert.equal(expiredBadge.status, 'expired');
    assert.equal(expiredBadge.shortLabel, 'Apto Vencido');

    const missingBadge = app.getMedicalCertBadgeInfo({}, '2026-06-15');
    assert.equal(missingBadge.status, 'missing');
    assert.equal(missingBadge.shortLabel, 'Sin Apto');
});

test('isAnnualFeePaid y getAnnualFeeStatus: distingue paga vs pendiente por año', () => {
    const app = createAppInstance();
    assert.equal(app.isAnnualFeePaid({ annual_fee_year: 2026, annual_fee_amount: 18000 }, 2026), true);
    assert.equal(app.isAnnualFeePaid({ annual_fee_year: '2026', annual_fee_amount: 18000 }, 2026), true);
    assert.equal(app.isAnnualFeePaid({ annual_fee_year: 2025, annual_fee_amount: 15000 }, 2026), false);
    assert.equal(app.isAnnualFeePaid({ annual_fee_year: null }, 2026), false);
    assert.equal(app.isAnnualFeePaid({}, 2026), false);

    const paidStatus = { ...app.getAnnualFeeStatus({ annual_fee_year: 2026, annual_fee_amount: 18000 }, 2026) };
    assert.deepEqual(paidStatus, {
        paid: true,
        year: 2026,
        amount: 18000,
        label: 'Matrícula 2026 Paga'
    });

    const pendingStatus = { ...app.getAnnualFeeStatus({ annual_fee_year: 2025, annual_fee_amount: 15000 }, 2026) };
    assert.deepEqual(pendingStatus, {
        paid: false,
        year: 2026,
        amount: 0,
        label: 'Matrícula 2026 Pendiente'
    });
});

test('confirmAnnualFeePayment: registra matrícula en paymentHistory y caja mensual sin tocar deuda ni mora', async () => {
    const app = createAppInstance();
    const student = app.normalizeStudentRecord({
        id: 'st-1',
        name: 'Juan Pérez',
        rank: 'Amarillo',
        debt: 30000,
        tuition: 15000,
        annual_fee_year: null,
        annual_fee_amount: 0
    });
    app.students = [student];
    app.debtDetails = {
        'st-1': [
            { month: '2026-05', label: 'Mayo 2026', amount: 15000, paid: false },
            { month: '2026-06', label: 'Junio 2026', amount: 15000, paid: false }
        ]
    };
    app.historyData = [];
    app.paymentHistory = [];
    app.user = null; // modo local sin Supabase
    app.showToast = () => {};
    app.triggerHaptic = () => {};

    app.openAnnualFeeModal(student);
    app.annualFeeAmount = 20000;
    app.paymentMethod = 'transferencia';

    await app.confirmAnnualFeePayment();

    const currentYear = app.getCurrentYear();
    assert.equal(student.annual_fee_year, currentYear);
    assert.equal(student.annual_fee_amount, 20000);
    // La deuda mensual y su desglose NO deben alterarse
    assert.equal(student.debt, 30000);
    assert.equal(app.debtDetails['st-1'].length, 2);
    assert.equal(app.debtDetails['st-1'][0].amount, 15000);
    assert.equal(app.debtDetails['st-1'][1].amount, 15000);
    // Caja mensual incrementada
    assert.equal(app.getCurrentMonthRevenue(), 20000);
    // Transacción asentada en paymentHistory con el concepto esperado
    assert.equal(app.paymentHistory.length, 1);
    const tx = app.paymentHistory[0];
    assert.equal(tx.type, 'Matrícula / Libreta Anual');
    assert.equal(tx.concept, `Matrícula / Libreta Anual ${currentYear}`);
    assert.equal(tx.amount, 20000);
    assert.equal(tx.method, 'transferencia');
    assert.equal(tx.studentId, 'st-1');
    assert.equal(app.isAnnualFeePaid(student, currentYear), true);
});

test('voidPayment: anular matrícula revierte annual_fee_year/amount y caja sin alterar deuda de cuotas', async () => {
    const app = createAppInstance();
    const currentYear = app.getCurrentYear();
    const student = app.normalizeStudentRecord({
        id: 'st-2',
        name: 'Lucía Gómez',
        debt: 15000,
        annual_fee_year: currentYear,
        annual_fee_amount: 18000
    });
    app.students = [student];
    app.user = null;
    app.showToast = () => {};
    app.triggerHaptic = () => {};
    app.saveSettingsToDB = async () => true;

    app.addMonthlyRevenue(18000);
    const { tx } = app.buildAnnualFeePaymentRecord(student, 18000, 'efectivo', currentYear);
    app.paymentHistory = [tx];

    await app.voidPayment(tx);

    assert.equal(student.annual_fee_year, null);
    assert.equal(student.annual_fee_amount, 0);
    assert.equal(student.debt, 15000); // deuda de cuotas intacta
    assert.equal(app.getCurrentMonthRevenue(), 0);
    assert.equal(app.paymentHistory[0].voided, true);
});

test('normalizeStudentRecord: tolera registros legacy sin columnas de Fase 2', () => {
    const app = createAppInstance();
    const norm = app.normalizeStudentRecord({
        id: 'legacy-1',
        name: 'Alumno Legacy',
        rank: 'Blanco',
        debt: null
    });
    assert.equal(norm.guardian_name, '');
    assert.equal(norm.guardian_phone, '');
    assert.equal(norm.family_group_id, '');
    assert.equal(norm.family_discount_pct, 0);
    assert.equal(norm.emergency_contact_name, '');
    assert.equal(norm.emergency_contact_phone, '');
    assert.equal(norm.medical_cert_expiry, '');
    assert.equal(norm.last_exam_date, '');
    assert.equal(norm.annual_fee_year, null);
    assert.equal(norm.annual_fee_amount, 0);
    assert.equal(norm.debt, 0);
});

test('buildTelUrl: limpia teléfonos y descarta valores inválidos', () => {
    const app = createAppInstance();
    assert.equal(app.buildTelUrl('+54 9 11 5555-1234'), 'tel:+5491155551234');
    assert.equal(app.buildTelUrl('11-5555-1234'), 'tel:1155551234');
    assert.equal(app.buildTelUrl(''), '#');
    assert.equal(app.buildTelUrl('123'), '#');
});

test('onFamilyGroupChange: autocompleta tutor y teléfono solo si están vacíos', () => {
    const app = createAppInstance();
    app.students = [
        app.normalizeStudentRecord({
            id: 'h1',
            name: 'Mateo Gómez',
            family_group_id: 'Familia Gómez',
            guardian_name: 'Carlos Gómez',
            guardian_phone: '1155551111'
        })
    ];
    app.form = app.normalizeStudentRecord({
        id: 'h2',
        name: 'Sofía Gómez',
        family_group_id: 'familia gómez',
        guardian_name: '',
        guardian_phone: ''
    });

    app.onFamilyGroupChange();
    assert.equal(app.form.guardian_name, 'Carlos Gómez');
    assert.equal(app.form.guardian_phone, '1155551111');

    // No debe sobrescribir si el usuario ya completó el campo
    app.form.guardian_name = 'Laura Gómez';
    app.form.guardian_phone = '';
    app.onFamilyGroupChange();
    assert.equal(app.form.guardian_name, 'Laura Gómez');
    assert.equal(app.form.guardian_phone, '1155551111');
});

test('applyFamilyDiscount y buildMonthlyFeeLabel: aplica porcentaje y genera concepto familiar', () => {
    const app = createAppInstance();
    assert.equal(app.applyFamilyDiscount(15000, { family_discount_pct: 15 }), 12750);
    assert.equal(app.applyFamilyDiscount(15000, { family_discount_pct: 20 }), 12000);
    assert.equal(app.applyFamilyDiscount(15000, { family_discount_pct: 0 }), 15000);
    assert.equal(app.applyFamilyDiscount(15000, null), 15000);

    const baseDec = app.getMonthLabel('2026-12');
    assert.equal(
        app.buildMonthlyFeeLabel('2026-12', { family_discount_pct: 15 }),
        `Cuota ${baseDec} (Desc. familiar 15%)`
    );
    assert.equal(
        app.buildMonthlyFeeLabel('2026-12', { family_discount_pct: 0 }),
        baseDec
    );
});

test('checkNewMonthBilling: factura con descuento familiar y concepto detallado', async () => {
    const app = createAppInstance();
    const { monthKey } = app.getArgentinaDateParts();
    const [y, m] = monthKey.split('-').map(Number);
    const prevDate = new Date(Date.UTC(y, m - 2, 15));
    const prevMonthKey = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}`;

    app.priceTiers = { tier1: 20000, tier2: 22000, tier3: 25000, lastApplied: 1 };
    app.lastBilled = prevMonthKey;
    app.isOnline = true;
    app.showToast = () => {};
    app.saveSettingsToDB = async () => true;
    app.applyTierAdjustment = async () => {};
    app.supabase = {
        from: () => ({
            update: () => ({
                eq: async () => ({ error: null })
            })
        })
    };

    const s1 = app.normalizeStudentRecord({ id: 'fam-1', name: 'Hermano Mayor', debt: 0, family_discount_pct: 0 });
    const s2 = app.normalizeStudentRecord({ id: 'fam-2', name: 'Hermano Menor', debt: 0, family_discount_pct: 15 });
    app.students = [s1, s2];
    app.debtDetails = {};

    await app.checkNewMonthBilling();

    assert.equal(s1.debt, 20000);
    assert.equal(s2.debt, 17000);
    assert.equal(app.debtDetails['fam-2'].length, 1);
    assert.equal(app.debtDetails['fam-2'][0].amount, 17000);
    assert.match(app.debtDetails['fam-2'][0].label, /\(Desc\. familiar 15%\)$/);
    assert.equal(app.debtDetails['fam-2'][0].familyDiscountPct, 15);
});

test('familyGroups y buildFamilyWhatsAppUrl: consolida deuda familiar y genera enlace al tutor', () => {
    const app = createAppInstance();
    const s1 = app.normalizeStudentRecord({
        id: 'f1',
        name: 'Mateo Gómez',
        rank: 'Amarillo',
        debt: 20000,
        family_group_id: 'Familia Gómez',
        guardian_name: 'Carlos Gómez',
        guardian_phone: '1155552222',
        family_discount_pct: 0
    });
    const s2 = app.normalizeStudentRecord({
        id: 'f2',
        name: 'Sofía Gómez',
        rank: 'Blanco',
        debt: 17000,
        family_group_id: 'Familia Gómez',
        guardian_name: 'Carlos Gómez',
        guardian_phone: '1155552222',
        family_discount_pct: 15
    });
    app.students = [s1, s2];
    app.debtDetails = {
        f1: [{ month: '2026-12', label: 'Diciembre 2026', amount: 20000, paid: false }],
        f2: [{ month: '2026-12', label: 'Cuota Diciembre 2026 (Desc. familiar 15%)', amount: 17000, paid: false }]
    };

    const groups = app.familyGroups;
    assert.equal(groups.length, 1);
    assert.equal(groups[0].name, 'Familia Gómez');
    assert.equal(groups[0].members.length, 2);
    assert.equal(groups[0].totalDebt, 37000);
    assert.equal(groups[0].netBalance, 37000);

    const url = app.buildFamilyWhatsAppUrl('Familia Gómez');
    assert.ok(url.startsWith('https://wa.me/5491155552222?text='));
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    assert.match(decoded, /Hola Carlos/);
    assert.match(decoded, /Mateo Gómez/);
    assert.match(decoded, /Sofía Gómez/);
    assert.match(decoded, /Desc\. familiar 15%/);
    assert.match(decoded, /Total consolidado a abonar/);
    assert.match(decoded, /37\.000/);

    // Sin guardian_phone devuelve '#'
    s1.guardian_phone = '';
    s2.guardian_phone = '';
    assert.equal(app.buildFamilyWhatsAppUrl('Familia Gómez'), '#');
});

test('getExamEligibility: evalúa missing_date, partial y eligible contando clases desde last_exam_date inclusive', () => {
    const app = createAppInstance();
    app.examRequirements = {
        ...app.examRequirements,
        'Blanco': { minMonths: 3, minClasses: 4 }
    };

    // 1. Sin fecha de último examen
    const noDateStudent = app.normalizeStudentRecord({ id: 'e1', name: 'Ana', rank: 'Blanco', last_exam_date: '' });
    const resMissing = app.getExamEligibility(noDateStudent, '2026-06-15');
    assert.equal(resMissing.status, 'missing_date');
    assert.equal(resMissing.requiredClasses, 4);
    assert.equal(resMissing.requiredMonths, 3);

    // 2. Clases en historyData: 1 anterior (no cuenta), 1 el mismo día del examen (sí cuenta), 2 posteriores = 3 clases
    const student = app.normalizeStudentRecord({ id: 'e2', name: 'Bruno', rank: 'Blanco', last_exam_date: '2026-03-10' });
    app.historyData = [
        {
            id: 'm1',
            name: 'Marzo 2026',
            classes: [
                { id: '2026-03-05', attendeeIds: ['e2'], attendees: ['Bruno'] }, // anterior -> NO cuenta
                { id: '2026-03-10', attendeeIds: ['e2'], attendees: ['Bruno'] }, // mismo día -> SÍ cuenta
                { id: '2026-03-20', attendeeIds: ['e2'], attendees: ['Bruno'] }
            ]
        },
        {
            id: 'm2',
            name: 'Abril 2026',
            classes: [
                { id: '2026-04-02', attendeeIds: ['e2'], attendees: ['Bruno'] }
            ]
        }
    ];

    // Al 2026-06-15: pasaron 3 meses completos (cumple meses), pero tiene 3/4 clases (partial)
    const resPartial = app.getExamEligibility(student, '2026-06-15');
    assert.equal(resPartial.status, 'partial');
    assert.equal(resPartial.monthsInRank, 3);
    assert.equal(resPartial.attendedClasses, 3);
    assert.equal(resPartial.missingClasses, 1);
    assert.equal(resPartial.missingMonths, 0);
    assert.equal(app.getExamEligibilityBadgeText(resPartial), 'Faltan 1 clase');

    // Agregamos 1 clase más -> ahora tiene 4/4 clases y 3/3 meses -> eligible
    app.historyData[1].classes.push({ id: '2026-04-10', attendeeIds: ['e2'], attendees: ['Bruno'] });
    const resEligible = app.getExamEligibility(student, '2026-06-15');
    assert.equal(resEligible.status, 'eligible');
    assert.equal(resEligible.attendedClasses, 4);
    assert.equal(resEligible.monthsInRank, 3);
    assert.equal(resEligible.missingClasses, 0);
    assert.equal(resEligible.missingMonths, 0);
    assert.equal(app.getExamEligibilityBadgeText(resEligible), 'Apto para rendir');

    // Si evaluamos antes de cumplir 3 meses (2026-05-15 -> 2 meses): partial por meses
    const resMonthsShort = app.getExamEligibility(student, '2026-05-15');
    assert.equal(resMonthsShort.status, 'partial');
    assert.equal(resMonthsShort.monthsInRank, 2);
    assert.equal(resMonthsShort.missingMonths, 1);
    assert.equal(resMonthsShort.missingClasses, 0);
});

test('promotePaidStudents: actualiza automáticamente last_exam_date al promocionar', async () => {
    const app = createAppInstance();
    const s = app.normalizeStudentRecord({
        id: 'p1',
        name: 'Camila',
        rank: 'Blanco',
        exam_paid: true,
        exam_paid_amount: 12000,
        last_exam_date: '2026-01-10'
    });
    app.students = [s];
    app.user = null;
    app.showToast = () => {};
    app.triggerHaptic = () => {};
    app.saveSettingsToDB = async () => true;

    await app.promotePaidStudents();

    assert.equal(s.rank, 'Amarillo');
    assert.equal(s.exam_paid, false);
    assert.equal(s.last_exam_date, app.getLocalISODate());
});
