"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "../../context/AuthContext";
import {
  ApiError,
  apiAssetUrl,
  conversationsApi,
  type ChatMessage,
  type ConversationDetail,
  type ConversationSummary,
} from "../../lib/api";
import { notifySellerDataChanged, useSellerSync } from "../../lib/seller-sync";

const LIST_POLL_MS = 10_000;
const CHAT_POLL_MS = 4_000;

const formatVnd = (amount: number) =>
  new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);

const formatTime = (value: string) => {
  const date = new Date(value);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
};

const AVAILABILITY_LABEL: Record<string, string> = {
  available: "Còn hàng",
  held: "Đang được giữ",
  sold: "Đã bán",
  upcoming_drop: "Sắp mở bán",
};

type RoleFilter = "all" | "seller" | "buyer";

interface MessagingWorkspaceProps {
  variant: "storefront" | "seller" | "admin";
  basePath: "/messages" | "/seller/messages" | "/admin/messages";
  defaultFilter?: RoleFilter;
}

function Avatar({ name, avatar, size = 40 }: { name: string; avatar: string | null; size?: number }) {
  const src = avatar ? apiAssetUrl(avatar) : "";
  return (
    <div
      className="relative rounded-full bg-[#f2dfd1] text-[#974226] font-bold flex items-center justify-center overflow-hidden shrink-0"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {src ? (
        <Image src={src} alt={name} fill className="object-cover" sizes={`${size}px`} />
      ) : (
        (name[0] ?? "?").toUpperCase()
      )}
    </div>
  );
}

