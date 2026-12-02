"use client";

import { useState } from "react";
import { ApiError, adminApi } from "../../lib/api";

export function generateReadablePassword(): string {
  const charset = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "Rw@";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const arr = new Uint32Array(8);
    crypto.getRandomValues(arr);
    for (let i = 0; i < arr.length; i += 1) {
      out += charset[arr[i] % charset.length];
    }
  } else {
    for (let i = 0; i < 8; i += 1) {
      out += charset[i % charset.length];
    }
  }
  return out;
}

type ResetPasswordBoxProps = {
  userId: string;
  email: string;
  onSuccess?: (message: string) => void;
  onClose?: () => void;
};

/** Admin tool to assign or generate a temporary password and reveal/copy it once without storing plaintext in DB. */
export default function ResetPasswordBox({
  userId,
  email,
  onSuccess,
  onClose,
}: ResetPasswordBoxProps) {
  const [customPassword, setCustomPassword] = useState("");
  const [showInput, setShowInput] = useState(false);
  const [issuedPassword, setIssuedPassword] = useState<string | null>(null);
  const [showIssued, setShowIssued] = useState(true);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleReset = async (mode: "custom" | "random") => {
    const trimmed = customPassword.trim();
    if (mode === "custom" && trimmed.length < 6) {
      setError("Nhập mật khẩu tối thiểu 6 ký tự hoặc bấm Tạo ngẫu nhiên.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const nextValue = mode === "random" ? generateReadablePassword() : trimmed;
      const res = await adminApi.resetUserPassword(userId, nextValue);
      setIssuedPassword(res.data.temporaryPassword);
      setShowIssued(true);
      setCustomPassword("");
      onSuccess?.(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Không thể đặt lại mật khẩu.");
    } finally {
      setBusy(false);
    }
  };

  const copyIssued = () => {
    if (!issuedPassword || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(issuedPassword);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="rounded-2xl border border-[#dbc1b9]/60 bg-[#fff8f5] p-4 space-y-3 text-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold text-[#231a11] text-xs">Đặt lại &amp; xem mật khẩu mới</p>
          <p className="text-[11px] text-[#655d52] mt-0.5">
            Tài khoản: <strong className="text-[#231a11]">{email}</strong>. Mật khẩu cũ được băm bcrypt nên không đọc ngược được; đặt lại mật khẩu mới để xem &amp; sao chép ngay tại đây.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-[#88726c] hover:text-[#231a11] shrink-0"
            aria-label="Đóng"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <input
            type={showInput ? "text" : "password"}
            value={customPassword}
            onChange={(e) => {
              setCustomPassword(e.target.value);
              setError("");
            }}
            placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
            className="w-full rounded-xl border border-[#dbc1b9] bg-white pl-3 pr-9 py-2 text-xs text-[#231a11] focus:outline-none focus:border-[#974226]"
          />
          <button
            type="button"
            onClick={() => setShowInput((v) => !v)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#786a60] hover:text-[#231a11]"
            aria-label={showInput ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          >
            <span className="material-symbols-outlined text-[16px]">
              {showInput ? "visibility_off" : "visibility"}
            </span>
          </button>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReset("custom")}
          className="px-3.5 py-2 rounded-xl bg-[#974226] hover:bg-[#b65a3c] text-white font-bold disabled:opacity-50"
        >
          {busy ? "Đang lưu..." : "Lưu mật khẩu"}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleReset("random")}
          className="px-3.5 py-2 rounded-xl border border-[#556138]/40 bg-white text-[#556138] hover:bg-[#f2f6e6] font-bold disabled:opacity-50"
        >
          Tạo ngẫu nhiên
        </button>
      </div>

      {error && <p className="text-[11px] font-semibold text-[#ba1a1a]">{error}</p>}

      {issuedPassword && (
        <div className="rounded-xl border border-[#556138]/30 bg-[#f2f6e6] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <p className="text-[11px] font-semibold text-[#3d4a22]">
              Mật khẩu mới đã áp dụng (chỉ hiện 1 lần tại đây):
            </p>
            <p className="font-mono text-sm font-bold text-[#231a11] tracking-wide">
              {showIssued ? issuedPassword : "•••••••••••"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowIssued((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-[#dbc1b9] text-[#231a11] font-semibold inline-flex items-center gap-1 hover:bg-[#fff8f5]"
            >
              <span className="material-symbols-outlined text-[15px]">
                {showIssued ? "visibility_off" : "visibility"}
              </span>
              <span>{showIssued ? "Ẩn" : "Xem"}</span>
            </button>
            <button
              type="button"
              onClick={copyIssued}
              className="px-2.5 py-1.5 rounded-lg bg-[#556138] text-white font-semibold inline-flex items-center gap-1 hover:bg-[#3f4b25]"
            >
              <span className="material-symbols-outlined text-[15px]">content_copy</span>
              <span>{copied ? "Đã copy ✓" : "Copy"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
