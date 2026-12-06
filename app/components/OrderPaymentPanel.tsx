"use client";

import { useEffect, useState } from "react";
import BankQr from "@/app/components/BankQr";
import { ApiError, ordersApi, type Order, type OrderPaymentInfo, type PaymentInfo } from "@/app/lib/api";

const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(n);

type ResolvedPaymentInfo = PaymentInfo & {
  payeeType: "SELLER" | "PLATFORM";
  shopName?: string;
  amount: number;
  transferContent: string;
};

// Thanh toán một đơn: ưu tiên luồng chuyển khoản trực tiếp theo đơn nếu BE hỗ trợ, ngược lại fallback về QR Escrow của sàn.
export default function OrderPaymentPanel({ order, onChange }: { order: Order; onChange?: (order: Order) => void }) {
  const [info, setInfo] = useState<ResolvedPaymentInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [markedAt, setMarkedAt] = useState<string | null>(order.buyerMarkedPaidAt ?? null);
  const [proofUploaded, setProofUploaded] = useState(Boolean(order.qrCodeRef));

  useEffect(() => {
    let cancelled = false;
    ordersApi
      .paymentInfoFor(order.id)
      .then((res) => {
        if (!cancelled) setInfo(res.data as OrderPaymentInfo);
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 404) {
          try {
            const escrow = await ordersApi.paymentInfo();
            if (!cancelled) {
              const p = escrow.data;
              setInfo({
                ...p,
                payeeType: "PLATFORM",
                amount: order.totalPrice + (order.shippingFee ?? 0),
                transferContent: `${p.memoPrefix ?? "RW-"}${order.id.slice(-8).toUpperCase()}`,
              });
            }
            return;
          } catch {
            // ignore and set failed below
          }
        }
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [order.id, order.shippingFee, order.totalPrice]);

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

  const handleProofUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await ordersApi.uploadPaymentProof(order.id, file);
      setProofUploaded(true);
      onChange?.(res.data);
      setMessage("Đã tải lên ảnh xác nhận chuyển khoản.");
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể tải lên biên lai.");
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <p className="text-sm text-[#8b4c09]">Không tải được thông tin thanh toán. Vui lòng tải lại trang.</p>;
  if (!info) return <p className="text-sm text-[#88726c]">Đang tải thông tin thanh toán...</p>;
  if (!info.configured) {
    return (
      <p className="rounded-2xl bg-[#fff2de] border border-[#f3cca0] p-4 text-sm text-[#8b4c09]">
        {info.payeeType === "PLATFORM"
          ? "Chưa cấu hình tài khoản ngân hàng nhận tiền của sàn. Vui lòng liên hệ Admin hoặc nhắn tin cho shop."
          : `Người bán chưa cập nhật tài khoản ngân hàng. Hãy nhắn tin cho ${info.shopName || "người bán"} để được hướng dẫn.`}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-center text-xs text-[#55433d]">
        {info.payeeType === "PLATFORM" ? (
          <>Chuyển khoản qua <strong>REWORE Escrow</strong>. Quét mã bằng app ngân hàng, số tiền và nội dung đã điền sẵn.</>
        ) : (
          <>Chuyển khoản trực tiếp cho <strong>{info.shopName || "người bán"}</strong>. Quét mã bằng app ngân hàng, số tiền và nội dung đã điền sẵn.</>
        )}
      </p>
      <BankQr info={info} amount={info.amount} memo={info.transferContent} />
      <p className="text-center text-sm">
        Số tiền: <strong>{formatVnd(info.amount)}</strong>
      </p>
      {info.payeeType === "PLATFORM" ? (
        <div className="space-y-2 text-center">
          {proofUploaded && (
            <p className="rounded-xl bg-[#dae9b5]/60 text-[#3f4b25] text-xs px-4 py-2.5">
              Đã gửi ảnh biên lai chuyển khoản. Admin sẽ kiểm tra và xác nhận đơn.
            </p>
          )}
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#974226] text-white text-xs font-semibold hover:bg-[#b65a3c] cursor-pointer">
            <span className="material-symbols-outlined text-[16px]">upload</span>
            <span>{busy ? "Đang tải..." : proofUploaded ? "Tải lại ảnh biên lai" : "Gửi ảnh biên lai chuyển khoản"}</span>
            <input type="file" accept="image/*" onChange={handleProofUpload} disabled={busy} className="sr-only" />
          </label>
        </div>
      ) : markedAt ? (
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
