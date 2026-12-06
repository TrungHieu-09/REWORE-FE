"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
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

type DurationOption = {
  months: number;
  amount: number;
  label: string;
};

const DURATION_DESCRIPTIONS: Record<number, { subtitle: string; badge?: string }> = {
  1: { subtitle: "Linh hoạt dùng thử đầy đủ quyền lợi trong 30 ngày" },
  3: { subtitle: "Lựa chọn cân đối cho Shop mở phiên đấu giá đều đặn", badge: "Phổ biến" },
  6: { subtitle: "Ổn định lịch Drop, ưu tiên kinh doanh dài hạn" },
  12: { subtitle: "Trọn 1 năm vận hành Shop chuyên nghiệp trên sàn", badge: "Cả năm" },
};

const HISTORY_STATUS_MAP: Record<
  SellerSubscriptionHistoryRow["status"],
  { label: string; className: string }
> = {
  APPROVED: { label: "ĐÃ DUYỆT", className: "bg-[#e6efd2] text-[#3d4a22]" },
  REJECTED: { label: "TỪ CHỐI", className: "bg-[#ffdad6] text-[#93000a]" },
  PENDING: { label: "CHỜ DUYỆT", className: "bg-[#feeadc] text-[#974226]" },
};

export default function SellerPlanCard() {
  const { refreshMe } = useAuth();
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [history, setHistory] = useState<SellerSubscriptionHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"upgrade" | "history">("upgrade");
  const [selectedMonths, setSelectedMonths] = useState<number>(3);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [paymentInstruction, setPaymentInstruction] = useState<{
    qrUrl: string;
    amount: number;
    transferCode?: string;
    packageLabel?: string;
    transferContent: string;
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reportedConversationId, setReportedConversationId] = useState<string | null>(null);
  const [reportNote, setReportNote] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const paymentSectionRef = useRef<HTMLDivElement | null>(null);
  const syncedPendingDurationRef = useRef(false);
  const createSeqRef = useRef(0);

  const loadSubscription = useCallback(async () => {
    const seq = createSeqRef.current;
    try {
      const res = await sellerSubscriptionApi.get();
      if (seq !== createSeqRef.current) return null;
      setSub(res.data);
      setHistory(res.history || []);
      if (res.data.pendingRequest && res.data.pendingPaymentInstruction) {
        setActiveRequestId(res.data.pendingRequest.id);
        setPaymentInstruction(res.data.pendingPaymentInstruction);
        if (!syncedPendingDurationRef.current) {
          setSelectedMonths(res.data.pendingRequest.durationMonths);
          syncedPendingDurationRef.current = true;
        }
      } else {
        setActiveRequestId(null);
        setPaymentInstruction(null);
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

  // Tự động kiểm tra khi VietQR đang mở để đồng bộ ngay nếu webhook (SePay) hoặc Admin vừa kích hoạt gói Premium.
  useEffect(() => {
    if (!activeRequestId || !paymentInstruction) return;
    const timer = window.setInterval(async () => {
      const latest = await loadSubscription();
      if (latest?.effectivePlan === "PREMIUM" && !latest.pendingRequest) {
        setPaymentInstruction(null);
        setActiveRequestId(null);
        setFeedback({
          type: "ok",
          text: "Gói Premium của shop đã được kích hoạt thành công!",
        });
        await refreshMe();
        notifySellerDataChanged();
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeRequestId, loadSubscription, paymentInstruction, refreshMe]);

  const handleCopy = (key: string, text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  const handleCreateQr = async (monthsToOrder = selectedMonths, shouldScroll = true) => {
    const seq = ++createSeqRef.current;
    setBusy(true);
    setFeedback(null);
    setReportedConversationId(null);
    try {
      const res = await sellerSubscriptionApi.createRequest(monthsToOrder);
      if (seq !== createSeqRef.current) return;
      setActiveRequestId(res.data.id);
      setPaymentInstruction(res.paymentInstruction);
      await loadSubscription();
      if (shouldScroll) {
        window.setTimeout(() => {
          paymentSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      }
    } catch (err) {
      if (seq !== createSeqRef.current) return;
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể tạo mã QR thanh toán.",
      });
    } finally {
      if (seq === createSeqRef.current) {
        setBusy(false);
      }
    }
  };

  const handleSelectDuration = (months: number) => {
    setSelectedMonths(months);
    const hasPendingUnreported = Boolean(paymentInstruction && sub?.pendingRequest && !sub.pendingRequest.note?.trim());
    if (hasPendingUnreported && months !== sub?.pendingRequest?.durationMonths) {
      void handleCreateQr(months, false);
    }
  };

  const handleReportPayment = async () => {
    if (!activeRequestId || reporting) return;
    setReporting(true);
    setFeedback(null);
    try {
      const res = await sellerSubscriptionApi.reportPayment(
        activeRequestId,
        reportNote.trim() || undefined
      );
      if (res.conversationId) {
        setReportedConversationId(res.conversationId);
      }
      setFeedback({
        type: "ok",
        text: res.message,
      });
      setReportNote("");
      await loadSubscription();
      notifySellerDataChanged();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Không thể gửi báo cáo cho Admin.",
      });
    } finally {
      setReporting(false);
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
  const pricingOptions: DurationOption[] = sub?.durationPricing || [
    { months: 1, amount: monthlyPrice, label: "1 tháng" },
    { months: 3, amount: monthlyPrice * 3, label: "3 tháng" },
    { months: 6, amount: monthlyPrice * 6, label: "6 tháng" },
    { months: 12, amount: monthlyPrice * 12, label: "12 tháng" },
  ];
  const selectedOption =
    pricingOptions.find((opt) => opt.months === selectedMonths) || pricingOptions[0];

  const freeLimit = sub?.monthlyFreeProductLimit ?? 25;
  const freeUsed = sub?.monthlyUsedCount ?? 0;
  const freeProgressPct = Math.min(100, Math.round((freeUsed / Math.max(1, freeLimit)) * 100));
  const auctionLimit = sub?.monthlyAuctionLimit ?? 4;
  const auctionsUsed = sub?.monthlyAuctionsUsed ?? 0;

  const pendingRequest = sub?.pendingRequest ?? null;
  const pendingAlreadyReported = Boolean(pendingRequest?.note?.trim());

  const freeFeatures = [
    { icon: "inventory_2", text: `Đăng tối đa ${freeLimit} sản phẩm / tháng`, available: true },
    { icon: "chat_bubble_outline", text: "Nhắn tin 2 chiều trực tiếp với người mua", available: true },
    { icon: "local_shipping", text: "Quản lý đơn hàng, giỏ hàng & ví doanh thu", available: true },
    { icon: "storefront", text: "Trang Hồ sơ shop công khai trên REWORE", available: true },
    { icon: "block", text: "Không tạo được phiên Đấu giá trực tiếp", available: false },
    { icon: "block", text: "Không có huy hiệu SELLER PRO trên sàn", available: false },
  ];

  const premiumFeatures = [
    { icon: "all_inclusive", text: "Đăng bán không giới hạn sản phẩm mỗi tháng" },
    {
      icon: "gavel",
      text: isPremium
        ? `Mở tối đa ${auctionLimit} phiên Đấu giá trực tiếp/tháng (đã dùng ${auctionsUsed}/${auctionLimit})`
        : "Mở tối đa 4 phiên Đấu giá trực tiếp mỗi tháng",
    },
    { icon: "workspace_premium", text: "Gắn huy hiệu SELLER PRO trên Shop, bài Feed & Tin nhắn" },
    { icon: "qr_code_2", text: "Thanh toán VietQR minh bạch vào tài khoản của sàn" },
    { icon: "bolt", text: "Báo cáo chuyển khoản xong, Admin kiểm tra và thông báo kích hoạt ngay qua Tin nhắn" },
    { icon: "verified_user", text: "Mua thêm bất kỳ lúc nào — thời hạn mới tự động cộng dồn vào hạn hiện tại" },
  ];

  const pendingCount = history.filter((item) => item.status === "PENDING").length;

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border ${
            feedback.type === "ok"
              ? "bg-[#e6efd2] text-[#3d4a22] border-[#3d4a22]/15"
              : "bg-[#ffdad6] text-[#93000a] border-[#93000a]/15"
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            {feedback.type === "ok" ? "check_circle" : "error"}
          </span>
          <span>{feedback.text}</span>
        </div>
      )}

      {loading && !sub ? (
        <div className="bg-white rounded-3xl border border-[#231a11]/[0.08] p-8 text-xs text-[#88726c]">
          Đang tải danh sách gói dịch vụ...
        </div>
      ) : null}

      {/* Top Plan Status & 2-Section Switcher */}
      <div className="bg-white rounded-3xl border border-[#231a11]/[0.08] p-5 shadow-[0_8px_28px_rgba(35,26,17,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-[#786a60]">
              Trạng thái gói hiện tại:
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold tracking-wider ${
                isPremium ? "bg-[#231a11] text-white" : "bg-[#ede1d2] text-[#55433d]"
              }`}
            >
              {isPremium ? "SELLER PREMIUM PRO" : "GÓI FREE"}
            </span>
            {isPremium && (
              <span className="text-xs font-semibold text-[#3d4a22]">
                · Hiệu lực đến {expiresAt ? formatDateOnly(expiresAt) : "Vô thời hạn"}
              </span>
            )}
          </div>
          <p className="text-xs text-[#655d52]">
            {isPremium
              ? "Bạn có thể mua thêm gói mới bất kỳ lúc nào — hệ thống sẽ tự động cộng dồn thời gian vào ngày hết hạn hiện tại."
              : `Đang dùng gói cơ bản (${freeUsed}/${freeLimit} sản phẩm tháng này). Nâng cấp để mở bán không giới hạn & mở phiên Đấu giá.`}
          </p>
        </div>

        <div className="inline-flex rounded-full bg-[#f8e5d6]/80 p-1 border border-[#dbc1b9]/40 self-start md:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("upgrade")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === "upgrade"
                ? "bg-[#974226] text-white shadow-sm"
                : "text-[#55433d] hover:text-[#231a11]"
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">workspace_premium</span>
            <span>Nâng cấp &amp; Gia hạn</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 rounded-full text-xs font-bold transition-colors flex items-center gap-1.5 ${
              activeTab === "history"
                ? "bg-[#231a11] text-white shadow-sm"
                : "text-[#55433d] hover:text-[#231a11]"
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">history</span>
            <span>Lịch sử ({history.length})</span>
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[#c85a32] text-white text-[10px] leading-tight">
                {pendingCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {activeTab === "upgrade" ? (
      <>
      {/* ChatGPT-style Two-Column Plan Comparison Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* LEFT CARD: FREE PLAN */}
        <div className="rounded-3xl bg-white border border-[#231a11]/[0.1] shadow-[0_12px_36px_rgba(35,26,17,0.05)] p-7 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2
                    className="text-2xl font-bold text-[#231a11]"
                    style={{ fontFamily: "'Playfair Display', serif" }}
                  >
                    Free
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      sub?.isExpired
                        ? "bg-[#ffdad6] text-[#93000a]"
                        : "bg-[#ede1d2] text-[#55433d]"
                    }`}
                  >
                    {sub?.isExpired ? "EXPIRED" : "CƠ BẢN"}
                  </span>
                </div>
                <p className="text-xs text-[#655d52] mt-1">
                  Dùng thử và vận hành cửa hàng 2hand cơ bản trên REWORE.
                </p>
              </div>
            </div>

            {!isPremium ? (
              <div className="w-full py-2.5 px-4 rounded-full border border-[#231a11]/15 bg-[#faf4ee] text-[#655d52] text-xs font-bold text-center">
                Gói đang dùng
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={handleCancelPlan}
                className="w-full py-2.5 px-4 rounded-full border border-[#ba1a1a]/35 text-[#ba1a1a] hover:bg-[#ffdad6]/30 text-xs font-bold transition-colors disabled:opacity-50"
              >
                Chuyển về gói Free
              </button>
            )}

            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-extrabold text-[#231a11] tabular-nums tracking-tight">
                {formatVnd(0)}
              </span>
              <span className="text-xs font-medium text-[#786a60]">/ tháng</span>
            </div>

            {!isPremium && (
              <div className="rounded-2xl bg-[#fff8f5] border border-[#231a11]/[0.08] p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#55433d]">Hạn mức đăng bài tháng này</span>
                  <span className="font-bold text-[#231a11] tabular-nums">
                    {freeUsed}/{freeLimit} sản phẩm
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#efe4da] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#974226] transition-all"
                    style={{ width: `${freeProgressPct}%` }}
                  />
                </div>
              </div>
            )}

            <ul className="space-y-3 pt-1">
              {freeFeatures.map((item) => (
                <li
                  key={item.text}
                  className={`flex items-start gap-2.5 text-xs leading-relaxed ${
                    item.available ? "text-[#231a11]" : "text-[#88726c]"
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[18px] shrink-0 mt-0.5 ${
                      item.available ? "text-[#55433d]" : "text-[#b29f94]"
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span>{item.text}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[11px] text-[#88726c] pt-4 border-t border-[#f2dfd1] leading-relaxed">
            Giới hạn {freeLimit} sản phẩm/tháng làm mới vào ngày 01 hàng tháng. Nâng cấp bên cạnh để mở bán không giới hạn &amp; đấu giá.
          </p>
        </div>

        {/* RIGHT CARD: SELLER PREMIUM (HIGHLIGHTED TIER + ALL DURATION OPTIONS OPEN) */}
        <div className="rounded-3xl overflow-hidden bg-[#231a11] text-[#fff8f5] border border-[#974226]/50 shadow-[0_24px_56px_rgba(35,26,17,0.18)] flex flex-col">
          {/* Top Highlight Strip matching ChatGPT banner */}
          <div className="bg-gradient-to-r from-[#8c3b20] via-[#b65a3c] to-[#8c3b20] px-5 py-2.5 text-center text-[11px] font-bold tracking-wide text-white">
            {isPremium
              ? `★ ĐANG DÙNG SELLER PREMIUM · HIỆU LỰC ĐẾN ${
                  expiresAt ? formatDateOnly(expiresAt) : "VÔ THỜI HẠN"
                }`
              : "★ ĐỀ XUẤT CHO SHOP · ĐĂNG BÁN KHÔNG GIỚI HẠN & MỞ 4 ĐẤU GIÁ/THÁNG"}
          </div>

          <div className="p-7 flex-1 flex flex-col justify-between gap-5">
            <div className="space-y-5">
              {/* Header + PRO Badge */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2
                      className="text-2xl font-bold text-white"
                      style={{ fontFamily: "'Playfair Display', serif" }}
                    >
                      Seller Premium
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#c85a32] text-white text-[10px] font-extrabold tracking-wider">
                      PRO
                    </span>
                  </div>
                  <p className="text-xs text-[#cbb8aa] mt-1">
                    Mở toàn bộ công cụ tăng trưởng, Đấu giá trực tiếp &amp; huy hiệu PRO.
                  </p>
                </div>

                <span className="px-3 py-1 rounded-full bg-white/10 text-[#f3dfd2] text-[11px] font-semibold shrink-0">
                  {isPremium ? "Đang kích hoạt" : `${pricingOptions.length} gói có sẵn`}
                </span>
              </div>

              {/* Selected Tier Hero Price */}
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold text-white tabular-nums tracking-tight">
                    {formatVnd(selectedOption.amount)}
                  </span>
                  <span className="text-xs font-medium text-[#cbb8aa]">/ {selectedOption.label}</span>
                </div>
                {selectedOption.months > 1 && (
                  <p className="text-[11px] text-[#e8ab90] mt-1">
                    Tương đương {formatVnd(monthlyPrice)} / tháng · Thanh toán 1 lần qua VietQR
                  </p>
                )}
              </div>

              {/* Primary CTA Button */}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateQr(selectedOption.months)}
                className="w-full py-3 px-5 rounded-full bg-[#c85a32] hover:bg-[#db693f] text-white text-xs sm:text-sm font-bold shadow-lg shadow-[#c85a32]/25 flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-[18px]">qr_code_2</span>
                <span>
                  {busy
                    ? "Đang tạo mã VietQR..."
                    : isPremium
                    ? `Mua thêm +${selectedOption.label} (Cộng dồn hạn) · ${formatVnd(selectedOption.amount)}`
                    : `Chọn gói ${selectedOption.label} · Tạo mã VietQR`}
                </span>
              </button>

              {/* Stacked Duration Selector Box (Always Expanded like ChatGPT sub-options) */}
              <div className="rounded-2xl bg-white/[0.06] border border-white/15 overflow-hidden">
                <div className="px-4 py-2.5 bg-white/[0.03] border-b border-white/10 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#d8c4b6]">
                  <span>Các gói thời hạn có sẵn</span>
                  <span>Giá gói</span>
                </div>
                <div className="divide-y divide-white/10">
                  {pricingOptions.map((opt) => {
                    const isSelected = selectedMonths === opt.months;
                    const meta = DURATION_DESCRIPTIONS[opt.months] || {
                      subtitle: `Sử dụng đặc quyền Premium trong ${opt.label}`,
                    };
                    return (
                      <button
                        key={opt.months}
                        type="button"
                        onClick={() => handleSelectDuration(opt.months)}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                          isSelected
                            ? "bg-[#c85a32]/20"
                            : "hover:bg-white/[0.04]"
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "border-[#f39e7a] bg-[#c85a32]"
                                : "border-white/35 bg-transparent"
                            }`}
                          >
                            {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-white">{opt.label}</span>
                              {meta.badge && (
                                <span className="px-1.5 py-0.5 rounded bg-[#c85a32]/80 text-[10px] font-bold text-white">
                                  {meta.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#cbb8aa] leading-snug">{meta.subtitle}</p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-sm font-extrabold text-white tabular-nums">
                            {formatVnd(opt.amount)}
                          </p>
                          <p className="text-[10px] text-[#b4a092] tabular-nums">
                            {formatVnd(monthlyPrice)}/tháng
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Premium Benefits Checklist */}
              <ul className="space-y-3 pt-1">
                {premiumFeatures.map((item) => (
                  <li key={item.text} className="flex items-start gap-2.5 text-xs text-[#f3e8df] leading-relaxed">
                    <span className="material-symbols-outlined text-[18px] text-[#e89572] shrink-0 mt-0.5">
                      {item.icon}
                    </span>
                    <span>{item.text}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-[11px] text-[#b4a092] pt-4 border-t border-white/10 leading-relaxed">
              Sau khi tạo mã VietQR và chuyển khoản, hãy nhấn{" "}
              <strong className="text-white">Báo cáo đã chuyển khoản cho Admin</strong> để Admin kiểm tra, kích hoạt và phản hồi qua Tin nhắn.
            </p>
          </div>
        </div>
      </div>

      {/* Active VietQR & Auto-activate Panel */}
      {paymentInstruction && (
        <div
          ref={paymentSectionRef}
          className="rounded-3xl border border-[#974226]/25 bg-white p-6 sm:p-7 shadow-[0_14px_40px_rgba(35,26,17,0.06)] space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#231a11] uppercase tracking-wider">
                  Quét mã VietQR để chuyển khoản cho REWORE
                </span>
                {busy ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#feeadc] text-[#974226]">
                    ĐANG CẬP NHẬT MÃ QR...
                  </span>
                ) : (
                  pendingAlreadyReported && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#e6efd2] text-[#3d4a22]">
                      ĐÃ BÁO CÁO ADMIN
                    </span>
                  )
                )}
              </div>
              {pendingRequest && (
                <p className="text-xs text-[#655d52]">
                  Yêu cầu hiện tại: <strong className="text-[#231a11]">Premium {pendingRequest.durationMonths} tháng</strong> ·{" "}
                  <strong className="text-[#974226]">{formatVnd(paymentInstruction.amount)}</strong>
                  {isPremium && expiresAt && (
                    <span className="text-[#3d4a22] font-semibold">
                      {" "}· (+{pendingRequest.durationMonths} tháng cộng dồn vào hạn {formatDateOnly(expiresAt)})
                    </span>
                  )}
                </p>
              )}
            </div>

            {(!pendingRequest || selectedOption.months !== pendingRequest.durationMonths) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateQr(selectedOption.months)}
                className="px-3.5 py-1.5 rounded-xl border border-[#dbc1b9] text-xs font-semibold text-[#974226] hover:bg-[#fff8f5] disabled:opacity-50"
              >
                {pendingAlreadyReported
                  ? `Tạo đơn mới: gói ${selectedOption.label}`
                  : `Đổi sang gói ${selectedOption.label}`}
              </button>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start bg-[#fff8f5] rounded-2xl p-4 sm:p-5 border border-[#dbc1b9]/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={paymentInstruction.qrUrl}
              alt="VietQR REWORE"
              className="w-44 h-44 rounded-xl border border-[#dbc1b9]/40 bg-white shrink-0"
            />
            <div className="space-y-2 text-xs flex-1 min-w-0 w-full">
              <p className="font-bold text-[#231a11] text-sm">
                {paymentInstruction.bankName} · {paymentInstruction.accountName}
              </p>
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#f2dfd1]">
                <span className="text-[#655d52]">Số tài khoản:</span>
                <button
                  type="button"
                  onClick={() => handleCopy("acct", paymentInstruction.accountNumber)}
                  className="font-bold text-[#231a11] hover:text-[#974226] tabular-nums"
                >
                  {paymentInstruction.accountNumber} {copiedKey === "acct" ? "✓" : "Copy"}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#f2dfd1]">
                <span className="text-[#655d52]">Số tiền:</span>
                <button
                  type="button"
                  onClick={() => handleCopy("amt", String(paymentInstruction.amount))}
                  className="font-bold text-[#974226] hover:underline tabular-nums"
                >
                  {formatVnd(paymentInstruction.amount)} {copiedKey === "amt" ? "✓" : "Copy"}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-[#f2dfd1]">
                <span className="text-[#655d52] shrink-0">Nội dung CK:</span>
                <button
                  type="button"
                  onClick={() => handleCopy("memo", paymentInstruction.transferContent)}
                  className="font-bold text-right text-[#231a11] hover:text-[#974226] break-all"
                >
                  {paymentInstruction.transferContent} {copiedKey === "memo" ? "✓" : "Copy"}
                </button>
              </div>
              <p className="text-[11px] text-[#786a60] pt-0.5">
                Chuyển khoản đúng số tiền và nội dung <strong className="text-[#55433d]">{paymentInstruction.transferContent}</strong>, sau đó bấm nút báo cáo bên dưới để Admin kích hoạt.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-semibold text-[#55433d]">
              Ghi chú chuyển khoản cho Admin (tùy chọn)
            </label>
            <input
              type="text"
              value={reportNote}
              onChange={(e) => setReportNote(e.target.value)}
              placeholder="Ví dụ: Đã CK từ Vietcombank - Nguyễn Văn A"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#dbc1b9] bg-white text-xs text-[#231a11] focus:outline-none focus:border-[#974226]"
            />
          </div>

          <div className="flex flex-col gap-2.5">
            {pendingAlreadyReported ? (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  disabled={reporting || busy || !reportNote.trim()}
                  onClick={handleReportPayment}
                  className={`flex-1 py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                    reporting
                      ? "bg-[#556138]/80 text-white"
                      : reportNote.trim()
                      ? "bg-[#974226] hover:bg-[#b65a3c] text-white"
                      : "bg-[#e6efd2] text-[#3d4a22] border border-[#3d4a22]/20 cursor-default"
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      reporting ? "animate-spin" : ""
                    }`}
                  >
                    {reporting ? "progress_activity" : reportNote.trim() ? "send" : "check_circle"}
                  </span>
                  <span>
                    {reporting
                      ? "Đang báo cáo cho Admin..."
                      : reportNote.trim()
                      ? "Gửi cập nhật ghi chú cho Admin"
                      : "Đã báo cáo"}
                  </span>
                </button>
                <Link
                  href={reportedConversationId ? `/seller/messages?c=${reportedConversationId}` : "/seller/messages"}
                  className="sm:w-auto px-4 py-3 rounded-xl border border-[#dbc1b9] bg-[#fff8f5] hover:bg-[#feeadc]/60 text-[#974226] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">chat</span>
                  <span>Xem tin nhắn với Admin</span>
                </Link>
              </div>
            ) : (
              <button
                type="button"
                disabled={reporting || busy}
                onClick={handleReportPayment}
                className="w-full py-3 rounded-xl bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-70 transition-colors"
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    reporting ? "animate-spin" : ""
                  }`}
                >
                  {reporting ? "progress_activity" : "campaign"}
                </span>
                <span>
                  {reporting ? "Đang gửi báo cáo..." : "Báo cáo đã chuyển khoản cho Admin"}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      </>
      ) : (
        /* Subscription History Section */
        <div className="bg-white rounded-3xl border border-[#231a11]/[0.08] p-6 shadow-[0_8px_28px_rgba(35,26,17,0.04)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2dfd1] pb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#231a11]">
                Lịch sử đăng ký &amp; nâng cấp gói Premium ({history.length})
              </p>
              <p className="text-[11px] text-[#786a60] mt-0.5">
                Theo dõi các gói đã mua, đã báo cáo chuyển khoản hoặc đang chờ Admin duyệt cộng dồn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("upgrade")}
              className="px-4 py-2 rounded-full bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[15px]">add_circle</span>
              <span>{isPremium ? "Mua thêm / Cộng dồn gói" : "Nâng cấp gói mới"}</span>
            </button>
          </div>

          {history.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-[#786a60]">Chưa có giao dịch nâng cấp gói Premium nào.</p>
              <button
                type="button"
                onClick={() => setActiveTab("upgrade")}
                className="px-5 py-2.5 rounded-full bg-[#974226] text-white text-xs font-bold hover:bg-[#b65a3c] transition-colors"
              >
                Chọn gói nâng cấp ngay
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((item) => {
                const isReportedPending = item.status === "PENDING" && Boolean(item.note?.trim());
                const badge = isReportedPending
                  ? { label: "ĐÃ BÁO CÁO ADMIN", className: "bg-[#e6efd2] text-[#3d4a22]" }
                  : HISTORY_STATUS_MAP[item.status] || HISTORY_STATUS_MAP.PENDING;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#fff8f5] border border-[#f2dfd1] text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#231a11]">
                          Premium {item.durationMonths} tháng · {item.amount ? formatVnd(item.amount) : "—"}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#dbc1b9]/50 text-[11px] font-semibold text-[#55433d]">
                          Nội dung CK: Premium {item.durationMonths} thang
                        </span>
                        <span className="text-[#786a60]">{formatDateOnly(item.createdAt)}</span>
                      </div>
                      {item.note && item.status !== "REJECTED" && (
                        <p className="text-[11px] text-[#655d52]">{item.note}</p>
                      )}
                      {item.rejectedReason && item.status === "REJECTED" && (
                        <p className="text-[11px] text-[#93000a]">Lý do: {item.rejectedReason}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === "PENDING" && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMonths(item.durationMonths);
                            setActiveTab("upgrade");
                            window.setTimeout(() => {
                              paymentSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }, 80);
                          }}
                          className="px-3 py-1 rounded-full border border-[#974226]/40 text-[11px] font-bold text-[#974226] hover:bg-[#feeadc]/50"
                        >
                          {isReportedPending ? "Xem QR / Tin nhắn" : "Quét QR / Báo cáo"}
                        </button>
                      )}
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${badge.className}`}>
                        {badge.label}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
