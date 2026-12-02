"use client";

import { useEffect, useRef, useState } from "react";
import { walletApi, formatVnd, type WalletInfo } from "../lib/api";

type Props = {
  /** Số dư ví tối thiểu cần có để làm tiếp việc đang dở (vd: phí đăng bán). */
  required: number;
  reason?: string;
  /** Việc sẽ tự làm tiếp sau khi nạp xong, vd: "đăng món", "ra giá". */
  action?: string;
  onClose: () => void;
  /** Gọi khi ví đã đủ tiền (tiền vào ví thật sự). */
  onPaid: () => void;
};

/** Hết tiền trong ví giữa chừng: hiện mã QR nạp đúng số còn thiếu, tự phát hiện khi tiền vào rồi làm tiếp. */
export default function TopupModal({ required, reason = "Số dư ví không đủ để thanh toán phí đăng bán.", action = "đăng món", onClose, onPaid }: Props) {
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const firedRef = useRef(false);

  // Lấy số dư hiện tại, tính số còn thiếu rồi xin mã QR đúng số tiền đó.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const base = await walletApi.get();
        const shortfall = Math.max(required - base.data.balance, 0);
        const amount = Math.max(Math.ceil(shortfall / 1000) * 1000, base.data.minTopup);
        const withQr = await walletApi.get(amount);
        if (cancelled) return;
        setBalance(base.data.balance);
        setInfo(withQr.data);
      } catch {
        if (!cancelled) setError("Không tải được mã nạp tiền. Vui lòng thử lại.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [required]);

  // Tự kiểm tra: tiền vào ví là chạy tiếp, không cần bấm gì.
  useEffect(() => {
    if (!info) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await walletApi.balance();
        setBalance(res.data.balance);
        if (res.data.balance >= required && !firedRef.current) {
          firedRef.current = true;
          setPaid(true);
          window.dispatchEvent(new Event("rewore:wallet-changed"));
          window.setTimeout(onPaid, 1400);
        }
      } catch {
        /* thử lại lần sau */
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [info, required, onPaid]);

  const topup = info?.topup;
  const copy = (text: string) => {
    try {
      void navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* bỏ qua */
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4" onClick={paid ? undefined : onClose}>
      <div className="w-full max-w-[420px] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {paid ? (
          <div className="py-6 text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#e6efd2] text-[#3d4a22]">
              <span className="material-symbols-outlined text-[36px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
            </span>
            <h3 className="mt-4 text-xl font-bold text-[#231a11]">Nạp tiền thành công</h3>
            <p className="mt-1 text-sm text-[#55433d]">Đang tiếp tục {action} cho bạn...</p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#231a11]">Nạp thêm tiền vào ví</h3>
                <p className="mt-0.5 text-xs text-[#55433d]">{reason}</p>
              </div>
              <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-full p-1 text-[#88726c] hover:bg-[#f2dfd1]">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {error ? (
              <p className="mt-5 rounded-xl bg-[#ffdad6] px-4 py-3 text-sm text-[#93000a]">{error}</p>
            ) : !topup ? (
              <p className="py-10 text-center text-sm text-[#88726c]">Đang tạo mã QR...</p>
            ) : !topup.configured ? (
              <p className="mt-5 rounded-xl bg-[#fff2de] px-4 py-3 text-sm text-[#8b4c09]">Chưa cấu hình tài khoản nhận tiền của sàn. Hãy liên hệ admin để nạp ví.</p>
            ) : (
              <>
                <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#fff8f5] px-4 py-3 text-xs">
                  <span className="text-[#55433d]">Số dư ví <strong className="text-[#231a11]">{formatVnd(balance ?? 0)}</strong></span>
                  <span className="text-[#55433d]">Cần tối thiểu <strong className="text-[#974226]">{formatVnd(required)}</strong></span>
                </div>
                {topup.qrUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={topup.qrUrl} alt="Mã QR nạp ví" className="mx-auto mt-4 w-56 rounded-2xl border border-[#f2dfd1] bg-white p-2" />
                )}
                <p className="mt-2 text-center text-2xl font-bold text-[#974226]">{formatVnd(topup.amount)}</p>
                <div className="mt-2 space-y-1.5 text-xs text-[#55433d]">
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Ngân hàng</span><strong>{topup.bankName}</strong></div>
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Số tài khoản</span><strong className="font-mono">{topup.accountNumber}</strong></div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#88726c]">Nội dung</span>
                    <span>
                      <code className="font-mono font-bold text-[#974226]">{topup.transferContent}</code>{" "}
                      <button type="button" onClick={() => copy(topup.transferContent)} className="font-semibold text-[#974226] hover:underline">{copied ? "Đã chép" : "Sao chép"}</button>
                    </span>
                  </div>
                </div>
                <p className="mt-4 flex items-center justify-center gap-2 text-xs text-[#88726c]">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#974226]" />
                  Chuyển khoản xong, hệ thống tự nhận tiền và {action} cho bạn
                </p>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
