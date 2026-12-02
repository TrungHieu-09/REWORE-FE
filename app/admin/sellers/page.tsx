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

export default function AdminSellersPage() {
  const [sellers, setSellers] = useState<SellerApplication[]>([]);
  const [subs, setSubs] = useState<AdminSubscriptionRequest[]>([]);
  const [busyId, setBusyId] = useState("");
  const [nowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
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

      </div>
    </AdminShell>
  );
}
