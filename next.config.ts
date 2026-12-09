import { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_API_ENDPOINT;

if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_API_ENDPOINT is not configured");
}

const supabaseHostname = new URL(supabaseUrl).hostname;
/** @type {import('next').NextConfig} */
const nextConfig: NextConfig = {
    typescript: {
        ignoreBuildErrors: true,
    },
    reactStrictMode: true,
    experimental: {
        agentUpgrade: "security",
    },
    images: {
        remotePatterns: [
            {
                protocol: "https",
                hostname: supabaseHostname,
                pathname: "/storage/v1/object/public/**",
            },
            {
                protocol: "http",
                hostname: supabaseHostname,
                pathname: "/storage/v1/object/public/**",
            },
        ],
    },
    trailingSlash: true,
    async rewrites() {
        return {
            fallback: [
                {
                    // Ensure it ignores internal Next.js assets, otherwise everything breaks
                    source: "/:path((?!_next|api|favicon.ico).*)",
                    destination: "https://robotics-pec.github.io/:path*",
                },
            ],
        };
    },
};

export default nextConfig;
