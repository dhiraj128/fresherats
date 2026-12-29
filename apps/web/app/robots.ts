import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/jobs/',
          '/favicon.ico',
          '/icon.svg',
          '/icon.png',
          '/icon-96.png',
          '/icon-192.png',
          '/apple-icon.png',
          '/logo-512.png',
          '/opengraph-image.png',
          '/twitter-image.png',
          '/_next/static/',
        ],
        disallow: ['/admin', '/api/', '/auth/'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
