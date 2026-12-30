import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@fresher-ats/shared'],
  serverExternalPackages: ['unpdf', '@react-pdf/renderer'],
  async redirects() {
    return [
      { source: '/refund', destination: '/refund-policy', permanent: true },
      { source: '/refunds', destination: '/refund-policy', permanent: true },
      { source: '/cancellation-refund-policy', destination: '/refund-policy', permanent: true },
      { source: '/terms-of-service', destination: '/terms', permanent: true },
      { source: '/terms-and-conditions', destination: '/terms', permanent: true },
      { source: '/privacy-policy', destination: '/privacy', permanent: true },
      { source: '/contact-us', destination: '/contact', permanent: true },
    ];
  },
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    return config;
  },
};

export default nextConfig;
