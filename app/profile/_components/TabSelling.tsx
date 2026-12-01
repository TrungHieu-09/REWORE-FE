"use client";

import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import MyListings from "@/app/sell/_components/MyListings";
import PayoutInfo from "@/app/sell/_components/PayoutInfo";
import SellForm from "@/app/sell/_components/SellForm";
import WalletPanel from "@/app/components/WalletPanel";
import SellOrders from "@/app/sell/_components/SellOrders";

const SUBTABS = [
  { key: "new", label: "Đăng bán", icon: "add_circle" },
  { key: "items", label: "Đồ đang bán", icon: "inventory_2" },
  { key: "orders", label: "Đơn cần giao", icon: "local_shipping" },
  { key: "wallet", label: "Ví", icon: "account_balance_wallet" },
  { key: "payout", label: "Nhận tiền", icon: "account_balance" },
] as const;
type SubTab = (typeof SUBTABS)[number]["key"];

// Bán hàng ngay trong trang cá nhân của người dùng. Tài khoản seller do admin cấp dùng giao diện quản lý shop riêng.
export default function TabSelling() {
  const { user } = useAuth();
  const [sub, setSub] = useState<SubTab>("new");
  const [refreshKey, setRefreshKey] = useState(0);

  if (user?.role === "SELLER" || user?.role === "ADMIN") {
    return (
      <div className="rounded-[20px] bg-white border border-[#f2dfd1] p-8 text-center space-y-3 opacity-0 animate-fade-in-up">
        <span className="material-symbols-outlined text-[44px] text-[#974226]">storefront</span>
        <p className="text-sm text-[#55443d]">Tài khoản của bạn dùng giao diện quản lý shop riêng.</p>
        <Link
          href={user.role === "ADMIN" ? "/admin" : "/seller/dashboard"}
          className="inline-block px-6 py-2.5 rounded-full bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c]"
        >
          {user.role === "ADMIN" ? "Vào trang quản trị" : "Vào quản lý shop"}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 opacity-0 animate-fade-in-up">
      <div>
        <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#231a11] mb-1">Bán hàng</h3>
        <p className="text-sm text-[#55443d]">Đăng món đồ cũ của bạn, theo dõi đơn và nhận tiền. Món đồ được admin duyệt rồi mới lên cửa hàng.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SUBTABS.map((item) => (
          <button
            key={item.key}
            onClick={() => setSub(item.key)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold transition-colors ${
              sub === item.key ? "bg-[#974226] text-white" : "bg-white border border-[#dbc1b9]/60 text-[#55443d] hover:border-[#974226]"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {sub === "new" && <SellForm stacked onPosted={() => setRefreshKey((value) => value + 1)} />}
      {sub === "items" && <MyListings refreshKey={refreshKey} />}
      {sub === "orders" && <SellOrders />}
      {sub === "wallet" && <WalletPanel />}
      {sub === "payout" && <PayoutInfo key={refreshKey} />}
    </div>
  );
}
