"use client";

import TopupModal from "@/app/components/TopupModal";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import {
  ApiError,
  apiAssetUrl,
  auctionsApi,
  bidsApi,
  conversationsApi,
  sellerDisplayName,
  walletApi,
  type Auction,
  type Bid,
} from "@/app/lib/api";

type BidEntry = { id: string; user: string; initials: string; amount: number; ago: string };

function fmt(n: number) {
  return "₫" + new Intl.NumberFormat("vi-VN").format(n);
}

function initials(name?: string | null) {
  const clean = name?.trim();
  return clean ? clean.charAt(0).toUpperCase() : "U";
}

function timeAgo(iso: string) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return seconds <= 5 ? "Just now" : `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function secondsUntil(iso?: string) {
  if (!iso) return 0;
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
}

function mapBid(bid: Bid): BidEntry {
  const name = bid.bidder?.name ?? "Bidder";
  return {
    id: bid.id,
    user: `@${name}`,
    initials: initials(name),
    amount: bid.amount,
    ago: timeAgo(bid.createdAt),
  };
}

function useCountdown(targetIso?: string) {
  const [sec, setSec] = useState(() => secondsUntil(targetIso));

  useEffect(() => {
    const id = setInterval(() => setSec(secondsUntil(targetIso)), 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60).toString().padStart(2, "0");
  const seconds = (sec % 60).toString().padStart(2, "0");
  return { display: hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`, seconds: sec };
}

