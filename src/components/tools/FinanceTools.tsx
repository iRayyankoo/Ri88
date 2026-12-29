"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from './ToolShell';
import { ToolInput, ToolButton, ToolSelect, ToolCheckbox } from './ToolUi';
import {
    calculateCompoundInterest,
    calculateComprehensiveZakat,
    calculateFirePlan,
    calculateGoldZakat,
    calculateLoanAmortization,
    calculateRunway,
    calculateSaudiNetSalary,
    calculateSaudiVat,
    calculateSavings,
    calculateStockZakat,
    type GoldKarat,
} from '@/lib/tools/finance';
import { Copy, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

interface ToolProps {
    toolId: string;
}

async function copySummary(text: string, msg = 'تم النسخ إلى الحافظة') {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(msg);
    } catch {
        toast.error('تعذر النسخ إلى الحافظة');
    }
}

function fmtMoney(n: number): string {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ------------------------------------------------------------------
// 1. Saudi 15% VAT Calculator (vat-calc)
// ------------------------------------------------------------------
function VatCalc() {
    const [amount, setAmount] = useState('1000');
    const [rate, setRate] = useState('15');
    const [quantity, setQuantity] = useState('1');
    const [mode, setMode] = useState<'add' | 'extract'>('add');

    const res = useMemo(
        () =>
            calculateSaudiVat({
                amount: parseFloat(amount) || 0,
                rate: parseFloat(rate) || 0,
                quantity: parseInt(quantity, 10) || 1,
                mode,
            }),
        [amount, rate, quantity, mode]
    );

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                        <div className="text-xs font-bold text-text-muted">
                            {mode === 'add' ? 'الإجمالي شامل الضريبة' : 'المبلغ الصافي قبل الضريبة'}
                        </div>
                        <div className="text-3xl font-black font-mono text-brand-primary">
                            {fmtMoney(mode === 'add' ? res.gross : res.net)} ر.س
                        </div>
                        {res.tafqeetAr && (
                            <div className="mt-2 p-2 rounded-lg bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                                {res.tafqeetAr}
                            </div>
                        )}
                    </div>

                    <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">المبلغ الصافي (قبل الضريبة)</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.net)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">قيمة الضريبة ({res.rate}%)</span>
                            <span className="font-mono font-bold text-emerald-600">{fmtMoney(res.vat)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="font-bold text-text-primary">الإجمالي النهائي (شامل الضريبة)</span>
                            <span className="font-mono font-black text-brand-primary">{fmtMoney(res.gross)} ر.س</span>
                        </div>
                    </div>

                    <ToolButton
                        type="button"
                        size="sm"
                        onClick={() =>
                            copySummary(
                                `الصافي: ${fmtMoney(res.net)} ر.س | الضريبة (${res.rate}%): ${fmtMoney(res.vat)} ر.س | الإجمالي: ${fmtMoney(res.gross)} ر.س`,
                                'تم نسخ تفاصيل الضريبة'
                            )
                        }
                        className="w-full"
                    >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ الملخص</span>
                    </ToolButton>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setMode('add')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            mode === 'add' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        إضافة الضريبة (+{rate}%)
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('extract')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            mode === 'extract' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        استخراج الضريبة من الإجمالي
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label={mode === 'add' ? 'سعر الوحدة قبل الضريبة (ر.س)' : 'سعر الوحدة شامل الضريبة (ر.س)'}>
                        <ToolInput
                            type="number"
                            min={0}
                            step="any"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            dir="ltr"
                            className="font-mono"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="الكمية">
                        <ToolInput
                            type="number"
                            min={1}
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                            dir="ltr"
                            className="font-mono"
                        />
                    </ToolInputRow>
                </div>

                <ToolInputRow label="نسبة الضريبة (%)">
                    <div className="space-y-2">
                        <ToolInput
                            type="number"
                            min={0}
                            step="0.5"
                            value={rate}
                            onChange={(e) => setRate(e.target.value)}
                            dir="ltr"
                            className="font-mono"
                        />
                        <div className="flex flex-wrap gap-2">
                            {[
                                { label: '15% السعودية', val: '15' },
                                { label: '5% الخليج / عقار', val: '5' },
                                { label: '0% معفى', val: '0' },
                            ].map((chip) => (
                                <button
                                    key={chip.val}
                                    type="button"
                                    onClick={() => setRate(chip.val)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                        rate === chip.val
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-base text-text-muted border-border-subtle'
                                    }`}
                                >
                                    {chip.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 2. Comprehensive Zakat Calculator (zakat — ZERO mock nisab!)
// ------------------------------------------------------------------
function ZakatCalc() {
    const [cash, setCash] = useState('50000');
    const [gold24g, setGold24g] = useState('0');
    const [gold21g, setGold21g] = useState('0');
    const [gold18g, setGold18g] = useState('0');
    const [silverGrams, setSilverGrams] = useState('0');
    const [inventory, setInventory] = useState('0');
    const [shares, setShares] = useState('0');
    const [debts, setDebts] = useState('0');

    const [goldPrice24K, setGoldPrice24K] = useState('340');
    const [silverPrice, setSilverPrice] = useState('4');
    const [nisabStandard, setNisabStandard] = useState<'gold' | 'silver'>('gold');
    const [calendar, setCalendar] = useState<'hijri' | 'gregorian'>('hijri');

    const res = useMemo(
        () =>
            calculateComprehensiveZakat({
                cash: parseFloat(cash) || 0,
                gold24g: parseFloat(gold24g) || 0,
                gold21g: parseFloat(gold21g) || 0,
                gold18g: parseFloat(gold18g) || 0,
                silverGrams: parseFloat(silverGrams) || 0,
                inventory: parseFloat(inventory) || 0,
                shares: parseFloat(shares) || 0,
                debts: parseFloat(debts) || 0,
                goldPrice24K: parseFloat(goldPrice24K) || 0,
                silverPrice: parseFloat(silverPrice) || 0,
                nisabStandard,
                calendar,
            }),
        [cash, gold24g, gold21g, gold18g, silverGrams, inventory, shares, debts, goldPrice24K, silverPrice, nisabStandard, calendar]
    );

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div
                        className={`p-5 rounded-2xl border text-center space-y-2 ${
                            res.isEligible
                                ? 'bg-surface-base border-emerald-500/40'
                                : 'bg-surface-base border-amber-500/35'
                        }`}
                    >
                        <div className="text-xs font-bold text-text-muted">
                            {res.isEligible ? 'الزكاة الواجبة المستحقة' : 'لم يبلغ الوعاء الزكوي النصاب'}
                        </div>
                        <div
                            className={`text-3xl font-black font-mono ${
                                res.isEligible ? 'text-emerald-600' : 'text-amber-600'
                            }`}
                        >
                            {fmtMoney(res.zakatDue)} ر.س
                        </div>
                        <div className="text-[11px] font-bold text-text-muted">
                            نسبة الحول: {calendar === 'hijri' ? '2.5% (هجري)' : '2.577% (ميلادي)'}
                        </div>
                        {res.isEligible && res.tafqeetAr && (
                            <div className="p-2 rounded-lg bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                                {res.tafqeetAr}
                            </div>
                        )}
                    </div>

                    <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">
                                قيمة النصاب ({nisabStandard === 'gold' ? '85 جم ذهب 24' : '595 جم فضة'})
                            </span>
                            <span className="font-mono font-bold text-brand-primary">{fmtMoney(res.nisabValue)} ر.س</span>
                        </div>
                        {res.pureGold24g > 0 && (
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">صافي الذهب المكافئ (عيار 24)</span>
                                <span className="font-mono font-bold text-text-primary">
                                    {res.pureGold24g} جم ({fmtMoney(res.goldValue)} ر.س)
                                </span>
                            </div>
                        )}
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">إجمالي الأصول الزكوية</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.grossAssets)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">صافي الوعاء بعد خصم الديون</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.netWealth)} ر.س</span>
                        </div>
                    </div>

                    <ToolButton
                        type="button"
                        size="sm"
                        onClick={() =>
                            copySummary(
                                `الوعاء الزكوي: ${fmtMoney(res.netWealth)} ر.س | النصاب: ${fmtMoney(res.nisabValue)} ر.س | الزكاة المستحقة: ${fmtMoney(res.zakatDue)} ر.س (${res.tafqeetAr})`,
                                'تم نسخ حساب الزكاة'
                            )
                        }
                        className="w-full"
                    >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ ملخص الزكاة</span>
                    </ToolButton>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="text-xs font-bold text-brand-primary">إعدادات النصاب وسعر الجرام (قابلة للتعديل اليومي)</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="سعر جرام الذهب عيار 24 (ر.س)">
                            <ToolInput
                                type="number"
                                min={1}
                                step="any"
                                value={goldPrice24K}
                                onChange={(e) => setGoldPrice24K(e.target.value)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                        <ToolInputRow label="سعر جرام الفضة (ر.س)">
                            <ToolInput
                                type="number"
                                min={0.1}
                                step="any"
                                value={silverPrice}
                                onChange={(e) => setSilverPrice(e.target.value)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <ToolSelect
                            value={nisabStandard}
                            onChange={(e) => setNisabStandard(e.target.value as 'gold' | 'silver')}
                            title="معيار النصاب"
                        >
                            <option value="gold">نصاب الذهب (85 جم عيار 24)</option>
                            <option value="silver">نصاب الفضة (595 جم — أحوط للفقراء)</option>
                        </ToolSelect>
                        <ToolSelect
                            value={calendar}
                            onChange={(e) => setCalendar(e.target.value as 'hijri' | 'gregorian')}
                            title="السنة الزكوية"
                        >
                            <option value="hijri">حول هجري (2.5%)</option>
                            <option value="gregorian">حول ميلادي (2.577%)</option>
                        </ToolSelect>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="النقد والأرصدة البنكية (ر.س)">
                        <ToolInput type="number" min={0} value={cash} onChange={(e) => setCash(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الأسهم والاستثمارات (ر.س)">
                        <ToolInput type="number" min={0} value={shares} onChange={(e) => setShares(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="عروض التجارة والبضائع (ر.س)">
                        <ToolInput type="number" min={0} value={inventory} onChange={(e) => setInventory(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الديون المستحقة عليك (تُخصم — ر.س)">
                        <ToolInput type="number" min={0} value={debts} onChange={(e) => setDebts(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <ToolInputRow label="ذهب 24K (جم)">
                        <ToolInput type="number" min={0} value={gold24g} onChange={(e) => setGold24g(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="ذهب 21K (جم)">
                        <ToolInput type="number" min={0} value={gold21g} onChange={(e) => setGold21g(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="ذهب 18K (جم)">
                        <ToolInput type="number" min={0} value={gold18g} onChange={(e) => setGold18g(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="فضة (جم)">
                        <ToolInput type="number" min={0} value={silverGrams} onChange={(e) => setSilverGrams(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 3. Gold Zakat by Karat Purity (fin-gold-zakat)
// ------------------------------------------------------------------
function GoldZakatCalc() {
    const [grams, setGrams] = useState('100');
    const [karat, setKarat] = useState<GoldKarat>(21);
    const [price24K, setPrice24K] = useState('340');
    const [calendar, setCalendar] = useState<'hijri' | 'gregorian'>('hijri');

    const res = useMemo(
        () =>
            calculateGoldZakat({
                grams: parseFloat(grams) || 0,
                karat,
                pricePerGram24K: parseFloat(price24K) || 0,
                calendar,
            }),
        [grams, karat, price24K, calendar]
    );

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                        <div className="text-xs font-bold text-text-muted">
                            {res.isEligible ? 'زكاة الذهب المستحقة' : 'لم يبلغ الوزن الصافي النصاب (85 جم ذهب 24)'}
                        </div>
                        <div className="text-3xl font-black font-mono text-emerald-600">
                            {fmtMoney(res.zakatAmount)} ر.س
                        </div>
                        {res.isEligible && (
                            <div className="text-xs font-bold text-text-muted">
                                أو إخراج {res.zakatGrams} جرام ذهب عيار {res.karat}
                            </div>
                        )}
                        {res.isEligible && res.tafqeetAr && (
                            <div className="p-2 rounded-lg bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                                {res.tafqeetAr}
                            </div>
                        )}
                    </div>

                    <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">المكافئ الصافي عيار 24</span>
                            <span className="font-mono font-bold text-text-primary">{res.pure24kGrams} جم</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">نصاب عيار {res.karat} بالجرام</span>
                            <span className="font-mono font-bold text-brand-primary">{res.nisabGramsForKarat} جم</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">سعر جرام عيار {res.karat} التقديري</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.karatGramPrice)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">القيمة الإجمالية للذهب</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.totalValue)} ر.س</span>
                        </div>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="اختر عيار الذهب">
                    <div className="grid grid-cols-4 gap-2">
                        {([24, 22, 21, 18] as GoldKarat[]).map((k) => (
                            <button
                                key={k}
                                type="button"
                                onClick={() => setKarat(k)}
                                className={`py-2.5 rounded-xl text-xs font-black border cursor-pointer ${
                                    karat === k
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-base text-text-muted border-border-subtle'
                                }`}
                            >
                                عيار {k}
                            </button>
                        ))}
                    </div>
                </ToolInputRow>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="الوزن بالجرام">
                        <ToolInput
                            type="number"
                            min={0}
                            step="0.1"
                            value={grams}
                            onChange={(e) => setGrams(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="سعر جرام الذهب عيار 24 (ر.س)">
                        <ToolInput
                            type="number"
                            min={1}
                            step="any"
                            value={price24K}
                            onChange={(e) => setPrice24K(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                </div>

                <ToolInputRow label="نوع الحول">
                    <ToolSelect
                        value={calendar}
                        onChange={(e) => setCalendar(e.target.value as 'hijri' | 'gregorian')}
                        title="نوع الحول"
                    >
                        <option value="hijri">حول هجري (2.5%)</option>
                        <option value="gregorian">حول ميلادي (2.577%)</option>
                    </ToolSelect>
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 4. Stock Market Zakat (finance-stock-zakat)
// ------------------------------------------------------------------
function StockMarketZakat() {
    const [portfolioValue, setPortfolioValue] = useState('100000');
    const [investmentType, setInvestmentType] = useState<'speculation' | 'investment'>('speculation');
    const [calendar, setCalendar] = useState<'hijri' | 'gregorian'>('hijri');
    const [zakatablePct, setZakatablePct] = useState('20');
    const [applyNisab, setApplyNisab] = useState(true);
    const [goldPrice24K, setGoldPrice24K] = useState('340');

    const res = useMemo(
        () =>
            calculateStockZakat({
                portfolioValue: parseFloat(portfolioValue) || 0,
                investmentType,
                calendar,
                zakatablePercentage: parseFloat(zakatablePct) || 0,
                applyNisabCheck: applyNisab,
                goldPrice24K: parseFloat(goldPrice24K) || 340,
            }),
        [portfolioValue, investmentType, calendar, zakatablePct, applyNisab, goldPrice24K]
    );

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                        <div className="text-xs font-bold text-text-muted">
                            {res.isEligible ? 'زكاة الأسهم المستحقة' : 'لم يبلغ الوعاء النصاب'}
                        </div>
                        <div className="text-3xl font-black font-mono text-emerald-600">
                            {fmtMoney(res.zakatDue)} ر.س
                        </div>
                        {res.isEligible && res.tafqeetAr && (
                            <div className="p-2 rounded-lg bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                                {res.tafqeetAr}
                            </div>
                        )}
                    </div>

                    <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">الوعاء الزكوي ({res.zakatablePercentage}%)</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.zakatBase)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">نصاب الذهب (85 جم 24K)</span>
                            <span className="font-mono font-bold text-brand-primary">{fmtMoney(res.nisabValue)} ر.س</span>
                        </div>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setInvestmentType('speculation')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            investmentType === 'speculation' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        مضاربة (100% من القيمة)
                    </button>
                    <button
                        type="button"
                        onClick={() => setInvestmentType('investment')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            investmentType === 'investment' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        استثمار طويل الأجل
                    </button>
                </div>

                <ToolInputRow label="القيمة السوقية للمحفظة (ر.س)">
                    <ToolInput
                        type="number"
                        min={0}
                        value={portfolioValue}
                        onChange={(e) => setPortfolioValue(e.target.value)}
                        dir="ltr"
                    />
                </ToolInputRow>

                {investmentType === 'investment' && (
                    <ToolInputRow label="نسبة الموجودات الزكوية للشركة (عادة 15%–25%)">
                        <ToolInput
                            type="number"
                            min={0}
                            max={100}
                            value={zakatablePct}
                            onChange={(e) => setZakatablePct(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                )}

                <ToolInputRow label="السنة الزكوية">
                    <ToolSelect
                        value={calendar}
                        onChange={(e) => setCalendar(e.target.value as 'hijri' | 'gregorian')}
                        title="السنة الزكوية"
                    >
                        <option value="hijri">حول هجري (2.5%)</option>
                        <option value="gregorian">حول ميلادي (2.577%)</option>
                    </ToolSelect>
                </ToolInputRow>

                <ToolCheckbox
                    label="التحقق من بلوغ نصاب الذهب (85 جم عيار 24)"
                    checked={applyNisab}
                    onChange={setApplyNisab}
                />

                {applyNisab && (
                    <ToolInputRow label="سعر جرام الذهب عيار 24 (ر.س)">
                        <ToolInput
                            type="number"
                            min={1}
                            value={goldPrice24K}
                            onChange={(e) => setGoldPrice24K(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 5. Loan Calculator + Amortization Schedule (loan-calc)
// ------------------------------------------------------------------
function LoanCalculator() {
    const [amount, setAmount] = useState('150000');
    const [rate, setRate] = useState('4.5');
    const [years, setYears] = useState('5');

    const res = useMemo(
        () =>
            calculateLoanAmortization({
                amount: parseFloat(amount),
                annualRate: parseFloat(rate) || 0,
                years: parseFloat(years),
            }),
        [amount, rate, years]
    );

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                            <div className="text-xs font-bold text-text-muted">القسط الشهري المتوقع</div>
                            <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                                {fmtMoney(res.monthlyPayment)} ر.س
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">إجمالي الفوائد / الربح</div>
                                <div className="text-base font-black font-mono text-amber-600 mt-0.5">
                                    {fmtMoney(res.totalInterest)} ر.س
                                </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">إجمالي السداد</div>
                                <div className="text-base font-black font-mono text-text-primary mt-0.5">
                                    {fmtMoney(res.totalPayment)} ر.س
                                </div>
                            </div>
                        </div>

                        {res.schedule.length > 0 && (
                            <div className="rounded-xl border border-border-subtle bg-surface-base overflow-hidden">
                                <div className="px-3 py-2 text-xs font-bold text-text-muted bg-surface-glass border-b border-border-subtle">
                                    جدول الاستهلاك السنوي (Amortization)
                                </div>
                                <div className="max-h-56 overflow-y-auto">
                                    <table className="w-full text-[11px] text-right">
                                        <thead className="sticky top-0 bg-surface-raised border-b border-border-subtle text-text-muted">
                                            <tr>
                                                <th className="p-2">السنة</th>
                                                <th className="p-2">الأصل</th>
                                                <th className="p-2">الفائدة</th>
                                                <th className="p-2">المتبقي</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border-subtle font-mono">
                                            {res.schedule.map((row) => (
                                                <tr key={row.year}>
                                                    <td className="p-2 font-bold text-text-primary">{row.year}</td>
                                                    <td className="p-2 text-emerald-600">{fmtMoney(row.principalPaid)}</td>
                                                    <td className="p-2 text-amber-600">{fmtMoney(row.interestPaid)}</td>
                                                    <td className="p-2 text-text-muted">{fmtMoney(row.remainingBalance)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="مبلغ التمويل / القرض (ر.س)">
                    <ToolInput type="number" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="معدل الفائدة السنوي (%)">
                        <ToolInput type="number" min={0} step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="المدة بالسنوات">
                        <ToolInput type="number" min={1} max={50} value={years} onChange={(e) => setYears(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 6. Saudi Net Salary Calculator (net-salary — 45k GOSI Cap + SANED)
// ------------------------------------------------------------------
function NetSalary() {
    const [nationality, setNationality] = useState<'saudi' | 'expat'>('saudi');
    const [basic, setBasic] = useState('10000');
    const [housing, setHousing] = useState('2500');
    const [other, setOther] = useState('1000');

    const res = useMemo(
        () =>
            calculateSaudiNetSalary({
                basicSalary: parseFloat(basic) || 0,
                housingAllowance: parseFloat(housing) || 0,
                otherAllowances: parseFloat(other) || 0,
                nationality,
            }),
        [basic, housing, other, nationality]
    );

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                        <div className="text-xs font-bold text-text-muted">الراتب الصافي المستلم شهرياً</div>
                        <div className="text-3xl font-black font-mono text-brand-primary">
                            {fmtMoney(res.netSalary)} ر.س
                        </div>
                        {res.isCapped && nationality === 'saudi' && (
                            <div className="inline-block px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 text-[11px] font-bold">
                                تم تطبيق السقف الأعلى للتأمينات (45,000 ر.س)
                            </div>
                        )}
                    </div>

                    <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">إجمالي الراتب (Gross)</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.grossSalary)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">الأجر الخاضع للتأمينات (الأساسي + السكن)</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.gosiWageBase)} ر.س</span>
                        </div>
                        {nationality === 'saudi' ? (
                            <>
                                <div className="p-3 flex justify-between">
                                    <span className="text-text-muted">فرع المعاشات (9%)</span>
                                    <span className="font-mono font-bold text-red-600">-{fmtMoney(res.annuities)} ر.س</span>
                                </div>
                                <div className="p-3 flex justify-between">
                                    <span className="text-text-muted">نظام ساند (0.75%)</span>
                                    <span className="font-mono font-bold text-red-600">-{fmtMoney(res.saned)} ر.س</span>
                                </div>
                                <div className="p-3 flex justify-between">
                                    <span className="font-bold text-text-primary">إجمالي خصم التأمينات (9.75%)</span>
                                    <span className="font-mono font-black text-red-600">-{fmtMoney(res.totalGosi)} ر.س</span>
                                </div>
                            </>
                        ) : (
                            <div className="p-3 text-emerald-600 font-bold">
                                المقيم: 0% خصم على الموظف (يتحمل صاحب العمل 2% أخطار مهنية فقط).
                            </div>
                        )}
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setNationality('saudi')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            nationality === 'saudi' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        سعودي (خصم 9.75% بحد 45,000)
                    </button>
                    <button
                        type="button"
                        onClick={() => setNationality('expat')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            nationality === 'expat' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        مقيم (0% خصم على الموظف)
                    </button>
                </div>

                <ToolInputRow label="الراتب الأساسي (ر.س)">
                    <ToolInput type="number" min={0} value={basic} onChange={(e) => setBasic(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="بدل السكن الشهري (خاضع للتأمينات)">
                        <ToolInput type="number" min={0} value={housing} onChange={(e) => setHousing(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="بدلات أخرى (مثل النقل — غير خاضعة)">
                        <ToolInput type="number" min={0} value={other} onChange={(e) => setOther(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 7. Compound Interest (finance-compound — rate=0 fixed + yearly table)
// ------------------------------------------------------------------
function CompoundCalc() {
    const [principal, setPrincipal] = useState('10000');
    const [monthly, setMonthly] = useState('1000');
    const [rate, setRate] = useState('7');
    const [years, setYears] = useState('10');

    const res = useMemo(
        () =>
            calculateCompoundInterest({
                principal: parseFloat(principal) || 0,
                monthlyContribution: parseFloat(monthly) || 0,
                annualRate: parseFloat(rate) || 0,
                years: parseFloat(years) || 0,
            }),
        [principal, monthly, rate, years]
    );

    return (
        <ToolShell
            results={
                res.overflow || !Number.isFinite(res.futureValue) ? (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold text-center">
                        {res.error ?? 'الناتج يتجاوز النطاق الرياضي المدعوم — يرجى تقليل نسبة العائد أو عدد السنوات.'}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                            <div className="text-xs font-bold text-text-muted">الرصيد المستقبلي المتوقع</div>
                            <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                                {fmtMoney(res.futureValue)} ر.س
                            </div>
                        </div>

                    <div className="grid grid-cols-2 gap-3 text-center text-xs">
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">إجمالي الإيداعات</div>
                            <div className="text-base font-black font-mono text-text-primary mt-0.5">
                                {fmtMoney(res.totalDeposited)} ر.س
                            </div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">الأرباح المركبة</div>
                            <div className="text-base font-black font-mono text-emerald-600 mt-0.5">
                                +{fmtMoney(res.totalInterest)} ر.س
                            </div>
                        </div>
                    </div>

                    {res.yearlyBreakdown.length > 0 && (
                        <div className="rounded-xl border border-border-subtle bg-surface-base overflow-hidden">
                            <div className="px-3 py-2 text-xs font-bold text-text-muted bg-surface-glass border-b border-border-subtle">
                                الجدول السنوي لنمو الاستثمار
                            </div>
                            <div className="max-h-52 overflow-y-auto">
                                <table className="w-full text-[11px] text-right">
                                    <thead className="sticky top-0 bg-surface-raised border-b border-border-subtle text-text-muted">
                                        <tr>
                                            <th className="p-2">السنة</th>
                                            <th className="p-2">الإيداعات</th>
                                            <th className="p-2">الأرباح</th>
                                            <th className="p-2">الرصيد</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-subtle font-mono">
                                        {res.yearlyBreakdown.map((row) => (
                                            <tr key={row.year}>
                                                <td className="p-2 font-bold text-text-primary">{row.year}</td>
                                                <td className="p-2 text-text-muted">{fmtMoney(row.totalDeposited)}</td>
                                                <td className="p-2 text-emerald-600">+{fmtMoney(row.totalInterest)}</td>
                                                <td className="p-2 font-bold text-brand-primary">{fmtMoney(row.balance)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
                )
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToolInputRow label="المبلغ الابتدائي (ر.س)">
                    <ToolInput type="number" min={0} value={principal} onChange={(e) => setPrincipal(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="الإضافة الشهرية (ر.س)">
                    <ToolInput type="number" min={0} value={monthly} onChange={(e) => setMonthly(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="العائد السنوي المتوقع (%)">
                    <ToolInput type="number" min={0} step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="المدة (سنوات)">
                    <ToolInput type="number" min={0} max={100} value={years} onChange={(e) => setYears(e.target.value)} dir="ltr" />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 8. FIRE Financial Independence Planner (fin-fire — savings wired!)
// ------------------------------------------------------------------
function FireCalc() {
    const [expenses, setExpenses] = useState('6000');
    const [savings, setSavings] = useState('4000');
    const [portfolio, setPortfolio] = useState('50000');
    const [returnRate, setReturnRate] = useState('7');
    const [swr, setSwr] = useState('4');

    const res = useMemo(
        () =>
            calculateFirePlan({
                monthlyExpenses: parseFloat(expenses) || 0,
                monthlySavings: parseFloat(savings) || 0,
                currentPortfolio: parseFloat(portfolio) || 0,
                annualReturnRate: parseFloat(returnRate) || 0,
                safeWithdrawalRate: parseFloat(swr) || 4,
            }),
        [expenses, savings, portfolio, returnRate, swr]
    );

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                            <div className="text-xs font-bold text-text-muted">رقم الحرية المالية المستهدف (FIRE)</div>
                            <div className="text-3xl font-black font-mono text-brand-primary">
                                {fmtMoney(res.fireNumber)} ر.س
                            </div>
                            <div className="h-2.5 rounded-full bg-surface-glass overflow-hidden border border-border-subtle mt-2">
                                <div style={{ width: `${res.progressPct}%` }} className="h-full bg-emerald-600" />
                            </div>
                            <div className="text-xs font-bold text-text-muted">
                                التقدم الحالي: {res.progressPct}%
                            </div>
                        </div>

                        <div className="p-4 rounded-xl bg-surface-base border border-border-subtle text-center space-y-1">
                            {res.achieved ? (
                                <div className="text-sm font-black text-emerald-600">
                                    مبروك! محفظتك الحالية تحقق هدف الحرية المالية بالفعل 🎉
                                </div>
                            ) : res.reachable && res.yearsToFire !== null ? (
                                <>
                                    <div className="text-xs font-bold text-text-muted">المدة المتوقعة للوصول</div>
                                    <div className="text-2xl font-black text-text-primary">
                                        {Math.floor((res.monthsToFire ?? 0) / 12)} سنة و {res.remainingMonths} شهر
                                    </div>
                                    <div className="text-xs font-bold text-emerald-600">
                                        السنة المتوقعة: {res.projectedYear} م
                                    </div>
                                </>
                            ) : (
                                <div className="text-xs font-bold text-amber-600">
                                    ارفع الادخار الشهري أو العائد السنوي للوصول لهدف الحرية المالية خلال مدة واقعية.
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToolInputRow label="المصاريف الشهرية (ر.س)">
                    <ToolInput type="number" min={0} value={expenses} onChange={(e) => setExpenses(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="الادخار والاستثمار الشهري (ر.س)">
                    <ToolInput type="number" min={0} value={savings} onChange={(e) => setSavings(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="المحفظة الاستثمارية الحالية (ر.س)">
                    <ToolInput type="number" min={0} value={portfolio} onChange={(e) => setPortfolio(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="العائد السنوي المتوقع (%)">
                    <ToolInput type="number" min={0} step="0.5" value={returnRate} onChange={(e) => setReturnRate(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <div className="sm:col-span-2">
                    <ToolInputRow label="نسبة السحب الآمن السنوية (القياسية 4%)">
                        <ToolInput type="number" min={1} max={10} step="0.25" value={swr} onChange={(e) => setSwr(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 9. Cash Runway with MRR Net-Burn (finance-runway)
// ------------------------------------------------------------------
function RunwayCalc() {
    const [cash, setCash] = useState('500000');
    const [expenses, setExpenses] = useState('45000');
    const [mrr, setMrr] = useState('15000');

    const res = useMemo(
        () =>
            calculateRunway({
                cash: parseFloat(cash) || 0,
                monthlyExpenses: parseFloat(expenses) || 0,
                monthlyRevenue: parseFloat(mrr) || 0,
            }),
        [cash, expenses, mrr]
    );

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                        <div className="text-xs font-bold text-text-muted">المدرج المالي المتبقي (Runway)</div>
                        {res.isProfitable ? (
                            <div className="text-2xl font-black text-emerald-600">
                                مستقر / مربح (لا يوجد حرق نقدي)
                            </div>
                        ) : (
                            <>
                                <div className="text-3xl font-black font-mono text-brand-primary">
                                    {res.months.toFixed(1)} شهر
                                </div>
                                {res.runoutDateAr && (
                                    <div className="text-xs font-bold text-text-muted">
                                        تاريخ النفاد المتوقع: {res.runoutDateAr}
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle flex justify-between text-xs">
                        <span className="text-text-muted">صافي الحرق الشهري (Net Burn)</span>
                        <span
                            className={`font-mono font-black ${
                                res.netBurn <= 0 ? 'text-emerald-600' : 'text-red-600'
                            }`}
                        >
                            {fmtMoney(res.netBurn)} ر.س / شهر
                        </span>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="الرصيد النقدي المتاح حالياً (الكاش — ر.س)">
                    <ToolInput type="number" min={0} value={cash} onChange={(e) => setCash(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="المصاريف التشغيلية الشهرية (ر.س)">
                        <ToolInput type="number" min={0} value={expenses} onChange={(e) => setExpenses(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الإيرادات الشهرية المتكررة MRR (ر.س)">
                        <ToolInput type="number" min={0} value={mrr} onChange={(e) => setMrr(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 10. Dual-Mode Savings Planner (savings)
// ------------------------------------------------------------------
function SavingsCalc() {
    const [tab, setTab] = useState<'goal' | 'future'>('goal');
    const [goal, setGoal] = useState('100000');
    const [current, setCurrent] = useState('15000');
    const [monthly, setMonthly] = useState('2500');
    const [years, setYears] = useState('5');

    const goalRes = useMemo(() => {
        try {
            return {
                valid: true as const,
                ...calculateSavings({
                    goal: parseFloat(goal) || 0,
                    current: parseFloat(current) || 0,
                    monthly: parseFloat(monthly) || 0,
                }),
            };
        } catch (err) {
            return { valid: false as const, error: err instanceof Error ? err.message : 'قيم غير صالحة' };
        }
    }, [goal, current, monthly]);

    const futureTotal = useMemo(() => {
        const c = Math.max(0, parseFloat(current) || 0);
        const m = Math.max(0, parseFloat(monthly) || 0);
        const y = Math.max(0, parseFloat(years) || 0);
        return {
            contributions: m * 12 * y,
            total: c + m * 12 * y,
        };
    }, [current, monthly, years]);

    const progressPct = useMemo(() => {
        const g = parseFloat(goal) || 0;
        const c = Math.max(0, parseFloat(current) || 0);
        if (g <= 0) return 0;
        return Math.min(100, Math.round((c / g) * 100));
    }, [goal, current]);

    return (
        <ToolShell
            results={
                tab === 'goal' ? (
                    goalRes.valid ? (
                        <div className="space-y-4 text-center">
                            <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 space-y-2">
                                <div className="text-xs font-bold text-text-muted">المدة اللازمة لتحقيق الهدف</div>
                                <div className="text-3xl font-black text-brand-primary">{goalRes.time}</div>
                                {goalRes.raw.months > 0 && (
                                    <div className="text-xs font-bold text-text-muted">
                                        ({Math.floor(goalRes.raw.months / 12)} سنة و {goalRes.raw.months % 12} شهر)
                                    </div>
                                )}
                                <div className="h-2.5 rounded-full bg-surface-glass overflow-hidden border border-border-subtle mt-2">
                                    <div style={{ width: `${progressPct}%` }} className="h-full bg-emerald-600" />
                                </div>
                                <div className="text-[11px] font-bold text-text-muted">منجز حالياً: {progressPct}%</div>
                            </div>
                        </div>
                    ) : (
                        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                            {goalRes.error}
                        </div>
                    )
                ) : (
                    <div className="space-y-3 text-center">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30">
                            <div className="text-xs font-bold text-text-muted">إجمالي المدخرات بعد {years} سنوات</div>
                            <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                                {fmtMoney(futureTotal.total)} ر.س
                            </div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle text-xs flex justify-between">
                            <span className="text-text-muted">إجمالي الإيداعات الشهرية</span>
                            <span className="font-mono font-bold text-emerald-600">{fmtMoney(futureTotal.contributions)} ر.س</span>
                        </div>
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setTab('goal')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            tab === 'goal' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        المدة للوصول للهدف
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('future')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            tab === 'future' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        الرصيد المستقبلي
                    </button>
                </div>

                {tab === 'goal' && (
                    <ToolInputRow label="المبلغ المستهدف (ر.س)">
                        <ToolInput type="number" min={1} value={goal} onChange={(e) => setGoal(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="الرصيد الحالي (ر.س)">
                        <ToolInput type="number" min={0} value={current} onChange={(e) => setCurrent(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الادخار الشهري (ر.س)">
                        <ToolInput type="number" min={0} value={monthly} onChange={(e) => setMonthly(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>

                {tab === 'future' && (
                    <ToolInputRow label="المدة بالسنوات">
                        <ToolInput type="number" min={0} value={years} onChange={(e) => setYears(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 11. Subscription Manager (finance-subs — localStorage persisted)
// ------------------------------------------------------------------
interface SubItem {
    id: string;
    name: string;
    price: number;
    cycle: 'monthly' | 'yearly';
}

const SUBS_KEY = 'ri88_subscriptions_v1';
const DEFAULT_SUBS: SubItem[] = [
    { id: '1', name: 'باقة الجوال والإنترنت', price: 180, cycle: 'monthly' },
    { id: '2', name: 'تخزين سحابي', price: 36, cycle: 'monthly' },
];

function parseStoredSubs(raw: string): SubItem[] | null {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return null;
        if (parsed.length === 0) return [];
        const validItems: SubItem[] = [];
        for (const item of parsed) {
            if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
            const rec = item as Record<string, unknown>;
            const id = typeof rec.id === 'string' && rec.id.trim().length > 0 ? rec.id : null;
            const itemName = typeof rec.name === 'string' && rec.name.trim().length > 0 ? rec.name.trim() : null;
            const itemPrice =
                typeof rec.price === 'number' && Number.isFinite(rec.price) && rec.price >= 0 ? rec.price : null;
            const itemCycle = rec.cycle === 'monthly' || rec.cycle === 'yearly' ? rec.cycle : null;
            if (id && itemName && itemPrice !== null && itemCycle) {
                validItems.push({ id, name: itemName, price: itemPrice, cycle: itemCycle });
            }
        }
        return validItems.length > 0 ? validItems : null;
    } catch {
        return null;
    }
}

function SubscriptionCalc() {
    const [subs, setSubs] = useState<SubItem[]>(DEFAULT_SUBS);
    const [hydrated, setHydrated] = useState(false);
    const [name, setName] = useState('');
    const [price, setPrice] = useState('');
    const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly');

    useEffect(() => {
        try {
            const raw = localStorage.getItem(SUBS_KEY);
            if (raw) {
                const validated = parseStoredSubs(raw);
                if (validated !== null) setSubs(validated);
            }
        } catch {
            // Default
        }
        setHydrated(true);
    }, []);

    useEffect(() => {
        if (!hydrated) return;
        try {
            localStorage.setItem(SUBS_KEY, JSON.stringify(subs));
        } catch {
            // Ignore
        }
    }, [subs, hydrated]);

    const addSub = () => {
        const p = parseFloat(price);
        if (!name.trim() || !Number.isFinite(p) || p <= 0) {
            toast.error('يرجى إدخال اسم الاشتراك وسعر أكبر من صفر');
            return;
        }
        setSubs((prev) => [...prev, { id: String(Date.now()), name: name.trim(), price: p, cycle }]);
        setName('');
        setPrice('');
    };

    const monthlyTotal = subs.reduce((sum, s) => sum + (s.cycle === 'monthly' ? s.price : s.price / 12), 0);
    const yearlyTotal = monthlyTotal * 12;

    return (
        <ToolShell
            results={
                <div className="space-y-3 text-center">
                    <div className="p-4 rounded-2xl bg-surface-base border border-brand-primary/30">
                        <div className="text-xs font-bold text-text-muted">المتوسط الشهري للاشتراكات</div>
                        <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                            {fmtMoney(monthlyTotal)} ر.س
                        </div>
                    </div>
                    <div className="p-4 rounded-xl bg-surface-base border border-border-subtle">
                        <div className="text-xs font-bold text-text-muted">الإجمالي السنوي</div>
                        <div className="text-xl font-black font-mono text-text-primary mt-0.5">
                            {fmtMoney(yearlyTotal)} ر.س / سنة
                        </div>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-5">
                        <ToolInput
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && addSub()}
                            placeholder="اسم الاشتراك (مثال: شاهد / نتفلكس)"
                        />
                    </div>
                    <div className="sm:col-span-3">
                        <ToolInput
                            type="number"
                            min={0}
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && addSub()}
                            placeholder="السعر"
                            dir="ltr"
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <ToolSelect
                            value={cycle}
                            onChange={(e) => setCycle(e.target.value as 'monthly' | 'yearly')}
                            title="دورة الدفع"
                        >
                            <option value="monthly">شهري</option>
                            <option value="yearly">سنوي</option>
                        </ToolSelect>
                    </div>
                    <div className="sm:col-span-2">
                        <ToolButton type="button" onClick={addSub} className="w-full h-11 sm:h-12">
                            <Plus className="w-4 h-4" />
                        </ToolButton>
                    </div>
                </div>

                <div className="space-y-2">
                    {subs.map((s) => (
                        <div
                            key={s.id}
                            className="p-3 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between text-xs"
                        >
                            <div>
                                <div className="font-bold text-text-primary">{s.name}</div>
                                <div className="text-text-muted">{s.cycle === 'monthly' ? 'دفع شهري' : 'دفع سنوي'}</div>
                            </div>
                            <div className="flex items-center gap-3">
                                <span className="font-mono font-bold text-brand-primary">{fmtMoney(s.price)} ر.س</span>
                                <button
                                    type="button"
                                    onClick={() => setSubs((prev) => prev.filter((item) => item.id !== s.id))}
                                    title="حذف"
                                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 cursor-pointer"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {subs.length > 0 && (
                    <ToolButton
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setSubs(DEFAULT_SUBS)}
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>إعادة للافتراضي</span>
                    </ToolButton>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 12. Budget 50/30/20 (finance-budget)
// ------------------------------------------------------------------
function BudgetCalc() {
    const [income, setIncome] = useState('12000');
    const [needsPct, setNeedsPct] = useState('50');
    const [wantsPct, setWantsPct] = useState('30');
    const [savePct, setSavePct] = useState('20');

    const inc = Math.max(0, parseFloat(income) || 0);
    const n = Math.max(0, parseFloat(needsPct) || 0);
    const w = Math.max(0, parseFloat(wantsPct) || 0);
    const s = Math.max(0, parseFloat(savePct) || 0);
    const sumPct = n + w + s;

    return (
        <ToolShell
            results={
                <div className="space-y-3">
                    {sumPct !== 100 && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                            مجموع النسب حالياً {sumPct}% (يفضل أن يساوي 100%).
                        </div>
                    )}
                    {[
                        { label: `الاحتياجات الأساسية (${n}%)`, val: (inc * n) / 100, color: 'text-brand-primary' },
                        { label: `الرغبات والترفيه (${w}%)`, val: (inc * w) / 100, color: 'text-amber-600' },
                        { label: `الادخار والاستثمار (${s}%)`, val: (inc * s) / 100, color: 'text-emerald-600' },
                    ].map((row) => (
                        <div
                            key={row.label}
                            className="p-3.5 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between"
                        >
                            <span className="text-xs font-bold text-text-muted">{row.label}</span>
                            <span className={`font-mono font-black text-base ${row.color}`}>
                                {fmtMoney(row.val)} ر.س
                            </span>
                        </div>
                    ))}
                </div>
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="الدخل الشهري الصافي (ر.س)">
                    <ToolInput type="number" min={0} value={income} onChange={(e) => setIncome(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <div className="grid grid-cols-3 gap-2.5">
                    <ToolInputRow label="الاحتياجات %">
                        <ToolInput type="number" min={0} max={100} value={needsPct} onChange={(e) => setNeedsPct(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الرغبات %">
                        <ToolInput type="number" min={0} max={100} value={wantsPct} onChange={(e) => setWantsPct(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الادخار %">
                        <ToolInput type="number" min={0} max={100} value={savePct} onChange={(e) => setSavePct(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 13. Freelance Quote (finance-freelance)
// ------------------------------------------------------------------
function FreelanceQuote() {
    const [hours, setHours] = useState('25');
    const [hourlyRate, setHourlyRate] = useState('150');
    const [expenses, setExpenses] = useState('300');
    const [includeVat, setIncludeVat] = useState(true);

    const h = Math.max(0, parseFloat(hours) || 0);
    const r = Math.max(0, parseFloat(hourlyRate) || 0);
    const ex = Math.max(0, parseFloat(expenses) || 0);
    const subtotal = h * r + ex;
    const vat = includeVat ? subtotal * 0.15 : 0;
    const total = subtotal + vat;

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                        <div className="text-xs font-bold text-text-muted">إجمالي عرض السعر المقترح</div>
                        <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                            {fmtMoney(total)} ر.س
                        </div>
                    </div>
                    <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">تكلفة الساعات ({h} × {r})</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(h * r)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">مصاريف وأدوات</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(ex)} ر.س</span>
                        </div>
                        {includeVat && (
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">ضريبة القيمة المضافة (15%)</span>
                                <span className="font-mono font-bold text-emerald-600">{fmtMoney(vat)} ر.س</span>
                            </div>
                        )}
                    </div>
                    <ToolButton
                        type="button"
                        size="sm"
                        onClick={() =>
                            copySummary(
                                `عرض سعر: ${h} ساعة عمل بسعر ${r} ر.س/ساعة + مصاريف ${ex} ر.س${includeVat ? ` + ضريبة 15% (${fmtMoney(vat)} ر.س)` : ''} = الإجمالي ${fmtMoney(total)} ر.س`,
                                'تم نسخ عرض السعر'
                            )
                        }
                        className="w-full"
                    >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ عرض السعر</span>
                    </ToolButton>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <ToolInputRow label="عدد الساعات المقدّرة">
                        <ToolInput type="number" min={0} value={hours} onChange={(e) => setHours(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="سعر الساعة (ر.س)">
                        <ToolInput type="number" min={0} value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="مصاريف إضافية (ر.س)">
                        <ToolInput type="number" min={0} value={expenses} onChange={(e) => setExpenses(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
                <ToolCheckbox
                    label="إضافة ضريبة القيمة المضافة (15%)"
                    checked={includeVat}
                    onChange={setIncludeVat}
                />
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 14. ROI Calculator (finance-roi)
// ------------------------------------------------------------------
function ROICalc() {
    const [invested, setInvested] = useState('50000');
    const [returned, setReturned] = useState('72000');
    const [years, setYears] = useState('2');

    const inv = parseFloat(invested);
    const ret = parseFloat(returned);
    const y = parseFloat(years);
    const valid =
        Number.isFinite(inv) &&
        Number.isFinite(ret) &&
        inv > 0 &&
        ret >= 0;
    const profit = valid ? ret - inv : 0;
    const rawRoi = valid ? (profit / inv) * 100 : 0;
    const roi = Number.isFinite(rawRoi) ? rawRoi : 0;
    const rawAnnualized =
        valid && ret > 0 && Number.isFinite(y) && y > 0
            ? (Math.pow(ret / inv, 1 / y) - 1) * 100
            : null;
    const annualizedOverflow = rawAnnualized !== null && !Number.isFinite(rawAnnualized);
    const annualized = rawAnnualized !== null && Number.isFinite(rawAnnualized) ? rawAnnualized : null;

    return (
        <ToolShell
            results={
                valid && Number.isFinite(rawRoi) && Number.isFinite(profit) ? (
                    <div className="space-y-3 text-center">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30">
                            <div className="text-xs font-bold text-text-muted">العائد على الاستثمار (ROI)</div>
                            <div className={`text-4xl font-black font-mono mt-1 ${roi >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {roi >= 0 ? '+' : ''}
                                {roi.toFixed(2)}%
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">صافي الربح / الخسارة</div>
                                <div className="font-mono font-black text-text-primary text-base mt-0.5">
                                    {fmtMoney(profit)} ر.س
                                </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">العائد السنوي المركب</div>
                                <div className="font-mono font-black text-brand-primary text-base mt-0.5">
                                    {annualized !== null
                                        ? `${annualized.toFixed(2)}%`
                                        : annualizedOverflow
                                          ? 'خارج النطاق'
                                          : '—'}
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        يرجى إدخال مبلغ استثمار أكبر من صفر.
                    </div>
                )
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <ToolInputRow label="المبلغ المستثمر (ر.س)">
                    <ToolInput type="number" min={0} value={invested} onChange={(e) => setInvested(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="القيمة المستردة (ر.س)">
                    <ToolInput type="number" min={0} value={returned} onChange={(e) => setReturned(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="المدة بالسنوات (اختياري)">
                    <ToolInput type="number" min={0} step="0.5" value={years} onChange={(e) => setYears(e.target.value)} dir="ltr" />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 15. Discount Calculator (fin-discount)
// ------------------------------------------------------------------
function DiscountCalc() {
    const [price, setPrice] = useState('500');
    const [discount1, setDiscount1] = useState('20');
    const [discount2, setDiscount2] = useState('0');
    const [addVat, setAddVat] = useState(false);

    const p = Math.max(0, parseFloat(price) || 0);
    const d1 = Math.min(100, Math.max(0, parseFloat(discount1) || 0));
    const d2 = Math.min(100, Math.max(0, parseFloat(discount2) || 0));
    const after1 = p * (1 - d1 / 100);
    const after2 = after1 * (1 - d2 / 100);
    const saved = p - after2;
    const vatAmt = addVat ? after2 * 0.15 : 0;
    const finalPrice = after2 + vatAmt;

    return (
        <ToolShell
            results={
                <div className="space-y-3 text-center">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30">
                        <div className="text-xs font-bold text-text-muted">السعر النهائي بعد الخصم</div>
                        <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                            {fmtMoney(finalPrice)} ر.س
                        </div>
                    </div>
                    <div className="p-3 rounded-xl bg-surface-base border border-border-subtle flex justify-between text-xs">
                        <span className="text-text-muted">إجمالي التوفير</span>
                        <span className="font-mono font-bold text-emerald-600">{fmtMoney(saved)} ر.س</span>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <ToolInputRow label="السعر الأصلي (ر.س)">
                        <ToolInput type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="نسبة الخصم الأولى (%)">
                        <ToolInput type="number" min={0} max={100} value={discount1} onChange={(e) => setDiscount1(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="خصم إضافي ثانٍ (% — اختياري)">
                        <ToolInput type="number" min={0} max={100} value={discount2} onChange={(e) => setDiscount2(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
                <ToolCheckbox label="إضافة ضريبة 15% على السعر بعد الخصم" checked={addVat} onChange={setAddVat} />
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 16. Break-Even Point (finance-breakeven)
// ------------------------------------------------------------------
function BreakEvenCalc() {
    const [fixedCost, setFixedCost] = useState('30000');
    const [price, setPrice] = useState('120');
    const [varCost, setVarCost] = useState('45');

    const fc = Math.max(0, parseFloat(fixedCost) || 0);
    const p = Math.max(0, parseFloat(price) || 0);
    const vc = Math.max(0, parseFloat(varCost) || 0);
    const marginPerUnit = p - vc;
    const valid = marginPerUnit > 0;
    const units = valid ? Math.ceil(fc / marginPerUnit) : 0;
    const revenue = units * p;
    const marginRatio = p > 0 ? (marginPerUnit / p) * 100 : 0;

    return (
        <ToolShell
            results={
                valid ? (
                    <div className="space-y-3 text-center">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30">
                            <div className="text-xs font-bold text-text-muted">نقطة التعادل بالوحدات</div>
                            <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                                {units.toLocaleString()} وحدة
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">مبيعات التعادل</div>
                                <div className="font-mono font-bold text-text-primary mt-0.5">{fmtMoney(revenue)} ر.س</div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">هامش المساهمة للوحدة</div>
                                <div className="font-mono font-bold text-emerald-600 mt-0.5">
                                    {fmtMoney(marginPerUnit)} ({marginRatio.toFixed(1)}%)
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-xs font-bold">
                        سعر البيع للوحدة يجب أن يكون أكبر من التكلفة المتغيرة للوحدة.
                    </div>
                )
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <ToolInputRow label="التكاليف الثابتة الشهرية (ر.س)">
                    <ToolInput type="number" min={0} value={fixedCost} onChange={(e) => setFixedCost(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="سعر بيع الوحدة (ر.س)">
                    <ToolInput type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="التكلفة المتغيرة للوحدة (ر.س)">
                    <ToolInput type="number" min={0} value={varCost} onChange={(e) => setVarCost(e.target.value)} dir="ltr" />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 17. Commission Calculator (fin-comm)
// ------------------------------------------------------------------
function CommissionCalc() {
    const [sales, setSales] = useState('50000');
    const [rate, setRate] = useState('5');

    const s = Math.max(0, parseFloat(sales) || 0);
    const r = Math.min(100, Math.max(0, parseFloat(rate) || 0));
    const comm = (s * r) / 100;
    const net = s - comm;

    return (
        <ToolShell
            results={
                <div className="space-y-3 text-center">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30">
                        <div className="text-xs font-bold text-text-muted">مبلغ العمولة المستحق</div>
                        <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                            {fmtMoney(comm)} ر.س
                        </div>
                    </div>
                    <div className="p-3 rounded-xl bg-surface-base border border-border-subtle flex justify-between text-xs">
                        <span className="text-text-muted">الصافي بعد العمولة</span>
                        <span className="font-mono font-bold text-text-primary">{fmtMoney(net)} ر.س</span>
                    </div>
                </div>
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToolInputRow label="إجمالي المبيعات (ر.س)">
                    <ToolInput type="number" min={0} value={sales} onChange={(e) => setSales(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <ToolInputRow label="نسبة العمولة (%)">
                    <ToolInput type="number" min={0} max={100} step="0.25" value={rate} onChange={(e) => setRate(e.target.value)} dir="ltr" />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 18. Salary to Hourly Converter (fin-salary-hour)
// ------------------------------------------------------------------
function SalaryToHourly() {
    const [monthlySalary, setMonthlySalary] = useState('10000');
    const [workDaysPerWeek, setWorkDaysPerWeek] = useState<'5' | '6'>('5');
    const [hoursPerDay, setHoursPerDay] = useState('8');

    const sal = Math.max(0, parseFloat(monthlySalary) || 0);
    const daysW = Number(workDaysPerWeek);
    const hrsD = Math.max(1, parseFloat(hoursPerDay) || 8);
    const annual = sal * 12;
    const weekly = annual / 52;
    const daily = weekly / daysW;
    const hourly = daily / hrsD;

    return (
        <ToolShell
            results={
                <div className="space-y-3">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                        <div className="text-xs font-bold text-text-muted">قيمة ساعة عملك</div>
                        <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                            {fmtMoney(hourly)} ر.س / ساعة
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">يومي</div>
                            <div className="font-mono font-bold text-text-primary mt-0.5">{fmtMoney(daily)}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">أسبوعي</div>
                            <div className="font-mono font-bold text-text-primary mt-0.5">{fmtMoney(weekly)}</div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">سنوي</div>
                            <div className="font-mono font-bold text-emerald-600 mt-0.5">{fmtMoney(annual)}</div>
                        </div>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="الراتب الشهري (ر.س)">
                    <ToolInput type="number" min={0} value={monthlySalary} onChange={(e) => setMonthlySalary(e.target.value)} dir="ltr" />
                </ToolInputRow>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="أيام العمل بالأسبوع">
                        <ToolSelect
                            value={workDaysPerWeek}
                            onChange={(e) => setWorkDaysPerWeek(e.target.value as '5' | '6')}
                            title="أيام العمل"
                        >
                            <option value="5">5 أيام (الأحد – الخميس)</option>
                            <option value="6">6 أيام (قطاع خاص)</option>
                        </ToolSelect>
                    </ToolInputRow>
                    <ToolInputRow label="ساعات العمل اليومية">
                        <ToolInput type="number" min={1} max={16} value={hoursPerDay} onChange={(e) => setHoursPerDay(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 19. Offer Comparison (fin-compare-offers)
// ------------------------------------------------------------------
function OfferComparison() {
    const [priceA, setPriceA] = useState('120');
    const [qtyA, setQtyA] = useState('2');
    const [discA, setDiscA] = useState('10');

    const [priceB, setPriceB] = useState('170');
    const [qtyB, setQtyB] = useState('3');
    const [discB, setDiscB] = useState('5');

    const res = useMemo(() => {
        const pA = parseFloat(priceA);
        const qA = Math.max(1, parseFloat(qtyA) || 1);
        const dA = Math.min(100, Math.max(0, parseFloat(discA) || 0));

        const pB = parseFloat(priceB);
        const qB = Math.max(1, parseFloat(qtyB) || 1);
        const dB = Math.min(100, Math.max(0, parseFloat(discB) || 0));

        if (!Number.isFinite(pA) || !Number.isFinite(pB) || pA <= 0 || pB <= 0) {
            return null;
        }

        const netA = pA * (1 - dA / 100);
        const netB = pB * (1 - dB / 100);
        const unitA = netA / qA;
        const unitB = netB / qB;

        const winner = Math.abs(unitA - unitB) < 0.005 ? 'tie' : unitA < unitB ? 'A' : 'B';
        const diffUnit = Math.abs(unitA - unitB);
        const savePct = Math.max(unitA, unitB) > 0 ? (diffUnit / Math.max(unitA, unitB)) * 100 : 0;

        return { netA, netB, unitA, unitB, winner, diffUnit, savePct };
    }, [priceA, qtyA, discA, priceB, qtyB, discB]);

    return (
        <ToolShell
            results={
                res ? (
                    <div className="space-y-3 text-center">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 space-y-1">
                            <div className="text-xs font-bold text-text-muted">العرض الأوفر للوحدة</div>
                            <div className="text-2xl font-black text-emerald-600">
                                {res.winner === 'tie'
                                    ? 'العرضان متعادلان تماماً'
                                    : res.winner === 'A'
                                      ? 'العرض الأول أوفر!'
                                      : 'العرض الثاني أوفر!'}
                            </div>
                            {res.winner !== 'tie' && (
                                <div className="text-xs font-bold text-text-primary">
                                    يوفر {fmtMoney(res.diffUnit)} ر.س لكل وحدة ({res.savePct.toFixed(1)}%)
                                </div>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">سعر الوحدة (الأول)</div>
                                <div className="font-mono font-bold text-text-primary mt-0.5">{fmtMoney(res.unitA)} ر.س</div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">سعر الوحدة (الثاني)</div>
                                <div className="font-mono font-bold text-text-primary mt-0.5">{fmtMoney(res.unitB)} ر.س</div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        أدخل سعر العرض الأول والثاني بقيم أكبر من صفر للمقارنة.
                    </div>
                )
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="text-xs font-black text-brand-primary">العرض الأول</div>
                    <ToolInputRow label="السعر الإجمالي (ر.س)">
                        <ToolInput type="number" min={0} value={priceA} onChange={(e) => setPriceA(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الكمية / العدد">
                        <ToolInput type="number" min={1} value={qtyA} onChange={(e) => setQtyA(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الخصم (%)">
                        <ToolInput type="number" min={0} max={100} value={discA} onChange={(e) => setDiscA(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>

                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="text-xs font-black text-brand-primary">العرض الثاني</div>
                    <ToolInputRow label="السعر الإجمالي (ر.س)">
                        <ToolInput type="number" min={0} value={priceB} onChange={(e) => setPriceB(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الكمية / العدد">
                        <ToolInput type="number" min={1} value={qtyB} onChange={(e) => setQtyB(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الخصم (%)">
                        <ToolInput type="number" min={0} max={100} value={discB} onChange={(e) => setDiscB(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 20. Trip Fuel Cost Calculator (fin-trip-cost)
// ------------------------------------------------------------------
function TripCostCalc() {
    const [distanceKm, setDistanceKm] = useState('400');
    const [consumptionPer100, setConsumptionPer100] = useState('8.5');
    const [fuelPrice, setFuelPrice] = useState('2.18');
    const [roundTrip, setRoundTrip] = useState(false);

    const d = Math.max(0, parseFloat(distanceKm) || 0) * (roundTrip ? 2 : 1);
    const c = Math.max(0, parseFloat(consumptionPer100) || 0);
    const p = Math.max(0, parseFloat(fuelPrice) || 0);
    const liters = (d / 100) * c;
    const cost = liters * p;

    return (
        <ToolShell
            results={
                <div className="space-y-3 text-center">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30">
                        <div className="text-xs font-bold text-text-muted">التكلفة التقديرية للوقود</div>
                        <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                            {fmtMoney(cost)} ر.س
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">المسافة الإجمالية</div>
                            <div className="font-mono font-bold text-text-primary mt-0.5">{d.toLocaleString()} كم</div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">الكمية المطلوبة</div>
                            <div className="font-mono font-bold text-emerald-600 mt-0.5">{liters.toFixed(1)} لتر</div>
                        </div>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <ToolInputRow label="المسافة (كم)">
                        <ToolInput type="number" min={0} value={distanceKm} onChange={(e) => setDistanceKm(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الاستهلاك (لتر / 100 كم)">
                        <ToolInput type="number" min={0} step="0.1" value={consumptionPer100} onChange={(e) => setConsumptionPer100(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="سعر اللتر (ر.س)">
                        <ToolInput type="number" min={0} step="0.01" value={fuelPrice} onChange={(e) => setFuelPrice(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>

                <div className="flex flex-wrap gap-2">
                    {[
                        { label: 'بنزين 91 (2.18)', val: '2.18' },
                        { label: 'بنزين 95 (2.33)', val: '2.33' },
                        { label: 'ديزل (1.15)', val: '1.15' },
                    ].map((chip) => (
                        <button
                            key={chip.label}
                            type="button"
                            onClick={() => setFuelPrice(chip.val)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                fuelPrice === chip.val
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-base text-text-muted border-border-subtle'
                            }`}
                        >
                            {chip.label}
                        </button>
                    ))}
                </div>

                <ToolCheckbox label="حساب رحلة ذهاب وعودة (×2)" checked={roundTrip} onChange={setRoundTrip} />
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 21. Saudi Mortgage Affordability (saudi-mortgage)
// ------------------------------------------------------------------
function MortgageAffordability() {
    const [salary, setSalary] = useState('15000');
    const [obligations, setObligations] = useState('1500');
    const [years, setYears] = useState('25');
    const [profitRate, setProfitRate] = useState('4.5');
    const [dbrLimit, setDbrLimit] = useState('65');
    const [downPaymentPct, setDownPaymentPct] = useState<'10' | '30'>('10');

    const res = useMemo(() => {
        const sal = Math.max(0, parseFloat(salary) || 0);
        const ob = Math.max(0, parseFloat(obligations) || 0);
        const y = Math.min(30, Math.max(1, parseFloat(years) || 20));
        const rAnnual = Math.max(0, parseFloat(profitRate) || 0);
        const dbr = Math.min(65, Math.max(1, parseFloat(dbrLimit) || 55));

        const maxMonthlyPmt = Math.max(0, (sal * dbr) / 100 - ob);
        const n = y * 12;
        const r = rAnnual / 100 / 12;

        const maxLoan =
            maxMonthlyPmt <= 0
                ? 0
                : r === 0
                  ? maxMonthlyPmt * n
                  : maxMonthlyPmt * ((1 - Math.pow(1 + r, -n)) / r);

        const dpRatio = Number(downPaymentPct) / 100;
        const maxPropertyPrice = dpRatio < 1 ? maxLoan / (1 - dpRatio) : maxLoan;
        const downPaymentAmount = maxPropertyPrice - maxLoan;

        return { maxMonthlyPmt, maxLoan, maxPropertyPrice, downPaymentAmount };
    }, [salary, obligations, years, profitRate, dbrLimit, downPaymentPct]);

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1">
                        <div className="text-xs font-bold text-text-muted">أقصى تمويل عقاري متوقع</div>
                        <div className="text-3xl font-black font-mono text-brand-primary">
                            {fmtMoney(res.maxLoan)} ر.س
                        </div>
                    </div>

                    <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">أقصى قسط شهري متاح</span>
                            <span className="font-mono font-bold text-text-primary">{fmtMoney(res.maxMonthlyPmt)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">الدفعة المقدمة ({downPaymentPct}%)</span>
                            <span className="font-mono font-bold text-amber-600">{fmtMoney(res.downPaymentAmount)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="font-bold text-text-primary">سعر العقار التقديري الأقصى</span>
                            <span className="font-mono font-black text-emerald-600">
                                {fmtMoney(res.maxPropertyPrice)} ر.س
                            </span>
                        </div>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="الراتب الشهري (ر.س)">
                        <ToolInput type="number" min={0} value={salary} onChange={(e) => setSalary(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الالتزامات الشهرية الحالية (ر.س)">
                        <ToolInput type="number" min={0} value={obligations} onChange={(e) => setObligations(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="مدة التمويل (1–30 سنة)">
                        <ToolInput type="number" min={1} max={30} value={years} onChange={(e) => setYears(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="هامش الربح السنوي (%)">
                        <ToolInput type="number" min={0} step="0.1" value={profitRate} onChange={(e) => setProfitRate(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>

                <ToolInputRow label="نسبة الاستقطاع القصوى (DBR — ضوابط ساما)">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setDbrLimit('55')}
                            className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                dbrLimit === '55'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-base text-text-muted border-border-subtle'
                            }`}
                        >
                            55% (غير مدعوم)
                        </button>
                        <button
                            type="button"
                            onClick={() => setDbrLimit('65')}
                            className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                dbrLimit === '65'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-base text-text-muted border-border-subtle'
                            }`}
                        >
                            65% (مدعوم — سكني)
                        </button>
                    </div>
                </ToolInputRow>

                <ToolInputRow label="الدفعة المقدمة المطلوبة">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setDownPaymentPct('10')}
                            className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                downPaymentPct === '10'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-base text-text-muted border-border-subtle'
                            }`}
                        >
                            10% (المسكن الأول)
                        </button>
                        <button
                            type="button"
                            onClick={() => setDownPaymentPct('30')}
                            className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                downPaymentPct === '30'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-base text-text-muted border-border-subtle'
                            }`}
                        >
                            30% (مسكن ثانٍ)
                        </button>
                    </div>
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// Router Switch (All 21 Surviving Finance Slugs Explicitly Routed)
// ------------------------------------------------------------------
export default function FinanceTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'vat-calc':
            return <VatCalc />;
        case 'zakat':
            return <ZakatCalc />;
        case 'fin-gold-zakat':
            return <GoldZakatCalc />;
        case 'finance-stock-zakat':
            return <StockMarketZakat />;
        case 'loan-calc':
            return <LoanCalculator />;
        case 'net-salary':
            return <NetSalary />;
        case 'saudi-mortgage':
            return <MortgageAffordability />;
        case 'savings':
            return <SavingsCalc />;
        case 'finance-budget':
            return <BudgetCalc />;
        case 'finance-compound':
            return <CompoundCalc />;
        case 'finance-freelance':
            return <FreelanceQuote />;
        case 'finance-subs':
            return <SubscriptionCalc />;
        case 'finance-roi':
            return <ROICalc />;
        case 'fin-discount':
            return <DiscountCalc />;
        case 'finance-breakeven':
            return <BreakEvenCalc />;
        case 'finance-runway':
            return <RunwayCalc />;
        case 'fin-comm':
            return <CommissionCalc />;
        case 'fin-salary-hour':
            return <SalaryToHourly />;
        case 'fin-fire':
            return <FireCalc />;
        case 'fin-compare-offers':
            return <OfferComparison />;
        case 'fin-trip-cost':
            return <TripCostCalc />;
        default:
            return null;
    }
}
