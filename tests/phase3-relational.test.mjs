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

function createMockSupabase() {
    const ops = [];
    const client = {
        ops,
        from(table) {
            return {
                insert(payload) {
                    ops.push({ table, op: 'insert', payload });
                    return Promise.resolve({ data: [payload], error: null });
                },
                upsert(payload, options) {
                    ops.push({ table, op: 'upsert', payload, options });
                    return Promise.resolve({ data: Array.isArray(payload) ? payload : [payload], error: null });
                },
                update(payload) {
                    return {
                        eq(col, val) {
                            const entry = { table, op: 'update', payload, filter: { [col]: val } };
                            ops.push(entry);
                            const promise = Promise.resolve({ data: [{ [col]: val }], error: null });
                            promise.select = () => Promise.resolve({ data: [{ [col]: val }], error: null });
                            return promise;
                        }
                    };
                },
                delete() {
                    const filters = {};
                    const builder = {
                        eq(col, val) {
                            filters[col] = val;
                            return builder;
                        },
                        then(resolve, reject) {
                            ops.push({ table, op: 'delete', filters: { ...filters } });
                            return Promise.resolve({ data: [], error: null }).then(resolve, reject);
                        }
                    };
                    return builder;
                }
            };
        }
    };
    return client;
}

test('mapUiPaymentToDb y mapDbPaymentToUi: preserva campos clave, anulaciones y meses cubiertos', () => {
    const app = createAppInstance();
    const students = [app.normalizeStudentRecord({ id: 's1', name: 'Sofía Gómez' })];
    const tx = {
        id: 'pay-001',
        receiptNumber: 'REC-123456',
        studentId: 's1',
        studentName: 'Sofía Gómez',
        amount: 17000,
        method: 'transferencia',
        type: 'Cuota Diciembre de 2026 (Desc. familiar 15%)',
        concept: 'Cuota Diciembre de 2026 (Desc. familiar 15%)',
        balanceAfter: 0,
        affectedMonthKeys: [{ month: '2026-12', amountApplied: 17000, wasFullPaid: true }],
        voided: false,
        timestamp: Date.UTC(2026, 11, 5, 15, 0, 0)
    };

    const dbRow = app.mapUiPaymentToDb(tx, 'coach-1');
    assert.equal(dbRow.id, 'pay-001');
    assert.equal(dbRow.user_id, 'coach-1');
    assert.equal(dbRow.student_id, 's1');
    assert.equal(dbRow.receipt_number, 'REC-123456');
    assert.equal(dbRow.amount, 17000);
    assert.equal(dbRow.status, 'active');
    assert.equal(dbRow.voided_at, null);
    assert.equal(dbRow.months_covered.length, 1);

    const uiBack = app.mapDbPaymentToUi(dbRow, students);
    assert.equal(uiBack.id, 'pay-001');
    assert.equal(uiBack.studentName, 'Sofía Gómez');
    assert.equal(uiBack.amount, 17000);
    assert.equal(uiBack.method, 'transferencia');
    assert.equal(uiBack.voided, false);
    assert.equal(uiBack.balanceAfter, 0);
    assert.equal(uiBack.affectedMonthKeys[0].month, '2026-12');

    // Pago anulado
    const voidedUi = app.mapDbPaymentToUi({ ...dbRow, status: 'voided', voided_at: '2026-12-06T15:00:00.000Z' }, students);
    assert.equal(voidedUi.voided, true);
    assert.ok(voidedUi.voidedAt);
});

test('mapStudentChargesToDbRows y mapDbChargesToDebtDetails: conserva descuento familiar y crédito', () => {
    const app = createAppInstance();
    const entries = [
        {
            month: '2026-11',
            label: 'Cuota Noviembre de 2026 (Desc. familiar 15%)',
            amount: 0,
            paidAmount: 17000,
            creditApplied: 2000,
            familyDiscountPct: 15,
            paid: true
        },
        {
            month: '2026-12',
            label: 'Cuota Diciembre de 2026 (Desc. familiar 15%)',
            amount: 17000,
            paidAmount: 0,
            creditApplied: 0,
            familyDiscountPct: 15,
            enrolledThisMonth: true,
            paid: false
        }
    ];

    const dbRows = app.mapStudentChargesToDbRows('s1', entries, 'coach-1');
    assert.equal(dbRows.length, 2);
    assert.equal(dbRows[0].month_key, '2026-11');
    assert.equal(dbRows[0].credit_applied, 2000);
    assert.equal(dbRows[0].family_discount_pct, 15);
    assert.equal(dbRows[0].paid, true);
    assert.equal(dbRows[1].enrolled_this_month, true);
    assert.equal(dbRows[1].paid_at, null);

    const rebuilt = app.mapDbChargesToDebtDetails(dbRows);
    assert.equal(rebuilt.s1.length, 2);
    assert.equal(rebuilt.s1[0].month, '2026-11');
    assert.equal(rebuilt.s1[0].creditApplied, 2000);
    assert.equal(rebuilt.s1[1].familyDiscountPct, 15);
    assert.equal(rebuilt.s1[1].enrolledThisMonth, true);
});

