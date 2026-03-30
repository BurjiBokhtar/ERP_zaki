/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    // Vercel will still show errors in UI but won't block the build
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
