import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [
            {
                userAgent: '*',
                allow: ['/', '/tools', '/tools/'],
                disallow: ['/api/', '/admin', '/pro/', '/dashboard', '/beta/', '/auth', '/login'],
            },
        ],
        sitemap: 'https://www.ri88.org/sitemap.xml',
        host: 'https://www.ri88.org',
    };
}
