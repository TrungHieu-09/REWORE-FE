"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { getRoleHomeRoute, useAuth } from "@/app/context/AuthContext";
import { conversationsApi } from "@/app/lib/api";
import { useSellerSync } from "@/app/lib/seller-sync";
import { SidebarNav } from "./SidebarNav";

export function AdminShell({
  children,
  pendingSellers = 0,
  openReports = 0,
  unreadMessages,
}: {
  children: ReactNode;
  pendingSellers?: number;
  openReports?: number;
  unreadMessages?: number;
}) {
  const router = useRouter();
  const { isLoggedIn, isLoading, logout, user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [liveUnreadMessages, setLiveUnreadMessages] = useState(0);

  useEffect(() => {
    if (!isLoggedIn || !isAdmin || unreadMessages !== undefined) return;
    let cancelled = false;

    const refresh = () => {
      conversationsApi
        .unreadCount()
        .then((res) => {
          if (!cancelled) setLiveUnreadMessages(res.data.unread);
        })
        .catch(() => undefined);
    };

    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isAdmin, isLoggedIn, unreadMessages]);

  useSellerSync(() => {
    if (!isLoggedIn || !isAdmin || unreadMessages !== undefined) return;
    conversationsApi
      .unreadCount()
      .then((res) => setLiveUnreadMessages(res.data.unread))
      .catch(() => undefined);
  }, isLoggedIn && isAdmin && unreadMessages === undefined);

  useEffect(() => {
    if (isLoading) return;
    if (!isLoggedIn) {
      router.replace("/login");
      return;
    }
    if (!isAdmin) {
      router.replace(getRoleHomeRoute(user));
    }
  }, [isAdmin, isLoading, isLoggedIn, router, user]);

  if (isLoading || !isLoggedIn || !isAdmin) {
    return (
      <div className="admin-root">
        <nav className="navbar" id="admin-navbar">
          <div className="nav-inner">
            <Link href="/" className="brand">REWORE</Link>
            <div className="admin-top-user">
              <span className="admin-role-pill">Admin</span>
            </div>
          </div>
        </nav>
        <main className="admin-main admin-auth-check">
          <div className="admin-skeleton-card" />
          <div className="admin-skeleton-card" />
        </main>
      </div>
    );
  }

  return (
    <div className="admin-root">
      <nav className="navbar" id="admin-navbar">
        <div className="nav-inner">
          <Link href="/admin" className="brand">REWORE</Link>
          <div className="admin-top-user">
            <span className="admin-role-pill">Admin</span>
            <button type="button" className="admin-logout-btn" onClick={logout}>
              <span className="material-symbols-outlined">logout</span>
              Log out
            </button>
          </div>
        </div>
      </nav>

      <div className="admin-layout">
        <SidebarNav
          pendingSellers={pendingSellers}
          openReports={openReports}
          unreadMessages={unreadMessages ?? liveUnreadMessages}
        />
        <main className="admin-main">{children}</main>
      </div>
    </div>
  );
}
