import { createLocalMiddayDate, gregorianToHijri, parseIsoDateLocal } from './hijri';

/**
 * Calculate BMI.
 */
export function calculateBMI(weight: number, height: number) {
    if (!Number.isFinite(weight) || !Number.isFinite(height) || weight <= 0 || height <= 0) {
        throw new Error('الوزن والطول يجب أن يكونا أكبر من صفر');
    }

    const hM = height / 100;
    const bmiVal = weight / (hM * hM);
    const bmi = bmiVal.toFixed(1);

    let cat = '';
    let color = '';
    if (bmiVal < 18.5) {
        cat = 'نحافة';
        color = '#0284c7';
    } else if (bmiVal < 25) {
        cat = 'وزن طبيعي';
        color = '#059669';
    } else if (bmiVal < 30) {
        cat = 'وزن زائد';
        color = '#d97706';
    } else {
        cat = 'سمنة';
        color = '#dc2626';
    }

    return { bmi, cat, color };
}

/**
 * Calculate healthy WHO BMI weight range (18.5 - 24.9) for a given height in cm.
 */
export function calculateHealthyWeightRange(heightCm: number): { minKg: number; maxKg: number } {
    if (!Number.isFinite(heightCm) || heightCm <= 0) {
        throw new Error('الطول يجب أن يكون أكبر من صفر');
    }
    const hM = heightCm / 100;
    const h2 = hM * hM;
    return {
        minKg: Math.round(18.5 * h2 * 10) / 10,
        maxKg: Math.round(24.9 * h2 * 10) / 10,
    };
}

/**
 * Calculate BMR and TDEE using the Mifflin-St Jeor Equation.
 */
export function calculateBMR({
    gender,
    age,
    weight,
    height,
    activity,
}: {
    gender: 'm' | 'f';
    age: number;
    weight: number;
    height: number;
    activity: number;
}) {
    if (
        !Number.isFinite(weight) ||
        !Number.isFinite(height) ||
        !Number.isFinite(age) ||
        !Number.isFinite(activity) ||
        weight <= 0 ||
        height <= 0 ||
        age <= 0 ||
        age > 120 ||
        activity <= 0
    ) {
        throw new Error('يرجى إدخال عمر واقعي (1 إلى 120 سنة) وقيم صحيحة للوزن والطول ومستوى النشاط');
    }

    let bmr = 10 * weight + 6.25 * height - 5 * age;
    if (gender === 'm') bmr += 5;
    else bmr -= 161;

    if (!Number.isFinite(bmr) || bmr <= 0) {
        throw new Error('القيم المدخلة غير منطقية لحساب معدل الأيض الأساسي');
    }

    return {
        bmr: Math.round(bmr),
        tdee: Math.round(bmr * activity),
    };
}

/**
 * Calculate daily water intake needs.
 * General rule: 35ml per kg, with optional exercise (+350ml per 30m) and hot climate (+500ml) boost.
 */
export function calculateWaterNeed(
    weight: number,
    options?: { activityMinutes?: number; hotClimate?: boolean }
) {
    if (!Number.isFinite(weight) || weight <= 0) {
        throw new Error('الوزن يجب أن يكون أكبر من صفر');
    }
    const rawActivity = options?.activityMinutes;
    const activityMins =
        typeof rawActivity === 'number' && Number.isFinite(rawActivity) ? Math.max(0, rawActivity) : 0;
    const exerciseMl = (activityMins / 30) * 350;
    const climateMl = options?.hotClimate ? 500 : 0;
    const ml = weight * 35 + exerciseMl + climateMl;

    return {
        l: (ml / 1000).toFixed(1),
        cups: Math.round(ml / 250),
        ml: Math.round(ml),
    };
}

/**
 * Calculate best sleep times (90-min cycles backwards from wake time + 15 min to fall asleep).
 */
export function calculateSleepCycles(wakeTime: string): string[] {
    const match = /^(\d{1,2}):(\d{2})$/.exec(wakeTime.trim());
    if (!match) throw new Error('صيغة الوقت غير صالحة (HH:MM)');
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) {
        throw new Error('صيغة الوقت غير صالحة');
    }

    const wakeDate = new Date(2026, 0, 1, h, m, 0, 0);
    const cycles = [6, 5, 4];
    return cycles.map((c) => {
        const d = new Date(wakeDate.getTime() - (c * 90 + 15) * 60_000);
        return formatArabicTime12h(d.getHours(), d.getMinutes());
    });
}

