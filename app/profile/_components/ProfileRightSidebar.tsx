"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { hasSellerConsoleAccess, useAuth } from "@/app/context/AuthContext";
import { authApi, type ReputationInfo } from "@/app/lib/api";

function maskEmail(email?: string) {
  if (!email) return "Not provided";
  const [name, domain] = email.split("@");
  return `${name.charAt(0)}***@${domain ?? "email.com"}`;
}

function maskPhone(phone?: string | null) {
  if (!phone) return "Not provided";
  return phone.length > 4 ? `${phone.slice(0, 3)}***${phone.slice(-4)}` : phone;
}

const REASON_LABELS: Record<string, string> = {
  HOLD_EXPIRED: "Giữ hàng quá 1 giờ không mua",
  HOLD_CONVERTED: "Mua sản phẩm đang giữ trong 1 giờ",
  COMPLETED_ORDER: "Hoàn tất đơn hàng",
  PAID_ON_TIME: "Thanh toán đúng hạn",
  CANCELLED_UNPAID: "Huỷ / quá hạn thanh toán đơn",
  UNPAID_ORDER: "Không thanh toán đơn hàng",
  AUCTION_UNPAID: "Thắng đấu giá nhưng không thanh toán",
  SELLER_CANCEL_PAID: "Huỷ đơn đã được thanh toán",
  LATE_SHIPMENT: "Giao hàng quá hạn",
  SHIP_OVERDUE: "Giao hàng quá hạn",
  ORDER_COMPLETED: "Đơn hàng hoàn tất",
  ADMIN_ADJUST: "Admin điều chỉnh",
};

function formatReasonLabel(reason: string): string {
  if (REASON_LABELS[reason]) return REASON_LABELS[reason];
  if (reason.startsWith("ADMIN:")) return `Admin điều chỉnh: ${reason.slice(6)}`;
  return reason;
}

