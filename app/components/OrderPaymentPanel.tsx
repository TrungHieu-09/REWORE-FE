"use client";

import { useEffect, useState } from "react";
import BankQr from "@/app/components/BankQr";
import { ApiError, ordersApi, type Order, type OrderPaymentInfo } from "@/app/lib/api";

const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(n);

// Thanh toán một đơn: người mua chuyển khoản thẳng vào tài khoản của người bán rồi báo "đã chuyển khoản".
export default function OrderPaymentPanel({ order, onChange }: { order: Order; onChange?: (order: Order) => void }) {
  const [info, setInfo] = useState<OrderPaymentInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [markedAt, setMarkedAt] = useState<string | null>(order.buyerMarkedPaidAt ?? null);

  useEffect(() => {
    let cancelled = false;
    ordersApi
      .paymentInfoFor(order.id)
      .then((res) => !cancelled && setInfo(res.data))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [order.id]);

  const markPaid = async () => {
    setBusy(true);
    setMessage("");
    try {
      const res = await ordersApi.buyerPaid(order.id);
      setMarkedAt(res.data.buyerMarkedPaidAt ?? new Date().toISOString());
      onChange?.(res.data);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể gửi thông báo.");
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <p className="text-sm text-[#8b4c09]">Không tải được thông tin thanh toán. Vui lòng tải lại trang.</p>;
  if (!info) return <p className="text-sm text-[#88726c]">Đang tải thông tin thanh toán...</p>;
  if (!info.configured) {
    return (
      <p className="rounded-2xl bg-[#fff2de] border border-[#f3cca0] p-4 text-sm text-[#8b4c09]">
        Người bán chưa cập nhật tài khoản ngân hàng. Hãy nhắn tin cho {info.shopName || "người bán"} để được hướng dẫn.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-center text-xs text-[#55433d]">
        Chuyển khoản trực tiếp cho <strong>{info.shopName || "người bán"}</strong>. Quét mã bằng app ngân hàng, số tiền và nội dung đã điền sẵn.
      </p>
      <BankQr info={info} amount={info.amount} memo={info.transferContent} />
      <p className="text-center text-sm">
        Số tiền: <strong>{formatVnd(info.amount)}</strong>
      </p>
      {markedAt ? (
        <p className="rounded-xl bg-[#dae9b5]/60 text-[#3f4b25] text-xs px-4 py-3 text-center">
          Đã báo cho người bán. Đơn sẽ chuyển sang &quot;Đã thanh toán&quot; khi người bán xác nhận đã nhận tiền.
        </p>
      ) : (
        <button
          type="button"
          onClick={markPaid}
          disabled={busy}
          className="w-full py-3 rounded-full bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c] disabled:opacity-60"
        >
          {busy ? "Đang gửi..." : "Tôi đã chuyển khoản"}
        </button>
      )}
      {message && <p className="text-xs text-[#ba1a1a] text-center">{message}</p>}
    </div>
  );
}
