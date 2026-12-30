/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import HubStudioClient from './HubStudioClient';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { SAUDI_STUDIO_GROUPS } from '@/app/tools/saudi/studioGroups';
import {
    HUB_STUDIOS,
    getCategoryStudioHref,
    getStudioByCategory,
    getStudioByHubId,
    getStudioById,
    getStudioBySlug,
} from '@/data/studios';

function setInputValue(input: HTMLInputElement, value: string) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('HubStudioClient & studios registry', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(() => {
        act(() => {
            root.unmount();
        });
        container.remove();
    });

    it('resolves all 5 studios consistently across hub IDs, categories, and tool slugs', () => {
        expect(HUB_STUDIOS).toHaveLength(5);
        expect(getStudioById('pdf')?.href).toBe('/tools/pdf');
        expect(getStudioById('saudi')?.href).toBe('/tools/saudi');
        expect(getStudioById('images')?.href).toBe('/tools/images');
        expect(getStudioById('finance')?.href).toBe('/tools/finance');
        expect(getStudioById('dev')?.href).toBe('/tools/dev');

        // Bento hub 'design' resolves to '/tools/images'
        expect(getStudioByHubId('design')?.href).toBe('/tools/images');
        expect(getStudioByHubId('images')?.href).toBe('/tools/images');
        expect(getStudioByHubId('marketing')).toBeUndefined();

        expect(getStudioByCategory('business')?.href).toBe('/tools/saudi');
        expect(getStudioByCategory('media')?.href).toBe('/tools/images');
        expect(getStudioByCategory('health')?.href).toBe('/tools/finance');
        expect(getStudioByCategory('developer')?.href).toBe('/tools/dev');
        expect(getStudioByCategory('text')).toBeUndefined();

        expect(getStudioBySlug('saudi-eos')?.href).toBe('/tools/saudi');
        expect(getStudioBySlug('img-compress')?.href).toBe('/tools/images');
        expect(getStudioBySlug('dev-json')?.href).toBe('/tools/dev');

        expect(getCategoryStudioHref('saudi')).toBe('/tools/saudi');
        expect(getCategoryStudioHref('text')).toBe('/tools?cat=text');
    });

    it('renders studio groups, filters by tab, performs normalized Arabic search, and resets empty state', () => {
        act(() => {
            root.render(
                <HubStudioClient
                    studioId="saudi"
                    breadcrumbTitleAr="استوديو السعودية والأعمال"
                    titleAr="استوديو السعودية والأعمال"
                    subtitleAr="أدوات الأعمال والأنظمة السعودية محلياً 100%."
                    searchPlaceholderAr="ابحث في أدوات السعودية..."
                    searchAriaLabelAr="ابحث في استوديو السعودية"
                    tablistAriaLabelAr="مجموعات استوديو السعودية"
                    emptyHintAr="جرّب كلمة أخرى."
                    categories={['saudi', 'business']}
                    groups={SAUDI_STUDIO_GROUPS}
                />
            );
        });

        expect(container.querySelector('[data-testid="saudi-studio-hub"]')).not.toBeNull();
        expect(container.querySelectorAll('a[data-studio-tool]').length).toBe(16);

        // Filter by group tab
        const businessTab = container.querySelector('button[data-studio-tab="business-pricing"]') as HTMLButtonElement;
        expect(businessTab).not.toBeNull();
        act(() => {
            businessTab.click();
        });
        expect(businessTab.getAttribute('aria-selected')).toBe('true');
        expect(container.querySelectorAll('a[data-studio-tool]').length).toBe(3);

        // Switch back to all
        const allTab = container.querySelector('button[data-studio-tab="all"]') as HTMLButtonElement;
        act(() => {
            allTab.click();
        });
        expect(container.querySelectorAll('a[data-studio-tool]').length).toBe(16);

        // Normalized Arabic search ('نهايه الخدمه')
        const searchInput = container.querySelector('[data-testid="saudi-studio-search"]') as HTMLInputElement;
        act(() => {
            setInputValue(searchInput, 'نهايه الخدمه');
        });
        expect(container.querySelector('a[data-studio-tool="saudi-eos"]')).not.toBeNull();
        expect(container.querySelectorAll('a[data-studio-tool]').length).toBeLessThan(16);

        // Empty state + reset CTA
        act(() => {
            setInputValue(searchInput, 'كلمة-غير-موجودة-اطلاقا');
        });
        expect(container.querySelectorAll('a[data-studio-tool]').length).toBe(0);
        const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('عرض كل الأدوات')
        ) as HTMLButtonElement;
        expect(resetBtn).toBeDefined();
        act(() => {
            resetBtn.click();
        });
        expect(container.querySelectorAll('a[data-studio-tool]').length).toBe(16);
    });
});
