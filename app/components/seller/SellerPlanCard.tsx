"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  ApiError,
  formatDateOnly,
  formatVnd,
  sellerSubscriptionApi,
  type SellerSubscriptionData,
  type SellerSubscriptionHistoryRow,
} from "../../lib/api";
import { notifySellerDataChanged, useSellerSync } from "../../lib/seller-sync";

export default function SellerPlanCard() {
  const { refreshMe } = useAuth();
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [history, setHistory] = useState<SellerSubscriptionHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedMonths, setSelectedMonths] = useState<number>(1);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [paymentInstruction, setPaymentInstruction] = useState<{
    qrUrl: string;
    amount: number;
    transferContent: string;
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadSubscription = useCallback(async () => {
    try {
      const res = await sellerSubscriptionApi.get();
      setSub(res.data);
      setHistory(res.history || []);
      if (res.data.pendingRequest && res.data.pendingPaymentInstruction) {
        setActiveRequestId((prev) => prev ?? res.data.pendingRequest!.id);
        setPaymentInstruction((prev) => prev ?? res.data.pendingPaymentInstruction!);
      }
      return res.data;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadSubscription();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadSubscription]);

  useSellerSync(loadSubscription, true);

  // Tự động kiểm tra khi VietQR đang mở để đồng bộ ngay nếu webhook vừa kích hoạt gói Premium.
  useEffect(() => {
    if (!pickerOpen || !activeRequestId) return;
    const timer = window.setInterval(async () => {
      const latest = await loadSubscription();
      if (latest?.effectivePlan === "PREMIUM" && !latest.pendingRequest) {
        setPickerOpen(false);
        setPaymentInstruction(null);
        setActiveRequestId(null);
        setFeedback({
          type: "ok",
          text: "Hệ thống đã nhận chuyển khoản VietQR và tự động kích hoạt gói Premium!",
        });
        await refreshMe();
        notifySellerDataChanged();
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeRequestId, loadSubscription, pickerOpen, refreshMe]);

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  const handleCreateQr = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await sellerSubscriptionApi.createRequest(selectedMonths);
      setActiveRequestId(res.data.id);
      setPaymentInstruction(res.paymentInstruction);
      await loadSubscription();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể tạo mã QR thanh toán.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!activeRequestId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await sellerSubscriptionApi.verifyPayment(activeRequestId);
      const activated = Boolean(res.verified || res.alreadyActivated || res.activated);
      setFeedback({
        type: activated ? "ok" : "err",
        text: res.message,
      });
      if (activated) {
        setPickerOpen(false);
        setPaymentInstruction(null);
        setActiveRequestId(null);
        await refreshMe();
        notifySellerDataChanged();
      }
      await loadSubscription();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Chưa xác nhận được giao dịch.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCancelPlan = async () => {
    if (!window.confirm("Bạn chắc chắn muốn hủy gói Premium về lại gói FREE ngay lập tức?")) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await sellerSubscriptionApi.cancelPlan();
      setFeedback({ type: "ok", text: res.message });
      await refreshMe();
      await loadSubscription();
      notifySellerDataChanged();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể hủy gói Premium.",
      });
    } finally {
      setBusy(false);
    }
  };

  const isPremium = sub?.effectivePlan === "PREMIUM";
  const expiresAt = sub?.subscriptionExpiresAt ?? sub?.expiresAt ?? null;
  const monthlyPrice = sub?.premiumMonthlyPrice ?? sub?.monthlyPriceVnd ?? 75000;
  const pricingOptions = sub?.durationPricing || [
    { months: 1, amount: monthlyPrice, label: "1 tháng" },
    { months: 3, amount: monthlyPrice * 3, label: "3 tháng" },
    { months: 6, amount: monthlyPrice * 6, label: "6 tháng" },
    { months: 12, amount: monthlyPrice * 12, label: "12 tháng" },
  ];

  return (
    <div className="bg-white rounded-2xl border border-[#dbc1b9]/30 p-8 shadow-sm space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2
              className="text-xl font-bold text-[#231a11]"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Seller Plan &amp; Premium
            </h2>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                isPremium
                  ? "bg-[#974226] text-white"
                  : sub?.isExpired
                  ? "bg-[#ffdad6] text-[#93000a]"
                  : "bg-[#ede1d2] text-[#55433d]"
              }`}
            >
              {isPremium ? "PREMIUM" : sub?.isExpired ? "EXPIRED" : "FREE"}
            </span>
          </div>
          <p className="text-xs text-[#655d52] mt-1">
            {isPremium
              ? `Không giới hạn đăng sản phẩm & mở đấu giá live đến ${
                  expiresAt ? formatDateOnly(expiresAt) : "Unlimited"
                }.`
              : `Gói FREE cho phép ${sub?.monthlyUsedCount ?? 0}/${
                  sub?.monthlyFreeProductLimit ?? 10
                } sản phẩm/tháng. Quét VietQR thanh toán để hệ thống tự động kích hoạt Premium ngay lập tức.`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerOpen((o) => !o)}
            className="px-4 py-2 rounded-xl bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold transition-colors"
          >
            {isPremium ? "Gia hạn Premium" : "Nâng cấp Premium"}
          </button>
          {isPremium && (
            <button
              type="button"
              disabled={busy}
              onClick={handleCancelPlan}
              className="px-4 py-2 rounded-xl border border-[#ba1a1a]/40 text-[#ba1a1a] hover:bg-[#ffdad6]/40 text-xs font-bold disabled:opacity-50"
            >
              Hủy gói
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs font-semibold ${
            feedback.type === "ok"
              ? "bg-[#e6efd2] text-[#3d4a22]"
              : "bg-[#ffdad6] text-[#93000a]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading && !sub ? (
        <p className="text-xs text-[#88726c]">Đang tải thông tin gói...</p>
      ) : null}

      {/* Collapsible Plan Duration + VietQR Panel */}
      {pickerOpen && (
        <div className="rounded-2xl border border-[#dbc1b9]/50 bg-[#fff8f5] p-5 space-y-4">
          {!paymentInstruction ? (
            <>
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#231a11] uppercase tracking-wider">
                  Chọn thời hạn gói Premium
                </p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="text-xs text-[#88726c] hover:text-[#231a11]"
                >
                  Đóng
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {pricingOptions.map((opt) => (
                  <button
                    key={opt.months}
                    type="button"
                    onClick={() => setSelectedMonths(opt.months)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      selectedMonths === opt.months
                        ? "border-[#974226] bg-white shadow-sm"
                        : "border-[#dbc1b9]/50 bg-white/50 hover:bg-white"
                    }`}
                  >
                    <p className="text-xs font-bold text-[#231a11]">{opt.label}</p>
                    <p className="text-sm font-extrabold text-[#974226] mt-0.5 tabular-nums">
                      {formatVnd(opt.amount)}
                    </p>
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateQr}
                className="w-full py-2.5 rounded-xl bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold disabled:opacity-60"
              >
                {busy ? "Đang tạo mã QR..." : "Tạo mã VietQR thanh toán cho Admin"}
              </button>
            </>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#231a11] uppercase tracking-wider">
                  Quét mã VietQR để chuyển khoản cho Admin
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentInstruction(null);
                    setActiveRequestId(null);
                  }}
                  className="text-xs font-semibold text-[#974226] hover:underline"
                >
                  Đổi gói khác
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start bg-white rounded-xl p-4 border border-[#dbc1b9]/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={paymentInstruction.qrUrl}
                  alt="VietQR Admin"
                  className="w-40 h-40 rounded-xl border border-[#dbc1b9]/40 shrink-0"
                />
                <div className="space-y-2 text-xs flex-1 min-w-0 w-full">
                  <p className="font-bold text-[#231a11]">
                    {paymentInstruction.bankName} · {paymentInstruction.accountName}
                  </p>
                  <div className="flex items-center justify-between gap-2 py-1 border-b border-[#f2dfd1]">
                    <span className="text-[#655d52]">Số tài khoản:</span>
                    <button
                      type="button"
                      onClick={() => handleCopy("acct", paymentInstruction.accountNumber)}
                      className="font-bold text-[#231a11] hover:text-[#974226] tabular-nums"
                    >
                      {paymentInstruction.accountNumber}{" "}
                      {copiedKey === "acct" ? "✓" : "Copy"}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1 border-b border-[#f2dfd1]">
                    <span className="text-[#655d52]">Số tiền:</span>
                    <button
                      type="button"
                      onClick={() => handleCopy("amt", String(paymentInstruction.amount))}
                      className="font-bold text-[#974226] hover:underline tabular-nums"
                    >
                      {formatVnd(paymentInstruction.amount)}{" "}
                      {copiedKey === "amt" ? "✓" : "Copy"}
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2 py-1">
                    <span className="text-[#655d52]">Nội dung CK:</span>
                    <button
                      type="button"
                      onClick={() => handleCopy("memo", paymentInstruction.transferContent)}
                      className="font-bold text-[#231a11] hover:text-[#974226]"
                    >
                      {paymentInstruction.transferContent}{" "}
                      {copiedKey === "memo" ? "✓" : "Copy"}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleVerifyPayment}
                className="w-full py-2.5 rounded-xl bg-[#556138] hover:bg-[#3f4b25] text-white text-xs font-bold disabled:opacity-60"
              >
                {busy
                  ? "Đang kiểm tra giao dịch ngân hàng..."
                  : "Tôi đã chuyển khoản — Xác minh & Kích hoạt ngay"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subscription History */}
      {history.length > 0 && (
        <div className="pt-3 border-t border-[#f2dfd1] space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#786a60]">
            Lịch sử gói Premium
          </p>
          <div className="space-y-1.5">
            {history.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#fff8f5] border border-[#f2dfd1] text-xs"
              >
                <div>
                  <span className="font-bold text-[#231a11]">
                    {item.durationMonths} tháng ·{" "}
                    {item.amount ? formatVnd(item.amount) : "—"}
                  </span>
                  <span className="text-[#786a60] ml-2">
                    {formatDateOnly(item.createdAt)}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    item.status === "APPROVED"
                      ? "bg-[#e6efd2] text-[#3d4a22]"
                      : item.status === "REJECTED"
                      ? "bg-[#ffdad6] text-[#93000a]"
                      : "bg-[#feeadc] text-[#974226]"
                  }`}
                >
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
