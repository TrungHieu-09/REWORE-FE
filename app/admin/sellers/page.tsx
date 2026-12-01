"use client";

import { useCallback, useEffect, useState } from "react";
import {
  adminApi,
  ApiError,
  formatDateOnly,
  formatVnd,
  type AdminSubscriptionRequest,
  type AdminWithdrawal,
  type SellerApplication,
} from "@/app/lib/api";
import { AdminShell } from "../../components/admin/AdminShell";
import AddUserPanel from "../../components/admin/AddUserPanel";

export default function AdminSellersPage() {
  const [sellers, setSellers] = useState<SellerApplication[]>([]);
  const [subs, setSubs] = useState<AdminSubscriptionRequest[]>([]);
  const [withdrawals, setWithdrawals] = useState<AdminWithdrawal[]>([]);
  const [busyId, setBusyId] = useState("");
  const [nowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [credit, setCredit] = useState({ email: "", amount: "", note: "" });
  const [crediting, setCrediting] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(
    () =>
      Promise.all([
        adminApi.sellerApplications({ limit: 100 }),
        // Lỗi ở danh sách gói không làm hỏng danh sách seller.
        adminApi.subscriptionRequests({ limit: 30 }).catch(() => null),
        adminApi.withdrawals().catch(() => null),
      ])
        .then(([sellersRes, subsRes, withdrawRes]) => {
          setWithdrawals(withdrawRes?.data ?? []);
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

  const submitCredit = async (event: React.FormEvent) => {
    event.preventDefault();
    const amount = Number(credit.amount.replace(/[^\d]/g, ""));
    if (!window.confirm(`Cộng ${formatVnd(amount)} vào ví của ${credit.email}?`)) return;
    setCrediting(true);
    try {
      const res = await adminApi.creditWallet({ email: credit.email.trim(), amount, note: credit.note.trim() });
      setMessage({ type: "ok", text: `${res.message}. Số dư mới: ${formatVnd(res.data.balance)}` });
      setCredit({ email: "", amount: "", note: "" });
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể cộng tiền." });
    } finally {
      setCrediting(false);
    }
  };

  const completeWithdrawal = async (item: AdminWithdrawal) => {
    if (!window.confirm(`Bạn đã chuyển ${formatVnd(item.amount)} về ${item.bankName} ${item.accountNumber} (${item.accountName})?`)) return;
    setBusyId(item.id);
    try {
      const res = await adminApi.completeWithdrawal(item.id);
      setMessage({ type: "ok", text: res.message });
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể xác nhận." });
    } finally {
      setBusyId("");
    }
  };

  const rejectWithdrawal = async (item: AdminWithdrawal) => {
    const reason = window.prompt("Lý do từ chối (tiền sẽ hoàn lại vào ví người bán):");
    if (!reason || reason.trim().length < 2) return;
    setBusyId(item.id);
    try {
      const res = await adminApi.rejectWithdrawal(item.id, reason.trim());
      setMessage({ type: "ok", text: res.message });
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể từ chối." });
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
            <p className="mt-1 text-sm text-[#55433d]">
              Admin tạo tài khoản mới hoặc cấp role seller (giao diện quản lý shop) cho tài khoản có sẵn ở mục Người dùng.
              Người dùng thường tự bán ở trang cá nhân và chờ admin duyệt từng món ở mục Sản phẩm. Seller cần gói Premium để mở đấu giá; gói tự kích hoạt khi sàn nhận được tiền.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="rounded-full bg-[#974226] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#b65a3c]"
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
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-4 py-6 text-center text-[#88726c]" colSpan={5}>Đang tải...</td>
                </tr>
              ) : sellers.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-[#88726c]" colSpan={5}>Chưa có seller nào.</td>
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

        <form onSubmit={submitCredit} className="rounded-2xl border border-[#dbc1b9]/40 bg-white p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[#55433d]">Cộng tiền thủ công vào ví</p>
          <p className="text-xs text-[#88726c]">Dùng khi người bán chuyển khoản nạp ví sai nội dung nên ví không tự tăng. Mọi lần cộng đều được ghi vào lịch sử ví và nhật ký admin.</p>
          <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1.6fr_auto]">
            <input required type="email" value={credit.email} onChange={(e) => setCredit({ ...credit, email: e.target.value })} placeholder="Email người nhận" className="rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm focus:outline-none focus:border-[#974226]" />
            <input required inputMode="numeric" value={credit.amount} onChange={(e) => setCredit({ ...credit, amount: e.target.value })} placeholder="Số tiền (₫)" className="rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm focus:outline-none focus:border-[#974226]" />
            <input required minLength={2} value={credit.note} onChange={(e) => setCredit({ ...credit, note: e.target.value })} placeholder="Lý do (vd: CK sai nội dung, mã GD...)" className="rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm focus:outline-none focus:border-[#974226]" />
            <button disabled={crediting} className="rounded-full bg-[#974226] px-5 py-2 text-sm font-semibold text-white hover:bg-[#b65a3c] disabled:opacity-60">
              {crediting ? "Đang cộng..." : "Cộng tiền"}
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-2xl border border-[#dbc1b9]/40 bg-white">
          <div className="border-b border-[#f2dfd1] bg-[#fff8f5] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#55433d]">
            Yêu cầu rút tiền từ ví ({withdrawals.filter((item) => item.status === "PENDING").length} đang chờ)
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f8e5d6]/60 text-xs uppercase tracking-wide text-[#55433d]">
              <tr>
                <th className="px-4 py-2.5">Người bán</th>
                <th className="px-4 py-2.5">Số tiền</th>
                <th className="px-4 py-2.5">Chuyển về</th>
                <th className="px-4 py-2.5">Trạng thái</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {withdrawals.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-[#88726c]" colSpan={5}>Chưa có yêu cầu rút tiền.</td>
                </tr>
              ) : (
                withdrawals.map((item) => (
                  <tr key={item.id} className="border-t border-[#f2dfd1]">
                    <td className="px-4 py-3">
                      <span className="block font-semibold text-[#231a11]">{item.user.sellerProfile?.shopName ?? item.user.name}</span>
                      <span className="text-[11px] text-[#88726c]">{item.user.email}</span>
                    </td>
                    <td className="px-4 py-3 font-semibold">{formatVnd(item.amount)}</td>
                    <td className="px-4 py-3 text-xs">
                      {item.bankName} · <span className="font-mono">{item.accountNumber}</span>
                      <span className="block text-[#88726c]">{item.accountName}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-semibold ${
                          item.status === "COMPLETED" ? "bg-[#e6efd2] text-[#3d4a22]" : item.status === "REJECTED" ? "bg-[#ffdad6] text-[#93000a]" : "bg-[#fff2de] text-[#8b4c09]"
                        }`}
                      >
                        {item.status === "COMPLETED" ? "Đã chuyển" : item.status === "REJECTED" ? "Đã từ chối" : "Chờ chuyển khoản"}
                      </span>
                      <span className="block text-[11px] text-[#88726c] mt-0.5">{formatDateOnly(item.createdAt)}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {item.status === "PENDING" && (
                        <div className="flex justify-end gap-2">
                          <button disabled={busyId === item.id} onClick={() => completeWithdrawal(item)} className="rounded-full bg-[#556138] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3f4b25] disabled:opacity-60">
                            Đã chuyển khoản
                          </button>
                          <button disabled={busyId === item.id} onClick={() => rejectWithdrawal(item)} className="rounded-full border border-[#dbc1b9] px-3 py-1.5 text-xs font-semibold text-[#55433d] hover:bg-[#feeadc] disabled:opacity-60">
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
    </AdminShell>
  );
}
