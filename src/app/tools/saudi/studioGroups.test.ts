import { describe, expect, it } from 'vitest';
import { tools } from '@/data/tools';
import { hasToolIcon } from '@/components/tools/IconMap';
import { SAUDI_STUDIO_GROUPS } from './studioGroups';

describe('SAUDI_STUDIO_GROUPS catalog partition', () => {
    it('defines 3 groups with valid IconMap icons, zero duplicates, and 100% coverage of active saudi & business tools', () => {
        expect(SAUDI_STUDIO_GROUPS).toHaveLength(3);
        expect(SAUDI_STUDIO_GROUPS.map((g) => g.toolIds.length)).toEqual([7, 6, 3]);

        const activeSaudiTools = tools.filter(
            (t) => !t.hidden && (t.cat === 'saudi' || t.cat === 'business')
        );
        const groupedIds = SAUDI_STUDIO_GROUPS.flatMap((g) => [...g.toolIds]);
        const uniqueGroupedIds = new Set(groupedIds);

        expect(groupedIds).toHaveLength(activeSaudiTools.length);
        expect(uniqueGroupedIds.size).toBe(groupedIds.length);
        expect(uniqueGroupedIds).toEqual(new Set(activeSaudiTools.map((t) => t.id)));

        for (const group of SAUDI_STUDIO_GROUPS) {
            expect(hasToolIcon(group.icon), `Invalid icon "${group.icon}" in group "${group.id}"`).toBe(true);
        }
    });
});
