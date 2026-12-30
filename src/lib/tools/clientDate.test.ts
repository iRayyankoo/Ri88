/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import {
    DEFAULT_SSR_DATE_ISO,
    DEFAULT_SSR_TIMESTAMP_LOCAL,
    shiftIsoYears,
    useClientNowDate,
    useClientTimestampLocal,
    useClientTodayIso,
} from './clientDate';

function DateHookProbe({ fallbackIso, fallbackTs }: { fallbackIso?: string; fallbackTs?: string }) {
    const todayIso = useClientTodayIso(fallbackIso);
    const tsLocal = useClientTimestampLocal(fallbackTs);
    const nowDate = useClientNowDate();
    return React.createElement(
        'div',
        null,
        React.createElement('span', { 'data-testid': 'today' }, todayIso),
        React.createElement('span', { 'data-testid': 'ts' }, tsLocal),
        React.createElement('span', { 'data-testid': 'now' }, nowDate ? String(nowDate.getFullYear()) : 'null')
    );
}

describe('clientDate helpers & hooks', () => {
    it('exports deterministic 2027 SSR defaults', () => {
        expect(DEFAULT_SSR_DATE_ISO).toBe('2027-01-01');
        expect(DEFAULT_SSR_TIMESTAMP_LOCAL).toBe('2027-01-01T12:00');
    });

    it('shifts ISO years cleanly including leap-year Feb 29 clamping', () => {
        expect(shiftIsoYears('2027-05-15', -3)).toBe('2024-05-15');
        expect(shiftIsoYears('2027-05-15', 5)).toBe('2032-05-15');
        expect(shiftIsoYears('2024-02-29', 1)).toBe('2025-02-28');
        expect(shiftIsoYears('2024-02-29', 4)).toBe('2028-02-29');
        expect(shiftIsoYears('2024-02-29', -1)).toBe('2023-02-28');
        expect(shiftIsoYears('2024-02-29', 76)).toBe('2100-02-28');
        expect(shiftIsoYears('2024-02-29', -24)).toBe('2000-02-29');
        expect(shiftIsoYears('invalid-date', 2)).toBe('invalid-date');
    });

    it('rejects invalid calendar dates, non-integer deltas, and out-of-range years without corrupting ISO output', () => {
        // Malformed & invalid calendar dates
        expect(shiftIsoYears('', 1)).toBe('');
        expect(shiftIsoYears('not-a-date', 1)).toBe('not-a-date');
        expect(shiftIsoYears('2024-13-45', 1)).toBe('2024-13-45');
        expect(shiftIsoYears('2024-00-10', 1)).toBe('2024-00-10');
        expect(shiftIsoYears('2024-02-30', 1)).toBe('2024-02-30');
        expect(shiftIsoYears('2023-02-29', 1)).toBe('2023-02-29');
        expect(shiftIsoYears('2024-04-31', 1)).toBe('2024-04-31');
        expect(shiftIsoYears('2024-05-00', 1)).toBe('2024-05-00');
        expect(shiftIsoYears('0000-02-29', 1)).toBe('0000-02-29');

        // Non-finite and fractional deltas
        expect(shiftIsoYears('2024-05-10', Number.NaN)).toBe('2024-05-10');
        expect(shiftIsoYears('2024-05-10', Number.POSITIVE_INFINITY)).toBe('2024-05-10');
        expect(shiftIsoYears('2024-05-10', Number.NEGATIVE_INFINITY)).toBe('2024-05-10');
        expect(shiftIsoYears('2024-05-10', 1.5)).toBe('2024-05-10');
        expect(shiftIsoYears('2024-05-10', -0.5)).toBe('2024-05-10');

        // Out-of-range target years (< 1 or > 9999)
        expect(shiftIsoYears('2024-05-10', -3000)).toBe('2024-05-10');
        expect(shiftIsoYears('2024-02-29', -2024)).toBe('2024-02-29');
        expect(shiftIsoYears('0001-02-28', -1)).toBe('0001-02-28');
        expect(shiftIsoYears('9999-05-10', 1)).toBe('9999-05-10');

        // Low 2-digit Gregorian years (zero JS 1900-offset Date bug)
        expect(shiftIsoYears('0099-02-28', 1)).toBe('0100-02-28');
        expect(shiftIsoYears('0096-02-29', 4)).toBe('0100-02-28');
        expect(shiftIsoYears('0096-02-29', 8)).toBe('0104-02-29');
        expect(shiftIsoYears('0004-02-29', 4)).toBe('0008-02-29');
    });

    it('returns deterministic SSR fallback snapshots during server rendering', () => {
        const html = renderToString(React.createElement(DateHookProbe));
        expect(html).toContain('2027-01-01');
        expect(html).toContain('2027-01-01T12:00');
        expect(html).toContain('>null<');

        const customHtml = renderToString(
            React.createElement(DateHookProbe, {
                fallbackIso: '2028-03-10',
                fallbackTs: '2028-03-10T09:30',
            })
        );
        expect(customHtml).toContain('2028-03-10');
        expect(customHtml).toContain('2028-03-10T09:30');
    });

    it('returns valid local client date snapshots on client mount', () => {
        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);

        act(() => {
            root.render(React.createElement(DateHookProbe));
        });

        const todayText = container.querySelector('[data-testid="today"]')?.textContent ?? '';
        const tsText = container.querySelector('[data-testid="ts"]')?.textContent ?? '';
        const nowText = container.querySelector('[data-testid="now"]')?.textContent ?? '';

        expect(todayText).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(tsText).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
        expect(Number(nowText)).toBeGreaterThanOrEqual(2024);

        act(() => {
            root.unmount();
        });
        container.remove();
    });
});
