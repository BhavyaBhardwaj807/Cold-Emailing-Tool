import type { NextConfig } from "next";
const config: NextConfig = {
  devIndicators: false,
  experimental: { turbopackPluginRuntimeStrategy: "workerThreads" },
  serverExternalPackages: ["pdfjs-dist"],
  outputFileTracingIncludes: {
    "/api/profile/parse": [
      "./node_modules/pdfjs-dist/{cmaps,standard_fonts}/**/*",
    ],
  },
};
export default config;
