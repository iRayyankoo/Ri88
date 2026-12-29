import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import CommandPalette from '@/components/CommandPalette';
import { FavoritesProvider, FAVORITES_STORAGE_KEY } from '@/context/FavoritesContext';
import { RecentToolsProvider, RECENT_TOOLS_STORAGE_KEY } from '@/context/RecentToolsContext';
import type { Tool } from '@/data/tools';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
  usePathname: () => '/',
}));

function setInputValue(input: HTMLInputElement, value: string) {
  const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('CommandPalette (⌘K Arabic RTL Quick Search)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    mockPush.mockReset();
    Element.prototype.scrollIntoView = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.clearAllMocks();
  });

  async function mountPalette(props: React.ComponentProps<typeof CommandPalette> = {}) {
    await act(async () => {
      root.render(
        <FavoritesProvider>
          <RecentToolsProvider>
            <CommandPalette {...props} />
          </RecentToolsProvider>
        </FavoritesProvider>
      );
    });
  }

  it('opens and closes with Cmd+K, Ctrl+K, Arabic KeyK, Escape, backdrop click, and custom event', async () => {
    await mountPalette();

    // Closed initially
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    // Open with Cmd+K
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })
      );
    });
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');

    // Close with Escape
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    // Open and toggle closed with Ctrl+K
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })
      );
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true })
      );
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    // Open with Arabic keyboard layout (physical KeyK producing 'ن')
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ن', code: 'KeyK', ctrlKey: true, bubbles: true })
      );
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();

    // Close via backdrop click
    const backdrop = container.querySelector('[data-testid="command-palette-backdrop"]') as HTMLElement;
    await act(async () => {
      backdrop.click();
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    // Open via custom window event
    await act(async () => {
      window.dispatchEvent(new CustomEvent('ri88:open-command-palette'));
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('supports controlled open/onOpenChange mode', async () => {
    const onOpenChange = vi.fn();
    await mountPalette({ open: false, onOpenChange });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    await mountPalette({ open: true, onOpenChange });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('normalizes Arabic Alef, Tashkeel, Teh Marbuta, and Latin queries accurately', async () => {
    await mountPalette();
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })
      );
    });

    const input = container.querySelector('input[type="search"]') as HTMLInputElement;
    expect(input).not.toBeNull();

    // Diacritics / Tashkeel query
    await act(async () => {
      setInputValue(input, 'إِزَالَةُ التَّشْكِيلِ');
    });
    const diaIds = Array.from(container.querySelectorAll('[role="option"]')).map((el) =>
      el.getAttribute('data-tool-id')
    );
    expect(diaIds.some((id) => id === 'text-dia' || id === 'cleaner')).toBe(true);

    // ZATCA Arabic without hamza/dots ('فاتوره الكترونيه')
    await act(async () => {
      setInputValue(input, 'فاتوره الكترونيه');
    });
    const zatcaIds = Array.from(container.querySelectorAll('[role="option"]')).map((el) =>
      el.getAttribute('data-tool-id')
    );
    expect(zatcaIds).toContain('saudi-zatca-qr');

    // ZATCA keyword
    await act(async () => {
      setInputValue(input, 'زاتكا');
    });
    expect(
      Array.from(container.querySelectorAll('[role="option"]')).some(
        (el) => el.getAttribute('data-tool-id') === 'saudi-zatca-qr'
      )
    ).toBe(true);

    // English queries
    await act(async () => {
      setInputValue(input, 'json');
    });
    expect(
      Array.from(container.querySelectorAll('[role="option"]')).some(
        (el) => el.getAttribute('data-tool-id') === 'dev-json'
      )
    ).toBe(true);

    await act(async () => {
      setInputValue(input, 'pdf');
    });
    expect(
      Array.from(container.querySelectorAll('[role="option"]')).some(
        (el) => el.getAttribute('data-tool-id') === 'pdf-merge'
      )
    ).toBe(true);
  });

  it('handles empty results safely without NaN modulo crash on ArrowDown/ArrowUp/Enter', async () => {
    await mountPalette();
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })
      );
    });

    const input = container.querySelector('input[type="search"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(input, 'zzzz-not-a-tool');
    });

    expect(container.querySelectorAll('[role="option"]')).toHaveLength(0);
    expect(container.textContent).toContain('لا توجد أدوات مطابقة');

    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(mockPush).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('navigates with ArrowDown, ArrowUp wrap-around, and Enter to /tools/[slug]', async () => {
    await mountPalette();
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })
      );
    });

    const input = container.querySelector('input[type="search"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(input, 'pdf');
    });

    const initialOptions = container.querySelectorAll('[role="option"]');
    expect(initialOptions.length).toBeGreaterThan(2);
    expect(initialOptions[0].getAttribute('aria-selected')).toBe('true');

    // ArrowDown -> index 1
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(container.querySelectorAll('[role="option"]')[1].getAttribute('aria-selected')).toBe(
      'true'
    );

    // ArrowUp -> back to index 0
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    });
    expect(container.querySelectorAll('[role="option"]')[0].getAttribute('aria-selected')).toBe(
      'true'
    );

    // ArrowUp from 0 -> wraps to last item
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    });
    const wrappedOptions = container.querySelectorAll('[role="option"]');
    const lastToolId = wrappedOptions[wrappedOptions.length - 1].getAttribute('data-tool-id');
    expect(wrappedOptions[wrappedOptions.length - 1].getAttribute('aria-selected')).toBe('true');

    // Enter selects wrapped item and closes palette
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(mockPush).toHaveBeenCalledWith(`/tools/${lastToolId}`);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('preserves backward-compatible onSelectTool callback when provided', async () => {
    const selected: Tool[] = [];
    await mountPalette({ onSelectTool: (tool) => selected.push(tool) });

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })
      );
    });

    const input = container.querySelector('input[type="search"]') as HTMLInputElement;
    await act(async () => {
      setInputValue(input, 'saudi-zatca-qr');
    });
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(selected).toHaveLength(1);
    expect(selected[0].id).toBe('saudi-zatca-qr');
    expect(mockPush).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it('renders Recent and Favorites groups before Featured tools on empty query', async () => {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(['saudi-zatca-qr']));
    window.localStorage.setItem(
      RECENT_TOOLS_STORAGE_KEY,
      JSON.stringify([{ slug: 'pdf-merge', usedAt: 1700000000000 }])
    );

    await mountPalette();
    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })
      );
    });

    const dialog = container.querySelector('[role="dialog"]')!;
    const recentGroup = dialog.querySelector('[data-palette-group="recent"]');
    const favGroup = dialog.querySelector('[data-palette-group="favorites"]');
    const featuredGroup = dialog.querySelector('[data-palette-group="featured"]');

    expect(recentGroup).not.toBeNull();
    expect(favGroup).not.toBeNull();
    expect(featuredGroup).not.toBeNull();

    expect(recentGroup!.querySelector('[role="option"]')?.getAttribute('data-tool-id')).toBe(
      'pdf-merge'
    );
    expect(favGroup!.querySelector('[role="option"]')?.getAttribute('data-tool-id')).toBe(
      'saudi-zatca-qr'
    );

    // Verify DOM order: Recent -> Favorites -> Featured
    expect(
      Boolean(
        recentGroup!.compareDocumentPosition(favGroup!) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
    expect(
      Boolean(
        favGroup!.compareDocumentPosition(featuredGroup!) & Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
  });
});
