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
  const [activatedSubs, setActivatedSubs] = useState<AdminSubscriptionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(
    () =>
      Promise.all([
        adminApi.sellerApplications({ limit: 100 }),
        adminApi.subscriptionRequests({ status: "APPROVED", limit: 20 }),
      ])
        .then(([sellersRes, reqRes]) => {
          setSellers(sellersRes.data ?? []);
          setActivatedSubs(reqRes.data ?? []);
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

  return (
    <AdminShell pendingSellers={0} openReports={0}>
      <div className="flex w-full flex-col gap-6 px-10 py-8">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-[#231a11]">Người bán</h1>
            <p className="mt-1 text-sm text-[#55433d]">
              Admin tạo tài khoản mới hoặc cấp role seller cho tài khoản có sẵn (ở mục Người dùng). Gói Premium do
              seller tự quét mã VietQR thanh toán và hệ thống tự động kích hoạt.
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
                <th className="px-4 py-3">Gói dịch vụ</th>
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
                  const isPremium = seller.subscriptionPlan === "PREMIUM";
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
                          <span
                            className={`inline-block w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isPremium
                                ? "bg-[#e6efd2] text-[#3d4a22]"
                                : "bg-[#f2dfd1] text-[#55433d]"
                            }`}
                          >
                            {isPremium ? "PREMIUM" : "FREE"}
                          </span>
                          {isPremium && seller.subscriptionExpiresAt && (
                            <span className="text-[11px] text-[#88726c]">
                              HSD: {formatDateOnly(seller.subscriptionExpiresAt)}
                            </span>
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

        {activatedSubs.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-[#dbc1b9]/40 bg-white">
            <div className="border-b border-[#f2dfd1] bg-[#fff8f5] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#55433d]">
              Lịch sử tự động kích hoạt Premium qua VietQR ({activatedSubs.length})
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-[#f8e5d6]/60 text-xs uppercase tracking-wide text-[#55433d]">
                <tr>
                  <th className="px-4 py-2.5">Shop</th>
                  <th className="px-4 py-2.5">Gói</th>
                  <th className="px-4 py-2.5">Số tiền</th>
                  <th className="px-4 py-2.5">Mã CK</th>
                  <th className="px-4 py-2.5">Kích hoạt</th>
                </tr>
              </thead>
              <tbody>
                {activatedSubs.map((reqItem) => (
                  <tr key={reqItem.id} className="border-t border-[#f2dfd1]">
                    <td className="px-4 py-3 font-semibold text-[#231a11]">
                      {reqItem.sellerProfile?.shopName ?? reqItem.sellerProfile?.user?.name ?? "-"}
                    </td>
                    <td className="px-4 py-3">{reqItem.plan} ({reqItem.durationMonths} tháng)</td>
                    <td className="px-4 py-3">{formatVnd(reqItem.amount ?? 0)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{reqItem.paymentReference ?? "-"}</td>
                    <td className="px-4 py-3 text-xs text-[#3d4a22]">
                      {reqItem.note || "Đã tự động kích hoạt"} · {formatDateOnly(reqItem.reviewedAt || reqItem.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
