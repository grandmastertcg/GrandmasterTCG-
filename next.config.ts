import type { NextConfig } from "next";
import { HTML_LIMITED_BOTS } from "./lib/crawlers";
import { securityHeaderRoutes } from "./lib/security-headers";

const nextConfig: NextConfig = {
  // Next puts titles and descriptions in the first HTML response for these crawlers.
  htmlLimitedBots: HTML_LIMITED_BOTS,
  async headers() {
    return securityHeaderRoutes();
  }
};
export default nextConfig;
