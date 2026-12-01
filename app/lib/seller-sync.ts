"use client";

import { useEffect, useRef } from "react";

export const SELLER_SYNC_EVENT = "rewore:seller-sync";
const SYNC_STORAGE_KEY = "rewore_last_sync";

export function notifySellerDataChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new Event(SELLER_SYNC_EVENT));
    localStorage.setItem(SYNC_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
}

export function useSellerSync(onSync: () => void, enabled = true): void {
  const callbackRef = useRef(onSync);

  useEffect(() => {
    callbackRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const handleSync = () => callbackRef.current();
    const handleStorage = (e: StorageEvent) => {
      if (e.key === SYNC_STORAGE_KEY) {
        callbackRef.current();
      }
    };

    window.addEventListener(SELLER_SYNC_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleSync);

    return () => {
      window.removeEventListener(SELLER_SYNC_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleSync);
    };
  }, [enabled]);
}
