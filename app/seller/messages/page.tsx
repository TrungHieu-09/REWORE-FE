"use client";

import { Suspense } from "react";
import Link from "next/link";
import MessagingWorkspace from "../../components/messages/MessagingWorkspace";
import { useAuth } from "../../context/AuthContext";

function SellerMessagesContent() {
  const { user, isLoading } = useAuth();
  const sellerStatus = user?.sellerStatus ?? (user?.role === "SELLER" ? "APPROVED" : "NONE");
  const isOwner = user?.role === "SELLER" && sellerStatus === "APPROVED";
  const isStaff = Boolean(user?.sellerStaffAccess?.sellerId);
  const canAccessShopInbox = isOwner || isStaff || user?.role === "ADMIN";

  if (!isLoading && !canAccessShopInbox) {
    return (
      <section className="seller-create-locked">
        <span className="material-symbols-outlined">lock</span>
        <h1>Tin nhắn Shop chưa mở</h1>
        <p>Bạn chưa có cửa hàng hoặc quyền nhân viên shop để xem hộp thư khách hàng.</p>
        <Link href="/seller/products/new">Mở shop / Đăng sản phẩm</Link>
      </section>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#231a11]">
            Hộp thư khách hàng
          </h1>
          <p className="text-xs text-[#655d52]">
            Trao đổi trực tiếp với người mua từ bài đăng sản phẩm, phiên đấu giá và đơn hàng.
          </p>
        </div>
      </div>

      <MessagingWorkspace variant="seller" basePath="/seller/messages" defaultFilter="seller" />
    </div>
  );
}

export default function SellerMessagesPage() {
  return (
    <Suspense fallback={<div className="min-h-[480px]" />}>
      <SellerMessagesContent />
    </Suspense>
  );
}
