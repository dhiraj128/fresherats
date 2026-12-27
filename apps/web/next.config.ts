import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@fresher-ats/shared'],
  serverExternalPackages: ['unpdf', '@react-pdf/renderer'],
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    return config;
  },
};

export default nextConfig;
