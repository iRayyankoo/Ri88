// Exact BigInt rational Sharia Inheritance (Fara'id) engine aligned with Saudi Personal Status Law
// (Royal Decree M/73, Articles 176, 199-231).
// IMPORTANT: tsconfig.json targets ES2017 — always use BigInt(...), NEVER BigInt literals (0n/1n).

const B0 = BigInt(0);
const B1 = BigInt(1);
const B2 = BigInt(2);
const B3 = BigInt(3);
const B4 = BigInt(4);
const B6 = BigInt(6);
const B8 = BigInt(8);
const B1000000000 = BigInt(1_000_000_000);

export interface Frac {
    readonly n: bigint;
    readonly d: bigint;
}

function bAbs(x: bigint): bigint {
    return x < B0 ? -x : x;
}

export function bgcd(a: bigint, b: bigint): bigint {
    let x = bAbs(a);
    let y = bAbs(b);
    if (x === B0 && y === B0) return B1;
    while (y !== B0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x === B0 ? B1 : x;
}

export function blcm(a: bigint, b: bigint): bigint {
    const x = bAbs(a);
    const y = bAbs(b);
    if (x === B0 || y === B0) return B1;
    return (x / bgcd(x, y)) * y;
}

export function frac(n: bigint | number, d: bigint | number = B1): Frac {
    let num = typeof n === 'bigint' ? n : BigInt(Math.trunc(n));
    let den = typeof d === 'bigint' ? d : BigInt(Math.trunc(d));
    if (den === B0) {
        throw new Error('Division by zero in rational fraction');
    }
    if (den < B0) {
        num = -num;
        den = -den;
    }
    if (num === B0) return { n: B0, d: B1 };
    const g = bgcd(num, den);
    return { n: num / g, d: den / g };
}

export const F_ZERO: Frac = frac(B0, B1);
export const F_ONE: Frac = frac(B1, B1);
const F_HALF: Frac = frac(B1, B2);
const F_THIRD: Frac = frac(B1, B3);
const F_TWO_THIRDS: Frac = frac(B2, B3);
const F_QUARTER: Frac = frac(B1, B4);
const F_SIXTH: Frac = frac(B1, B6);
const F_EIGHTH: Frac = frac(B1, B8);

export function fAdd(a: Frac, b: Frac): Frac {
    return frac(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function fSub(a: Frac, b: Frac): Frac {
    return frac(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function fMul(a: Frac, b: Frac): Frac {
    return frac(a.n * b.n, a.d * b.d);
}

export function fDiv(a: Frac, b: Frac): Frac {
    if (b.n === B0) throw new Error('Division by zero fraction');
    return frac(a.n * b.d, a.d * b.n);
}

export function fCmp(a: Frac, b: Frac): -1 | 0 | 1 {
    const lhs = a.n * b.d;
    const rhs = b.n * a.d;
    if (lhs < rhs) return -1;
    if (lhs > rhs) return 1;
    return 0;
}

export function fEq(a: Frac, b: Frac): boolean {
    return fCmp(a, b) === 0;
}

export function fGt(a: Frac, b: Frac): boolean {
    return fCmp(a, b) > 0;
}

export function fLt(a: Frac, b: Frac): boolean {
    return fCmp(a, b) < 0;
}

export function fGte(a: Frac, b: Frac): boolean {
    return fCmp(a, b) >= 0;
}

export function fLte(a: Frac, b: Frac): boolean {
    return fCmp(a, b) <= 0;
}

export function fMax(a: Frac, b: Frac): Frac {
    return fGte(a, b) ? a : b;
}

export function fMin(a: Frac, b: Frac): Frac {
    return fLte(a, b) ? a : b;
}

export function fIsZero(a: Frac): boolean {
    return a.n === B0;
}

export function fToNumber(f: Frac): number {
    return Number((f.n * B1000000000) / f.d) / 1_000_000_000;
}

export function fFormat(f: Frac): string {
    if (f.n === B0) return '0';
    if (f.d === B1) return f.n.toString();
    return `${f.n.toString()}/${f.d.toString()}`;
}

function round2(n: number): number {
    const v = Math.round((n + Number.EPSILON) * 100) / 100;
    return Object.is(v, -0) ? 0 : v;
}

export type DeceasedGender = 'male' | 'female';

export type HeirId =
    | 'husband'
    | 'wives'
    | 'father'
    | 'mother'
    | 'paternalGrandfather'
    | 'maternalGrandmother'
    | 'paternalGrandmother'
    | 'sons'
    | 'daughters'
    | 'sonsOfSon'
    | 'daughtersOfSon'
    | 'fullBrothers'
    | 'fullSisters'
    | 'paternalBrothers'
    | 'paternalSisters'
    | 'maternalBrothers'
    | 'maternalSisters';

export const HEIR_LABELS_AR: Record<HeirId, string> = {
    husband: 'الزوج',
    wives: 'الزوجة / الزوجات',
    father: 'الأب',
    mother: 'الأم',
    paternalGrandfather: 'الجد (أبو الأب)',
    maternalGrandmother: 'الجدة لأم',
    paternalGrandmother: 'الجدة لأب',
    sons: 'الابن / الأبناء',
    daughters: 'البنت / البنات',
    sonsOfSon: 'ابن الابن',
    daughtersOfSon: 'بنت الابن',
    fullBrothers: 'الأخ الشقيق',
    fullSisters: 'الأخت الشقيقة',
    paternalBrothers: 'الأخ لأب',
    paternalSisters: 'الأخت لأب',
    maternalBrothers: 'الأخ لأم',
    maternalSisters: 'الأخت لأم',
};

const HEIR_DISPLAY_ORDER: HeirId[] = [
    'husband',
    'wives',
    'father',
    'mother',
    'paternalGrandfather',
    'maternalGrandmother',
    'paternalGrandmother',
    'sons',
    'daughters',
    'sonsOfSon',
    'daughtersOfSon',
    'fullBrothers',
    'fullSisters',
    'paternalBrothers',
    'paternalSisters',
    'maternalBrothers',
    'maternalSisters',
];

export interface InheritanceHeirsInput {
    husband?: number;
    wives?: number;
    father?: boolean | number;
    mother?: boolean | number;
    paternalGrandfather?: boolean | number;
    maternalGrandmother?: boolean | number;
    paternalGrandmother?: boolean | number;
    sons?: number;
    daughters?: number;
    sonsOfSon?: number;
    daughtersOfSon?: number;
    fullBrothers?: number;
    fullSisters?: number;
    paternalBrothers?: number;
    paternalSisters?: number;
    maternalBrothers?: number;
    maternalSisters?: number;
}

export interface SaudiInheritanceInput {
    estateValue: number;
    funeralExpenses?: number;
    debts?: number;
    willAmount?: number;
    capWillAtThird?: boolean;
    deceasedGender: DeceasedGender;
    heirs: InheritanceHeirsInput;
}

export type InheritanceCaseType =
    | 'balanced'
    | 'asabah'
    | 'awl'
    | 'radd'
    | 'umariyyatan'
    | 'akdariyyah'
    | 'grandfather_siblings'
    | 'spouse_only_remainder';

export type ShareBasis = 'fard' | 'asabah' | 'fard_and_asabah' | 'radd' | 'awl';

export interface HeirShareResult {
    id: HeirId;
    labelAr: string;
    count: number;
    basis: ShareBasis;
    basisLabelAr: string;
    reasonAr: string;
    fardFraction: Frac | null;
    groupFraction: Frac;
    perPersonFraction: Frac;
    groupFractionStr: string;
    perPersonFractionStr: string;
    groupPct: number;
    perPersonPct: number;
    groupAmount: number;
    perPersonAmount: number;
}

export interface BlockedHeirResult {
    id: HeirId;
    labelAr: string;
    count: number;
    blockedByAr: string;
}

export interface SaudiInheritanceResult {
    valid: boolean;
    errorAr?: string;
    estateValue: number;
    funeralExpenses: number;
    debts: number;
    requestedWill: number;
    maxLegalWill: number;
    appliedWill: number;
    willExceedsThird: boolean;
    willWarningAr?: string;
    netEstate: number;
    caseType: InheritanceCaseType;
    caseTypeLabelAr: string;
    originalBase: number;
    adjustedBase: number;
    totalAllocatedFraction: Frac;
    unallocatedFraction: Frac;
    unallocatedAmount: number;
    unallocatedNoteAr?: string;
    specialCasesAr: string[];
    shares: HeirShareResult[];
    blockedHeirs: BlockedHeirResult[];
    advisoryDisclaimerAr: string;
}

export const SHARIA_ADVISORY_DISCLAIMER_AR =
    'هذه الحاسبة أداة استرشادية مبنية على أحكام المواريث في نظام الأحوال الشخصية السعودي، ولا تغني عن صك حصر الورثة وقسمة التركة الصادر من المحكمة المختصة أو مراجعة أهل العلم في الحالات المركبة (مثل الحمل، المفقود، الوصية الواجبة، أو ذوي الأرحام).';

const CASE_TYPE_LABELS_AR: Record<InheritanceCaseType, string> = {
    balanced: 'مسألة عادلة (متوازنة)',
    asabah: 'تعصيب خالص',
    awl: 'مسألة عائلة (العول)',
    radd: 'مسألة ردّية (الرد — المادة 227)',
    umariyyatan: 'إحدى العمريتين (المادة 207)',
    akdariyyah: 'المسألة الأكدرية',
    grandfather_siblings: 'مقاسمة الجد مع الإخوة (المادتان 221–222)',
    spouse_only_remainder: 'أحد الزوجين فقط (فرض بدون رد على الزوجية)',
};

interface DraftShare {
    id: HeirId;
    count: number;
    basis: ShareBasis;
    basisLabelAr: string;
    reasonAr: string;
    fardFraction: Frac | null;
    groupFraction: Frac;
}

type NormalizedCounts = Record<HeirId, number>;

function parseSingleCount(val: boolean | number | undefined): number | null {
    if (val === undefined) return 0;
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (!Number.isFinite(val) || !Number.isInteger(val) || val < 0 || val > 1) return null;
    return val;
}

function parseMultiCount(val: number | undefined, max: number): number | null {
    if (val === undefined) return 0;
    if (!Number.isFinite(val) || !Number.isInteger(val) || val < 0 || val > max) return null;
    return val;
}

function invalidInheritance(errorAr: string): SaudiInheritanceResult {
    return {
        valid: false,
        errorAr,
        estateValue: 0,
        funeralExpenses: 0,
        debts: 0,
        requestedWill: 0,
        maxLegalWill: 0,
        appliedWill: 0,
        willExceedsThird: false,
        netEstate: 0,
        caseType: 'balanced',
        caseTypeLabelAr: '',
        originalBase: 0,
        adjustedBase: 0,
        totalAllocatedFraction: F_ZERO,
        unallocatedFraction: F_ZERO,
        unallocatedAmount: 0,
        specialCasesAr: [],
        shares: [],
        blockedHeirs: [],
        advisoryDisclaimerAr: SHARIA_ADVISORY_DISCLAIMER_AR,
    };
}

function computeLcmOfFractions(fracs: Frac[]): number {
    if (fracs.length === 0) return 1;
    let l = B1;
    for (const f of fracs) {
        if (!fIsZero(f)) {
            l = blcm(l, f.d);
        }
    }
    return Number(l);
}

/**
 * Splits a share pool 2:1 between a male heir group and female heir group.
 */
function distributeTwoToOne(
    pool: Frac,
    maleId: HeirId,
    maleCount: number,
    femaleId: HeirId,
    femaleCount: number,
    maleBasisLabel: string,
    femaleBasisLabel: string,
    reasonAr: string,
    target: DraftShare[]
) {
    const totalUnits = BigInt(2 * maleCount + femaleCount);
    if (totalUnits === B0 || fIsZero(pool)) return;
    if (maleCount > 0) {
        const share = fMul(pool, frac(BigInt(2 * maleCount), totalUnits));
        target.push({
            id: maleId,
            count: maleCount,
            basis: 'asabah',
            basisLabelAr: maleBasisLabel,
            reasonAr,
            fardFraction: null,
            groupFraction: share,
        });
    }
    if (femaleCount > 0) {
        const share = fMul(pool, frac(BigInt(femaleCount), totalUnits));
        target.push({
            id: femaleId,
            count: femaleCount,
            basis: 'asabah',
            basisLabelAr: femaleBasisLabel,
            reasonAr,
            fardFraction: null,
            groupFraction: share,
        });
    }
}

const MAX_ESTATE_VALUE = 1e15;

export function calculateSaudiInheritance(input: SaudiInheritanceInput): SaudiInheritanceResult {
    const estateValue = input.estateValue;
    const funeralExpenses = input.funeralExpenses ?? 0;
    const debts = input.debts ?? 0;
    const requestedWill = input.willAmount ?? 0;
    const capWillAtThird = input.capWillAtThird !== false;

    if (
        !Number.isFinite(estateValue) ||
        !Number.isFinite(funeralExpenses) ||
        !Number.isFinite(debts) ||
        !Number.isFinite(requestedWill) ||
        estateValue < 0 ||
        funeralExpenses < 0 ||
        debts < 0 ||
        requestedWill < 0
    ) {
        return invalidInheritance('يرجى إدخال قيم مالية صحيحة غير سالبة للتركة والالتزامات');
    }

    if (
        estateValue > MAX_ESTATE_VALUE ||
        funeralExpenses > MAX_ESTATE_VALUE ||
        debts > MAX_ESTATE_VALUE ||
        requestedWill > MAX_ESTATE_VALUE
    ) {
        return invalidInheritance('تتجاوز القيم المالية المدخلة الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)');
    }

    const h = input.heirs;
    const husband = parseMultiCount(h.husband, 1);
    const wives = parseMultiCount(h.wives, 4);
    const father = parseSingleCount(h.father);
    const mother = parseSingleCount(h.mother);
    const paternalGrandfather = parseSingleCount(h.paternalGrandfather);
    const maternalGrandmother = parseSingleCount(h.maternalGrandmother);
    const paternalGrandmother = parseSingleCount(h.paternalGrandmother);
    const sons = parseMultiCount(h.sons, 50);
    const daughters = parseMultiCount(h.daughters, 50);
    const sonsOfSon = parseMultiCount(h.sonsOfSon, 50);
    const daughtersOfSon = parseMultiCount(h.daughtersOfSon, 50);
    const fullBrothers = parseMultiCount(h.fullBrothers, 50);
    const fullSisters = parseMultiCount(h.fullSisters, 50);
    const paternalBrothers = parseMultiCount(h.paternalBrothers, 50);
    const paternalSisters = parseMultiCount(h.paternalSisters, 50);
    const maternalBrothers = parseMultiCount(h.maternalBrothers, 50);
    const maternalSisters = parseMultiCount(h.maternalSisters, 50);

    if ((h.wives ?? 0) > 4) {
        return invalidInheritance('الحد الأقصى للزوجات شرعاً 4 زوجات');
    }
    if ((h.husband ?? 0) > 1) {
        return invalidInheritance('الحد الأقصى للزوج هو 1 فقط');
    }

    if (
        husband === null ||
        wives === null ||
        father === null ||
        mother === null ||
        paternalGrandfather === null ||
        maternalGrandmother === null ||
        paternalGrandmother === null ||
        sons === null ||
        daughters === null ||
        sonsOfSon === null ||
        daughtersOfSon === null ||
        fullBrothers === null ||
        fullSisters === null ||
        paternalBrothers === null ||
        paternalSisters === null ||
        maternalBrothers === null ||
        maternalSisters === null
    ) {
        return invalidInheritance('يرجى إدخال أعداد صحيحة غير سالبة للورثة');
    }

    if (input.deceasedGender === 'male' && husband > 0) {
        return invalidInheritance('لا يمكن اختيار الزوج عندما يكون المتوفى ذكراً');
    }
    if (input.deceasedGender === 'female' && wives > 0) {
        return invalidInheritance('لا يمكن اختيار الزوجة عندما تكون المتوفاة أنثى');
    }

    const raw: NormalizedCounts = {
        husband,
        wives,
        father,
        mother,
        paternalGrandfather,
        maternalGrandmother,
        paternalGrandmother,
        sons,
        daughters,
        sonsOfSon,
        daughtersOfSon,
        fullBrothers,
        fullSisters,
        paternalBrothers,
        paternalSisters,
        maternalBrothers,
        maternalSisters,
    };

    const totalSelected = HEIR_DISPLAY_ORDER.reduce((acc, id) => acc + raw[id], 0);
    if (totalSelected === 0) {
        return invalidInheritance('يرجى تحديد وارث واحد على الأقل لحساب الميراث');
    }

    // Statutory estate deductions (Arts. 176, 199-200)
    const afterFuneral = Math.max(0, round2(estateValue - funeralExpenses));
    const afterDebts = Math.max(0, round2(afterFuneral - debts));
    const maxLegalWill = round2(afterDebts / 3);
    const willExceedsThird = requestedWill > maxLegalWill + 0.005;
    const appliedWill = round2(
        Math.min(afterDebts, capWillAtThird ? Math.min(requestedWill, maxLegalWill) : requestedWill)
    );
    const netEstate = round2(Math.max(0, afterDebts - appliedWill));
    const willWarningAr = willExceedsThird
        ? 'تنبيه (المادتان 176 و200 من نظام الأحوال الشخصية): الوصية تتجاوز الثلث الشرعي، ولا ينفذ ما زاد عن الثلث إلا بإجازة الورثة البالغين الراشدين.'
        : undefined;

    // Raw flags (Mother's reduction uses totalSiblingsRaw even if blocked by Father!)
    const totalSiblingsRaw =
        raw.fullBrothers +
        raw.fullSisters +
        raw.paternalBrothers +
        raw.paternalSisters +
        raw.maternalBrothers +
        raw.maternalSisters;
    const hasMaleDescendant = raw.sons > 0 || raw.sonsOfSon > 0;
    const hasFemaleDescendant = raw.daughters > 0 || raw.daughtersOfSon > 0;
    const hasAnyDescendant = hasMaleDescendant || hasFemaleDescendant;

    const eff: NormalizedCounts = { ...raw };
    const blockedHeirs: BlockedHeirResult[] = [];
    const specialCasesAr: string[] = [];

    const blockHeir = (id: HeirId, blockedByAr: string) => {
        if (eff[id] > 0) {
            blockedHeirs.push({
                id,
                labelAr: HEIR_LABELS_AR[id],
                count: eff[id],
                blockedByAr,
            });
            eff[id] = 0;
        }
    };

    // --- Hajb (Blocking) Matrix ---
    if (raw.father > 0) {
        blockHeir('paternalGrandfather', 'الأب');
    }
    if (raw.mother > 0) {
        blockHeir('maternalGrandmother', 'الأم');
    }
    if (raw.mother > 0 || raw.father > 0) {
        const by =
            raw.mother > 0 && raw.father > 0 ? 'الأم والأب' : raw.mother > 0 ? 'الأم' : 'الأب';
        blockHeir('paternalGrandmother', by);
    }
    if (raw.sons > 0) {
        blockHeir('sonsOfSon', 'الابن');
        blockHeir('daughtersOfSon', 'الابن');
    } else if (raw.daughters >= 2 && raw.daughtersOfSon > 0) {
        if (raw.sonsOfSon === 0) {
            blockHeir(
                'daughtersOfSon',
                'البنتين فأكثر (لاستيفاء الثلثين وعدم وجود ابن ابن معصّب)'
            );
        } else {
            specialCasesAr.push(
                'الابن المبارك (ابن الابن عصّب بنت الابن بعد استيفاء البنات للثلثين)'
            );
        }
    }

    // Siblings blocked by Father / Male Descendant
    const ascDescBlocker =
        raw.father > 0 && hasMaleDescendant
            ? 'الأب والفرع الوارث المذكر'
            : raw.father > 0
              ? 'الأب'
              : hasMaleDescendant
                ? raw.sons > 0
                    ? 'الابن'
                    : 'ابن الابن'
                : '';

    if (ascDescBlocker) {
        blockHeir('fullBrothers', ascDescBlocker);
        blockHeir('fullSisters', ascDescBlocker);
        blockHeir('paternalBrothers', ascDescBlocker);
        blockHeir('paternalSisters', ascDescBlocker);
    }

    // Maternal siblings blocked by Father, Paternal Grandfather, or any descendant
    const maternalBlockerParts: string[] = [];
    if (raw.father > 0) maternalBlockerParts.push('الأب');
    if (raw.paternalGrandfather > 0 && raw.father === 0) maternalBlockerParts.push('الجد لأب');
    if (hasAnyDescendant) maternalBlockerParts.push('الفرع الوارث');
    if (maternalBlockerParts.length > 0) {
        const reason = maternalBlockerParts.join(' و');
        blockHeir('maternalBrothers', reason);
        blockHeir('maternalSisters', reason);
    }

    // Paternal siblings blocking when Paternal Grandfather is NOT active
    // (When Grandfather IS active, keep paternal siblings for Al-Mu'addah!)
    if (eff.paternalGrandfather === 0) {
        if (eff.fullBrothers > 0) {
            blockHeir('paternalBrothers', 'الأخ الشقيق');
            blockHeir('paternalSisters', 'الأخ الشقيق');
        } else if (eff.fullSisters > 0 && hasFemaleDescendant) {
            blockHeir('paternalBrothers', 'الأخت الشقيقة (عصبة مع الغير)');
            blockHeir('paternalSisters', 'الأخت الشقيقة (عصبة مع الغير)');
        } else if (eff.fullSisters >= 2 && eff.paternalBrothers === 0) {
            blockHeir(
                'paternalSisters',
                'الشقيقتين فأكثر (لاستيفاء الثلثين وعدم وجود أخ لأب معصّب)'
            );
        }
    }

    const activeIds = HEIR_DISPLAY_ORDER.filter((id) => eff[id] > 0);
    const draftShares: DraftShare[] = [];
    let caseType: InheritanceCaseType = 'balanced';
    let originalBase = 1;
    let adjustedBase = 1;
    let unallocatedFraction: Frac = F_ZERO;
    let unallocatedNoteAr: string | undefined;

    // --- Helper: Assign standard Fard shares for non-sibling / non-GF Fard heirs ---
    const buildNonGfFard = (
        includeFullAndPatSisters: boolean
    ): { fards: DraftShare[]; groupDenominators: Frac[] } => {
        const fards: DraftShare[] = [];
        const groupDenominators: Frac[] = [];

        if (eff.husband > 0) {
            const f = hasAnyDescendant ? F_QUARTER : F_HALF;
            groupDenominators.push(f);
            fards.push({
                id: 'husband',
                count: eff.husband,
                basis: 'fard',
                basisLabelAr: `فرض (${fFormat(f)})`,
                reasonAr: hasAnyDescendant ? 'وجود الفرع الوارث' : 'عدم وجود الفرع الوارث',
                fardFraction: f,
                groupFraction: f,
            });
        }

        if (eff.wives > 0) {
            const f = hasAnyDescendant ? F_EIGHTH : F_QUARTER;
            groupDenominators.push(f);
            fards.push({
                id: 'wives',
                count: eff.wives,
                basis: 'fard',
                basisLabelAr: `فرض (${fFormat(f)})`,
                reasonAr: hasAnyDescendant ? 'وجود الفرع الوارث' : 'عدم وجود الفرع الوارث',
                fardFraction: f,
                groupFraction: f,
            });
        }

        if (eff.mother > 0) {
            const reduced = hasAnyDescendant || totalSiblingsRaw >= 2;
            const f = reduced ? F_SIXTH : F_THIRD;
            groupDenominators.push(f);
            fards.push({
                id: 'mother',
                count: eff.mother,
                basis: 'fard',
                basisLabelAr: `فرض (${fFormat(f)})`,
                reasonAr: hasAnyDescendant
                    ? 'وجود الفرع الوارث'
                    : totalSiblingsRaw >= 2
                      ? 'وجود جمع من الإخوة (اثنين فأكثر)'
                      : 'عدم وجود الفرع الوارث ولا جمع من الإخوة',
                fardFraction: f,
                groupFraction: f,
            });
        }

        // Grandmothers share 1/6 combined
        const activeGms = eff.maternalGrandmother + eff.paternalGrandmother;
        if (activeGms > 0) {
            groupDenominators.push(F_SIXTH);
            const eachGm = activeGms === 2 ? frac(B1, BigInt(12)) : F_SIXTH;
            if (eff.maternalGrandmother > 0) {
                fards.push({
                    id: 'maternalGrandmother',
                    count: 1,
                    basis: 'fard',
                    basisLabelAr: activeGms === 2 ? 'فرض (اشتراك في 1/6)' : 'فرض (1/6)',
                    reasonAr:
                        activeGms === 2
                            ? 'تشترك الجدتان لأم ولأب في السدس بالتساوي (1/12 لكل منهما)'
                            : 'انفراد الجدة لأم بالسدس لعدم وجود الأم',
                    fardFraction: eachGm,
                    groupFraction: eachGm,
                });
            }
            if (eff.paternalGrandmother > 0) {
                fards.push({
                    id: 'paternalGrandmother',
                    count: 1,
                    basis: 'fard',
                    basisLabelAr: activeGms === 2 ? 'فرض (اشتراك في 1/6)' : 'فرض (1/6)',
                    reasonAr:
                        activeGms === 2
                            ? 'تشترك الجدتان لأم ولأب في السدس بالتساوي (1/12 لكل منهما)'
                            : 'انفراد الجدة لأب بالسدس لعدم وجود الأم والأب',
                    fardFraction: eachGm,
                    groupFraction: eachGm,
                });
            }
        }

        if (eff.father > 0 && hasAnyDescendant) {
            groupDenominators.push(F_SIXTH);
            fards.push({
                id: 'father',
                count: 1,
                basis: 'fard',
                basisLabelAr: 'فرض (1/6)',
                reasonAr: hasMaleDescendant
                    ? 'السدس فرضاً لوجود الفرع الوارث المذكر'
                    : 'السدس فرضاً مع الفرع الوارث المؤنث (ويعصّب الباقي إن وُجد)',
                fardFraction: F_SIXTH,
                groupFraction: F_SIXTH,
            });
        }

        if (eff.daughters > 0 && eff.sons === 0) {
            const f = eff.daughters === 1 ? F_HALF : F_TWO_THIRDS;
            groupDenominators.push(f);
            fards.push({
                id: 'daughters',
                count: eff.daughters,
                basis: 'fard',
                basisLabelAr: `فرض (${fFormat(f)})`,
                reasonAr:
                    eff.daughters === 1
                        ? 'انفراد البنت وعدم وجود المعصّب'
                        : 'تعدد البنات (اثنتان فأكثر) وعدم وجود المعصّب',
                fardFraction: f,
                groupFraction: f,
            });
        }

        if (eff.daughtersOfSon > 0 && eff.sonsOfSon === 0) {
            if (eff.daughters === 0) {
                const f = eff.daughtersOfSon === 1 ? F_HALF : F_TWO_THIRDS;
                groupDenominators.push(f);
                fards.push({
                    id: 'daughtersOfSon',
                    count: eff.daughtersOfSon,
                    basis: 'fard',
                    basisLabelAr: `فرض (${fFormat(f)})`,
                    reasonAr:
                        eff.daughtersOfSon === 1
                            ? 'انفراد بنت الابن وعدم وجود فرع أعلى أو معصّب'
                            : 'تعدد بنات الابن وعدم وجود فرع أعلى أو معصّب',
                    fardFraction: f,
                    groupFraction: f,
                });
            } else if (eff.daughters === 1) {
                groupDenominators.push(F_SIXTH);
                specialCasesAr.push('تكملة الثلثين (بنت الابن تأخذ السدس مع البنت الواحدة)');
                fards.push({
                    id: 'daughtersOfSon',
                    count: eff.daughtersOfSon,
                    basis: 'fard',
                    basisLabelAr: 'فرض (1/6 تكملة الثلثين)',
                    reasonAr: 'السدس تكملة للثلثين مع البنت الواحدة',
                    fardFraction: F_SIXTH,
                    groupFraction: F_SIXTH,
                });
            }
        }

        // Maternal siblings (equal share male & female)
        const mCount = eff.maternalBrothers + eff.maternalSisters;
        if (mCount > 0) {
            const combined = mCount === 1 ? F_SIXTH : F_THIRD;
            groupDenominators.push(combined);
            if (eff.maternalBrothers > 0) {
                const f = fMul(combined, frac(BigInt(eff.maternalBrothers), BigInt(mCount)));
                fards.push({
                    id: 'maternalBrothers',
                    count: eff.maternalBrothers,
                    basis: 'fard',
                    basisLabelAr: mCount === 1 ? 'فرض (1/6)' : 'فرض (اشتراك في 1/3 بالتساوي)',
                    reasonAr:
                        mCount === 1
                            ? 'انفراد الأخ لأم بالكلالة (السدس)'
                            : 'اشتراك الإخوة لأم في الثلث بالتساوي بين الذكر والأنثى',
                    fardFraction: f,
                    groupFraction: f,
                });
            }
            if (eff.maternalSisters > 0) {
                const f = fMul(combined, frac(BigInt(eff.maternalSisters), BigInt(mCount)));
                fards.push({
                    id: 'maternalSisters',
                    count: eff.maternalSisters,
                    basis: 'fard',
                    basisLabelAr: mCount === 1 ? 'فرض (1/6)' : 'فرض (اشتراك في 1/3 بالتساوي)',
                    reasonAr:
                        mCount === 1
                            ? 'انفراد الأخت لأم بالكلالة (السدس)'
                            : 'اشتراك الإخوة لأم في الثلث بالتساوي بين الذكر والأنثى',
                    fardFraction: f,
                    groupFraction: f,
                });
            }
        }

        if (includeFullAndPatSisters) {
            if (eff.fullSisters > 0 && eff.fullBrothers === 0 && !hasFemaleDescendant) {
                const f = eff.fullSisters === 1 ? F_HALF : F_TWO_THIRDS;
                groupDenominators.push(f);
                fards.push({
                    id: 'fullSisters',
                    count: eff.fullSisters,
                    basis: 'fard',
                    basisLabelAr: `فرض (${fFormat(f)})`,
                    reasonAr:
                        eff.fullSisters === 1
                            ? 'انفراد الأخت الشقيقة وعدم وجود المعصّب أو الفرع الوارث'
                            : 'تعدد الشقيقات وعدم وجود المعصّب أو الفرع الوارث',
                    fardFraction: f,
                    groupFraction: f,
                });
            }

            if (eff.paternalSisters > 0 && eff.paternalBrothers === 0 && !hasFemaleDescendant) {
                if (eff.fullSisters === 0) {
                    const f = eff.paternalSisters === 1 ? F_HALF : F_TWO_THIRDS;
                    groupDenominators.push(f);
                    fards.push({
                        id: 'paternalSisters',
                        count: eff.paternalSisters,
                        basis: 'fard',
                        basisLabelAr: `فرض (${fFormat(f)})`,
                        reasonAr:
                            eff.paternalSisters === 1
                                ? 'انفراد الأخت لأب وعدم وجود الشقيقة أو المعصّب'
                                : 'تعدد الأخوات لأب وعدم وجود الشقيقة أو المعصّب',
                        fardFraction: f,
                        groupFraction: f,
                    });
                } else if (eff.fullSisters === 1) {
                    groupDenominators.push(F_SIXTH);
                    specialCasesAr.push('تكملة الثلثين (الأخت لأب تأخذ السدس مع الأخت الشقيقة الواحدة)');
                    fards.push({
                        id: 'paternalSisters',
                        count: eff.paternalSisters,
                        basis: 'fard',
                        basisLabelAr: 'فرض (1/6 تكملة الثلثين)',
                        reasonAr: 'السدس تكملة للثلثين مع الأخت الشقيقة الواحدة',
                        fardFraction: F_SIXTH,
                        groupFraction: F_SIXTH,
                    });
                }
            }
        }

        return { fards, groupDenominators };
    };

    // --- 1. Check Al-Umariyyatan (العمريتان — Art. 207(3)) ---
    const isUmariyyatan =
        !hasAnyDescendant &&
        totalSiblingsRaw < 2 &&
        eff.father === 1 &&
        eff.mother === 1 &&
        activeIds.length === 3 &&
        (eff.husband === 1 || eff.wives > 0);

    // --- 2. Check Paternal Grandfather + Full/Paternal Siblings (Arts. 221-222) ---
    const totalFullAndPatSiblings =
        eff.fullBrothers + eff.fullSisters + eff.paternalBrothers + eff.paternalSisters;
    const isGrandfatherWithSiblings =
        eff.paternalGrandfather === 1 && !hasMaleDescendant && totalFullAndPatSiblings > 0;

    if (isUmariyyatan) {
        caseType = 'umariyyatan';
        if (eff.husband === 1) {
            originalBase = 6;
            adjustedBase = 6;
            specialCasesAr.push('العمرية الأولى (الأم تأخذ ثلث الباقي بعد فرض الزوج = 1/6)');
            draftShares.push(
                {
                    id: 'husband',
                    count: 1,
                    basis: 'fard',
                    basisLabelAr: 'فرض (1/2)',
                    reasonAr: 'عدم وجود الفرع الوارث',
                    fardFraction: F_HALF,
                    groupFraction: F_HALF,
                },
                {
                    id: 'mother',
                    count: 1,
                    basis: 'fard',
                    basisLabelAr: 'فرض (ثلث الباقي = 1/6)',
                    reasonAr: 'العمرية الأولى: ثلث الباقي بعد فرض الزوج (المادة 207)',
                    fardFraction: F_SIXTH,
                    groupFraction: F_SIXTH,
                },
                {
                    id: 'father',
                    count: 1,
                    basis: 'asabah',
                    basisLabelAr: 'تعصيب بالنفس (الباقي)',
                    reasonAr: 'العمرية الأولى: الباقي تعصيباً بعد الزوج والأم (1/3)',
                    fardFraction: null,
                    groupFraction: F_THIRD,
                }
            );
        } else {
            originalBase = 4;
            adjustedBase = 4;
            specialCasesAr.push('العمرية الثانية (الأم تأخذ ثلث الباقي بعد فرض الزوجة = 1/4)');
            draftShares.push(
                {
                    id: 'wives',
                    count: eff.wives,
                    basis: 'fard',
                    basisLabelAr: 'فرض (1/4)',
                    reasonAr: 'عدم وجود الفرع الوارث',
                    fardFraction: F_QUARTER,
                    groupFraction: F_QUARTER,
                },
                {
                    id: 'mother',
                    count: 1,
                    basis: 'fard',
                    basisLabelAr: 'فرض (ثلث الباقي = 1/4)',
                    reasonAr: 'العمرية الثانية: ثلث الباقي بعد فرض الزوجة (المادة 207)',
                    fardFraction: F_QUARTER,
                    groupFraction: F_QUARTER,
                },
                {
                    id: 'father',
                    count: 1,
                    basis: 'asabah',
                    basisLabelAr: 'تعصيب بالنفس (الباقي)',
                    reasonAr: 'العمرية الثانية: الباقي تعصيباً بعد الزوجة والأم (1/2)',
                    fardFraction: null,
                    groupFraction: F_HALF,
                }
            );
        }
    } else if (isGrandfatherWithSiblings) {
        // Check Al-Akdariyyah
        const isAkdariyyah =
            !hasAnyDescendant &&
            totalSiblingsRaw < 2 &&
            eff.husband === 1 &&
            eff.mother === 1 &&
            eff.paternalGrandfather === 1 &&
            eff.maternalGrandmother === 0 &&
            eff.paternalGrandmother === 0 &&
            activeIds.length === 4 &&
            ((eff.fullSisters === 1 &&
                eff.fullBrothers === 0 &&
                eff.paternalBrothers === 0 &&
                eff.paternalSisters === 0) ||
                (eff.paternalSisters === 1 &&
                    eff.fullBrothers === 0 &&
                    eff.fullSisters === 0 &&
                    eff.paternalBrothers === 0));

        if (isAkdariyyah) {
            caseType = 'akdariyyah';
            originalBase = 6;
            adjustedBase = 27;
            specialCasesAr.push('المسألة الأكدرية (عالت من 6 إلى 9 ثم صُحّحت إلى 27)');
            const sisterId: HeirId = eff.fullSisters === 1 ? 'fullSisters' : 'paternalSisters';
            draftShares.push(
                {
                    id: 'husband',
                    count: 1,
                    basis: 'awl',
                    basisLabelAr: 'فرض (بعد العول والتصحيح)',
                    reasonAr: 'النصف أصلاً ثم عالت المسألة إلى 9 وصُحّحت إلى 27 (9/27 = 1/3)',
                    fardFraction: F_HALF,
                    groupFraction: frac(BigInt(9), BigInt(27)),
                },
                {
                    id: 'mother',
                    count: 1,
                    basis: 'awl',
                    basisLabelAr: 'فرض (بعد العول والتصحيح)',
                    reasonAr: 'الثلث أصلاً ثم عالت المسألة إلى 9 وصُحّحت إلى 27 (6/27 = 2/9)',
                    fardFraction: F_THIRD,
                    groupFraction: frac(BigInt(6), BigInt(27)),
                },
                {
                    id: 'paternalGrandfather',
                    count: 1,
                    basis: 'fard_and_asabah',
                    basisLabelAr: 'فرض ومقاسمة (الأكدرية)',
                    reasonAr: 'فُرض له السدس ثم جُمع مع نصف الأخت واقتسماه للذكر مثل حظ الأنثيين (8/27)',
                    fardFraction: F_SIXTH,
                    groupFraction: frac(BigInt(8), BigInt(27)),
                },
                {
                    id: sisterId,
                    count: 1,
                    basis: 'fard_and_asabah',
                    basisLabelAr: 'فرض ومقاسمة (الأكدرية)',
                    reasonAr: 'فُرض لها النصف ثم جُمع مع سدس الجد واقتسماه للذكر مثل حظ الأنثيين (4/27)',
                    fardFraction: F_HALF,
                    groupFraction: frac(BigInt(4), BigInt(27)),
                }
            );
        } else {
            // General Grandfather + Full/Paternal Siblings (Saudi PSL Arts. 221-222)
            caseType = 'grandfather_siblings';
            const hasBothFullAndPat =
                eff.fullBrothers + eff.fullSisters > 0 && eff.paternalBrothers + eff.paternalSisters > 0;
            if (hasBothFullAndPat) {
                specialCasesAr.push('المعادة (احتساب الإخوة لأب مع الأشقاء في المقاسمة على الجد)');
            }

            const totalUnits = BigInt(
                2 +
                    2 * (eff.fullBrothers + eff.paternalBrothers) +
                    (eff.fullSisters + eff.paternalSisters)
            );
            const muqasamahRatio = frac(B2, totalUnits);

            const { fards: otherFards, groupDenominators } = buildNonGfFard(false);
            let sumOtherFard = F_ZERO;
            for (const f of otherFards) {
                sumOtherFard = fAdd(sumOtherFard, f.groupFraction);
            }

            const pushRemainingSiblings = (remAfterGf: Frac) => {
                if (fIsZero(remAfterGf)) {
                    for (const sid of ['fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters'] as HeirId[]) {
                        blockHeir(sid, 'استغراق التركة بالفروض والجد');
                    }
                    return;
                }

                if (eff.fullBrothers > 0) {
                    distributeTwoToOne(
                        remAfterGf,
                        'fullBrothers',
                        eff.fullBrothers,
                        'fullSisters',
                        eff.fullSisters,
                        eff.fullSisters > 0 ? 'تعصيب بالغير (مع الجد)' : 'تعصيب بالنفس (مع الجد)',
                        'تعصيب بالغير (مع الجد)',
                        'اقتسام الباقي بعد نصيب الجد للذكر مثل حظ الأنثيين',
                        draftShares
                    );
                    blockHeir('paternalBrothers', 'الأخ الشقيق (بعد احتسابهم في المعادة على الجد)');
                    blockHeir('paternalSisters', 'الأخ الشقيق (بعد احتسابهم في المعادة على الجد)');
                } else if (eff.fullSisters > 0) {
                    if (hasFemaleDescendant || eff.paternalBrothers + eff.paternalSisters === 0) {
                        if (hasFemaleDescendant) {
                            specialCasesAr.push('عصبة مع الغير (الأخت الشقيقة مع الفرع الوارث المؤنث)');
                        }
                        draftShares.push({
                            id: 'fullSisters',
                            count: eff.fullSisters,
                            basis: 'asabah',
                            basisLabelAr: hasFemaleDescendant
                                ? 'تعصيب مع الغير (بعد الجد)'
                                : 'الباقي بعد مقاسمة الجد',
                            reasonAr: hasFemaleDescendant
                                ? 'الأخت الشقيقة عصبة مع الغير تأخذ الباقي بعد نصيب الجد'
                                : 'الباقي بعد نصيب الجد وفق أحكام المادتين 221–222',
                            fardFraction: null,
                            groupFraction: remAfterGf,
                        });
                        if (hasFemaleDescendant) {
                            blockHeir('paternalBrothers', 'الأخت الشقيقة (عصبة مع الغير)');
                            blockHeir('paternalSisters', 'الأخت الشقيقة (عصبة مع الغير)');
                        }
                    } else {
                        // Mu'addah: Full Sister(s) take up to their Fard cap (1/2 or 2/3), remainder to Paternal Siblings
                        const cap = eff.fullSisters === 1 ? F_HALF : F_TWO_THIRDS;
                        const fullSisterShare = fMin(cap, remAfterGf);
                        draftShares.push({
                            id: 'fullSisters',
                            count: eff.fullSisters,
                            basis: 'fard',
                            basisLabelAr: `نصيب الشقيقة بعد المعادة (${fFormat(fullSisterShare)})`,
                            reasonAr:
                                'تستكمل الأخت/الشقيقات فرضهن بعد احتساب الإخوة لأب في المعادة على الجد',
                            fardFraction: cap,
                            groupFraction: fullSisterShare,
                        });
                        const remForPaternal = fSub(remAfterGf, fullSisterShare);
                        if (fGt(remForPaternal, F_ZERO)) {
                            distributeTwoToOne(
                                remForPaternal,
                                'paternalBrothers',
                                eff.paternalBrothers,
                                'paternalSisters',
                                eff.paternalSisters,
                                eff.paternalSisters > 0
                                    ? 'تعصيب بالغير (الباقي بعد المعادة)'
                                    : 'تعصيب بالنفس (الباقي بعد المعادة)',
                                eff.paternalBrothers > 0
                                    ? 'تعصيب بالغير (الباقي بعد المعادة)'
                                    : 'الباقي بعد المعادة',
                                'الباقي بعد نصيب الجد والأخت الشقيقة في مسألة المعادة',
                                draftShares
                            );
                        } else {
                            blockHeir(
                                'paternalBrothers',
                                'استيفاء الأخت/الشقيقات لفرضهن بعد المعادة على الجد'
                            );
                            blockHeir(
                                'paternalSisters',
                                'استيفاء الأخت/الشقيقات لفرضهن بعد المعادة على الجد'
                            );
                        }
                    }
                } else {
                    // Only paternal siblings with grandfather
                    distributeTwoToOne(
                        remAfterGf,
                        'paternalBrothers',
                        eff.paternalBrothers,
                        'paternalSisters',
                        eff.paternalSisters,
                        eff.paternalSisters > 0
                            ? 'تعصيب بالغير (مع الجد)'
                            : 'تعصيب بالنفس (مع الجد)',
                        eff.paternalBrothers > 0
                            ? 'تعصيب بالغير (مع الجد)'
                            : 'الباقي بعد مقاسمة الجد',
                        'اقتسام الباقي بعد نصيب الجد وفق أحكام المادتين 221–222',
                        draftShares
                    );
                }
            };

            if (fIsZero(sumOtherFard)) {
                const gfShare = fMax(F_THIRD, muqasamahRatio);
                const gfReason = fGt(muqasamahRatio, F_THIRD)
                    ? 'الأحظ للجد: المقاسمة مع الإخوة (أكبر من ثلث المال)'
                    : fEq(muqasamahRatio, F_THIRD)
                      ? 'تساوي المقاسمة وثلث المال للجد (1/3)'
                      : 'الأحظ للجد: ثلث جميع المال (1/3)';
                draftShares.push({
                    id: 'paternalGrandfather',
                    count: 1,
                    basis: 'asabah',
                    basisLabelAr: `الأحظ للجد (${fFormat(gfShare)})`,
                    reasonAr: gfReason,
                    fardFraction: null,
                    groupFraction: gfShare,
                });
                const remAfterGf = fSub(F_ONE, gfShare);
                pushRemainingSiblings(remAfterGf);
                const lcmBase = computeLcmOfFractions(draftShares.map((s) => s.groupFraction));
                originalBase = lcmBase;
                adjustedBase = lcmBase;
            } else {
                const rem = fSub(F_ONE, sumOtherFard);
                if (fLte(rem, F_SIXTH)) {
                    // Grandfather gets 1/6 Fard; triggers Awl if sumOtherFard + 1/6 > 1
                    const gfDraft: DraftShare = {
                        id: 'paternalGrandfather',
                        count: 1,
                        basis: 'fard',
                        basisLabelAr: 'فرض (1/6)',
                        reasonAr: 'فرض السدس للجد لعدم بقاء أكثر من السدس بعد أصحاب الفروض',
                        fardFraction: F_SIXTH,
                        groupFraction: F_SIXTH,
                    };
                    const allFards = [...otherFards, gfDraft];
                    const totalWithGf = fAdd(sumOtherFard, F_SIXTH);
                    originalBase = computeLcmOfFractions([...groupDenominators, F_SIXTH]);

                    for (const sid of ['fullBrothers', 'fullSisters', 'paternalBrothers', 'paternalSisters'] as HeirId[]) {
                        blockHeir(sid, 'استغراق الفروض مع فرض الجد السدس');
                    }

                    if (fGt(totalWithGf, F_ONE)) {
                        caseType = 'awl';
                        adjustedBase = Number(
                            (totalWithGf.n * BigInt(originalBase)) / totalWithGf.d
                        );
                        for (const f of allFards) {
                            draftShares.push({
                                ...f,
                                basis: 'awl',
                                basisLabelAr: `فرض (${fFormat(f.groupFraction)} ← بعد العول)`,
                                groupFraction: fDiv(f.groupFraction, totalWithGf),
                            });
                        }
                    } else {
                        caseType = 'balanced';
                        adjustedBase = originalBase;
                        draftShares.push(...allFards);
                    }
                } else {
                    const thirdOfRem = fMul(F_THIRD, rem);
                    const muqasamahOfRem = fMul(muqasamahRatio, rem);
                    const gfShare = fMax(F_SIXTH, fMax(thirdOfRem, muqasamahOfRem));
                    let gfReason = 'الأحظ للجد مع أصحاب الفروض: السدس من جميع المال';
                    if (fEq(gfShare, muqasamahOfRem) && fGte(muqasamahOfRem, thirdOfRem)) {
                        gfReason = 'الأحظ للجد مع أصحاب الفروض: المقاسمة من الباقي';
                    } else if (fEq(gfShare, thirdOfRem)) {
                        gfReason = 'الأحظ للجد مع أصحاب الفروض: ثلث الباقي';
                    }

                    draftShares.push(...otherFards);
                    draftShares.push({
                        id: 'paternalGrandfather',
                        count: 1,
                        basis: 'asabah',
                        basisLabelAr: `الأحظ للجد (${fFormat(gfShare)})`,
                        reasonAr: gfReason,
                        fardFraction: null,
                        groupFraction: gfShare,
                    });
                    const remAfterGf = fSub(rem, gfShare);
                    pushRemainingSiblings(remAfterGf);
                    const lcmBase = computeLcmOfFractions(draftShares.map((s) => s.groupFraction));
                    originalBase = lcmBase;
                    adjustedBase = lcmBase;
                }
            }
        }
    } else {
        // --- 3. Standard Fara'id Path (Fard + Asabah + Awl + Radd) ---
        const { fards, groupDenominators } = buildNonGfFard(true);

        // Paternal grandfather Fard when no siblings exist and descendants exist
        if (eff.paternalGrandfather > 0 && hasAnyDescendant) {
            groupDenominators.push(F_SIXTH);
            fards.push({
                id: 'paternalGrandfather',
                count: 1,
                basis: 'fard',
                basisLabelAr: 'فرض (1/6)',
                reasonAr: hasMaleDescendant
                    ? 'السدس فرضاً لوجود الفرع الوارث المذكر'
                    : 'السدس فرضاً مع الفرع الوارث المؤنث (ويعصّب الباقي إن وُجد)',
                fardFraction: F_SIXTH,
                groupFraction: F_SIXTH,
            });
        }

        let sumFard = F_ZERO;
        for (const f of fards) {
            sumFard = fAdd(sumFard, f.groupFraction);
        }

        // Identify highest-priority Asabah group
        type AsabahKey =
            | 'sons'
            | 'sonsOfSon'
            | 'father'
            | 'paternalGrandfather'
            | 'fullBrothers'
            | 'fullSisters_with_female'
            | 'paternalBrothers'
            | 'paternalSisters_with_female'
            | null;

        let asabahKey: AsabahKey = null;
        if (eff.sons > 0) {
            asabahKey = 'sons';
        } else if (eff.sonsOfSon > 0) {
            asabahKey = 'sonsOfSon';
        } else if (eff.father > 0 && !hasMaleDescendant) {
            asabahKey = 'father';
        } else if (eff.paternalGrandfather > 0 && !hasMaleDescendant) {
            asabahKey = 'paternalGrandfather';
        } else if (eff.fullBrothers > 0) {
            asabahKey = 'fullBrothers';
        } else if (eff.fullSisters > 0 && hasFemaleDescendant) {
            asabahKey = 'fullSisters_with_female';
        } else if (eff.paternalBrothers > 0) {
            asabahKey = 'paternalBrothers';
        } else if (eff.paternalSisters > 0 && hasFemaleDescendant) {
            asabahKey = 'paternalSisters_with_female';
        }

        // Compute originalBase
        if (fards.length > 0) {
            originalBase = computeLcmOfFractions(groupDenominators);
        } else {
            // Pure Asabah head count
            if (asabahKey === 'sons') originalBase = 2 * eff.sons + eff.daughters;
            else if (asabahKey === 'sonsOfSon') originalBase = 2 * eff.sonsOfSon + eff.daughtersOfSon;
            else if (asabahKey === 'fullBrothers') originalBase = 2 * eff.fullBrothers + eff.fullSisters;
            else if (asabahKey === 'paternalBrothers')
                originalBase = 2 * eff.paternalBrothers + eff.paternalSisters;
            else originalBase = 1;
        }

        if (fGt(sumFard, F_ONE)) {
            // --- Awl ---
            caseType = 'awl';
            adjustedBase = Number((sumFard.n * BigInt(originalBase)) / sumFard.d);
            for (const f of fards) {
                draftShares.push({
                    ...f,
                    basis: 'awl',
                    basisLabelAr: `فرض (${fFormat(f.groupFraction)} ← بعد العول)`,
                    groupFraction: fDiv(f.groupFraction, sumFard),
                });
            }
            // Any pure Asabah not already in fards gets 0 due to Awl
            const fardIds = new Set(fards.map((f) => f.id));
            for (const id of activeIds) {
                if (!fardIds.has(id)) {
                    blockHeir(id, 'استغراق التركة بأصحاب الفروض (العول)');
                }
            }
        } else if (fEq(sumFard, F_ONE)) {
            // --- Exact Balanced Fard ---
            caseType = 'balanced';
            adjustedBase = originalBase;
            draftShares.push(...fards);
            const fardIds = new Set(fards.map((f) => f.id));
            for (const id of activeIds) {
                if (!fardIds.has(id)) {
                    blockHeir(id, 'استُغرِقت التركة بأصحاب الفروض فلم يبقَ للعاصب شيء');
                }
            }
        } else if (asabahKey !== null) {
            // --- Fard + Asabah (or Pure Asabah) ---
            const rem = fSub(F_ONE, sumFard);
            caseType = fards.length === 0 ? 'asabah' : 'balanced';
            adjustedBase = originalBase;
            draftShares.push(...fards);

            switch (asabahKey) {
                case 'sons':
                    distributeTwoToOne(
                        rem,
                        'sons',
                        eff.sons,
                        'daughters',
                        eff.daughters,
                        eff.daughters > 0 ? 'تعصيب بالغير (2:1)' : 'تعصيب بالنفس',
                        'تعصيب بالغير (2:1)',
                        eff.daughters > 0
                            ? 'للذكر مثل حظ الأنثيين من الباقي تعصيباً'
                            : 'الباقي تعصيباً بالنفس',
                        draftShares
                    );
                    break;
                case 'sonsOfSon':
                    distributeTwoToOne(
                        rem,
                        'sonsOfSon',
                        eff.sonsOfSon,
                        'daughtersOfSon',
                        eff.daughtersOfSon,
                        eff.daughtersOfSon > 0 ? 'تعصيب بالغير (2:1)' : 'تعصيب بالنفس',
                        'تعصيب بالغير (2:1)',
                        eff.daughtersOfSon > 0
                            ? 'للذكر مثل حظ الأنثيين من الباقي تعصيباً'
                            : 'الباقي تعصيباً بالنفس',
                        draftShares
                    );
                    break;
                case 'father': {
                    const existing = draftShares.find((s) => s.id === 'father');
                    if (existing) {
                        existing.basis = 'fard_and_asabah';
                        existing.basisLabelAr = 'فرض (1/6) + تعصيب بالباقي';
                        existing.reasonAr = 'السدس فرضاً مع الفرع المؤنث والباقي تعصيباً بالنفس';
                        existing.groupFraction = fAdd(existing.groupFraction, rem);
                    } else {
                        draftShares.push({
                            id: 'father',
                            count: 1,
                            basis: 'asabah',
                            basisLabelAr: 'تعصيب بالنفس',
                            reasonAr: 'الباقي تعصيباً لعدم وجود الفرع الوارث',
                            fardFraction: null,
                            groupFraction: rem,
                        });
                    }
                    break;
                }
                case 'paternalGrandfather': {
                    const existing = draftShares.find((s) => s.id === 'paternalGrandfather');
                    if (existing) {
                        existing.basis = 'fard_and_asabah';
                        existing.basisLabelAr = 'فرض (1/6) + تعصيب بالباقي';
                        existing.reasonAr = 'السدس فرضاً مع الفرع المؤنث والباقي تعصيباً بالنفس';
                        existing.groupFraction = fAdd(existing.groupFraction, rem);
                    } else {
                        draftShares.push({
                            id: 'paternalGrandfather',
                            count: 1,
                            basis: 'asabah',
                            basisLabelAr: 'تعصيب بالنفس',
                            reasonAr: 'الباقي تعصيباً لعدم وجود الأب أو الفرع الوارث أو الإخوة',
                            fardFraction: null,
                            groupFraction: rem,
                        });
                    }
                    break;
                }
                case 'fullBrothers':
                    distributeTwoToOne(
                        rem,
                        'fullBrothers',
                        eff.fullBrothers,
                        'fullSisters',
                        eff.fullSisters,
                        eff.fullSisters > 0 ? 'تعصيب بالغير (2:1)' : 'تعصيب بالنفس',
                        'تعصيب بالغير (2:1)',
                        eff.fullSisters > 0
                            ? 'للذكر مثل حظ الأنثيين من الباقي تعصيباً'
                            : 'الباقي تعصيباً بالنفس',
                        draftShares
                    );
                    break;
                case 'fullSisters_with_female':
                    specialCasesAr.push('عصبة مع الغير (الأخت الشقيقة مع الفرع الوارث المؤنث)');
                    draftShares.push({
                        id: 'fullSisters',
                        count: eff.fullSisters,
                        basis: 'asabah',
                        basisLabelAr: 'تعصيب مع الغير',
                        reasonAr: 'الأخوات مع البنات عصبات (تأخذ الباقي تعصيباً مع الغير)',
                        fardFraction: null,
                        groupFraction: rem,
                    });
                    break;
                case 'paternalBrothers':
                    distributeTwoToOne(
                        rem,
                        'paternalBrothers',
                        eff.paternalBrothers,
                        'paternalSisters',
                        eff.paternalSisters,
                        eff.paternalSisters > 0 ? 'تعصيب بالغير (2:1)' : 'تعصيب بالنفس',
                        'تعصيب بالغير (2:1)',
                        eff.paternalSisters > 0
                            ? 'للذكر مثل حظ الأنثيين من الباقي تعصيباً'
                            : 'الباقي تعصيباً بالنفس',
                        draftShares
                    );
                    break;
                case 'paternalSisters_with_female':
                    specialCasesAr.push('عصبة مع الغير (الأخت لأب مع الفرع الوارث المؤنث)');
                    draftShares.push({
                        id: 'paternalSisters',
                        count: eff.paternalSisters,
                        basis: 'asabah',
                        basisLabelAr: 'تعصيب مع الغير',
                        reasonAr: 'الأخوات لأب مع البنات عصبات عند عدم وجود الشقيقة',
                        fardFraction: null,
                        groupFraction: rem,
                    });
                    break;
            }
        } else {
            // --- Radd (Art. 227) or Spouse-Only Remainder ---
            const spouseEntry = fards.find((f) => f.id === 'husband' || f.id === 'wives');
            const fSpouse = spouseEntry ? spouseEntry.groupFraction : F_ZERO;
            const sumNonSpouse = fSub(sumFard, fSpouse);

            if (fIsZero(sumNonSpouse)) {
                caseType = 'spouse_only_remainder';
                adjustedBase = originalBase;
                draftShares.push(...fards);
                unallocatedFraction = fSub(F_ONE, fSpouse);
                unallocatedNoteAr =
                    'يرث الزوج/الزوجة فرضه فقط، ولا يُردّ الباقي على أحد الزوجين وفق المادة 227 من نظام الأحوال الشخصية السعودي؛ ويؤول المتبقي لذوي الأرحام أو بيت المال.';
            } else {
                caseType = 'radd';
                const poolForNonSpouse = fSub(F_ONE, fSpouse);
                for (const f of fards) {
                    if (f.id === 'husband' || f.id === 'wives') {
                        draftShares.push(f);
                    } else {
                        const raddFrac = fMul(fDiv(f.groupFraction, sumNonSpouse), poolForNonSpouse);
                        draftShares.push({
                            ...f,
                            basis: 'radd',
                            basisLabelAr: `فرض (${fFormat(f.groupFraction)}) + رد`,
                            reasonAr: `${f.reasonAr}، وزيد نصيبه بالرد لعدم وجود عاصب (المادة 227)`,
                            groupFraction: raddFrac,
                        });
                    }
                }
                if (fIsZero(fSpouse)) {
                    const raddBase = Number((sumNonSpouse.n * BigInt(originalBase)) / sumNonSpouse.d);
                    const finalLcm = computeLcmOfFractions(draftShares.map((s) => s.groupFraction));
                    adjustedBase = Math.max(raddBase, finalLcm);
                } else {
                    adjustedBase = computeLcmOfFractions(draftShares.map((s) => s.groupFraction));
                }
            }
        }
    }

    // Sort shares in canonical display order
    const orderIndex = new Map<HeirId, number>(HEIR_DISPLAY_ORDER.map((id, i) => [id, i]));
    draftShares.sort((a, b) => (orderIndex.get(a.id) ?? 99) - (orderIndex.get(b.id) ?? 99));

    let totalAllocatedFraction = F_ZERO;
    for (const s of draftShares) {
        totalAllocatedFraction = fAdd(totalAllocatedFraction, s.groupFraction);
    }

    // Largest-Remainder halala reconciliation via exact BigInt Euclidean division
    // guaranteeing 0.00 SAR drift across all estate sizes (including 500M+ SAR).
    if (!Number.isFinite(netEstate) || !Number.isFinite(netEstate * 100)) {
        return invalidInheritance('تتجاوز القيم المالية المدخلة الحد الأقصى المدعوم للحساب');
    }
    const totalHalalas = BigInt(Math.round(netEstate * 100));
    const allocatedHalalas =
        totalAllocatedFraction.n > B0
            ? (totalHalalas * totalAllocatedFraction.n + totalAllocatedFraction.d / B2) /
              totalAllocatedFraction.d
            : B0;
    const unallocatedAmount = round2(Number(totalHalalas - allocatedHalalas) / 100);

    const shareExact = draftShares.map((s) => {
        if (allocatedHalalas === B0 || totalAllocatedFraction.n === B0) {
            return { floorH: B0, rem: B0, den: B1 };
        }
        const num = allocatedHalalas * s.groupFraction.n * totalAllocatedFraction.d;
        const den = s.groupFraction.d * totalAllocatedFraction.n;
        return {
            floorH: num / den,
            rem: num % den,
            den,
        };
    });

    const flooredHalalas = shareExact.map((e) => e.floorH);
    let sumFloored = B0;
    for (const h of flooredHalalas) {
        sumFloored += h;
    }
    let deficit = allocatedHalalas - sumFloored;

    if (deficit > B0 && draftShares.length > 0) {
        const ranked = shareExact
            .map((e, idx) => ({ idx, rem: e.rem, den: e.den }))
            .sort((a, b) => {
                const lhs = b.rem * a.den;
                const rhs = a.rem * b.den;
                if (lhs > rhs) return 1;
                if (lhs < rhs) return -1;
                return a.idx - b.idx;
            });
        for (let k = 0; k < ranked.length && deficit > B0; k++) {
            flooredHalalas[ranked[k].idx] += B1;
            deficit -= B1;
        }
    }

    const shares: HeirShareResult[] = draftShares.map((s, idx) => {
        const perPersonFraction = fDiv(s.groupFraction, frac(BigInt(s.count), B1));
        const groupAmount = Number(flooredHalalas[idx]) / 100;
        const perPersonAmount = round2(groupAmount / s.count);
        return {
            id: s.id,
            labelAr: HEIR_LABELS_AR[s.id],
            count: s.count,
            basis: s.basis,
            basisLabelAr: s.basisLabelAr,
            reasonAr: s.reasonAr,
            fardFraction: s.fardFraction,
            groupFraction: s.groupFraction,
            perPersonFraction,
            groupFractionStr: fFormat(s.groupFraction),
            perPersonFractionStr: fFormat(perPersonFraction),
            groupPct: round2(fToNumber(s.groupFraction) * 100),
            perPersonPct: round2(fToNumber(perPersonFraction) * 100),
            groupAmount,
            perPersonAmount,
        };
    });

    return {
        valid: true,
        estateValue: round2(estateValue),
        funeralExpenses: round2(funeralExpenses),
        debts: round2(debts),
        requestedWill: round2(requestedWill),
        maxLegalWill,
        appliedWill,
        willExceedsThird,
        willWarningAr,
        netEstate,
        caseType,
        caseTypeLabelAr: CASE_TYPE_LABELS_AR[caseType],
        originalBase,
        adjustedBase,
        totalAllocatedFraction,
        unallocatedFraction,
        unallocatedAmount,
        unallocatedNoteAr,
        specialCasesAr,
        shares,
        blockedHeirs,
        advisoryDisclaimerAr: SHARIA_ADVISORY_DISCLAIMER_AR,
    };
}
