"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, ordersApi, type Order, type OrderStatus } from "@/app/lib/api";

const formatVnd = (amount: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);
const formatDate = (iso?: string | null) =>
  iso ? new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }).format(new Date(iso)) : "";

const LABEL: Record<OrderStatus, string> = {
  PENDING: "Chờ người mua thanh toán",
  CONFIRMED: "Cần gửi hàng",
  PAID: "Cần gửi hàng",
  SHIPPED: "Đã gửi, chờ người mua nhận",
  DELIVERED: "Đã giao, chờ người mua xác nhận",
  COMPLETED: "Hoàn tất",
  CANCELLED: "Đã huỷ",
  REFUNDED: "Đã hoàn tiền",
};

const TONE: Record<OrderStatus, string> = {
  PENDING: "bg-[#fff2de] text-[#8b4c09]",
  CONFIRMED: "bg-[#ffdbd0] text-[#7b2e14]",
  PAID: "bg-[#ffdbd0] text-[#7b2e14]",
  SHIPPED: "bg-[#ede1d2] text-[#4d463b]",
  DELIVERED: "bg-[#ede1d2] text-[#4d463b]",
  COMPLETED: "bg-[#dae9b5] text-[#3f4b25]",
  CANCELLED: "bg-[#ffdad6] text-[#93000a]",
  REFUNDED: "bg-[#ffdad6] text-[#93000a]",
};

const shippingLines = (value?: string | null) => (value ?? "").split("\n").filter(Boolean);

export default function SellOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await ordersApi.list({ role: "seller", limit: 50 });
      setOrders(res.data);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const timer = window.setInterval(() => void load(), 10000);
    return () => window.clearInterval(timer);
  }, [load]);

  const change = async (order: Order, status: OrderStatus, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyId(order.id);
    setMessage("");
    try {
      const res = await ordersApi.updateStatus(order.id, status);
      setOrders((current) => current.map((item) => (item.id === order.id ? res.data : item)));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể cập nhật đơn.");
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
      setOrders((current) => current.map((item) => (item.id === order.id ? res.data : item)));
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể xác nhận thanh toán.");
    } finally {
      setBusyId("");
    }
  };

  if (loading) return <p className="text-sm text-[#88726c]">Đang tải...</p>;

  const toShip = orders.filter((order) => order.status === "CONFIRMED" || order.status === "PAID").length;

  return (
    <div className="space-y-4">
      {toShip > 0 && (
        <p className="rounded-xl bg-[#ffdbd0]/60 px-4 py-3 text-sm text-[#7b2e14]">
          Bạn có <strong>{toShip}</strong> đơn đã được thanh toán, cần gửi hàng. Gửi trong 3 ngày để không bị trừ điểm uy tín.
        </p>
      )}
      {message && <p className="rounded-xl bg-[#ffdad6] px-4 py-3 text-sm text-[#93000a]" role="status">{message}</p>}

      {orders.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#dbc1b9] p-10 text-center text-[#88726c]">
          <span className="material-symbols-outlined text-[48px] text-[#dbc1b9] block mb-2">local_shipping</span>
          <p className="text-sm">Chưa có đơn nào. Khi có người mua, đơn sẽ hiện ở đây.</p>
        </div>
      ) : (
        orders.map((order) => {
          const payout = order.sellerPayoutAmount ?? order.totalPrice;
          const lines = shippingLines(order.shippingAddress);
          return (
            <div key={order.id} className="bg-white rounded-2xl border border-[#f2dfd1] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-semibold">{order.product?.title ?? "Món đồ"}</h4>
                    {order.auctionId && (
                      <span className="px-2.5 py-0.5 rounded-full bg-[#ffdbd0]/70 text-[#7b2e14] text-[11px] font-semibold">
                        Thắng đấu giá
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#88726c]">Đơn RW-{order.id.slice(-8).toUpperCase()} · {formatDate(order.createdAt)}</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${TONE[order.status]}`}>{LABEL[order.status]}</span>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <div className="rounded-xl bg-[#fff8f5] border border-[#f2dfd1] p-3">
                  <p className="text-xs font-bold text-[#55433d] mb-1">Giao tới</p>
                  {lines.length ? lines.map((line) => <p key={line} className="text-[#231a11]">{line}</p>) : <p className="text-[#88726c]">Chưa có</p>}
                  {order.note && <p className="mt-1 text-xs text-[#88726c]">Ghi chú: {order.note}</p>}
                </div>
                <div className="rounded-xl bg-[#fff8f5] border border-[#f2dfd1] p-3 space-y-1">
                  <div className="flex justify-between font-bold"><span>Tiền người mua chuyển</span><span className="text-[#974226]">{formatVnd(order.totalPrice + order.shippingFee)}</span></div>
                  <p className="text-[11px] text-[#88726c] pt-1">
                    {order.paymentStatus === "PAID"
                      ? order.shippingAddress
                        ? "Bạn đã xác nhận nhận tiền."
                        : "Đã thanh toán qua ví — đang chờ người thắng nhập địa chỉ nhận hàng."
                      : order.buyerMarkedPaidAt
                      ? "Người mua báo đã chuyển khoản. Kiểm tra tài khoản ngân hàng rồi bấm “Đã nhận tiền”."
                      : order.auctionId && !order.shippingAddress
                      ? "Người thắng đấu giá đang nhập địa chỉ nhận hàng và chuẩn bị chuyển khoản."
                      : "Đang chờ người mua chuyển khoản vào tài khoản của bạn."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {(order.status === "CONFIRMED" || order.status === "PAID") && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => change(order, "SHIPPED", "Xác nhận bạn đã gửi hàng cho người mua?")}
                    className="px-5 py-2 rounded-full bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c] disabled:opacity-60"
                  >
                    Đã gửi hàng
                  </button>
                )}
                {order.status === "PENDING" && order.paymentStatus !== "PAID" && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => confirmPayment(order)}
                    className="px-5 py-2 rounded-full bg-[#556138] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-60"
                  >
                    Đã nhận tiền
                  </button>
                )}
                {order.status === "PENDING" && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => change(order, "CANCELLED", "Huỷ đơn này? Món đồ sẽ được mở bán lại.")}
                    className="px-5 py-2 rounded-full border border-[#dbc1b9] text-sm font-semibold text-[#55433d] hover:bg-[#feeadc] disabled:opacity-60"
                  >
                    Huỷ đơn
                  </button>
                )}
                {(order.status === "CONFIRMED" || order.status === "PAID") && (
                  <button
                    disabled={busyId === order.id}
                    onClick={() => change(order, "CANCELLED", "Huỷ đơn đã thanh toán: bạn phải tự hoàn tiền cho người mua và bị trừ điểm uy tín. Vẫn huỷ?")}
                    className="px-5 py-2 rounded-full text-sm font-semibold text-[#ba1a1a] hover:bg-[#ffdad6] disabled:opacity-60"
                  >
                    Huỷ và hoàn tiền
                  </button>
                )}
                {order.product && (
                  <Link href={`/products/${order.product.id}`} className="px-5 py-2 rounded-full border border-[#dbc1b9] text-sm font-semibold hover:bg-[#feeadc]">
                    Xem món đồ
                  </Link>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