test('buildHistoryDataFromRelational: reconstruye clases, recaudación mensual y alimenta getExamEligibility', () => {
    const app = createAppInstance();
    const s1 = app.normalizeStudentRecord({ id: 's1', name: 'Bruno', rank: 'Blanco', last_exam_date: '2026-03-10' });
    app.students = [s1];
    app.examRequirements = { ...app.examRequirements, 'Blanco': { minMonths: 3, minClasses: 2 } };

    const attendanceRows = [
        { class_date: '2026-03-05', student_id: 's1' }, // antes del examen
        { class_date: '2026-03-10', student_id: 's1' }, // día del examen (inclusive)
        { class_date: '2026-04-02', student_id: 's1' }
    ];
    const paymentRows = [
        { id: 'p1', amount: 15000, status: 'active', created_at: '2026-04-05T15:00:00Z' },
        { id: 'p2', amount: 12000, status: 'voided', created_at: '2026-04-06T15:00:00Z' }, // anulado, no suma
        { id: 'p3', amount: 18000, status: 'active', created_at: '2026-03-10T15:00:00Z' }
    ];

    app.historyData = app.buildHistoryDataFromRelational(attendanceRows, paymentRows, app.students);
    assert.equal(app.historyData.length, 2);
    // Abril primero (más reciente)
    assert.equal(app.historyData[0].revenue, 15000);
    assert.equal(app.historyData[0].classes.length, 1);
    assert.equal(app.historyData[0].classes[0].id, '2026-04-02');
    assert.deepEqual([...app.historyData[0].classes[0].attendees], ['Bruno']);
    // Marzo segundo
    assert.equal(app.historyData[1].revenue, 18000);
    assert.equal(app.historyData[1].classes.length, 2);

    // Integración directa con getExamEligibility
    const elig = app.getExamEligibility(s1, '2026-06-15');
    assert.equal(elig.status, 'eligible');
    assert.equal(elig.attendedClasses, 2);
    assert.equal(elig.monthsInRank, 3);
});

test('saveSettingsToDB: persiste solo configuración pura sin _cmk_meta ni arrays monolíticos', async () => {
    const app = createAppInstance();
    const mock = createMockSupabase();
    app.supabase = mock;
    app.user = { id: 'coach-1' };
    app.isOnline = true;
    app.historyData = [{ id: 'm1', name: 'Diciembre 2026', classes: [] }];
    app.paymentHistory = [{ id: 'p1', amount: 15000 }];
    app.debtDetails = { s1: [{ month: '2026-12', amount: 15000, paid: false }] };
    app.lastBilled = '2026-12';
    app.adminWhatsapp = '5491138245582';

    const ok = await app.saveSettingsToDB(true);
    assert.equal(ok, true);
    assert.equal(mock.ops.length, 1);
    const saved = mock.ops[0];
    assert.equal(saved.table, 'tkd_settings');
    assert.equal(saved.op, 'update');
    assert.ok('price_tiers' in saved.payload);
    assert.ok('exam_tiers' in saved.payload);
    assert.ok('exam_requirements' in saved.payload);
    assert.ok('schedules' in saved.payload);
    assert.ok('last_billed' in saved.payload);
    assert.ok('admin_whatsapp' in saved.payload);
    assert.equal('history_data' in saved.payload, false);
    assert.equal('payment_history' in saved.payload, false);
    assert.equal('debt_details' in saved.payload, false);
});

