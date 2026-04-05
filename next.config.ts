import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Allow cross-origin requests from sandbox preview domains
  allowedDevOrigins: [
    "https://preview-chat-5213c7fd-57e8-42a5-8ddb-7fef943588f0.space.z.ai",
  ],
};

export default nextConfig;
