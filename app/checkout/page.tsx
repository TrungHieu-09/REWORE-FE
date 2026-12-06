"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import OrderPaymentPanel from "@/app/components/OrderPaymentPanel";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { useAuth } from "../context/AuthContext";
import {
  ApiError,
  apiAssetUrl,
  ordersApi,
  productsApi,
  sellerDisplayName,
  type Order,
  type Product,
} from "../lib/api";

const formatVnd = (amount: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);

const formatCountdown = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

const formatHms = (seconds: number) =>
  [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

const inputClass =
  "w-full px-4 py-2.5 bg-white border border-[#dbc1b9]/60 rounded-xl text-sm text-[#231a11] focus:outline-none focus:border-[#231a11]";

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const productId = searchParams.get("productId") ?? "";
  const orderId = searchParams.get("orderId") ?? "";
  const { user, isLoggedIn, isLoading: authLoading } = useAuth();

  const [product, setProduct] = useState<Product | null>(null);
  const [existingOrder, setExistingOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  // Chỉ lưu những gì người dùng đã gõ; ô chưa gõ lấy mặc định từ hồ sơ.
  const [edits, setEdits] = useState<Partial<Record<"receiverName" | "receiverPhone" | "shippingAddress" | "note", string>>>({});
  const form = {
    receiverName: edits.receiverName ?? user?.name ?? "",
    receiverPhone: edits.receiverPhone ?? user?.phone ?? "",
    shippingAddress: edits.shippingAddress ?? user?.address ?? "",
    note: edits.note ?? "",
  };
  const [submitting, setSubmitting] = useState(false);
  const [placed, setPlaced] = useState<Order | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (authLoading) return;
    if (!isLoggedIn) {
      router.replace("/login");
      return;
    }
    if (!productId && !orderId) return;

    let cancelled = false;

    if (orderId) {
      ordersApi
        .get(orderId)
        .then((res) => {
          if (cancelled) return;
          const loaded = res.data;
          setExistingOrder(loaded);
          if (loaded.product) {
            setProduct({
              id: loaded.product.id,
              title: loaded.product.title,
              description: "",
              price: loaded.totalPrice,
              images: loaded.product.images ?? [],
              category: loaded.product.category ?? "",
              condition: "GOOD",
              status: loaded.product.status ?? "SOLD",
              availabilityStatus: loaded.product.availabilityStatus ?? "sold",
              brand: loaded.product.brand ?? null,
              size: loaded.product.size ?? null,
              color: null,
              tags: [],
              viewCount: 0,
              sellerId: loaded.sellerId,
              seller: loaded.seller,
              createdAt: loaded.createdAt,
              updatedAt: loaded.updatedAt,
            });
          }
          const hasShipping = Boolean(loaded.shippingAddress?.trim());
          if (hasShipping && (loaded.paymentStatus === "PAID" || loaded.status === "PENDING")) {
            setPlaced(loaded);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof ApiError ? err.message : "Không tải được đơn hàng.");
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      Promise.allSettled([productsApi.get(productId)]).then(([productResult]) => {
        if (cancelled) return;
        if (productResult.status === "fulfilled") setProduct(productResult.value.data);
        else setError(productResult.reason instanceof ApiError ? productResult.reason.message : "Không tải được sản phẩm.");
        setLoading(false);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [authLoading, isLoggedIn, orderId, productId, router]);

  useEffect(() => {
    if ((!placed || placed.paymentStatus === "PAID") && !existingOrder) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [placed, existingOrder]);

  useEffect(() => {
    if (!product?.hold) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [product?.hold]);

  // Sau khi đặt đơn, hỏi server mỗi 4 giây xem tiền đã về chưa.
  const placedId = placed?.id;
  const placedPaid = placed?.paymentStatus === "PAID";
  useEffect(() => {
    if (!placedId || placedPaid) return;
    const timer = window.setInterval(() => {
      ordersApi.get(placedId).then((res) => setPlaced(res.data)).catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [placedId, placedPaid]);

  const update = (key: keyof typeof form, value: string) => setEdits((current) => ({ ...current, [key]: value }));

  const isAuctionCheckout = Boolean(existingOrder);
  const isOwn = Boolean(
    existingOrder ? user?.id === existingOrder.sellerId : product && user?.id === product.sellerId
  );
  const heldByMe = Boolean(product?.hold?.heldByMe);
  const heldByOther = Boolean(product?.hold && !product.hold.heldByMe);
  const holdSeconds = product?.hold ? Math.max(0, Math.floor((new Date(product.hold.expiresAt).getTime() - nowMs) / 1000)) : 0;
  const auctionOrderAlreadyPaid = Boolean(existingOrder && existingOrder.paymentStatus === "PAID");
  const auctionOrderPayable = Boolean(
    existingOrder &&
      !isOwn &&
      (existingOrder.status === "PENDING" ||
        (existingOrder.status === "CONFIRMED" && !existingOrder.shippingAddress?.trim()))
  );
  const buyable = isAuctionCheckout
    ? auctionOrderPayable
    : Boolean(
        !isOwn &&
          product?.status === "ACTIVE" &&
          (product.availabilityStatus === "available" || (heldByMe && holdSeconds > 0))
      );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!buyable) return;
    if (!existingOrder && !product) return;
    setError("");
    if (form.receiverName.trim().length < 2) return setError("Nhập tên người nhận (ít nhất 2 ký tự).");
    if (form.receiverPhone.trim().length < 8) return setError("Nhập số điện thoại người nhận hợp lệ.");
    if (!form.shippingAddress.trim()) return setError("Nhập địa chỉ nhận hàng.");
    setSubmitting(true);
    try {
      const res = existingOrder
        ? await ordersApi.updateShipping(existingOrder.id, {
            receiverName: form.receiverName.trim(),
            receiverPhone: form.receiverPhone.trim(),
            shippingAddress: form.shippingAddress.trim(),
            note: form.note.trim() || undefined,
          })
        : await ordersApi.create({
            productId: product!.id,
            receiverName: form.receiverName.trim(),
            receiverPhone: form.receiverPhone.trim(),
            shippingAddress: form.shippingAddress.trim(),
            note: form.note.trim() || undefined,
          });
      setPlaced(res.data);
    } catch (err) {
      if (err instanceof ApiError) {
        const first = err.errors ? Object.values(err.errors)[0]?.[0] : undefined;
        setError(first ?? err.message);
      } else {
        setError("Không thể tạo đơn hàng.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const displayAmount = existingOrder ? existingOrder.totalPrice + existingOrder.shippingFee : product?.price ?? 0;
  const total = placed ? placed.totalPrice + placed.shippingFee : displayAmount;
  const unpaidHours = 24;
  const countdownOrigin = placed?.createdAt ?? existingOrder?.createdAt;
  const unpaidSeconds = countdownOrigin
    ? Math.max(0, Math.floor((new Date(countdownOrigin).getTime() + unpaidHours * 3600000 - nowMs) / 1000))
    : 0;

  const memo = placed ? `RW-${placed.id.slice(-8).toUpperCase()}` : "";
  const missingProduct = !productId && !orderId;
  const shownError = missingProduct ? "Chưa chọn sản phẩm để thanh toán." : error;

  const image = (placed?.product?.images?.[0] ?? product?.images?.[0]) ? apiAssetUrl(placed?.product?.images?.[0] ?? product?.images?.[0]) : "";
  const itemTitle = placed?.product?.title ?? product?.title ?? "Sản phẩm";
  const deliverySummary =
    placed?.shippingAddress
      ? placed.shippingAddress.replace(/\n+/g, " · ")
      : `${form.receiverName} · ${form.receiverPhone} · ${form.shippingAddress}`;

  return (
    <div className="bg-[#fff8f5] text-[#231a11] min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-grow w-full max-w-[1100px] mx-auto px-5 sm:px-6 pt-28 pb-12">
        {(loading && !missingProduct) || authLoading ? (
          <p className="text-sm text-[#88726c]">Đang tải...</p>
        ) : placed && placedPaid ? (
          <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 sm:p-10 max-w-[640px] mx-auto text-center">
            <div className="w-20 h-20 rounded-full bg-[#dae9b5] text-[#556138] mx-auto flex items-center justify-center mb-6">
              <span className="material-symbols-outlined text-[44px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
            </div>
            <span className="inline-block px-3 py-1 rounded-full bg-[#556138]/10 text-[#556138] text-xs font-semibold mb-2">
              Đơn {memo} đã được xác nhận
            </span>
            <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-bold mb-2">Người bán đã xác nhận nhận tiền</h1>
            <p className="text-sm text-[#55433d] max-w-md mx-auto">
              Người bán đã nhận <strong className="text-[#231a11]">{formatVnd(total)}</strong>. Người bán đã được báo để chuẩn bị và giao hàng cho bạn.
            </p>

            <div className="mt-8 p-5 bg-[#fff1e8] rounded-2xl border border-[#feeadc] text-left">
              <h4 className="text-xs font-bold uppercase tracking-wider mb-4">Hành trình đơn hàng</h4>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Đã thanh toán", hint: "Vừa xong", done: true },
                  { label: "Người bán giao hàng", hint: "Chờ người bán", done: false },
                  { label: "Bạn nhận hàng", hint: "Bấm xác nhận để hoàn tất", done: false },
                ].map((step, index) => (
                  <div key={step.label} className="flex flex-col items-center text-center">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                        step.done ? "bg-[#556138] text-white" : "bg-[#feeadc] text-[#55433d] border border-[#dbc1b9]"
                      }`}
                    >
                      {step.done ? <span className="material-symbols-outlined text-[16px]">check</span> : index + 1}
                    </div>
                    <span className="text-xs font-bold mt-2">{step.label}</span>
                    <span className={`text-[11px] ${step.done ? "text-[#556138] font-medium" : "text-[#88726c]"}`}>{step.hint}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 text-left border-y border-[#f2dfd1] py-4 space-y-2.5 text-xs">
              <div className="flex justify-between gap-4"><span className="text-[#55433d]">Sản phẩm</span><span className="font-bold text-right">{itemTitle}</span></div>
              <div className="flex justify-between gap-4"><span className="text-[#55433d]">Giao tới</span><span className="text-right">{deliverySummary}</span></div>
              <div className="flex justify-between pt-2 border-t border-[#f2dfd1]"><span className="font-bold">Đã thanh toán</span><span className="text-lg font-bold text-[#974226]">{formatVnd(total)}</span></div>
            </div>

            <div className="mt-6 p-4 rounded-2xl bg-[#dae9b5]/30 border border-[#556138]/20 flex items-start gap-3 text-left">
              <span className="material-symbols-outlined text-[#556138] text-[24px]" style={{ fontVariationSettings: "'FILL' 1" }}>lock</span>
              <p className="text-xs text-[#55433d]">
                <span className="font-bold text-[#231a11] block">Tiền của bạn được bảo vệ:</span>
                Sàn chỉ chuyển tiền cho người bán sau khi bạn bấm xác nhận đã nhận hàng.
              </p>
            </div>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link href={`/orders/${placed.id}`} className="flex-1 py-3.5 rounded-2xl bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c] text-center">
                Xem chi tiết đơn hàng
              </Link>
              <Link href="/shop" className="flex-1 py-3.5 rounded-2xl border border-[#974226] text-[#974226] text-sm font-semibold hover:bg-[#feeadc] text-center">
                Tiếp tục mua sắm
              </Link>
            </div>
          </section>
        ) : placed ? (
          <section className="max-w-[540px] mx-auto">
            <div className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 sm:p-8 text-center">
              <span className="inline-block px-3 py-1 rounded-full bg-[#ffdbd0]/60 text-[#7b2e14] text-xs font-semibold mb-3">
                Chuyển khoản cho người bán
              </span>
              <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-bold">Quét mã để thanh toán</h1>
              <p className="text-sm text-[#55433d] mt-1">Chuyển khoản xong, bấm &quot;Tôi đã chuyển khoản&quot; để người bán xác nhận.</p>

              <div className="my-5 py-3 px-6 rounded-2xl bg-[#fff1e8] border border-[#feeadc] inline-block">
                <span className="text-[11px] text-[#55433d] block uppercase tracking-wider">Số tiền cần thanh toán</span>
                <span className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#974226]">{formatVnd(total)}</span>
              </div>

              {placed && <OrderPaymentPanel order={placed} onChange={setPlaced} />}

              <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[#8b4c09]">
                <span className="material-symbols-outlined text-[18px]">schedule</span>
                <span>
                  Đơn được giữ trong: <strong className="font-mono text-[#974226] text-sm">{formatHms(unpaidSeconds)}</strong>
                </span>
              </div>

              <div className="mt-4 flex items-center justify-center gap-4 text-xs">
                <Link href={`/orders/${placed.id}`} className="text-[#974226] hover:underline">Xem chi tiết đơn</Link>
                <span className="text-[#dbc1b9]">·</span>
                <Link href="/shop" className="text-[#974226] hover:underline">Tiếp tục mua sắm</Link>
              </div>
            </div>
          </section>
        ) : !product ? (
          <div className="text-center py-16">
            <p className="text-sm text-[#ba1a1a] mb-4">{shownError || "Không tìm thấy sản phẩm."}</p>
            <Link href="/shop" className="px-6 py-2.5 rounded-full bg-[#974226] text-white text-sm font-semibold">Về cửa hàng</Link>
          </div>
        ) : (
          <>
            <div className="mb-8 flex items-center gap-3 text-sm text-[#55433d]">
              <Link href={isAuctionCheckout ? "/auctions" : "/cart"} className="hover:text-[#974226]">
                {isAuctionCheckout ? "Đấu giá" : "Giỏ hàng"}
              </Link>
              <span className="text-[#dbc1b9]">/</span>
              <span className="text-[#974226] font-semibold">Thanh toán</span>
              <span className="text-[#dbc1b9]">/</span>
              <span className="text-[#88726c]">Xác nhận thanh toán</span>
            </div>

            <form onSubmit={submit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 space-y-6">
                <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 md:p-8 space-y-4">
                  <div className="flex items-center gap-3 mb-1">
                    <span className="w-7 h-7 rounded-full bg-[#f8e5d6] text-[#974226] text-sm flex items-center justify-center font-bold">1</span>
                    <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold">Địa chỉ nhận hàng</h2>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="block text-sm">
                      <span className="block text-xs font-bold text-[#55433d] mb-1">Người nhận</span>
                      <input className={inputClass} required minLength={2} value={form.receiverName} onChange={(e) => update("receiverName", e.target.value)} />
                    </label>
                    <label className="block text-sm">
                      <span className="block text-xs font-bold text-[#55433d] mb-1">Số điện thoại</span>
                      <input className={inputClass} required minLength={8} inputMode="tel" value={form.receiverPhone} onChange={(e) => update("receiverPhone", e.target.value)} />
                    </label>
                  </div>
                  <label className="block text-sm">
                    <span className="block text-xs font-bold text-[#55433d] mb-1">Địa chỉ nhận hàng</span>
                    <input className={inputClass} required minLength={5} value={form.shippingAddress} onChange={(e) => update("shippingAddress", e.target.value)} placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành" />
                  </label>
                  <label className="block text-sm">
                    <span className="block text-xs font-bold text-[#55433d] mb-1">Ghi chú cho người bán (nếu có)</span>
                    <input className={inputClass} value={form.note} onChange={(e) => update("note", e.target.value)} />
                  </label>
                </section>

                <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 md:p-8">
                  <div className="flex items-center gap-3 mb-5">
                    <span className="w-7 h-7 rounded-full bg-[#f8e5d6] text-[#974226] text-sm flex items-center justify-center font-bold">2</span>
                    <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold">Phương thức thanh toán</h2>
                  </div>
                  <div className="p-4 md:p-5 rounded-2xl border-2 border-[#974226] bg-[#ffdbd0]/20 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white border border-[#dbc1b9]/40 flex items-center justify-center">
                        <span className="material-symbols-outlined text-[#974226] text-[22px]">
                          {auctionOrderAlreadyPaid ? "account_balance_wallet" : "qr_code_2"}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold">
                            {auctionOrderAlreadyPaid ? "Ví REWORE (Đã giữ & thanh toán)" : "Chuyển khoản VietQR"}
                          </span>
                          <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#dae9b5] text-[#151f01]">
                            {auctionOrderAlreadyPaid ? "Đã trừ tiền từ ví" : "Chuyển thẳng cho người bán"}
                          </span>
                        </div>
                        <p className="text-xs text-[#55433d]">
                          {auctionOrderAlreadyPaid
                            ? "Tiền thắng đấu giá đã được thanh toán qua ví khi kết thúc phiên. Chỉ cần xác nhận địa chỉ nhận hàng."
                            : "Sau khi đặt đơn, bạn quét QR chuyển khoản vào tài khoản ngân hàng của shop"}
                        </p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-[#974226]">check_circle</span>
                  </div>

                  <div className="mt-6 p-4 rounded-2xl bg-[#fff1e8] border border-[#feeadc] flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#556138] text-[22px]" style={{ fontVariationSettings: "'FILL' 1" }}>lock</span>
                    <p className="text-xs text-[#55433d]">
                      {auctionOrderAlreadyPaid ? (
                        <>
                          <span className="font-bold text-[#231a11]">Đơn đấu giá đã thanh toán:</span> sau khi bạn xác nhận địa chỉ, người bán sẽ nhận được thông tin giao hàng ngay.
                        </>
                      ) : (
                        <>
                          <span className="font-bold text-[#231a11]">Thanh toán trực tiếp:</span> bạn chuyển tiền thẳng cho người bán. Người bán xác nhận đã nhận tiền rồi mới gửi hàng, nên hãy kiểm tra kỹ tên chủ tài khoản trước khi chuyển.
                        </>
                      )}
                    </p>
                  </div>
                </section>
              </div>

              <aside className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
                <div className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 md:p-8">
                  {isAuctionCheckout && existingOrder ? (
                    <div className="mb-6 p-3 rounded-2xl bg-[#fff2de] border border-[#f3cca0] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#8b4c09]">
                        <span className="material-symbols-outlined text-[18px]">gavel</span>
                        <span>Đơn thắng đấu giá · thanh toán trong</span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white text-[#974226] font-mono font-bold text-xs">{formatHms(unpaidSeconds)}</span>
                    </div>
                  ) : heldByMe && holdSeconds > 0 ? (
                    <div className="mb-6 p-3 rounded-2xl bg-[#fff2de] border border-[#f3cca0] flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#8b4c09]">
                        <span className="material-symbols-outlined text-[18px]">timer</span>
                        <span>Món này đang được giữ riêng cho bạn</span>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-white text-[#974226] font-mono font-bold text-xs">{formatCountdown(holdSeconds)}</span>
                    </div>
                  ) : null}

                  <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold mb-5">Tóm tắt đơn hàng</h3>

                  <div className="flex gap-4 pb-6 border-b border-[#f2dfd1]">
                    <div className="relative w-24 h-28 rounded-2xl overflow-hidden bg-[#feeadc] shrink-0">
                      {image && <Image src={image} alt={product.title} fill className="object-cover" sizes="96px" />}
                    </div>
                    <div className="min-w-0 flex flex-col justify-between">
                      <div>
                        <h4 className="font-bold line-clamp-2">{product.title}</h4>
                        <p className="text-xs text-[#55433d] mt-0.5">{sellerDisplayName(product.seller)}</p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {isAuctionCheckout && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ffdbd0]/70 text-[#7b2e14]">Thắng đấu giá</span>}
                          {product.brand && <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#fff1e8] text-[#55433d]">{product.brand}</span>}
                          {product.size && <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#fff1e8] text-[#55433d]">Size {product.size}</span>}
                        </div>
                      </div>
                      <span className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#974226] text-right">{formatVnd(displayAmount)}</span>
                    </div>
                  </div>

                  <div className="py-5 space-y-3 text-sm text-[#55433d]">
                    <div className="flex justify-between"><span>Tạm tính</span><span className="text-[#231a11] font-medium">{formatVnd(displayAmount)}</span></div>
                    <div className="flex justify-between"><span>Phí vận chuyển</span><span className="text-[#231a11] font-medium">Miễn phí</span></div>
                    <div className="flex justify-between"><span>Phí bảo vệ người mua</span><span className="text-[#556138] font-bold">0đ (Miễn phí)</span></div>
                    <div className="pt-3 border-t border-[#f2dfd1] flex justify-between items-baseline">
                      <span className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#231a11]">Tổng cộng</span>
                      <span className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#974226]">{formatVnd(displayAmount)}</span>
                    </div>
                  </div>

                  {error && <p className="mb-4 rounded-xl bg-[#ffdad6] px-4 py-3 text-sm text-[#93000a]">{error}</p>}

                  <button
                    type="submit"
                    disabled={submitting || !buyable}
                    className="w-full py-4 px-6 rounded-2xl bg-[#974226] hover:bg-[#b65a3c] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all disabled:opacity-50"
                  >
                    <span>
                      {submitting
                        ? isAuctionCheckout
                          ? "Đang lưu thông tin..."
                          : "Đang tạo đơn..."
                        : isOwn
                        ? "Đây là sản phẩm của bạn"
                        : buyable
                        ? auctionOrderAlreadyPaid
                          ? "Xác nhận địa chỉ giao hàng"
                          : `Thanh toán ${formatVnd(displayAmount)}`
                        : isAuctionCheckout
                        ? "Đơn hàng không còn chờ thanh toán"
                        : heldByOther
                        ? holdSeconds > 0
                          ? `Đang được người khác giữ · ${formatCountdown(holdSeconds)}`
                          : "Đang được người khác giữ"
                        : "Sản phẩm không còn khả dụng"}
                    </span>
                    {buyable && !submitting && <span className="material-symbols-outlined text-[18px]">arrow_forward</span>}
                  </button>

                  <div className="mt-4 pt-4 border-t border-[#feeadc] flex items-center justify-center gap-2 text-center text-[11px] text-[#55433d]">
                    <span className="material-symbols-outlined text-[16px] text-[#556138]">lock</span>
                    <span>Chuyển khoản trực tiếp cho shop, kiểm tra kỹ tên chủ tài khoản</span>
                  </div>
                </div>
              </aside>
            </form>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fff8f5]" />}>
      <CheckoutContent />
    </Suspense>
  );
}
