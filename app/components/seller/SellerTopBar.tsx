"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { useUnreadMessages } from "../../hooks/useUnreadMessages";
import { shopInitials, useSellerShop } from "./SellerShopProvider";

export default function SellerTopBar() {
  const { profile, stats } = useSellerShop();
  const { isLoggedIn, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const showSearch = pathname?.startsWith("/seller/browse") ?? false;
  const urlQuery = searchParams.get("q") ?? "";
  const [searchText, setSearchText] = useState(urlQuery);

  // Giữ ô tìm kiếm khớp với từ khoá đang tìm trên trang Xem hàng.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchText(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const unreadMessages = useUnreadMessages(isLoggedIn);
  const shopName = profile?.shopName ?? "Cửa hàng của tôi";
  const feeLabel = `Phí sàn ${stats?.platformFees.rate ?? 5}%`;
  const pendingOrders = stats?.orders.byStatus.PENDING ?? 0;

  return (
    <header className="sticky top-0 z-40 bg-[#fff8f5] border-b border-[#dbc1b9]/30 flex justify-between items-center h-16 px-6">
      {/* Left: Search (chỉ hiện ở tab Xem hàng) */}
      {showSearch ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = searchText.trim();
            router.push(q ? `/seller/browse?q=${encodeURIComponent(q)}` : "/seller/browse");
          }}
          className="relative w-96"
        >
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-[#88726c] text-[20px]">
            search
          </span>
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm món đồ trên sàn..."
            className="w-full pl-10 pr-4 py-2 bg-white rounded-full border border-[#dbc1b9]/50 text-[14px] placeholder:text-[#88726c] text-[#231a11] focus:outline-none focus:ring-1 focus:ring-[#231a11] focus:border-[#231a11] transition-all shadow-sm"
          />
        </form>
      ) : (
        <div />
      )}

      {/* Right: Actions */}
      <div className="flex items-center gap-3">
        {/* Notifications */}
        <Link
          href="/seller/orders"
          className="relative p-2.5 rounded-full hover:bg-[#f2dfd1]/50 transition-all text-[#55433d] hover:text-[#231a11]"
          title={pendingOrders > 0 ? `${pendingOrders} đơn đang chờ xử lý` : "Không có đơn chờ xử lý"}
        >
          <span className="material-symbols-outlined text-[20px]">notifications</span>
          {pendingOrders > 0 && <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#974226]" />}
        </Link>

        {/* Messages */}
        <Link
          href="/seller/messages"
          className="relative p-2.5 rounded-full hover:bg-[#f2dfd1]/50 transition-all text-[#55433d] hover:text-[#231a11]"
          title="Tin nhắn khách hàng"
        >
          <span className="material-symbols-outlined text-[20px]">chat</span>
          {unreadMessages > 0 && (
            <span className="tabular-nums absolute -top-0.5 -right-0.5 bg-[#974226] text-white text-[10px] font-bold h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center">
              {unreadMessages > 9 ? "9+" : unreadMessages}
            </span>
          )}
        </Link>

        <div className="h-6 w-px bg-[#dbc1b9]/40 mx-1" />

        {/* Account */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={open}
            className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-full hover:bg-[#f2dfd1]/50 transition-all"
          >
            <div className="w-8 h-8 rounded-full bg-[#ffdbd0] border border-[#dbc1b9] flex items-center justify-center text-[#974226] font-bold text-xs">
              {shopInitials(shopName)}
            </div>
            <div className="text-left hidden sm:block">
              <span className="block text-[13px] font-bold text-[#231a11] leading-tight">{shopName}</span>
              <span className="block text-[11px] text-[#88726c] leading-tight">{feeLabel}</span>
            </div>
            <span className={`material-symbols-outlined text-[#88726c] text-[18px] transition-transform ${open ? "rotate-180" : ""}`}>expand_more</span>
          </button>
          {open && (
            <div role="menu" className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl border border-[#dbc1b9]/50 shadow-lg py-2 z-50">
              <Link href="/seller/profile" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#231a11] hover:bg-[#fff8f5]">
                <span className="material-symbols-outlined text-[18px]">storefront</span>Hồ sơ shop
              </Link>
              <Link href="/seller/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-[#231a11] hover:bg-[#fff8f5]">
                <span className="material-symbols-outlined text-[18px]">settings</span>Cài đặt shop
              </Link>
              <button
                type="button"
                onClick={() => { setOpen(false); void logout(); }}
                className="w-full text-left flex items-center gap-2.5 px-4 py-2 text-sm text-[#ba1a1a] hover:bg-[#fff8f5] border-t border-[#dbc1b9]/30 mt-1"
              >
                <span className="material-symbols-outlined text-[18px]">logout</span>Đăng xuất
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
