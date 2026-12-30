import { describe, expect, it } from 'vitest';
import { tools } from '@/data/tools';
import { hasToolIcon } from '@/components/tools/IconMap';
import { DEV_STUDIO_GROUPS } from './studioGroups';

describe('DEV_STUDIO_GROUPS catalog partition', () => {
    it('defines 5 groups with valid IconMap icons, zero duplicates, and 100% coverage of active developer tools', () => {
        expect(DEV_STUDIO_GROUPS).toHaveLength(5);
        expect(DEV_STUDIO_GROUPS.map((g) => g.toolIds.length)).toEqual([5, 2, 4, 3, 4]);

        const activeDevTools = tools.filter((t) => !t.hidden && t.cat === 'developer');
        const groupedIds = DEV_STUDIO_GROUPS.flatMap((g) => [...g.toolIds]);
        const uniqueGroupedIds = new Set(groupedIds);

        expect(groupedIds).toHaveLength(activeDevTools.length);
        expect(uniqueGroupedIds.size).toBe(groupedIds.length);
        expect(uniqueGroupedIds).toEqual(new Set(activeDevTools.map((t) => t.id)));

        for (const group of DEV_STUDIO_GROUPS) {
            expect(hasToolIcon(group.icon), `Invalid icon "${group.icon}" in group "${group.id}"`).toBe(true);
        }
    });
});
