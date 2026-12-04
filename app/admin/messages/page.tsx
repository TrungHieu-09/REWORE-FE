"use client";

import { Suspense } from "react";
import MessagingWorkspace from "../../components/messages/MessagingWorkspace";
import { AdminShell } from "../../components/admin/AdminShell";
import { useAdminBadges } from "../../components/admin/useAdminBadges";

export default function AdminMessagesPage() {
  const { pendingSellers, openReports, unreadMessages } = useAdminBadges();

  return (
    <AdminShell
      pendingSellers={pendingSellers}
      openReports={openReports}
      unreadMessages={unreadMessages}
    >
      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Tin nhắn hỗ trợ Seller</h1>
          <p className="admin-page-sub">
            Theo dõi báo cáo chuyển khoản gói Premium từ Shop và phản hồi ngay sau khi kích hoạt.
          </p>
        </div>
      </header>

      <Suspense fallback={<div className="min-h-[540px]" />}>
        <MessagingWorkspace variant="admin" basePath="/admin/messages" defaultFilter="all" />
      </Suspense>
    </AdminShell>
  );
}
