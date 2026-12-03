import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
  // The class-picture routes read public/logo.png off disk to stamp it onto the
  // generated art. A path built at runtime is invisible to the bundler's file
  // tracing, so the file has to be named here or it is missing once deployed.
  outputFileTracingIncludes: {
    "/api/classes": ["./public/logo.png"],
    "/api/classes/[id]/image": ["./public/logo.png"],
    // The approved-notes PDF is set in these fonts, read off disk the same way.
    "/api/session-notes/[id]/approve": ["./assets/fonts/*.ttf"],
  },
};

export default withNextIntl(nextConfig);
