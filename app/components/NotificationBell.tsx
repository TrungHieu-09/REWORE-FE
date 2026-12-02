"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { notificationsApi, type AppNotification } from "../lib/api";

const ICONS: Record<string, string> = {
  ORDER_NEW: "shopping_bag",
  ORDER_BUYER_PAID: "payments",
  ORDER_PAID: "verified",
  ORDER_SHIPPED: "local_shipping",
  ORDER_CANCELLED: "cancel",
  ORDER_DELIVERED: "inventory",
  ORDER_COMPLETED: "task_alt",
  WALLET_TOPUP: "account_balance_wallet",
  WITHDRAW_DONE: "account_balance_wallet",
  WITHDRAW_REJECTED: "block",
  PRODUCT_APPROVED: "check_circle",
  PRODUCT_REJECTED: "report",
};

const timeAgo = (iso: string) => {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Vừa xong";
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  return `${Math.floor(hours / 24)} ngày trước`;
};

export default function NotificationBell({ enabled = true }: { enabled?: boolean }) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    notificationsApi
      .list()
      .then((res) => {
        setItems(res.data);
        setUnread(res.unread);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    load();
    const timer = window.setInterval(load, 15000);
    return () => window.clearInterval(timer);
  }, [enabled, load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const readAll = async () => {
    setItems((list) => list.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    setUnread(0);
    await notificationsApi.readAll().catch(() => undefined);
  };

  const openItem = (item: AppNotification) => {
    setOpen(false);
    if (!item.readAt) {
      setItems((list) => list.map((entry) => (entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry)));
      setUnread((n) => Math.max(0, n - 1));
      void notificationsApi.read(item.id).catch(() => undefined);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Thông báo"
        aria-haspopup="menu"
        aria-expanded={open}
        className="relative p-2.5 rounded-full hover:bg-[#f2dfd1]/50 transition-all text-[#55433d] hover:text-[#231a11]"
      >
        <span className="material-symbols-outlined text-[20px]">notifications</span>
        {unread > 0 && (
          <span className="tabular-nums absolute -top-0.5 -right-0.5 bg-[#974226] text-white text-[10px] font-bold h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-[360px] max-w-[calc(100vw-24px)] bg-white rounded-2xl border border-[#dbc1b9]/50 shadow-lg z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#f2dfd1]">
            <span className="text-sm font-bold text-[#231a11]">Thông báo</span>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="text-xs font-semibold text-[#974226] hover:underline">
                Đánh dấu đã đọc
              </button>
            )}
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-[#88726c]">Chưa có thông báo nào.</p>
            ) : (
              items.map((item) => {
                const content = (
                  <div className={`flex gap-3 px-4 py-3 hover:bg-[#fff8f5] ${item.readAt ? "" : "bg-[#fff2de]/60"}`}>
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ffdbd0] text-[#974226]">
                      <span className="material-symbols-outlined text-[18px]">{ICONS[item.type] ?? "notifications"}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-[#231a11]">{item.title}</span>
                      {item.body && <span className="block text-xs text-[#55433d] leading-snug">{item.body}</span>}
                      <span className="block text-[11px] text-[#88726c] mt-0.5">{timeAgo(item.createdAt)}</span>
                    </span>
                    {!item.readAt && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#974226]" />}
                  </div>
                );
                return item.link ? (
                  <Link key={item.id} href={item.link} onClick={() => openItem(item)} className="block border-b border-[#f2dfd1]/60 last:border-b-0">
                    {content}
                  </Link>
                ) : (
                  <button key={item.id} type="button" onClick={() => openItem(item)} className="block w-full text-left border-b border-[#f2dfd1]/60 last:border-b-0">
                    {content}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
