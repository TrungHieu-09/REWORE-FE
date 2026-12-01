"use client";

import { useEffect } from "react";
import { hasSellerConsoleAccess, useAuth } from "../context/AuthContext";
import { useRouter } from "next/navigation";

/**
 * Bảo vệ các trang /seller/* — chỉ cho phép SELLER đã duyệt hoặc nhân viên shop hợp lệ truy cập.
 * - Chưa đăng nhập → redirect /login
 * - ADMIN → redirect /admin
 * - BUYER chưa mở shop → redirect /shop
 */
export default function SellerGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === "ADMIN";
  const canAccessSeller = hasSellerConsoleAccess(user) && !isAdmin;

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (isAdmin) {
      router.replace("/admin");
      return;
    }

    if (!canAccessSeller) {
      router.replace("/shop");
    }
  }, [canAccessSeller, isAdmin, isLoading, router, user]);

  if (isLoading || !user || !canAccessSeller) {
    return (
      <div className="min-h-screen bg-[#fff8f5] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#974226] flex items-center justify-center">
            <span className="font-bold text-white text-lg">R</span>
          </div>
          <div className="w-5 h-5 border-2 border-[#974226] border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
