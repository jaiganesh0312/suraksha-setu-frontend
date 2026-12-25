import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async rewrites() {
    const origin = process.env.SURAKSHA_API_URL || "http://127.0.0.1:8000";
    return [
      "chat",
      "auth/otp",
      "auth/verify",
      "me/policy",
      "me/claims",
      "me/payments/summary",
      "me/payments/history",
    ].map((path) => ({
      source: "/api/" + path,
      destination: origin + "/" + path,
    }));
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
