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
import ResetPasswordBox from "../../components/admin/ResetPasswordBox";
import { notifySellerDataChanged } from "@/app/lib/seller-sync";

export default function AdminSellersPage() {
  const [sellers, setSellers] = useState<SellerApplication[]>([]);
  const [pendingSubs, setPendingSubs] = useState<AdminSubscriptionRequest[]>([]);
  const [activatedSubs, setActivatedSubs] = useState<AdminSubscriptionRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busySubId, setBusySubId] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [resetTarget, setResetTarget] = useState<{ userId: string; email: string } | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(
    () =>
      Promise.all([
        adminApi.sellerApplications({ limit: 100 }),
        adminApi.subscriptionRequests({ status: "PENDING", limit: 50 }),
        adminApi.subscriptionRequests({ status: "APPROVED", limit: 20 }),
      ])
        .then(([sellersRes, pendingRes, approvedRes]) => {
          setSellers(sellersRes.data ?? []);
          setPendingSubs(pendingRes.data ?? []);
          setActivatedSubs(approvedRes.data ?? []);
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

  const handleApproveSub = async (reqItem: AdminSubscriptionRequest) => {
    setBusySubId(reqItem.id);
    setMessage(null);
    try {
      await adminApi.approveSubscriptionRequest(reqItem.id);
      setMessage({
        type: "ok",
        text: `Đã duyệt gói Premium (${reqItem.durationMonths} tháng) cho ${reqItem.sellerProfile?.shopName ?? "shop"}.`,
      });
      notifySellerDataChanged();
      await load();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Không thể duyệt yêu cầu Premium.",
      });
    } finally {
      setBusySubId("");
    }
  };

  const handleRejectSub = async (reqItem: AdminSubscriptionRequest) => {
    const reason = window.prompt("Lý do từ chối (tùy chọn):", "Chưa nhận được tiền chuyển khoản") ?? "";
    setBusySubId(reqItem.id);
    setMessage(null);
    try {
      await adminApi.rejectSubscriptionRequest(reqItem.id, reason.trim() || undefined);
      setMessage({
        type: "ok",
        text: `Đã từ chối yêu cầu Premium của ${reqItem.sellerProfile?.shopName ?? "shop"}.`,
      });
      notifySellerDataChanged();
      await load();
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof ApiError ? err.message : "Không thể từ chối yêu cầu Premium.",
      });
    } finally {
      setBusySubId("");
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
              Người dùng thường tự bán ở trang cá nhân và chờ admin duyệt từng món ở mục Sản phẩm.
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

        {resetTarget && (
          <ResetPasswordBox
            key={resetTarget.userId}
            userId={resetTarget.userId}
            email={resetTarget.email}
            onSuccess={(text) => setMessage({ type: "ok", text })}
            onClose={() => setResetTarget(null)}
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
                <th className="px-4 py-3">Mật khẩu</th>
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
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() =>
                            setResetTarget({
                              userId: seller.user?.id || seller.userId,
                              email: seller.user?.email ?? seller.shopName,
                            })
                          }
                          className="rounded-lg border border-[#dbc1b9] px-2.5 py-1 text-xs font-semibold text-[#974226] hover:bg-[#fff1e8] inline-flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-[14px]">key</span>
                          <span>Đặt lại / Xem</span>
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
          <div className="border-b border-[#f2dfd1] bg-[#fff1e8] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#974226]">
            Yêu cầu nâng cấp Premium chờ Admin duyệt ({pendingSubs.length})
          </div>
          {pendingSubs.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#88726c]">
              Không có yêu cầu nâng cấp Premium nào đang chờ duyệt.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-[#f8e5d6]/60 text-xs uppercase tracking-wide text-[#55433d]">
                <tr>
                  <th className="px-4 py-2.5">Shop</th>
                  <th className="px-4 py-2.5">Gói</th>
                  <th className="px-4 py-2.5">Số tiền</th>
                  <th className="px-4 py-2.5">Mã CK &amp; Ghi chú</th>
                  <th className="px-4 py-2.5">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {pendingSubs.map((reqItem) => {
                  const busy = busySubId === reqItem.id;
                  return (
                    <tr key={reqItem.id} className="border-t border-[#f2dfd1]">
                      <td className="px-4 py-3 font-semibold text-[#231a11]">
                        {reqItem.sellerProfile?.shopName ?? reqItem.sellerProfile?.user?.name ?? "-"}
                      </td>
                      <td className="px-4 py-3">{reqItem.plan} ({reqItem.durationMonths} tháng)</td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-[#974226]">
                        {formatVnd(reqItem.amount ?? 0)}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#55433d]">
                        <span className="font-mono font-semibold text-[#231a11]">
                          {reqItem.paymentReference ?? "-"}
                        </span>
                        {reqItem.note && <p className="mt-0.5 text-[#655d52]">{reqItem.note}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleApproveSub(reqItem)}
                            className="rounded-lg bg-[#556138] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#3f4b25] disabled:opacity-50"
                          >
                            Duyệt gói
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRejectSub(reqItem)}
                            className="rounded-lg border border-[#ba1a1a]/40 px-3 py-1.5 text-xs font-bold text-[#ba1a1a] hover:bg-[#ffdad6]/40 disabled:opacity-50"
                          >
                            Từ chối
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {activatedSubs.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-[#dbc1b9]/40 bg-white">
            <div className="border-b border-[#f2dfd1] bg-[#fff8f5] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#55433d]">
              Lịch sử kích hoạt gói Premium ({activatedSubs.length})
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
                      {reqItem.note || "Đã kích hoạt"} · {formatDateOnly(reqItem.reviewedAt || reqItem.createdAt)}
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
