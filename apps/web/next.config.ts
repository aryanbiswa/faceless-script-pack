import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@shp/enrichment'],
  devIndicators: false,
  poweredByHeader: false,
};

export default nextConfig;
