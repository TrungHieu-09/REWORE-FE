"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import LoginModal from "../components/LoginModal";
import StoryBar from "../components/stories/StoryBar";
import FacebookStoryViewer from "../components/stories/FacebookStoryViewer";
import CreateStoryModal from "../components/stories/CreateStoryModal";
import type { StoryAuthorGroup } from "../components/stories/story-types";
import InstagramPostCard, { type FeedPostItem } from "../components/shop/InstagramPostCard";
import { getEffectiveSellerId, hasSellerConsoleAccess, useAuth } from "../context/AuthContext";
import {
  ApiError,
  apiAssetUrl,
  apiFetch,
  cartApi,
  conversationsApi,
  holdsApi,
  productsApi,
  sellerDisplayName,
  wishlistApi,
  type Product as ApiProduct,
} from "@/app/lib/api";
import { notifySellerDataChanged, useSellerSync } from "@/app/lib/seller-sync";

type Badge = "available" | "upcoming" | "auction" | "held" | "sold";

interface ShopItem extends FeedPostItem {
  imageUrl?: string;
  imageCount?: number;
  heldCountdown?: string;
  style: string;
}

const CATEGORY_NORMALIZATION: Record<string, string> = {
  "áo khoác": "jackets",
  jackets: "jackets",
  áo: "shirts",
  shirts: "shirts",
  váy: "dresses",
  dresses: "dresses",
  quần: "denim",
  denim: "denim",
  hoodies: "hoodies",
  túi: "bags",
  bags: "bags",
  giày: "accessories",
  "phụ kiện": "accessories",
  vintage: "accessories",
  accessories: "accessories",
};

const normalizeCategoryKey = (value: string) =>
  CATEGORY_NORMALIZATION[value.trim().toLowerCase()] ?? value.trim().toLowerCase();


const CATEGORIES = [
  "All",
  "Jackets",
  "Shirts",
  "Dresses",
  "Denim",
  "Hoodies",
  "Bags",
  "Accessories",
];

const AVAILABILITY_TABS: { label: string; value: "all" | Badge }[] = [
  { label: "Tất cả", value: "all" },
  { label: "Còn hàng", value: "available" },
  { label: "Sắp mở", value: "upcoming" },
  { label: "Đấu giá", value: "auction" },
  { label: "Đã bán", value: "sold" },
];

