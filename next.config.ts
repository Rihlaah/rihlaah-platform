import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';
const isVercelPreview = process.env.VERCEL_ENV === 'preview';
const allowsVercelToolbar = isDev || isVercelPreview;

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '4mb',
    },
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}${
                allowsVercelToolbar ? ' https://vercel.live' : ''
              }`,
              `style-src 'self' 'unsafe-inline'${
                allowsVercelToolbar ? ' https://vercel.live' : ''
              }`,
              `img-src 'self' data: blob: https://*.supabase.co${
                allowsVercelToolbar ? ' https://vercel.live https://vercel.com' : ''
              }`,
              `font-src 'self' data:${
                allowsVercelToolbar ? ' https://vercel.live https://assets.vercel.com' : ''
              }`,
              `connect-src 'self' https://*.supabase.co wss://*.supabase.co${
                isDev
                  ? ' http://127.0.0.1:54321 ws://127.0.0.1:54321 http://localhost:54321 ws://localhost:54321'
                  : ''
              }${
                allowsVercelToolbar
                  ? ' https://vercel.live https://*.pusher.com wss://*.pusher.com'
                  : ''
              }`,
              `frame-src 'self'${allowsVercelToolbar ? ' https://vercel.live' : ''}`,
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
