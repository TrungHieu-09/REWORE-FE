"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { hasSellerConsoleAccess, useAuth } from "@/app/context/AuthContext";
import { apiAssetUrl, bidsApi, holdsApi, ordersApi, wishlistApi, type Bid, type Order } from "@/app/lib/api";

const ORDER_STATUS_VI: Record<string, string> = {
  PENDING: "Chờ thanh toán",
  CONFIRMED: "Đã thanh toán",
  PAID: "Đã thanh toán",
  SHIPPED: "Đang giao",
  DELIVERED: "Đã giao",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã huỷ",
  REFUNDED: "Đã hoàn tiền",
};

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

const statusColor = "bg-[#f2dfd1]/80 text-[#55443d] border border-[#dbc1b9]/60";

export default function TabOverview() {
  const { user } = useAuth();
  const isSeller = user?.role !== "ADMIN" && hasSellerConsoleAccess(user);
  const [bids, setBids] = useState<Bid[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlistTotal, setWishlistTotal] = useState(0);
  const [holdTotal, setHoldTotal] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      bidsApi.myBids({ limit: 5 }),
      ordersApi.list({ role: "buyer", limit: 5 }),
      wishlistApi.list({ limit: 1 }),
      holdsApi.mine(),
    ]).then(([bidResult, orderResult, wishResult, holdResult]) => {
      if (cancelled) return;
      if (bidResult.status === "fulfilled") setBids(bidResult.value.data);
      if (orderResult.status === "fulfilled") setOrders(orderResult.value.data);
      if (wishResult.status === "fulfilled") {
        setWishlistTotal(wishResult.value.meta?.total ?? wishResult.value.data.length);
      }
      if (holdResult.status === "fulfilled") setHoldTotal(holdResult.value.data.length);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const recentActivity = useMemo(() => {
    const bidItems = bids.map((bid) => ({
      id: `bid-${bid.id}`,
      title: `Ra giá — ${bid.auction?.product?.title ?? "Phiên đấu giá"}`,
      time: formatDate(bid.createdAt),
      status: bid.isWinning ? "Đang dẫn đầu" : "Bị vượt giá",
      imageUrl: apiAssetUrl(bid.auction?.product?.images?.[0]),
      href: bid.auctionId ? `/auctions/live?auctionId=${bid.auctionId}` : "/auctions",
    }));

    const orderItems = orders.map((order) => ({
      id: `order-${order.id}`,
      href: `/orders/${order.id}`,
      title: `Đơn hàng — ${order.product?.title ?? "Sản phẩm"}`,
      time: formatDate(order.createdAt),
      status: ORDER_STATUS_VI[order.status] ?? order.status,
      imageUrl: apiAssetUrl(order.product?.images?.[0]),
    }));

    return [...bidItems, ...orderItems].slice(0, 5);
  }, [bids, orders]);

  const stats = isSeller
    ? [
        { label: "Đơn đã mua", value: String(orders.length) },
        { label: "Đang đấu giá", value: String(bids.filter((bid) => bid.auction?.status === "LIVE").length) },
        { label: "Shop đã bán", value: String(user?.totalSales ?? 0) },
      ]
    : [
        { label: "Đơn đã mua", value: String(orders.length) },
        { label: "Đang đấu giá", value: String(bids.filter((bid) => bid.auction?.status === "LIVE").length) },
        { label: "Đang giữ / Đã lưu", value: `${holdTotal} / ${wishlistTotal}` },
      ];

  return (
    <div className="flex flex-col gap-8 opacity-0 animate-fade-in-up">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="bg-white rounded-xl p-5 border border-[#dbc1b9]/30 shadow-[0_4px_16px_-4px_rgba(43,33,24,0.06)] flex flex-col justify-between h-24 hover:shadow-md transition-shadow"
          >
            <span className="text-[11px] font-semibold text-[#88726c] uppercase tracking-[0.08em]">
              {stat.label}
            </span>
            <span className="font-[family-name:var(--font-playfair)] text-[26px] font-semibold text-[#231a11] leading-none">
              {stat.value}
            </span>
          </div>
        ))}
      </div>

      <section>
        <h2 className="font-[family-name:var(--font-playfair)] text-[22px] font-semibold text-[#231a11] mb-5">
          Recent Activity
        </h2>
        <div className="bg-white rounded-[20px] shadow-[0_10px_40px_-10px_rgba(43,33,24,0.07)] border border-[#dbc1b9]/30 overflow-hidden">
          {recentActivity.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#88726c]">
              No recent activity from the API yet.
            </div>
          ) : recentActivity.map((item, i) => (
            <Link
              key={item.id}
              href={item.href || "/profile#orders"}
              className={`flex items-center gap-4 p-4 group hover:bg-[#fff8f5] transition-colors ${
                i < recentActivity.length - 1 ? "border-b border-[#f2dfd1]" : ""
              }`}
            >
              <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 bg-[#feeadc] relative">
                {item.imageUrl ? (
                  <Image
                    src={item.imageUrl}
                    alt={item.title}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <div className="admin-image-placeholder h-full">
                    <span className="material-symbols-outlined">image_not_supported</span>
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-[14px] font-semibold text-[#231a11] truncate group-hover:text-[#974226] transition-colors">
                  {item.title}
                </h3>
                <p className="text-[12px] text-[#88726c] mt-0.5">{item.time}</p>
              </div>
              <div className="shrink-0 flex items-center gap-2">
                <span className={`inline-block px-3 py-1 rounded-full text-[11px] font-semibold ${statusColor}`}>
                  {item.status}
                </span>
                <span className="hidden sm:inline-flex items-center text-[12px] font-semibold text-[#974226] group-hover:underline">
                  Xem chi tiết
                  <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
