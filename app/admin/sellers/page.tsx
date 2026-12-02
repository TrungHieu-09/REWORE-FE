"use client";

import { useCallback, useEffect, useState } from "react";
import {
  adminApi,
  ApiError,
  formatDateOnly,
  formatVnd,
  type AdminSubscriptionRequest,
  type SellerApplication,
} from "@/app/lib/api";
import { AdminShell } from "../../components/admin/AdminShell";
import AddUserPanel from "../../components/admin/AddUserPanel";
import BankSelect from "../../components/BankSelect";

export default function AdminSellersPage() {
  const [sellers, setSellers] = useState<SellerApplication[]>([]);
  const [subs, setSubs] = useState<AdminSubscriptionRequest[]>([]);
  const [busyId, setBusyId] = useState("");
  const [nowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SellerApplication | null>(null);
  const [editForm, setEditForm] = useState({ shopName: "", bankName: "", bankAccountNumber: "", bankAccountName: "", pickupAddress: "" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(
    () =>
      Promise.all([
        adminApi.sellerApplications({ limit: 100 }),
        // Lỗi ở danh sách gói không làm hỏng danh sách seller.
        adminApi.subscriptionRequests({ limit: 30 }).catch(() => null),
      ])
        .then(([sellersRes, subsRes]) => {
          setSellers(sellersRes.data ?? []);
          setSubs(subsRes?.data ?? []);
        })
        .catch((err) =>
          setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không tải được danh sách seller." })
        )
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (seller: SellerApplication) => {
    setEditing(seller);
    setEditForm({
      shopName: seller.shopName ?? "",
      bankName: seller.bankName ?? "",
      bankAccountNumber: seller.bankAccountNumber ?? "",
      bankAccountName: seller.bankAccountName ?? seller.bankAccountHolder ?? "",
      pickupAddress: seller.pickupAddress ?? "",
    });
  };

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await adminApi.updateSeller(editing.id, {
        shopName: editForm.shopName.trim(),
        bankName: editForm.bankName,
        bankAccountNumber: editForm.bankAccountNumber.trim(),
        bankAccountName: editForm.bankAccountName.trim(),
        pickupAddress: editForm.pickupAddress.trim(),
      });
      setMessage({ type: "ok", text: `Đã cập nhật shop ${editForm.shopName.trim()}.` });
      setEditing(null);
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể cập nhật shop." });
    } finally {
      setSaving(false);
    }
  };

  const removeSeller = async (seller: SellerApplication) => {
    if (!window.confirm(`Xoá shop "${seller.shopName}"? Tài khoản vẫn giữ nhưng về người mua, sản phẩm đang bán sẽ bị ẩn.`)) return;
    setBusyId(seller.id);
    try {
      await adminApi.deleteSeller(seller.id);
      setMessage({ type: "ok", text: `Đã xoá shop ${seller.shopName}.` });
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể xoá shop." });
    } finally {
      setBusyId("");
    }
  };

  const approve = async (request: AdminSubscriptionRequest) => {
    if (!window.confirm("Xác nhận đã nhận tiền và kích hoạt gói Premium cho shop này?")) return;
    setBusyId(request.id);
    try {
      const res = await adminApi.approveSubscriptionRequest(request.id);
      setMessage({ type: "ok", text: res.message });
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể kích hoạt gói." });
    } finally {
      setBusyId("");
    }
  };

  const reject = async (request: AdminSubscriptionRequest) => {
    const reason = window.prompt("Lý do từ chối yêu cầu:");
    if (!reason || reason.trim().length < 2) return;
    setBusyId(request.id);
    try {
      const res = await adminApi.rejectSubscriptionRequest(request.id, reason.trim());
      setMessage({ type: "ok", text: res.message });
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể từ chối yêu cầu." });
    } finally {
      setBusyId("");
    }
  };

  return (
    <AdminShell pendingSellers={0} openReports={0}>
      <div className="flex w-full flex-col gap-6 px-10 py-8">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[#231a11]">Người bán</h1>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="shrink-0 whitespace-nowrap rounded-full bg-[#974226] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#b65a3c]"
          >
            {showForm ? "Đóng" : "Thêm seller"}
          </button>
        </header>

        {message && (
          <p className={`rounded-xl px-4 py-3 text-sm ${message.type === "ok" ? "bg-[#e6efd2] text-[#3d4a22]" : "bg-[#ffdad6] text-[#93000a]"}`}>
            {message.text}
          </p>
        )}

        {showForm && (
          <AddUserPanel
            defaultRole="SELLER"
            onCancel={() => setShowForm(false)}
            onCreated={(_user, text) => {
              setShowForm(false);
              setMessage({ type: "ok", text });
              load();
            }}
          />
        )}

        <div className="overflow-hidden rounded-2xl border border-[#dbc1b9]/40 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f8e5d6] text-xs uppercase tracking-wide text-[#55433d]">
              <tr>
                <th className="px-4 py-3">Shop</th>
                <th className="px-4 py-3">Chủ shop</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Gói</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-4 py-6 text-center text-[#88726c]" colSpan={6}>Đang tải...</td>
                </tr>
              ) : sellers.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-[#88726c]" colSpan={6}>Chưa có seller nào.</td>
                </tr>
              ) : (
                sellers.map((seller) => {
                  const isPremium = seller.subscriptionPlan === "PREMIUM" && (!seller.subscriptionExpiresAt || new Date(seller.subscriptionExpiresAt).getTime() > nowMs);
                  return (
                    <tr key={seller.id} className="border-t border-[#f2dfd1]">
                      <td className="px-4 py-3 font-semibold text-[#231a11]">{seller.shopName}</td>
                      <td className="px-4 py-3">{seller.user?.name ?? "-"}</td>
                      <td className="px-4 py-3">{seller.user?.email ?? "-"}</td>
                      <td className="px-4 py-3">
                        {seller.user?.isBanned
                          ? "Đã khoá"
                          : seller.status === "APPROVED"
                          ? "Hoạt động"
                          : seller.status === "SUSPENDED"
                          ? "Đã thu hồi"
                          : seller.status}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-0.5">
                          <span className={`inline-block w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold ${isPremium ? "bg-[#e6efd2] text-[#3d4a22]" : "bg-[#f2dfd1] text-[#55433d]"}`}>
                            {isPremium ? "PREMIUM" : "FREE"}
                          </span>
                          {isPremium && seller.subscriptionExpiresAt && (
                            <span className="text-[11px] text-[#88726c]">HSD: {formatDateOnly(seller.subscriptionExpiresAt)}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button type="button" onClick={() => openEdit(seller)} className="rounded-full border border-[#dbc1b9] px-3 py-1.5 text-xs font-semibold text-[#55433d] hover:bg-[#feeadc]">
                          Sửa
                        </button>{" "}
                        <button type="button" disabled={busyId === seller.id} onClick={() => removeSeller(seller)} className="rounded-full border border-[#ffdad6] bg-[#fff5f4] px-3 py-1.5 text-xs font-semibold text-[#93000a] hover:bg-[#ffdad6] disabled:opacity-60">
                          Xoá
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#dbc1b9]/40 bg-white">
          <div className="border-b border-[#f2dfd1] bg-[#fff8f5] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#55433d]">
            Yêu cầu mua gói Premium ({subs.length})
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f8e5d6]/60 text-xs uppercase tracking-wide text-[#55433d]">
              <tr>
                <th className="px-4 py-2.5">Shop</th>
                <th className="px-4 py-2.5">Thời hạn</th>
                <th className="px-4 py-2.5">Số tiền</th>
                <th className="px-4 py-2.5">Nội dung CK</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {subs.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-[#88726c]" colSpan={6}>Chưa có yêu cầu nào.</td>
                </tr>
              ) : (
                subs.map((request) => (
                  <tr key={request.id} className="border-t border-[#f2dfd1]">
                    <td className="px-4 py-3 font-semibold text-[#231a11]">
                      {request.sellerProfile?.shopName ?? request.sellerProfile?.user?.name ?? "-"}
                    </td>
                    <td className="px-4 py-3">{request.durationMonths} tháng</td>
                    <td className="px-4 py-3">{formatVnd(request.amount ?? 0)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{request.paymentReference ?? "-"}</td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-semibold ${
                          request.status === "APPROVED"
                            ? "bg-[#e6efd2] text-[#3d4a22]"
                            : request.status === "REJECTED"
                            ? "bg-[#ffdad6] text-[#93000a]"
                            : "bg-[#fff2de] text-[#8b4c09]"
                        }`}
                      >
                        {request.status === "APPROVED" ? "Đã kích hoạt" : request.status === "REJECTED" ? "Đã đóng" : "Chờ chuyển khoản"}
                      </span>
                      <span className="block text-[11px] text-[#88726c] mt-0.5">{formatDateOnly(request.createdAt)}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {request.status === "PENDING" && (
                        <div className="flex justify-end gap-2">
                          <button disabled={busyId === request.id} onClick={() => approve(request)} className="rounded-full bg-[#556138] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3f4b25] disabled:opacity-60">
                            Đã nhận tiền
                          </button>
                          <button disabled={busyId === request.id} onClick={() => reject(request)} className="rounded-full border border-[#dbc1b9] px-3 py-1.5 text-xs font-semibold text-[#55433d] hover:bg-[#feeadc] disabled:opacity-60">
                            Từ chối
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

      </div>

      {editing && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={() => setEditing(null)}>
          <form onSubmit={saveEdit} onClick={(e) => e.stopPropagation()} className="w-full max-w-[520px] space-y-4 rounded-3xl bg-white p-6 shadow-2xl">
            <div>
              <h3 className="text-lg font-bold text-[#231a11]">Sửa thông tin shop</h3>
              <p className="text-xs text-[#88726c]">{editing.user?.email}</p>
            </div>
            <label className="block text-xs font-semibold text-[#55433d]">Tên shop
              <input required minLength={2} value={editForm.shopName} onChange={(e) => setEditForm({ ...editForm, shopName: e.target.value })} className="mt-1 w-full rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm font-normal focus:outline-none focus:border-[#974226]" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-[#55433d]">Ngân hàng
                <BankSelect value={editForm.bankName} onChange={(v) => setEditForm({ ...editForm, bankName: v })} className="mt-1 w-full rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm font-normal focus:outline-none focus:border-[#974226]" />
              </label>
              <label className="block text-xs font-semibold text-[#55433d]">Số tài khoản
                <input inputMode="numeric" value={editForm.bankAccountNumber} onChange={(e) => setEditForm({ ...editForm, bankAccountNumber: e.target.value })} className="mt-1 w-full rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm font-normal focus:outline-none focus:border-[#974226]" />
              </label>
            </div>
            <label className="block text-xs font-semibold text-[#55433d]">Tên chủ tài khoản
              <input value={editForm.bankAccountName} onChange={(e) => setEditForm({ ...editForm, bankAccountName: e.target.value })} className="mt-1 w-full rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm font-normal focus:outline-none focus:border-[#974226]" />
            </label>
            <label className="block text-xs font-semibold text-[#55433d]">Địa chỉ lấy hàng
              <input value={editForm.pickupAddress} onChange={(e) => setEditForm({ ...editForm, pickupAddress: e.target.value })} className="mt-1 w-full rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm font-normal focus:outline-none focus:border-[#974226]" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="rounded-full border border-[#dbc1b9] px-5 py-2 text-sm font-semibold text-[#55433d] hover:bg-[#feeadc]">Huỷ</button>
              <button disabled={saving} className="rounded-full bg-[#974226] px-5 py-2 text-sm font-semibold text-white hover:bg-[#b65a3c] disabled:opacity-60">{saving ? "Đang lưu..." : "Lưu"}</button>
            </div>
          </form>
        </div>
      )}
    </AdminShell>
  );
}
