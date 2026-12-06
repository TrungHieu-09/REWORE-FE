"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import BankSelect from "@/app/components/BankSelect";
import { ApiError, walletApi, type WalletInfo } from "@/app/lib/api";

const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(n);
const formatTime = (value: string) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
const PRESETS = [50000, 100000, 200000, 500000];
const TYPE_LABEL = {
  TOPUP: "Nạp tiền",
  LISTING_FEE: "Phí đăng bán",
  LISTING_REFUND: "Hoàn phí đăng bán",
  WITHDRAWAL: "Rút tiền",
  WITHDRAWAL_REFUND: "Hoàn tiền rút",
  AUCTION_FORFEIT: "Mất cọc đấu giá",
  AUCTION_COMPENSATION: "Bồi thường đấu giá",
  AUCTION_HOLD: "Giữ tiền cược đấu giá",
  AUCTION_REFUND: "Hoàn tiền cược đấu giá",
  AUCTION_PAYMENT: "Trả tiền đấu giá",
  AUCTION_SALE: "Bán đấu giá",
} as const;
const WITHDRAW_STATUS = {
  PENDING: { label: "Chờ chuyển khoản", tone: "bg-[#fff2de] text-[#8b4c09]" },
  COMPLETED: { label: "Đã chuyển", tone: "bg-[#dae9b5]/70 text-[#3f4b25]" },
  REJECTED: { label: "Bị từ chối", tone: "bg-[#ffdad6] text-[#93000a]" },
} as const;
const TOPUP_STATUS = {
  PENDING: { label: "Chờ Admin duyệt", tone: "bg-[#fff2de] text-[#8b4c09]" },
  APPROVED: { label: "Đã cộng ví", tone: "bg-[#dae9b5]/70 text-[#3f4b25]" },
  REJECTED: { label: "Bị từ chối", tone: "bg-[#ffdad6] text-[#93000a]" },
} as const;

type Mode = "topup" | "withdraw";

const dayKey = (value: string) => new Date(value).toDateString();
const dayLabel = (value: string) => {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "Hôm nay";
  if (date.toDateString() === yesterday.toDateString()) return "Hôm qua";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
};
const timeOnly = (value: string) => new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(new Date(value));