function LiveAuctionContent() {
  const router = useRouter();
  const { isLoggedIn, user } = useAuth();
  const userId = user?.id;
  const searchParams = useSearchParams();
  const requestedAuctionId = searchParams.get("id") ?? searchParams.get("auctionId");
  const [activeThumb, setActiveThumb] = useState(0);
  const [auction, setAuction] = useState<Auction | null>(null);
  const [bidAmount, setBidAmount] = useState(0);
  const [bids, setBids] = useState<BidEntry[]>([]);
  const [bidPlaced, setBidPlaced] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [deposit, setDeposit] = useState<{ required: number; amount: number } | null>(null);
  const [wallet, setWallet] = useState<{ available: number; pct: number } | null>(null);

  const refreshWallet = useCallback(() => {
    if (!isLoggedIn) return;
    walletApi
      .get()
      .then((res) => setWallet({ available: res.data.available ?? res.data.balance, pct: res.data.depositPercent ?? 10 }))
      .catch(() => undefined);
  }, [isLoggedIn]);

  useEffect(() => {
    refreshWallet();
    window.addEventListener("rewore:wallet-changed", refreshWallet);
    return () => window.removeEventListener("rewore:wallet-changed", refreshWallet);
  }, [refreshWallet]);
  // Tiền mình đang giữ trong phiên này: bị vượt giá vẫn giữ, ra giá tiếp chỉ trừ thêm phần chênh.
  const [myHeld, setMyHeld] = useState(0);
  useEffect(() => {
    if (!isLoggedIn || !auction?.id) return;
    let cancelled = false;
    bidsApi
      .held(auction.id)
      .then((res) => { if (!cancelled) setMyHeld(res.data.held ?? 0); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [isLoggedIn, auction?.id, auction?.currentBid, auction?.status]);
  const [chatBusy, setChatBusy] = useState(false);
  const historyRef = useRef<HTMLDivElement>(null);
  const finalizedSyncRef = useRef<string | null>(null);
  const winnerRedirectRef = useRef<string | null>(null);
  const escrowSigRef = useRef<string>("");

  const openAuctionChat = useCallback(
    async (target: Auction) => {
      setChatBusy(true);
      try {
        const isSellerViewing = Boolean(userId && userId === target.sellerId);
        if (isSellerViewing && target.winnerId) {
          const res = await conversationsApi.start({
            buyerId: target.winnerId,
            productId: target.productId,
          });
          router.push(`/seller/messages?c=${encodeURIComponent(res.data.id)}`);
        } else {
          const res = await conversationsApi.start({
            sellerId: target.sellerId,
            productId: target.productId,
          });
          router.push(`/messages?c=${encodeURIComponent(res.data.id)}`);
        }
      } catch (err) {
        setMessage(err instanceof ApiError ? err.message : "Không thể mở trang nhắn tin.");
      } finally {
        setChatBusy(false);
      }
    },
    [router, userId]
  );

  useEffect(() => {
    let cancelled = false;

    // Có ?id=... thì mở đúng phiên đó, nếu không thì lấy phiên LIVE đầu tiên
    const loadAuction = requestedAuctionId
      ? auctionsApi.get(requestedAuctionId)
      : auctionsApi
          .list({ status: "LIVE", limit: 1 })
          .then((res) => {
            const firstLive = res.data[0];
            return firstLive ? auctionsApi.get(firstLive.id) : null;
          });

    loadAuction
      .then((res) => {
        if (cancelled) return;
        if (!res) {
          setMessage("No live auction from API right now.");
          return;
        }
        escrowSigRef.current = `${res.data.escrowUserId ?? ""}:${res.data.escrowAmount ?? 0}:${res.data.status}`;
        setAuction(res.data);
        const apiBids = res.data.bids?.map(mapBid) ?? [];
        setBids(apiBids.length ? apiBids : []);
        setBidAmount(res.data.currentBid + res.data.minIncrement);
      })
      .catch((err) => {
        if (!cancelled) {
          setMessage(
            err instanceof ApiError
              ? err.message
              : "Could not load live auction from API."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [requestedAuctionId]);

  // Cập nhật lịch sử bid & trạng thái phiên gần như realtime (5 giây/lần)
  useEffect(() => {
    if (!auction?.id || auction.status !== "LIVE") return;
    let cancelled = false;
    const auctionId = auction.id;

    const refresh = () => {
      Promise.allSettled([
        bidsApi.forAuction(auctionId, { limit: 20 }),
        auctionsApi.get(auctionId),
      ]).then(([bidRes, auctionRes]) => {
        if (cancelled) return;
        if (bidRes.status === "fulfilled" && bidRes.value.data?.length) {
          const latest = bidRes.value.data.map(mapBid);
          setBids(latest);
          const top = Math.max(...bidRes.value.data.map((bid) => bid.amount));
          setBidAmount((current) => Math.max(current, top + (auction.minIncrement ?? 0)));
        }
        if (auctionRes.status === "fulfilled") {
          const next = auctionRes.value.data;
          const nextSig = `${next.escrowUserId ?? ""}:${next.escrowAmount ?? 0}:${next.status}`;
          if (escrowSigRef.current && escrowSigRef.current !== nextSig) {
            refreshWallet();
            window.dispatchEvent(new Event("rewore:wallet-changed"));
          }
          escrowSigRef.current = nextSig;
          setAuction(next);
        }
      });
    };

    const timer = setInterval(refresh, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [auction?.id, auction?.status, auction?.minIncrement, refreshWallet]);

  const thumbnails = useMemo(() => {
    const images = auction?.product?.images?.filter(Boolean) ?? [];
    return images.map((img) => apiAssetUrl(img));
  }, [auction]);

  const productName = auction?.product?.title ?? "Live auction";
  const productDescription = auction?.product?.description ?? "";
  const seller = auction?.seller ?? auction?.product?.seller;
  const sellerName = sellerDisplayName(auction?.product?.seller ?? auction?.seller, sellerDisplayName(seller, "Seller"));
  const minIncrement = auction?.minIncrement ?? 0;
  const currentBid = Math.max(auction?.currentBid ?? 0, bids[0]?.amount ?? 0);
  // Chưa ai ra giá: được ra bằng giá khởi điểm. Đã có người ra giá: giá hiện tại + bước giá.
  const minBid = bids.length > 0 ? currentBid + minIncrement : auction?.startPrice ?? currentBid;
  const watching = auction?._count?.bids ?? bids.length;
  const { display: timeDisplay, seconds } = useCountdown(auction?.endTime);
  const isEndingSoon = auction?.status === "LIVE" && seconds <= 30;
  const isLiveAuction = auction?.status === "LIVE" && seconds > 0;
  const isEnded = auction?.status === "ENDED" || (auction?.status === "LIVE" && seconds === 0);
  const isCancelled = auction?.status === "CANCELLED";
  const isUpcoming = auction?.status === "UPCOMING";
  const isOwnAuction = Boolean(auction && user?.id && user.id === auction.sellerId);
  const isWinner = Boolean(auction?.status === "ENDED" && auction.winnerId && user?.id === auction.winnerId);

  // Tự đồng bộ BE để chốt winner & tạo đơn khi đếm ngược về 00:00
  useEffect(() => {
    if (!auction?.id || auction.status !== "LIVE" || seconds > 0) return;
    if (finalizedSyncRef.current === auction.id) return;
    finalizedSyncRef.current = auction.id;

    const timer = window.setTimeout(() => {
      auctionsApi
        .get(auction.id)
        .then((res) => {
          escrowSigRef.current = `${res.data.escrowUserId ?? ""}:${res.data.escrowAmount ?? 0}:${res.data.status}`;
        setAuction(res.data);
          if (res.data.bids?.length) setBids(res.data.bids.map(mapBid));
        })
        .catch(() => undefined);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [auction?.id, auction?.status, seconds]);

  // Nếu user là người thắng đấu giá & cần hoàn tất địa chỉ/thanh toán -> tự chuyển sang trang checkout giống flow giữ hàng
  const winningOrder = auction?.order ?? null;
  const needsWinnerCheckout = Boolean(
    winningOrder?.id &&
      (winningOrder.status === "PENDING" ||
        (winningOrder.status === "CONFIRMED" && !winningOrder.shippingAddress?.trim()))
  );
  useEffect(() => {
    if (!isWinner || !auction?.id || !winningOrder?.id || !needsWinnerCheckout) return;
    if (winnerRedirectRef.current === auction.id) return;
    winnerRedirectRef.current = auction.id;

    const timer = window.setTimeout(() => {
      router.push(`/checkout?orderId=${encodeURIComponent(winningOrder.id)}`);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [isWinner, auction?.id, winningOrder?.id, needsWinnerCheckout, router]);

  function quickBid(increment: number) {
    setBidAmount(currentBid + increment);
  }

  async function placeBid(amount = bidAmount || minBid) {
    if (amount < minBid || !auction) return;
    if (!isLoggedIn) {
      setMessage("Please log in before placing a bid.");
      return;
    }
    try {
      const res = await bidsApi.create({ auctionId: auction.id, amount });
      const newEntry = mapBid(res.data);
      setBids((prev) => [newEntry, ...prev]);
      const nextHeld = res.totalHeld ?? amount;
      setMyHeld(nextHeld);
      setAuction((prev) =>
        prev ? { ...prev, currentBid: amount, escrowUserId: userId ?? prev.escrowUserId, escrowAmount: nextHeld } : prev
      );
      escrowSigRef.current = `${userId ?? ""}:${nextHeld}:${auction.status}`;
      setBidAmount(amount + minIncrement);
      refreshWallet();
      window.dispatchEvent(new Event("rewore:wallet-changed"));
      setBidPlaced(true);
      setTimeout(() => setBidPlaced(false), 2500);
      historyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        // Chưa đủ phần tiền còn thiếu trong ví: mở QR nạp đúng phần chênh (đã trừ phần đang giữ trước đó), nạp xong tự ra giá lại.
        try {
          if (typeof err.required === "number" && err.required > 0) {
            setDeposit({ required: err.required, amount });
            setMessage(err.message);
            return;
          }
          const walletInfo = await walletApi.get();
          const pct = walletInfo.data.depositPercent ?? 10;
          const need = pct >= 100 ? amount : Math.max(10000, Math.round((amount * pct) / 100));
          setDeposit({ required: Math.max(0, need - myHeld), amount });
          setMessage(err.message);
          return;
        } catch {
          /* rơi xuống hiện thông báo lỗi */
        }
      }
      setMessage(err instanceof ApiError ? err.message : "Could not place bid.");
    }
  }

  return (
    <div className="la-root">
      <div className="la-topbar">
        <nav className="la-breadcrumb">
          <Link href="/auctions" className="la-bc-link">Auctions</Link>
          <span className="la-bc-sep">›</span>
          <span className="la-bc-cur">{productName}</span>
        </nav>
        <div className={`la-live-pill${isEndingSoon ? " ending" : ""}`}>
          <span className="la-live-dot" />
          {loading
            ? "CONNECTING"
            : isLiveAuction
            ? isEndingSoon
              ? "ENDING SOON"
              : "LIVE · CONNECTED"
            : isUpcoming
            ? "UPCOMING"
            : isEnded
            ? "ENDED"
            : isCancelled
            ? "CANCELLED"
            : "NO LIVE AUCTION"}
        </div>
      </div>

      {message && (
        <p
          className={`mx-auto max-w-[1280px] px-5 md:px-12 pb-4 text-sm ${
            message.includes("Ví đã được nạp") ? "text-[#3d4a22] font-semibold" : "text-[#ba1a1a]"
          }`}
        >
          {message}
        </p>
      )}

      {!loading && !auction ? (
        <div className="mx-auto max-w-[720px] px-5 md:px-12 py-24 text-center">
          <span className="material-symbols-outlined text-[64px] text-[#dbc1b9]">gavel</span>
          <h1 className="font-[family-name:var(--font-playfair)] text-[34px] font-semibold text-[#231a11] mt-4">
            Chưa có phiên live
          </h1>
          <p className="text-[#88726c] mt-2">Khi backend có phiên đấu giá live, phòng đấu giá sẽ hiển thị tại đây.</p>
        </div>
      ) : (

      <div className="la-grid">
        <aside className="la-product-panel">
          <div className="la-main-img-wrap">
            {thumbnails[activeThumb] ? (
              <Image
                src={thumbnails[activeThumb]}
                alt={productName}
                fill
                className="la-main-img"
                style={{ objectFit: "cover" }}
                sizes="400px"
              />
            ) : (
              <div className="admin-image-placeholder h-full">
                <span className="material-symbols-outlined">image_not_supported</span>
                <span>Không có ảnh</span>
              </div>
            )}
            <div className="la-est-badge">Start {fmt(auction?.startPrice ?? 0)}</div>
          </div>

          <div className="la-thumbs">
            {thumbnails.map((src, i) => (
              <button
                key={`${src}-${i}`}
                className={`la-thumb${activeThumb === i ? " active" : ""}`}
                onClick={() => setActiveThumb(i)}
              >
                <Image src={src} alt="" fill className="la-thumb-img" style={{ objectFit: "cover" }} sizes="80px" />
              </button>
            ))}
          </div>

          <div className="la-product-info">
            <h1 className="la-product-name">{productName}</h1>
            <p className="la-product-desc">{productDescription}</p>
            <div className="la-product-tags">
              <span className="la-tag olive">{auction?.product?.category ?? "Vintage"}</span>
              {auction?.product?.size && <span className="la-tag">Size: {auction.product.size}</span>}
              {auction?.product?.condition && <span className="la-tag">Condition: {auction.product.condition.replace("_", " ")}</span>}
            </div>
          </div>
        </aside>

        <main className="la-bid-panel">
          <div className={`la-bid-flash${bidPlaced ? " show" : ""}`}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>check_circle</span>
            Your bid of {fmt(bids[0]?.amount ?? bidAmount)} was placed!
          </div>

          <div className="la-timer-section">
            <p className="la-timer-label">TIME REMAINING</p>
            <div className={`la-timer-digits${isEndingSoon ? " ending" : ""}`}>
              {timeDisplay}
            </div>
            {isEndingSoon && (
              <p className="la-timer-warning">
                <span className="material-symbols-outlined" style={{ fontSize: 14 }}>warning</span>
                Auction is ending soon.
              </p>
            )}
          </div>

          <div className="la-divider" />

          <div className="la-current-bid-section">
            <p className="la-cb-label">Current Bid</p>
            <div className="la-cb-amount">{fmt(currentBid)}</div>
            <div className="la-cb-bidder">
              <span className="material-symbols-outlined" style={{ fontSize: 16, color: "#556138", fontVariationSettings: "'FILL' 1" }}>
                verified
              </span>
              <span>{bids[0]?.user ?? `@${sellerName}`}</span>
            </div>
          </div>

          <div className="la-divider" />

          <div className="la-trust-row">
            <span className="material-symbols-outlined" style={{ fontSize: 18, color: "#88726c" }}>shield_person</span>
            <span className="la-trust-text">
              Ra giá tối thiểu <strong>{fmt(minBid)}</strong> · bước giá {fmt(minIncrement)}
            </span>
          </div>

          <div className="la-quick-bids">
            {[minIncrement, minIncrement * 2, minIncrement * 5].map((inc, index) => (
              <button
                key={`${inc}-${index}`}
                className="la-quick-btn"
                onClick={() => quickBid(inc)}
                disabled={!isLiveAuction || isOwnAuction}
              >
                + {fmt(inc)}
              </button>
            ))}
          </div>

          <div className="la-custom-bid-row">
            <span className="la-currency-prefix">₫</span>
            <input
              className="la-bid-input"
              type="text"
              inputMode="numeric"
              value={bidAmount > 0 ? new Intl.NumberFormat("vi-VN").format(bidAmount) : ""}
              placeholder={`Tối thiểu ${new Intl.NumberFormat("vi-VN").format(minBid)}`}
              onChange={(e) => setBidAmount(Number(e.target.value.replace(/[^\d]/g, "")) || 0)}
              disabled={!isLiveAuction || isOwnAuction}
            />
          </div>
          {isLiveAuction && !isOwnAuction && bidAmount > 0 && bidAmount < minBid && (
            <p className="la-trust-text" style={{ margin: "8px 4px 0", fontSize: 12, color: "#ba1a1a" }}>
              Giá bạn nhập thấp hơn mức tối thiểu {fmt(minBid)}{bids.length > 0 ? ` (giá hiện tại ${fmt(currentBid)} + bước giá ${fmt(minIncrement)})` : ""}.
            </p>
          )}
          {isLiveAuction && !isOwnAuction && wallet && wallet.pct > 0 && (() => {
            const targetAmount = bidAmount || minBid;
            const targetHold = wallet.pct >= 100 ? targetAmount : Math.max(10000, Math.round((targetAmount * wallet.pct) / 100));
            const heldHere = myHeld;
            const extraNeed = Math.max(0, targetHold - heldHere);
            return (
              <p className="la-trust-text" style={{ margin: "8px 4px 0", fontSize: 12 }}>
                {heldHere > 0 ? (
                  <>
                    Đã giữ trong phiên <strong>{fmt(heldHere)}</strong> · Đặt {fmt(targetAmount)} chỉ trừ thêm{" "}
                    <strong>{fmt(extraNeed)}</strong> từ ví
                  </>
                ) : (
                  <>
                    {wallet.pct >= 100 ? "Số tiền giữ cược" : `Tiền cọc ${wallet.pct}%`} ={" "}
                    <strong>{fmt(targetHold)}</strong>
                  </>
                )}
                {" "}· Ví khả dụng <strong>{fmt(wallet.available)}</strong>.{" "}
                <button
                  type="button"
                  onClick={() => setDeposit({ required: extraNeed || targetHold, amount: 0 })}
                  style={{ color: "#974226", fontWeight: 700, textDecoration: "underline", background: "none", border: "none", padding: 0, cursor: "pointer" }}
                >
                  Nạp nhanh QR tại đây
                </button>
                {" · "}
                <Link href="/wallet" style={{ color: "#88726c", fontWeight: 600 }}>Mở trang Ví</Link>
                {" · Tiền ra giá được giữ trong phiên; bị vượt giá vẫn giữ nên lần sau chỉ nộp thêm phần chênh. Hết phiên ai giá cao nhất thắng, người thua được hoàn lại toàn bộ."}
              </p>
            );
          })()}

          <button
            className="la-place-bid-btn"
            onClick={() => placeBid()}
            disabled={!isLiveAuction || isOwnAuction || (bidAmount || minBid) < minBid}
          >
            {isOwnAuction
              ? "Phiên đấu giá của shop bạn"
              : isEnded
              ? "Phiên đấu giá đã kết thúc"
              : isCancelled
              ? "Phiên đấu giá đã bị hủy"
              : isUpcoming
              ? "Phiên chưa bắt đầu"
              : "Place Bid"}
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>
              {isLiveAuction && !isOwnAuction ? "arrow_forward" : "lock"}
            </span>
          </button>

          {isWinner && auction && (
            <div className="mt-4 rounded-2xl border border-[#556138]/30 bg-[#f2f6e6] p-4 space-y-2.5 text-left">
              <p className="text-sm font-bold text-[#3d4a22]">
                🎉 Chúc mừng! Bạn đã thắng phiên đấu giá với giá {fmt(currentBid)}!
              </p>
              <p className="text-xs text-[#55433d]">
                {needsWinnerCheckout
                  ? winningOrder?.paymentStatus === "PAID"
                    ? "Đơn đã được thanh toán qua ví. Đang chuyển bạn sang trang Checkout để nhập địa chỉ nhận hàng..."
                    : "Đang chuyển bạn sang trang thanh toán đơn hàng để điền địa chỉ và quét mã VietQR..."
                  : winningOrder?.paymentStatus === "PAID"
                  ? "Đơn đấu giá này đã hoàn tất thanh toán và địa chỉ nhận hàng. Theo dõi tiến độ giao hàng trong mục Đơn hàng."
                  : "Vui lòng hoàn tất thanh toán đơn hàng thắng đấu giá."}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {winningOrder?.id && needsWinnerCheckout ? (
                  <Link
                    href={`/checkout?orderId=${encodeURIComponent(winningOrder.id)}`}
                    className="px-4 py-2 rounded-full bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold"
                  >
                    {winningOrder.paymentStatus === "PAID" ? "Nhập địa chỉ nhận hàng" : "Thanh toán ngay"}
                  </Link>
                ) : winningOrder?.id ? (
                  <Link
                    href={`/orders/${encodeURIComponent(winningOrder.id)}`}
                    className="px-4 py-2 rounded-full bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold"
                  >
                    Xem chi tiết đơn hàng
                  </Link>
                ) : (
                  <Link
                    href="/profile#orders"
                    className="px-4 py-2 rounded-full bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold"
                  >
                    Thanh toán đơn thắng đấu giá
                  </Link>
                )}
                <button
                  type="button"
                  disabled={chatBusy}
                  onClick={() => void openAuctionChat(auction)}
                  className="px-4 py-2 rounded-full border border-[#dbc1b9] bg-white text-[#231a11] text-xs font-semibold hover:bg-[#fff8f5] disabled:opacity-60"
                >
                  {chatBusy ? "Đang mở tin nhắn..." : "Nhắn tin với shop"}
                </button>
              </div>
            </div>
          )}

          {auction?.status === "ENDED" && !isWinner && (
            <div className="mt-4 rounded-2xl border border-[#dbc1b9] bg-[#fff8f5] p-4 space-y-2.5 text-left">
              <p className="text-xs font-semibold text-[#55433d]">
                {auction.winnerId
                  ? isOwnAuction
                    ? winningOrder?.paymentStatus === "PAID"
                      ? "Người thắng đã thanh toán đơn đấu giá. Hãy kiểm tra đơn hàng và gửi hàng."
                      : winningOrder?.shippingAddress
                      ? "Người thắng đã nhập địa chỉ nhận hàng và đang chờ xác nhận chuyển khoản."
                      : "Phiên đấu giá đã kết thúc. Đang chờ người thắng điền địa chỉ và chuyển khoản VietQR."
                    : "Phiên đấu giá đã kết thúc và đã xác định người thắng."
                  : "Phiên đấu giá đã kết thúc (chưa có lượt đặt giá nào)."}
              </p>
              {isOwnAuction && auction.winnerId && (
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={winningOrder?.id ? `/seller/orders?orderId=${encodeURIComponent(winningOrder.id)}` : "/seller/orders"}
                    className="px-4 py-2 rounded-full bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold"
                  >
                    Quản lý đơn hàng
                  </Link>
                  <button
                    type="button"
                    disabled={chatBusy}
                    onClick={() => void openAuctionChat(auction)}
                    className="px-4 py-2 rounded-full border border-[#dbc1b9] bg-white text-[#231a11] text-xs font-semibold hover:bg-[#fff8f5] disabled:opacity-60"
                  >
                    {chatBusy ? "Đang mở tin nhắn..." : "Nhắn tin với người thắng"}
                  </button>
                </div>
              )}
            </div>
          )}

          {!isEndingSoon && isLiveAuction && !isOwnAuction && (
            <p className="la-reset-note">Bids are validated by the backend against the live current bid.</p>
          )}
        </main>

        <aside className="la-sidebar">
          <div className="la-watchers-card">
            <div className="la-watcher-stat">
              <span className="la-watcher-num">{watching}</span>
              <span className="la-watcher-lbl">BIDS</span>
            </div>
            <div className="la-watcher-divider" />
            <div className="la-watcher-stat">
              <span className="la-watcher-num">{bids.length}</span>
              <span className="la-watcher-lbl">ACTIVE</span>
            </div>
          </div>

          <div className="la-history-card">
            <div className="la-history-header">
              <span className="material-symbols-outlined" style={{ fontSize: 16 }}>history</span>
              LIVE HISTORY
            </div>
            <div className="la-history-list" ref={historyRef}>
              {bids.length === 0 ? (
                <p className="p-4 text-sm text-[#88726c]">No bids yet. Be the first bidder.</p>
              ) : bids.map((b, i) => (
                <div
                  key={b.id}
                  className={`la-history-row${i === 0 ? " top-bid" : ""}`}
                >
                  <div
                    className="la-hist-avatar"
                    style={{
                      background: i === 0 ? "#feeadc" : "#f2dfd1",
                      color: i === 0 ? "#974226" : "#55433d",
                    }}
                  >
                    {b.initials}
                  </div>
                  <div className="la-hist-info">
                    <span className="la-hist-user">{b.user}</span>
                    <span className="la-hist-ago">{b.ago}</span>
                  </div>
                  <span className={`la-hist-amount${i === 0 ? " top" : ""}`}>
                    {fmt(b.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="la-seller-card">
            <p className="la-seller-title">Sold by</p>
            <div className="la-seller-row">
              <div className="la-seller-avatar">{initials(sellerName)}</div>
              <div>
                <p className="la-seller-name">@{sellerName}</p>
                <p className="la-seller-meta">Reputation {seller?.reputation ?? 0} · {auction?.product?.seller?.isVerified || seller?.isVerified ? "Verified" : "Unverified"}</p>
              </div>
              {(auction?.product?.seller?.isVerified || seller?.isVerified) && (
                <span className="material-symbols-outlined la-seller-verified" style={{ fontVariationSettings: "'FILL' 1" }}>
                  verified
                </span>
              )}
            </div>
            <div className="la-seller-stats">
              <div className="la-seller-stat">
                <span className="la-ss-val">{auction?.status ?? "LIVE"}</span>
                <span className="la-ss-lbl">Status</span>
              </div>
              <div className="la-seller-stat">
                <span className="la-ss-val">{auction?.product?.viewCount ?? 0}</span>
                <span className="la-ss-lbl">Views</span>
              </div>
              <div className="la-seller-stat">
                <span className="la-ss-val">{auction?.product?._count?.wishlistItems ?? 0}</span>
                <span className="la-ss-lbl">Saved</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
      )}
      {deposit && (
        <TopupModal
          required={deposit.required}
          reason={
            deposit.amount > 0
              ? "Cần có đủ số tiền ra giá trong Ví của tôi. Tiền được giữ tới khi phiên kết thúc: thắng tự chuyển cho người bán, thua tự hoàn lại."
              : "Nạp tiền vào ví qua mã VietQR, Admin xác nhận là bạn có thể ra giá đấu giá ngay."
          }
          action={deposit.amount > 0 ? "ra giá" : "đấu giá"}
          messagesHref="/messages"
          onClose={() => setDeposit(null)}
          onPaid={() => {
            const amount = deposit.amount;
            setDeposit(null);
            refreshWallet();
            if (amount > 0) {
              setMessage("");
              void placeBid(amount);
            } else {
              setMessage("Ví đã được nạp tiền! Bạn có thể bấm Place Bid ngay.");
            }
          }}
        />
      )}
    </div>
  );
}




export default function LiveAuctionPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fff8f5]" />}>
      <LiveAuctionContent />
    </Suspense>
  );
}
