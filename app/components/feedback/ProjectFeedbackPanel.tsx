"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { feedbackApi, type PlatformFeedback } from "@/app/lib/api";

const STATUS_BADGE: Record<PlatformFeedback["status"], { label: string; className: string }> = {
  NEW: { label: "Đã gửi Admin", className: "bg-[#feeadc] text-[#974226]" },
  REVIEWED: { label: "Admin đã xem", className: "bg-[#ede1d2] text-[#55433d]" },
  FEATURED: { label: "Nổi bật trên Slide", className: "bg-[#e6efd2] text-[#3d4a22]" },
};

const QUICK_SUGGESTIONS = [
  "Giữ hàng 60 phút rất tiện, không sợ mất món đột ngột",
  "Kho SL = 1 chống bán trùng đơn cực kỳ nhàn cho shop",
  "Đấu giá công khai minh bạch, tự tạo đơn cho người thắng",
  "Tách bạch 95% tiền hàng và 5% phí sàn rõ ràng, dễ đối soát",
];

export default function ProjectFeedbackPanel() {
  const { user } = useAuth();
  const isSeller = user?.role === "SELLER" || Boolean(user?.sellerShopName);

  const [rating, setRating] = useState(5);
  const [authorLabel, setAuthorLabel] = useState(
    isSeller ? `Chủ shop ${user?.sellerShopName || user?.name || ""}` : ""
  );
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [history, setHistory] = useState<PlatformFeedback[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    feedbackApi
      .mine()
      .then((res) => setHistory(res.data || []))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (comment.trim().length < 10) {
      setMessage({ type: "err", text: "Vui lòng nhập nhận xét ít nhất 10 ký tự." });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      const res = await feedbackApi.submit({
        rating,
        comment: comment.trim(),
        authorLabel: authorLabel.trim() || undefined,
      });
      setHistory((prev) => [res.data, ...prev]);
      setComment("");
      setMessage({
        type: "ok",
        text: "Đánh giá của bạn đã được gửi thẳng vào mục Đánh giá dự án trên thanh Admin Sidebar!",
      });
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể gửi đánh giá lúc này.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-[#dbc1b9]/40 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#fff1e8] text-[#974226] text-[11px] font-bold uppercase tracking-wider">
              <span className="material-symbols-outlined text-[15px]">reviews</span>
              {isSeller ? "Góc Chủ Shop đánh giá REWORE" : "Góc Người Mua đánh giá REWORE"}
            </span>
            <h2
              className="text-2xl font-bold text-[#231a11] mt-2"
              style={{ fontFamily: "'Playfair Display', serif" }}
            >
              Gửi đánh giá &amp; góp ý cho dự án REWORE
            </h2>
            <p className="text-sm text-[#655d52] mt-1">
              Mọi phản hồi của {isSeller ? "Chủ shop" : "Người mua"} được chuyển trực tiếp vào thanh Admin để nhóm phát triển tổng hợp &amp; nâng cấp sàn.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#55433d] mb-2">
              Mức độ hài lòng (1–5 sao)
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-1 transition-transform hover:scale-110"
                  aria-label={`${star} sao`}
                >
                  <span
                    className={`material-symbols-outlined text-[28px] ${
                      star <= rating ? "text-[#974226]" : "text-[#dbc1b9]"
                    }`}
                    style={star <= rating ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  >
                    star
                  </span>
                </button>
              ))}
              <span className="ml-2 text-sm font-bold text-[#231a11]">{rating}/5 sao</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#55433d] mb-1.5">
              {isSeller ? "Thông tin hiển thị của Shop (tuỳ chọn)" : "Khu vực / Vai trò (ví dụ: Sinh viên FPTU · TP.HCM)"}
            </label>
            <input
              type="text"
              value={authorLabel}
              onChange={(e) => setAuthorLabel(e.target.value)}
              placeholder={isSeller ? "Ví dụ: Chủ shop 2hand · Gói Premium" : "Ví dụ: Sinh viên · Bình Thạnh, TP.HCM"}
              className="w-full rounded-xl border border-[#dbc1b9]/60 bg-[#fff8f5] px-4 py-2.5 text-sm text-[#231a11] focus:outline-none focus:border-[#974226]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#55433d] mb-1.5">
              Trải nghiệm thực tế của bạn với REWORE
            </label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isSeller
                  ? "Chia sẻ cảm nhận về kho SL=1, giữ hàng 60 phút chống bom đơn, đấu giá hoặc đối soát 95%/5%..."
                  : "Chia sẻ cảm nhận về lướt Feed, giữ hàng 1 chạm, đấu giá công khai hoặc uy tín shop..."
              }
              className="w-full rounded-xl border border-[#dbc1b9]/60 bg-[#fff8f5] px-4 py-3 text-sm text-[#231a11] focus:outline-none focus:border-[#974226]"
            />
            <div className="flex flex-wrap gap-2 mt-2">
              {QUICK_SUGGESTIONS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setComment((prev) => (prev ? `${prev.trim()} ${item}.` : `${item}.`))}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-[#f8efe6] hover:bg-[#feeadc] text-[#55433d] transition-colors"
                >
                  + {item}
                </button>
              ))}
            </div>
          </div>

          {message && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-medium ${
                message.type === "ok"
                  ? "bg-[#e6efd2] text-[#3d4a22]"
                  : "bg-[#ffdad6] text-[#93000a]"
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-[#974226] hover:bg-[#b65a3c] disabled:opacity-60 text-white text-sm font-bold px-5 py-2.5 shadow-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">send</span>
            {submitting ? "Đang gửi tới Admin..." : "Gửi đánh giá về Admin"}
          </button>
        </form>
      </div>

      <div className="bg-white rounded-2xl border border-[#dbc1b9]/40 p-6 shadow-sm space-y-4">
        <h3 className="text-base font-bold text-[#231a11]">Đánh giá bạn đã gửi</h3>
        {loading ? (
          <p className="text-sm text-[#88726c]">Đang tải lịch sử đánh giá...</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-[#88726c]">Bạn chưa gửi đánh giá nào cho dự án REWORE.</p>
        ) : (
          <div className="space-y-3">
            {history.map((item) => {
              const badge = STATUS_BADGE[item.status];
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#ede1d2] bg-[#fff8f5]/70 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#231a11]">{item.authorName}</span>
                      <span className="text-xs text-[#974226] font-bold">
                        {"★".repeat(item.rating)}
                      </span>
                    </div>
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-sm text-[#55433d] leading-relaxed">&ldquo;{item.comment}&rdquo;</p>
                  {item.adminNote && (
                    <p className="text-xs text-[#3d4a22] bg-[#e6efd2]/60 rounded-lg px-3 py-1.5">
                      Phản hồi Admin: {item.adminNote}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
