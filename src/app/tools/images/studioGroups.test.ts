import { describe, expect, it } from 'vitest';
import { tools } from '@/data/tools';
import { hasToolIcon } from '@/components/tools/IconMap';
import { IMAGES_STUDIO_GROUPS } from './studioGroups';

describe('IMAGES_STUDIO_GROUPS catalog partition', () => {
    it('defines 4 groups with valid IconMap icons, zero duplicates, and 100% coverage of active image, design & media tools', () => {
        expect(IMAGES_STUDIO_GROUPS).toHaveLength(4);
        expect(IMAGES_STUDIO_GROUPS.map((g) => g.toolIds.length)).toEqual([6, 7, 9, 4]);

        const activeImageTools = tools.filter(
            (t) => !t.hidden && (t.cat === 'image' || t.cat === 'design' || t.cat === 'media')
        );
        const groupedIds = IMAGES_STUDIO_GROUPS.flatMap((g) => [...g.toolIds]);
        const uniqueGroupedIds = new Set(groupedIds);

        expect(groupedIds).toHaveLength(activeImageTools.length);
        expect(uniqueGroupedIds.size).toBe(groupedIds.length);
        expect(uniqueGroupedIds).toEqual(new Set(activeImageTools.map((t) => t.id)));

        for (const group of IMAGES_STUDIO_GROUPS) {
            expect(hasToolIcon(group.icon), `Invalid icon "${group.icon}" in group "${group.id}"`).toBe(true);
        }
    });
});
