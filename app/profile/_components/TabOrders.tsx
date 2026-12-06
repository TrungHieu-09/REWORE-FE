"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import OrderPaymentPanel from "@/app/components/OrderPaymentPanel";
import { ApiError, apiAssetUrl, holdsApi, ordersApi, reportsApi, sellerDisplayName, type Order, type OrderStatus, type ProductHoldItem } from "@/app/lib/api";

function formatVND(amount: number) {
  return "₫" + new Intl.NumberFormat("vi-VN").format(amount);
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Chờ thanh toán",
  CONFIRMED: "Đã thanh toán",
  PAID: "Đã thanh toán",
  SHIPPED: "Đang giao hàng",
  DELIVERED: "Đã giao",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã huỷ",
  REFUNDED: "Đã hoàn tiền",
};

export default function TabOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [holds, setHolds] = useState<ProductHoldItem[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [holdBusy, setHoldBusy] = useState("");

  useEffect(() => {
    let cancelled = false;

    ordersApi
      .list({ role: "buyer", limit: 50 })
      .then((res) => {
        if (!cancelled) setOrders(res.data);
      })
      .catch((err) => {
        if (!cancelled) {
          setMessage(err instanceof ApiError ? err.message : "Could not load orders.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const loadHolds = () => holdsApi.mine().then((res) => setHolds(res.data)).catch(() => undefined);

  useEffect(() => {
    void loadHolds();
  }, []);

  // Đếm ngược giờ giữ hàng; hết giờ thì tải lại để khớp với server (món mở lại, bị trừ điểm).
  useEffect(() => {
    if (holds.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [holds.length]);

  useEffect(() => {
    if (!holds.some((hold) => new Date(hold.expiresAt).getTime() <= nowMs)) return;
    const timer = window.setTimeout(() => {
      void loadHolds();
      ordersApi.list({ role: "buyer", limit: 50 }).then((res) => setOrders(res.data)).catch(() => undefined);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [holds, nowMs]);

  const releaseHold = async (hold: ProductHoldItem) => {
    setHoldBusy(hold.id);
    setMessage("");
    try {
      const res = await holdsApi.release(hold.id);
      setMessage(res.message);
      setHolds((items) => items.filter((item) => item.id !== hold.id));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể huỷ giữ hàng.");
    } finally {
      setHoldBusy("");
    }
  };

  const countdown = (iso: string) => {
    const left = Math.max(0, Math.floor((new Date(iso).getTime() - nowMs) / 1000));
    const h = Math.floor(left / 3600);
    const m = Math.floor((left % 3600) / 60);
    const sec = left % 60;
    return `${h > 0 ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  };

  // Có đơn đang chờ thanh toán thì tự tải lại mỗi 5 giây để thấy khi tiền về.
  const hasUnpaid = orders.some((o) => o.status === "PENDING" && (o.paymentStatus ?? "UNPAID") === "UNPAID");
  useEffect(() => {
    if (!hasUnpaid) return;
    const timer = window.setInterval(() => {
      ordersApi.list({ role: "buyer", limit: 50 }).then((res) => setOrders(res.data)).catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [hasUnpaid]);

  const updateStatus = async (order: Order, status: OrderStatus) => {
    if (status === order.status || status === "PENDING") return;
    setUpdatingId(order.id);

    try {
      const res = await ordersApi.updateStatus(order.id, status);
      setOrders((prev) => prev.map((item) => (item.id === order.id ? res.data : item)));
      setMessage("Order status updated.");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Could not update order.");
    } finally {
      setUpdatingId(null);
    }
  };

  const reportOrder = async (order: Order) => {
    setReportingId(order.id);
    setMessage("");
    try {
      const res = await reportsApi.create({
        targetType: "ORDER",
        targetId: order.id,
        reason: `Khiếu nại đơn hàng ${order.id}`,
        description: `Sản phẩm: ${order.product?.title ?? "Order item"}`,
      });
      setMessage(res.message);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể gửi report.");
    } finally {
      setReportingId(null);
    }
  };

  return (
    <div className="opacity-0 animate-fade-in-up bg-white rounded-[20px] shadow-[0_10px_40px_-10px_rgba(43,33,24,0.07)] border border-[#dbc1b9]/30 overflow-hidden">
      <div className="p-6 border-b border-[#f2dfd1]">
        <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#231a11] mb-1">
          Orders
        </h3>
        <p className="text-sm text-[#88726c]">
          {loading ? "Loading orders..." : `${orders.length} order${orders.length !== 1 ? "s" : ""}`}
        </p>
        {message && <p className="text-sm text-[#974226] mt-2">{message}</p>}
      </div>

      {holds.filter((hold) => !hold.orderId).length > 0 && (
        <div className="border-b border-[#f2dfd1] bg-[#fff8f0] p-5 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[#8b4c09]">Đang giữ hàng · cần thanh toán</p>
          {holds
            .filter((hold) => !hold.orderId)
            .map((hold) => {
              const image = hold.product?.images?.[0];
              return (
                <div key={hold.id} className="flex flex-col sm:flex-row gap-4 rounded-2xl border border-[#f3cca0] bg-white p-4">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-[#feeadc]">
                    {image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={apiAssetUrl(image)} alt={hold.product?.title ?? "Sản phẩm"} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[#231a11]">{hold.product?.title}</p>
                    <p className="text-xs text-[#88726c]">{hold.product?.shopName}</p>
                    <p className="mt-1 font-bold text-[#974226]">{formatVND(hold.product?.price ?? 0)}</p>
                    <p className="mt-1 text-xs text-[#8b4c09]">
                      Thanh toán trong <strong className="font-mono text-sm">{countdown(hold.expiresAt)}</strong>. Quá hạn: món mở lại cho người khác và bạn bị trừ 5 điểm uy tín.
                    </p>
                  </div>
                  <div className="flex gap-2 sm:w-48 sm:flex-col sm:justify-center">
                    <Link href={`/checkout?productId=${encodeURIComponent(hold.productId)}`} className="admin-pill admin-pill-accent justify-center">
                      Thanh toán ngay
                    </Link>
                    <button className="admin-pill admin-pill-muted justify-center" disabled={holdBusy === hold.id} onClick={() => void releaseHold(hold)}>
                      Huỷ giữ
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {!loading && orders.length === 0 && holds.filter((hold) => !hold.orderId).length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-24 px-4">
          <span className="material-symbols-outlined text-[64px] text-[#dbc1b9] mb-4">
            inventory_2
          </span>
          <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold text-[#231a11] mb-2">
            No Orders Yet
          </h3>
          <p className="text-[#88726c] max-w-sm text-sm leading-relaxed">
            You haven&apos;t won any auctions or placed any orders recently.
          </p>
          <a href="/auctions" className="mt-6 px-7 py-2.5 bg-[#974226] text-white rounded-full text-sm font-semibold hover:bg-[#b65a3c] transition-colors shadow-sm">
            Explore Auctions
          </a>
        </div>
      ) : (
        <div className="divide-y divide-[#f2dfd1]">
          {orders.map((order) => {
            const product = order.product;
            const image = product?.images?.[0];
            return (
              <div key={order.id} className="p-5 flex flex-col sm:flex-row gap-4 hover:bg-[#fff8f5] transition-colors">
                <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-[#feeadc] shrink-0">
                  {image ? (
                    <Image src={apiAssetUrl(image)} alt={product?.title ?? "Order item"} fill className="object-cover" />
                  ) : (
                    <div className="admin-image-placeholder h-full">
                      <span className="material-symbols-outlined">image_not_supported</span>
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base font-semibold text-[#231a11] truncate">{product?.title ?? "Order item"}</h4>
                    {order.auctionId && (
                      <span className="px-2 py-0.5 rounded-full bg-[#ffdbd0]/70 text-[#7b2e14] text-[11px] font-semibold shrink-0">
                        Thắng đấu giá
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[#88726c] mt-1">Seller: {sellerDisplayName(order.seller)}</p>
                  <p className="font-[family-name:var(--font-playfair)] text-xl font-bold text-[#231a11] mt-3">
                    {formatVND(order.totalPrice + order.shippingFee)}
                  </p>
                  <p className="text-xs text-[#88726c] mt-2">
                    Thanh toán: {order.paymentStatus ?? "UNPAID"}
                  </p>
                  {order.paymentStatus === "PAID" && order.status === "CONFIRMED" && !order.shippingAddress && (
                    <div className="mt-3 rounded-xl border border-[#f3cca0] bg-[#fff8f0] p-3 text-xs text-[#55443d] space-y-2">
                      <p className="font-semibold text-[#8b4c09]">
                        Đơn thắng đấu giá đã thanh toán qua ví, nhưng chưa có địa chỉ nhận hàng.
                      </p>
                      <Link
                        href={`/checkout?orderId=${encodeURIComponent(order.id)}`}
                        className="inline-flex admin-pill admin-pill-accent"
                      >
                        Nhập địa chỉ nhận hàng
                      </Link>
                    </div>
                  )}
                  {(order.paymentStatus ?? "UNPAID") === "UNPAID" && order.status === "PENDING" && (
                    <div className="mt-3 rounded-xl border border-[#f3cca0] bg-[#fff8f0] p-3 text-xs text-[#55443d] space-y-2">
                      {(() => {
                        const hold = holds.find((item) => item.productId === order.productId);
                        return hold && !hold.buyerMarkedPaid ? (
                          <p className="rounded-lg bg-[#fff2de] px-2.5 py-1.5 font-semibold text-[#8b4c09]">
                            Hết hạn giữ hàng sau <span className="font-mono">{countdown(hold.expiresAt)}</span>. Chuyển khoản và bấm &quot;Tôi đã chuyển khoản&quot; trước giờ này, nếu không đơn bị huỷ và bạn bị trừ 5 điểm.
                          </p>
                        ) : null;
                      })()}
                      {order.auctionId && !order.shippingAddress ? (
                        <div className="space-y-2">
                          <p className="font-semibold text-[#8b4c09]">
                            Đơn thắng đấu giá chưa có địa chỉ nhận hàng. Bấm &quot;Thanh toán ngay&quot; để nhập địa chỉ và quét mã VietQR.
                          </p>
                          <Link
                            href={`/checkout?orderId=${encodeURIComponent(order.id)}`}
                            className="inline-flex admin-pill admin-pill-accent"
                          >
                            Thanh toán ngay
                          </Link>
                        </div>
                      ) : (
                        <>
                          <p className="font-semibold text-[#7b4a10]">Chuyển khoản trực tiếp cho người bán</p>
                          <OrderPaymentPanel order={order} />
                          <p className="text-[#88726c]">Đơn chưa thanh toán sau 24 giờ sẽ tự huỷ và bị trừ điểm uy tín. Đơn chuyển sang &quot;Đã thanh toán&quot; khi người bán xác nhận đã nhận tiền.</p>
                        </>
                      )}
                    </div>
                  )}
                </div>
                <div className="sm:w-52 flex flex-col gap-2 justify-center">
                  <span className="inline-flex justify-center px-3 py-1 rounded-full bg-[#f2dfd1] text-[#55443d] text-xs font-semibold">
                    {STATUS_LABEL[order.status] ?? order.status}
                  </span>
                  <Link href={`/orders/${order.id}`} className="admin-pill admin-pill-accent justify-center">
                    Xem chi tiết
                  </Link>
                  {order.status === "PENDING" && (order.paymentStatus ?? "UNPAID") === "UNPAID" && (
                    <button
                      className="admin-pill admin-pill-muted justify-center"
                      disabled={updatingId === order.id}
                      onClick={() => {
                        if (window.confirm("Huỷ đơn hàng này? Sản phẩm sẽ được mở lại cho người khác mua.")) updateStatus(order, "CANCELLED");
                      }}
                    >
                      Huỷ đơn
                    </button>
                  )}
                  {(order.status === "SHIPPED" || order.status === "DELIVERED") && (
                    <button
                      className="admin-pill admin-pill-green justify-center"
                      disabled={updatingId === order.id}
                      onClick={() => updateStatus(order, "COMPLETED")}
                    >
                      Đã nhận hàng, hoàn tất
                    </button>
                  )}
                  {order.status !== "COMPLETED" && order.status !== "REFUNDED" && order.status !== "CANCELLED" && (
                    <button
                      className="admin-pill admin-pill-muted justify-center"
                      disabled={reportingId === order.id}
                      onClick={() => reportOrder(order)}
                    >
                      Report
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


