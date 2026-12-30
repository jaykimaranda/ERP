import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

/** This computer's own addresses on the home network, so `npm run dev` also opens on a phone there. */
const homeAddresses = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter((a) => a.family === "IPv4" && /^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(a.address))
  .map((a) => a.address);

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: homeAddresses,
  cacheComponents: true,
  partialPrefetching: true,
  // The backend shares this address, so its login cookie works without opening it to other sites.
  rewrites: async () => [{ source: "/api/:path*", destination: `${process.env.BACKEND_URL ?? "http://127.0.0.1:8000"}/api/:path*` }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
