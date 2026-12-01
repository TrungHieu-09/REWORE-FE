"use client";

import Link from "next/link";
import SellerPlanCard from "../../components/seller/SellerPlanCard";

export default function SellerPremiumPage() {
  return (
    <div className="max-w-3xl mx-auto py-8 space-y-6">
      <div className="flex items-center gap-2 text-[13px] text-[#88726c]">
        <Link href="/seller/dashboard" className="hover:text-[#974226] font-medium">
          Dashboard
        </Link>
        <span className="material-symbols-outlined text-[14px]">chevron_right</span>
        <span className="text-[#231a11] font-semibold">Gói Premium</span>
      </div>

      <div className="bg-white rounded-2xl border border-[#231a11]/[0.08] p-6 sm:p-8 shadow-[0_8px_28px_rgba(35,26,17,0.04)] space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#fff1e8] text-[#974226] flex items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-[22px]">workspace_premium</span>
          </div>
          <div>
            <h1
              className="text-2xl font-bold text-[#231a11]"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Nâng cấp gói Seller Premium
            </h1>
            <p className="text-xs text-[#655d52] mt-1 leading-relaxed">
              Đăng bán không giới hạn sản phẩm mỗi tháng, mở tối đa 4 phiên Đấu giá trực tiếp/tháng và nhận huy hiệu PRO trên toàn sàn.
              Sau khi chuyển khoản theo mã QR, bấm <strong>Báo cáo cho Admin</strong> để Admin duyệt và kích hoạt gói.
            </p>
          </div>
        </div>
      </div>

      <SellerPlanCard />
    </div>
  );
}
