import type { MetadataRoute } from 'next';
import { tools } from '@/data/tools';
import { HUB_STUDIOS } from '@/data/studios';

const BASE_URL = 'https://www.ri88.org';

export default function sitemap(): MetadataRoute.Sitemap {
    const lastModified = new Date();

    const studioRoutes: MetadataRoute.Sitemap = HUB_STUDIOS.map((studio) => ({
        url: `${BASE_URL}${studio.href}`,
        lastModified,
        changeFrequency: 'daily',
        priority: 0.9,
    }));

    const staticRoutes: MetadataRoute.Sitemap = [
        { url: `${BASE_URL}/`, lastModified, changeFrequency: 'daily', priority: 1.0 },
        { url: `${BASE_URL}/tools`, lastModified, changeFrequency: 'daily', priority: 0.9 },
        ...studioRoutes,
        { url: `${BASE_URL}/about`, lastModified, changeFrequency: 'monthly', priority: 0.5 },
        { url: `${BASE_URL}/privacy`, lastModified, changeFrequency: 'monthly', priority: 0.4 },
        { url: `${BASE_URL}/terms`, lastModified, changeFrequency: 'monthly', priority: 0.4 },
    ];

    const toolRoutes: MetadataRoute.Sitemap = tools
        .filter((tool) => !tool.hidden)
        .map((tool) => ({
            url: `${BASE_URL}/tools/${tool.id}`,
            lastModified,
            changeFrequency: 'weekly',
            priority: tool.featured ? 0.85 : 0.75,
        }));

    return [...staticRoutes, ...toolRoutes];
}
