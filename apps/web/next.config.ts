import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Required by apps/web/Dockerfile, which runs .next/standalone/server.js.
  output: 'standalone',
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001',
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.vercel.app',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        protocol: 'https',
        hostname: '**.onrender.com',
      },
    ],
  },
};

export default nextConfig;
