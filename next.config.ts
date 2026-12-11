import type { NextConfig } from 'next';
import path from 'node:path';

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '');

const nextConfig: NextConfig = {
  basePath: basePath || undefined,
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.ugm.ac.id' },
      { protocol: 'https', hostname: '**.rsaugm.id' },
    ],
  },
};

export default nextConfig;
