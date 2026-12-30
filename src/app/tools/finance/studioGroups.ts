import type { HubStudioGroup } from '@/data/studios';

export type FinanceStudioGroupId =
    | 'zakat-vat'
    | 'salary-loans'
    | 'savings-invest'
    | 'commerce-daily'
    | 'health-fitness';

export type FinanceStudioGroup = HubStudioGroup<FinanceStudioGroupId>;

export const FINANCE_STUDIO_GROUPS: readonly FinanceStudioGroup[] = [
    {
        id: 'zakat-vat',
        titleAr: 'الزكاة والضريبة',
        subtitleAr: 'حاسبة ضريبة القيمة المضافة 15% وزكاة المال والذهب والأسهم والمحافظ الاستثمارية',
        icon: 'hand-coins',
        accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
        toolIds: [
            'vat-calc',
            'zakat',
            'fin-gold-zakat',
            'finance-stock-zakat',
        ],
    },
    {
        id: 'salary-loans',
        titleAr: 'الرواتب والتمويل والقروض',
        subtitleAr: 'صافي الراتب والتأمينات، التمويل العقاري، حاسبة القروض، أجر الساعة، والعمولات',
        icon: 'wallet',
        accentClass: 'text-teal-600 dark:text-teal-400 bg-teal-500/10 border-teal-500/20',
        toolIds: [
            'net-salary',
            'saudi-mortgage',
            'loan-calc',
            'fin-salary-hour',
            'fin-comm',
        ],
    },
    {
        id: 'savings-invest',
        titleAr: 'الادخار والاستثمار وFIRE',
        subtitleAr: 'هدف الادخار، الميزانية الشهرية، العائد التراكمي، الاستقلال المالي FIRE، والعائد على الاستثمار',
        icon: 'trending-up',
        accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
        toolIds: [
            'savings',
            'finance-budget',
            'finance-compound',
            'fin-fire',
            'finance-roi',
        ],
    },
    {
        id: 'commerce-daily',
        titleAr: 'المشاريع والمصاريف اليومية',
        subtitleAr: 'تسعيرة العمل الحر، نقطة التعادل، المدرج المالي، الاشتراكات، الخصومات، مقارنة العروض، وتكلفة الرحلة',
        icon: 'calculator',
        accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
        toolIds: [
            'finance-freelance',
            'finance-breakeven',
            'finance-runway',
            'finance-subs',
            'fin-discount',
            'fin-compare-offers',
            'fin-trip-cost',
        ],
    },
    {
        id: 'health-fitness',
        titleAr: 'الصحة واللياقة والحياة',
        subtitleAr: 'مؤشر كتلة الجسم BMI، السعرات BMR، الماكروز، نسبة الدهون، الوزن المثالي، النوم، الماء، الصيام، والعادات',
        icon: 'activity',
        accentClass: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
        toolIds: [
            'health-bmi',
            'health-bmr',
            'health-macros',
            'health-bodyfat',
            'health-ideal',
            'health-water',
            'health-sleep',
            'life-fasting',
            'health-breath',
            'life-habits',
            'life-pregnancy',
        ],
    },
] as const;
