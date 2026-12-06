"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "../components/admin/AdminShell";
import { EmptyState, LoadingSkeleton } from "../components/admin/AdminStates";
import { GrowthChart, type GrowthPoint } from "../components/admin/GrowthChart";
import { StatCard } from "../components/admin/StatCard";
import {
  adminApi,
  formatDateOnly,
  sellerDisplayName,
  type AdminStatsOverview,
  type Order,
  type SellerApplication,
  type SellerReport,
  type User,
} from "../lib/api";
import { formatVnd } from "./_utils";

type TopSeller = Awaited<ReturnType<typeof adminApi.topSellers>>["data"][number];

export default function AdminDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [topSellers, setTopSellers] = useState<TopSeller[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [applications, setApplications] = useState<SellerApplication[]>([]);
  const [reports, setReports] = useState<SellerReport[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [chartData, setChartData] = useState<GrowthPoint[]>([]);
  const [overview, setOverview] = useState<AdminStatsOverview | null>(null);
  const [apiMessage, setApiMessage] = useState("");
  const [copiedSummary, setCopiedSummary] = useState(false);

  useEffect(() => {
    let cancelled = false;

    Promise.allSettled([
      adminApi.users({ limit: 50 }),
      adminApi.sellerApplications({ limit: 50 }),
      adminApi.reports({ limit: 50 }),
      adminApi.orders({ limit: 50 }),
      adminApi.statsOverview(),
      adminApi.statsGrowth("week"),
      adminApi.topSellers(20),
    ]).then(([userResult, appResult, reportResult, orderResult, statsResult, growthResult, topResult]) => {
      if (cancelled) return;

      if (topResult.status === "fulfilled") setTopSellers(topResult.value.data);
      if (userResult.status === "fulfilled") setUsers(userResult.value.data);
      if (appResult.status === "fulfilled") setApplications(appResult.value.data);
      if (reportResult.status === "fulfilled") setReports(reportResult.value.data);
      if (orderResult.status === "fulfilled") setOrders(orderResult.value.data);
      if (statsResult.status === "fulfilled") setOverview(statsResult.value.data);
      if (growthResult.status === "fulfilled") {
        setChartData(
          growthResult.value.data.map((point) => ({
            date: point.date.slice(5).replace("-", "/"),
            users: point.users_new,
            gmv: point.gmv,
          }))
        );
      }

      if ([userResult, appResult, reportResult, orderResult, statsResult, growthResult].some((result) => result.status === "rejected")) {
        setApiMessage("Một số Admin API chưa sẵn sàng hoặc chưa đăng nhập admin.");
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const pendingSellers =
    overview?.pending_sellers_count ??
    applications.filter((item) => item.status === "PENDING" || item.status === "PENDING_VERIFICATION").length;
  const approvedSellers =
    overview?.total_sellers_approved ??
    applications.filter((item) => item.status === "APPROVED" && !item.user?.isBanned).length;
  const approvedSellersAll = overview?.total_sellers_all ?? applications.filter((item) => item.status === "APPROVED").length;
  const activePremiumSellers =
    overview?.active_premium_sellers_count ??
    applications.filter((item) => item.status === "APPROVED" && !item.user?.isBanned && item.subscriptionPlan === "PREMIUM").length;
  const openReports =
    overview?.open_reports_count ?? reports.filter((item) => item.status === "OPEN").length;
  const totalOrdersCount = overview?.total_orders ?? orders.length;
  const todaysOrders =
    overview?.today_orders ??
    orders.filter((item) => new Date(item.createdAt).toDateString() === new Date().toDateString()).length;

  const validPaidOrders = orders.filter(
    (item) =>
      (item.paymentStatus === "PAID" || item.status === "PAID" || item.status === "SHIPPED" || item.status === "DELIVERED" || item.status === "COMPLETED") &&
      item.status !== "CANCELLED" &&
      item.status !== "REFUNDED"
  );
  const gmv = overview?.gmv_total ?? validPaidOrders.reduce((sum, item) => sum + item.totalPrice, 0);
  const paidOrdersCount = overview?.paid_orders_count ?? validPaidOrders.length;
  const cancelledOrdersCount = overview?.cancelled_orders_count ?? 0;
  const cancelledOrdersGmv = overview?.cancelled_orders_gmv ?? 0;

  const totalUsers = overview?.total_users ?? users.filter((u) => u.role === "BUYER" && !u.isBanned).length;
  const totalUsersAll = overview?.total_users_all ?? users.filter((u) => u.role === "BUYER").length;
  const totalAdmins = overview?.total_admins ?? 0;

  const feeRate = overview?.fee_rate_percent ?? 5;
  const platformFees = overview?.platform_fees_total ?? 0;
  const theoreticalFees = overview?.theoretical_fees_total ?? Math.round((gmv * feeRate) / 100);
  const feeAppliedOrders = overview?.fee_applied_orders_count ?? paidOrdersCount;
  const zeroFeeOrders = overview?.zero_fee_orders_count ?? 0;

  const premiumMonthlyPrice = overview?.premium_monthly_price ?? 75000;
  const premiumRevenue = overview?.premium_revenue_total ?? 0;
  const premiumApprovedCount = overview?.premium_approved_count ?? 0;
  const premiumApprovedMonths = overview?.premium_approved_months ?? 0;
  const premiumPendingTotal = overview?.premium_pending_total ?? 0;
  const premiumPendingCount = overview?.premium_pending_count ?? 0;

  const totalPlatformRevenue = overview?.total_platform_revenue ?? platformFees + premiumRevenue;
  const theoreticalPlatformRevenue = overview?.theoretical_platform_revenue ?? theoreticalFees + premiumRevenue;

  const pendingPayouts = overview?.pending_payout_total ?? 0;
  const pendingPayoutOrders = overview?.pending_payout_orders_count ?? 0;
  const paidOutToSellers = overview?.paid_out_to_sellers_total ?? 0;
  const settledOrdersCount = overview?.settled_orders_count ?? 0;
  const sellerNetTotal = overview?.seller_net_total ?? paidOutToSellers + pendingPayouts;
  const theoreticalSellerShare = Math.max(0, gmv - theoreticalFees);

  const premiumTransactions = overview?.premium_transactions ?? [];
  const premiumPendingTransactions = overview?.premium_pending_transactions ?? [];

  const operationalStats = useMemo(
    () => [
      {
        icon: "group",
        label: "Người dùng (Buyer)",
        value: String(totalUsers),
        sub:
          totalUsersAll > totalUsers
            ? `${totalUsersAll} tổng · ${totalUsersAll - totalUsers} khoá · tách riêng ${approvedSellers} Seller${totalAdmins > 0 ? ` & ${totalAdmins} Admin` : ""}`
            : `${totalUsers} Buyer hoạt động · tách riêng ${approvedSellers} Seller${totalAdmins > 0 ? ` & ${totalAdmins} Admin` : ""}`,
      },
      {
        icon: "verified_user",
        label: "Seller đang hoạt động",
        value: String(approvedSellers),
        sub: `${approvedSellersAll} duyệt · ${activePremiumSellers} Premium`,
      },
      {
        icon: "payments",
        label: "GMV đơn hợp lệ",
        value: formatVnd(gmv),
        sub: `${paidOrdersCount} đơn${cancelledOrdersCount > 0 ? ` · trừ ${cancelledOrdersCount} huỷ` : ""}`,
      },
    ],
    [activePremiumSellers, approvedSellers, approvedSellersAll, cancelledOrdersCount, gmv, paidOrdersCount, totalAdmins, totalUsers, totalUsersAll]
  );

  const revenueStats = useMemo(
    () => [
      {
        icon: "account_balance",
        label: "Tổng doanh thu sàn",
        value: formatVnd(totalPlatformRevenue),
        sub: `Phí ${feeRate}% (${formatVnd(platformFees)}) + Premium (${formatVnd(premiumRevenue)})`,
      },
      {
        icon: "receipt_long",
        label: `Phí hoa hồng (${feeRate}%)`,
        value: formatVnd(platformFees),
        sub:
          zeroFeeOrders > 0
            ? `${feeAppliedOrders} đơn ${feeRate}% · chuẩn ${feeRate}% GMV: ${formatVnd(theoreticalFees)}`
            : `Khớp ${feeRate}% GMV (${paidOrdersCount} đơn)`,
      },
      {
        icon: "workspace_premium",
        label: "Doanh thu Premium",
        value: formatVnd(premiumRevenue),
        sub:
          premiumApprovedCount > 0
            ? `${premiumApprovedCount} gói (${premiumApprovedMonths} tháng × ${formatVnd(premiumMonthlyPrice)})`
            : `0 gói đã duyệt${premiumPendingCount > 0 ? ` · chờ duyệt ${formatVnd(premiumPendingTotal)}` : ""}`,
      },
      {
        icon: "pending_actions",
        label: "Chờ đối soát seller",
        value: formatVnd(pendingPayouts),
        sub: `${pendingPayoutOrders} đơn chờ · đã trả ${formatVnd(paidOutToSellers)}`,
      },
    ],
    [
      feeAppliedOrders,
      feeRate,
      paidOrdersCount,
      paidOutToSellers,
      pendingPayoutOrders,
      pendingPayouts,
      platformFees,
      premiumApprovedCount,
      premiumApprovedMonths,
      premiumMonthlyPrice,
      premiumPendingCount,
      premiumPendingTotal,
      premiumRevenue,
      theoreticalFees,
      totalPlatformRevenue,
      zeroFeeOrders,
    ]
  );

  const handleCopyReport = () => {
    const lines = [
      `BÁO CÁO VẬN HÀNH & DOANH THU SÀN REWORE (${formatDateOnly(new Date().toISOString())})`,
      `1. Vận hành:`,
      `- Người dùng hoạt động: ${totalUsers} (${totalUsersAll} tổng · ${Math.max(0, totalUsersAll - totalUsers)} đã khoá)`,
      `- Seller đang hoạt động: ${approvedSellers} (${approvedSellersAll} duyệt · ${activePremiumSellers} gói Premium)`,
      `- GMV đơn hợp lệ: ${formatVnd(gmv)} (${paidOrdersCount} đơn đã thanh toán; loại trừ ${cancelledOrdersCount} đơn huỷ ${formatVnd(cancelledOrdersGmv)})`,
      `- Đơn hôm nay: ${todaysOrders} (Tổng ${totalOrdersCount} đơn hệ thống)`,
      ``,
      `2. Doanh thu sàn = Phí hoa hồng + Doanh thu Premium:`,
      `- Phí hoa hồng (${feeRate}%): ${formatVnd(platformFees)} (${feeAppliedOrders} đơn thu ${feeRate}%, ${zeroFeeOrders} đơn miễn phí 0%; theo chuẩn ${feeRate}% toàn GMV: ${formatVnd(theoreticalFees)})`,
      `- Doanh thu Premium (${formatVnd(premiumMonthlyPrice)}/tháng): ${formatVnd(premiumRevenue)} (${premiumApprovedCount} gói đã duyệt · ${premiumApprovedMonths} tháng; chờ duyệt: ${premiumPendingCount} gói = ${formatVnd(premiumPendingTotal)})`,
      `- TỔNG DOANH THU SÀN THỰC THU: ${formatVnd(totalPlatformRevenue)} (theo chuẩn ${feeRate}% GMV + Premium: ${formatVnd(theoreticalPlatformRevenue)})`,
      ``,
      `3. Đối soát tiền hàng Seller:`,
      `- Đã thanh toán cho Seller (${settledOrdersCount} đơn): ${formatVnd(paidOutToSellers)}`,
      `- Chờ đối soát Seller (${pendingPayoutOrders} đơn): ${formatVnd(pendingPayouts)} (theo tỷ lệ 95% toàn GMV: ${formatVnd(theoreticalSellerShare)})`,
      `- Kiểm tra cân đối GMV: ${formatVnd(gmv)} = ${formatVnd(platformFees)} (Phí) + ${formatVnd(paidOutToSellers)} (Đã trả) + ${formatVnd(pendingPayouts)} (Chờ trả)`,
    ];
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(lines.join("\n"));
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2000);
    }
  };

  const handleExportCsv = () => {
    const csvRows = [
      ["Nhóm", "Chỉ tiêu", "Giá trị", "Ghi chú chi tiết"],
      ["Vận hành", "Người dùng hoạt động", String(totalUsers), `${totalUsersAll} tổng / ${Math.max(0, totalUsersAll - totalUsers)} đã khoá`],
      ["Vận hành", "Seller đang hoạt động", String(approvedSellers), `${approvedSellersAll} duyệt / ${activePremiumSellers} Premium`],
      ["Vận hành", "GMV đơn hợp lệ", String(gmv), `${paidOrdersCount} đơn hợp lệ (trừ ${cancelledOrdersCount} đơn huỷ)`],
      ["Vận hành", "Đơn hôm nay", String(todaysOrders), `Tổng ${totalOrdersCount} đơn`],
      ["Doanh thu sàn", "Tổng doanh thu sàn (Thực thu)", String(totalPlatformRevenue), `= ${platformFees} phí sàn + ${premiumRevenue} gói Premium`],
      ["Doanh thu sàn", `Phí hoa hồng (${feeRate}%)`, String(platformFees), `${feeAppliedOrders} đơn ${feeRate}%, ${zeroFeeOrders} đơn 0% (chuẩn ${feeRate}% GMV = ${theoreticalFees})`],
      ["Doanh thu sàn", "Doanh thu gói Premium", String(premiumRevenue), `${premiumApprovedCount} gói đã duyệt / ${premiumApprovedMonths} tháng (chờ duyệt: ${premiumPendingTotal})`],
      ["Đối soát Seller", "Chờ đối soát Seller", String(pendingPayouts), `${pendingPayoutOrders} đơn chưa chuyển`],
      ["Đối soát Seller", "Đã chuyển Seller", String(paidOutToSellers), `${settledOrdersCount} đơn đã đối soát`],
      [],
      ["Top Seller", "Số đơn", "GMV", "Phí sàn thu", "Thực nhận Seller", "Đã trả", "Chờ đối soát"],
      ...topSellers.map((item) => [
        item.seller.sellerProfile?.shopName ?? item.seller.email ?? item.seller.id,
        String(item.total_orders),
        String(item.gmv_total),
        String(item.platform_fee_total ?? 0),
        String(item.seller_net_total ?? item.gmv_total),
        String(item.paid_out_total ?? 0),
        String(item.pending_payout_total ?? 0),
      ]),
    ];

    const csvContent =
      "\uFEFF" +
      csvRows
        .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
        .join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rewore-bao-cao-doanh-thu-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell pendingSellers={pendingSellers} openReports={openReports}>
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Dashboard tổng quan</h1>
          <p className="admin-page-sub">
            Báo cáo vận hành, GMV, hoa hồng {feeRate}%, doanh thu gói Premium và công nợ đối soát Seller.
          </p>
          {apiMessage && <p className="sp-foryou-sub" style={{ color: "#ba1a1a" }}>{apiMessage}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyReport}
            className="admin-pill admin-pill-muted"
          >
            <span className="material-symbols-outlined text-[16px]">
              {copiedSummary ? "check" : "content_copy"}
            </span>
            {copiedSummary ? "Đã chép tóm tắt" : "Chép báo cáo"}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="admin-pill admin-pill-dark"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            Xuất CSV
          </button>
        </div>
      </header>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="space-y-6">
          {/* Hàng 1 — Vận hành */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#786a60]">
                Hàng 1 — Vận hành
              </h2>
              <span className="text-[11px] text-[#88726c]">Số liệu thời gian thực từ hệ thống</span>
            </div>
            <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {operationalStats.map((stat) => (
                <StatCard key={stat.label} {...stat} />
              ))}
            </section>
          </div>

          {/* Hàng 2 — Doanh thu sàn */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#974226]">
                Hàng 2 — Doanh thu sàn
              </h2>
              <span className="text-[11px] font-semibold text-[#55433d]">
                Công thức: Tổng doanh thu sàn = Phí hoa hồng ({feeRate}%) + Doanh thu gói Premium
              </span>
            </div>
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {revenueStats.map((stat) => (
                <StatCard key={stat.label} {...stat} />
              ))}
            </section>
          </div>

          {/* Bảng chi tiết công thức doanh thu & gói Premium phục vụ báo cáo */}
          <section className="admin-panel p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f2dfd1] pb-3">
              <div>
                <h2 className="admin-urgent-title" style={{ color: "#231a11", margin: 0 }}>
                  Chi tiết doanh thu &amp; đối soát tài chính
                </h2>
                <p className="text-xs text-[#655d52] mt-0.5">
                  Đối khớp trực tiếp với từng phiên giao dịch đơn hàng của Seller và các gói Seller Premium ({formatVnd(premiumMonthlyPrice)}/tháng).
                </p>
              </div>
              <span className="sp-count-badge">
                Cân đối: {formatVnd(gmv)} = {formatVnd(platformFees)} phí + {formatVnd(paidOutToSellers)} đã trả + {formatVnd(pendingPayouts)} chờ trả
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Khối 1: Công thức Doanh thu sàn */}
              <div className="rounded-2xl border border-[#e8d9cf] bg-[#fffaf6] p-4 space-y-2.5 text-xs">
                <p className="font-bold uppercase tracking-wider text-[#974226]">
                  1. Cơ cấu doanh thu sàn
                </p>
                <div className="flex justify-between gap-2 py-1.5 border-b border-[#f2dfd1]">
                  <span className="text-[#55433d]">GMV đơn hợp lệ ({paidOrdersCount} đơn đã thanh toán)</span>
                  <strong className="tabular-nums text-[#231a11]">{formatVnd(gmv)}</strong>
                </div>
                <div className="flex justify-between gap-2 py-1.5 border-b border-[#f2dfd1]">
                  <span className="text-[#55433d]">
                    Phí hoa hồng thực thu ({feeAppliedOrders} đơn thu {feeRate}%{zeroFeeOrders > 0 ? `, ${zeroFeeOrders} đơn 0%` : ""})
                  </span>
                  <strong className="tabular-nums text-[#231a11]">{formatVnd(platformFees)}</strong>
                </div>
                {zeroFeeOrders > 0 && (
                  <div className="flex justify-between gap-2 py-1.5 border-b border-[#f2dfd1] text-[#786a60]">
                    <span>Phí hoa hồng quy chuẩn {feeRate}% toàn GMV (tham chiếu)</span>
                    <span className="tabular-nums font-semibold">{formatVnd(theoreticalFees)}</span>
                  </div>
                )}
                <div className="flex justify-between gap-2 py-1.5 border-b border-[#f2dfd1]">
                  <span className="text-[#55433d]">
                    Doanh thu gói Premium đã duyệt ({premiumApprovedCount} gói · {premiumApprovedMonths} tháng × {formatVnd(premiumMonthlyPrice)})
                  </span>
                  <strong className="tabular-nums text-[#231a11]">{formatVnd(premiumRevenue)}</strong>
                </div>
                <div className="flex justify-between gap-2 py-2 text-sm font-bold text-[#974226]">
                  <span>Tổng doanh thu sàn (Phí + Premium)</span>
                  <span className="tabular-nums">{formatVnd(totalPlatformRevenue)}</span>
                </div>
                {zeroFeeOrders > 0 && (
                  <p className="text-[11px] text-[#786a60]">
                    * Nếu tính phí {feeRate}% trên cả {zeroFeeOrders} đơn miễn phí (400.000 đ ngày 02/12), tổng doanh thu quy chuẩn là{" "}
                    <strong>{formatVnd(theoreticalPlatformRevenue)}</strong>.
                  </p>
                )}
                {cancelledOrdersCount > 0 && (
                  <p className="text-[11px] text-[#786a60]">
                    * Đã loại trừ {cancelledOrdersCount} đơn huỷ/hoàn ({formatVnd(cancelledOrdersGmv)}) khỏi GMV và doanh thu.
                  </p>
                )}
              </div>

              {/* Khối 2: Bảng chi tiết gói Premium & Đối soát Seller */}
              <div className="rounded-2xl border border-[#e8d9cf] bg-[#fffaf6] p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold uppercase tracking-wider text-[#3d4a22]">
                    2. Giao dịch gói Premium ({premiumTransactions.length} đã duyệt · {premiumPendingTransactions.length} chờ)
                  </p>
                  <Link href="/admin/sellers" className="text-[11px] font-semibold text-[#974226] hover:underline">
                    Quản lý gói →
                  </Link>
                </div>

                {premiumTransactions.length === 0 && premiumPendingTransactions.length === 0 ? (
                  <p className="text-[#88726c] py-3">Chưa có giao dịch gói Premium nào.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {premiumTransactions.map((sub) => (
                      <div key={sub.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 border border-[#f2dfd1]">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#231a11] truncate">{sub.shopName}</p>
                          <p className="text-[11px] text-[#786a60]">
                            Premium {sub.durationMonths} tháng ({formatVnd(sub.unitMonthlyPrice)}/tháng) · {formatDateOnly(sub.reviewedAt || sub.createdAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-bold tabular-nums text-[#3d4a22]">{formatVnd(sub.amount)}</p>
                          <span className="text-[10px] font-bold uppercase text-[#3d4a22]">ĐÃ THU</span>
                        </div>
                      </div>
                    ))}
                    {premiumPendingTransactions.map((sub) => (
                      <div key={sub.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/70 px-3 py-2 border border-dashed border-[#dbc1b9]">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#55433d] truncate">{sub.shopName}</p>
                          <p className="text-[11px] text-[#88726c]">
                            Premium {sub.durationMonths} tháng · {formatDateOnly(sub.createdAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-semibold tabular-nums text-[#8b4c09]">{formatVnd(sub.amount)}</p>
                          <span className="text-[10px] font-bold uppercase text-[#8b4c09]">CHỜ DUYỆT</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-[#f2dfd1] grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-xl bg-white px-3 py-2 border border-[#f2dfd1]">
                    <span className="text-[#786a60] block">Đã chuyển Seller ({settledOrdersCount} đơn)</span>
                    <strong className="text-xs tabular-nums text-[#3d4a22]">{formatVnd(paidOutToSellers)}</strong>
                  </div>
                  <div className="rounded-xl bg-white px-3 py-2 border border-[#f2dfd1]">
                    <span className="text-[#786a60] block">Chờ đối soát Seller ({pendingPayoutOrders} đơn)</span>
                    <strong className="text-xs tabular-nums text-[#974226]">{formatVnd(pendingPayouts)}</strong>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      <section className="admin-urgent-card" style={{ marginTop: 24 }}>
        <span className="admin-urgent-badge"><span className="sp-live-dot" />ACTION</span>
        <h2 className="admin-urgent-title">Cần xử lý ngay</h2>
        <div className="admin-urgent-grid">
          <div className="admin-urgent-metric">
            <span className="admin-urgent-num">{pendingSellers}</span>
            <span className="admin-urgent-label">Hồ sơ seller đang chờ</span>
          </div>
          <div className="admin-urgent-metric">
            <span className="admin-urgent-num">{openReports}</span>
            <span className="admin-urgent-label">Report đang mở</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link className="admin-pill admin-pill-dark" href="/admin/sellers">
            <span className="material-symbols-outlined text-[16px]">verified_user</span>
            Người bán
          </Link>
          <Link className="admin-pill admin-pill-dark" href="/admin/reports">
            <span className="material-symbols-outlined text-[16px]">flag</span>
            Xem báo cáo
          </Link>
        </div>
      </section>

      {chartData.length > 0 ? (
        <GrowthChart data={chartData} />
      ) : (
        <section className="admin-chart-card">
          <EmptyState icon="monitoring" title="Chưa có dữ liệu tăng trưởng" desc="Biểu đồ sẽ xuất hiện khi backend trả dữ liệu thống kê theo ngày." />
        </section>
      )}

      <section className="admin-chart-card" style={{ marginTop: 24 }}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="admin-page-sub" style={{ margin: 0 }}>Phiên giao dịch Seller</p>
            <h2 className="admin-urgent-title" style={{ color: "#231a11", margin: 0 }}>
              Chi tiết doanh thu theo Shop
            </h2>
          </div>
          <span className="sp-count-badge">{topSellers.length} shop có đơn</span>
        </div>
        {topSellers.length === 0 ? (
          <EmptyState icon="storefront" title="Chưa có doanh thu" desc="Bảng chi tiết xuất hiện khi có đơn đã thanh toán." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#dbc1b9]/50 text-[11px] uppercase tracking-wider text-[#786a60]">
                <tr>
                  <th className="py-2.5 pr-3">Shop</th>
                  <th className="py-2.5 px-3">Gói</th>
                  <th className="py-2.5 px-3 text-right">Đơn hợp lệ</th>
                  <th className="py-2.5 px-3 text-right">GMV</th>
                  <th className="py-2.5 px-3 text-right">Phí sàn ({feeRate}%)</th>
                  <th className="py-2.5 px-3 text-right">Phần Seller</th>
                  <th className="py-2.5 pl-3 text-right">Chờ đối soát</th>
                </tr>
              </thead>
              <tbody>
                {topSellers.map((item, index) => {
                  const fee = item.platform_fee_total ?? 0;
                  const net = item.seller_net_total ?? Math.max(0, item.gmv_total - fee);
                  const pending = item.pending_payout_total ?? 0;
                  const planLabel = item.seller.sellerProfile?.subscriptionPlan === "PREMIUM" ? "PREMIUM" : "FREE";
                  return (
                    <tr key={item.seller.id} className="border-b border-[#f2dfd1] last:border-0">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-[#f8e5d6] text-[#974226] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#231a11] truncate">
                              {item.seller.sellerProfile?.shopName ?? sellerDisplayName(item.seller as never, item.seller.id)}
                            </p>
                            <p className="text-[11px] text-[#88726c] truncate">
                              {item.seller.email ?? item.seller.id} · Uy tín {item.seller.reputation ?? 0}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            planLabel === "PREMIUM" ? "bg-[#e6efd2] text-[#3d4a22]" : "bg-[#f2dfd1] text-[#55433d]"
                          }`}
                        >
                          {planLabel}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">{item.total_orders}</td>
                      <td className="py-3 px-3 text-right font-semibold tabular-nums text-[#231a11]">
                        {formatVnd(item.gmv_total)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#974226] font-semibold">
                        {formatVnd(fee)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#3d4a22]">
                        {formatVnd(net)}
                      </td>
                      <td className="py-3 pl-3 text-right tabular-nums font-semibold text-[#8b4c09]">
                        {formatVnd(pending)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-[#dbc1b9]/60 bg-[#fff8f5] text-xs font-bold">
                <tr>
                  <td className="py-3 pr-3 text-[#231a11]" colSpan={2}>
                    Tổng cộng ({topSellers.length} shop)
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">{paidOrdersCount}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-[#231a11]">{formatVnd(gmv)}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-[#974226]">{formatVnd(platformFees)}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-[#3d4a22]">{formatVnd(sellerNetTotal)}</td>
                  <td className="py-3 pl-3 text-right tabular-nums text-[#8b4c09]">{formatVnd(pendingPayouts)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </AdminShell>
  );
}