// Ví người dùng / người bán: nạp tiền thủ công qua VietQR -> Admin duyệt, rút tiền về ngân hàng -> Admin chuyển lại.
export default function WalletPanel({ audience = "seller" }: { audience?: "seller" | "user" }) {
  const isUser = audience === "user";
  const messagesHref = audience === "seller" ? "/seller/messages" : "/messages";
  const [bankForm, setBankForm] = useState({ bankName: "", accountNumber: "", accountName: "" });
  const [info, setInfo] = useState<WalletInfo | null>(null);
  const [mode, setMode] = useState<Mode>("topup");
  const [amount, setAmount] = useState(0); // số tiền đã xác nhận (đang hiện QR)
  const [draft, setDraft] = useState(0); // số tiền đang chọn, chưa xác nhận
  const [custom, setCustom] = useState("");
  const [topupNote, setTopupNote] = useState("");
  const [topupSubmitted, setTopupSubmitted] = useState<{ amount: number; transferCode: string; conversationId?: string | null } | null>(null);
  const [baseline, setBaseline] = useState(0);
  const [success, setSuccess] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [withdrawInput, setWithdrawInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeConvId, setNoticeConvId] = useState<string | null>(null);
  const [bankEditing, setBankEditing] = useState(false);

  const load = useCallback(async (value?: number) => {
    try {
      const res = await walletApi.get(value);
      setInfo(res.data);
      return res.data;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không tải được ví.");
      return null;
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(amount || undefined);
  }, [load, amount]);

  // Đang hiện mã QR nạp tiền thì hỏi server mỗi 4 giây; khi Admin duyệt cộng tiền sẽ báo thành công ngay.
  const waiting = mode === "topup" && amount > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => {
      walletApi
        .get(amount)
        .then((res) => {
          setInfo(res.data);
          if (res.data.balance > baseline) {
            window.dispatchEvent(new Event("rewore:wallet-changed"));
            setSuccess(res.data.balance - baseline);
            setAmount(0);
            setDraft(0);
            setCustom("");
            setTopupNote("");
            setTopupSubmitted(null);
          }
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [waiting, amount, baseline]);

  const checkNow = async () => {
    if (!info || amount <= 0) return;
    setError("");
    setBusy(true);
    try {
      const res = await walletApi.requestTopup(amount, topupNote.trim() || undefined);
      const convId = res.conversationId ?? info.adminConversationId ?? null;
      setTopupSubmitted({ amount, transferCode: res.data.transferCode, conversationId: convId });
      setNotice(res.message);
      setNoticeConvId(convId);
      await load(amount);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể gửi yêu cầu xác nhận chuyển khoản.");
    } finally {
      setBusy(false);
    }
  };

  const closeSuccess = () => setSuccess(0);

  const startTopup = (value: number) => {
    if (!info) return;
    if (!value || value < info.minTopup) {
      setError(`Nạp tối thiểu ${formatVnd(info.minTopup)}.`);
      return;
    }
    setError("");
    setNotice("");
    setNoticeConvId(null);
    setSuccess(0);
    setTopupSubmitted(null);
    setBaseline(info.balance);
    setAmount(value);
    setDraft(value);
    setCustom(String(value));
  };

  // Chọn mức nhanh hoặc gõ số khác chỉ cập nhật số tiền nháp; mã QR chỉ hiện sau khi bấm Xác nhận.
  const pickAmount = (value: number) => {
    setAmount(0);
    setError("");
    setDraft(value);
    setCustom(String(value));
  };

  const typeAmount = (text: string) => {
    const digits = text.replace(/[^\d]/g, "");
    setAmount(0);
    setError("");
    setDraft(Number(digits) || 0);
    setCustom(digits);
  };

  const resetTopup = () => {
    setAmount(0);
    setError("");
    setTopupSubmitted(null);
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

  const getWithdrawValidationError = () => {
    if (!info) return "Đang tải ví...";
    const currentBank = info.withdrawBank;
    const usingForm = !currentBank.configured || bankEditing;
    const activeBank = usingForm
      ? {
          bankName: bankForm.bankName.trim(),
          accountNumber: bankForm.accountNumber.replace(/\s+/g, "").trim(),
          accountName: bankForm.accountName.trim(),
        }
      : {
          bankName: currentBank.bankName.trim(),
          accountNumber: currentBank.accountNumber.replace(/\s+/g, "").trim(),
          accountName: currentBank.accountName.trim(),
        };

    if (!activeBank.bankName || activeBank.bankName.length < 2) return "Chọn ngân hàng nhận tiền";
    if (!/^[0-9]{6,25}$/.test(activeBank.accountNumber)) return "Nhập số tài khoản hợp lệ (6–25 chữ số)";
    if (!activeBank.accountName || activeBank.accountName.length < 2) return "Nhập đầy đủ tên chủ tài khoản";

    const value = Number(withdrawInput.replace(/[^\d]/g, "")) || 0;
    const spendable = info.available ?? info.balance;
    if (value < info.minWithdraw) return `Nhập số tiền rút tối thiểu ${formatVnd(info.minWithdraw)}`;
    if (value > spendable) {
      return spendable < info.balance
        ? `Số tiền vượt quá mức khả dụng (${formatVnd(spendable)})`
        : "Số tiền vượt quá số dư ví hiện tại";
    }
    return "";
  };

  const submitWithdraw = async () => {
    if (!info) return;
    const invalid = getWithdrawValidationError();
    if (invalid) {
      setError(invalid);
      return;
    }
    const value = Number(withdrawInput.replace(/[^\d]/g, ""));
    setError("");
    setNotice("");
    setNoticeConvId(null);
    const usingForm = !info.withdrawBank.configured || bankEditing;
    setBusy(true);
    try {
      const res = await walletApi.withdraw(
        value,
        usingForm
          ? {
              bankName: bankForm.bankName.trim(),
              accountNumber: bankForm.accountNumber.replace(/\s+/g, "").trim(),
              accountName: bankForm.accountName.trim().toUpperCase(),
            }
          : undefined
      );
      setBankEditing(false);
      setNotice(res.message);
      setNoticeConvId(res.conversationId ?? info.adminConversationId ?? null);
      setWithdrawInput("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể gửi yêu cầu rút tiền.");
    } finally {
      setBusy(false);
    }
  };

  if (!info) {
    return (
      <div className="bg-white rounded-3xl border border-[#dbc1b9]/40 p-10 flex flex-col items-center gap-3 text-center">
        <span className="material-symbols-outlined text-4xl text-[#974226] animate-spin">progress_activity</span>
        <p className="text-sm text-[#88726c]">{error || "Đang tải ví..."}</p>
      </div>
    );
  }
  const topup = info.topup;
  const bank = info.withdrawBank;
  const totalIn = info.transactions.filter((tx) => tx.amount > 0).reduce((sum, tx) => sum + tx.amount, 0);
  const totalOut = info.transactions.filter((tx) => tx.amount < 0).reduce((sum, tx) => sum + Math.abs(tx.amount), 0);

  return (
    <div className="space-y-6">
      {/* Balance hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#392e25] via-[#4a3426] to-[#974226] text-white p-6 sm:p-8 shadow-[0_18px_40px_-16px_rgba(57,46,37,0.55)]">
        <div className="pointer-events-none absolute -right-16 -top-16 w-64 h-64 rounded-full bg-white/[0.07]" />
        <div className="pointer-events-none absolute -right-4 bottom-[-70px] w-48 h-48 rounded-full bg-white/[0.05]" />

        <div className="relative">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#ffdbd0]">
            <span className="material-symbols-outlined text-[16px]">account_balance_wallet</span>
            Số dư ví
          </p>
          <p className="tabular-nums text-4xl sm:text-5xl font-bold tracking-tight mt-2">{formatVnd(info.balance)}</p>
          <p className="text-xs text-[#ffeee1]/80 mt-2 max-w-md leading-relaxed">
            {isUser
              ? (info.depositPercent ?? 0) > 0
                ? (info.depositPercent ?? 0) >= 100
                  ? "Ra giá đấu giá: tiền được trừ từ ví và giữ trong phiên; bị vượt giá vẫn giữ, ra giá tiếp chỉ nộp thêm phần chênh. Hết phiên người thua được hoàn lại."
                  : `Ví dùng làm tiền cọc khi ra giá đấu giá (${info.depositPercent}% giá ra). Không thắng sẽ được hoàn lại khi phiên kết thúc.`
                : "Ví lưu số dư của bạn: nạp tiền bằng QR và rút về ngân hàng khi cần."
              : `Ví dùng để trả phí sàn ${info.feePercent}% khi đăng bán. Tiền bán hàng người mua chuyển thẳng vào tài khoản ngân hàng của bạn.`}
          </p>
          {(info.heldInAuctions ?? info.locked ?? 0) > 0 && (
            <p className="mt-2 inline-flex rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-[#ffeee1]">
              Đang giữ cược trong đấu giá {formatVnd(info.heldInAuctions ?? info.locked ?? 0)} · khả dụng{" "}
              {formatVnd(info.available ?? info.balance)}
            </p>
          )}
        </div>

        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:gap-4">
          {(["topup", "withdraw"] as const).map((key) => {
            const active = mode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setMode(key);
                  setError("");
                  setNotice("");
                  setNoticeConvId(null);
                }}
                className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition-all ${
                  active ? "bg-white text-[#231a11] shadow-lg" : "bg-white/12 text-white border border-white/15 hover:bg-white/20"
                }`}
              >
                <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${active ? "bg-[#ffdbd0] text-[#974226]" : "bg-white/15"}`}>
                  <span className="material-symbols-outlined text-[24px]">{key === "topup" ? "add_card" : "payments"}</span>
                </span>
                <span>
                  <span className="block text-sm font-bold">{key === "topup" ? "Nạp tiền" : "Rút tiền"}</span>
                  <span className={`block text-[11px] ${active ? "text-[#88726c]" : "text-white/70"}`}>
                    {key === "topup" ? "Quét QR, Admin duyệt" : "Về tài khoản ngân hàng"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#ffeee1]/80">
          <span>Đã nạp: <strong className="tabular-nums text-white">{formatVnd(totalIn)}</strong></span>
          <span>Đã chi: <strong className="tabular-nums text-white">{formatVnd(totalOut)}</strong></span>
        </div>
      </section>

      {/* Action card */}
      <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-[0_8px_30px_-14px_rgba(35,26,17,0.12)] p-6 sm:p-7 space-y-5">
        {notice && (
          <div className="rounded-2xl bg-[#dae9b5]/70 text-[#3f4b25] px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2" role="status">
            <span>{notice}</span>
            <Link
              href={noticeConvId ? `${messagesHref}?c=${encodeURIComponent(noticeConvId)}` : messagesHref}
              className="inline-flex items-center gap-1 rounded-xl bg-[#3f4b25] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              Mở tin nhắn với Admin
            </Link>
          </div>
        )}
        {error && (
          <p className="rounded-2xl bg-[#ffdad6] text-[#93000a] px-4 py-3 text-sm flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px]">error</span>
            {error}
          </p>
        )}

        {mode === "topup" ? (
          <>
            <div>
              <h3 className="font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#231a11]">Nạp tiền vào ví</h3>
              <p className="text-xs text-[#88726c] mt-0.5">Chọn nhanh một mức hoặc nhập số khác rồi nhấn Enter.</p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              {PRESETS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => pickAmount(value)}
                  className={`px-5 py-2.5 rounded-2xl text-sm font-bold border-2 transition-all ${
                    draft === value
                      ? "bg-[#974226] text-white border-[#974226] shadow-md scale-[1.03]"
                      : "bg-[#fff8f5] border-[#f2dfd1] text-[#231a11] hover:border-[#974226] hover:bg-white"
                  }`}
                >
                  {formatVnd(value)}
                </button>
              ))}
              <input
                value={custom}
                onChange={(e) => typeAmount(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    startTopup(draft);
                  }
                }}
                inputMode="numeric"
                placeholder="Nhập số khác"
                className="w-40 px-4 py-2.5 rounded-2xl border-2 border-[#f2dfd1] bg-[#fff8f5] text-sm font-semibold placeholder:font-normal focus:outline-none focus:border-[#974226] focus:bg-white transition-colors"
              />
            </div>

            {topup.configured && amount === 0 && (
              <button
                type="button"
                disabled={draft <= 0}
                onClick={() => startTopup(draft)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-2xl bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c] disabled:opacity-45 disabled:cursor-not-allowed shadow-sm transition-colors"
              >
                <span className="material-symbols-outlined text-[19px]">qr_code_2</span>
                Tạo mã QR nạp tiền
              </button>
            )}

            {amount > 0 ? null : (
              <div className="flex items-center gap-3 rounded-2xl border border-dashed border-[#dbc1b9] bg-[#fff8f5] px-4 py-4 text-sm text-[#88726c]">
                <span className="material-symbols-outlined text-[#dbc1b9] text-3xl">qr_code_2</span>
                Chọn số tiền rồi nhấn Tạo mã QR nạp tiền để lấy mã chuyển khoản cho Admin duyệt.
              </div>
            )}

            {info.topupRequests && info.topupRequests.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#88726c]">Yêu cầu nạp tiền gần đây</p>
                  <Link
                    href={info.adminConversationId ? `${messagesHref}?c=${encodeURIComponent(info.adminConversationId)}` : messagesHref}
                    className="text-xs font-semibold text-[#974226] hover:underline"
                  >
                    Nhắn tin Admin
                  </Link>
                </div>
                <ul className="divide-y divide-[#f2dfd1] rounded-2xl border border-[#f2dfd1] overflow-hidden">
                  {info.topupRequests.map((item) => {
                    const st = TOPUP_STATUS[item.status];
                    return (
                      <li key={item.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm bg-white">
                        <div className="min-w-0">
                          <p className="font-bold tabular-nums">{formatVnd(item.amount)}</p>
                          <p className="text-xs text-[#88726c] truncate">
                            {item.transferCode} · {formatTime(item.createdAt)}
                            {item.status === "REJECTED" && item.note ? ` · ${item.note}` : ""}
                          </p>
                        </div>
                        <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${st.tone}`}>{st.label}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        ) : (
          <>
            <div>
              <h3 className="font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#231a11]">Rút tiền về ngân hàng</h3>
              <p className="text-xs text-[#88726c] mt-0.5">
                Tối thiểu {formatVnd(info.minWithdraw)} mỗi lần rút · Khả dụng: <strong className="text-[#231a11]">{formatVnd(info.available ?? info.balance)}</strong>
              </p>
            </div>

            {!bank.configured || bankEditing ? (
              <div className="rounded-2xl border border-[#f2dfd1] bg-[#fff8f5] p-4 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#88726c]">
                  Tài khoản nhận tiền <span className="text-[#974226]">(Bắt buộc điền đủ)</span>
                </p>
                <BankSelect
                  value={bankForm.bankName}
                  onChange={(v) => setBankForm({ ...bankForm, bankName: v })}
                  className="w-full px-4 py-2.5 rounded-2xl border-2 border-[#f2dfd1] bg-white text-sm focus:outline-none focus:border-[#974226]"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    value={bankForm.accountNumber}
                    onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value.replace(/[^\d]/g, "") })}
                    inputMode="numeric"
                    maxLength={25}
                    placeholder="Số tài khoản (6–25 số)"
                    className="px-4 py-2.5 rounded-2xl border-2 border-[#f2dfd1] bg-white text-sm font-mono focus:outline-none focus:border-[#974226]"
                  />
                  <input
                    value={bankForm.accountName}
                    onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value.toUpperCase() })}
                    maxLength={80}
                    placeholder="Tên chủ tài khoản"
                    className="px-4 py-2.5 rounded-2xl border-2 border-[#f2dfd1] bg-white text-sm focus:outline-none focus:border-[#974226]"
                  />
                </div>
                {bank.configured && (
                  <button type="button" onClick={() => setBankEditing(false)} className="text-xs font-semibold text-[#974226] hover:underline">
                    Dùng lại tài khoản đã lưu
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-2xl bg-[#fff8f5] border border-[#f2dfd1] p-4">
                <span className="w-11 h-11 rounded-xl bg-[#ffdbd0] text-[#974226] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined">account_balance</span>
                </span>
                <div className="text-sm min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#88726c]">Chuyển về</p>
                  <p className="font-semibold text-[#231a11]">{bank.bankName} · <span className="font-mono">{bank.accountNumber}</span></p>
                  <p className="text-[#55433d] truncate">{bank.accountName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBankForm({
                      bankName: bank.bankName,
                      accountNumber: bank.accountNumber,
                      accountName: bank.accountName,
                    });
                    setBankEditing(true);
                  }}
                  className="ml-auto text-xs font-semibold text-[#974226] hover:underline"
                >
                  Đổi
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              <input
                value={withdrawInput}
                onChange={(e) => setWithdrawInput(e.target.value.replace(/[^\d]/g, ""))}
                inputMode="numeric"
                placeholder={`Số tiền (tối thiểu ${info.minWithdraw.toLocaleString("vi-VN")})`}
                className="flex-1 min-w-[200px] px-4 py-2.5 rounded-2xl border-2 border-[#f2dfd1] bg-[#fff8f5] text-sm font-semibold placeholder:font-normal focus:outline-none focus:border-[#974226] focus:bg-white transition-colors"
              />
              <button
                type="button"
                onClick={() => setWithdrawInput(String(Math.floor(info.available ?? info.balance)))}
                className="px-4 py-2.5 rounded-2xl border-2 border-[#f2dfd1] text-sm font-semibold text-[#55433d] hover:border-[#974226] transition-colors"
              >
                Rút hết
              </button>
              <button
                type="button"
                disabled={busy || Boolean(getWithdrawValidationError())}
                onClick={submitWithdraw}
                className="px-6 py-2.5 rounded-2xl bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c] disabled:opacity-45 disabled:cursor-not-allowed shadow-sm transition-colors"
              >
                {busy ? "Đang gửi..." : "Gửi yêu cầu rút"}
              </button>
            </div>
            {getWithdrawValidationError() && (
              <p className="text-xs font-medium text-[#8b4c09]">
                Cần hoàn tất trước khi gửi: {getWithdrawValidationError()}
              </p>
            )}
            <p className="text-xs text-[#88726c] leading-relaxed">
              Tiền bị trừ khỏi ví ngay khi gửi và gửi tin nhắn tự động tới Admin. Admin quét QR chuyển khoản lại rồi xác nhận; nếu bị từ chối, tiền được hoàn lại vào ví.
            </p>

            {info.withdrawals.length > 0 && (
              <ul className="divide-y divide-[#f2dfd1] rounded-2xl border border-[#f2dfd1] overflow-hidden">
                {info.withdrawals.map((item) => {
                  const status = WITHDRAW_STATUS[item.status];
                  return (
                    <li key={item.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm bg-white">
                      <div className="min-w-0">
                        <p className="font-bold tabular-nums">{formatVnd(item.amount)}</p>
                        <p className="text-xs text-[#88726c] truncate">
                          {item.bankName} {item.accountNumber} · {formatTime(item.createdAt)}
                          {item.status === "REJECTED" && item.note ? ` · ${item.note}` : ""}
                        </p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${status.tone}`}>{status.label}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>


      {/* Nạp tiền: form QR và màn thành công */}
      {mode === "topup" && (amount > 0 || success > 0) && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-3xl w-full max-w-md max-h-[92vh] overflow-auto shadow-2xl p-6 sm:p-8 relative">
            {success > 0 ? (
              <div className="text-center space-y-4 py-4">
                <div className="w-20 h-20 rounded-full bg-[#dae9b5] text-[#556138] mx-auto flex items-center justify-center">
                  <span className="material-symbols-outlined text-[46px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
                </div>
                <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#231a11]">Nạp tiền thành công</h3>
                <p className="text-sm text-[#55433d]">
                  Ví của bạn vừa được cộng <strong className="tabular-nums text-[#556138]">{formatVnd(success)}</strong>.
                </p>
                <div className="rounded-2xl bg-[#fff8f5] border border-[#f2dfd1] px-4 py-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#88726c]">Số dư hiện tại</p>
                  <p className="tabular-nums text-2xl font-bold text-[#974226]">{formatVnd(info.balance)}</p>
                </div>
                <button type="button" onClick={closeSuccess} className="w-full py-3 rounded-2xl bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c]">
                  Xong
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <button type="button" onClick={resetTopup} aria-label="Đóng" className="absolute top-4 right-4 p-1.5 rounded-full text-[#88726c] hover:bg-[#feeadc]">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
                <div className="text-center">
                  <span className="inline-block px-3 py-1 rounded-full bg-[#ffdbd0]/60 text-[#7b2e14] text-xs font-semibold mb-2">Nạp tiền vào ví</span>
                  <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#231a11]">Quét mã để thanh toán</h3>
                  <p className="tabular-nums text-3xl font-bold text-[#974226] mt-2">{formatVnd(amount)}</p>
                </div>
                {topup.qrUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={topup.qrUrl} alt="Mã QR VietQR nạp ví" className="w-56 h-auto mx-auto rounded-2xl bg-white border border-[#f2dfd1] p-2 shadow-sm" />
                )}
                <div className="rounded-2xl bg-[#fff8f5] border border-[#f2dfd1] p-4 space-y-2 text-sm">
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Ngân hàng</span><strong>{topup.bankName}</strong></div>
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Số tài khoản</span><strong className="font-mono">{topup.accountNumber}</strong></div>
                  <div className="flex justify-between gap-3"><span className="text-[#88726c]">Chủ tài khoản</span><strong>{topup.accountName}</strong></div>
                  <div className="flex justify-between items-center gap-3">
                    <span className="text-[#88726c]">Nội dung</span>
                    <span className="flex items-center gap-2">
                      <code className="font-mono font-bold text-[#974226]">{topup.transferContent}</code>
                      <button type="button" onClick={() => copy(topup.transferContent)} className="text-xs font-semibold text-[#974226] hover:underline">
                        {copied ? "Đã chép" : "Chép"}
                      </button>
                    </span>
                  </div>
                </div>
                <p className="flex items-center justify-center gap-2 text-xs text-[#8b4c09]">
                  <span className="inline-block w-2 h-2 rounded-full bg-[#974226] animate-pulse" />
                  Chuyển khoản xong hãy nhấn &ldquo;Tôi đã chuyển khoản&rdquo; để báo Admin duyệt.
                </p>
                {topupSubmitted ? (
                  <div className="rounded-2xl border border-[#d6c28f] bg-[#fff8e6] p-4 text-xs text-[#5c4106] space-y-2.5">
                    <p className="font-bold">Đã gửi xác nhận nạp {formatVnd(topupSubmitted.amount)} cho Admin!</p>
                    <p>Mã CK: <code className="font-mono font-bold">{topupSubmitted.transferCode}</code> · Khi Admin xác nhận, số dư ví sẽ tự cập nhật tại đây.</p>
                    <div className="flex gap-2">
                      <Link
                        href={topupSubmitted.conversationId ? `${messagesHref}?c=${encodeURIComponent(topupSubmitted.conversationId)}` : messagesHref}
                        className="flex-1 text-center py-2.5 rounded-xl bg-[#974226] text-white font-semibold hover:bg-[#b65a3c]"
                      >
                        Mở tin nhắn với Admin
                      </Link>
                      <button type="button" onClick={resetTopup} className="px-4 py-2.5 rounded-xl border border-[#dbc1b9] bg-white font-semibold text-[#55433d] hover:bg-[#feeadc]">
                        Đóng
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <input
                      value={topupNote}
                      onChange={(e) => setTopupNote(e.target.value)}
                      maxLength={250}
                      placeholder="Ghi chú chuyển khoản (tuỳ chọn)"
                      className="w-full px-4 py-2.5 rounded-2xl border border-[#f2dfd1] bg-[#fff8f5] text-sm focus:outline-none focus:border-[#974226] focus:bg-white"
                    />
                    <div className="flex gap-3">
                      <button type="button" onClick={resetTopup} className="flex-1 py-3 rounded-2xl border border-[#dbc1b9] text-sm font-semibold text-[#55433d] hover:bg-[#feeadc]">
                        Huỷ
                      </button>
                      <button type="button" disabled={busy} onClick={() => void checkNow()} className="flex-1 py-3 rounded-2xl bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c] disabled:opacity-60">
                        {busy ? "Đang gửi..." : "Tôi đã chuyển khoản"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* History */}
      <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-[0_8px_30px_-14px_rgba(35,26,17,0.12)] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#f2dfd1] flex items-center justify-between">
          <h3 className="font-[family-name:var(--font-playfair)] text-xl font-semibold text-[#231a11]">Lịch sử giao dịch</h3>
          <span className="tabular-nums px-2.5 py-0.5 rounded-full bg-[#f8e5d6] text-[#55433d] text-xs font-semibold">
            {info.transactions.length} giao dịch
          </span>
        </div>
        {info.transactions.length === 0 ? (
          <div className="flex flex-col items-center text-center py-12 px-4 gap-2">
            <span className="material-symbols-outlined text-[48px] text-[#dbc1b9]">receipt_long</span>
            <p className="text-sm font-semibold text-[#231a11]">Chưa có giao dịch nào</p>
            <p className="text-xs text-[#88726c]">Nạp tiền để thấy lịch sử giao dịch tại đây.</p>
          </div>
        ) : (
          <div>
            {info.transactions.map((tx, index) => {
              const positive = tx.amount >= 0;
              const newDay = index === 0 || dayKey(info.transactions[index - 1].createdAt) !== dayKey(tx.createdAt);
              const withdrawal = tx.type === "WITHDRAWAL" ? info.withdrawals.find((item) => item.id === tx.refId) : undefined;
              const state = withdrawal?.status === "PENDING"
                ? { label: "Đang xử lý", tone: "text-[#8b4c09]" }
                : withdrawal?.status === "REJECTED"
                ? { label: "Bị từ chối", tone: "text-[#ba1a1a]" }
                : { label: "Thành công", tone: "text-[#556138]" };
              return (
                <div key={tx.id}>
                  {newDay && (
                    <p className="px-6 py-2 bg-[#fff8f5] text-[11px] font-bold uppercase tracking-wider text-[#88726c] border-y border-[#f2dfd1]">
                      {dayLabel(tx.createdAt)}
                    </p>
                  )}
                  <div className="px-6 py-3.5 flex items-center justify-between gap-3 text-sm hover:bg-[#fff8f5] transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${positive ? "bg-[#dae9b5]/70 text-[#3f4b25]" : "bg-[#ffdbd0] text-[#974226]"}`}>
                        <span className="material-symbols-outlined text-[22px]">{positive ? "south_west" : "north_east"}</span>
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#231a11]">{TYPE_LABEL[tx.type]}</p>
                        <p className="text-xs text-[#88726c] truncate">{tx.note || "—"}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`tabular-nums font-bold ${positive ? "text-[#556138]" : "text-[#231a11]"}`}>
                        {positive ? "+" : "-"}
                        {formatVnd(Math.abs(tx.amount))}
                      </p>
                      <p className="text-[11px] text-[#88726c]">
                        <span className={`font-semibold ${state.tone}`}>{state.label}</span> · {timeOnly(tx.createdAt)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
