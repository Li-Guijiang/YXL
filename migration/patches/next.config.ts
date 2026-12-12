import type { NextConfig } from "next";

// YXL 专属站点构建配置
// 与 dream-space.vip 版本的差异：新增 basePath/assetPrefix，令整站在 /yxl 子路径下运行
const nextConfig: NextConfig = {
  compress: true,

  // 允许通过环境变量指定构建输出目录，便于在受限环境中避开旧 .next 的批量清理
  distDir: process.env.NEXT_DIST_DIR || ".next",

  basePath: "/yxl",
  assetPrefix: "/yxl",

  // 生产构建跳过 TypeScript 类型检查（低内存服务器上类型检查易 OOM）
  typescript: {
    ignoreBuildErrors: true,
  },

  // 生产环境由 Nginx 直接转发 /yxl/api、/yxl/uploads、/yxl/admin，
  // 这里的 rewrites 仅用于本地开发
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "http://127.0.0.1:8000/api/:path*",
      },
      {
        source: "/uploads/:path*",
        destination: "http://127.0.0.1:8000/uploads/:path*",
      },
      {
        source: "/reader3/:path*",
        destination: `${process.env.NOVEL_API_URL || "http://localhost:8085"}/reader3/:path*`,
      },
    ];
  },

  experimental: {
    optimizePackageImports: [
      "framer-motion",
      "lucide-react",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@dnd-kit/utilities",
    ],
  },

  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      { protocol: "https", hostname: "static.hiromu.top" },
      { protocol: "https", hostname: "hiromu520.oss-cn-beijing.aliyuncs.com" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "http", hostname: "wfqqreader-1252317822.image.myqcloud.com" },
    ],
  },
};

export default nextConfig;
