"use client";

import { useCallback, useEffect, useState } from "react";
import { apiAssetUrl, apiFetch, formatVnd } from "../../lib/api";
import { getEffectiveSellerId, hasSellerConsoleAccess, useAuth } from "../../context/AuthContext";
import { notifySellerDataChanged } from "../../lib/seller-sync";
import {
  PRESET_STORY_IMAGES,
  StoryType,
  TEXT_STORY_THEMES,
  getInitials,
  getTextTheme,
} from "./story-types";

interface SellerProductOption {
  id: string;
  title: string;
  price: number;
  images: string[];
  category: string;
  status: string;
  availabilityStatus: string;
  sellerId: string;
}

interface SellerAuctionOption {
  id: string;
  status: "UPCOMING" | "LIVE" | "ENDED" | "CANCELLED";
  startPrice: number;
  currentBid: number;
  endTime: string;
  sellerId?: string;
  seller?: { id: string } | null;
  _count?: { bids: number };
  product?: {
    id: string;
    title: string;
    images: string[];
    category?: string;
  } | null;
}

interface CreateStoryModalProps {
  initialProductId?: string | null;
  initialAuctionId?: string | null;
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateStoryModal({
  initialProductId = null,
  initialAuctionId = null,
  onClose,
  onCreated,
}: CreateStoryModalProps) {
  const { user, token } = useAuth();
  const isSeller = hasSellerConsoleAccess(user);

  const [mode, setMode] = useState<StoryType>(
    initialAuctionId
      ? "AUCTION_PROMO"
      : initialProductId
      ? "DROP_PROMO"
      : "PHOTO"
  );
  const [caption, setCaption] = useState("");
  const [sublabel, setSublabel] = useState("");
  const [mediaUrl, setMediaUrl] = useState(PRESET_STORY_IMAGES[0]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [filePreviewUrls, setFilePreviewUrls] = useState<string[]>([]);
  const [activeFilePreviewIndex, setActiveFilePreviewIndex] = useState(0);
  const [themeId, setThemeId] = useState(TEXT_STORY_THEMES[0].id);
  const [ctaText, setCtaText] = useState("");
  const [selectedProductId, setSelectedProductId] = useState(initialProductId || "");
  const [selectedAuctionId, setSelectedAuctionId] = useState(initialAuctionId || "");

  const [products, setProducts] = useState<SellerProductOption[]>([]);
  const [auctions, setAuctions] = useState<SellerAuctionOption[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const authorName = user?.sellerShopName || user?.name || "Tài khoản";
  const authorInitials = getInitials(authorName);

  const loadSellerAssets = useCallback(async () => {
    if (!token || !user || !isSeller) return;
    setLoadingAssets(true);
    const sellerId = getEffectiveSellerId(user);
    try {
      const [prodRes, aucRes] = await Promise.all([
        apiFetch<{ data?: SellerProductOption[] }>(
          `/api/products?sellerId=${encodeURIComponent(sellerId)}&limit=60`,
          { token }
        ).catch(() => ({ data: [] })),
        apiFetch<{ data?: SellerAuctionOption[] }>("/api/auctions?limit=50", {
          token,
        }).catch(() => ({ data: [] })),
      ]);

      const activeProds = (prodRes.data || []).filter(
        (p) => p.status === "ACTIVE" || p.status === "AUCTION"
      );
      setProducts(activeProds);
      setSelectedProductId((prev) => prev || activeProds[0]?.id || "");

      const activeAucs = (aucRes.data || []).filter(
        (a) =>
          (a.sellerId === sellerId || a.seller?.id === sellerId) &&
          (a.status === "LIVE" || a.status === "UPCOMING")
      );
      setAuctions(activeAucs);
      setSelectedAuctionId((prev) => prev || activeAucs[0]?.id || "");
    } finally {
      setLoadingAssets(false);
    }
  }, [isSeller, token, user]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadSellerAssets();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSellerAssets]);

  useEffect(() => {
    return () => {
      filePreviewUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [filePreviewUrls]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).slice(0, mode === "PHOTO" ? 5 : 1);
    if (picked.length === 0) return;
    filePreviewUrls.forEach((url) => URL.revokeObjectURL(url));
    setUploadedFiles(picked);
    setFilePreviewUrls(picked.map((f) => URL.createObjectURL(f)));
    setActiveFilePreviewIndex(0);
    e.target.value = "";
  };

  const selectedProduct =
    products.find((p) => p.id === selectedProductId) || null;
  const selectedAuction =
    auctions.find((a) => a.id === selectedAuctionId) || null;
  const activeTheme = getTextTheme(themeId);
  const currentFilePreview = filePreviewUrls[activeFilePreviewIndex] || filePreviewUrls[0] || null;

  const previewMedia =
    mode === "DROP_PROMO"
      ? currentFilePreview || selectedProduct?.images?.[0] || mediaUrl
      : mode === "AUCTION_PROMO"
      ? currentFilePreview || selectedAuction?.product?.images?.[0] || mediaUrl
      : currentFilePreview || mediaUrl;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setErrorMsg("Vui lòng đăng nhập để đăng tin.");
      return;
    }
    setErrorMsg(null);

    if (mode === "TEXT" && !caption.trim()) {
      setErrorMsg("Vui lòng nhập nội dung tin chữ.");
      return;
    }
    if (mode === "DROP_PROMO" && !selectedProductId) {
      setErrorMsg("Vui lòng chọn một sản phẩm hoặc Drop để quảng bá.");
      return;
    }
    if (mode === "AUCTION_PROMO" && !selectedAuctionId) {
      setErrorMsg("Vui lòng chọn một phiên đấu giá LIVE hoặc UPCOMING.");
      return;
    }

    setSubmitting(true);
    try {
      if (uploadedFiles.length > 0) {
        const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
        for (const file of uploadedFiles) {
          const fd = new FormData();
          fd.append("storyType", mode);
          if (caption.trim()) fd.append("caption", caption.trim());
          if (sublabel.trim()) fd.append("sublabel", sublabel.trim());
          if (mode === "DROP_PROMO" && selectedProductId) {
            fd.append("productId", selectedProductId);
          }
          if (mode === "AUCTION_PROMO" && selectedAuctionId) {
            fd.append("auctionId", selectedAuctionId);
          }
          if (ctaText.trim()) fd.append("ctaText", ctaText.trim());
          fd.append("image", file);

          const resp = await fetch(`${apiBase}/api/stories`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}` },
            body: fd,
          });
          const json = await resp.json();
          if (!resp.ok) {
            throw new Error(json.message || "Không thể đăng tin.");
          }
        }
      } else {
        await apiFetch("/api/stories", {
          method: "POST",
          token,
          body: JSON.stringify({
            storyType: mode,
            caption: caption.trim() || undefined,
            sublabel: sublabel.trim() || undefined,
            mediaUrl:
              mode === "PHOTO"
                ? mediaUrl.trim()
                : mode === "DROP_PROMO"
                ? selectedProduct?.images?.[0] || mediaUrl.trim()
                : mode === "AUCTION_PROMO"
                ? selectedAuction?.product?.images?.[0] || mediaUrl.trim()
                : undefined,
            backgroundStyle: mode === "TEXT" ? themeId : undefined,
            productId: mode === "DROP_PROMO" ? selectedProductId : undefined,
            auctionId: mode === "AUCTION_PROMO" ? selectedAuctionId : undefined,
            ctaText: ctaText.trim() || undefined,
          }),
        });
      }

      notifySellerDataChanged();
      onCreated();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể đăng tin.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-[20px] w-full max-w-[920px] max-h-[92vh] overflow-hidden shadow-2xl border border-[#e6ded5] flex flex-col md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ══ LEFT COLUMN: FACEBOOK CREATE STORY SETTINGS ══ */}
        <div className="w-full md:w-[410px] shrink-0 flex flex-col max-h-[92vh] border-r border-[#ece4dc] bg-white">
          <div className="px-5 py-4 border-b border-[#ece4dc] flex items-center justify-between">
            <div>
              <h3 className="text-lg font-bold text-[#231a11]">Tạo tin</h3>
              <p className="text-xs text-[#786a60]">
                Hiển thị 24 giờ trên Bảng tin REWORE
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-[#f5efe8] hover:bg-[#eadfd4] text-[#231a11] flex items-center justify-center"
              aria-label="Đóng"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto p-5 space-y-4"
          >
            {/* Author Row */}
            <div className="flex items-center gap-3 pb-2">
              <div className="w-11 h-11 rounded-full bg-[#8c5d3e] text-white overflow-hidden flex items-center justify-center font-bold text-sm shrink-0 border border-[#dbc1b9]">
                {user?.avatar ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={apiAssetUrl(user.avatar) || undefined}
                    alt={authorName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  authorInitials
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#231a11] truncate">
                  {authorName}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#786a60]">
                  <span className="material-symbols-outlined text-[13px]">
                    public
                  </span>
                  Công khai · Đồng bộ Shop
                </span>
              </div>
            </div>

            {/* Story Mode Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#f5efe8] rounded-xl">
              {(
                [
                  { id: "PHOTO", label: "Tin ảnh", icon: "image" },
                  { id: "DROP_PROMO", label: "Drop", icon: "auto_awesome" },
                  { id: "AUCTION_PROMO", label: "Đấu giá", icon: "gavel" },
                  { id: "TEXT", label: "Tin chữ", icon: "text_fields" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setErrorMsg(null);
                  }}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
                    mode === tab.id
                      ? "bg-white text-[#974226] shadow-sm"
                      : "text-[#55433d] hover:text-[#231a11]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]">
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-[#ffdad6] text-[#93000a] text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {/* Mode-Specific Selectors */}
            {mode === "DROP_PROMO" && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#55433d] uppercase tracking-wider">
                  Chọn sản phẩm / phiên Drop muốn quảng bá
                </label>
                {!isSeller ? (
                  <div className="p-3.5 rounded-xl bg-[#faf5ef] border border-[#e6ded5] text-xs text-[#55433d]">
                    Tính năng quảng bá Drop chỉ dành cho Shop Seller đã được duyệt.
                  </div>
                ) : loadingAssets ? (
                  <p className="text-xs text-[#786a60]">Đang tải sản phẩm của Shop...</p>
                ) : products.length === 0 ? (
                  <p className="text-xs text-[#786a60]">
                    Shop chưa có sản phẩm ACTIVE hoặc Upcoming Drop nào.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                    {products.map((p) => {
                      const active = selectedProductId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedProductId(p.id)}
                          className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition-colors ${
                            active
                              ? "border-[#974226] bg-[#fff5ee]"
                              : "border-[#e6ded5] hover:bg-[#faf5ef]"
                          }`}
                        >
                          {p.images?.[0] && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={apiAssetUrl(p.images[0]) || undefined}
                              alt={p.title}
                              className="w-11 h-11 rounded-lg object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#231a11] truncate">
                              {p.title}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[11px] font-bold text-[#974226] tabular-nums">
                                {formatVnd(p.price)}
                              </span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#f1e7dc] text-[#55433d] font-bold">
                                {p.availabilityStatus === "upcoming_drop"
                                  ? "UPCOMING DROP"
                                  : "AVAILABLE"}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {mode === "AUCTION_PROMO" && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#55433d] uppercase tracking-wider">
                  Chọn phiên Đấu giá (LIVE / UPCOMING)
                </label>
                {!isSeller ? (
                  <div className="p-3.5 rounded-xl bg-[#faf5ef] border border-[#e6ded5] text-xs text-[#55433d]">
                    Tính năng quảng bá Đấu giá dành cho Shop Seller đã được duyệt.
                  </div>
                ) : loadingAssets ? (
                  <p className="text-xs text-[#786a60]">Đang tải phiên đấu giá...</p>
                ) : auctions.length === 0 ? (
                  <p className="text-xs text-[#786a60]">
                    Shop hiện chưa có phiên đấu giá LIVE hoặc UPCOMING nào.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                    {auctions.map((a) => {
                      const active = selectedAuctionId === a.id;
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelectedAuctionId(a.id)}
                          className={`w-full flex items-center gap-2.5 p-2 rounded-xl border text-left transition-colors ${
                            active
                              ? "border-[#974226] bg-[#fff5ee]"
                              : "border-[#e6ded5] hover:bg-[#faf5ef]"
                          }`}
                        >
                          {a.product?.images?.[0] && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={apiAssetUrl(a.product.images[0]) || undefined}
                              alt={a.product.title}
                              className="w-11 h-11 rounded-lg object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#231a11] truncate">
                              {a.product?.title || "Phiên đấu giá"}
                            </p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[11px] font-bold text-[#974226] tabular-nums">
                                {formatVnd(a.currentBid || a.startPrice)}
                              </span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                  a.status === "LIVE"
                                    ? "bg-[#c2410c] text-white"
                                    : "bg-[#f1e7dc] text-[#55433d]"
                                }`}
                              >
                                {a.status}
                              </span>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {mode === "TEXT" && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-[#55433d] uppercase tracking-wider">
                  Phông nền Tin chữ
                </label>
                <div className="flex items-center gap-2.5">
                  {TEXT_STORY_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setThemeId(t.id)}
                      className={`w-9 h-9 rounded-full border-2 transition-transform ${
                        themeId === t.id
                          ? "border-[#231a11] scale-110"
                          : "border-transparent"
                      }`}
                      style={{ background: t.gradient }}
                      title={t.label}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Caption / Headline */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#55433d] uppercase tracking-wider">
                {mode === "TEXT" ? "Nội dung Tin chữ *" : "Chú thích hiển thị"}
              </label>
              <textarea
                rows={mode === "TEXT" ? 3 : 2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={
                  mode === "TEXT"
                    ? "Ví dụ: Tối nay 20:00 mở Drop Archive Vintage 90s..."
                    : mode === "DROP_PROMO"
                    ? "Mặc định dùng tên sản phẩm hoặc nhập lời kêu gọi..."
                    : mode === "AUCTION_PROMO"
                    ? "Nhập tiêu đề thu hút bidder..."
                    : "Bắt đầu nhập cảm nghĩ hoặc mô tả..."
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#dbc1b9] bg-[#fff8f5] text-sm text-[#231a11] focus:outline-none focus:border-[#974226]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-[#55433d]">
                  Nhãn góc (tuỳ chọn)
                </label>
                <input
                  type="text"
                  value={sublabel}
                  onChange={(e) => setSublabel(e.target.value)}
                  placeholder="Drop tối nay..."
                  className="w-full px-3 py-2 rounded-xl border border-[#dbc1b9] bg-[#fff8f5] text-xs text-[#231a11]"
                />
              </div>

              {(mode === "DROP_PROMO" || mode === "AUCTION_PROMO") && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-[#55433d]">
                    Nút hành động (CTA)
                  </label>
                  <input
                    type="text"
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    placeholder={
                      mode === "AUCTION_PROMO"
                        ? "Vào phòng đấu giá"
                        : "Xem & Giữ món"
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#dbc1b9] bg-[#fff8f5] text-xs text-[#231a11]"
                  />
                </div>
              )}
            </div>

            {/* Image Upload / Preset / URL */}
            {mode !== "TEXT" && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#55433d] uppercase tracking-wider">
                    Ảnh nền Story
                  </label>
                  <label className="text-xs font-bold text-[#974226] hover:underline cursor-pointer inline-flex items-center gap-1">
                    <span className="material-symbols-outlined text-[15px]">
                      upload
                    </span>
                    {mode === "PHOTO" ? "Chọn 1–5 ảnh từ máy" : "Tải ảnh từ máy"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple={mode === "PHOTO"}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                {filePreviewUrls.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {filePreviewUrls.map((url, idx) => (
                      <div
                        key={url}
                        className={`relative w-12 h-16 rounded-lg overflow-hidden border-2 shrink-0 ${
                          activeFilePreviewIndex === idx ? "border-[#974226]" : "border-transparent"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActiveFilePreviewIndex(idx)}
                          className="w-full h-full block"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={apiAssetUrl(url) || undefined} alt={`Slide ${idx + 1}`} className="w-full h-full object-cover" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            URL.revokeObjectURL(url);
                            const nextUrls = filePreviewUrls.filter((_, i) => i !== idx);
                            const nextFiles = uploadedFiles.filter((_, i) => i !== idx);
                            setFilePreviewUrls(nextUrls);
                            setUploadedFiles(nextFiles);
                            setActiveFilePreviewIndex(Math.max(0, Math.min(activeFilePreviewIndex, nextUrls.length - 1)));
                          }}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center"
                          aria-label="Xóa ảnh"
                        >
                          <span className="material-symbols-outlined text-[11px]">close</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {mode === "PHOTO" && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {PRESET_STORY_IMAGES.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          filePreviewUrls.forEach((u) => URL.revokeObjectURL(u));
                          setUploadedFiles([]);
                          setFilePreviewUrls([]);
                          setMediaUrl(url);
                        }}
                        className={`w-12 h-16 rounded-lg overflow-hidden border-2 shrink-0 ${
                          uploadedFiles.length === 0 && mediaUrl === url
                            ? "border-[#974226]"
                            : "border-transparent"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={apiAssetUrl(url) || undefined}
                          alt={`Preset ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}

                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => {
                    filePreviewUrls.forEach((u) => URL.revokeObjectURL(u));
                    setUploadedFiles([]);
                    setFilePreviewUrls([]);
                    setMediaUrl(e.target.value);
                  }}
                  placeholder="Hoặc dán URL ảnh tùy chọn..."
                  className="w-full px-3 py-2 rounded-xl border border-[#dbc1b9] bg-[#fff8f5] text-xs text-[#231a11]"
                />
              </div>
            )}

            <div className="pt-2 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 rounded-xl bg-[#f2ebe3] hover:bg-[#e7ddd2] text-xs font-bold text-[#231a11]"
              >
                Bỏ
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-[1.5] py-2.5 rounded-xl bg-[#974226] hover:bg-[#b65a3c] disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">
                  send
                </span>
                {submitting ? "Đang đăng tin..." : "Chia sẻ lên tin"}
              </button>
            </div>
          </form>
        </div>

        {/* ══ RIGHT COLUMN: LIVE FACEBOOK 9:16 PREVIEW STAGE ══ */}
        <div className="flex-1 hidden md:flex flex-col items-center justify-center bg-[#f3ede6] p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-[#786a60] mb-3">
            Xem trước hiển thị trên Story
          </p>

          <div className="relative w-[300px] h-[520px] rounded-[16px] overflow-hidden bg-[#1e1a17] shadow-2xl border border-[#dbc1b9]/50 flex flex-col">
            {mode === "TEXT" ? (
              <div
                className="w-full h-full flex flex-col items-center justify-center p-6 text-center"
                style={{
                  background: activeTheme.gradient,
                  color: activeTheme.textColor,
                }}
              >
                {sublabel && (
                  <span className="px-2.5 py-0.5 rounded-full bg-black/20 text-[10px] font-bold uppercase mb-3">
                    {sublabel}
                  </span>
                )}
                <p className="font-[family-name:var(--font-playfair)] text-xl font-bold leading-snug break-words">
                  {caption || "Nhập nội dung tin chữ ở cột bên trái..."}
                </p>
              </div>
            ) : (
              <>
                {previewMedia && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={apiAssetUrl(previewMedia) || undefined}
                    alt="Story preview"
                    className="w-full h-full object-cover absolute inset-0"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/75" />
              </>
            )}

            {/* Preview Header */}
            <div className="relative z-10 p-3 flex items-center gap-2">
              <div className="w-8 h-8 rounded-full border-2 border-[#ffb59e] overflow-hidden bg-[#8c5d3e] text-white flex items-center justify-center text-xs font-bold shrink-0">
                {user?.avatar ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={apiAssetUrl(user.avatar) || undefined}
                    alt={authorName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  authorInitials
                )}
              </div>
              <div className="min-w-0 text-white">
                <p className="text-xs font-bold truncate">{authorName}</p>
                <p className="text-[10px] text-white/75">
                  {sublabel ||
                    (mode === "DROP_PROMO"
                      ? "DROP PROMO"
                      : mode === "AUCTION_PROMO"
                      ? "LIVE AUCTION"
                      : "Vừa xong")}
                </p>
              </div>
            </div>

            {/* Preview Caption / Promo Sticker */}
            <div className="relative z-10 mt-auto p-3.5">
              {mode === "PHOTO" && caption && (
                <p className="px-3 py-1.5 rounded-xl bg-black/55 text-white text-xs font-semibold text-center">
                  {caption}
                </p>
              )}

              {mode === "DROP_PROMO" && selectedProduct && (
                <div className="rounded-xl bg-[#1f1916]/85 backdrop-blur-md border border-white/20 p-3 text-white space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded bg-[#974226] text-[9px] font-bold uppercase">
                    {selectedProduct.availabilityStatus === "upcoming_drop"
                      ? "UPCOMING DROP"
                      : "DROP NOW"}
                  </span>
                  <p className="text-xs font-bold truncate">
                    {caption || selectedProduct.title}
                  </p>
                  <p className="text-sm font-extrabold text-[#ffb59e] tabular-nums">
                    {formatVnd(selectedProduct.price)}
                  </p>
                  <div className="py-1.5 rounded-lg bg-white text-[#231a11] text-[11px] font-bold text-center">
                    {ctaText || "Xem & Giữ món ngay"}
                  </div>
                </div>
              )}

              {mode === "AUCTION_PROMO" && selectedAuction && (
                <div className="rounded-xl bg-[#1f1916]/90 backdrop-blur-md border border-[#ffb59e]/40 p-3 text-white space-y-2">
                  <span className="inline-block px-2 py-0.5 rounded bg-[#c2410c] text-[9px] font-bold uppercase">
                    {selectedAuction.status === "LIVE"
                      ? "LIVE AUCTION"
                      : "UPCOMING AUCTION"}
                  </span>
                  <p className="text-xs font-bold truncate">
                    {caption || selectedAuction.product?.title}
                  </p>
                  <p className="text-sm font-extrabold text-[#ffb59e] tabular-nums">
                    {formatVnd(
                      selectedAuction.currentBid || selectedAuction.startPrice
                    )}
                  </p>
                  <div className="py-1.5 rounded-lg bg-[#974226] text-white text-[11px] font-bold text-center">
                    {ctaText || "Vào phòng đấu giá"}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
