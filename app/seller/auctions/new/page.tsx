"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { LoadingSkeleton } from "../../../components/admin/AdminStates";
import { PillButton } from "../../../components/admin/PillButton";
import { useAuth } from "../../../context/AuthContext";
import {
  ApiError,
  auctionsApi,
  productsApi,
  sellerSubscriptionApi,
  type Product,
  type SellerSubscriptionData,
} from "../../../lib/api";
import { notifySellerDataChanged } from "../../../lib/seller-sync";

type AuctionForm = {
  productId: string;
  startPrice: string;
  minIncrement: string;
  startTime: string;
  endTime: string;
};

type FieldErrors = Partial<Record<keyof AuctionForm, string>>;

const emptyForm: AuctionForm = {
  productId: "",
  startPrice: "",
  minIncrement: "",
  startTime: "",
  endTime: "",
};

const digitsOnly = (value: string) => value.replace(/[^\d]/g, "");
const formatVndInput = (value: string) => {
  const digits = digitsOnly(value);
  return digits ? new Intl.NumberFormat("vi-VN").format(Number(digits)) : "";
};
const parseMoney = (value: string) => Number(digitsOnly(value));
const DURATION_OPTIONS = [1, 2, 3];
const HOUR_MS = 60 * 60 * 1000;
const timeLabel = (ms: number) =>
  new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }).format(new Date(ms));

