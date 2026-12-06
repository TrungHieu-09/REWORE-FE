"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import UserAvatar from "../../components/UserAvatar";
import { useSellerShop } from "../../components/seller/SellerShopProvider";
import { useAuth } from "../../context/AuthContext";
import { ApiError, authApi, usersApi, type ReputationInfo } from "../../lib/api";

const formatVnd = (amount: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);

const REASON_LABELS: Record<string, string> = {
  HOLD_EXPIRED: "Giữ hàng quá 1 giờ không mua",
  HOLD_CONVERTED: "Mua sản phẩm đang giữ trong 1 giờ",
  COMPLETED_ORDER: "Hoàn tất đơn hàng",
  PAID_ON_TIME: "Thanh toán đúng hạn",
  CANCELLED_UNPAID: "Huỷ / quá hạn thanh toán đơn",
  UNPAID_ORDER: "Người mua không thanh toán",
  AUCTION_UNPAID: "Thắng đấu giá nhưng không thanh toán",
  SELLER_CANCEL_PAID: "Huỷ đơn đã được thanh toán",
  LATE_SHIPMENT: "Giao hàng quá hạn",
  SHIP_OVERDUE: "Giao hàng quá hạn",
  ORDER_COMPLETED: "Đơn hàng hoàn tất",
  ADMIN_ADJUST: "Admin điều chỉnh",
};

const maskAccount = (value?: string) => (value && value.length > 4 ? `••••${value.slice(-4)}` : value || "Chưa cập nhật");

const memberSince = (iso?: string) =>
  iso ? new Intl.DateTimeFormat("vi-VN", { month: "long", year: "numeric" }).format(new Date(iso)) : "";

