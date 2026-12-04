"use client";

import { useEffect, useState } from "react";
import { adminApi, conversationsApi } from "@/app/lib/api";
import { useSellerSync } from "@/app/lib/seller-sync";

export function useAdminBadges() {
  const [badges, setBadges] = useState({ pendingSellers: 0, openReports: 0, unreadMessages: 0 });

  useEffect(() => {
    let cancelled = false;

    const refresh = () => {
      Promise.allSettled([
        adminApi.sellerApplications({ status: "PENDING", limit: 1 }),
        adminApi.reports({ status: "OPEN", limit: 1 }),
        conversationsApi.unreadCount(),
      ]).then(([sellerResult, reportResult, unreadResult]) => {
        if (cancelled) return;

        setBadges({
          pendingSellers: sellerResult.status === "fulfilled" ? sellerResult.value.meta.total : 0,
          openReports: reportResult.status === "fulfilled" ? reportResult.value.meta.total : 0,
          unreadMessages: unreadResult.status === "fulfilled" ? unreadResult.value.data.unread : 0,
        });
      });
    };

    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  useSellerSync(() => {
    conversationsApi
      .unreadCount()
      .then((res) => setBadges((prev) => ({ ...prev, unreadMessages: res.data.unread })))
      .catch(() => undefined);
  }, true);

  return badges;
}
