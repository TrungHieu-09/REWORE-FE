"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { apiAssetUrl, apiFetch, formatVnd } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import {
  STORY_REACTION_EMOJIS,
  StoryAuthorGroup,
  StoryInsightReply,
  StoryInsightViewer,
  StoryItem,
  formatAuctionRemainingShort,
  formatRelativeStoryTime,
  getInitials,
  getTextTheme,
} from "./story-types";

interface FacebookStoryViewerProps {
  groups: StoryAuthorGroup[];
  initialGroupIndex: number;
  onClose: () => void;
  onCreateStory: () => void;
  onStoryUpdated: () => void;
  onStoryViewedLocal: (storyId: string) => void;
  onStoryReactedLocal: (
    storyId: string,
    myReaction: string | null,
    reactionCounts: Record<string, number>,
    reactionsCount: number
  ) => void;
}

interface FloatingReactionBurst {
  id: number;
  emoji: string;
  offsetX: number;
}

const STORY_DURATION_MS = 6000;

export default function FacebookStoryViewer({
  groups,
  initialGroupIndex,
  onClose,
  onCreateStory,
  onStoryUpdated,
  onStoryViewedLocal,
  onStoryReactedLocal,
}: FacebookStoryViewerProps) {
  const router = useRouter();
  const { user, token } = useAuth();

  const [groupIndex, setGroupIndex] = useState(() =>
    Math.min(Math.max(0, initialGroupIndex), Math.max(0, groups.length - 1))
  );
  const [storyIndex, setStoryIndex] = useState(() => {
    const g = groups[initialGroupIndex];
    if (!g) return 0;
    const firstUnviewed = g.stories.findIndex((s) => !s.viewedByMe);
    return firstUnviewed >= 0 ? firstUnviewed : 0;
  });
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [viewers, setViewers] = useState<StoryInsightViewer[]>([]);
  const [replies, setReplies] = useState<StoryInsightReply[]>([]);
  const [floatingBursts, setFloatingBursts] = useState<FloatingReactionBurst[]>([]);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  const burstCounterRef = useRef(0);
  const viewedSentRef = useRef<Set<string>>(new Set());

  const currentGroup = groups[groupIndex] || null;
  const currentStory: StoryItem | null =
    currentGroup?.stories[storyIndex] || currentGroup?.stories[0] || null;

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    setTimeout(() => {
      setToastText((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const selectAuthorGroup = useCallback(
    (nextIdx: number) => {
      const target = groups[nextIdx];
      if (!target) return;
      const unreadIdx = target.stories.findIndex((s) => !s.viewedByMe);
      setGroupIndex(nextIdx);
      setStoryIndex(unreadIdx >= 0 ? unreadIdx : 0);
      setProgress(0);
      setMenuOpen(false);
      setInsightsOpen(false);
      setMobileRailOpen(false);
    },
    [groups]
  );

  const goNext = useCallback(() => {
    if (!currentGroup) return;
    setMenuOpen(false);
    setInsightsOpen(false);
    if (storyIndex < currentGroup.stories.length - 1) {
      setStoryIndex((prev) => prev + 1);
      setProgress(0);
    } else if (groupIndex < groups.length - 1) {
      selectAuthorGroup(groupIndex + 1);
    } else {
      onClose();
    }
  }, [currentGroup, groupIndex, groups.length, onClose, selectAuthorGroup, storyIndex]);

  const goPrev = useCallback(() => {
    setMenuOpen(false);
    setInsightsOpen(false);
    if (storyIndex > 0) {
      setStoryIndex((prev) => prev - 1);
      setProgress(0);
    } else if (groupIndex > 0) {
      const prevGroupIdx = groupIndex - 1;
      const prevStories = groups[prevGroupIdx]?.stories || [];
      setGroupIndex(prevGroupIdx);
      setStoryIndex(Math.max(0, prevStories.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [groupIndex, groups, storyIndex]);

  // Mark story viewed in PostgreSQL
  useEffect(() => {
    if (!currentStory || !token) return;
    if (viewedSentRef.current.has(currentStory.id)) return;
    viewedSentRef.current.add(currentStory.id);
    onStoryViewedLocal(currentStory.id);
    apiFetch(`/api/stories/${currentStory.id}/view`, {
      method: "POST",
      token,
    }).catch(() => {});
  }, [currentStory, onStoryViewedLocal, token]);

  // Smooth progress timer + auto-advance
  useEffect(() => {
    if (!currentStory || isPaused || isInputFocused || insightsOpen || menuOpen) {
      return;
    }
    const tickMs = 50;
    const step = (tickMs / STORY_DURATION_MS) * 100;
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          return 100;
        }
        return prev + step;
      });
    }, tickMs);
    return () => clearInterval(timer);
  }, [currentStory, insightsOpen, isInputFocused, isPaused, menuOpen]);

  useEffect(() => {
    if (progress < 100) return;
    const t = setTimeout(() => {
      goNext();
    }, 60);
    return () => clearTimeout(t);
  }, [goNext, progress]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === " " && !isInputFocused) {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, isInputFocused, onClose]);

  const spawnBurst = (emoji: string) => {
    const id = ++burstCounterRef.current;
    const offsetX = ((id % 5) - 2) * 12;
    setFloatingBursts((prev) => [...prev.slice(-8), { id, emoji, offsetX }]);
    setTimeout(() => {
      setFloatingBursts((prev) => prev.filter((b) => b.id !== id));
    }, 1050);
  };

  const handleReact = async (emoji: string) => {
    if (!currentStory) return;
    spawnBurst(emoji);
    if (!token) {
      showToast("Đăng nhập để lưu cảm xúc của bạn.");
      return;
    }
    const nextEmoji = currentStory.myReaction === emoji ? null : emoji;
    try {
      const res = await apiFetch<{
        myReaction: string | null;
        reactionsCount: number;
        reactionCounts: Record<string, number>;
      }>(`/api/stories/${currentStory.id}/react`, {
        method: "POST",
        token,
        body: JSON.stringify({ emoji: nextEmoji }),
      });
      onStoryReactedLocal(
        currentStory.id,
        res.myReaction,
        res.reactionCounts,
        res.reactionsCount
      );
    } catch {
      showToast("Không thể gửi cảm xúc lúc này.");
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = replyText.trim();
    if (!msg || !currentStory) return;
    if (!token) {
      router.push("/login");
      return;
    }
    setSendingReply(true);
    try {
      await apiFetch(`/api/stories/${currentStory.id}/reply`, {
        method: "POST",
        token,
        body: JSON.stringify({ message: msg }),
      });
      setReplyText("");
      showToast("Đã gửi phản hồi tới chủ tin!");
    } catch {
      showToast("Không thể gửi phản hồi lúc này.");
    } finally {
      setSendingReply(false);
    }
  };

  const openInsights = async () => {
    if (!currentStory || !token) return;
    setInsightsOpen(true);
    setInsightsLoading(true);
    try {
      const res = await apiFetch<{
        data?: { viewers: StoryInsightViewer[]; replies: StoryInsightReply[] };
      }>(`/api/stories/${currentStory.id}/insights`, { token });
      setViewers(res.data?.viewers || []);
      setReplies(res.data?.replies || []);
    } catch {
      setViewers([]);
      setReplies([]);
    } finally {
      setInsightsLoading(false);
    }
  };

  const handleDeleteStory = async () => {
    if (!currentStory || !token || deleting) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/stories/${currentStory.id}`, {
        method: "DELETE",
        token,
      });
      setMenuOpen(false);
      onStoryUpdated();
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Không thể xóa tin.");
    } finally {
      setDeleting(false);
    }
  };

  const navigateFromSticker = (href: string) => {
    onClose();
    router.push(href);
  };

  if (!currentGroup || !currentStory) return null;

  const authorName =
    currentStory.author.shopName || currentStory.author.name || "Seller";
  const authorInitials = getInitials(authorName);
  const myDisplayName = user?.sellerShopName || user?.name || "Tài khoản";
  const myInitials = getInitials(myDisplayName);
  const ownGroupIdx = groups.findIndex((g) => g.isOwnGroup);
  const ownGroup = ownGroupIdx >= 0 ? groups[ownGroupIdx] : null;
  const ownTotalViews =
    ownGroup?.stories.reduce((acc, s) => acc + s.viewsCount, 0) || 0;

  const mediaUrl =
    currentStory.mediaUrl ||
    currentStory.product?.images?.[0] ||
    currentStory.auction?.product?.images?.[0] ||
    null;
  const textTheme = getTextTheme(currentStory.backgroundStyle);
  const isTextStory = currentStory.storyType === "TEXT" && !mediaUrl;

  const auction = currentStory.auction;
  const dropProduct = currentStory.product;
  const isAuctionCancelled = auction?.status === "CANCELLED";
  const isAuctionEnded = Boolean(
    currentStory.storyType === "AUCTION_PROMO" &&
      auction &&
      !isAuctionCancelled &&
      (auction.status === "ENDED" || new Date(auction.endTime).getTime() <= nowMs)
  );
  const isLiveAuction =
    currentStory.storyType === "AUCTION_PROMO" &&
    auction?.status === "LIVE" &&
    !isAuctionEnded;
  const storySublabel =
    currentStory.storyType === "AUCTION_PROMO" && auction
      ? isAuctionEnded
        ? "PHIÊN ĐÃ KẾT THÚC"
        : isAuctionCancelled
        ? "ĐẤU GIÁ ĐÃ HỦY"
        : isLiveAuction
        ? "LIVE AUCTION"
        : "SẮP ĐẤU GIÁ"
      : currentStory.sublabel;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-[#14110f] text-white flex overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Trình xem Story"
    >
      {/* ══ LEFT PANEL: FACEBOOK STORIES SIDEBAR RAIL (Desktop md+) ══ */}
      <aside className="hidden lg:flex w-[340px] shrink-0 bg-[#1e1a17] border-r border-white/10 flex-col h-full">
        {/* Sidebar Header */}
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
              aria-label="Đóng trình xem"
            >
              <span className="material-symbols-outlined text-[20px]">close</span>
            </button>
            <h2 className="text-[22px] font-bold tracking-tight">Tin</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateStory();
            }}
            className="px-3.5 py-1.5 rounded-full bg-[#974226] hover:bg-[#b65a3c] text-xs font-bold flex items-center gap-1 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">add</span>
            Tạo tin
          </button>
        </div>

        {/* Scrollable Author List */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {/* Your Story section */}
          <div>
            <p className="px-2 text-xs font-bold uppercase tracking-wider text-white/50 mb-2">
              Tin của bạn
            </p>
            {ownGroup ? (
              <div className="flex items-center gap-3 p-2 rounded-xl bg-white/[0.04] hover:bg-white/10 transition-colors">
                <button
                  type="button"
                  onClick={() => selectAuthorGroup(ownGroupIdx)}
                  className="flex items-center gap-3 flex-1 min-w-0 text-left"
                >
                  <div className="w-12 h-12 rounded-full border-2 border-[#974226] p-0.5 shrink-0">
                    <div className="w-full h-full rounded-full overflow-hidden bg-[#8c5d3e] flex items-center justify-center text-sm font-bold">
                      {user?.avatar ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={apiAssetUrl(user.avatar) || undefined}
                          alt={myDisplayName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        myInitials
                      )}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold truncate">{myDisplayName}</p>
                    <p className="text-xs text-white/60 tabular-nums">
                      {ownGroup.stories.length} tin · {ownTotalViews} lượt xem
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCreateStory();
                  }}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
                  title="Thêm tin mới"
                >
                  <span className="material-symbols-outlined text-[18px]">add</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateStory();
                }}
                className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 transition-colors text-left"
              >
                <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-[#ffb59e] shrink-0">
                  <span className="material-symbols-outlined text-[24px]">add</span>
                </div>
                <div>
                  <p className="text-sm font-bold">Tạo tin mới</p>
                  <p className="text-xs text-white/55">
                    Chia sẻ ảnh hoặc quảng bá Drop / Đấu giá
                  </p>
                </div>
              </button>
            )}
          </div>

          {/* All Stories section */}
          <div>
            <p className="px-2 text-xs font-bold uppercase tracking-wider text-white/50 mb-2">
              Tất cả tin ({groups.length})
            </p>
            <div className="space-y-1">
              {groups.map((grp, idx) => {
                const label = grp.author.shopName || grp.author.name || "Seller";
                const initials = getInitials(label);
                const isSelected = idx === groupIndex;
                const unviewedCount = grp.stories.filter((s) => !s.viewedByMe).length;

                return (
                  <button
                    key={grp.authorId}
                    type="button"
                    onClick={() => selectAuthorGroup(idx)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors ${
                      isSelected ? "bg-white/15" : "hover:bg-white/[0.07]"
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-full p-[2px] shrink-0 border-2 ${
                        grp.hasUnviewed ? "border-[#b65a3c]" : "border-white/25"
                      }`}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-[#8c5d3e] flex items-center justify-center text-sm font-bold">
                        {grp.author.avatar ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={apiAssetUrl(grp.author.avatar) || undefined}
                            alt={label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          initials
                        )}
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-sm font-bold truncate">{label}</p>
                        {grp.author.isVerified && (
                          <span
                            className="material-symbols-outlined text-[14px] text-[#ffb59e] shrink-0"
                            style={{ fontVariationSettings: "'FILL' 1" }}
                          >
                            verified
                          </span>
                        )}
                        {grp.hasLiveAuction && (
                          <span className="px-1.5 py-0.5 rounded bg-[#c2410c] text-[9px] font-black tracking-wider shrink-0">
                            LIVE
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-white/60 mt-0.5">
                        {unviewedCount > 0 ? (
                          <span className="text-[#ffb59e] font-semibold">
                            {unviewedCount} tin mới
                          </span>
                        ) : (
                          <span>{grp.stories.length} tin</span>
                        )}
                        {" · "}
                        {formatRelativeStoryTime(grp.latestAt)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </aside>

      {/* ══ CENTER THEATER STAGE ══ */}
      <div className="flex-1 relative flex items-center justify-center px-3 py-4 md:px-10">
        {/* Top-right Close on Desktop (matches Facebook Viewer) */}
        <div className="hidden lg:flex fixed top-4 right-5 z-20 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        {/* External Left Arrow (Desktop) */}
        <button
          type="button"
          onClick={goPrev}
          disabled={groupIndex === 0 && storyIndex === 0}
          className="hidden sm:flex w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-25 disabled:cursor-not-allowed items-center justify-center mr-4 md:mr-7 transition-all shrink-0"
          aria-label="Tin trước"
        >
          <span className="material-symbols-outlined text-[26px]">chevron_left</span>
        </button>

        {/* ── 9:16 FACEBOOK STORY FRAME ── */}
        <div className="relative w-full max-w-[420px] h-[min(740px,88vh)] rounded-[16px] overflow-hidden bg-[#1e1a17] shadow-[0_24px_80px_rgba(0,0,0,0.75)] flex flex-col">
          {/* Background Scrims for readability */}
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-10 pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/40 to-transparent z-10 pointer-events-none" />

          {/* 1. Multi-segment Progress Bars */}
          <div className="absolute top-3 left-3 right-3 flex gap-1.5 z-30">
            {currentGroup.stories.map((st, idx) => {
              const widthPct =
                idx < storyIndex ? 100 : idx === storyIndex ? progress : 0;
              return (
                <div
                  key={st.id}
                  className="flex-1 h-[3px] bg-white/30 rounded-full overflow-hidden"
                >
                  <div
                    className="h-full bg-white rounded-full transition-[width] duration-75 linear"
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* 2. Header Row */}
          <div className="absolute top-6 left-3 right-3 z-30 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                navigateFromSticker(
                  `/shop?sellerId=${encodeURIComponent(currentStory.authorId)}`
                )
              }
              className="flex items-center gap-2.5 min-w-0 text-left group"
            >
              <div className="w-10 h-10 rounded-full border-2 border-white/80 overflow-hidden bg-[#8c5d3e] flex items-center justify-center text-sm font-bold shrink-0">
                {currentStory.author.avatar ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={apiAssetUrl(currentStory.author.avatar) || undefined}
                    alt={authorName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  authorInitials
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="text-[13px] font-bold text-white group-hover:underline truncate">
                    {authorName}
                  </span>
                  {currentStory.author.isVerified && (
                    <span
                      className="material-symbols-outlined text-[14px] text-[#ffb59e] shrink-0"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                    >
                      verified
                    </span>
                  )}
                  {currentStory.author.isPremium && (
                    <span className="px-1.5 py-0.5 rounded bg-[#974226] text-[9px] font-bold uppercase tracking-wider shrink-0">
                      PRO
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-white/75">
                  {formatRelativeStoryTime(currentStory.createdAt)}
                  {storySublabel ? ` · ${storySublabel}` : ""}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0 relative">
              <button
                type="button"
                onClick={() => setMobileRailOpen(true)}
                className="lg:hidden w-8 h-8 rounded-full bg-black/35 hover:bg-black/60 flex items-center justify-center"
                aria-label="Danh sách tin"
                title="Danh sách tin"
              >
                <span className="material-symbols-outlined text-[18px]">list</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                className="w-8 h-8 rounded-full bg-black/35 hover:bg-black/60 flex items-center justify-center"
                aria-label={isPaused ? "Tiếp tục" : "Tạm dừng"}
              >
                <span className="material-symbols-outlined text-[19px]">
                  {isPaused ? "play_arrow" : "pause"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="w-8 h-8 rounded-full bg-black/35 hover:bg-black/60 flex items-center justify-center"
                aria-label="Tùy chọn"
              >
                <span className="material-symbols-outlined text-[19px]">more_horiz</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="lg:hidden w-8 h-8 rounded-full bg-black/35 hover:bg-black/60 flex items-center justify-center"
                aria-label="Đóng"
              >
                <span className="material-symbols-outlined text-[19px]">close</span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-10 w-52 bg-[#2b2420] border border-white/15 rounded-xl shadow-2xl py-1.5 z-50">
                  <button
                    type="button"
                    onClick={() =>
                      navigateFromSticker(
                        `/shop?sellerId=${encodeURIComponent(currentStory.authorId)}`
                      )
                    }
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[16px]">storefront</span>
                    Xem gian hàng Shop
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        navigator.clipboard.writeText(window.location.href);
                      }
                      setMenuOpen(false);
                      showToast("Đã sao chép liên kết tin!");
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[16px]">link</span>
                    Sao chép liên kết
                  </button>
                  {currentStory.canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void openInsights();
                        }}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[16px]">visibility</span>
                        Người đã xem ({currentStory.viewsCount})
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteStory}
                        disabled={deleting}
                        className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#ffb4ab] hover:bg-white/10 flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                        {deleting ? "Đang xóa..." : "Xóa tin này"}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 3. Main Story Visual Canvas */}
          <div className="relative flex-1 w-full h-full flex items-center justify-center overflow-hidden">
            {isTextStory ? (
              <div
                className="w-full h-full flex flex-col items-center justify-center px-8 text-center"
                style={{
                  background: textTheme.gradient,
                  color: textTheme.textColor,
                }}
              >
                {currentStory.sublabel && (
                  <span className="px-3 py-1 rounded-full bg-black/20 text-[11px] font-bold uppercase tracking-widest mb-4">
                    {currentStory.sublabel}
                  </span>
                )}
                <p className="font-[family-name:var(--font-playfair)] text-2xl sm:text-[26px] font-bold leading-snug break-words max-w-[320px]">
                  {currentStory.caption}
                </p>
              </div>
            ) : mediaUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={apiAssetUrl(mediaUrl) || undefined}
                alt={currentStory.caption || authorName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#6b442d] to-[#1f1612]" />
            )}

            {/* Tap Zones (Facebook Left/Right tap to skip, hold to pause) */}
            <div
              className="absolute inset-y-20 left-0 w-[34%] z-20 cursor-pointer"
              onClick={goPrev}
              onPointerDown={() => setIsPaused(true)}
              onPointerUp={() => setIsPaused(false)}
              onPointerLeave={() => setIsPaused(false)}
            />
            <div
              className="absolute inset-y-20 right-0 w-[34%] z-20 cursor-pointer"
              onClick={goNext}
              onPointerDown={() => setIsPaused(true)}
              onPointerUp={() => setIsPaused(false)}
              onPointerLeave={() => setIsPaused(false)}
            />

            {/* Caption pill for photo stories */}
            {!isTextStory &&
              currentStory.caption &&
              currentStory.storyType === "PHOTO" && (
                <div className="absolute bottom-24 left-4 right-4 z-20 pointer-events-none flex justify-center">
                  <p className="px-4 py-2 rounded-2xl bg-black/55 backdrop-blur-md text-white text-sm font-semibold text-center shadow-lg max-w-[92%]">
                    {currentStory.caption}
                  </p>
                </div>
              )}

            {/* Interactive DROP PROMO Sticker Card */}
            {currentStory.storyType === "DROP_PROMO" && dropProduct && (
              <div className="absolute bottom-24 left-4 right-4 z-30">
                <div className="rounded-2xl bg-[#1f1916]/88 backdrop-blur-md border border-white/20 p-3.5 shadow-2xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#974226] text-white text-[10px] font-extrabold uppercase tracking-wider">
                      <span className="material-symbols-outlined text-[12px]">
                        auto_awesome
                      </span>
                      {dropProduct.availabilityStatus === "upcoming_drop"
                        ? "UPCOMING DROP"
                        : "DROP NOW"}
                    </span>
                    {dropProduct.brand && (
                      <span className="text-[11px] font-semibold text-white/75 truncate">
                        {dropProduct.brand}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {dropProduct.images?.[0] && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={apiAssetUrl(dropProduct.images[0]) || undefined}
                        alt={dropProduct.title}
                        className="w-14 h-14 rounded-xl object-cover border border-white/15 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate">
                        {currentStory.caption || dropProduct.title}
                      </p>
                      <p className="text-xs text-white/70 truncate">
                        {[dropProduct.category, dropProduct.size ? `Size ${dropProduct.size}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p className="text-base font-extrabold text-[#ffb59e] mt-0.5 tabular-nums">
                        {formatVnd(dropProduct.price)}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      navigateFromSticker(
                        currentStory.ctaHref ||
                          `/shop?sellerId=${encodeURIComponent(currentStory.authorId)}`
                      )
                    }
                    className="w-full py-2.5 px-4 rounded-xl bg-white text-[#231a11] hover:bg-[#fff1e8] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>{currentStory.ctaText || "Xem Drop & Giữ món ngay"}</span>
                    <span className="material-symbols-outlined text-[16px]">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Interactive AUCTION PROMO Sticker Card */}
            {currentStory.storyType === "AUCTION_PROMO" && auction && (
              <div className="absolute bottom-24 left-4 right-4 z-30">
                <div className="rounded-2xl bg-[#1f1916]/90 backdrop-blur-md border border-[#ffb59e]/40 p-3.5 shadow-2xl space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        isLiveAuction
                          ? "bg-[#c2410c] text-white"
                          : isAuctionEnded || isAuctionCancelled
                          ? "bg-white/15 text-white/80"
                          : "bg-white/20 text-white"
                      }`}
                    >
                      {isLiveAuction && <span className="sp-live-dot" />}
                      {isAuctionCancelled
                        ? "PHIÊN ĐÃ HỦY"
                        : isAuctionEnded
                        ? "PHIÊN ĐÃ KẾT THÚC"
                        : isLiveAuction
                        ? "ĐẤU GIÁ LIVE"
                        : "SẮP ĐẤU GIÁ"}
                    </span>
                    <span className="text-[11px] font-bold text-[#ffb59e] tabular-nums">
                      {isAuctionCancelled
                        ? "Đã hủy"
                        : isAuctionEnded
                        ? "Đã kết thúc"
                        : formatAuctionRemainingShort(auction.endTime)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {auction.product?.images?.[0] && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={apiAssetUrl(auction.product.images[0]) || undefined}
                        alt={auction.product.title}
                        className="w-14 h-14 rounded-xl object-cover border border-white/15 shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate">
                        {currentStory.caption || auction.product?.title}
                      </p>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-base font-extrabold text-[#ffb59e] tabular-nums">
                          {formatVnd(auction.currentBid || auction.startPrice)}
                        </span>
                        <span className="text-[11px] text-white/70 tabular-nums">
                          · {auction._count?.bids ?? 0} lượt trả giá
                        </span>
                      </div>
                    </div>
                  </div>

                  {isAuctionEnded || isAuctionCancelled ? (
                    <div className="w-full py-2.5 px-4 rounded-xl bg-white/12 text-white/80 text-xs font-bold flex items-center justify-center gap-1.5 border border-white/10">
                      <span className="material-symbols-outlined text-[16px]">event_busy</span>
                      <span>{isAuctionCancelled ? "Phiên đấu giá đã hủy" : "Phiên đã kết thúc"}</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        navigateFromSticker(
                          currentStory.ctaHref ||
                            `/auctions/live?id=${encodeURIComponent(auction.id)}`
                        )
                      }
                      className="w-full py-2.5 px-4 rounded-xl bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors shadow-lg"
                    >
                      <span className="material-symbols-outlined text-[16px]">gavel</span>
                      <span>{currentStory.ctaText || "Vào phòng đấu giá ngay"}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Floating Emoji Bursts */}
            {floatingBursts.map((b) => (
              <span
                key={b.id}
                className="pointer-events-none absolute bottom-24 z-40 text-2xl story-float-reaction"
                style={{
                  right: `${28 + b.offsetX}px`,
                }}
              >
                {b.emoji}
              </span>
            ))}

            {/* Toast Notification */}
            {toastText && (
              <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-black/80 text-white text-xs font-bold shadow-lg whitespace-nowrap">
                {toastText}
              </div>
            )}
          </div>

          {/* 4. Bottom Facebook Footer (Reply + Reaction Bar / Owner Views Pill) */}
          <div className="relative z-30 px-3.5 pb-3.5 pt-2 space-y-2">
            {currentStory.canManage && (
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => void openInsights()}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/50 hover:bg-black/75 border border-white/15 text-xs font-bold text-white transition-colors tabular-nums"
                >
                  <span className="material-symbols-outlined text-[15px]">
                    visibility
                  </span>
                  <span>{currentStory.viewsCount} người đã xem</span>
                  {currentStory.reactionsCount > 0 && (
                    <span className="text-[#ffb59e]">
                      · {currentStory.reactionsCount} cảm xúc
                    </span>
                  )}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <form onSubmit={handleSendReply} className="flex-1 relative">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onFocus={() => setIsInputFocused(true)}
                  onBlur={() => setIsInputFocused(false)}
                  placeholder={`Trả lời ${authorName}...`}
                  disabled={sendingReply}
                  className="w-full h-10 pl-4 pr-10 rounded-full bg-white/15 backdrop-blur-md border border-white/35 text-sm text-white placeholder:text-white/75 focus:outline-none focus:border-white focus:bg-white/25 transition-colors"
                />
                {replyText.trim() && (
                  <button
                    type="submit"
                    disabled={sendingReply}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#974226] text-white flex items-center justify-center"
                    aria-label="Gửi"
                  >
                    <span className="material-symbols-outlined text-[15px]">send</span>
                  </button>
                )}
              </form>

              <div className="flex items-center gap-1 shrink-0">
                {STORY_REACTION_EMOJIS.map((emoji) => {
                  const active = currentStory.myReaction === emoji;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => void handleReact(emoji)}
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-lg transition-transform hover:scale-125 ${
                        active
                          ? "bg-white/30 ring-2 ring-[#ffb59e] scale-110"
                          : "bg-white/10 hover:bg-white/20"
                      }`}
                      title={`Thả ${emoji}`}
                    >
                      {emoji}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 5. Owner Insights Drawer (Facebook Viewers Sheet) */}
          {insightsOpen && (
            <div className="absolute inset-x-0 bottom-0 h-[62%] bg-[#241f1c] border-t border-white/15 rounded-t-2xl z-50 flex flex-col shadow-2xl">
              <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
                <p className="text-sm font-bold">
                  Người xem & Phản hồi ({viewers.length})
                </p>
                <button
                  type="button"
                  onClick={() => setInsightsOpen(false)}
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {insightsLoading ? (
                  <p className="text-xs text-white/60">Đang tải danh sách...</p>
                ) : (
                  <>
                    {viewers.length === 0 ? (
                      <p className="text-xs text-white/60">
                        Chưa có ai xem tin này.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {viewers.map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-full bg-[#8c5d3e] overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                                {v.avatar ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={apiAssetUrl(v.avatar) || undefined}
                                    alt={v.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  getInitials(v.name)
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate">{v.name}</p>
                                <p className="text-[11px] text-white/55">
                                  {formatRelativeStoryTime(v.viewedAt)}
                                </p>
                              </div>
                            </div>
                            {v.emoji && <span className="text-base">{v.emoji}</span>}
                          </div>
                        ))}
                      </div>
                    )}

                    {replies.length > 0 && (
                      <div className="pt-3 border-t border-white/10 space-y-2.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-white/55">
                          Phản hồi tin ({replies.length})
                        </p>
                        {replies.map((r) => (
                          <div
                            key={r.id}
                            className="p-2.5 rounded-xl bg-white/[0.06] text-xs space-y-0.5"
                          >
                            <span className="font-bold text-[#ffb59e]">
                              {r.sender.name}:{" "}
                            </span>
                            <span className="text-white/90">{r.message}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* External Right Arrow (Desktop) */}
        <button
          type="button"
          onClick={goNext}
          className="hidden sm:flex w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 items-center justify-center ml-4 md:ml-7 transition-all shrink-0"
          aria-label="Tin tiếp theo"
        >
          <span className="material-symbols-outlined text-[26px]">chevron_right</span>
        </button>
      </div>

      {/* Mobile Drawer Rail */}
      {mobileRailOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 lg:hidden flex"
          onClick={() => setMobileRailOpen(false)}
        >
          <div
            className="w-72 bg-[#1e1a17] h-full p-4 overflow-y-auto space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <p className="font-bold">Tất cả tin ({groups.length})</p>
              <button type="button" onClick={() => setMobileRailOpen(false)}>
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            {groups.map((grp, idx) => {
              const label = grp.author.shopName || grp.author.name || "Seller";
              return (
                <button
                  key={grp.authorId}
                  type="button"
                  onClick={() => selectAuthorGroup(idx)}
                  className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left ${
                    idx === groupIndex ? "bg-white/15" : "hover:bg-white/10"
                  }`}
                >
                  <div className="w-9 h-9 rounded-full bg-[#8c5d3e] overflow-hidden flex items-center justify-center text-xs font-bold shrink-0">
                    {grp.author.avatar ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={apiAssetUrl(grp.author.avatar) || undefined}
                        alt={label}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      getInitials(label)
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{label}</p>
                    <p className="text-[11px] text-white/60">
                      {grp.stories.length} tin · {formatRelativeStoryTime(grp.latestAt)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