function formatVnd(amount: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

function conditionLabel(condition: ApiProduct["condition"]) {
  return condition
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function mapApiProductToShopItem(
  product: ApiProduct,
  index: number,
  wishlistIds: Set<string>
): ShopItem {
  const badge: Badge =
    product.status === "SOLD" || product.availabilityStatus === "sold"
      ? "sold"
      : product.status === "AUCTION"
        ? "auction"
        : product.availabilityStatus === "upcoming_drop"
          ? "upcoming"
          : product.availabilityStatus === "held"
            ? "held"
            : "available";

  const shopName = sellerDisplayName(product.seller);
  const resolvedImages = (product.images ?? [])
    .map((img) => apiAssetUrl(img))
    .filter(Boolean);

  return {
    id: product.id,
    apiId: product.id,
    sellerId: product.sellerId,
    sellerAvatar: product.seller?.avatar ? apiAssetUrl(product.seller.avatar) : null,
    sellerVerified: Boolean(product.seller?.isVerified),
    sellerReputation: product.seller?.reputation ?? 0,
    name: product.title,
    description: product.description,
    brand: product.brand || "Hàng si",
    size: product.size ? `Size ${product.size}` : "Free Size",
    condition: conditionLabel(product.condition),
    meta: [product.brand, product.size ? `Size ${product.size}` : null, conditionLabel(product.condition)]
      .filter(Boolean)
      .join(" · "),
    shop: shopName,
    shopInitial: shopName ? shopName[0].toUpperCase() : "R",
    price: product.price,
    priceLabel: formatVnd(product.price),
    badge,
    hold: product.hold ?? null,
    images: resolvedImages,
    imageUrl: resolvedImages[0] || "",
    imageCount: resolvedImages.length,
    isWishlist: wishlistIds.has(product.id),
    category: product.category || "Accessories",
    createdAt: product.createdAt,
    style: "Vintage",
  };
}

function ShopContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filterSellerId = searchParams.get("sellerId") || "";
  const searchQ = searchParams.get("search") || searchParams.get("q") || "";
  const promoteProductId = searchParams.get("promoteProductId");
  const promoteAuctionId = searchParams.get("promoteAuctionId");

  const { isLoggedIn, isLoading, token, user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const canCreateListing = hasSellerConsoleAccess(user) && !isAdmin;
  const effectiveSellerId = getEffectiveSellerId(user);

  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [activeAvailability, setActiveAvailability] = useState<"all" | Badge>(
    searchParams.get("filter") === "upcoming" ? "upcoming" : "all"
  );
  const [selectedCondition, setSelectedCondition] = useState<string>("");
  const [selectedStyle, setSelectedStyle] = useState<string>("");
  const [selectedPriceRange, setSelectedPriceRange] = useState<string>("");
  const [sortBy, setSortBy] = useState<string>("newest");
  const [viewMode, setViewMode] = useState<"feed" | "grid">("feed");

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [modalSource, setModalSource] = useState<string>("general");
  const [noticeMessage, setNoticeMessage] = useState<string>("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [noticeSeq, setNoticeSeq] = useState(0);
  const [cartIds, setCartIds] = useState<string[]>([]);
  const [cartBusyId, setCartBusyId] = useState<string>("");
  const [holdBusyId, setHoldBusyId] = useState<string>("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const expiredHoldSyncRef = useRef<string | null>(null);

  const [items, setItems] = useState<ShopItem[]>([]);
  const [visibleCount, setVisibleCount] = useState<number>(12);

  const [storyGroups, setStoryGroups] = useState<StoryAuthorGroup[]>([]);
  const [storiesLoading, setStoriesLoading] = useState(true);
  const [activeGroupIndex, setActiveGroupIndex] = useState<number | null>(null);
  const [isCreateStoryOpen, setIsCreateStoryOpen] = useState(
    Boolean(promoteProductId || promoteAuctionId)
  );

  useEffect(() => {
    if (!isLoading && !isLoggedIn) {
      router.replace("/login");
    }
  }, [isLoading, isLoggedIn, router]);

  useEffect(() => {
    if (!promoteProductId && !promoteAuctionId) return;
    const t = window.setTimeout(() => setIsCreateStoryOpen(true), 0);
    return () => window.clearTimeout(t);
  }, [promoteAuctionId, promoteProductId]);

  const loadStories = useCallback(async () => {
    if (!isLoggedIn) return;
    try {
      const res = await apiFetch<{ data?: StoryAuthorGroup[] }>("/api/stories", {
        token,
      });
      if (res?.data) setStoryGroups(res.data);
    } catch {
      // keep existing stories on transient error
    } finally {
      setStoriesLoading(false);
    }
  }, [isLoggedIn, token]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const t = window.setTimeout(() => {
      void loadStories();
    }, 0);
    return () => window.clearTimeout(t);
  }, [isLoggedIn, loadStories]);

  useSellerSync(loadStories, isLoggedIn);

  const handleStoryViewedLocal = useCallback((storyId: string) => {
    setStoryGroups((prev) =>
      prev.map((grp) => {
        const updatedStories = grp.stories.map((st) =>
          st.id === storyId ? { ...st, viewedByMe: true, viewsCount: st.viewsCount + 1 } : st
        );
        return {
          ...grp,
          stories: updatedStories,
          hasUnviewed: updatedStories.some((s) => !s.viewedByMe),
        };
      })
    );
  }, []);

  const handleStoryReactedLocal = useCallback(
    (
      storyId: string,
      myReaction: string | null,
      reactionCounts: Record<string, number>,
      reactionsCount: number
    ) => {
      setStoryGroups((prev) =>
        prev.map((grp) => ({
          ...grp,
          stories: grp.stories.map((st) =>
            st.id === storyId
              ? { ...st, myReaction, reactionCounts, reactionsCount }
              : st
          ),
        }))
      );
    },
    []
  );

  const loadCatalog = useCallback(() => {
    if (!isLoggedIn) return;
    Promise.allSettled([
      productsApi.list({
        limit: 100,
        sortBy: "newest",
        ...(filterSellerId ? { sellerId: filterSellerId } : {}),
        ...(searchQ ? { search: searchQ } : {}),
      }),
      isLoggedIn ? wishlistApi.list({ limit: 50 }) : Promise.resolve({ data: [] }),
      isLoggedIn ? cartApi.list({ limit: 50 }) : Promise.resolve({ data: [] }),
    ])
      .then(([productsResult, wishlistResult, cartResult]) => {
        const wishlistIds = new Set<string>();
        if (wishlistResult.status === "fulfilled" && "data" in wishlistResult.value) {
          (wishlistResult.value.data as { productId?: string }[]).forEach((item) => {
            if (item.productId) wishlistIds.add(item.productId);
          });
        }

        if (cartResult.status === "fulfilled" && "data" in cartResult.value) {
          setCartIds(
            (cartResult.value.data as { productId: string }[]).map((cartItem) => cartItem.productId)
          );
        } else if (!isLoggedIn) {
          setCartIds([]);
        }

        if (productsResult.status === "fulfilled" && productsResult.value.data) {
          const apiItems = productsResult.value.data.map((p, i) =>
            mapApiProductToShopItem(p, i, wishlistIds)
          );
          setItems(apiItems);
        }
      })
      .catch(() => {
        // Lỗi tải thì giữ nguyên trạng thái hiện tại
      });
  }, [filterSellerId, isLoggedIn, searchQ]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const t = window.setTimeout(loadCatalog, 0);
    return () => window.clearTimeout(t);
  }, [isLoggedIn, loadCatalog]);

  useSellerSync(loadCatalog, isLoggedIn);

  useEffect(() => {
    if (!isLoggedIn) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadCatalog();
      }
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isLoggedIn, loadCatalog]);

  const hasHeldItems = useMemo(() => items.some((it) => Boolean(it.hold?.expiresAt)), [items]);
  useEffect(() => {
    if (!hasHeldItems) return;
    const syncNow = window.setTimeout(() => setNowMs(Date.now()), 0);
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      window.clearTimeout(syncNow);
      window.clearInterval(timer);
    };
  }, [hasHeldItems]);

  const earliestExpiredHold = useMemo(() => {
    const expired = items.find(
      (it) => it.hold?.expiresAt && new Date(it.hold.expiresAt).getTime() <= nowMs
    );
    return expired?.hold?.expiresAt ? `${expired.id}:${expired.hold.expiresAt}` : null;
  }, [items, nowMs]);

  useEffect(() => {
    if (!earliestExpiredHold || expiredHoldSyncRef.current === earliestExpiredHold) return;
    expiredHoldSyncRef.current = earliestExpiredHold;
    const timer = window.setTimeout(() => {
      loadCatalog();
    }, 500);
    return () => window.clearTimeout(timer);
  }, [earliestExpiredHold, loadCatalog]);

  const showNotice = useCallback((message: string, isError = false) => {
    setNoticeIsError(isError);
    setNoticeMessage(message);
    setNoticeSeq((seq) => seq + 1);
  }, []);

  useEffect(() => {
    if (!noticeMessage) return;
    const t = window.setTimeout(() => setNoticeMessage(""), 4500);
    return () => window.clearTimeout(t);
  }, [noticeMessage, noticeSeq]);

  const toggleWishlist = async (item: ShopItem) => {
    if (!isLoggedIn) {
      setModalSource("wishlist");
      setLoginModalOpen(true);
      return;
    }

    const nextWishlist = !item.isWishlist;
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, isWishlist: nextWishlist } : x))
    );

    if (item.apiId) {
      try {
        if (nextWishlist) {
          await wishlistApi.add(item.apiId);
          showNotice(`Đã lưu "${item.name}" vào Yêu thích.`);
        } else {
          await wishlistApi.remove(item.apiId);
          showNotice(`Đã bỏ "${item.name}" khỏi Yêu thích.`);
        }
        notifySellerDataChanged();
      } catch (err) {
        if (nextWishlist && err instanceof ApiError && err.status === 409) {
          showNotice(`"${item.name}" đã có trong Yêu thích.`);
          return;
        }
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? { ...x, isWishlist: item.isWishlist } : x))
        );
        showNotice(
          err instanceof ApiError ? err.message : "Không thể cập nhật Yêu thích.",
          true
        );
      }
    }
  };

  const handleAddToCart = async (item: ShopItem) => {
    if (!isLoggedIn) {
      setModalSource("cart");
      setLoginModalOpen(true);
      return;
    }

    if (!item.apiId) {
      showNotice("Sản phẩm này chưa có trong hệ thống nên chưa thể thêm vào giỏ.", true);
      return;
    }

    const productId = item.apiId;
    setCartBusyId(productId);
    try {
      await cartApi.add(productId);
      setCartIds((current) => (current.includes(productId) ? current : [...current, productId]));
      showNotice(`Đã thêm "${item.name}" vào giỏ hàng.`);
      notifySellerDataChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setCartIds((current) => (current.includes(productId) ? current : [...current, productId]));
        showNotice(`"${item.name}" đã có sẵn trong giỏ hàng.`);
      } else {
        showNotice(err instanceof Error && err.message ? err.message : "Không thể thêm vào giỏ hàng.", true);
      }
    } finally {
      setCartBusyId("");
    }
  };

  const handleHoldToggle = async (item: ShopItem) => {
    if (!isLoggedIn) {
      setModalSource("hold");
      setLoginModalOpen(true);
      return;
    }

    if (!item.apiId) {
      showNotice("Sản phẩm này chưa có trong hệ thống nên chưa thể giữ hàng.", true);
      return;
    }

    const productId = item.apiId;
    setHoldBusyId(productId);
    try {
      if (item.hold?.heldByMe) {
        const mine = await holdsApi.mine();
        const activeHold = mine.data.find((h) => h.productId === productId);
        if (activeHold) {
          const res = await holdsApi.release(activeHold.id);
          showNotice(res.message);
        }
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id ? { ...x, badge: "available", hold: null } : x
          )
        );
      } else {
        const res = await holdsApi.create(productId);
        setItems((prev) =>
          prev.map((x) =>
            x.id === item.id
              ? {
                ...x,
                badge: "held",
                hold: { expiresAt: res.data.expiresAt, heldByMe: true },
              }
              : x
          )
        );
        showNotice(res.message);
      }
      notifySellerDataChanged();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Không thể cập nhật giữ hàng.";
      showNotice(msg, true);
      if (err instanceof ApiError && err.status === 409) {
        try {
          const refreshed = await productsApi.get(productId);
          setItems((prev) =>
            prev.map((x) =>
              x.id === item.id
                ? {
                  ...x,
                  badge:
                    refreshed.data.availabilityStatus === "held"
                      ? "held"
                      : refreshed.data.status === "SOLD"
                        ? "sold"
                        : "available",
                  hold: refreshed.data.hold ?? null,
                }
                : x
            )
          );
        } catch {
          // ignore transient sync error
        }
      }
    } finally {
      setHoldBusyId("");
    }
  };

  const handleDropReminder = async (item: ShopItem) => {
    if (!isLoggedIn) {
      setModalSource("reminder");
      setLoginModalOpen(true);
      return;
    }
    if (!item.apiId) {
      showNotice("Không xác định được sản phẩm Drop để đặt nhắc.", true);
      return;
    }
    if (item.isWishlist) {
      await toggleWishlist(item);
      return;
    }
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, isWishlist: true } : x))
    );
    try {
      await wishlistApi.add(item.apiId);
      showNotice(`Đã lưu "${item.name}" vào Yêu thích để nhắc khi mở bán.`);
      notifySellerDataChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        showNotice(`"${item.name}" đã được lưu nhắc mở bán trong Yêu thích.`);
        return;
      }
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, isWishlist: item.isWishlist } : x))
      );
      showNotice(err instanceof ApiError ? err.message : "Không thể đặt nhắc mở bán.", true);
    }
  };

  const handleChatSeller = async (item: ShopItem) => {
    if (!isLoggedIn) {
      setModalSource("general");
      setLoginModalOpen(true);
      return;
    }
    if (!item.sellerId || !item.apiId) {
      router.push(item.apiId ? `/products/${item.apiId}` : "/messages");
      return;
    }
    try {
      const res = await conversationsApi.start({
        sellerId: item.sellerId,
        productId: item.apiId,
      });
      router.push(`/messages?c=${res.data.id}`);
    } catch (err) {
      showNotice(
        err instanceof ApiError ? err.message : "Không thể mở cuộc trò chuyện với shop.",
        true
      );
    }
  };

  const handleSharePost = async (relativeUrl: string) => {
    if (typeof window === "undefined") return;
    const shareUrl = `${window.location.origin}${relativeUrl}`;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showNotice("Đã sao chép liên kết bài đăng.");
        return;
      }
    } catch {
      // Fallback below when clipboard API is unavailable or denied
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = shareUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (copied) {
        showNotice("Đã sao chép liên kết bài đăng.");
        return;
      }
    } catch {
      // Ignore fallback error
    }

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "REWORE 2hand", url: shareUrl });
        return;
      } catch {
        // User cancelled or share failed
      }
    }

    showNotice("Không thể sao chép liên kết tự động. Hãy sao chép từ thanh địa chỉ.", true);
  };

  const clearAllFilters = () => {
    setActiveCategory("All");
    setActiveAvailability("all");
    setSelectedCondition("");
    setSelectedStyle("");
    setSelectedPriceRange("");
    setSortBy("newest");
  };

  // Filter and sort items
  const filteredItems = useMemo(() => {
    let result = [...items];

    if (activeCategory !== "All") {
      const targetKey = normalizeCategoryKey(activeCategory);
      result = result.filter((i) => normalizeCategoryKey(i.category) === targetKey);
    }

    if (activeAvailability !== "all") {
      result = result.filter((i) => i.badge === activeAvailability);
    }

    if (selectedCondition) {
      result = result.filter((i) =>
        i.condition.toLowerCase().includes(selectedCondition.toLowerCase())
      );
    }

    if (selectedStyle) {
      result = result.filter(
        (i) => i.style.toLowerCase() === selectedStyle.toLowerCase()
      );
    }

    if (selectedPriceRange) {
      if (selectedPriceRange === "<200k") {
        result = result.filter((i) => i.price < 200000);
      } else if (selectedPriceRange === "200k-350k") {
        result = result.filter((i) => i.price >= 200000 && i.price <= 350000);
      } else if (selectedPriceRange === "350k-500k") {
        result = result.filter((i) => i.price > 350000 && i.price <= 500000);
      } else if (selectedPriceRange === ">500k") {
        result = result.filter((i) => i.price > 500000);
      }
    }

    if (sortBy === "low-to-high") {
      result.sort((a, b) => a.price - b.price);
    } else if (sortBy === "high-to-low") {
      result.sort((a, b) => b.price - a.price);
    }

    return result;
  }, [
    items,
    activeCategory,
    activeAvailability,
    selectedCondition,
    selectedStyle,
    selectedPriceRange,
    sortBy,
  ]);

  const displayedItems = filteredItems.slice(0, visibleCount);

  // Split displayed items to place editorial banner after first 8 items
  const firstBatch = displayedItems.slice(0, 8);
  const secondBatch = displayedItems.slice(8);

  if (isLoading || !isLoggedIn) {
    return (
      <div className="bg-[#fff8f5] text-[#231a11] font-body-md antialiased min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-grow flex items-center justify-center px-6 py-16">
          <div className="max-w-md w-full bg-white rounded-2xl border border-[#dbc1b9]/50 p-8 text-center space-y-4 shadow-sm">
            <span className="material-symbols-outlined text-[40px] text-[#974226]">lock</span>
            <h1 className="text-xl font-bold text-[#231a11]">Vui lòng đăng nhập để xem Feed</h1>
            <p className="text-sm text-[#655d52]">
              Tính năng xem bảng tin và khám phá sản phẩm chỉ dành cho thành viên đã đăng nhập REWORE.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href="/login"
                className="px-5 py-2.5 rounded-full bg-[#974226] text-white text-xs font-bold hover:bg-[#b65a3c] transition-colors"
              >
                Đăng nhập
              </Link>
              <Link
                href="/register"
                className="px-5 py-2.5 rounded-full border border-[#dbc1b9] text-[#231a11] text-xs font-bold hover:bg-[#fff8f5] transition-colors"
              >
                Đăng ký
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="bg-[#fff8f5] text-[#231a11] font-body-md antialiased min-h-screen flex flex-col selection:bg-[#ffdbd0] selection:text-[#3a0b00]">
      {/* Top App Bar Navigation */}
      <Navbar />

      {/* Global alert toast if action triggered */}
      {noticeMessage && (
        <div
          className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] text-white px-6 py-3 rounded-full shadow-lg text-sm flex items-center gap-2 ${noticeIsError ? "bg-[#ba1a1a]" : "bg-[#392e25]"
            }`}
          role="status"
        >
          <span className={`material-symbols-outlined text-lg ${noticeIsError ? "text-white" : "text-[#dae9b5]"}`}>
            {noticeIsError ? "error" : "check_circle"}
          </span>
          <span>{noticeMessage}</span>
        </div>
      )}

      {/* MAIN CONTENT CANVAS (1200px Max) */}
      <main className="flex-grow w-full max-w-[1280px] mx-auto px-5 md:px-12 pt-4 pb-8">
        {/* STORIES & DROPS RAIL */}
        <StoryBar
          groups={storyGroups}
          loading={storiesLoading}
          onCreateStory={() => {
            if (!isLoggedIn) {
              setModalSource("story");
              setLoginModalOpen(true);
              return;
            }
            setIsCreateStoryOpen(true);
          }}
          onOpenGroup={(idx) => setActiveGroupIndex(idx)}
        />

        {filterSellerId && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-[#fff1e8] border border-[#231a11]/[0.08] flex items-center justify-between text-xs">
            <span className="font-semibold text-[#7b2e14]">
              Đang lọc theo gian hàng Seller
            </span>
            <Link href="/shop" className="font-bold text-[#974226] hover:underline">
              Xem tất cả gian hàng
            </Link>
          </div>
        )}

        {/* PAGE HEADER */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 pt-0.5 border-b border-[#231a11]/[0.07]">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="font-[family-name:var(--font-manrope)] text-xl sm:text-2xl text-[#231a11] tracking-tight font-bold">
              Đồ 2hand mới đăng
            </h1>
            <span className="tabular-nums text-xs font-medium text-[#88726c]">
              {filteredItems.length} món
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Feed vs Grid View Toggle */}
            <div className="inline-flex items-center rounded-full bg-[#f8e5d6]/80 border border-[#231a11]/[0.08] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("feed")}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${viewMode === "feed"
                  ? "bg-[#231a11] text-[#fff8f5] shadow-xs"
                  : "text-[#55433d] hover:text-[#231a11]"
                  }`}
                title="Xem dạng feed dọc"
              >
                <span className="material-symbols-outlined text-[15px]">view_agenda</span>
                <span>Feed dọc</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${viewMode === "grid"
                  ? "bg-[#231a11] text-[#fff8f5] shadow-xs"
                  : "text-[#55433d] hover:text-[#231a11]"
                  }`}
                title="Xem dạng lưới 4 cột"
              >
                <span className="material-symbols-outlined text-[15px]">grid_view</span>
                <span>Lưới</span>
              </button>
            </div>

            {canCreateListing && (
              <Link
                href="/seller/products/new"
                className="px-4 py-2 bg-[#974226] hover:bg-[#7a3320] text-white rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shadow-xs"
              >
                <span className="material-symbols-outlined text-[15px]">add_a_photo</span>
                <span>Đăng bài mới</span>
              </Link>
            )}

            <Link
              href="/auctions"
              className="px-3.5 py-2 bg-[#fff1e8] hover:bg-[#feeadc] border border-[#974226]/20 text-[#974226] rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[15px]">gavel</span>
              <span>Live Auctions</span>
            </Link>

            <div className="relative">
              <select
                id="sort-select"
                aria-label="Sắp xếp"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="appearance-none bg-white border border-[#231a11]/12 text-[#231a11] text-xs font-semibold py-2 pl-3.5 pr-8 rounded-full hover:border-[#231a11]/30 focus:border-[#974226] focus:ring-0 cursor-pointer transition-colors"
              >
                <option value="newest">Mới đăng</option>
                <option value="low-to-high">Giá: thấp đến cao</option>
                <option value="high-to-low">Giá: cao đến thấp</option>
                <option value="ending-soon">Sắp kết thúc</option>
              </select>
              <span className="material-symbols-outlined absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#88726c] text-base">
                expand_more
              </span>
            </div>
          </div>
        </section>

        {/* STICKY HORIZONTAL FILTER BAR */}
        <section className="sticky top-20 z-40 bg-[#fff8f5]/92 backdrop-blur-md py-3 border-b border-[#231a11]/[0.07] space-y-2.5 mb-7">
          {/* Primary Category Pills & Availability Tabs */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 lg:pb-0">
              {CATEGORIES.map((cat) => {
                const isActive = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all active:scale-95 whitespace-nowrap ${isActive
                      ? "bg-[#231a11] text-[#fff8f5] shadow-xs"
                      : "bg-white/90 border border-[#231a11]/10 hover:border-[#974226]/50 text-[#55433d] hover:text-[#231a11]"
                      }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Availability Segmented Control */}
            <div className="flex items-center bg-[#f8e5d6]/70 p-1 rounded-full border border-[#231a11]/[0.07] text-xs font-medium overflow-x-auto no-scrollbar self-start lg:self-auto">
              {AVAILABILITY_TABS.map((tab) => {
                const isSelected = activeAvailability === tab.value;
                return (
                  <button
                    key={tab.value}
                    onClick={() => setActiveAvailability(tab.value)}
                    className={`px-3 py-1 rounded-full transition-all whitespace-nowrap ${isSelected
                      ? "bg-white text-[#974226] shadow-xs font-bold"
                      : "text-[#55433d] hover:text-[#231a11]"
                      }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Second Row: Faceted Dropdowns & Active Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Condition Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setOpenDropdown(openDropdown === "cond" ? null : "cond")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${selectedCondition
                    ? "bg-[#feeadc] border-[#974226]/40 text-[#974226] font-semibold"
                    : "bg-white border-[#231a11]/12 text-[#231a11] hover:border-[#231a11]/30"
                    }`}
                >
                  <span>{selectedCondition ? `Cond: ${selectedCondition}` : "Condition"}</span>
                  <span className="material-symbols-outlined text-[16px]">expand_more</span>
                </button>
                {openDropdown === "cond" && (
                  <div className="absolute left-0 top-full mt-1.5 w-44 bg-white border border-[#231a11]/10 rounded-xl shadow-[0_12px_32px_rgba(35,26,17,0.12)] p-1.5 z-50 space-y-0.5">
                    {["New", "Like New", "Excellent", "Very Good", "Good"].map((cnd) => (
                      <button
                        key={cnd}
                        onClick={() => {
                          setSelectedCondition(selectedCondition === cnd ? "" : cnd);
                          setOpenDropdown(null);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${selectedCondition === cnd ? "bg-[#feeadc] text-[#974226] font-semibold" : "hover:bg-[#fff8f5]"
                          }`}
                      >
                        {cnd}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Price Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setOpenDropdown(openDropdown === "price" ? null : "price")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${selectedPriceRange
                    ? "bg-[#feeadc] border-[#974226]/40 text-[#974226] font-semibold"
                    : "bg-white border-[#231a11]/12 text-[#231a11] hover:border-[#231a11]/30"
                    }`}
                >
                  <span>{selectedPriceRange ? "Price filtered" : "Price"}</span>
                  <span className="material-symbols-outlined text-[16px]">expand_more</span>
                </button>
                {openDropdown === "price" && (
                  <div className="absolute left-0 top-full mt-1.5 w-48 bg-white border border-[#231a11]/10 rounded-xl shadow-[0_12px_32px_rgba(35,26,17,0.12)] p-1.5 z-50 space-y-0.5">
                    {[
                      { label: "Dưới 200k", val: "<200k" },
                      { label: "200k — 350k", val: "200k-350k" },
                      { label: "350k — 500k", val: "350k-500k" },
                      { label: "Trên 500k", val: ">500k" },
                    ].map((p) => (
                      <button
                        key={p.val}
                        onClick={() => {
                          setSelectedPriceRange(selectedPriceRange === p.val ? "" : p.val);
                          setOpenDropdown(null);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${selectedPriceRange === p.val ? "bg-[#feeadc] text-[#974226] font-semibold" : "hover:bg-[#fff8f5]"
                          }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Style Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setOpenDropdown(openDropdown === "style" ? null : "style")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors ${selectedStyle
                    ? "bg-[#feeadc] border-[#974226]/40 text-[#974226] font-semibold"
                    : "bg-white border-[#231a11]/12 text-[#231a11] hover:border-[#231a11]/30"
                    }`}
                >
                  <span>{selectedStyle ? `Style: ${selectedStyle}` : "Style"}</span>
                  <span className="material-symbols-outlined text-[16px]">expand_more</span>
                </button>
                {openDropdown === "style" && (
                  <div className="absolute left-0 top-full mt-1.5 w-40 bg-white border border-[#231a11]/10 rounded-xl shadow-[0_12px_32px_rgba(35,26,17,0.12)] p-1.5 z-50 space-y-0.5">
                    {["Vintage", "Tailored", "Streetwear", "Minimalist", "Workwear"].map((st) => (
                      <button
                        key={st}
                        onClick={() => {
                          setSelectedStyle(selectedStyle === st ? "" : st);
                          setOpenDropdown(null);
                        }}
                        className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${selectedStyle === st ? "bg-[#feeadc] text-[#974226] font-semibold" : "hover:bg-[#fff8f5]"
                          }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {(selectedCondition || selectedStyle || selectedPriceRange) && (
                <span className="h-4 w-px bg-[#231a11]/12 mx-0.5 hidden sm:inline-block" />
              )}

              {/* Removable active filter chips */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {selectedCondition && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ede1d2] text-[#201b12] text-xs font-medium">
                    {selectedCondition}
                    <button
                      onClick={() => setSelectedCondition("")}
                      className="hover:text-[#974226] inline-flex"
                      aria-label="Xóa lọc tình trạng"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                    </button>
                  </span>
                )}
                {selectedStyle && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ede1d2] text-[#201b12] text-xs font-medium">
                    {selectedStyle}
                    <button
                      onClick={() => setSelectedStyle("")}
                      className="hover:text-[#974226] inline-flex"
                      aria-label="Xóa lọc phong cách"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                    </button>
                  </span>
                )}
                {selectedPriceRange && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ede1d2] text-[#201b12] text-xs font-medium">
                    Giá đã lọc
                    <button
                      onClick={() => setSelectedPriceRange("")}
                      className="hover:text-[#974226] inline-flex"
                      aria-label="Xóa lọc giá"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                    </button>
                  </span>
                )}
              </div>
            </div>

            {(selectedCondition || selectedStyle || selectedPriceRange || activeCategory !== "All" || activeAvailability !== "all") && (
              <button
                onClick={clearAllFilters}
                className="text-[#974226] hover:text-[#7a3320] text-xs font-semibold underline underline-offset-4 transition-colors"
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        </section>

        {/* MAIN FEED: INSTAGRAM VERTICAL STREAM (DEFAULT) OR 4-COLUMN GRID */}
        {viewMode === "feed" ? (
          <div
            className={
              isAdmin || canCreateListing
                ? "grid grid-cols-1 lg:grid-cols-[minmax(0,580px)_320px] justify-center gap-10 items-start"
                : "max-w-[580px] mx-auto"
            }
          >
            <div className="space-y-8 min-w-0">
              {displayedItems.length === 0 ? (
                <div className="bg-white rounded-[22px] border border-[#231a11]/[0.08] p-12 text-center space-y-3">
                  <span className="material-symbols-outlined text-4xl text-[#88726c]">inventory_2</span>
                  <p className="text-base font-bold text-[#231a11]">Chưa tìm thấy bài đăng phù hợp</p>
                  <p className="text-xs text-[#655d52]">Thử xóa bộ lọc hoặc chuyển danh mục khác.</p>
                </div>
              ) : (
                displayedItems.map((item) => (
                  <InstagramPostCard
                    key={item.id}
                    item={item}
                    onToggleWishlist={() => toggleWishlist(item)}
                    onAddToCart={() => handleAddToCart(item)}
                    onHoldToggle={() => void handleHoldToggle(item)}
                    holdBusy={Boolean(item.apiId && holdBusyId === item.apiId)}
                    nowMs={nowMs}
                    onChatSeller={() => void handleChatSeller(item)}
                    onShare={handleSharePost}
                    inCart={Boolean(item.apiId && cartIds.includes(item.apiId))}
                    cartBusy={Boolean(item.apiId && cartBusyId === item.apiId)}
                    isOwnPost={Boolean(effectiveSellerId && item.sellerId === effectiveSellerId)}
                    onActionClick={() => void handleDropReminder(item)}
                  />
                ))
              )}
            </div>

            {/* Sticky Editorial Side Rail on Desktop (Seller / Admin only) */}
            {(isAdmin || canCreateListing) && (
              <aside className="hidden lg:block sticky top-48 space-y-4">
                {isAdmin ? (
                  <div className="bg-white rounded-[20px] border border-[#231a11]/[0.08] p-5 space-y-3 shadow-[0_6px_22px_rgba(35,26,17,0.03)]">
                    <h3 className="text-sm font-bold text-[#231a11]">
                      Chế độ Quản trị (Admin)
                    </h3>
                    <p className="text-xs text-[#55433d] leading-relaxed">
                      Bạn đang giám sát bảng tin công khai với vai trò Admin. Quay lại Admin Console để duyệt shop, kiểm duyệt sản phẩm và xác nhận đơn.
                    </p>
                    <div className="flex flex-col gap-2 pt-1">
                      <Link
                        href="/admin"
                        className="w-full py-2.5 px-4 rounded-full bg-[#231a11] hover:bg-[#3a2d20] text-white text-xs font-semibold text-center transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">admin_panel_settings</span>
                        <span>Vào Admin Dashboard</span>
                      </Link>
                      <Link
                        href="/admin/products"
                        className="w-full py-2 px-4 rounded-full border border-[#231a11]/12 hover:bg-[#fff8f5] text-[#231a11] text-xs font-semibold text-center transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">styler</span>
                        <span>Kiểm duyệt sản phẩm</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white rounded-[20px] border border-[#231a11]/[0.08] p-5 space-y-3 shadow-[0_6px_22px_rgba(35,26,17,0.03)]">
                    <h3 className="text-sm font-bold text-[#231a11]">
                      Kênh Người bán (Seller)
                    </h3>
                    <p className="text-xs text-[#55433d] leading-relaxed">
                      Đăng bài tối đa 10 ảnh Carousel kiểu Instagram, quản lý đơn hàng và phản hồi khách mua.
                    </p>
                    <div className="flex flex-col gap-2 pt-1">
                      <Link
                        href="/seller/products/new"
                        className="w-full py-2.5 px-4 rounded-full bg-[#974226] hover:bg-[#7a3320] text-white text-xs font-semibold text-center transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">add_a_photo</span>
                        <span>Đăng bài bán mới</span>
                      </Link>
                      <Link
                        href="/seller/dashboard"
                        className="w-full py-2 px-4 rounded-full border border-[#231a11]/12 hover:bg-[#fff8f5] text-[#231a11] text-xs font-semibold text-center transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">storefront</span>
                        <span>Seller Dashboard</span>
                      </Link>
                      <Link
                        href="/seller/messages"
                        className="w-full py-2 px-4 rounded-full border border-[#231a11]/12 hover:bg-[#fff8f5] text-[#231a11] text-xs font-semibold text-center transition-colors inline-flex items-center justify-center gap-1.5"
                      >
                        <span className="material-symbols-outlined text-[16px]">chat</span>
                        <span>Tin nhắn khách hàng</span>
                      </Link>
                    </div>
                  </div>
                )}
              </aside>
            )}
          </div>
        ) : (
          <>
            {/* PRODUCT GRID: BATCH 1 (Cards 1-8) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-9">
              {firstBatch.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  onToggleWishlist={() => toggleWishlist(item)}
                  onAddToCart={() => handleAddToCart(item)}
                  onHoldToggle={() => void handleHoldToggle(item)}
                  holdBusy={Boolean(item.apiId && holdBusyId === item.apiId)}
                  onChatSeller={() => void handleChatSeller(item)}
                  nowMs={nowMs}
                  inCart={Boolean(item.apiId && cartIds.includes(item.apiId))}
                  cartBusy={Boolean(item.apiId && cartBusyId === item.apiId)}
                  isOwnPost={Boolean(effectiveSellerId && item.sellerId === effectiveSellerId)}
                  onActionClick={() => void handleDropReminder(item)}
                />
              ))}
            </div>

            {/* INTERSPERSED EDITORIAL BANNER (Span 4 cols) */}
            <section className="my-12 relative w-full rounded-[24px] overflow-hidden shadow-md">
              <div className="relative min-h-[340px] flex items-center px-6 sm:px-14 py-12">
                {/* Background image */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuCk4tS-sVgHddlAqH2E1PHbMkHSLRAlVV15lllVHVi-02bgB3R3HkmBn9Z6_MMH7qN5XxCmxZQ9l85LXNQ7avbbSKRVG_p06a6p1iq0xbe26nFmknb2BPIRSz6KRGYsvxVhc6Qi7tG3kLzmstUz3cmKCmPyFpdDt0s80BP6IMN5fiYfrO4HbZXKiJQvOHOBsD-E6YfbtioIHY8Mdl12isI0fmxY4bYS7AQJcBcw-ko"
                  alt="Editorial lookbook"
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                {/* Dark warm editorial gradient overlay */}
                <div className="absolute inset-0 bg-gradient-to-r from-[#392e25]/95 via-[#392e25]/80 to-transparent"></div>

                <div className="relative z-10 max-w-xl text-[#ffeee1] space-y-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#974226]/85 backdrop-blur-md text-white text-[12px] font-semibold tracking-wider uppercase">
                    <span className="w-2 h-2 rounded-full bg-[#dae9b5] animate-ping"></span>
                    Đồ si tuyển mỗi tuần
                  </div>

                  <h2 className="font-[family-name:var(--font-manrope)] text-2xl sm:text-3xl text-white tracking-tight leading-tight font-bold">
                    Áo khoác, quần jean và giày 2hand giá từ 100K
                  </h2>

                  <p className="font-body-md text-[#ffeee1]/90 text-sm leading-relaxed max-w-md">
                    Đồ 2hand chọn lọc, giữ hàng 1 giờ và thanh toán an toàn.
                  </p>

                  <div className="pt-2 flex items-center gap-4 flex-wrap">
                    <Link
                      href={isAdmin ? "/admin" : canCreateListing ? "/seller/products/new" : "/profile#orders"}
                      className="px-6 py-3 bg-[#974226] text-white rounded-full font-label-md text-xs font-semibold hover:bg-[#b65a3c] transition-all active:scale-95 shadow-sm inline-flex items-center gap-2"
                    >
                      <span>
                        {isAdmin ? "Admin Dashboard" : canCreateListing ? "Đăng bán đồ của bạn" : "Xem đơn mua & Giữ món"}
                      </span>
                      <span className="material-symbols-outlined text-sm">arrow_forward</span>
                    </Link>
                    <Link
                      href="/auctions"
                      className="px-5 py-3 border border-white/40 hover:bg-white/10 rounded-full font-label-md text-xs font-semibold text-white transition-colors"
                    >
                      Xem đấu giá
                    </Link>
                  </div>
                </div>
              </div>
            </section>

            {/* PRODUCT GRID: BATCH 2 (Cards 9-12+) */}
            {secondBatch.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {secondBatch.map((item) => (
                  <ProductCard
                    key={item.id}
                    item={item}
                    onToggleWishlist={() => toggleWishlist(item)}
                    onAddToCart={() => handleAddToCart(item)}
                    onHoldToggle={() => void handleHoldToggle(item)}
                    holdBusy={Boolean(item.apiId && holdBusyId === item.apiId)}
                    onChatSeller={() => void handleChatSeller(item)}
                    nowMs={nowMs}
                    inCart={Boolean(item.apiId && cartIds.includes(item.apiId))}
                    cartBusy={Boolean(item.apiId && cartBusyId === item.apiId)}
                    isOwnPost={Boolean(effectiveSellerId && item.sellerId === effectiveSellerId)}
                    onActionClick={() => void handleDropReminder(item)}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* BOTTOM PAGINATION / LOAD MORE */}
        <section className="mt-16 mb-12 flex flex-col items-center justify-center gap-3">
          {visibleCount < filteredItems.length && (
            <button
              onClick={() => setVisibleCount((prev) => prev + 12)}
              className="px-8 py-3 rounded-full border border-[#974226] text-[#974226] hover:bg-[#974226] hover:text-white transition-all duration-200 font-label-md text-xs font-semibold shadow-xs active:scale-95"
            >
              Xem thêm
            </button>
          )}
          <p className="font-label-sm text-xs text-[#55433d]">
            Đang hiện {Math.min(visibleCount, filteredItems.length)} trên {filteredItems.length} món
          </p>
        </section>
      </main>

      {/* FOOTER */}
      <Footer />

      {/* LOGIN MODAL */}
      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        actionSource={modalSource}
      />

      {/* FACEBOOK STORY VIEWER */}
      {activeGroupIndex !== null && storyGroups[activeGroupIndex] && (
        <FacebookStoryViewer
          groups={storyGroups}
          initialGroupIndex={activeGroupIndex}
          onClose={() => setActiveGroupIndex(null)}
          onCreateStory={() => {
            if (!isLoggedIn) {
              setModalSource("story");
              setLoginModalOpen(true);
              return;
            }
            setIsCreateStoryOpen(true);
          }}
          onStoryUpdated={() => {
            void loadStories();
          }}
          onStoryViewedLocal={handleStoryViewedLocal}
          onStoryReactedLocal={handleStoryReactedLocal}
        />
      )}

      {/* FACEBOOK CREATE & PROMOTE STORY STUDIO */}
      {isCreateStoryOpen && (
        <CreateStoryModal
          initialProductId={promoteProductId}
          initialAuctionId={promoteAuctionId}
          onClose={() => {
            setIsCreateStoryOpen(false);
            if (promoteProductId || promoteAuctionId) {
              const nextParams = new URLSearchParams(searchParams.toString());
              nextParams.delete("promoteProductId");
              nextParams.delete("promoteAuctionId");
              const qs = nextParams.toString();
              router.replace(qs ? `/shop?${qs}` : "/shop");
            }
          }}
          onCreated={() => {
            void loadStories();
          }}
        />
      )}
    </div>
  );
}

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fff8f5] flex items-center justify-center text-sm text-[#55433d]">
          Đang tải REWORE Shop...
        </div>
      }
    >
      <ShopContent />
    </Suspense>
  );
}

// Thẻ sản phẩm
function ProductCard({
  item,
  onToggleWishlist,
  onAddToCart,
  onHoldToggle,
  holdBusy = false,
  onChatSeller,
  nowMs,
  inCart,
  cartBusy,
  isOwnPost = false,
  onActionClick,
}: {
  item: ShopItem;
  onToggleWishlist: () => void;
  onAddToCart: () => void;
  onHoldToggle?: () => void;
  holdBusy?: boolean;
  onChatSeller?: () => void;
  nowMs?: number;
  inCart: boolean;
  cartBusy: boolean;
  isOwnPost?: boolean;
  onActionClick: () => void;
}) {
  const router = useRouter();
  const isSold = item.badge === "sold";
  const isHeld = item.badge === "held";
  const isAuction = item.badge === "auction";
  const isUpcoming = item.badge === "upcoming";
  const holdSecondsLeft =
    isHeld && item.hold?.expiresAt && nowMs !== undefined
      ? Math.max(0, Math.floor((new Date(item.hold.expiresAt).getTime() - nowMs) / 1000))
      : 0;
  const holdMmSs =
    holdSecondsLeft > 0
      ? `${String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:${String(holdSecondsLeft % 60).padStart(2, "0")}`
      : "";

  const productUrl = item.apiId ? `/products/${item.apiId}` : `/products/${item.id}`;

  return (
    <article
      className={`group flex flex-col cursor-pointer ${isSold ? "opacity-80" : ""}`}
      onClick={() => router.push(productUrl)}
    >
      {/* 3/4 Portrait Editorial Image Surface */}
      <div className="relative aspect-[3/4] w-full rounded-[18px] overflow-hidden bg-[#f5ebe1] border border-[#231a11]/[0.07] transition-all duration-300 group-hover:shadow-[0_14px_34px_rgba(35,26,17,0.1)] group-hover:border-[#231a11]/15">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.imageUrl}
            alt={item.name}
            className={`w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 ${isSold ? "grayscale-[25%]" : ""
              }`}
          />
        ) : (
          /* Fallback image placeholder */
          <div className="relative w-full h-full bg-[#ede1d2]/60 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-full bg-[#fff8f5] border border-[#231a11]/10 flex items-center justify-center text-[#88726c] mb-2.5">
              <span className="material-symbols-outlined text-xl">checkroom</span>
            </div>
            <span className="text-xs text-[#231a11] font-semibold">Chưa có ảnh</span>
          </div>
        )}

        {/* Minimal Top-Left Status Badges */}
        {isHeld && (
          <div className="tabular-nums absolute top-3 left-3 bg-[#b65a3c]/95 backdrop-blur-xs text-white px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase">
            {holdMmSs ? `Đang giữ · ${holdMmSs}` : item.badgeLabel || "ĐANG GIỮ"}
          </div>
        )}
        {isAuction && (
          <div className="absolute top-3 left-3 bg-[#3b2550]/95 backdrop-blur-xs text-white px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#dae9b5] animate-pulse" />
            AUCTION
          </div>
        )}
        {isUpcoming && (
          <div className="absolute top-3 left-3 bg-[#556138]/95 backdrop-blur-xs text-white px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase">
            UPCOMING ({item.dropTime || "Sắp mở"})
          </div>
        )}
        {isSold && (
          <div className="absolute top-3 left-3 bg-[#231a11]/75 backdrop-blur-xs text-white px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase">
            SOLD
          </div>
        )}

        {/* Frosted Wishlist Heart Button */}
        {!isSold && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist();
            }}
            aria-label="Yêu thích"
            className={`absolute top-3 right-3 w-8 h-8 rounded-full backdrop-blur-md flex items-center justify-center transition-all duration-200 z-10 border ${item.isWishlist
              ? "bg-white text-[#974226] border-[#974226]/20 shadow-sm scale-105"
              : "bg-white/75 hover:bg-white text-[#231a11] border-white/50 shadow-xs"
              }`}
            title="Wishlist"
          >
            <span
              className="material-symbols-outlined text-[18px]"
              style={{ fontVariationSettings: item.isWishlist ? "'FILL' 1" : "'FILL' 0" }}
            >
              favorite
            </span>
          </button>
        )}

        {/* Instagram-style Multi-Photo Count Indicator */}
        {(item.imageCount ?? 0) > 1 && (
          <div className="tabular-nums absolute bottom-3 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-[#231a11]/68 backdrop-blur-md text-white px-2 py-0.5 text-[10px] font-semibold pointer-events-none group-hover:opacity-0 transition-opacity">
            <span className="material-symbols-outlined text-[13px]">collections</span>
            <span>{item.imageCount}</span>
          </div>
        )}

        {/* Slide-up Action Bar on Hover */}
        <div className="absolute inset-x-3 bottom-3 translate-y-4 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] z-20">
          {isSold ? (
            <button
              disabled
              className="w-full py-2.5 bg-[#231a11]/65 backdrop-blur-md text-white rounded-full text-xs font-semibold cursor-not-allowed flex items-center justify-center"
            >
              <span>Đã bán hết</span>
            </button>
          ) : isOwnPost ? (
            <Link
              href={isAuction ? "/seller/auctions" : item.apiId ? `/seller/products/${item.apiId}/edit` : "/seller/inventory"}
              onClick={(e) => e.stopPropagation()}
              className="w-full py-2.5 bg-[#fff8f5]/95 backdrop-blur-md text-[#974226] border border-[#974226]/25 rounded-full text-xs font-semibold shadow-lg hover:bg-[#feeadc] transition-all flex items-center justify-center gap-1.5"
            >
              <span className="material-symbols-outlined text-[16px]">{isAuction ? "gavel" : "edit"}</span>
              <span>{isAuction ? "Quản lý đấu giá" : "Quản lý bài"}</span>
            </Link>
          ) : isAuction ? (
            <Link
              href={item.apiId ? `/products/${item.apiId}` : "/auctions"}
              onClick={(e) => e.stopPropagation()}
              className="w-full py-2.5 bg-[#3b2550]/95 backdrop-blur-md text-white rounded-full text-xs font-semibold shadow-lg hover:bg-[#4e3269] transition-all flex items-center justify-center gap-1.5 active:scale-95"
            >
              <span className="material-symbols-outlined text-[16px]">gavel</span>
              <span>Tham gia Đấu giá</span>
            </Link>
          ) : isUpcoming ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onActionClick();
              }}
              className={`w-full py-2.5 backdrop-blur-md rounded-full text-xs font-semibold shadow-lg transition-all flex items-center justify-center gap-1.5 active:scale-95 ${item.isWishlist
                ? "bg-[#e6efd2]/95 text-[#3d4a22] hover:bg-[#dae9b5]"
                : "bg-[#556138]/95 text-white hover:bg-[#3f4b25]"
                }`}
            >
              <span
                className="material-symbols-outlined text-[16px]"
                style={{ fontVariationSettings: item.isWishlist ? "'FILL' 1" : "'FILL' 0" }}
              >
                notifications_active
              </span>
              <span>{item.isWishlist ? "Đã đặt nhắc · Đã lưu" : "Nhắc nhở mở bán"}</span>
            </button>
          ) : isHeld ? (
            item.hold?.heldByMe ? (
              <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                {onHoldToggle && (
                  <button
                    type="button"
                    disabled={holdBusy}
                    onClick={onHoldToggle}
                    className="flex-1 py-2.5 bg-white/95 text-[#55433d] border border-[#dbc1b9] rounded-full text-[11px] font-semibold tabular-nums shadow-md hover:bg-[#feeadc] disabled:opacity-60"
                  >
                    {holdBusy ? "Đang xử lý..." : holdMmSs ? `Huỷ giữ · ${holdMmSs}` : "Huỷ giữ"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => (onChatSeller ? onChatSeller() : router.push(productUrl))}
                  className="flex-1 py-2.5 bg-[#974226] text-white rounded-full text-[11px] font-semibold shadow-md hover:bg-[#7a3320]"
                >
                  Mua ngay
                </button>
              </div>
            ) : (
              <button
                disabled
                onClick={(e) => e.stopPropagation()}
                className="w-full py-2.5 bg-[#231a11]/75 backdrop-blur-md text-white rounded-full text-xs font-semibold tabular-nums shadow-md cursor-not-allowed flex items-center justify-center gap-1.5"
              >
                <span className="material-symbols-outlined text-[16px]">lock_clock</span>
                <span>{holdMmSs ? `Đang có người giữ · ${holdMmSs}` : "Đang có người giữ"}</span>
              </button>
            )
          ) : (
            <button
              disabled={cartBusy}
              onClick={(e) => {
                e.stopPropagation();
                if (inCart) {
                  router.push("/cart");
                } else {
                  onAddToCart();
                }
              }}
              className={`w-full py-2.5 rounded-full text-xs font-semibold shadow-lg backdrop-blur-md transition-all flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-70 ${inCart
                ? "bg-white/95 text-[#3f4b25] border border-[#556138]/25 hover:bg-[#f2f6e6]"
                : "bg-[#231a11]/92 text-[#fff8f5] hover:bg-[#974226]"
                }`}
            >
              <span className="material-symbols-outlined text-[16px]">{inCart ? "check" : "shopping_bag"}</span>
              <span>{cartBusy ? "Đang thêm..." : inCart ? "Trong giỏ · Xem giỏ" : "Thêm vào giỏ"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Editorial Product Typography Below Image */}
      <div className="pt-3 px-0.5 space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#655d52]">
          <span className="truncate">{item.meta}</span>
          <span className="inline-flex items-center gap-1 shrink-0 font-medium">
            <span className="w-3.5 h-3.5 rounded-full bg-[#ede1d2] flex items-center justify-center text-[8px] font-bold text-[#231a11]">
              {item.shopInitial}
            </span>
            <span className="max-w-[96px] truncate">{item.shop}</span>
          </span>
        </div>

        <Link href={productUrl} className="block">
          <h3 className="text-[14.5px] leading-snug text-[#231a11] truncate group-hover:text-[#974226] transition-colors font-semibold">
            {item.name}
          </h3>
        </Link>

        <p className="tabular-nums text-[15px] font-bold text-[#231a11] pt-0.5">
          {item.priceLabel}
        </p>
      </div>
    </article>
  );
}