test('confirmPayment, voidPayment, saveAttendance y promotePaidStudents usan tablas relacionales sin tocar tkd_settings', async () => {
    const app = createAppInstance();
    const mock = createMockSupabase();
    app.supabase = mock;
    app.user = { id: 'coach-1' };
    app.isOnline = true;
    app.showToast = () => {};
    app.triggerHaptic = () => {};

    const s1 = app.normalizeStudentRecord({
        id: 's1',
        name: 'Camila',
        rank: 'Blanco',
        debt: 15000,
        tuition: 15000,
        exam_paid: true,
        exam_paid_amount: 12000
    });
    app.students = [s1];
    app.debtDetails = { s1: [{ month: '2026-12', label: 'Diciembre 2026', amount: 15000, paid: false }] };

    // 1. Cobro de cuota
    app.openPaymentModal(s1);
    app.paymentAmount = 15000;
    await app.confirmPayment();

    const tablesAfterPay = mock.ops.map(o => `${o.table}:${o.op}`);
    assert.ok(tablesAfterPay.includes('tkd_students:update'));
    assert.ok(tablesAfterPay.includes('tkd_student_charges:upsert'));
    assert.ok(tablesAfterPay.includes('tkd_payments:upsert'));
    assert.equal(mock.ops.some(o => o.table === 'tkd_settings'), false);

    // 2. Anulación del pago
    const tx = app.paymentHistory[0];
    mock.ops.length = 0;
    await app.voidPayment(tx);
    const tablesAfterVoid = mock.ops.map(o => `${o.table}:${o.op}`);
    assert.ok(tablesAfterVoid.includes('tkd_students:update'));
    assert.ok(tablesAfterVoid.includes('tkd_student_charges:upsert'));
    assert.ok(tablesAfterVoid.includes('tkd_payments:update'));
    assert.equal(mock.ops.some(o => o.table === 'tkd_settings'), false);

    // 3. Asistencia
    mock.ops.length = 0;
    app.attendanceBuffer = ['s1'];
    await app.saveAttendance();
    assert.deepEqual(mock.ops.map(o => `${o.table}:${o.op}`), ['tkd_attendance:upsert']);

    // 4. Promoción de graduados -> registra en tkd_graduations
    mock.ops.length = 0;
    await app.promotePaidStudents();
    const tablesAfterPromo = mock.ops.map(o => `${o.table}:${o.op}`);
    assert.ok(tablesAfterPromo.includes('tkd_students:update'));
    assert.ok(tablesAfterPromo.includes('tkd_graduations:insert'));
    assert.equal(mock.ops.some(o => o.table === 'tkd_settings'), false);
    assert.equal(app.graduations.length, 1);
    assert.equal(app.graduations[0].from_rank, 'Blanco');
    assert.equal(app.graduations[0].to_rank, 'Amarillo');
    assert.equal(app.graduations[0].fee_amount, 12000);
});

test('syncOfflineQueue: sincroniza todas las acciones relacionales al recuperar conexión', async () => {
    const app = createAppInstance();
    const mock = createMockSupabase();
    app.supabase = mock;
    app.user = { id: 'coach-1' };
    app.showToast = () => {};

    // Simular operaciones offline
    app.isOnline = false;
    await app.persistPayment({ id: 'p-off', studentId: 's1', studentName: 'Ana', amount: 15000, method: 'efectivo', type: 'Cuota' });
    await app.persistPaymentVoid('p-off', '2026-12-05T10:00:00Z');
    await app.persistStudentCharges('s1', [{ month: '2026-12', label: 'Diciembre 2026', amount: 15000, paid: false }]);
    await app.persistAttendanceRows('2026-12-04', ['s1']);
    await app.deleteAttendanceByDate('2026-12-04');
    await app.persistGraduations([{ user_id: 'coach-1', student_id: 's1', from_rank: 'Blanco', to_rank: 'Amarillo', exam_date: '2026-12-04', fee_amount: 12000 }]);

    assert.equal(app.offlineQueue.length, 6);
    assert.equal(mock.ops.length, 0);

    // Recuperar señal y sincronizar
    app.isOnline = true;
    await app.syncOfflineQueue();

    assert.equal(app.offlineQueue.length, 0);
    assert.deepEqual(
        mock.ops.map(o => `${o.table}:${o.op}`),
        [
            'tkd_payments:upsert',
            'tkd_payments:update',
            'tkd_student_charges:upsert',
            'tkd_attendance:upsert',
            'tkd_attendance:delete',
            'tkd_graduations:insert'
        ]
    );
});
