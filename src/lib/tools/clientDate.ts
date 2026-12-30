'use client';

import { useSyncExternalStore } from 'react';
import { formatIsoDateLocal } from './hijri';

export const DEFAULT_SSR_DATE_ISO = '2027-01-01';
export const DEFAULT_SSR_TIMESTAMP_LOCAL = '2027-01-01T12:00';

const emptySubscribe = () => () => {};

let cachedClientNowDate: Date | null = null;
let cachedClientTodayIso: string | null = null;
let cachedClientTimestampLocal: string | null = null;

function getClientNowDateSnapshot(): Date {
    if (!cachedClientNowDate) {
        cachedClientNowDate = new Date();
    }
    return cachedClientNowDate;
}

function getClientTodayIsoSnapshot(): string {
    if (!cachedClientTodayIso) {
        cachedClientTodayIso = formatIsoDateLocal(getClientNowDateSnapshot());
    }
    return cachedClientTodayIso;
}

function getClientTimestampLocalSnapshot(): string {
    if (!cachedClientTimestampLocal) {
        const now = getClientNowDateSnapshot();
        const pad = (n: number) => String(n).padStart(2, '0');
        cachedClientTimestampLocal = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    }
    return cachedClientTimestampLocal;
}

export function useClientTodayIso(ssrFallback: string = DEFAULT_SSR_DATE_ISO): string {
    return useSyncExternalStore(emptySubscribe, getClientTodayIsoSnapshot, () => ssrFallback);
}

export function useClientTimestampLocal(ssrFallback: string = DEFAULT_SSR_TIMESTAMP_LOCAL): string {
    return useSyncExternalStore(emptySubscribe, getClientTimestampLocalSnapshot, () => ssrFallback);
}

export function useClientNowDate(): Date | null {
    return useSyncExternalStore(emptySubscribe, getClientNowDateSnapshot, () => null);
}

function isGregorianLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInCalendarMonth(year: number, month: number): number {
    switch (month) {
        case 1:
        case 3:
        case 5:
        case 7:
        case 8:
        case 10:
        case 12:
            return 31;
        case 4:
        case 6:
        case 9:
        case 11:
            return 30;
        case 2:
            return isGregorianLeapYear(year) ? 29 : 28;
        default:
            return 0;
    }
}

export function shiftIsoYears(iso: string, deltaYears: number): string {
    if (!Number.isInteger(deltaYears)) return iso;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!match) return iso;
    const sourceYear = Number(match[1]);
    const month = Number(match[2]);
    const sourceDay = Number(match[3]);
    if (sourceYear < 1 || sourceYear > 9999) return iso;
    if (month < 1 || month > 12) return iso;
    const maxSourceDay = daysInCalendarMonth(sourceYear, month);
    if (sourceDay < 1 || sourceDay > maxSourceDay) return iso;
    const targetYear = sourceYear + deltaYears;
    if (targetYear < 1 || targetYear > 9999) return iso;
    const day = Math.min(sourceDay, daysInCalendarMonth(targetYear, month));
    return `${String(targetYear).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