// Hồ sơ của người bán: tách biệt với trang cá nhân của người dùng thường (/profile).
export default function SellerProfilePage() {
  const { user, refreshMe } = useAuth();
  const { profile, stats, loading } = useSellerShop();
  const [reputation, setReputation] = useState<ReputationInfo | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    authApi.reputation().then((res) => setReputation(res.data)).catch(() => undefined);
  }, []);

  const shopName = profile?.shopName ?? user?.sellerShopName ?? user?.name ?? "Cửa hàng của tôi";
  const score = Math.max(0, Math.min(100, Math.round(reputation?.score ?? user?.reputation ?? 0)));
  const radius = 45;
  const circumference = 2 * Math.PI * radius;

  const changeAvatar = async (file?: File) => {
    if (!file) return;
    setAvatarBusy(true);
    setNotice(null);
    try {
      await usersApi.uploadAvatar(file);
      await refreshMe();
      setNotice({ ok: true, text: "Đã cập nhật ảnh đại diện." });
    } catch (err) {
      setNotice({ ok: false, text: err instanceof ApiError ? err.message : "Không thể tải ảnh lên." });
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const cards = [
    { label: "Sản phẩm", value: stats ? String(stats.products.total) : "—", icon: "inventory_2" },
    { label: "Đơn hoàn tất", value: stats ? String(stats.orders.byStatus.COMPLETED ?? 0) : "—", icon: "task_alt" },
    { label: "Doanh thu", value: stats ? formatVnd(stats.revenue.total) : "—", icon: "payments" },
    { label: "Tiền sàn sẽ chuyển", value: stats ? formatVnd(stats.payout.pending) : "—", icon: "account_balance_wallet" },
  ];

  return (
    <div className="max-w-5xl mx-auto py-8 space-y-6">
      <div className="flex items-center gap-2 text-[13px] text-[#88726c]">
        <Link href="/seller/dashboard" className="hover:text-[#974226] font-medium">Dashboard</Link>
        <span className="material-symbols-outlined text-[14px]">chevron_right</span>
        <span className="text-[#231a11] font-semibold">Hồ sơ shop</span>
      </div>

      {notice && (
        <p className={`rounded-xl px-4 py-3 text-sm ${notice.ok ? "bg-[#dae9b5]/60 text-[#3f4b25]" : "bg-[#ffdad6] text-[#93000a]"}`} role="status">
          {notice.text}
        </p>
      )}

      {/* Thẻ đầu trang: ảnh, tên shop, điểm uy tín */}
      <section className="relative overflow-hidden bg-white rounded-[24px] border border-[#dbc1b9]/30 shadow-[0_10px_40px_-10px_rgba(43,33,24,0.08)] p-7 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6">
        <div className="absolute -top-20 -right-16 w-60 h-60 rounded-full bg-[#dae9b5]/40 blur-3xl pointer-events-none" />
        <div className="relative shrink-0 z-10">
          <UserAvatar name={shopName} avatar={user?.avatar} size={112} className="border border-[#dbc1b9]/40 shadow-sm" />
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => changeAvatar(e.target.files?.[0])} />
          <button
            type="button"
            disabled={avatarBusy}
            onClick={() => fileRef.current?.click()}
            className="absolute -bottom-1 -right-1 w-9 h-9 rounded-full bg-[#974226] text-white flex items-center justify-center shadow-md hover:bg-[#b65a3c] disabled:opacity-60"
            aria-label="Đổi ảnh đại diện"
            title="Đổi ảnh đại diện"
          >
            <span className="material-symbols-outlined text-[18px]">photo_camera</span>
          </button>
        </div>

        <div className="flex-1 text-center sm:text-left z-10 min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#556138] mb-1">Chủ cửa hàng · Seller</p>
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl sm:text-4xl font-bold text-[#231a11] leading-tight break-words">{shopName}</h1>
          <p className="text-sm text-[#55443d] mt-1">
            {user?.email} {user?.createdAt ? `· Tham gia ${memberSince(user.createdAt)}` : ""}
          </p>
          {profile?.user.bio ? (
            <p className="text-sm text-[#231a11] mt-3 max-w-xl whitespace-pre-line">{profile.user.bio}</p>
          ) : (
            <p className="text-sm text-[#88726c] mt-3">Chưa có giới thiệu shop. Thêm vài dòng ở phần cài đặt để khách hiểu hơn về shop.</p>
          )}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mt-5">
            <Link href="/seller/settings" className="px-5 py-2 rounded-full border border-[#974226] text-[#974226] text-[13px] font-semibold hover:bg-[#974226] hover:text-white transition-colors">
              Chỉnh sửa shop
            </Link>
            <Link href={user?.id ? `/shop?sellerId=${encodeURIComponent(user.id)}` : "/shop"} className="px-5 py-2 rounded-full bg-[#556138] text-white text-[13px] font-semibold hover:bg-[#6d7a4f] transition-colors inline-flex items-center gap-1.5">
              Xem gian hàng
              <span className="material-symbols-outlined text-[16px]">north_east</span>
            </Link>
          </div>
        </div>

        <div className="relative z-10 w-[104px] h-[104px] flex items-center justify-center shrink-0" title="Điểm uy tín người bán">
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r={radius} fill="none" stroke="#f2dfd1" strokeWidth="6" />
            <circle cx="50" cy="50" r={radius} fill="none" stroke="#6d7a4f" strokeWidth="6" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={circumference - (score / 100) * circumference} />
          </svg>
          <div className="text-center leading-tight">
            <span className="font-[family-name:var(--font-playfair)] text-[30px] font-bold text-[#231a11]">{score}</span>
            <span className="block text-[9px] font-bold uppercase tracking-wider text-[#88726c]">Uy tín</span>
          </div>
        </div>
      </section>

      {/* Chỉ số hoạt động */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-[#dbc1b9]/30 p-5 shadow-[0_4px_16px_-4px_rgba(43,33,24,0.06)]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-semibold text-[#88726c] uppercase tracking-[0.08em]">{card.label}</span>
              <span className="material-symbols-outlined text-[20px] text-[#974226]">{card.icon}</span>
            </div>
            <p className="font-[family-name:var(--font-playfair)] text-[24px] font-semibold text-[#231a11] leading-none break-words">{loading ? "…" : card.value}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Thông tin shop */}
        <section className="bg-white rounded-2xl border border-[#dbc1b9]/30 p-6 space-y-4">
          <h2 className="text-[11px] font-semibold text-[#231a11] uppercase tracking-[0.08em] border-b border-[#f2dfd1] pb-3">Thông tin shop</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-[#88726c]">Tên shop</dt><dd className="font-semibold text-right">{shopName}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#88726c]">Địa chỉ gửi hàng</dt><dd className="font-semibold text-right">{profile?.pickupAddress || "Chưa cập nhật"}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#88726c]">Ngân hàng nhận tiền</dt><dd className="font-semibold text-right">{profile?.bankName || "Chưa cập nhật"}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#88726c]">Số tài khoản</dt><dd className="font-semibold text-right font-mono">{maskAccount(profile?.bankAccountNumber)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#88726c]">Chủ tài khoản</dt><dd className="font-semibold text-right">{profile?.bankAccountName || "Chưa cập nhật"}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-[#88726c]">Phí sàn</dt><dd className="font-semibold text-right">{stats ? `${stats.platformFees.rate}% mỗi đơn hoàn tất` : "—"}</dd></div>
          </dl>
          {(!profile?.bankAccountNumber || !profile?.bankName) && (
            <p className="rounded-xl bg-[#fff2de] px-4 py-3 text-xs text-[#8b4c09]">
              Chưa có tài khoản nhận tiền nên sàn chưa chuyển được tiền cho bạn. <Link href="/seller/settings" className="font-semibold underline">Cập nhật ngay</Link>
            </p>
          )}
        </section>

        {/* Điểm uy tín */}
        <section className="bg-white rounded-2xl border border-[#dbc1b9]/30 p-6 space-y-4">
          <h2 className="text-[11px] font-semibold text-[#231a11] uppercase tracking-[0.08em] border-b border-[#f2dfd1] pb-3">Điểm uy tín người bán</h2>
          <p className="text-[13px] text-[#55443d] leading-relaxed">
            Mọi tài khoản bắt đầu từ 100 điểm. Điểm tăng khi hoàn tất đơn và giảm khi huỷ đơn đã thanh toán hoặc giao hàng trễ. Cần từ <strong>{reputation?.minToSell ?? 60}</strong> điểm để đăng bán.
          </p>
          {!reputation || reputation.events.length === 0 ? (
            <p className="text-[13px] text-[#88726c]">Chưa có biến động điểm nào.</p>
          ) : (
            <ul className="space-y-2.5">
              {reputation.events.slice(0, 6).map((event) => (
                <li key={event.id} className="flex items-start justify-between gap-3 text-[13px]">
                  <span className="text-[#55443d]">{REASON_LABELS[event.reason] ?? event.reason}</span>
                  <span className={`font-bold shrink-0 ${event.delta > 0 ? "text-[#556138]" : "text-[#ba1a1a]"}`}>
                    {event.delta > 0 ? "+" : ""}
                    {event.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Lối tắt */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { href: "/seller/inventory", label: "Kho hàng", icon: "inventory_2" },
          { href: "/seller/orders", label: "Đơn bán", icon: "receipt_long" },
          { href: "/seller/reports", label: "Báo cáo", icon: "description" },
          { href: "/seller/settings", label: "Cài đặt shop", icon: "settings" },
        ].map((link) => (
          <Link key={link.href} href={link.href} className="flex items-center gap-2.5 rounded-2xl border border-[#dbc1b9]/30 bg-white px-4 py-3.5 text-[13px] font-semibold text-[#231a11] hover:border-[#974226] hover:text-[#974226] transition-colors">
            <span className="material-symbols-outlined text-[20px] text-[#974226]">{link.icon}</span>
            {link.label}
          </Link>
        ))}
      </section>
    </div>
  );
}
