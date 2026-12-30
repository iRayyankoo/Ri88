import { describe, expect, it } from 'vitest';
import { tools } from '@/data/tools';
import { hasToolIcon } from '@/components/tools/IconMap';
import { FINANCE_STUDIO_GROUPS } from './studioGroups';

describe('FINANCE_STUDIO_GROUPS catalog partition', () => {
    it('defines 5 groups with valid IconMap icons, zero duplicates, and 100% coverage of active finance & health tools', () => {
        expect(FINANCE_STUDIO_GROUPS).toHaveLength(5);
        expect(FINANCE_STUDIO_GROUPS.map((g) => g.toolIds.length)).toEqual([4, 5, 5, 7, 11]);

        const activeFinanceTools = tools.filter(
            (t) => !t.hidden && (t.cat === 'finance' || t.cat === 'health')
        );
        const groupedIds = FINANCE_STUDIO_GROUPS.flatMap((g) => [...g.toolIds]);
        const uniqueGroupedIds = new Set(groupedIds);

        expect(groupedIds).toHaveLength(activeFinanceTools.length);
        expect(uniqueGroupedIds.size).toBe(groupedIds.length);
        expect(uniqueGroupedIds).toEqual(new Set(activeFinanceTools.map((t) => t.id)));

        for (const group of FINANCE_STUDIO_GROUPS) {
            expect(hasToolIcon(group.icon), `Invalid icon "${group.icon}" in group "${group.id}"`).toBe(true);
        }
    });
});
