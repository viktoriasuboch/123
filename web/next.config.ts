import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Pin Turbopack root to the web/ folder so it ignores the legacy
  // package-lock.json files at the worktree and repo root.
  turbopack: {
    root: path.resolve(__dirname),
  },
  serverExternalPackages: ["exceljs", "pdf-parse"],
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
