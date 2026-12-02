"use client";

import Link from "next/link";
import { categoryLabel } from "@/app/lib/categories";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

export type FeedPostBadge = "available" | "upcoming" | "auction" | "held" | "sold";

export interface FeedPostItem {
  id: string | number;
  apiId?: string;
  sellerId?: string;
  sellerAvatar?: string | null;
  sellerVerified?: boolean;
  sellerReputation?: number;
  name: string;
  description?: string;
  brand: string;
  size: string;
  condition: string;
  meta: string;
  shop: string;
  shopInitial: string;
  price: number;
  priceLabel: string;
  badge: FeedPostBadge;
  badgeLabel?: string;
  hold?: { expiresAt: string; heldByMe: boolean } | null;
  images: string[];
  isWishlist?: boolean;
  dropTime?: string;
  category: string;
  createdAt?: string;
}

interface InstagramPostCardProps {
  item: FeedPostItem;
  onToggleWishlist: () => void;
  onAddToCart: () => void;
  onChatSeller: () => void;
  onShare: (url: string) => void;
  onActionClick: () => void;
  onHoldToggle?: () => void;
  holdBusy?: boolean;
  nowMs?: number;
  inCart: boolean;
  cartBusy: boolean;
  isOwnPost?: boolean;
}

function formatHoldMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return "Mới đăng";
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60000));
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(new Date(iso)).replace(/-/g, "/");
}

const BADGE_STYLE: Record<FeedPostBadge, { label: string; cls: string }> = {
  available: { label: "Còn hàng", cls: "bg-[#e6efd2] text-[#3d4a22]" },
  upcoming: { label: "Sắp mở bán", cls: "bg-[#556138] text-white" },
  auction: { label: "Đấu giá Live", cls: "bg-[#3b2550] text-white" },
  held: { label: "Đang giữ 1h", cls: "bg-[#fff2de] text-[#974226]" },
  sold: { label: "Đã bán", cls: "bg-[#ede1d2] text-[#655d52]" },
};

