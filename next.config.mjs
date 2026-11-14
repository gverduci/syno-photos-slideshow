import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: __dirname,
  },
  images: {
    unoptimized: true,
  },
  experimental: {
      viewTransition: true,
      dynamicIO: true,
      cacheLife: {
        photos: {
          stale: 3600,
          revalidate: 3600,
          expire: 3600,
        },
      },
    },
  ...(process.env.NODE_ENV !== "development" ? {devIndicators: false} : {}),
  env: {
    slideshowTiming: process.env.SLIDESHOW_TIMING,
    transition: process.env.TRANSITION
  },
};

export default nextConfig;
