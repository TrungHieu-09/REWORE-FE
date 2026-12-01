"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, walletApi, type WalletInfo } from "@/app/lib/api";

const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(n);
const formatTime = (value: string) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const PRESETS = [50000, 100000, 200000, 500000];
const TYPE_LABEL = { TOPUP: "Nạp tiền", LISTING_FEE: "Phí đăng bán", LISTING_REFUND: "Hoàn phí" } as const;

// Ví người bán: nạp tiền bằng chuyển khoản (tự cộng khi sàn nhận được tiền) và xem lịch sử phí đăng bán.
export default function WalletPanel() {
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [amount, setAmount] = useState(0);
  const [custom, setCustom] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async (value?: number) => {
    try {
      const res = await walletApi.get(value);
      setInfo(res.data);
      setError("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không tải được ví.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(amount || undefined);
  }, [load, amount]);

  // Khi đang hiện mã QR nạp tiền, tự kiểm tra số dư mỗi 5 giây.
  const waiting = amount > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => {
      walletApi.get(amount).then((res) => setInfo(res.data)).catch(() => undefined);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [waiting, amount]);

  const choose = (value: number) => {
    setAmount(value);
    setCustom(String(value));
  };

  const applyCustom = () => {
    const value = Number(custom.replace(/[^\d]/g, ""));
    if (!info || value < info.minTopup) {
      setError(`Nạp tối thiểu ${formatVnd(info?.minTopup ?? 10000)}.`);
      return;
    }
    setError("");
    setAmount(value);
  };

  const copy = (text: string) => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => undefined);
  };

  if (!info) return <p className="text-sm text-[#88726c]">{error || "Đang tải ví..."}</p>;
  const topup = info.topup;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-br from-[#974226] to-[#b65a3c] text-white p-6 shadow-sm">
        <p className="text-xs uppercase tracking-wider opacity-80">Số dư ví</p>
        <p className="font-[family-name:var(--font-playfair)] text-4xl font-bold mt-1">{formatVnd(info.balance)}</p>
        <p className="text-xs mt-2 opacity-90">Mỗi món đăng bán bị trừ {info.feePercent}% giá bán từ ví. Món bị admin từ chối sẽ được hoàn phí.</p>
      </div>

      <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 space-y-4">
        <h3 className="font-[family-name:var(--font-playfair)] text-xl font-semibold">Nạp tiền vào ví</h3>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => choose(value)}
              className={`px-4 py-2 rounded-full text-sm font-semibold border ${amount === value ? "bg-[#974226] text-white border-[#974226]" : "border-[#dbc1b9] text-[#55433d] hover:border-[#974226]"}`}
            >
              {formatVnd(value)}
            </button>
          ))}
          <input
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyCustom();
              }
            }}
            onBlur={() => custom && applyCustom()}
            inputMode="numeric"
            placeholder="Số khác..."
            className="w-32 px-4 py-2 rounded-full border border-[#dbc1b9] text-sm focus:outline-none focus:border-[#974226]"
          />
        </div>
        {error && <p className="text-sm text-[#ba1a1a]">{error}</p>}

        {!topup.configured ? (
          <p className="rounded-2xl bg-[#fff2de] border border-[#f3cca0] p-4 text-sm text-[#8b4c09]">Sàn chưa cấu hình tài khoản nhận tiền nạp. Vui lòng liên hệ admin.</p>
        ) : amount > 0 ? (
          <div className="flex flex-col items-center gap-2 text-center">
            {topup.qrUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={topup.qrUrl} alt="Mã QR nạp ví" className="w-56 h-auto rounded-xl bg-white border border-[#f2dfd1]" />
            )}
            <p className="text-sm">
              {topup.bankName} · <strong className="font-mono">{topup.accountNumber}</strong>
            </p>
            <p className="text-sm font-semibold">{topup.accountName}</p>
            <p className="text-xs text-[#55443d] flex items-center gap-2">
              Nội dung bắt buộc: <strong className="font-mono text-[#974226]">{topup.transferContent}</strong>
              <button type="button" onClick={() => copy(topup.transferContent)} className="text-[#974226] font-semibold hover:underline">
                {copied ? "Đã chép" : "Chép"}
              </button>
            </p>
            <p className="text-xs text-[#88726c]">
              {topup.autoDetect ? "Chuyển xong, số dư tự cập nhật trong ít phút." : "Chuyển xong, admin sẽ cộng tiền vào ví của bạn."} Giữ nguyên nội dung chuyển khoản để hệ thống nhận đúng ví.
            </p>
          </div>
        ) : (
          <p className="text-sm text-[#88726c]">Chọn số tiền để hiện mã QR chuyển khoản.</p>
        )}
      </section>

      <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6">
        <h3 className="font-[family-name:var(--font-playfair)] text-xl font-semibold mb-3">Lịch sử ví</h3>
        {info.transactions.length === 0 ? (
          <p className="text-sm text-[#88726c]">Chưa có giao dịch nào.</p>
        ) : (
          <ul className="divide-y divide-[#f2dfd1]">
            {info.transactions.map((tx) => (
              <li key={tx.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{TYPE_LABEL[tx.type]}</p>
                  <p className="text-xs text-[#88726c] truncate">
                    {tx.note || ""} · {formatTime(tx.createdAt)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`font-bold ${tx.amount >= 0 ? "text-[#556138]" : "text-[#ba1a1a]"}`}>
                    {tx.amount >= 0 ? "+" : "-"}
                    {formatVnd(Math.abs(tx.amount))}
                  </p>
                  <p className="text-[11px] text-[#88726c]">Còn {formatVnd(tx.balanceAfter)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