/**
 * Calculate best wake-up times if going to sleep now (+15 min fall-asleep + 4/5/6 cycles).
 */
export function calculateWakeTimesFromNow(now: Date = new Date()): Array<{
    cycles: number;
    hours: number;
    time: string;
}> {
    return [4, 5, 6].map((cycles) => {
        const d = new Date(now.getTime() + (cycles * 90 + 15) * 60_000);
        return {
            cycles,
            hours: cycles * 1.5,
            time: formatArabicTime12h(d.getHours(), d.getMinutes()),
        };
    });
}

export function formatArabicTime12h(hours24: number, minutes: number): string {
    const normalizedH = ((hours24 % 24) + 24) % 24;
    const period = normalizedH >= 12 ? 'م' : 'ص';
    const h12 = normalizedH % 12 === 0 ? 12 : normalizedH % 12;
    return `${String(h12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${period}`;
}

/**
 * Authentic US Navy Body Fat Percentage Formula for both Men and Women.
 */
export function calculateBodyFatNavy(input: {
    gender: 'm' | 'f';
    heightCm: number;
    neckCm: number;
    waistCm: number;
    hipCm?: number;
}): { bodyFat: number; categoryAr: string } {
    const { gender, heightCm, neckCm, waistCm, hipCm } = input;
    if (
        !Number.isFinite(heightCm) ||
        !Number.isFinite(neckCm) ||
        !Number.isFinite(waistCm) ||
        heightCm <= 0 ||
        neckCm <= 0 ||
        waistCm <= 0
    ) {
        throw new Error('جميع القياسات يجب أن تكون أرقاماً موجبة');
    }

    let rawBf: number;
    if (gender === 'm') {
        if (waistCm <= neckCm) {
            throw new Error('يجب أن يكون محيط الخصر أكبر من محيط الرقبة');
        }
        const denom = 1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm);
        if (!Number.isFinite(denom) || denom <= 0) {
            throw new Error('القياسات المدخلة خارج النطاق الحسابي الصالح');
        }
        rawBf = 495 / denom - 450;
    } else {
        if (hipCm === undefined || !Number.isFinite(hipCm) || hipCm <= 0) {
            throw new Error('يرجى إدخال محيط الورك بشكل صحيح لحساب نسبة الدهون للنساء');
        }
        if (waistCm + hipCm <= neckCm) {
            throw new Error('يجب أن يكون مجموع محيط الخصر والورك أكبر من محيط الرقبة');
        }
        const denom =
            1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm);
        if (!Number.isFinite(denom) || denom <= 0) {
            throw new Error('القياسات المدخلة خارج النطاق الحسابي الصالح');
        }
        rawBf = 495 / denom - 450;
    }

    if (!Number.isFinite(rawBf)) {
        throw new Error('تعذر حساب نسبة الدهون بالقياسات المدخلة');
    }

    const bodyFat = Math.max(2, Math.min(70, Math.round(rawBf * 10) / 10));

    let categoryAr: string;
    if (gender === 'm') {
        if (bodyFat < 6) categoryAr = 'دهون أساسية';
        else if (bodyFat < 14) categoryAr = 'رياضي';
        else if (bodyFat < 18) categoryAr = 'لياقة عالية';
        else if (bodyFat < 25) categoryAr = 'مقبول / طبيعي';
        else categoryAr = 'سمنة';
    } else {
        if (bodyFat < 14) categoryAr = 'دهون أساسية';
        else if (bodyFat < 21) categoryAr = 'رياضية';
        else if (bodyFat < 25) categoryAr = 'لياقة عالية';
        else if (bodyFat < 32) categoryAr = 'مقبول / طبيعي';
        else categoryAr = 'سمنة';
    }

    return { bodyFat, categoryAr };
}

/**
 * Pregnancy due date (Naegele's rule +280 days) with UTC-safe midday parsing and Umm al-Qura Hijri date.
 */
