"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiAssetUrl } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import {
  StoryAuthorGroup,
  getInitials,
  getTextTheme,
} from "./story-types";

interface StoryBarProps {
  groups: StoryAuthorGroup[];
  loading?: boolean;
  onCreateStory: () => void;
  onOpenGroup: (groupIndex: number) => void;
}

export default function StoryBar({
  groups,
  loading = false,
  onCreateStory,
  onOpenGroup,
}: StoryBarProps) {
  const { user } = useAuth();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const userDisplayName = user?.sellerShopName || user?.name || "Tài khoản";
  const userInitials = getInitials(userDisplayName);

  const updateScrollArrows = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 12);
    setCanScrollRight(
      el.scrollWidth > el.clientWidth + 4 &&
        el.scrollLeft + el.clientWidth < el.scrollWidth - 8
    );
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const t = setTimeout(updateScrollArrows, 80);
    el.addEventListener("scroll", updateScrollArrows, { passive: true });
    window.addEventListener("resize", updateScrollArrows);
    return () => {
      clearTimeout(t);
      el.removeEventListener("scroll", updateScrollArrows);
      window.removeEventListener("resize", updateScrollArrows);
    };
  }, [groups.length, loading, updateScrollArrows]);

  const scrollByDirection = (dir: "left" | "right") => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = Math.max(260, el.clientWidth * 0.72);
    el.scrollBy({
      left: dir === "left" ? -amount : amount,
      behavior: "smooth",
    });
    setTimeout(updateScrollArrows, 320);
  };

  return (
    <section className="sp-stories-bar" aria-label="Stories">
      <div className="flex items-center justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2 text-xs text-[#55433d]">
          <span className="font-semibold text-[#231a11]">Stories &amp; Drops 24h</span>
          {groups.length > 0 && (
            <span className="tabular-nums rounded-full bg-[#f2dfd1]/80 px-2 py-0.5 text-[11px] font-semibold text-[#55433d]">
              {groups.length} shop
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onCreateStory}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#974226] hover:text-[#7a3320] transition-colors"
        >
          <span className="material-symbols-outlined text-[15px]">add_circle</span>
          <span>Đăng Story</span>
        </button>
      </div>

      <div className="sp-stories-wrapper">
        {canScrollLeft && (
          <button
            type="button"
            onClick={() => scrollByDirection("left")}
            className="sp-stories-nav-btn prev"
            aria-label="Story trước"
          >
            <span className="material-symbols-outlined">chevron_left</span>
          </button>
        )}

        <div className="sp-stories-scroll" ref={scrollRef}>
          {/* 1. Editorial Create Story Card */}
          <div
            role="button"
            tabIndex={0}
            className="sp-story-create-card"
            onClick={onCreateStory}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onCreateStory();
              }
            }}
            title="Tạo tin mới (Ảnh, Tin chữ, Quảng bá Drop / Đấu giá)"
          >
            <div className="sp-create-media flex items-center justify-center">
              {user?.avatar ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={apiAssetUrl(user.avatar) || undefined}
                  alt={userDisplayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5">
                  <div className="w-11 h-11 rounded-full bg-white/90 border border-[#dbc1b9] shadow-xs flex items-center justify-center text-[#974226] font-bold text-sm">
                    {userInitials}
                  </div>
                  <span className="text-[10px] font-semibold text-[#7a3320]/80">Lookbook</span>
                </div>
              )}
            </div>
            <div className="sp-create-plus-badge">
              <span className="material-symbols-outlined">add</span>
            </div>
            <div className="sp-create-footer">
              <span>Tạo tin mới</span>
            </div>
          </div>

          {/* 2. Loading skeleton cards */}
          {loading && groups.length === 0 && (
            <>
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="sp-story animate-pulse bg-[#ece4dc] border-[#e6ded5]"
                />
              ))}
            </>
          )}

          {/* 3. Author-Grouped Facebook Story Cards */}
          {groups.map((group, idx) => {
            const previewStory =
              group.stories.find((s) => !s.viewedByMe) ||
              group.stories[group.stories.length - 1];
            const authorLabel =
              group.author.shopName || group.author.name || "Seller";
            const authorInitials = getInitials(authorLabel);
            const previewImg =
              previewStory.mediaUrl ||
              previewStory.product?.images?.[0] ||
              previewStory.auction?.product?.images?.[0] ||
              null;
            const isTextCard = previewStory.storyType === "TEXT" && !previewImg;
            const textTheme = getTextTheme(previewStory.backgroundStyle);
            const hasMultiple = group.stories.length > 1;
            const isDrop = previewStory.storyType === "DROP_PROMO";
            const isAuction = previewStory.storyType === "AUCTION_PROMO";

            return (
              <div
                key={group.authorId}
                role="button"
                tabIndex={0}
                className="sp-story"
                onClick={() => onOpenGroup(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onOpenGroup(idx);
                  }
                }}
                title={`Xem tin của ${authorLabel}`}
              >
                {/* Background visual */}
                {previewImg ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={apiAssetUrl(previewImg) || undefined}
                    alt={previewStory.caption || authorLabel}
                    className="w-full h-full object-cover absolute inset-0"
                  />
                ) : isTextCard ? (
                  <div
                    className="absolute inset-0 flex items-center justify-center p-2.5 text-center"
                    style={{
                      background: textTheme.gradient,
                      color: textTheme.textColor,
                    }}
                  >
                    <p className="text-[11px] font-bold leading-snug line-clamp-4">
                      {previewStory.caption}
                    </p>
                  </div>
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#8c5d3e] to-[#2d211b]" />
                )}

                {/* Subtle top segmented bar preview when author has multiple stories */}
                {hasMultiple && (
                  <div className="absolute top-1.5 left-2 right-2 z-20 flex gap-0.5">
                    {group.stories.slice(0, 5).map((st) => (
                      <span
                        key={st.id}
                        className={`h-[2px] flex-1 rounded-full ${
                          st.viewedByMe ? "bg-white/40" : "bg-white"
                        }`}
                      />
                    ))}
                  </div>
                )}

                {/* Top-left FB Avatar with Unviewed vs Viewed Status Ring */}
                <div
                  className={`sp-story-avatar ${
                    group.hasUnviewed
                      ? "!border-[#974226] ring-2 ring-white/90"
                      : "!border-[#b9afa6]"
                  }`}
                  style={{ top: hasMultiple ? 11 : 8 }}
                >
                  {group.author.avatar ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={apiAssetUrl(group.author.avatar) || undefined}
                      alt={authorLabel}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center bg-[#8c5d3e] text-white text-[11px] font-bold">
                      {authorInitials}
                    </span>
                  )}
                </div>

                {/* Top-right Promo / Live / Count Tag */}
                {group.hasLiveAuction ? (
                  <div className="sp-story-live" style={{ top: hasMultiple ? 11 : 8 }}>
                    <span className="sp-live-dot" />
                    LIVE
                  </div>
                ) : isAuction ? (
                  <div
                    className="absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded bg-[#231a11]/80 text-white text-[8.5px] font-extrabold tracking-wider"
                    style={{ top: hasMultiple ? 11 : 8 }}
                  >
                    ĐẤU GIÁ
                  </div>
                ) : isDrop ? (
                  <div
                    className="absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded bg-[#974226]/90 text-white text-[8.5px] font-extrabold tracking-wider"
                    style={{ top: hasMultiple ? 11 : 8 }}
                  >
                    DROP
                  </div>
                ) : hasMultiple ? (
                  <div
                    className="absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded-full bg-black/55 text-white text-[9px] font-bold tabular-nums"
                    style={{ top: 11 }}
                  >
                    {group.stories.length}
                  </div>
                ) : null}

                <div className="sp-story-overlay" />

                <div className="sp-story-bottom">
                  {previewStory.sublabel && (
                    <span className="sp-story-sublabel truncate">
                      {previewStory.sublabel}
                    </span>
                  )}
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="sp-story-name truncate">{authorLabel}</span>
                    {group.author.isVerified && (
                      <span
                        className="material-symbols-outlined text-[12px] text-[#ffb59e] shrink-0"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                      >
                        verified
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {canScrollRight && (
          <button
            type="button"
            onClick={() => scrollByDirection("right")}
            className="sp-stories-nav-btn next"
            aria-label="Story tiếp theo"
          >
            <span className="material-symbols-outlined">chevron_right</span>
          </button>
        )}
      </div>
    </section>
  );
}
