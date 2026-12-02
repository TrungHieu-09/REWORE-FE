"use client";

import Link from "next/link";
import SellerPlanCard from "../../components/seller/SellerPlanCard";

export default function SellerPremiumPage() {
  return (
    <div className="max-w-5xl mx-auto py-4 sm:py-6 space-y-6">
      <div className="flex items-center gap-2 text-[13px] text-[#88726c]">
        <Link href="/seller/dashboard" className="hover:text-[#974226] font-medium">
          Dashboard
        </Link>
        <span className="material-symbols-outlined text-[14px]">chevron_right</span>
        <span className="text-[#231a11] font-semibold">Gói Premium</span>
      </div>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fff1e8] text-[#974226] text-[11px] font-bold uppercase tracking-wider">
            <span className="material-symbols-outlined text-[15px]">workspace_premium</span>
            <span>Bảng giá gói Seller REWORE</span>
          </div>
          <h1
            className="text-3xl font-bold text-[#231a11] tracking-tight"
            style={{ fontFamily: "'Playfair Display', serif" }}
          >
            Nâng cấp gói cho Shop của bạn
          </h1>
          <p className="text-sm text-[#655d52] max-w-2xl leading-relaxed">
            So sánh trực tiếp quyền lợi giữa gói Free và các gói Seller Premium có sẵn. Chọn thời hạn phù hợp, quét VietQR và bấm{" "}
            <strong className="text-[#231a11]">Báo cáo đã chuyển khoản cho Admin</strong> để kích hoạt.
          </p>
        </div>
      </div>

      <SellerPlanCard />
    </div>
  );
}
