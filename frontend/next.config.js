/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  // Expose CRA-style env var to the browser (preserves existing /app/frontend/.env keys)
  env: {
    REACT_APP_BACKEND_URL: process.env.REACT_APP_BACKEND_URL,
  },
  images: { unoptimized: true },
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
};

module.exports = nextConfig;