function ReputationPanel({ info }: { info: ReputationInfo | null }) {
  if (!info) return null;

  return (
    <div className="bg-white rounded-[20px] shadow-[0_10px_40px_-10px_rgba(43,33,24,0.08)] border border-[#dbc1b9]/30 p-6">
      <h3 className="text-[11px] font-semibold text-[#231a11] uppercase tracking-[0.08em] mb-3 border-b border-[#f2dfd1] pb-3">
        Điểm uy tín
      </h3>
      <p className="text-[12px] text-[#55443d] leading-relaxed mb-3">
        Mọi tài khoản bắt đầu từ 100 điểm. Cần từ <strong>{info.minToSell}</strong> điểm để đăng bán. Từ <strong>{info.minToBuy}</strong> điểm trở lên mua, giữ hàng và đặt giá bình thường.
      </p>
      {info.score <= 0 ? (
        <p className="text-[12px] text-[#93000a] bg-[#ffdad6] rounded-lg px-3 py-2 mb-3">
          Tài khoản đang bị khoá vì điểm uy tín về 0. Vui lòng liên hệ admin để được xem xét mở lại.
        </p>
      ) : info.score < info.minToBuy ? (
        <p className="text-[12px] text-[#8b4c09] bg-[#fff2de] rounded-lg px-3 py-2 mb-3">
          Điểm của bạn đang dưới {info.minToBuy}: vẫn mua được nhưng không giữ hàng, không đặt giá đấu giá và chỉ có một đơn chờ thanh toán cùng lúc. Hoàn tất đơn thành công để lấy lại điểm.
        </p>
      ) : null}
      {info.events.length === 0 ? (
        <p className="text-[12px] text-[#88726c]">Chưa có biến động điểm nào.</p>
      ) : (
        <ul className="space-y-2">
          {info.events.slice(0, 5).map((event) => (
            <li key={event.id} className="flex items-start justify-between gap-3 text-[12px]">
              <span className="text-[#55443d]">{formatReasonLabel(event.reason)}</span>
              <span className={`font-bold shrink-0 ${event.delta > 0 ? "text-[#556138]" : "text-[#ba1a1a]"}`}>
                {event.delta > 0 ? "+" : ""}
                {event.delta}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ProfileRightSidebar() {
  const [scoreVisible, setScoreVisible] = useState(false);
  const [repInfo, setRepInfo] = useState<ReputationInfo | null>(null);
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const isSeller = !isAdmin && hasSellerConsoleAccess(user);

  useEffect(() => {
    authApi
      .reputation()
      .then((res) => setRepInfo(res.data))
      .catch(() => undefined);
  }, []);

  const buyerScore = Math.max(0, Math.min(100, Math.round(repInfo?.score ?? user?.reputation ?? 100)));

  useEffect(() => {
    const t = setTimeout(() => setScoreVisible(true), 600);
    return () => clearTimeout(t);
  }, []);

  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = scoreVisible
    ? circumference - (buyerScore / 100) * circumference
    : circumference;


  return (
    <aside className="w-full md:w-[320px] flex-shrink-0 flex flex-col gap-5">
      <div className="bg-white rounded-[20px] shadow-[0_10px_40px_-10px_rgba(43,33,24,0.08)] border border-[#dbc1b9]/30 p-6 flex flex-col items-center text-center">
        <div className="relative w-[120px] h-[120px] flex items-center justify-center mb-4">
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r={radius} fill="none" stroke="#f2dfd1" strokeWidth="6" />
            <circle
              cx="50" cy="50" r={radius} fill="none"
              stroke="#6d7a4f" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={circumference} strokeDashoffset={dashOffset}
              style={{ transition: "stroke-dashoffset 1.2s ease-out" }}
            />
          </svg>
          <span className="font-[family-name:var(--font-playfair)] text-[40px] font-bold text-[#231a11] relative z-10 leading-none">
            {buyerScore}
          </span>
        </div>

        <h3 className="text-[11px] font-semibold text-[#231a11] uppercase tracking-[0.08em] mb-2 flex items-center gap-1.5">
          Buyer Score
          <span className="material-symbols-outlined text-[15px] text-[#6d7a4f]" style={{ fontVariationSettings: "'FILL' 0" }}>
            verified_user
          </span>
        </h3>
        <p className="text-[13px] text-[#55443d] leading-relaxed">
          Điểm thay đổi theo hành vi mua và bán của bạn.
        </p>
      </div>

      <ReputationPanel info={repInfo} />

      {isAdmin ? (
        <div className="relative rounded-[20px] p-6 border border-[#231a11]/15 bg-[#f8e5d6]/60 overflow-hidden">
          <div className="relative z-10">
            <div className="w-10 h-10 rounded-full bg-[#231a11] text-white flex items-center justify-center mb-4 shadow-sm">
              <span className="material-symbols-outlined text-[20px]">admin_panel_settings</span>
            </div>
            <h3 className="font-[family-name:var(--font-playfair)] text-[20px] font-semibold text-[#231a11] mb-2 leading-snug">
              Admin Console
            </h3>
            <p className="text-[13px] text-[#55443d] mb-5 leading-relaxed">
              Quản trị người dùng, duyệt/quản lý Shop, xác nhận đơn hàng &amp; giải ngân sàn.
            </p>
            <Link
              href="/admin"
              className="block w-full text-center font-semibold text-[13px] tracking-wide bg-[#231a11] text-white py-3 px-4 rounded-full hover:bg-[#3a2d20] transition-colors shadow-sm"
            >
              Mở Admin Dashboard
            </Link>
          </div>
        </div>
      ) : isSeller ? (
        <div className="relative rounded-[20px] p-6 border border-[#becc9b]/50 bg-[#dae9b5]/20 overflow-hidden group">
          <div className="absolute top-0 right-0 -mt-3 -mr-3 opacity-[0.10] group-hover:scale-110 transition-transform duration-700 text-[#556138]">
            <span className="material-symbols-outlined text-[96px]">verified</span>
          </div>
          <div className="relative z-10">
            <div className="w-10 h-10 rounded-full bg-[#556138] text-white flex items-center justify-center mb-4 shadow-sm">
              <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>storefront</span>
            </div>
            <h3 className="font-[family-name:var(--font-playfair)] text-[20px] font-semibold text-[#3a0b00] mb-2 leading-snug">
              Shop Owner Console
            </h3>
            <p className="text-[13px] text-[#55443d] mb-5 leading-relaxed">
              Quản lý kho sản phẩm, đơn hàng, tin nhắn khách và báo cáo doanh thu của shop.
            </p>
            <div className="flex flex-col gap-2">
              <Link
                href="/seller/dashboard"
                className="block w-full text-center font-semibold text-[13px] tracking-wide bg-[#556138] text-white py-3 px-4 rounded-full hover:bg-[#6d7a4f] transition-colors shadow-sm"
              >
                Vào Seller Dashboard
              </Link>
              <Link
                href="/seller/products/new"
                className="block w-full text-center font-semibold text-[13px] tracking-wide border border-[#556138]/35 text-[#3d4a22] py-2.5 px-4 rounded-full hover:bg-white/70 transition-colors"
              >
                Đăng bài mới
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative rounded-[20px] p-6 border border-[#dbc1b9]/45 bg-[#fff1e8]/70 overflow-hidden">
          <div className="relative z-10">
            <div className="w-10 h-10 rounded-full bg-[#974226] text-white flex items-center justify-center mb-4 shadow-sm">
              <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: "'FILL' 1" }}>
                shopping_bag
              </span>
            </div>
            <h3 className="font-[family-name:var(--font-playfair)] text-[20px] font-semibold text-[#3a0b00] mb-2 leading-snug">
              Trung tâm Người mua
            </h3>
            <p className="text-[13px] text-[#55443d] mb-4 leading-relaxed">
              Mua sắm an toàn qua Escrow, đặt giá đấu giá, giữ món 1 giờ và nhắn tin trực tiếp với shop. Muốn mở shop bán hàng, vui lòng liên hệ Admin để được cấp quyền Seller.
            </p>
            <div className="flex flex-col gap-2">
              <Link
                href="/shop"
                className="block w-full text-center font-semibold text-[13px] tracking-wide bg-[#974226] text-white py-2.5 px-4 rounded-full hover:bg-[#b65a3c] transition-colors shadow-sm"
              >
                Khám phá Bảng tin
              </Link>
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/cart"
                  className="text-center font-semibold text-xs border border-[#dbc1b9] bg-white text-[#231a11] py-2 px-3 rounded-full hover:bg-[#fff8f5] transition-colors"
                >
                  Giỏ hàng
                </Link>
                <Link
                  href="/messages"
                  className="text-center font-semibold text-xs border border-[#dbc1b9] bg-white text-[#231a11] py-2 px-3 rounded-full hover:bg-[#fff8f5] transition-colors"
                >
                  Tin nhắn
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-[20px] shadow-[0_10px_40px_-10px_rgba(43,33,24,0.08)] border border-[#dbc1b9]/30 p-6">
        <h3 className="text-[11px] font-semibold text-[#231a11] uppercase tracking-[0.08em] mb-4 border-b border-[#f2dfd1] pb-3">
          Account Details
        </h3>
        <div className="flex flex-col gap-4">
          {[
            { label: "Email", value: maskEmail(user?.email), action: "View" },
            { label: "Phone", value: maskPhone(user?.phone), action: "Edit" },
            { label: "Address", value: user?.address || "Not provided", action: "Edit", italic: !user?.address },
            { label: "Payout Method", value: isSeller ? "Linked" : "Not Linked", action: isSeller ? "View" : "Link", italic: !isSeller },
          ].map(({ label, value, action, italic }) => (
            <div key={label} className="flex justify-between items-center gap-4">
              <div className="min-w-0">
                <span className="block text-[11px] font-semibold text-[#88726c] mb-0.5 tracking-wide uppercase">
                  {label}
                </span>
                <span className={`block text-[14px] text-[#231a11] truncate ${italic ? "italic text-[#88726c]" : ""}`}>
                  {value}
                </span>
              </div>
              <a href="/profile#settings" className="text-[12px] font-semibold text-[#974226] hover:underline underline-offset-4">
                {action}
              </a>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
