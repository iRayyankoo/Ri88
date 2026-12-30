import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    resolveAlias: {
      canvas: './src/lib/empty-module.ts',
    },
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    return [
      {
        source: '/pro/tools',
        destination: '/tools',
        permanent: true,
      },
      {
        source: '/pro/tools/:path*',
        destination: '/tools/:path*',
        permanent: true,
      },
      {
        source: '/',
        has: [
          {
            type: 'query',
            key: 'tool',
            value: '(?<slug>[a-z0-9-]+)',
          },
        ],
        destination: '/tools/:slug',
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: '/ri88-app/:path*',
        headers: [
          { key: 'Cross-Origin-Embedder-Policy', value: 'unsafe-none' },
        ],
      },
      {
        source: '/pdfjs/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/ocr/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/bg-remove/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
};

export default nextConfig;
