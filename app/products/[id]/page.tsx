"use client";

import Link from "next/link";
import { categoryLabel } from "@/app/lib/categories";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import LoginModal from "../../components/LoginModal";
import { useAuth } from "../../context/AuthContext";
import { notifySellerDataChanged, useSellerSync } from "../../lib/seller-sync";
import {
  ApiError,
  apiAssetUrl,
  cartApi,
  conversationsApi,
  holdsApi,
  productsApi,
  sellerDisplayName,
  wishlistApi,
  type Product,
  type ProductCondition,
} from "../../lib/api";

const CONDITION_LABEL: Record<ProductCondition, string> = {
  NEW: "Mới, còn tag",
  LIKE_NEW: "Như mới",
  GOOD: "Còn tốt",
  FAIR: "Đã dùng nhiều",
  POOR: "Cũ, có lỗi",
};

const AVAILABILITY_LABEL: Record<string, string> = {
  available: "CÒN HÀNG",
  upcoming_drop: "SẮP MỞ BÁN",
  held: "ĐANG ĐƯỢC GIỮ",
  sold: "ĐÃ BÁN",
};

function formatVnd(amount: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function ProductDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const productId = params?.id ?? "";
  const { isLoggedIn, isLoading, user } = useAuth();

  const [product, setProduct] = useState<Product | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [wishlistOn, setWishlistOn] = useState(false);
  const [cartOn, setCartOn] = useState(false);
  const [cartBusy, setCartBusy] = useState(false);
  const [holdBusy, setHoldBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [modalSource, setModalSource] = useState("general");
  const expiredSyncRef = useRef<string | null>(null);

  const reloadProduct = useCallback(async () => {
    if (!productId) return;
    try {
      const res = await productsApi.get(productId);
      setProduct(res.data);
      setNowMs(Date.now());
    } catch {
      // keep the current view
    }
  }, [productId]);

  useEffect(() => {
    if (!productId) return;

    let cancelled = false;
    // Đổi sản phẩm thì bật cờ đang tải trước khi gọi API.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    setMessage("");

    productsApi
      .get(productId)
      .then((res) => {
        if (!cancelled) {
          setProduct(res.data);
          setActiveImage(0);
          if (isLoggedIn) {
            Promise.allSettled([
              cartApi.check(res.data.id),
              wishlistApi.check(res.data.id),
            ]).then(([cartResult, wishlistResult]) => {
              if (cancelled) return;
              if (cartResult.status === "fulfilled") setCartOn(cartResult.value.isInCart);
              if (wishlistResult.status === "fulfilled") setWishlistOn(wishlistResult.value.isInWishlist);
            });
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setMessage(err instanceof ApiError ? err.message : "Không tải được sản phẩm.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, productId]);

  useEffect(() => {
    if (!product?.hold) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [product?.hold]);

  useSellerSync(reloadProduct, Boolean(productId));

  useEffect(() => {
    if (!productId) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void reloadProduct();
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [productId, reloadProduct]);

  const images = useMemo(() => {
    if (!product?.images?.length) return [];
    return product.images.map((img) => apiAssetUrl(img));
  }, [product]);

  const mainImage = images[activeImage] || images[0] || "";
  const sellerName = product ? sellerDisplayName(product.seller) : "REWORE Seller";
  const isOwn = Boolean(product && user?.id === product.sellerId);
  const holdSecondsLeft = product?.hold ? Math.max(0, Math.floor((new Date(product.hold.expiresAt).getTime() - nowMs) / 1000)) : 0;
  const holdMmSs =
    holdSecondsLeft > 0
      ? `${String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:${String(holdSecondsLeft % 60).padStart(2, "0")}`
      : "";
  const heldByMe = Boolean(product?.hold?.heldByMe && holdSecondsLeft > 0);
  const heldByOther = Boolean(
    (product?.availabilityStatus === "held" && !heldByMe) ||
      (product?.hold && !product.hold.heldByMe && holdSecondsLeft > 0)
  );
  const canHold = product?.status === "ACTIVE" && product?.availabilityStatus === "available" && !heldByOther;
  const canBuy = !isOwn && (canHold || heldByMe);
  const isAuction = product?.status === "AUCTION";

  const holdExpiresAt = product?.hold?.expiresAt ?? null;
  useEffect(() => {
    if (!holdExpiresAt || holdSecondsLeft > 0) return;
    if (expiredSyncRef.current === holdExpiresAt) return;
    expiredSyncRef.current = holdExpiresAt;
    const timer = window.setTimeout(() => {
      void reloadProduct();
    }, 500);
    return () => window.clearTimeout(timer);
  }, [holdExpiresAt, holdSecondsLeft, reloadProduct]);

  const toggleWishlist = async () => {
    if (!product) return;
    if (!isLoggedIn) {
      setModalSource("wishlist");
      setLoginModalOpen(true);
      return;
    }

    const nextState = !wishlistOn;
    setWishlistOn(nextState);

    try {
      if (nextState) {
        await wishlistApi.add(product.id);
      } else {
        await wishlistApi.remove(product.id);
      }
    } catch (err) {
      if (nextState && err instanceof ApiError && err.status === 409) return;
      setWishlistOn(!nextState);
      setMessage(err instanceof ApiError ? err.message : "Cập nhật wishlist thất bại.");
    } finally {
    }
  };

  const addToCart = async () => {
    if (!product) return;
    if (!isLoggedIn) {
      setModalSource("cart");
      setLoginModalOpen(true);
      return;
    }

    setCartBusy(true);
    try {
      await cartApi.add(product.id);
      setCartOn(true);
      setMessage("Đã thêm món này vào giỏ hàng.");
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setCartOn(true);
        return;
      }
      setMessage(err instanceof ApiError ? err.message : "Không thể thêm vào giỏ hàng.");
    } finally {
      setCartBusy(false);
    }
  };

  const holdProduct = async () => {
    if (!product) return;
    if (!isLoggedIn) {
      setModalSource("hold");
      setLoginModalOpen(true);
      return;
    }

    setHoldBusy(true);
    setMessage("");
    try {
      const res = await holdsApi.create(product.id);
      setMessage(`${res.message}. Đang chuyển sang trang nhắn tin với chủ shop...`);
      await reloadProduct();
      notifySellerDataChanged();
      try {
        const convRes = await conversationsApi.start({
          sellerId: product.sellerId,
          productId: product.id,
        });
        router.push(`/messages?c=${encodeURIComponent(convRes.data.id)}`);
        return;
      } catch {
        // Giữ hàng đã thành công; nếu chưa mở được chat thì giữ lại trạng thái đã giữ trên trang.
      }
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể giữ hàng.");
      await reloadProduct();
    } finally {
      setHoldBusy(false);
    }
  };

  const releaseHold = async () => {
    if (!product) return;
    setHoldBusy(true);
    setMessage("");
    try {
      const mine = await holdsApi.mine();
      const hold = mine.data.find((item) => item.productId === product.id);
      if (hold) {
        const res = await holdsApi.release(hold.id);
        setMessage(res.message);
        notifySellerDataChanged();
      }
      await reloadProduct();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể huỷ giữ hàng.");
    } finally {
      setHoldBusy(false);
    }
  };

  const startChat = async () => {
    if (!product) return;
    if (!isLoggedIn) {
      setModalSource("hold");
      setLoginModalOpen(true);
      return;
    }
    try {
      const res = await conversationsApi.start({ sellerId: product.sellerId, productId: product.id });
      router.push(`/messages?c=${res.data.id}`);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể mở cuộc trò chuyện.");
    }
  };

  return (
    <div className="bg-[#fff8f5] text-[#231a11] font-body-md antialiased min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-grow w-full max-w-[1200px] mx-auto px-5 sm:px-6 py-8">
        {/* Back Link */}
        <div className="mb-6">
          <Link
            href="/shop"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#88726c] hover:text-[#974226] transition-colors"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            <span>Về cửa hàng</span>
          </Link>
        </div>

        {loading || isLoading ? (
          <div className="flex items-center justify-center py-28">
            <div className="w-8 h-8 rounded-full border-2 border-[#974226] border-t-transparent animate-spin"></div>
          </div>
        ) : !product ? (
          <div className="bg-white border border-[#dbc1b9]/40 rounded-3xl p-12 text-center max-w-md mx-auto my-12 shadow-xs">
            <span className="material-symbols-outlined text-4xl text-[#88726c] mb-3">inventory_2</span>
            <h1 className="font-headline-lg text-2xl font-bold text-[#231a11] mb-2">Item Not Found</h1>
            <p className="text-sm text-[#55433d] mb-6">Món này có thể đã bán hoặc đã bị gỡ.</p>
            <Link
              href="/shop"
              className="inline-flex px-6 py-2.5 bg-[#974226] text-white rounded-full font-label-md text-xs font-semibold"
            >
              Browse other drops
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {message && (
              <div className="bg-[#fff1e8] border border-[#dbc1b9] rounded-2xl p-4 text-xs font-semibold text-[#231a11] flex items-center gap-2">
                <span className="material-symbols-outlined text-[#974226]">info</span>
                <span>{message}</span>
              </div>
            )}

            {/* Product Detail Grid (Gallery + Details Panel) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Gallery (7 cols) */}
              <div className="lg:col-span-7 space-y-4">
                <div className="relative aspect-[3/4] w-full rounded-[24px] overflow-hidden bg-[#f8e5d6] shadow-md border border-[#dbc1b9]/30">
                  {mainImage ? (
                    <img
                      src={mainImage}
                      alt={product.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#88726c]">
                      <span className="material-symbols-outlined text-4xl mb-2">checkroom</span>
                      <span className="font-label-md text-sm">Chưa có ảnh</span>
                    </div>
                  )}

                  {/* Top badges */}
                  <div className="absolute top-4 left-4 flex gap-2">
                    <span className="px-3 py-1 rounded-full bg-[#974226] text-white text-[11px] font-bold tracking-wider uppercase shadow-xs">
                      {AVAILABILITY_LABEL[product.availabilityStatus ?? "available"] || product.status}
                    </span>
                  </div>

                  {/* Frosted Heart Button */}
                  <button
                    onClick={toggleWishlist}
                    className={`absolute top-4 right-4 w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center transition-all z-10 shadow-xs ${
                      wishlistOn ? "bg-white text-[#974226]" : "bg-white/50 text-[#231a11] hover:bg-white/80"
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-xl"
                      style={{ fontVariationSettings: wishlistOn ? "'FILL' 1" : "'FILL' 0" }}
                    >
                      favorite
                    </span>
                  </button>
                  {/* Carousel Navigation Arrows + Slide Counter + Dots (Instagram style) */}
                  {images.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveImage((prev) => (prev - 1 + images.length) % images.length)}
                        aria-label="Ảnh trước"
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/88 hover:bg-white text-[#231a11] shadow-md flex items-center justify-center backdrop-blur-sm transition-transform active:scale-95 z-10"
                      >
                        <span className="material-symbols-outlined text-[22px]">chevron_left</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveImage((prev) => (prev + 1) % images.length)}
                        aria-label="Ảnh tiếp theo"
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/88 hover:bg-white text-[#231a11] shadow-md flex items-center justify-center backdrop-blur-sm transition-transform active:scale-95 z-10"
                      >
                        <span className="material-symbols-outlined text-[22px]">chevron_right</span>
                      </button>
                      <span className="tabular-nums absolute bottom-4 right-4 px-2.5 py-1 rounded-full bg-[#231a11]/78 backdrop-blur-md text-white text-xs font-semibold z-10">
                        {activeImage + 1} / {images.length}
                      </span>
                      <div className="absolute bottom-4 inset-x-0 flex items-center justify-center gap-1.5 z-10 pointer-events-auto">
                        {images.map((_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setActiveImage(idx)}
                            aria-label={`Ảnh ${idx + 1}`}
                            className={`h-1.5 rounded-full transition-all ${
                              activeImage === idx ? "w-4 bg-white" : "w-1.5 bg-white/55 hover:bg-white/85"
                            }`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Thumbnails row */}
                {images.length > 1 && (
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pt-2">
                    {images.map((img, idx) => (
                      <button
                        key={`${img}-${idx}`}
                        onClick={() => setActiveImage(idx)}
                        className={`relative w-20 h-24 rounded-xl overflow-hidden flex-shrink-0 border-2 transition-all ${
                          activeImage === idx ? "border-[#974226] scale-102" : "border-transparent opacity-70 hover:opacity-100"
                        }`}
                      >
                        <img src={img} alt={`Thumbnail ${idx + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Panel (5 cols) */}
              <div className="lg:col-span-5 space-y-6">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-xs uppercase font-bold tracking-widest text-[#974226]">
                      {product.brand || "Hàng si"}
                    </span>
                    <span className="text-xs text-[#88726c]">·</span>
                    <span className="text-xs font-semibold text-[#55433d]">
                      {categoryLabel(product.category)}
                    </span>
                  </div>

                  <h1 className="font-display-lg text-2xl sm:text-3xl font-bold text-[#231a11] tracking-tight leading-snug">
                    {product.title}
                  </h1>

                  <p className="font-display-lg text-2xl sm:text-3xl text-[#974226] font-bold mt-3">
                    {formatVnd(product.price)}
                  </p>
                </div>

                {/* Seller Strip */}
                <div className="bg-[#fff1e8] border border-[#dbc1b9]/40 rounded-2xl p-4 flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#feeadc] text-[#974226] font-bold flex items-center justify-center text-sm border border-[#dbc1b9]/50">
                      {sellerName[0]?.toUpperCase() || "S"}
                    </div>
                    <div>
                      <h4 className="font-label-md text-sm font-bold text-[#231a11] flex items-center gap-1.5">
                        <span>{sellerName}</span>
                        {product.seller?.isVerified && (
                          <span className="material-symbols-outlined text-[#556138] text-base" title="Verified Seller">
                            verified
                          </span>
                        )}
                      </h4>
                      <p className="font-body-md text-xs text-[#55433d]">
                        Người bán trên REWORE
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 text-[11px] bg-[#dae9b5] text-[#151f01] font-semibold px-2 py-0.5 rounded-full">
                    Top Rated
                  </span>
                </div>

                {/* Garment Facts Grid */}
                <div className="grid grid-cols-2 gap-3 bg-white border border-[#dbc1b9]/40 rounded-2xl p-4 text-xs">
                  <div>
                    <span className="text-[#88726c] block mb-0.5">Condition</span>
                    <strong className="text-[#231a11] font-semibold">{CONDITION_LABEL[product.condition]}</strong>
                  </div>
                  <div>
                    <span className="text-[#88726c] block mb-0.5">Size</span>
                    <strong className="text-[#231a11] font-semibold">{product.size || "Free Size"}</strong>
                  </div>
                  <div>
                    <span className="text-[#88726c] block mb-0.5">Color Palette</span>
                    <strong className="text-[#231a11] font-semibold">{product.color || "Chưa ghi"}</strong>
                  </div>
                  <div>
                    <span className="text-[#88726c] block mb-0.5">Authenticity</span>
                    <strong className="text-[#556138] font-semibold">Verified Escrow</strong>
                  </div>
                </div>

                {/* Delivery details & Purchase controls */}
                <div className="space-y-3 pt-2">
                  {isAuction ? (
                    <div className="space-y-3">
                      <div className="p-4 rounded-2xl bg-[#feeadc]/60 border border-[#974226]/30 text-xs text-[#974226]">
                        <p className="font-semibold flex items-center gap-1.5 mb-1">
                          <span className="material-symbols-outlined text-base">gavel</span>
                          Sản phẩm mở bán theo hình thức Đấu giá
                        </p>
                        <p className="text-[#55433d]">
                          Món đồ độc bản này được người bán đưa vào sàn đấu giá để người mua tự do trả giá. Bạn có thể tham gia trả giá ngay tại phòng đấu giá trực tiếp.
                        </p>
                      </div>

                      <Link
                        href="/auctions"
                        className="w-full py-3.5 bg-[#4a2e63] text-white rounded-full font-label-md text-xs font-semibold hover:bg-[#5e3b7d] transition-all shadow-md flex items-center justify-center gap-2 active:scale-95"
                      >
                        <span className="material-symbols-outlined text-base">gavel</span>
                        <span>Tham gia Đấu giá món này</span>
                      </Link>
                    </div>
                  ) : (
                    <>
                      {heldByMe && holdSecondsLeft > 0 && (
                        <div className="p-3 rounded-2xl bg-[#fff2de] border border-[#f3cca0] text-xs text-[#8b4c09] flex items-center justify-between gap-3">
                          <span className="font-semibold">Món này đang được giữ riêng cho bạn</span>
                          <span className="px-2.5 py-1 rounded-full bg-white text-[#974226] font-mono font-bold">
                            {String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:{String(holdSecondsLeft % 60).padStart(2, "0")}
                          </span>
                        </div>
                      )}
                      {heldByOther && (
                        <div className="p-3 rounded-2xl bg-[#f2dfd1]/60 border border-[#dbc1b9] text-xs text-[#55433d] flex items-center justify-between gap-3">
                          <span>
                            Món này đang được người dùng khác giữ trong tối đa 1 giờ. Nếu họ không thanh toán kịp hoặc huỷ giữ, món sẽ mở lại.
                          </span>
                          {holdSecondsLeft > 0 && (
                            <span className="px-2.5 py-1 rounded-full bg-white text-[#974226] font-mono font-bold shrink-0">
                              {String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:{String(holdSecondsLeft % 60).padStart(2, "0")}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex gap-3 pt-2">
                        <button
                          disabled={
                            isOwn ||
                            heldByOther ||
                            holdBusy ||
                            (!heldByMe && !canHold)
                          }
                          onClick={() => {
                            if (heldByMe) {
                              void startChat();
                            } else if (canHold) {
                              void holdProduct();
                            }
                          }}
                          className={`flex-1 py-3 rounded-full font-label-md text-xs font-semibold transition-all shadow-sm flex items-center justify-center gap-2 ${
                            heldByOther
                              ? "border border-[#dbc1b9] bg-[#f4ece6] text-[#786a60] cursor-not-allowed opacity-80"
                              : "bg-[#974226] text-white hover:bg-[#b65a3c] disabled:opacity-50"
                          }`}
                        >
                          <span className="material-symbols-outlined text-base">
                            {heldByOther
                              ? "lock_clock"
                              : heldByMe
                              ? "chat"
                              : "timer"}
                          </span>
                          <span className="tabular-nums">
                            {isOwn
                              ? "Sản phẩm của bạn"
                              : holdBusy
                              ? "Đang giữ hàng..."
                              : heldByMe
                              ? "Mua ngay"
                              : heldByOther
                              ? holdMmSs
                                ? `Đang có người giữ · ${holdMmSs}`
                                : "Đang có người giữ"
                              : canHold
                              ? "Giữ hàng"
                              : "Đã bán hết"}
                          </span>
                        </button>

                        <button
                          disabled={!canBuy || cartBusy || cartOn}
                          onClick={addToCart}
                          className="px-5 py-3 border border-[#974226] text-[#974226] rounded-full font-label-md text-xs font-semibold hover:bg-[#feeadc] transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
                        >
                          <span className="material-symbols-outlined text-base">shopping_bag</span>
                          <span>{cartOn ? "Đã trong giỏ" : "Thêm vào giỏ"}</span>
                        </button>
                      </div>

                      {!isOwn && (
                        <div className="flex gap-3">
                          {heldByMe && (
                            <button
                              disabled={holdBusy}
                              onClick={releaseHold}
                              className="flex-1 py-2.5 border border-[#dbc1b9] text-[#55433d] rounded-full font-label-md text-xs font-semibold tabular-nums hover:bg-[#feeadc] transition-all disabled:opacity-50"
                            >
                              {holdMmSs ? `Huỷ giữ · ${holdMmSs}` : "Huỷ giữ"}
                            </button>
                          )}
                          <button
                            onClick={startChat}
                            className="flex-1 py-2.5 border border-[#dbc1b9] text-[#231a11] rounded-full font-label-md text-xs font-semibold hover:bg-[#feeadc] transition-all flex items-center justify-center gap-1.5"
                          >
                            <span className="material-symbols-outlined text-base">chat</span>
                            <span>Nhắn tin cho shop</span>
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  <p className="text-[11px] text-[#88726c] text-center pt-1">
                    Giữ hàng 1 giờ: thanh toán trong thời gian giữ, quá hạn món được mở lại và bạn bị trừ 5 điểm uy tín.
                  </p>
                </div>

                {/* Description */}
                <div className="border-t border-[#dbc1b9]/30 pt-4">
                  <h3 className="font-headline-md text-sm font-bold text-[#231a11] mb-2">
                    Mô tả món đồ
                  </h3>
                  <p className="font-body-md text-xs text-[#55433d] leading-relaxed whitespace-pre-line">
                    {product.description || "Người bán chưa thêm mô tả. Nhắn tin cho shop để hỏi thêm về tình trạng."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />

      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        actionSource={modalSource}
      />
    </div>
  );
}
