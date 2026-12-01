import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Khi chạy dev, ảnh tải lên lưu ở API localhost nên cho phép trình tối ưu ảnh lấy từ địa chỉ nội bộ.
    dangerouslyAllowLocalIP: process.env.NODE_ENV !== "production",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
