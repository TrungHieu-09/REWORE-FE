"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminShell } from "../../components/admin/AdminShell";
import { EmptyState, LoadingSkeleton } from "../../components/admin/AdminStates";
import { DetailDrawer } from "../../components/admin/DetailDrawer";
import { PillButton } from "../../components/admin/PillButton";
import {
  adminApi,
  type PlatformFeedback,
  type PlatformFeedbackStatus,
  type PlatformFeedbackSummary,
} from "../../lib/api";
import { formatShortDate, initials } from "../_utils";

type AuthorFilter = "ALL" | "BUYER" | "SELLER";
type StatusFilter = "ALL" | PlatformFeedbackStatus;

const STATUS_STYLE: Record<PlatformFeedbackStatus, { label: string; className: string }> = {
  NEW: { label: "Mới nhận", className: "bg-[#feeadc] text-[#974226]" },
  REVIEWED: { label: "Đã xem", className: "bg-[#ede1d2] text-[#55433d]" },
  FEATURED: { label: "Nổi bật trên Slide", className: "bg-[#e6efd2] text-[#3d4a22]" },
};

function renderStars(count: number) {
  return "★".repeat(Math.max(1, Math.min(5, count))) + "☆".repeat(Math.max(0, 5 - count));
}

export default function AdminFeedbackPage() {
  const [items, setItems] = useState<PlatformFeedback[]>([]);
  const [summary, setSummary] = useState<PlatformFeedbackSummary>({
    total: 0,
    buyerCount: 0,
    sellerCount: 0,
    newCount: 0,
    reviewedCount: 0,
    featuredCount: 0,
    averageRating: 0,
  });
  const [pendingSellers, setPendingSellers] = useState(0);
  const [openReports, setOpenReports] = useState(0);

  const [authorFilter, setAuthorFilter] = useState<AuthorFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<PlatformFeedback | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [busyId, setBusyId] = useState("");
  const [copiedSlideText, setCopiedSlideText] = useState(false);
  const [message, setMessage] = useState("");

  const loadData = useCallback(async () => {
    const [fbRes, sellersRes, reportsRes] = await Promise.allSettled([
      adminApi.feedback({ limit: 100 }),
      adminApi.sellerApplications({ status: "PENDING", limit: 1 }),
      adminApi.reports({ status: "OPEN", limit: 1 }),
    ]);

    if (fbRes.status === "fulfilled") {
      setItems(fbRes.value.data);
      setSummary(fbRes.value.summary);
    } else {
      setItems([]);
      setMessage("Chưa tải được dữ liệu đánh giá dự án từ Admin API.");
    }

    if (sellersRes.status === "fulfilled") {
      setPendingSellers(sellersRes.value.meta.total);
    }
    if (reportsRes.status === "fulfilled") {
      setOpenReports(reportsRes.value.meta.total);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      adminApi.feedback({ limit: 100 }),
      adminApi.sellerApplications({ status: "PENDING", limit: 1 }),
      adminApi.reports({ status: "OPEN", limit: 1 }),
    ]).then(([fbRes, sellersRes, reportsRes]) => {
      if (cancelled) return;
      if (fbRes.status === "fulfilled") {
        setItems(fbRes.value.data);
        setSummary(fbRes.value.summary);
      } else {
        setItems([]);
        setMessage("Chưa tải được dữ liệu đánh giá dự án từ Admin API.");
      }
      if (sellersRes.status === "fulfilled") {
        setPendingSellers(sellersRes.value.meta.total);
      }
      if (reportsRes.status === "fulfilled") {
        setOpenReports(reportsRes.value.meta.total);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (authorFilter !== "ALL" && item.authorType !== authorFilter) return false;
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (q) {
        const hay = `${item.authorName} ${item.authorLabel ?? ""} ${item.shopName ?? ""} ${item.comment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [authorFilter, items, search, statusFilter]);

  const buyerItems = useMemo(() => filtered.filter((x) => x.authorType === "BUYER"), [filtered]);
  const sellerItems = useMemo(() => filtered.filter((x) => x.authorType === "SELLER"), [filtered]);

  const updateItem = async (
    item: PlatformFeedback,
    payload: { status?: PlatformFeedbackStatus; isPinned?: boolean; adminNote?: string | null }
  ) => {
    setBusyId(item.id);
    setMessage("");
    try {
      const res = await adminApi.updateFeedback(item.id, payload);
      setItems((prev) => prev.map((row) => (row.id === item.id ? res.data : row)));
      if (selected?.id === item.id) {
        setSelected(res.data);
      }
      await loadData();
      setMessage("Đã cập nhật trạng thái đánh giá.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Không thể cập nhật đánh giá.");
    } finally {
      setBusyId("");
    }
  };

  const deleteItem = async (item: PlatformFeedback) => {
    setBusyId(item.id);
    setMessage("");
    try {
      await adminApi.deleteFeedback(item.id);
      if (selected?.id === item.id) setSelected(null);
      await loadData();
      setMessage("Đã xoá đánh giá.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Không thể xoá đánh giá.");
    } finally {
      setBusyId("");
    }
  };

  const handleCopySlide = () => {
    const buyersText = items
      .filter((x) => x.authorType === "BUYER")
      .map((x, idx) => `${idx + 1}. ${x.authorName} (${x.authorLabel || "Người mua"}): "${x.comment}" [${x.rating}/5★]`)
      .join("\n");
    const sellersText = items
      .filter((x) => x.authorType === "SELLER")
      .map((x, idx) => `${idx + 1}. ${x.authorName}: "${x.comment}" [${x.rating}/5★]`)
      .join("\n");

    const text = [
      `TIẾNG NÓI NGƯỜI DÙNG & CHỦ SHOP — DỰ ÁN REWORE`,
      `Điểm hài lòng: ${summary.averageRating.toFixed(1)} / 5 (Dựa trên ${summary.total} phản hồi xác thực: ${summary.buyerCount} Người mua · ${summary.sellerCount} Chủ shop)`,
      ``,
      `Nhóm người mua (Buyers):`,
      buyersText,
      ``,
      `Nhóm chủ shop (Sellers):`,
      sellersText,
    ].join("\n");

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedSlideText(true);
      window.setTimeout(() => setCopiedSlideText(false), 2000);
    }
  };

  const renderFeedbackCard = (item: PlatformFeedback) => {
    const statusBadge = STATUS_STYLE[item.status];
    const isBuyer = item.authorType === "BUYER";

    return (
      <article
        key={item.id}
        onClick={() => {
          setSelected(item);
          setNoteDraft(item.adminNote || "");
        }}
        className="admin-panel p-5 space-y-3 cursor-pointer hover:border-[#974226]/50 transition-all"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                isBuyer ? "bg-[#f2dfd1] text-[#974226]" : "bg-[#e6efd2] text-[#3d4a22]"
              }`}
            >
              {initials(item.shopName || item.authorName)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-[#231a11] truncate">{item.authorName}</h3>
                {item.isPinned && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#231a11] text-white">
                    <span className="material-symbols-outlined text-[12px]">push_pin</span>
                    Ghim
                  </span>
                )}
              </div>
              <p className="text-xs text-[#786a60] truncate">
                {item.authorLabel || (isBuyer ? "Khách mua 2hand" : item.shopName || "Chủ shop REWORE")} ·{" "}
                {formatShortDate(item.createdAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${statusBadge.className}`}>
              {statusBadge.label}
            </span>
            <span className="text-xs font-bold text-[#974226] tracking-wider" title={`${item.rating}/5 sao`}>
              {renderStars(item.rating)}
            </span>
          </div>
        </div>

        <p className="text-sm text-[#3c3027] leading-relaxed bg-[#fff8f5] rounded-xl p-3.5 border border-[#f2dfd1]">
          &ldquo;{item.comment}&rdquo;
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
          <div className="flex flex-wrap items-center gap-2">
            {item.status === "NEW" && (
              <PillButton
                tone="muted"
                disabled={busyId === item.id}
                onClick={() => void updateItem(item, { status: "REVIEWED" })}
              >
                Đánh dấu đã xem
              </PillButton>
            )}
            <PillButton
              tone={item.isPinned ? "dark" : "accent"}
              disabled={busyId === item.id}
              onClick={() =>
                void updateItem(item, {
                  isPinned: !item.isPinned,
                  status: !item.isPinned ? "FEATURED" : "REVIEWED",
                })
              }
            >
              {item.isPinned ? "Bỏ ghim nổi bật" : "Ghim lên Slide"}
            </PillButton>
          </div>
          {item.user?.email && (
            <span className="text-[11px] text-[#88726c]">{item.user.email}</span>
          )}
        </div>
      </article>
    );
  };

  return (
    <AdminShell
      pendingSellers={pendingSellers}
      openReports={openReports}
      newFeedback={summary.newCount ?? 0}
    >
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Đánh giá dự án từ Người dùng &amp; Shop</h1>
          <p className="admin-page-sub">
            Tổng hợp phản hồi thực tế của Người mua (Buyers) và Chủ shop (Sellers) gửi thẳng về Admin.
          </p>
          {message && (
            <p className="text-xs font-semibold text-[#974226] mt-1">{message}</p>
          )}
        </div>
        <button type="button" onClick={handleCopySlide} className="admin-pill admin-pill-dark">
          <span className="material-symbols-outlined text-[16px]">
            {copiedSlideText ? "check" : "content_copy"}
          </span>
          {copiedSlideText ? "Đã chép cho Slide" : "Chép tổng hợp Slide"}
        </button>
      </header>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="space-y-6">
          {/* KPI Summary Row */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="admin-panel p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#786a60]">
                <span className="material-symbols-outlined text-[18px] text-[#974226]">star</span>
                Điểm hài lòng (Slide)
              </div>
              <div className="text-3xl font-bold text-[#231a11] mt-2">
                {summary.averageRating.toFixed(1)} <span className="text-lg font-medium text-[#786a60]">/ 5</span>
              </div>
              <div className="text-xs text-[#655d52] mt-1">
                Dựa trên {summary.total} phản hồi xác thực
              </div>
            </div>

            <div className="admin-panel p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#786a60]">
                <span className="material-symbols-outlined text-[18px] text-[#974226]">person</span>
                Nhóm người mua (Buyers)
              </div>
              <div className="text-3xl font-bold text-[#231a11] mt-2">{summary.buyerCount}</div>
              <div className="text-xs text-[#655d52] mt-1">Khách săn đồ 2hand · Đấu giá · Giữ hàng</div>
            </div>

            <div className="admin-panel p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#786a60]">
                <span className="material-symbols-outlined text-[18px] text-[#3d4a22]">storefront</span>
                Nhóm chủ shop (Sellers)
              </div>
              <div className="text-3xl font-bold text-[#231a11] mt-2">{summary.sellerCount}</div>
              <div className="text-xs text-[#655d52] mt-1">Vận hành kho SL=1 · Uy tín · Premium 75k</div>
            </div>

            <div className="admin-panel p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#786a60]">
                <span className="material-symbols-outlined text-[18px] text-[#974226]">mark_chat_unread</span>
                Mới nhận / Ghim nổi bật
              </div>
              <div className="text-3xl font-bold text-[#231a11] mt-2">
                {summary.newCount ?? 0}{" "}
                <span className="text-sm font-semibold text-[#3d4a22]">
                  · {summary.featuredCount ?? 0} nổi bật
                </span>
              </div>
              <div className="text-xs text-[#655d52] mt-1">Tự động cập nhật khi có đánh giá mới</div>
            </div>
          </section>

          {/* Filters */}
          <div className="admin-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {([
                { key: "ALL", label: `Tất cả (${summary.total})` },
                { key: "BUYER", label: `Người mua (${summary.buyerCount})` },
                { key: "SELLER", label: `Chủ shop (${summary.sellerCount})` },
              ] as const).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setAuthorFilter(t.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    authorFilter === t.key
                      ? "bg-[#974226] text-white"
                      : "bg-[#f4ece3] text-[#55433d] hover:bg-[#eadfd3]"
                  }`}
                >
                  {t.label}
                </button>
              ))}

              <span className="h-4 w-px bg-[#dbc1b9] mx-1 hidden sm:inline-block" />

              {([
                { key: "ALL", label: "Mọi trạng thái" },
                { key: "NEW", label: "Mới nhận" },
                { key: "FEATURED", label: "Nổi bật" },
                { key: "REVIEWED", label: "Đã xem" },
              ] as const).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setStatusFilter(s.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    statusFilter === s.key
                      ? "bg-[#231a11] text-white"
                      : "bg-white border border-[#dbc1b9] text-[#55433d]"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên người dùng, shop hoặc nội dung..."
              className="rounded-xl border border-[#dbc1b9] bg-[#fff8f5] px-3.5 py-2 text-xs text-[#231a11] w-full sm:w-72 focus:outline-none focus:border-[#974226]"
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon="reviews"
              title="Chưa có đánh giá khớp bộ lọc"
              desc="Thử chuyển bộ lọc hoặc chờ người dùng / chủ shop gửi phản hồi mới."
            />
          ) : (
            <div className="space-y-6">
              {buyerItems.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#974226]">
                      Nhóm người mua (Buyers) · {buyerItems.length}
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {buyerItems.map(renderFeedbackCard)}
                  </div>
                </section>
              )}

              {sellerItems.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-[#3d4a22]">
                      Nhóm chủ shop (Sellers) · {sellerItems.length}
                    </h2>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {sellerItems.map(renderFeedbackCard)}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      <DetailDrawer
        open={Boolean(selected)}
        title={selected ? selected.authorName : ""}
        subtitle={
          selected
            ? `${selected.authorType === "BUYER" ? "Người mua (Buyer)" : "Chủ shop (Seller)"} · ${selected.rating}/5 sao`
            : ""
        }
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#fff8f5] p-4 border border-[#f2dfd1] space-y-2">
              <div className="text-sm font-bold text-[#974226]">{renderStars(selected.rating)} ({selected.rating}/5)</div>
              <p className="text-sm text-[#231a11] leading-relaxed">&ldquo;{selected.comment}&rdquo;</p>
            </div>
            <dl className="admin-detail-list">
              <div>
                <dt>Phân nhóm</dt>
                <dd>{selected.authorType === "BUYER" ? "Người mua (Buyer)" : "Chủ shop (Seller)"}</dd>
              </div>
              <div>
                <dt>Nhãn hiển thị</dt>
                <dd>{selected.authorLabel || "—"}</dd>
              </div>
              {selected.shopName && (
                <div>
                  <dt>Shop</dt>
                  <dd>{selected.shopName}</dd>
                </div>
              )}
              <div>
                <dt>Tài khoản</dt>
                <dd>{selected.user?.email || "Ẩn danh / Đã gỡ"}</dd>
              </div>
              <div>
                <dt>Thời gian gửi</dt>
                <dd>{formatShortDate(selected.createdAt)}</dd>
              </div>
            </dl>
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#55433d]">
                Ghi chú phản hồi của Admin (hiển thị lại cho người gửi)
              </label>
              <textarea
                rows={3}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Ví dụ: Cảm ơn bạn đã góp ý, team đã ghi nhận..."
                className="w-full rounded-xl border border-[#dbc1b9] bg-[#fff8f5] p-3 text-sm text-[#231a11]"
              />
              <div className="flex flex-wrap gap-2 pt-2">
                <PillButton
                  tone="dark"
                  disabled={busyId === selected.id}
                  onClick={() => void updateItem(selected, { adminNote: noteDraft.trim() || null })}
                >
                  Lưu ghi chú Admin
                </PillButton>
                <PillButton
                  tone="muted"
                  disabled={busyId === selected.id}
                  onClick={() => void updateItem(selected, { status: "REVIEWED", adminNote: noteDraft || null })}
                >
                  Đánh dấu đã xem
                </PillButton>
                <PillButton
                  tone="accent"
                  disabled={busyId === selected.id}
                  onClick={() =>
                    void updateItem(selected, {
                      isPinned: !selected.isPinned,
                      status: !selected.isPinned ? "FEATURED" : "REVIEWED",
                      adminNote: noteDraft || null,
                    })
                  }
                >
                  {selected.isPinned ? "Bỏ ghim nổi bật" : "Ghim nổi bật"}
                </PillButton>
                <PillButton
                  tone="red"
                  disabled={busyId === selected.id}
                  onClick={() => void deleteItem(selected)}
                >
                  Xoá đánh giá
                </PillButton>
              </div>
            </div>
          </div>
        )}
      </DetailDrawer>
    </AdminShell>
  );
}
