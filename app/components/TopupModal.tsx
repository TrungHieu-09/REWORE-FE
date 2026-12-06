"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ApiError, walletApi, formatVnd, type WalletInfo } from "../lib/api";

type Props = {
  /** Số dư ví khả dụng tối thiểu cần có để làm tiếp việc đang dở (vd: phí đăng bán, tiền ra giá). Truyền 0 nếu chủ động nạp ví. */
  required: number;
  reason?: string;
  /** Việc sẽ tự làm tiếp sau khi nạp xong, vd: "đăng món", "ra giá". */
  action?: string;
  /** Trang nhắn tin của role hiện tại để mở chat với Admin. */
  messagesHref?: string;
  onClose: () => void;
  /** Gọi khi ví đã đủ tiền (tiền vào ví thật sự). */
  onPaid: () => void;
};

const QUICK_AMOUNTS = [50000, 100000, 200000, 500000];

/** Nạp tiền thủ công qua VietQR: chọn mức -> quét QR -> bấm báo đã chuyển khoản cho Admin duyệt, tự tiếp tục khi ví đủ tiền. */
export default function TopupModal({
  required,
  reason = "Số dư ví không đủ để thực hiện giao dịch này.",
  action = "đăng món",
  messagesHref = "/messages",
  onClose,
  onPaid,
}: Props) {
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [available, setAvailable] = useState<number | null>(null);
  const [selectedAmount, setSelectedAmount] = useState<number>(0);
  const [customInput, setCustomInput] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ transferCode: string; conversationId?: string | null; amount: number } | null>(null);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const firedRef = useRef(false);
  const initialBalanceRef = useRef<number | null>(null);

  // Tải số dư & tạo mã QR đầu tiên theo số tiền còn thiếu (hoặc mức tối thiểu).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const base = await walletApi.get();
        const avail = base.data.available ?? base.data.balance;
        const shortfall = required > 0 ? Math.max(required - avail, 0) : 50000;
        const amount = Math.max(Math.ceil(shortfall / 1000) * 1000, base.data.minTopup);
        const withQr = await walletApi.get(amount);
        if (cancelled) return;
        initialBalanceRef.current = base.data.balance;
        setBalance(base.data.balance);
        setAvailable(avail);
        setSelectedAmount(amount);
        setCustomInput(String(amount));
        setInfo(withQr.data);
      } catch {
        if (!cancelled) setError("Không tải được mã nạp tiền. Vui lòng thử lại.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [required]);

  // Kiểm tra định kỳ mỗi 3 giây: khi Admin xác nhận cộng tiền, ví đủ -> tự chạy tiếp.
  useEffect(() => {
    if (!info) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await walletApi.balance();
        const avail = res.data.available ?? res.data.balance;
        setBalance(res.data.balance);
        setAvailable(avail);
        const baseline = initialBalanceRef.current;
        const ready =
          required > 0
            ? avail >= required
            : baseline !== null && res.data.balance > baseline;
        if (ready && !firedRef.current) {
          firedRef.current = true;
          setPaid(true);
          window.dispatchEvent(new Event("rewore:wallet-changed"));
          window.setTimeout(onPaid, 1200);
        }
      } catch {
        /* thử lại lần sau */
      }
    }, 3000);
    return () => window.clearInterval(timer);
  }, [info, required, onPaid]);

  const topup = info?.topup;

  const updateAmount = async (amount: number) => {
    if (!info) return;
    const clamped = Math.max(Math.round(amount), info.minTopup);
    setSelectedAmount(clamped);
    setCustomInput(String(clamped));
    setSubmitted(null);
    setError("");
    try {
      const withQr = await walletApi.get(clamped);
      setInfo(withQr.data);
    } catch {
      setError("Không cập nhật được mã QR cho số tiền mới.");
    }
  };

  const reportTransferred = async () => {
    if (!topup || topup.amount <= 0) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await walletApi.requestTopup(topup.amount, note.trim() || undefined);
      setSubmitted({
        amount: topup.amount,
        transferCode: res.data.transferCode,
        conversationId: res.conversationId ?? info?.adminConversationId ?? null,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể gửi yêu cầu xác nhận nạp tiền.");
    } finally {
      setSubmitting(false);
    }
  };

  const copy = (text: string) => {
    try {
      void navigator.clipboard?.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* bỏ qua */
    }
  };

  const convId = submitted?.conversationId || info?.adminConversationId;
  const chatHref = convId ? `${messagesHref}?c=${encodeURIComponent(convId)}` : messagesHref;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4" onClick={paid ? undefined : onClose}>
      <div className="w-full max-w-[440px] max-h-[92vh] overflow-auto rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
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
                <h3 className="text-lg font-bold text-[#231a11]">Nạp tiền vào ví</h3>
                <p className="mt-0.5 text-xs text-[#55433d]">{reason}</p>
              </div>
              <button type="button" aria-label="Đóng" onClick={onClose} className="rounded-full p-1 text-[#88726c] hover:bg-[#f2dfd1]">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {error && <p className="mt-4 rounded-xl bg-[#ffdad6] px-4 py-3 text-xs text-[#93000a]">{error}</p>}

            {!topup ? (
              <p className="py-10 text-center text-sm text-[#88726c]">Đang tạo mã QR...</p>
            ) : (
              <>
                <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#fff8f5] px-4 py-3 text-xs">
                  <span className="text-[#55433d]">
                    Khả dụng <strong className="text-[#231a11]">{formatVnd(available ?? balance ?? 0)}</strong>
                  </span>
                  {required > 0 && (
                    <span className="text-[#55433d]">
                      Cần tối thiểu <strong className="text-[#974226]">{formatVnd(required)}</strong>
                    </span>
                  )}
                </div>

                {/* Chọn mức nạp hoặc nhập số khác */}
                <div className="mt-3 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_AMOUNTS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => void updateAmount(preset)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                          selectedAmount === preset
                            ? "bg-[#974226] text-white border-[#974226]"
                            : "bg-[#fff8f5] text-[#231a11] border-[#f2dfd1] hover:border-[#974226]"
                        }`}
                      >
                        {formatVnd(preset)}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value.replace(/[^\d]/g, ""))}
                      inputMode="numeric"
                      placeholder={`Tối thiểu ${formatVnd(info.minTopup)}`}
                      className="flex-1 rounded-xl border border-[#f2dfd1] bg-[#fff8f5] px-3 py-1.5 text-xs font-semibold focus:border-[#974226] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(customInput) || 0;
                        if (val < info.minTopup) {
                          setError(`Nạp tối thiểu ${formatVnd(info.minTopup)}.`);
                          return;
                        }
                        void updateAmount(val);
                      }}
                      className="rounded-xl border border-[#dbc1b9] px-3 py-1.5 text-xs font-semibold text-[#55433d] hover:border-[#974226] hover:text-[#974226]"
                    >
                      Cập nhật QR
                    </button>
                  </div>
                </div>

                {topup.qrUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={topup.qrUrl} alt="Mã QR nạp ví" className="mx-auto mt-3 w-52 rounded-2xl border border-[#f2dfd1] bg-white p-2" />
                )}
                <p className="mt-2 text-center text-2xl font-bold text-[#974226]">{formatVnd(topup.amount)}</p>
                <div className="mt-2 space-y-1.5 text-xs text-[#55433d]">
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Ngân hàng</span><strong>{topup.bankName}</strong></div>
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Số tài khoản</span><strong className="font-mono">{topup.accountNumber}</strong></div>
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Chủ tài khoản</span><strong>{topup.accountName}</strong></div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#88726c]">Nội dung</span>
                    <span>
                      <code className="font-mono font-bold text-[#974226]">{topup.transferContent}</code>{" "}
                      <button type="button" onClick={() => copy(topup.transferContent)} className="font-semibold text-[#974226] hover:underline">{copied ? "Đã chép" : "Sao chép"}</button>
                    </span>
                  </div>
                </div>

                {submitted ? (
                  <div className="mt-4 rounded-2xl border border-[#d6c28f] bg-[#fff8e6] p-3.5 text-xs text-[#5c4106] space-y-2">
                    <p className="font-bold flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#974226]" />
                      Đã gửi xác nhận nạp {formatVnd(submitted.amount)} cho Admin
                    </p>
                    <p>Tin nhắn đã được gửi vào hộp thư Admin. Khi Admin duyệt, cửa sổ này tự động tiếp tục {action}.</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Link
                        href={chatHref}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#974226] px-3 py-1.5 font-semibold text-white hover:bg-[#b65a3c]"
                      >
                        Mở chat với Admin
                      </Link>
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-[#dbc1b9] bg-white px-3 py-1.5 font-semibold text-[#55433d] hover:bg-[#feeadc]"
                      >
                        Đóng tạm
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Ghi chú chuyển khoản (tuỳ chọn)"
                      maxLength={200}
                      className="w-full rounded-xl border border-[#f2dfd1] bg-[#fff8f5] px-3 py-2 text-xs focus:border-[#974226] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void reportTransferred()}
                      className="w-full rounded-2xl bg-[#974226] py-2.5 text-sm font-semibold text-white hover:bg-[#b65a3c] disabled:opacity-60"
                    >
                      {submitting ? "Đang gửi xác nhận..." : "Tôi đã chuyển khoản"}
                    </button>
                    <p className="text-center text-[11px] text-[#88726c]">
                      Quét QR và chuyển đúng nội dung, rồi bấm nút trên để gửi Admin duyệt.
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