/** Shared bidirectional messaging inbox linking User (buyer) and Seller (owner/staff). */
export default function MessagingWorkspace({
  variant,
  basePath,
  defaultFilter = "all",
}: MessagingWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isLoggedIn } = useAuth();

  const activeId = searchParams.get("c");
  const isSellerAccount = Boolean(
    user &&
      ((user.role === "SELLER" && (user.sellerStatus ?? "APPROVED") === "APPROVED") ||
        user.sellerStaffAccess?.sellerId)
  );

  const [roleFilter, setRoleFilter] = useState<RoleFilter>(defaultFilter);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [loadedThread, setLoadedThread] = useState<{
    id: string;
    detail: ConversationDetail["conversation"] | null;
    messages: ChatMessage[];
    error: string;
  } | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTimeRef = useRef<string | undefined>(undefined);

  const loadList = useCallback(() => {
    if (!isLoggedIn) return;
    conversationsApi
      .list()
      .then((res) => setConversations(res.data))
      .catch(() => undefined)
      .finally(() => setListLoading(false));
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;
    const t = window.setTimeout(loadList, 0);
    const timer = window.setInterval(loadList, LIST_POLL_MS);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(timer);
    };
  }, [isLoggedIn, loadList]);

  useSellerSync(loadList, isLoggedIn);

  useEffect(() => {
    if (!isLoggedIn || !activeId) return;

    let cancelled = false;
    lastTimeRef.current = undefined;

    const fetchNew = async (initial: boolean) => {
      try {
        const res = await conversationsApi.messages(activeId, lastTimeRef.current);
        if (cancelled) return;
        const incoming = res.data.messages;
        if (incoming.length > 0) {
          lastTimeRef.current = incoming[incoming.length - 1].createdAt;
        }
        setLoadedThread((prev) => {
          const prevMessages = prev?.id === activeId ? prev.messages : [];
          const known = new Set(prevMessages.map((m) => m.id));
          return {
            id: activeId,
            detail: res.data.conversation,
            messages: initial
              ? incoming
              : [...prevMessages, ...incoming.filter((m) => !known.has(m.id))],
            error: "",
          };
        });
        if (initial || incoming.length > 0) {
          loadList();
          notifySellerDataChanged();
        }
      } catch (err) {
        if (!cancelled && initial) {
          setLoadedThread({
            id: activeId,
            detail: null,
            messages: [],
            error: err instanceof ApiError ? err.message : "Không mở được cuộc trò chuyện.",
          });
        }
      }
    };

    void fetchNew(true);
    const timer = window.setInterval(() => void fetchNew(false), CHAT_POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeId, isLoggedIn, loadList]);

  const currentThread = activeId && loadedThread?.id === activeId ? loadedThread : null;
  const detail = currentThread?.detail ?? null;
  const messages = useMemo(() => currentThread?.messages ?? [], [currentThread]);
  const chatLoading = Boolean(activeId && loadedThread?.id !== activeId);
  const error = sendError || currentThread?.error || "";

  // If seller opens a thread started from buyer side (or vice-versa), auto-reveal matching filter tab.
  const effectiveFilter = useMemo<RoleFilter>(() => {
    if (!activeId) return roleFilter;
    const activeSummary = conversations.find((c) => c.id === activeId);
    if (activeSummary && roleFilter !== "all" && activeSummary.role !== roleFilter) {
      return "all";
    }
    return roleFilter;
  }, [activeId, conversations, roleFilter]);

  const sellerCount = useMemo(
    () => conversations.filter((c) => c.role === "seller").length,
    [conversations]
  );
  const buyerCount = useMemo(
    () => conversations.filter((c) => c.role === "buyer").length,
    [conversations]
  );
  const showRoleTabs =
    variant !== "admin" && (isSellerAccount || (sellerCount > 0 && buyerCount > 0));

  const visibleConversations = useMemo(() => {
    if (effectiveFilter === "all") return conversations;
    return conversations.filter((c) => c.role === effectiveFilter);
  }, [conversations, effectiveFilter]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, activeId]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || sending) return;

    setSending(true);
    setSendError("");
    try {
      const res = await conversationsApi.send(activeId, body);
      setDraft("");
      lastTimeRef.current = res.data.createdAt;
      setLoadedThread((prev) => {
        if (!prev || prev.id !== activeId) return prev;
        if (prev.messages.some((m) => m.id === res.data.id)) return prev;
        return { ...prev, messages: [...prev.messages, res.data] };
      });
      loadList();
      notifySellerDataChanged();
    } catch (err) {
      setSendError(err instanceof ApiError ? err.message : "Không gửi được tin nhắn.");
    } finally {
      setSending(false);
    }
  };

  const select = (id: string) => {
    setSendError("");
    router.push(`${basePath}?c=${id}`);
  };

  const product = detail?.product ?? null;
  const productImage = product?.images?.[0] ? apiAssetUrl(product.images[0]) : "";
  const containerHeightClass =
    variant === "seller" ? "h-[calc(100vh-9.5rem)] min-h-[540px]" : "h-[calc(100vh-8rem)] min-h-[480px]";

  const emptyHint =
    variant === "admin"
      ? "Chưa có tin nhắn nào giữa Admin và Seller. Khi Shop báo cáo chuyển khoản nâng cấp gói Premium, thông báo sẽ tự động hiện tại đây."
      : variant === "seller" || effectiveFilter === "seller" || isSellerAccount
      ? "Chưa có tin nhắn nào giữa shop và khách hàng. Khi người mua bấm \"Nhắn tin cho shop\" trên sản phẩm hay đơn hàng (hoặc khi bạn nhắn cho khách từ Quản lý đơn hàng), cuộc trò chuyện sẽ hiện tại đây."
      : "Chưa có cuộc trò chuyện nào. Mở một sản phẩm và bấm \"Nhắn tin cho shop\" để bắt đầu.";

  return (
    <div
      className={`bg-white rounded-3xl border border-[#dbc1b9]/45 shadow-[0_8px_28px_rgba(35,26,17,0.05)] overflow-hidden grid grid-cols-1 md:grid-cols-[340px_1fr] ${containerHeightClass}`}
    >
      {/* Conversation list */}
      <aside className={`border-r border-[#f2dfd1] flex flex-col min-h-0 ${activeId ? "hidden md:flex" : "flex"}`}>
        <div className="px-5 py-4 border-b border-[#f2dfd1] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#231a11]">
              {variant === "admin" ? "Tin nhắn Seller" : variant === "seller" ? "Tin nhắn Shop" : "Tin nhắn"}
            </h1>
            {variant === "storefront" && isSellerAccount && (
              <Link
                href="/seller/messages"
                className="text-[11px] font-semibold text-[#974226] hover:underline inline-flex items-center gap-1"
              >
                <span>Kênh Shop</span>
                <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
              </Link>
            )}
            {variant === "seller" && (
              <Link
                href="/seller/orders"
                className="text-[11px] font-semibold text-[#974226] hover:underline inline-flex items-center gap-1"
              >
                <span>Đơn hàng</span>
                <span className="material-symbols-outlined text-[14px]">receipt_long</span>
              </Link>
            )}
            {variant === "admin" && (
              <Link
                href="/admin/sellers"
                className="text-[11px] font-semibold text-[#974226] hover:underline inline-flex items-center gap-1"
              >
                <span>Người bán</span>
                <span className="material-symbols-outlined text-[14px]">verified_user</span>
              </Link>
            )}
          </div>

          {showRoleTabs && (
            <div className="grid grid-cols-3 gap-1 bg-[#f8e5d6]/70 p-1 rounded-full border border-[#231a11]/[0.06] text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setRoleFilter("all")}
                className={`py-1.5 px-2 rounded-full transition-colors truncate ${
                  effectiveFilter === "all" ? "bg-[#231a11] text-white" : "text-[#55433d] hover:text-[#231a11]"
                }`}
              >
                Tất cả ({conversations.length})
              </button>
              <button
                type="button"
                onClick={() => setRoleFilter("seller")}
                className={`py-1.5 px-2 rounded-full transition-colors truncate ${
                  effectiveFilter === "seller" ? "bg-[#974226] text-white" : "text-[#55433d] hover:text-[#231a11]"
                }`}
              >
                Khách hỏi ({sellerCount})
              </button>
              <button
                type="button"
                onClick={() => setRoleFilter("buyer")}
                className={`py-1.5 px-2 rounded-full transition-colors truncate ${
                  effectiveFilter === "buyer" ? "bg-[#556138] text-white" : "text-[#55433d] hover:text-[#231a11]"
                }`}
              >
                Mua đồ ({buyerCount})
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {listLoading ? (
            <p className="p-5 text-sm text-[#88726c]">Đang tải...</p>
          ) : visibleConversations.length === 0 ? (
            <div className="p-5 space-y-3">
              <p className="text-sm text-[#88726c] leading-relaxed">{emptyHint}</p>
              <div className="flex flex-wrap gap-2">
                {variant === "seller" || isSellerAccount ? (
                  <Link
                    href="/seller/orders"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#974226] text-white text-xs font-semibold hover:bg-[#7a3320] transition-colors"
                  >
                    <span className="material-symbols-outlined text-[15px]">receipt_long</span>
                    <span>Xem đơn hàng</span>
                  </Link>
                ) : null}
                <Link
                  href="/shop"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#dbc1b9] text-[#231a11] text-xs font-semibold hover:bg-[#fff8f5] transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]">storefront</span>
                  <span>Khám phá bảng tin</span>
                </Link>
              </div>
            </div>
          ) : (
            visibleConversations.map((conversation) => {
              const isFromMe = conversation.lastMessage
                ? conversation.lastMessage.senderType
                  ? conversation.lastMessage.senderType === conversation.role
                  : conversation.lastMessage.senderId === user?.id
                : false;

              return (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => select(conversation.id)}
                  className={`w-full text-left px-5 py-3.5 flex gap-3 border-b border-[#f2dfd1]/60 hover:bg-[#fff8f5] transition-colors ${
                    conversation.id === activeId ? "bg-[#feeadc]/60" : ""
                  }`}
                >
                  <Avatar name={conversation.otherUser.name} avatar={conversation.otherUser.avatar} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm truncate text-[#231a11]">
                        {conversation.otherUser.name}
                      </span>
                      <span className="tabular-nums text-[11px] text-[#88726c] shrink-0">
                        {formatTime(conversation.lastMessageAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          conversation.otherUser.role === "ADMIN"
                            ? "bg-[#231a11] text-white"
                            : conversation.role === "seller"
                            ? "bg-[#fff1e8] text-[#974226]"
                            : "bg-[#e6efd2] text-[#3d4a22]"
                        }`}
                      >
                        {conversation.otherUser.role === "ADMIN"
                          ? "Admin REWORE"
                          : variant === "admin"
                          ? "Shop · Premium"
                          : conversation.role === "seller"
                          ? "Khách hỏi shop"
                          : "Bạn hỏi shop"}
                      </span>
                      {conversation.product && (
                        <p className="text-[11px] text-[#655d52] truncate">{conversation.product.title}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-[#55433d] truncate">
                        {conversation.lastMessage
                          ? `${isFromMe ? "Bạn: " : ""}${conversation.lastMessage.body}`
                          : "Chưa có tin nhắn"}
                      </p>
                      {conversation.unread > 0 && (
                        <span className="tabular-nums bg-[#974226] text-white text-[10px] font-bold h-4 min-w-[16px] px-1 rounded-full flex items-center justify-center shrink-0">
                          {conversation.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Chat Thread */}
      <section className={`flex-col min-h-0 ${activeId ? "flex" : "hidden md:flex"}`}>
        {!activeId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-[#88726c] p-8">
            <span className="material-symbols-outlined text-[56px] text-[#dbc1b9] mb-2">forum</span>
            <p className="text-sm">Chọn một cuộc trò chuyện để bắt đầu nhắn tin.</p>
          </div>
        ) : chatLoading && !detail ? (
          <p className="p-6 text-sm text-[#88726c]">Đang tải...</p>
        ) : !detail ? (
          <div className="p-6 text-sm text-[#ba1a1a]">{error || "Không tìm thấy cuộc trò chuyện."}</div>
        ) : (
          <>
            <header className="px-5 py-3.5 border-b border-[#f2dfd1] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  className="md:hidden p-1 -ml-2 text-[#55433d]"
                  onClick={() => router.push(basePath)}
                  aria-label="Quay lại"
                >
                  <span className="material-symbols-outlined">arrow_back</span>
                </button>
                <Avatar name={detail.otherUser.name} avatar={detail.otherUser.avatar} />
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{detail.otherUser.name}</p>
                  <p className="text-[11px] text-[#88726c]">
                    {detail.otherUser.role === "ADMIN"
                      ? "Quản trị viên hệ thống REWORE"
                      : detail.role === "buyer"
                      ? "Cửa hàng / Người bán"
                      : "Khách hàng / Người mua"}
                  </p>
                </div>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                  detail.otherUser.role === "ADMIN"
                    ? "bg-[#231a11] text-white"
                    : detail.role === "seller"
                    ? "bg-[#fff1e8] text-[#974226]"
                    : "bg-[#e6efd2] text-[#3d4a22]"
                }`}
              >
                {detail.otherUser.role === "ADMIN"
                  ? "Trao đổi với Admin"
                  : variant === "admin"
                  ? "Trả lời với tư cách Admin"
                  : detail.role === "seller"
                  ? "Trả lời với tư cách Shop"
                  : "Bạn là Người mua"}
              </span>
            </header>

            {product && (
              <div className="px-5 py-3 border-b border-[#f2dfd1] bg-[#fff8f5] flex items-center gap-3">
                <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-[#feeadc] shrink-0">
                  {productImage && (
                    <Image src={productImage} alt={product.title} fill className="object-cover" sizes="48px" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{product.title}</p>
                  <p className="tabular-nums text-xs text-[#55433d]">
                    {formatVnd(product.price)} ·{" "}
                    {AVAILABILITY_LABEL[product.availabilityStatus] ?? product.availabilityStatus}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {detail.role === "buyer" &&
                    product.status === "ACTIVE" &&
                    (product.availabilityStatus === "available" || product.availabilityStatus === "held") && (
                      <Link
                        href={`/checkout?productId=${encodeURIComponent(product.id)}`}
                        className="px-3 py-1.5 rounded-full bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-semibold transition-colors"
                      >
                        Mua ngay
                      </Link>
                    )}
                  <Link
                    href={`/products/${product.id}`}
                    className="text-xs font-semibold text-[#974226] hover:underline shrink-0"
                  >
                    Xem sản phẩm
                  </Link>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5 bg-[#fffdfb]">
              {messages.length === 0 && (
                <p className="text-center text-xs text-[#88726c] py-6">Hãy gửi lời chào đầu tiên.</p>
              )}
              {messages.map((message) => {
                const mine = message.senderType
                  ? message.senderType === detail.role
                  : message.senderId === user?.id;
                return (
                  <div key={message.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap break-words ${
                        mine
                          ? "bg-[#974226] text-white rounded-br-md"
                          : "bg-[#f2dfd1]/70 text-[#231a11] rounded-bl-md"
                      }`}
                    >
                      {message.body}
                      <span
                        className={`tabular-nums block text-[10px] mt-1 ${
                          mine ? "text-white/70" : "text-[#88726c]"
                        }`}
                      >
                        {formatTime(message.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {error && <p className="px-5 py-2 text-xs text-[#ba1a1a] bg-[#ffdad6]">{error}</p>}

            <form onSubmit={send} className="px-4 py-3 border-t border-[#f2dfd1] flex gap-2">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                maxLength={1000}
                placeholder={
                  detail.otherUser.role === "ADMIN"
                    ? "Nhắn tin cho Admin REWORE..."
                    : variant === "admin"
                    ? "Nhập phản hồi cho Shop..."
                    : detail.role === "seller"
                    ? "Trả lời khách hàng với tư cách Shop..."
                    : "Nhập tin nhắn cho shop..."
                }
                className="flex-1 px-4 py-2.5 rounded-full border border-[#dbc1b9]/60 text-sm focus:outline-none focus:border-[#231a11]"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                className="px-5 py-2.5 rounded-full bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c] disabled:opacity-50 transition-colors"
              >
                Gửi
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
