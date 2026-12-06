"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { EmptyState, LoadingSkeleton } from "../../components/admin/AdminStates";
import { StatusBadge, orderStatusTone } from "../../components/admin/StatusBadge";
import { useAuth } from "../../context/AuthContext";
import { ApiError, apiAssetUrl, conversationsApi, ordersApi, sellerDisplayName, type Order } from "../../lib/api";

function formatVnd(amount: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

function SellerOrdersContent() {
  const router = useRouter();
  const highlightOrderId = useSearchParams().get("orderId") ?? "";
  const { user, isLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  const sellerStatus = user?.sellerStatus ?? (user?.role === "SELLER" ? "APPROVED" : "NONE");
  const isSeller =
    (user?.role === "SELLER" && sellerStatus === "APPROVED") ||
    Boolean(user?.sellerStaffAccess?.permissions?.includes("MANAGE_ORDERS"));

  useEffect(() => {
    if (!user?.id || !isSeller) return;
    let cancelled = false;

    ordersApi
      .list({ role: "seller", limit: 80 })
      .then((res) => {
        if (!cancelled) setOrders(res.data);
      })
      .catch((err) => {
        if (!cancelled) setMessage(err instanceof ApiError ? err.message : "Không tải được đơn hàng.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    // Đơn mới và người mua báo đã chuyển khoản tự hiện, không cần tải lại trang.
    const timer = window.setInterval(() => {
      ordersApi
        .list({ role: "seller", limit: 80 })
        .then((res) => {
          if (!cancelled) setOrders(res.data);
        })
        .catch(() => undefined);
    }, 15000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isSeller, user?.id]);

  const markShipped = async (order: Order) => {
    setBusyId(order.id);
    setMessage("");
    try {
      const res = await ordersApi.updateStatus(order.id, "SHIPPED");
      setOrders((items) => items.map((item) => (item.id === order.id ? res.data : item)));
      setMessage("Đã cập nhật trạng thái giao hàng.");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể cập nhật đơn hàng.");
    } finally {
      setBusyId("");
    }
  };

  const confirmPayment = async (order: Order) => {
    if (!window.confirm("Bạn đã nhận đủ tiền chuyển khoản của người mua trong tài khoản ngân hàng?")) return;
    setBusyId(order.id);
    setMessage("");
    try {
      const res = await ordersApi.confirmPayment(order.id);
      setOrders((items) => items.map((item) => (item.id === order.id ? res.data : item)));
      setMessage("Đã xác nhận nhận tiền. Hãy chuẩn bị và giao hàng.");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể xác nhận thanh toán.");
    } finally {
      setBusyId("");
    }
  };

  const cancelOrder = async (order: Order) => {
    const paid = order.paymentStatus === "PAID";
    const warning = paid
      ? "Đơn này đã được thanh toán. Huỷ đơn sẽ bị trừ điểm uy tín và bạn phải tự hoàn tiền cho người mua. Bạn chắc chắn?"
      : "Huỷ đơn chưa thanh toán này?";
    if (!window.confirm(warning)) return;
    setBusyId(order.id);
    setMessage("");
    try {
      const res = await ordersApi.updateStatus(order.id, "CANCELLED");
      setOrders((items) => items.map((item) => (item.id === order.id ? res.data : item)));
      setMessage(paid ? "Đã huỷ đơn. Hãy hoàn tiền trực tiếp cho người mua." : "Đã huỷ đơn.");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể huỷ đơn hàng.");
    } finally {
      setBusyId("");
    }
  };

  const chatWithBuyer = async (order: Order) => {
    setBusyId(order.id);
    setMessage("");
    try {
      const res = await conversationsApi.start({
        buyerId: order.buyerId,
        productId: order.productId ?? undefined,
      });
      router.push(`/seller/messages?c=${res.data.id}`);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể mở cuộc trò chuyện với người mua.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="seller-create-root">
        <main className="seller-create-layout">
          {!isLoading && !isSeller ? (
            <section className="seller-create-locked">
              <span className="material-symbols-outlined">lock</span>
              <h1>Seller orders locked</h1>
              <p>Bạn chưa có shop. Đăng sản phẩm đầu tiên để mở shop và dùng các công cụ này.</p>
              <Link href="/seller/products/new">Đăng sản phẩm đầu tiên</Link>
            </section>
          ) : (
            <div className="seller-listings-page">
              <header className="seller-create-head">
                <div>
                  <div className="seller-create-kicker">
                    <span className="material-symbols-outlined">receipt_long</span>
                    Seller Orders
                  </div>
                  <h1>Quản lý đơn hàng</h1>
                  <p>Người mua chuyển tiền thẳng vào tài khoản ngân hàng của bạn. Nhận đủ tiền thì bấm &quot;Đã nhận tiền&quot; rồi gửi hàng.</p>
                  {message && <p className="seller-listing-error">{message}</p>}
                </div>
                <Link href="/seller/dashboard" className="seller-add-listing">
                  <span className="material-symbols-outlined">arrow_back</span>
                  Dashboard
                </Link>
              </header>

              {loading || isLoading ? (
                <LoadingSkeleton rows={4} />
              ) : orders.length === 0 ? (
                <EmptyState icon="receipt_long" title="Chưa có đơn hàng" desc="Đơn mới sẽ xuất hiện sau khi buyer mua sản phẩm." />
              ) : (
                <section className="seller-listing-list">
                  {orders.map((order) => {
                    const image = apiAssetUrl(order.product?.images?.[0]);
                    const canShip = order.paymentStatus === "PAID" && (order.status === "CONFIRMED" || order.status === "PAID");
                    const isHighlighted = Boolean(highlightOrderId && order.id === highlightOrderId);
                    const shippingLines = (order.shippingAddress ?? "").split("\n").filter(Boolean);
                    return (
                      <article
                        className={`seller-listing-card ${isHighlighted ? "ring-2 ring-[#974226] ring-offset-2" : ""}`}
                        key={order.id}
                      >
                        <div className="seller-listing-image">
                          {image ? (
                            <Image src={image} alt={order.product?.title ?? "Order item"} fill style={{ objectFit: "cover" }} sizes="160px" />
                          ) : (
                            <div className="seller-listing-image-fallback">
                              <span className="material-symbols-outlined">image_not_supported</span>
                            </div>
                          )}
                        </div>
                        <div className="seller-listing-body">
                          <div className="seller-listing-main">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h2>{order.product?.title ?? "Order item"}</h2>
                                {order.auctionId && (
                                  <span className="px-2.5 py-0.5 rounded-full bg-[#ffdbd0]/70 text-[#7b2e14] text-[11px] font-semibold">
                                    Thắng đấu giá
                                  </span>
                                )}
                              </div>
                              <p>Buyer: {sellerDisplayName(order.buyer, order.buyerId)}</p>
                            </div>
                            <span className="sp-price">{formatVnd(order.totalPrice + order.shippingFee)}</span>
                          </div>
                          {shippingLines.length > 0 && (
                            <div className="text-[12px] text-[#55433d] bg-[#fff8f5] border border-[#f2dfd1] rounded-xl px-3 py-2 space-y-0.5">
                              {shippingLines.map((line) => (
                                <p key={line}>{line}</p>
                              ))}
                              {order.note && <p className="text-[#88726c]">Ghi chú: {order.note}</p>}
                            </div>
                          )}
                          {order.status === "CONFIRMED" && order.paymentStatus === "PAID" && !order.shippingAddress && (
                            <p className="text-[12px] text-[#8b4c09]">
                              Người thắng đã thanh toán qua ví — đang chờ người thắng nhập địa chỉ nhận hàng.
                            </p>
                          )}
                          {order.status === "PENDING" && order.paymentStatus !== "PAID" && (
                            <p className="text-[12px] text-[#8b4c09]">
                              {order.buyerMarkedPaidAt
                                ? "Người mua báo đã chuyển khoản. Kiểm tra tài khoản ngân hàng rồi bấm \"Đã nhận tiền\"."
                                : order.auctionId && !order.shippingAddress
                                ? "Người thắng đấu giá đang nhập địa chỉ nhận hàng và chuẩn bị chuyển khoản."
                                : "Đang chờ người mua chuyển khoản vào tài khoản của bạn."}
                            </p>
                          )}
                          <div className="seller-listing-meta">
                            <StatusBadge label={order.status} tone={orderStatusTone(order.status)} />
                            <StatusBadge label={order.paymentStatus ?? "UNPAID"} tone={orderStatusTone(order.paymentStatus ?? "UNPAID")} />
                          </div>
                          <div className="seller-listing-actions">
                            <button
                              type="button"
                              className="admin-pill admin-pill-muted"
                              disabled={busyId === order.id}
                              onClick={() => void chatWithBuyer(order)}
                            >
                              <span className="material-symbols-outlined text-[16px]">chat</span>
                              Nhắn tin người mua
                            </button>
                            {order.status === "CONFIRMED" && order.paymentStatus === "PAID" && !order.shippingAddress && (
                            <p className="text-[12px] text-[#8b4c09]">
                              Người thắng đã thanh toán qua ví — đang chờ người thắng nhập địa chỉ nhận hàng.
                            </p>
                          )}
                          {order.status === "PENDING" && order.paymentStatus !== "PAID" && (
                              <button
                                className="admin-pill admin-pill-accent"
                                disabled={busyId === order.id}
                                onClick={() => confirmPayment(order)}
                              >
                                <span className="material-symbols-outlined text-[16px]">payments</span>
                                Đã nhận tiền
                              </button>
                            )}
                            <button
                              className="admin-pill admin-pill-green"
                              disabled={!canShip || busyId === order.id}
                              onClick={() => markShipped(order)}
                            >
                              <span className="material-symbols-outlined text-[16px]">local_shipping</span>
                              Đã giao hàng
                            </button>
                            {["PENDING", "CONFIRMED", "PAID"].includes(order.status) && (
                              <button
                                className="admin-pill admin-pill-muted"
                                disabled={busyId === order.id}
                                onClick={() => cancelOrder(order)}
                              >
                                <span className="material-symbols-outlined text-[16px]">cancel</span>
                                Huỷ đơn
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              )}
            </div>
          )}
        </main>
      </div>
  );
}

export default function SellerOrdersPage() {
  return (
    <Suspense fallback={<div className="seller-create-root" />}>
      <SellerOrdersContent />
    </Suspense>
  );
}
