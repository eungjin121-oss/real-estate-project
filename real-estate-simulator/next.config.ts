import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  output: 'export',   // 정적 빌드 (Firebase Hosting용)
  trailingSlash: true, // Firebase Hosting 경로 호환
};

export default nextConfig;
