"use client";

import { FormEvent, useEffect, useState } from "react";
import { ApiError, sellerApi } from "@/app/lib/api";
import BankSelect from "@/app/components/BankSelect";

const inputClass =
  "w-full px-4 py-2.5 bg-white border border-[#dbc1b9]/60 rounded-xl text-sm text-[#231a11] focus:outline-none focus:border-[#974226]";

type Fields = { shopName: string; bankName: string; bankAccountNumber: string; bankAccountName: string; pickupAddress: string };
const EMPTY: Fields = { shopName: "", bankName: "", bankAccountNumber: "", bankAccountName: "", pickupAddress: "" };

export default function PayoutInfo() {
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [hasShop, setHasShop] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    sellerApi
      .shopProfile()
      .then((res) => {
        const p = res.data;
        setFields({
          shopName: p.shopName ?? "",
          bankName: p.bankName ?? "",
          bankAccountNumber: p.bankAccountNumber ?? "",
          bankAccountName: p.bankAccountName ?? "",
          pickupAddress: p.pickupAddress ?? "",
        });
      })
      .catch(() => setHasShop(false))
      .finally(() => setLoading(false));
  }, []);

  const set = (key: keyof Fields, value: string) => setFields((current) => ({ ...current, [key]: value }));

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await sellerApi.updateShopProfile({
        shopName: fields.shopName.trim(),
        bankName: fields.bankName.trim(),
        bankAccountNumber: fields.bankAccountNumber.replace(/\s/g, ""),
        bankAccountName: fields.bankAccountName.trim().toUpperCase(),
        pickupAddress: fields.pickupAddress.trim(),
      });
      setNotice({ ok: true, text: "Đã lưu thông tin nhận tiền." });
    } catch (err) {
      const first = err instanceof ApiError && err.errors ? Object.values(err.errors)[0]?.[0] : undefined;
      setNotice({ ok: false, text: first ?? (err instanceof ApiError ? err.message : "Không thể lưu.") });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-[#88726c]">Đang tải...</p>;

  if (!hasShop) {
    return (
      <div className="rounded-3xl border border-dashed border-[#dbc1b9] p-10 text-center text-[#88726c]">
        <span className="material-symbols-outlined text-[48px] text-[#dbc1b9] block mb-2">account_balance</span>
        <p className="text-sm">Shop của bạn được tạo khi bạn đăng món đầu tiên. Đăng món xong, quay lại đây để điền tài khoản nhận tiền.</p>
      </div>
    );
  }

  return (
    <form onSubmit={save} className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 md:p-8 space-y-4 max-w-2xl">
      <div>
        <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold">Nhận tiền bán hàng</h2>
        <p className="text-sm text-[#55433d] mt-1">
          Người mua chuyển khoản thẳng vào tài khoản này (mã QR hiện ở trang thanh toán của họ). Cần điền đủ ngân hàng, số tài khoản và tên chủ tài khoản trước khi đăng bán.
        </p>
      </div>

      {notice && (
        <p className={`rounded-xl px-4 py-3 text-sm ${notice.ok ? "bg-[#dae9b5]/60 text-[#3f4b25]" : "bg-[#ffdad6] text-[#93000a]"}`} role="status">
          {notice.text}
        </p>
      )}

      <label className="block text-sm">
        <span className="block text-xs font-bold text-[#55433d] mb-1">Tên shop</span>
        <input className={inputClass} required minLength={2} value={fields.shopName} onChange={(e) => set("shopName", e.target.value)} />
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block text-sm">
          <span className="block text-xs font-bold text-[#55433d] mb-1">Ngân hàng</span>
          <BankSelect className={inputClass} value={fields.bankName} onChange={(v) => set("bankName", v)} />
        </label>
        <label className="block text-sm">
          <span className="block text-xs font-bold text-[#55433d] mb-1">Số tài khoản</span>
          <input className={inputClass} inputMode="numeric" value={fields.bankAccountNumber} onChange={(e) => set("bankAccountNumber", e.target.value)} />
        </label>
      </div>
      <label className="block text-sm">
        <span className="block text-xs font-bold text-[#55433d] mb-1">Tên chủ tài khoản</span>
        <input className={inputClass} value={fields.bankAccountName} onChange={(e) => set("bankAccountName", e.target.value)} placeholder="NGUYEN VAN A" />
      </label>
      <label className="block text-sm">
        <span className="block text-xs font-bold text-[#55433d] mb-1">Địa chỉ gửi hàng</span>
        <input className={inputClass} value={fields.pickupAddress} onChange={(e) => set("pickupAddress", e.target.value)} placeholder="Nơi shipper tới lấy hàng" />
      </label>

      <button type="submit" disabled={saving} className="py-2.5 px-8 bg-[#b65a3c] text-white rounded-xl text-sm font-semibold hover:bg-[#974226] disabled:opacity-60 transition-colors">
        {saving ? "Đang lưu..." : "Lưu"}
      </button>
    </form>
  );
}