export function calculatePregnancyDueDate(
    lmpYmd: string,
    referenceDate: Date = new Date()
): {
    dueDateIso: string;
    dueDateGregorian: string;
    dueDateHijri: string;
    dueWeekdayAr: string;
    weeks: number;
    extraDays: number;
    trimester: 1 | 2 | 3;
    trimesterAr: string;
    daysRemaining: number;
    progressPct: number;
} {
    const lmp = parseIsoDateLocal(lmpYmd);
    if (!lmp) {
        throw new Error('تاريخ آخر دورة غير صالح');
    }

    const refMidday = createLocalMiddayDate(
        referenceDate.getFullYear(),
        referenceDate.getMonth() + 1,
        referenceDate.getDate()
    );
    if (lmp.getTime() > refMidday.getTime()) {
        throw new Error('تاريخ آخر دورة لا يمكن أن يكون في المستقبل');
    }

    const due = createLocalMiddayDate(lmp.getFullYear(), lmp.getMonth() + 1, lmp.getDate() + 280);
    const dueHijri = gregorianToHijri(due.getFullYear(), due.getMonth() + 1, due.getDate());
    const elapsedDays = Math.max(0, Math.round((refMidday.getTime() - lmp.getTime()) / 86_400_000));
    const weeks = Math.floor(elapsedDays / 7);
    const extraDays = elapsedDays % 7;

    let trimester: 1 | 2 | 3 = 1;
    let trimesterAr = 'الثلث الأول (الأسابيع 1–12)';
    if (weeks >= 27) {
        trimester = 3;
        trimesterAr = 'الثلث الثالث (الأسابيع 27–40)';
    } else if (weeks >= 13) {
        trimester = 2;
        trimesterAr = 'الثلث الثاني (الأسابيع 13–26)';
    }

    const daysRemaining = Math.max(0, Math.round((due.getTime() - refMidday.getTime()) / 86_400_000));
    const progressPct = Math.min(100, Math.max(0, Math.round((elapsedDays / 280) * 1000) / 10));

    return {
        dueDateIso: dueHijri.gregorianIso,
        dueDateGregorian: dueHijri.gregorianFormattedAr,
        dueDateHijri: dueHijri.hijriFormattedAr,
        dueWeekdayAr: dueHijri.weekdayAr,
        weeks,
        extraDays,
        trimester,
        trimesterAr,
        daysRemaining,
        progressPct,
    };
}

export type MacroGoal = 'cut' | 'balance' | 'bulk' | 'keto';

export function calculateMacros(input: { calories: number; goal: MacroGoal }): {
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    proteinPct: number;
    carbsPct: number;
    fatPct: number;
} {
    if (!Number.isFinite(input.calories) || input.calories <= 0) {
        throw new Error('يرجى إدخال عدد السعرات اليومية بقيمة أكبر من صفر');
    }
    const ratios: Record<MacroGoal, { p: number; c: number; f: number }> = {
        cut: { p: 0.4, c: 0.3, f: 0.3 },
        balance: { p: 0.3, c: 0.4, f: 0.3 },
        bulk: { p: 0.3, c: 0.5, f: 0.2 },
        keto: { p: 0.25, c: 0.05, f: 0.7 },
    };
    const r = ratios[input.goal] ?? ratios.balance;

    return {
        proteinGrams: Math.round((input.calories * r.p) / 4),
        carbsGrams: Math.round((input.calories * r.c) / 4),
        fatGrams: Math.round((input.calories * r.f) / 9),
        proteinPct: Math.round(r.p * 100),
        carbsPct: Math.round(r.c * 100),
        fatPct: Math.round(r.f * 100),
    };
}

/**
 * Ideal body weight using Miller (1983), Devine (1974), Robinson (1983), and WHO healthy BMI range.
 */
export function calculateIdealWeight(input: { gender: 'm' | 'f'; heightCm: number }): {
    millerKg: number;
    devineKg: number;
    robinsonKg: number;
    healthyBmiRange: { minKg: number; maxKg: number };
} {
    if (!Number.isFinite(input.heightCm) || input.heightCm <= 0) {
        throw new Error('يرجى إدخال الطول بالسنتيمتر بقيمة صحيحة');
    }

    const inchesOver5ft = Math.max(0, input.heightCm / 2.54 - 60);
    const miller = input.gender === 'm' ? 56.2 + 1.41 * inchesOver5ft : 53.1 + 1.36 * inchesOver5ft;
    const devine = input.gender === 'm' ? 50.0 + 2.3 * inchesOver5ft : 45.5 + 2.3 * inchesOver5ft;
    const robinson = input.gender === 'm' ? 52.0 + 1.9 * inchesOver5ft : 49.0 + 1.7 * inchesOver5ft;

    return {
        millerKg: Math.round(miller * 10) / 10,
        devineKg: Math.round(devine * 10) / 10,
        robinsonKg: Math.round(robinson * 10) / 10,
        healthyBmiRange: calculateHealthyWeightRange(input.heightCm),
    };
}
