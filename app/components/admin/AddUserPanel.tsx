"use client";

import { useState } from "react";
import { adminApi, ApiError, type CreateUserPayload, type User } from "../../lib/api";
import { generateReadablePassword } from "./ResetPasswordBox";

const inputClass =
  "w-full rounded-xl border border-[#dbc1b9]/60 bg-white px-3 py-2 text-sm text-[#231a11] outline-none focus:border-[#974226]";

type Props = {
  defaultRole?: "BUYER" | "SELLER";
  onCreated: (user: User, message: string) => void;
  onCancel: () => void;
};

export default function AddUserPanel({ defaultRole = "BUYER", onCreated, onCancel }: Props) {
  const [form, setForm] = useState({
    email: "",
    name: "",
    password: "",
    phone: "",
    role: defaultRole,
    shopName: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [autofillUnlocked, setAutofillUnlocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const unlockAutofill = () => setAutofillUnlocked(true);
  const update = (key: keyof typeof form, value: string) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setFieldErrors({});

    const payload: CreateUserPayload = {
      email: form.email.trim(),
      name: form.name.trim(),
      password: form.password,
      role: form.role,
    };
    if (form.phone.trim()) payload.phone = form.phone.trim();
    if (form.role === "SELLER" && form.shopName.trim()) payload.shopName = form.shopName.trim();

    try {
      const res = await adminApi.createUser(payload);
      onCreated(res.data, form.role === "SELLER" ? "Đã tạo tài khoản seller." : "Đã tạo người dùng.");
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.errors ?? {});
        setError(err.message);
      } else {
        setError("Không thể tạo tài khoản.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fe = (key: string) =>
    fieldErrors[key]?.[0] ? <span className="mt-1 block text-xs text-[#ba1a1a]">{fieldErrors[key][0]}</span> : null;

  return (
    <form
      onSubmit={handleSubmit}
      autoComplete="off"
      className="admin-panel grid grid-cols-1 gap-4 md:grid-cols-2"
      style={{ padding: 20, marginBottom: 16 }}
    >
      <label className="text-sm">
        Email *
        <input
          className={inputClass}
          type="email"
          name="new-member-email"
          autoComplete="off"
          readOnly={!autofillUnlocked}
          onFocus={unlockAutofill}
          onMouseDown={unlockAutofill}
          placeholder="vd: member@example.com"
          required
          value={form.email}
          onChange={(e) => update("email", e.target.value)}
        />
        {fe("email")}
      </label>
      <label className="text-sm">
        Họ tên *
        <input
          className={inputClass}
          name="new-member-name"
          autoComplete="off"
          required
          minLength={2}
          value={form.name}
          onChange={(e) => update("name", e.target.value)}
        />
        {fe("name")}
      </label>
      <label className="text-sm">
        <span className="flex items-center justify-between gap-2">
          <span>Mật khẩu * (tối thiểu 8 ký tự)</span>
          <button
            type="button"
            onClick={() => {
              unlockAutofill();
              update("password", generateReadablePassword());
              setShowPassword(true);
            }}
            className="text-xs font-semibold text-[#974226] hover:underline"
          >
            Tạo ngẫu nhiên
          </button>
        </span>
        <div className="relative mt-0.5">
          <input
            className={`${inputClass} pr-10`}
            type={showPassword ? "text" : "password"}
            name="new-member-password"
            autoComplete="new-password"
            readOnly={!autofillUnlocked}
            onFocus={unlockAutofill}
            onMouseDown={unlockAutofill}
            required
            minLength={8}
            value={form.password}
            onChange={(e) => update("password", e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#786a60] hover:text-[#231a11]"
            aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          >
            <span className="material-symbols-outlined text-[18px]">
              {showPassword ? "visibility_off" : "visibility"}
            </span>
          </button>
        </div>
        {fe("password")}
      </label>
      <label className="text-sm">
        Số điện thoại
        <input className={inputClass} value={form.phone} onChange={(e) => update("phone", e.target.value)} />
        {fe("phone")}
      </label>
      <label className="text-sm">
        Role *
        <select className={inputClass} value={form.role} onChange={(e) => update("role", e.target.value)}>
          <option value="BUYER">Buyer (người mua)</option>
          <option value="SELLER">Seller (người bán)</option>
        </select>
      </label>
      {form.role === "SELLER" && (
        <label className="text-sm">
          Tên shop (mặc định là họ tên)
          <input className={inputClass} value={form.shopName} onChange={(e) => update("shopName", e.target.value)} />
          {fe("shopName")}
        </label>
      )}

      {error && <p className="md:col-span-2 rounded-xl bg-[#ffdad6] px-4 py-3 text-sm text-[#93000a]">{error}</p>}

      <div className="md:col-span-2 flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[#dbc1b9] px-5 py-2.5 text-sm font-semibold text-[#55433d] hover:bg-[#feeadc]"
        >
          Huỷ
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-full bg-[#556138] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#6d7a4f] disabled:opacity-60"
        >
          {submitting ? "Đang tạo..." : "Tạo tài khoản"}
        </button>
      </div>
    </form>
  );
}
