"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Bán hàng nằm trong trang cá nhân của người dùng. Giữ đường dẫn /sell để các liên kết cũ vẫn chạy.
export default function SellRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/profile#selling");
  }, [router]);
  return <div className="min-h-screen bg-[#fff8f5]" />;
}
