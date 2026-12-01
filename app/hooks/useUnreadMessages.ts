"use client";

import { useCallback, useEffect, useState } from "react";
import { conversationsApi } from "../lib/api";
import { useSellerSync } from "../lib/seller-sync";

// Số tin nhắn chưa đọc, cập nhật mỗi 30 giây và ngay khi dữ liệu hội thoại thay đổi.
export function useUnreadMessages(enabled: boolean) {
  const [unread, setUnread] = useState(0);

  const load = useCallback(() => {
    if (!enabled) return;
    conversationsApi
      .unreadCount()
      .then((res) => setUnread(res.data.unread))
      .catch(() => undefined);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const initialTimer = window.setTimeout(load, 0);
    const timer = window.setInterval(load, 30_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [enabled, load]);

  useSellerSync(load, enabled);

  return enabled ? unread : 0;
}