/** Instagram-inspired vertical feed post card with multi-photo carousel, double-tap like, chat, and direct commerce actions. */
export default function InstagramPostCard({
  item,
  onToggleWishlist,
  onAddToCart,
  onChatSeller,
  onShare,
  onActionClick,
  onHoldToggle,
  holdBusy = false,
  nowMs,
  inCart,
  cartBusy,
  isOwnPost = false,
}: InstagramPostCardProps) {
  const router = useRouter();
  const [slideIndex, setSlideIndex] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [heartPulse, setHeartPulse] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const images = item.images;
  const totalSlides = images.length;
  const safeIndex = totalSlides === 0 ? 0 : Math.min(slideIndex, totalSlides - 1);
  const productUrl = item.apiId ? `/products/${item.apiId}` : `/products/${item.id}`;
  const isSold = item.badge === "sold";
  const isAuction = item.badge === "auction";
  const isUpcoming = item.badge === "upcoming";
  const isHeld = item.badge === "held";
  const badgeMeta = BADGE_STYLE[item.badge];
  const holdSecondsLeft =
    isHeld && item.hold?.expiresAt && nowMs !== undefined
      ? Math.max(0, Math.floor((new Date(item.hold.expiresAt).getTime() - nowMs) / 1000))
      : null;
  const holdCountdown =
    holdSecondsLeft !== null && holdSecondsLeft > 0 ? formatHoldMmSs(holdSecondsLeft) : null;
  const resolvedBadgeLabel =
    isUpcoming && item.dropTime
      ? `Drop ${item.dropTime}`
      : isHeld && holdCountdown
      ? `Đang giữ · ${holdCountdown}`
      : item.badgeLabel || badgeMeta.label;

  const stepSlide = (delta: -1 | 1) => {
    if (totalSlides <= 1) return;
    setSlideIndex((safeIndex + delta + totalSlides) % totalSlides);
  };

  const handleDoubleClick = () => {
    if (isSold) return;
    if (!item.isWishlist) onToggleWishlist();
    setHeartPulse(true);
    window.setTimeout(() => setHeartPulse(false), 650);
  };

  return (
    <article className="bg-white rounded-[22px] border border-[#231a11]/[0.08] shadow-[0_6px_26px_rgba(35,26,17,0.04)] overflow-hidden">
      {/* 1. Instagram Author Header */}
      <header className="px-4 py-3 flex items-center justify-between gap-3 border-b border-[#f5ebe1]">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={item.sellerId ? `/shop?sellerId=${encodeURIComponent(item.sellerId)}` : productUrl}
            className="w-9 h-9 rounded-full p-[1.5px] bg-[#974226]/25 shrink-0 block overflow-hidden"
          >
            {item.sellerAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.sellerAvatar}
                alt={item.shop}
                className="w-full h-full rounded-full object-cover bg-[#fff8f5]"
              />
            ) : (
              <span className="w-full h-full rounded-full bg-[#fff1e8] text-[#974226] font-bold text-xs flex items-center justify-center">
                {item.shopInitial}
              </span>
            )}
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1 min-w-0">
              <Link
                href={item.sellerId ? `/shop?sellerId=${encodeURIComponent(item.sellerId)}` : productUrl}
                className="text-[13.5px] font-bold text-[#231a11] hover:text-[#974226] truncate transition-colors"
              >
                {item.shop}
              </Link>
              {item.sellerVerified && (
                <span
                  className="material-symbols-outlined text-[14px] text-[#974226] shrink-0"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  title="Shop đã xác minh"
                >
                  verified
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#88726c] truncate">
              {formatRelativeTime(item.createdAt)} · {categoryLabel(item.category)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold tracking-wide tabular-nums ${badgeMeta.cls}`}>
            {resolvedBadgeLabel}
          </span>
          <Link
            href={productUrl}
            className="p-1.5 rounded-full text-[#655d52] hover:text-[#231a11] hover:bg-[#fff8f5] transition-colors"
            title="Mở trang sản phẩm"
            aria-label="Mở trang sản phẩm"
          >
            <span className="material-symbols-outlined text-[18px]">open_in_new</span>
          </Link>
        </div>
      </header>

      {/* 2. Interactive Multi-Photo Portrait Carousel Stage (4:5) */}
      <div
        className="relative aspect-square w-full bg-[#f5ebe1] overflow-hidden select-none"
        onDoubleClick={handleDoubleClick}
        onTouchStart={(e) => {
          touchStartX.current = e.changedTouches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || totalSlides <= 1) return;
          const deltaX = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
          if (deltaX > 40) stepSlide(-1);
          else if (deltaX < -40) stepSlide(1);
          touchStartX.current = null;
        }}
      >
        {totalSlides > 0 ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={images[safeIndex]}
            alt={`${item.name} — ảnh ${safeIndex + 1}`}
            onClick={() => {
              if (totalSlides === 1) router.push(productUrl);
            }}
            className={`w-full h-full object-cover transition-opacity duration-300 ${
              totalSlides === 1 ? "cursor-pointer" : ""
            } ${isSold ? "grayscale-[25%]" : ""}`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[#88726c] p-8 text-center">
            <span className="material-symbols-outlined text-4xl mb-2">checkroom</span>
            <p className="text-xs font-semibold text-[#231a11]">Chưa có ảnh sản phẩm</p>
          </div>
        )}

        {/* Double-tap heart pop animation */}
        {heartPulse && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-20">
            <span
              className="material-symbols-outlined text-[72px] text-white drop-shadow-[0_6px_20px_rgba(0,0,0,0.45)] animate-ping"
              style={{ fontVariationSettings: "'FILL' 1" }}
            >
              favorite
            </span>
          </div>
        )}

        {/* Top-right slide counter (Instagram 1 / N pill) */}
        {totalSlides > 1 && (
          <div className="tabular-nums absolute top-3.5 right-3.5 z-10 rounded-full bg-[#231a11]/75 backdrop-blur-md text-white px-2.5 py-1 text-[11px] font-bold">
            {safeIndex + 1} / {totalSlides}
          </div>
        )}

        {/* Left / Right carousel navigation buttons */}
        {totalSlides > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                stepSlide(-1);
              }}
              aria-label="Ảnh trước"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/88 hover:bg-white text-[#231a11] shadow-md flex items-center justify-center backdrop-blur-sm transition-transform active:scale-95 z-10"
            >
              <span className="material-symbols-outlined text-[20px]">chevron_left</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                stepSlide(1);
              }}
              aria-label="Ảnh tiếp theo"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/88 hover:bg-white text-[#231a11] shadow-md flex items-center justify-center backdrop-blur-sm transition-transform active:scale-95 z-10"
            >
              <span className="material-symbols-outlined text-[20px]">chevron_right</span>
            </button>
          </>
        )}
      </div>

      {/* 3. Instagram Action Row + Dots + Direct Buy CTA */}
      <div className="px-4 pt-3 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {!isSold && (
            <button
              type="button"
              onClick={onToggleWishlist}
              aria-label={item.isWishlist ? "Bỏ yêu thích" : "Thêm vào yêu thích"}
              className={`p-1.5 rounded-full transition-colors ${
                item.isWishlist
                  ? "text-[#974226] bg-[#fff1e8]"
                  : "text-[#231a11] hover:text-[#974226] hover:bg-[#fff8f5]"
              }`}
              title="Yêu thích"
            >
              <span
                className="material-symbols-outlined text-[22px]"
                style={{ fontVariationSettings: item.isWishlist ? "'FILL' 1" : "'FILL' 0" }}
              >
                favorite
              </span>
            </button>
          )}

          {isOwnPost ? (
            <Link
              href={item.apiId ? `/seller/products/${item.apiId}/edit` : "/seller/inventory"}
              aria-label="Sửa bài đăng của shop"
              className="p-1.5 rounded-full text-[#974226] bg-[#fff1e8] hover:bg-[#feeadc] transition-colors"
              title="Bài của shop bạn — Chỉnh sửa"
            >
              <span className="material-symbols-outlined text-[20px]">edit</span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={onChatSeller}
              aria-label="Nhắn tin hỏi shop"
              className="p-1.5 rounded-full text-[#231a11] hover:text-[#974226] hover:bg-[#fff8f5] transition-colors"
              title="Nhắn tin hỏi shop"
            >
              <span className="material-symbols-outlined text-[21px]">chat_bubble_outline</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onShare(productUrl)}
            aria-label="Chia sẻ sản phẩm"
            className="p-1.5 rounded-full text-[#231a11] hover:text-[#974226] hover:bg-[#fff8f5] transition-colors"
            title="Sao chép liên kết"
          >
            <span className="material-symbols-outlined text-[21px]">share</span>
          </button>
        </div>

        {/* Center Instagram Dots */}
        {totalSlides > 1 && (
          <div className="flex items-center gap-1">
            {images.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSlideIndex(idx)}
                aria-label={`Xem ảnh ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === safeIndex ? "w-3.5 bg-[#974226]" : "w-1.5 bg-[#dbc1b9] hover:bg-[#88726c]"
                }`}
              />
            ))}
          </div>
        )}

        {/* Right Price + Commerce CTA */}
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="tabular-nums text-[16px] font-bold text-[#231a11]">
            {item.priceLabel}
          </span>

          {isSold ? (
            <span className="px-3 py-1.5 rounded-full bg-[#ede1d2] text-[#655d52] text-xs font-semibold">
              Đã bán
            </span>
          ) : isOwnPost ? (
            <Link
              href={isAuction ? "/seller/auctions" : item.apiId ? `/seller/products/${item.apiId}/edit` : "/seller/inventory"}
              className="px-3.5 py-1.5 rounded-full bg-[#fff1e8] hover:bg-[#feeadc] border border-[#974226]/25 text-[#974226] text-xs font-semibold transition-colors inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">{isAuction ? "gavel" : "edit"}</span>
              <span>{isAuction ? "Quản lý đấu giá" : "Quản lý bài"}</span>
            </Link>
          ) : isAuction ? (
            <Link
              href={productUrl}
              className="px-3.5 py-1.5 rounded-full bg-[#3b2550] hover:bg-[#4e3269] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[15px]">gavel</span>
              <span>Đấu giá</span>
            </Link>
          ) : isUpcoming ? (
            <button
              type="button"
              onClick={onActionClick}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                item.isWishlist
                  ? "bg-[#e6efd2] text-[#3d4a22] hover:bg-[#dae9b5]"
                  : "bg-[#556138] hover:bg-[#3f4b25] text-white"
              }`}
            >
              <span
                className="material-symbols-outlined text-[15px]"
                style={{ fontVariationSettings: item.isWishlist ? "'FILL' 1" : "'FILL' 0" }}
              >
                notifications_active
              </span>
              <span>{item.isWishlist ? "Đã đặt nhắc" : "Nhắc mở bán"}</span>
            </button>
          ) : isHeld ? (
            item.hold?.heldByMe ? (
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <button
                  type="button"
                  disabled={holdBusy}
                  onClick={onHoldToggle}
                  className="px-3 py-1.5 rounded-full border border-[#dbc1b9] text-[#55433d] hover:bg-[#feeadc] text-xs font-semibold tabular-nums transition-colors inline-flex items-center gap-1 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[15px]">timer</span>
                  <span>
                    {holdBusy
                      ? "Đang xử lý..."
                      : holdCountdown
                      ? `Huỷ giữ · ${holdCountdown}`
                      : "Huỷ giữ"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onChatSeller}
                  className="px-3.5 py-1.5 rounded-full bg-[#974226] hover:bg-[#7a3320] text-white text-xs font-semibold transition-colors inline-flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[15px]">chat</span>
                  <span>Mua ngay</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="px-3.5 py-1.5 rounded-full border border-[#dbc1b9] bg-[#f4ece6] text-[#786a60] text-xs font-semibold tabular-nums cursor-not-allowed opacity-80 inline-flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-[15px]">lock_clock</span>
                <span>{holdCountdown ? `Đang có người giữ · ${holdCountdown}` : "Đang có người giữ"}</span>
              </button>
            )
          ) : (
            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              {onHoldToggle && (
                <button
                  type="button"
                  disabled={holdBusy}
                  onClick={onHoldToggle}
                  className="px-3 py-1.5 rounded-full border border-[#556138] text-[#556138] hover:bg-[#f2f6e6] text-xs font-semibold transition-colors inline-flex items-center gap-1 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[15px]">timer</span>
                  <span>{holdBusy ? "Đang giữ..." : "Giữ hàng"}</span>
                </button>
              )}
              <button
                type="button"
                disabled={cartBusy}
                onClick={() => (inCart ? router.push("/cart") : onAddToCart())}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1 disabled:opacity-60 ${
                  inCart
                    ? "bg-[#e6efd2] text-[#3d4a22] hover:bg-[#dae9b5]"
                    : "bg-[#974226] hover:bg-[#7a3320] text-white"
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">
                  {inCart ? "check" : "shopping_bag"}
                </span>
                <span>{cartBusy ? "Đang thêm..." : inCart ? "Xem giỏ" : "Thêm vào giỏ"}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. Caption & Secondhand Specs Block */}
      <div className="px-4 pb-4 space-y-1.5">
        <div className="text-[13.5px] leading-relaxed text-[#231a11]">
          <Link href={productUrl} className="font-bold mr-1.5 hover:text-[#974226] transition-colors">
            {item.name}
          </Link>
          {item.description && (
            <span className="text-[#55433d]">
              {!captionExpanded && item.description.length > 110
                ? `${item.description.slice(0, 110).trimEnd()}...`
                : item.description}
            </span>
          )}
          {!captionExpanded && item.description && item.description.length > 110 && (
            <button
              type="button"
              onClick={() => setCaptionExpanded(true)}
              className="ml-1 text-xs font-semibold text-[#88726c] hover:text-[#231a11]"
            >
              xem thêm
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-[#655d52]">
          <span>{item.meta}</span>
          <Link
            href={productUrl}
            className="font-semibold text-[#974226] hover:underline inline-flex items-center gap-0.5"
          >
            <span>Chi tiết</span>
            <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
