import type { NextConfig } from "next";
import { securityHeaders } from "./lib/security-headers";

const headers = securityHeaders();
const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/", headers },
      { source: "/:path*", headers }
    ];
  }
};
export default nextConfig;
