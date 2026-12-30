/**
 * @vitest-environment jsdom
 */
import React, { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        info: vi.fn(),
        error: vi.fn(),
    },
}));

import {
    FAVORITES_STORAGE_KEY,
    FavoritesProvider,
    useFavorites,
} from '@/context/FavoritesContext';
import {
    RECENT_TOOLS_STORAGE_KEY,
    RecentToolsProvider,
    useRecentTools,
} from '@/context/RecentToolsContext';
import HealthTools from '@/components/tools/HealthTools';
import FinanceTools from '@/components/tools/FinanceTools';
import ProductivityTools from '@/components/tools/ProductivityTools';

function mount(element: React.ReactElement) {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => {
        root.render(element);
    });
    return {
        container,
        unmount: () => {
            act(() => {
                root.unmount();
            });
            container.remove();
        },
    };
}

function setInputValue(input: HTMLInputElement, value: string): void {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    descriptor?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

function FavoritesProbe({
    onContext,
    testId,
}: {
    onContext: (ctx: ReturnType<typeof useFavorites>) => void;
    testId?: string;
}) {
    const ctx = useFavorites();
    useEffect(() => {
        onContext(ctx);
    }, [ctx, onContext]);
    return React.createElement(
        'div',
        testId ? { 'data-testid': testId } : null,
        JSON.stringify(ctx.favorites)
    );
}

function RecentToolsProbe({
    onContext,
}: {
    onContext: (ctx: ReturnType<typeof useRecentTools>) => void;
}) {
    const ctx = useRecentTools();
    useEffect(() => {
        onContext(ctx);
    }, [ctx, onContext]);
    return React.createElement('div', null, ctx.recentSlugs.join(','));
}

describe('useSyncExternalStore in-memory session fallback under QuotaExceededError & SecurityError', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        window.localStorage.clear();
        window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });

    afterEach(() => {
        vi.restoreAllMocks();
        window.localStorage.clear();
        window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });

    it('updates FavoritesContext in-memory when localStorage.setItem throws QuotaExceededError and recovers on storage changes', async () => {
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
        });

        let api: ReturnType<typeof useFavorites> | null = null;
        const onContext = (ctx: ReturnType<typeof useFavorites>) => {
            api = ctx;
        };

        const mounted = mount(
            React.createElement(
                FavoritesProvider,
                null,
                React.createElement(FavoritesProbe, { onContext, testId: 'favs' })
            )
        );

        expect(mounted.container.textContent).toBe('[]');

        let added = false;
        await act(async () => {
            added = await api!.toggleFavorite('saudi-eos', 'نهاية الخدمة');
        });
        expect(added).toBe(true);
        expect(mounted.container.textContent).toBe('["saudi-eos"]');
        expect(api!.isFavorite('saudi-eos')).toBe(true);

        // Second mutation builds on top of the active in-memory snapshot
        await act(async () => {
            added = await api!.toggleFavorite('pdf-merge', 'دمج PDF');
        });
        expect(added).toBe(true);
        expect(mounted.container.textContent).toBe('["saudi-eos","pdf-merge"]');

        // Removing while still under QuotaExceededError updates in-memory cleanly
        await act(async () => {
            added = await api!.toggleFavorite('saudi-eos', 'نهاية الخدمة');
        });
        expect(added).toBe(false);
        expect(mounted.container.textContent).toBe('["pdf-merge"]');

        // Restore storage and confirm automatic recovery via external storage write & storage event
        setItemSpy.mockRestore();
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(['net-salary']));
        act(() => {
            window.dispatchEvent(new StorageEvent('storage', { key: FAVORITES_STORAGE_KEY }));
        });
        expect(mounted.container.textContent).toBe('["net-salary"]');

        mounted.unmount();
    });

    it('updates FavoritesContext in-memory under full SecurityError and self-heals once storage becomes readable again', async () => {
        const getItemSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new DOMException('Access denied', 'SecurityError');
        });
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Access denied', 'SecurityError');
        });

        let api: ReturnType<typeof useFavorites> | null = null;
        const onContext = (ctx: ReturnType<typeof useFavorites>) => {
            api = ctx;
        };

        const mounted = mount(
            React.createElement(
                FavoritesProvider,
                null,
                React.createElement(FavoritesProbe, { onContext })
            )
        );
        expect(mounted.container.textContent).toBe('[]');

        await act(async () => {
            await api!.toggleFavorite('zakat', 'الزكاة');
        });
        expect(mounted.container.textContent).toBe('["zakat"]');

        // Unmount, restore storage access, clear storage, and remount: must self-heal cleanly
        mounted.unmount();
        getItemSpy.mockRestore();
        setItemSpy.mockRestore();
        window.localStorage.clear();

        const remounted = mount(
            React.createElement(
                FavoritesProvider,
                null,
                React.createElement(FavoritesProbe, { onContext })
            )
        );
        expect(remounted.container.textContent).toBe('[]');
        remounted.unmount();
    });

    it('updates RecentToolsContext on recordTool and clearRecentTools when storage throws QuotaExceededError/SecurityError', () => {
        window.localStorage.setItem(
            RECENT_TOOLS_STORAGE_KEY,
            JSON.stringify([{ slug: 'saudi-eos', usedAt: 1000 }])
        );

        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
        });
        const removeItemSpy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
            throw new DOMException('Access denied', 'SecurityError');
        });

        let api: ReturnType<typeof useRecentTools> | null = null;
        const onContext = (ctx: ReturnType<typeof useRecentTools>) => {
            api = ctx;
        };

        const mounted = mount(
            React.createElement(
                RecentToolsProvider,
                null,
                React.createElement(RecentToolsProbe, { onContext })
            )
        );
        expect(mounted.container.textContent).toBe('saudi-eos');

        act(() => {
            api!.recordTool('pdf-merge');
        });
        expect(mounted.container.textContent).toBe('pdf-merge,saudi-eos');

        act(() => {
            api!.clearRecentTools();
        });
        expect(mounted.container.textContent).toBe('');

        // Recording after clear under QuotaExceededError starts from cleared in-memory list
        act(() => {
            api!.recordTool('net-salary');
        });
        expect(mounted.container.textContent).toBe('net-salary');

        // Self-heals when localStorage is cleared after mocks are restored (pre-seeded raw changed to null)
        mounted.unmount();
        setItemSpy.mockRestore();
        removeItemSpy.mockRestore();
        window.localStorage.clear();

        const remounted = mount(
            React.createElement(
                RecentToolsProvider,
                null,
                React.createElement(RecentToolsProbe, { onContext })
            )
        );
        expect(remounted.container.textContent).toBe('');
        remounted.unmount();
    });

    it('updates MiniHabitGrid (HealthTools) and SubscriptionCalc (FinanceTools) in-memory under QuotaExceededError', () => {
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
        });

        // 1. MiniHabitGrid: adding a habit succeeds in-memory even when setItem throws
        const habitsMount = mount(React.createElement(HealthTools, { toolId: 'life-habits' }));
        const habitInput = habitsMount.container.querySelector('input') as HTMLInputElement;
        expect(habitInput).toBeTruthy();

        act(() => {
            setInputValue(habitInput, 'قراءة 10 صفحات');
        });
        const addHabitBtn = Array.from(habitsMount.container.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('إضافة')
        );
        expect(addHabitBtn).toBeTruthy();

        act(() => {
            addHabitBtn!.click();
        });
        expect(habitsMount.container.textContent).toContain('قراءة 10 صفحات');

        // Verify storage event clears fallback cleanly while mounted
        setItemSpy.mockRestore();
        window.localStorage.clear();
        act(() => {
            window.dispatchEvent(new StorageEvent('storage', { key: null }));
        });
        expect(habitsMount.container.textContent).not.toContain('قراءة 10 صفحات');
        habitsMount.unmount();

        // 2. SubscriptionCalc: adding and deleting all subscriptions stays at 0 items in-memory
        const subsSetItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
        });
        const subsMount = mount(React.createElement(FinanceTools, { toolId: 'finance-subs' }));
        const subInputs = subsMount.container.querySelectorAll('input');
        expect(subInputs.length).toBeGreaterThanOrEqual(2);

        act(() => {
            setInputValue(subInputs[0] as HTMLInputElement, 'شاهد VIP');
            setInputValue(subInputs[1] as HTMLInputElement, '45');
        });
        const addSubBtn = Array.from(subsMount.container.querySelectorAll('button')).find((b) =>
            Boolean(b.querySelector('svg.lucide-plus'))
        );
        expect(addSubBtn).toBeTruthy();
        act(() => {
            addSubBtn!.click();
        });
        expect(subsMount.container.textContent).toContain('شاهد VIP');

        // Delete every subscription and verify delete-all stays at 0 items (does not resurrect defaults)
        const countDeleteButtons = () =>
            Array.from(subsMount.container.querySelectorAll<HTMLButtonElement>('button[title="حذف"]'));
        expect(countDeleteButtons().length).toBe(3);
        let guard = 0;
        while (countDeleteButtons().length > 0 && guard < 10) {
            guard += 1;
            const btn = countDeleteButtons()[0];
            act(() => {
                btn.click();
            });
        }
        expect(countDeleteButtons().length).toBe(0);
        expect(subsMount.container.textContent).not.toContain('شاهد VIP');
        expect(subsMount.container.textContent).not.toContain('باقة الجوال والإنترنت');

        // Verify storage event restores defaults cleanly after storage recovers
        subsSetItemSpy.mockRestore();
        window.localStorage.clear();
        act(() => {
            window.dispatchEvent(new StorageEvent('storage', { key: null }));
        });
        expect(subsMount.container.textContent).toContain('باقة الجوال والإنترنت');
        subsMount.unmount();
    });

    it('updates ReactionTime (ProductivityTools) personal best in-memory under QuotaExceededError', () => {
        vi.useFakeTimers();
        const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
        });

        let nowMs = 1000;
        const perfSpy = vi.spyOn(performance, 'now').mockImplementation(() => nowMs);

        const reactionMount = mount(
            React.createElement(ProductivityTools, { toolId: 'prod-reaction' })
        );
        const pad = reactionMount.container.querySelector('button[type="button"]') as HTMLButtonElement;
        expect(pad).toBeTruthy();

        // Round 1: 215ms -> sets in-memory personal best despite QuotaExceededError
        act(() => {
            pad.click();
        });
        act(() => {
            vi.advanceTimersByTime(5000);
        });
        nowMs += 215;
        act(() => {
            pad.click();
        });

        // Round 2: slower 350ms -> personal best must remain 215 ms from memory fallback
        act(() => {
            pad.click();
        });
        act(() => {
            vi.advanceTimersByTime(5000);
        });
        nowMs += 350;
        act(() => {
            pad.click();
        });

        const bestCard = Array.from(reactionMount.container.querySelectorAll('div')).find(
            (el) => el.textContent?.includes('أفضل رقم شخصي') && el.children.length === 2
        );
        expect(bestCard?.textContent).toContain('215 ms');

        // Verify storage event clears fallback cleanly after storage recovers
        setItemSpy.mockRestore();
        window.localStorage.clear();
        act(() => {
            window.dispatchEvent(new StorageEvent('storage', { key: null }));
        });
        expect(bestCard?.textContent).toContain('—');
        reactionMount.unmount();

        perfSpy.mockRestore();
        vi.useRealTimers();
    });
});