export default function NewSellerAuctionPage() {
  const { user, isLoading } = useAuth();
  const [form, setForm] = useState<AuctionForm>(emptyForm);
  const [startMode, setStartMode] = useState<"now" | "later">("now");
  const [durationHours, setDurationHours] = useState(2);
  const [nowMs, setNowMs] = useState(0);

  // Giờ hiện tại để xem trước thời điểm kết thúc (làm mới mỗi 30 giây).
  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 30000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [products, setProducts] = useState<Product[]>([]);
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [toast, setToast] = useState("");

  const sellerStatus = user?.sellerStatus ?? (user?.role === "SELLER" ? "APPROVED" : "NONE");
  const isSeller = user?.role === "SELLER" && sellerStatus === "APPROVED";
  const isPremiumPlan = sub ? sub.effectivePlan === "PREMIUM" : user?.sellerSubscriptionPlan === "PREMIUM";
  const auctionLimit = sub?.monthlyAuctionLimit ?? 4;
  const auctionsUsed = sub?.monthlyAuctionsUsed ?? 0;
  const auctionLimitReached = isPremiumPlan && auctionLimit > 0 && auctionsUsed >= auctionLimit;
  const selectableProducts = useMemo(
    () => products.filter((product) => product.status === "ACTIVE" && product.availabilityStatus === "available"),
    [products]
  );

  useEffect(() => {
    if (isLoading || !user?.id || !isSeller) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setMessage("");

      Promise.allSettled([
        productsApi.list({ sellerId: user.id, limit: 80, sortBy: "newest" }),
        sellerSubscriptionApi.get(),
      ])
        .then(([productResult, subResult]) => {
          if (cancelled) return;

          if (productResult.status === "fulfilled") {
            setProducts(productResult.value.data);
          } else {
            setProducts([]);
            setMessage(productResult.reason instanceof ApiError ? productResult.reason.message : "Không tải được sản phẩm của shop.");
          }

          if (subResult.status === "fulfilled") {
            setSub(subResult.value.data);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isLoading, isSeller, user?.id]);

  const updateForm = (field: keyof AuctionForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const validate = () => {
    const nextErrors: FieldErrors = {};
    const startPrice = parseMoney(form.startPrice);
    const minIncrement = parseMoney(form.minIncrement);

    if (!form.productId) nextErrors.productId = "Chọn sản phẩm để tạo đấu giá.";
    if (startPrice <= 0) nextErrors.startPrice = "Giá khởi điểm phải lớn hơn 0.";
    if (minIncrement <= 0) nextErrors.minIncrement = "Bước giá phải lớn hơn 0.";
    if (startMode === "later") {
      if (!form.startTime) nextErrors.startTime = "Chọn giờ bắt đầu.";
      else if (new Date(form.startTime).getTime() < Date.now()) nextErrors.startTime = "Giờ bắt đầu phải ở tương lai.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setMessage("");
    setToast("");

    if (!validate()) return;

    // Bắt đầu ngay: lùi vài giây để server coi là đang diễn ra.
    const startMs = startMode === "now" ? Date.now() - 5000 : new Date(form.startTime).getTime();

    setSubmitting(true);
    try {
      await auctionsApi.create({
        productId: form.productId,
        startPrice: parseMoney(form.startPrice),
        minIncrement: parseMoney(form.minIncrement),
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(startMs + durationHours * HOUR_MS).toISOString(),
      });
      setToast("Đã tạo phiên đấu giá.");
      notifySellerDataChanged();
      window.setTimeout(() => {
        window.location.href = "/seller/auctions";
      }, 700);
    } catch (err) {
      const errorMessage = err instanceof ApiError ? err.message : "Không thể tạo đấu giá.";
      setToast(errorMessage);
      setMessage(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="seller-create-root">
        {toast && <div className="admin-toast">{toast}</div>}
        <main className="seller-create-layout">
          {!isLoading && !isSeller ? (
            <section className="seller-create-locked">
              <span className="material-symbols-outlined">lock</span>
              <h1>Seller tools are locked</h1>
              <p>Tài khoản của bạn chưa có quyền Seller. Vui lòng liên hệ Admin để được cấp quyền mở shop.</p>
              <Link href="/profile">Về trang cá nhân</Link>
            </section>
          ) : loading ? (
            <LoadingSkeleton rows={4} />
          ) : (
            <form className="seller-create-form" onSubmit={handleSubmit}>
              <header className="seller-create-head">
                <div>
                  <div className="seller-create-kicker">
                    <span className="material-symbols-outlined">gavel</span>
                    Seller Auctions
                  </div>
                  <h1>Tạo đấu giá</h1>
                  <p>Chọn sản phẩm đã đăng, đặt giá khởi điểm, bước giá và thời gian chạy phiên đấu giá.</p>
                  {message && <p className="seller-listing-error">{message}</p>}
                </div>
              </header>

              {!isPremiumPlan ? (
                <div className="mb-4 rounded-2xl border border-[#f3cca0] bg-[#fff2de] px-5 py-4 text-sm text-[#7b4a10] flex flex-wrap items-center justify-between gap-3">
                  <span>Shop đang ở gói <strong>FREE</strong> nên chưa thể mở đấu giá. Vui lòng nâng cấp <strong>PREMIUM</strong> (tối đa 4 phiên/tháng) trước khi tạo.</span>
                  <Link href="/seller/premium" className="font-semibold text-[#974226] hover:underline">
                    Nâng cấp Premium →
                  </Link>
                </div>
              ) : (
                <div
                  className={`mb-4 rounded-2xl border px-5 py-3.5 text-sm flex flex-wrap items-center justify-between gap-3 ${
                    auctionLimitReached
                      ? "border-[#e7b2aa] bg-[#ffdad6]/50 text-[#93000a]"
                      : "border-[#becc9b] bg-[#f2f6e6] text-[#3d4a22]"
                  }`}
                >
                  <span>
                    Hạn mức đấu giá gói <strong>PREMIUM</strong> tháng này:{" "}
                    <strong className="tabular-nums">{auctionsUsed}/{auctionLimit} phiên</strong>
                    {auctionLimitReached
                      ? " — Bạn đã dùng hết lượt đấu giá tháng này."
                      : ` (còn lại ${Math.max(0, auctionLimit - auctionsUsed)} phiên).`}
                  </span>
                </div>
              )}

              <section className="seller-create-panel">
                <div className="seller-create-section-head">
                  <span className="material-symbols-outlined">inventory_2</span>
                  <div>
                    <h2>Thông tin phiên đấu giá</h2>
                    <p>Form này gọi trực tiếp POST /api/auctions khi submit.</p>
                  </div>
                </div>

                <div className="seller-create-grid">
                  <label className="seller-field seller-field-wide">
                    <span>Sản phẩm</span>
                    <select value={form.productId} onChange={(event) => updateForm("productId", event.target.value)}>
                      <option value="">Chọn sản phẩm đang bán</option>
                      {selectableProducts.map((product) => (
                        <option value={product.id} key={product.id}>
                          {product.title}
                        </option>
                      ))}
                    </select>
                    {errors.productId && <small>{errors.productId}</small>}
                  </label>

                  <label className="seller-field">
                    <span>Giá khởi điểm</span>
                    <input
                      value={form.startPrice}
                      inputMode="numeric"
                      onChange={(event) => updateForm("startPrice", formatVndInput(event.target.value))}
                      placeholder="250.000"
                    />
                    {errors.startPrice && <small>{errors.startPrice}</small>}
                  </label>

                  <label className="seller-field">
                    <span>Bước giá tối thiểu</span>
                    <input
                      value={form.minIncrement}
                      inputMode="numeric"
                      onChange={(event) => updateForm("minIncrement", formatVndInput(event.target.value))}
                      placeholder="10.000"
                    />
                    {errors.minIncrement && <small>{errors.minIncrement}</small>}
                  </label>

                  <label className="seller-field">
                    <span>Bắt đầu</span>
                    <select value={startMode} onChange={(event) => setStartMode(event.target.value as "now" | "later")}>
                      <option value="now">Ngay bây giờ</option>
                      <option value="later">Hẹn giờ bắt đầu</option>
                    </select>
                  </label>

                  <label className="seller-field">
                    <span>Thời lượng phiên</span>
                    <select value={durationHours} onChange={(event) => setDurationHours(Number(event.target.value))}>
                      {DURATION_OPTIONS.map((hours) => (
                        <option key={hours} value={hours}>
                          {hours} giờ{hours === 2 ? " (khuyên dùng)" : ""}
                        </option>
                      ))}
                    </select>
                  </label>

                  {startMode === "later" && (
                    <label className="seller-field">
                      <span>Giờ bắt đầu</span>
                      <input type="datetime-local" value={form.startTime} onChange={(event) => updateForm("startTime", event.target.value)} />
                      {errors.startTime && <small>{errors.startTime}</small>}
                    </label>
                  )}

                  <p className="seller-field" style={{ gridColumn: "1 / -1", fontSize: 13 }}>
                    {(startMode === "now" && nowMs > 0) || (startMode === "later" && form.startTime)
                      ? `Phiên diễn ra từ ${timeLabel(startMode === "now" ? nowMs : new Date(form.startTime).getTime())} đến ${timeLabel((startMode === "now" ? nowMs : new Date(form.startTime).getTime()) + durationHours * HOUR_MS)}.`
                      : "Chọn giờ bắt đầu để xem thời điểm kết thúc."}
                  </p>
                </div>
              </section>

              <footer className="seller-create-actions">
                <Link href="/seller/auctions">Huỷ</Link>
                <PillButton
                  type="submit"
                  tone="accent"
                  className="seller-submit-button"
                  disabled={submitting || !isPremiumPlan || auctionLimitReached || selectableProducts.length === 0}
                >
                  {submitting && <span className="seller-create-spinner" />}
                  {submitting ? "Đang tạo..." : "Tạo đấu giá"}
                </PillButton>
              </footer>
            </form>
          )}
        </main>
      </div>
  );
}
