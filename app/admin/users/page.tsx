"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminImage } from "../../components/admin/AdminImage";
import { AdminShell } from "../../components/admin/AdminShell";
import { EmptyState, LoadingSkeleton } from "../../components/admin/AdminStates";
import { DataTable, type DataColumn } from "../../components/admin/DataTable";
import { DetailDrawer } from "../../components/admin/DetailDrawer";
import { PillButton } from "../../components/admin/PillButton";
import { roleTone, sellerStatusTone, StatusBadge, userStatusTone } from "../../components/admin/StatusBadge";
import { useAdminBadges } from "../../components/admin/useAdminBadges";
import AddUserPanel from "../../components/admin/AddUserPanel";
import ResetPasswordBox from "../../components/admin/ResetPasswordBox";
import { adminApi, type Order, type Role, type SellerApplication, type User } from "../../lib/api";
import { formatShortDate, formatVnd, initials, normalizedStatusLabel } from "../_utils";

type RoleTab = "ALL" | Role;
type UserStatusTab = "active" | "banned";
type SellerProfileWithImages = SellerApplication | NonNullable<User["sellerProfile"]>;
type SellerProfileImageField =
  | "idCardFrontImage"
  | "idCardBackImage"
  | "idCardFrontUrl"
  | "idCardBackUrl"
  | "selfieUrl"
  | "id_card_front_url"
  | "id_card_back_url"
  | "selfie_url";

const ROLE_TABS: { key: RoleTab; label: string }[] = [
  { key: "ALL", label: "Tất cả" },
  { key: "BUYER", label: "Buyer" },
  { key: "SELLER", label: "Seller" },
  { key: "ADMIN", label: "Admin" },
];

const STATUS_TABS: { key: UserStatusTab; label: string }[] = [
  { key: "active", label: "Active" },
  { key: "banned", label: "Banned" },
];

const sellerProfileImageField = (profile: SellerProfileWithImages | null | undefined, field: SellerProfileImageField) => {
  const value = profile ? (profile as Partial<Record<SellerProfileImageField, string | null>>)[field] : "";
  return value ?? "";
};

const sellerProfileIdFront = (profile?: SellerProfileWithImages | null) =>
  sellerProfileImageField(profile, "id_card_front_url") ||
  sellerProfileImageField(profile, "idCardFrontUrl") ||
  sellerProfileImageField(profile, "idCardFrontImage");

const sellerProfileIdBack = (profile?: SellerProfileWithImages | null) =>
  sellerProfileImageField(profile, "id_card_back_url") ||
  sellerProfileImageField(profile, "idCardBackUrl") ||
  sellerProfileImageField(profile, "idCardBackImage");

const sellerProfileSelfie = (profile?: SellerProfileWithImages | null) =>
  sellerProfileImageField(profile, "selfie_url") || sellerProfileImageField(profile, "selfieUrl");

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellerProfiles, setSellerProfiles] = useState<SellerApplication[]>([]);
  const [selected, setSelected] = useState<User | null>(null);
  const [roleTab, setRoleTab] = useState<RoleTab>("ALL");
  const [statusTab, setStatusTab] = useState<UserStatusTab>("active");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [banOpen, setBanOpen] = useState(false);
  const [banReason, setBanReason] = useState("");
  const [drawerMessage, setDrawerMessage] = useState("");
  const [toast, setToast] = useState("");
  const [apiMessage, setApiMessage] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [repDelta, setRepDelta] = useState("");
  const [repReason, setRepReason] = useState("");
  const [editActionsOpen, setEditActionsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [edit, setEdit] = useState({ name: "", email: "", phone: "", address: "", password: "" });
  const { pendingSellers, openReports } = useAdminBadges();

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setApiMessage("");

      Promise.allSettled([
        adminApi.users({ limit: 80, search: search.trim() || undefined, status: statusTab }),
        adminApi.orders({ limit: 100 }),
        adminApi.sellerApplications({ limit: 100 }),
      ]).then(([userResult, orderResult, sellerResult]) => {
        if (cancelled) return;

        if (userResult.status === "fulfilled") {
          setUsers(userResult.value.data);
        } else {
          setUsers([]);
          setApiMessage("Users API chưa sẵn sàng hoặc chưa có quyền admin.");
        }

        if (orderResult.status === "fulfilled") {
          setOrders(orderResult.value.data);
        }

        if (sellerResult.status === "fulfilled") {
          setSellerProfiles(sellerResult.value.data);
        }

        setLoading(false);
      });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search, statusTab]);

  const filteredUsers = useMemo(
    () => (roleTab === "ALL" ? users : users.filter((user) => user.role === roleTab)),
    [roleTab, users]
  );

  const selectedOrders = useMemo(
    () =>
      selected
        ? orders.filter((order) => order.buyerId === selected.id || order.sellerId === selected.id).slice(0, 5)
        : [],
    [orders, selected]
  );

  const selectedSellerApplication = useMemo(
    () => sellerProfiles.find((profile) => profile.userId === selected?.id || profile.user?.id === selected?.id) ?? null,
    [selected, sellerProfiles]
  );

  const selectedSellerProfile = selectedSellerApplication ?? selected?.sellerProfile ?? null;

  const updateUser = (next: User) => {
    setUsers((items) => items.map((item) => (item.id === next.id ? { ...item, ...next } : item)));
    setSelected((current) => (current?.id === next.id ? { ...current, ...next } : current));
  };

  const changeRole = async (role: "BUYER" | "SELLER") => {
    if (!selected) return;
    const label = role === "SELLER" ? "mở shop (cho phép bán hàng) cho" : "khoá quyền bán hàng của";
    if (!window.confirm(`Bạn chắc chắn muốn ${label} ${selected.email}?`)) return;

    setBusyId(selected.id);
    setDrawerMessage("");
    try {
      const res = await adminApi.changeUserRole(selected.id, { role });
      updateUser({ ...selected, ...res.data });
      setToast(role === "SELLER" ? "Đã mở shop cho người dùng." : "Đã khoá quyền bán hàng.");
    } catch (err) {
      setDrawerMessage(err instanceof Error ? err.message : "Không thể đổi role.");
    } finally {
      setBusyId("");
    }
  };

  const openUserDrawer = useCallback((user: User, expandEditActions = false) => {
    setSelected(user);
    setBanOpen(false);
    setBanReason("");
    setDrawerMessage("");
    setEditOpen(false);
    setEditActionsOpen(expandEditActions);
  }, []);

  const openEdit = () => {
    if (!selected) return;
    setEdit({ name: selected.name, email: selected.email, phone: selected.phone ?? "", address: selected.address ?? "", password: "" });
    setEditActionsOpen(true);
    setEditOpen(true);
    setDrawerMessage("");
  };

  const saveEdit = async () => {
    if (!selected) return;
    const trimmedName = edit.name.trim();
    const trimmedEmail = edit.email.trim();
    if (trimmedName.length < 2) {
      setDrawerMessage("Họ tên phải có ít nhất 2 ký tự.");
      return;
    }
    if (!trimmedEmail) {
      setDrawerMessage("Email không được để trống.");
      return;
    }
    if (edit.password && edit.password.length < 6) {
      setDrawerMessage("Mật khẩu mới phải có ít nhất 6 ký tự.");
      return;
    }

    setBusyId(selected.id);
    setDrawerMessage("");
    try {
      const res = await adminApi.updateUser(selected.id, {
        name: trimmedName,
        email: trimmedEmail,
        phone: edit.phone.trim(),
        address: edit.address.trim(),
        ...(edit.password ? { password: edit.password } : {}),
      });
      updateUser({ ...selected, ...res.data });
      setEditOpen(false);
      setEditActionsOpen(false);
      setToast("Đã cập nhật thông tin người dùng.");
    } catch (err) {
      setDrawerMessage(err instanceof Error ? err.message : "Không thể cập nhật.");
    } finally {
      setBusyId("");
    }
  };

  const deleteSelected = async () => {
    if (!selected) return;
    if (!window.confirm(`Xoá hẳn tài khoản ${selected.email}? Hành động này không thể hoàn tác.`)) return;
    setBusyId(selected.id);
    setDrawerMessage("");
    try {
      await adminApi.deleteUser(selected.id);
      setUsers((items) => items.filter((item) => item.id !== selected.id));
      setSelected(null);
      setToast("Đã xoá tài khoản.");
    } catch (err) {
      setDrawerMessage(err instanceof Error ? err.message : "Không thể xoá tài khoản.");
    } finally {
      setBusyId("");
    }
  };

  const adjustReputation = async () => {
    if (!selected) return;
    const delta = Number(repDelta);
    if (!Number.isInteger(delta) || delta === 0 || delta < -100 || delta > 100) {
      setDrawerMessage("Điểm thay đổi phải là số nguyên khác 0 (từ -100 đến 100).");
      return;
    }
    if (repReason.trim().length < 2) {
      setDrawerMessage("Cần ghi lý do điều chỉnh điểm.");
      return;
    }

    setBusyId(selected.id);
    setDrawerMessage("");
    try {
      const res = await adminApi.adjustReputation(selected.id, { delta, reason: repReason.trim() });
      updateUser({ ...selected, ...res.data });
      setRepDelta("");
      setRepReason("");
      setToast("Đã cập nhật điểm uy tín.");
    } catch (err) {
      setDrawerMessage(err instanceof Error ? err.message : "Không thể cập nhật điểm.");
    } finally {
      setBusyId("");
    }
  };

  const banUser = async () => {
    if (!selected) return;
    if (!banReason.trim()) {
      setDrawerMessage("Nhập lý do khóa tài khoản trước khi gửi.");
      return;
    }

    setBusyId(selected.id);
    setDrawerMessage("");
    try {
      const res = await adminApi.banUser(selected.id, banReason.trim());
      updateUser({ ...selected, ...res.data, isBanned: true, bannedReason: banReason.trim() });
      setBanOpen(false);
      setBanReason("");
      setToast("Đã khóa tài khoản người dùng.");
    } catch (err) {
      setDrawerMessage(err instanceof Error ? err.message : "Không thể khóa tài khoản.");
    } finally {
      setBusyId("");
    }
  };

  const unbanUser = async () => {
    if (!selected) return;

    setBusyId(selected.id);
    setDrawerMessage("");
    try {
      const res = await adminApi.unbanUser(selected.id);
      updateUser({ ...selected, ...res.data, isBanned: false, bannedReason: null, bannedAt: null });
      setToast("Đã mở khóa tài khoản người dùng.");
    } catch (err) {
      setDrawerMessage(err instanceof Error ? err.message : "Không thể mở khóa tài khoản.");
    } finally {
      setBusyId("");
    }
  };

  const columns = useMemo<DataColumn<User>[]>(
    () => [
      {
        key: "user",
        header: "Người dùng",
        render: (user) => (
          <div className="admin-user-cell">
            <span className="admin-list-avatar">{initials(user.name)}</span>
            <div>
              <strong>{user.name}</strong>
              <p className="admin-table-muted">{user.phone ?? "No phone"}</p>
            </div>
          </div>
        ),
      },
      { key: "email", header: "Email", render: (user) => user.email },
      { key: "role", header: "Role", render: (user) => <StatusBadge label={user.role} tone={roleTone(user.role)} /> },
      {
        key: "status",
        header: "Trạng thái",
        render: (user) => (
          <StatusBadge label={user.isBanned ? "BANNED" : "ACTIVE"} tone={userStatusTone(user.isBanned)} />
        ),
      },
      { key: "created", header: "Ngày tạo", render: (user) => formatShortDate(user.createdAt) },
      {
        key: "actions",
        header: "Thao tác",
        render: (user) => (
          <PillButton
            tone="accent"
            onClick={(e) => {
              e.stopPropagation();
              openUserDrawer(user, true);
            }}
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
            Chỉnh sửa
          </PillButton>
        ),
      },
    ],
    [openUserDrawer]
  );

  return (
    <AdminShell pendingSellers={pendingSellers} openReports={openReports}>
      {toast && <div className="admin-toast">{toast}</div>}

      <header className="admin-page-head">
        <div>
          <h1 className="admin-page-title">Quản lý người dùng</h1>
          <p className="admin-page-sub">Tìm kiếm, kiểm tra role và xử lý tài khoản vi phạm.</p>
          {apiMessage && <p className="sp-foryou-sub" style={{ color: "#ba1a1a" }}>{apiMessage}</p>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className="sp-count-badge">{filteredUsers.length} user</span>
          <PillButton tone="green" onClick={() => setAddOpen((value) => !value)}>
            <span className="material-symbols-outlined text-[16px]">{addOpen ? "close" : "person_add"}</span>
            {addOpen ? "Đóng" : "Thêm người dùng"}
          </PillButton>
        </div>
      </header>

      {addOpen && (
        <AddUserPanel
          onCancel={() => setAddOpen(false)}
          onCreated={(user, message) => {
            setUsers((items) => [user, ...items.filter((item) => item.id !== user.id)]);
            setAddOpen(false);
            setToast(message);
          }}
        />
      )}

      <section className="admin-panel admin-filter-bar">
        <label className="admin-search-wrap">
          <span className="material-symbols-outlined">search</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Tìm theo email hoặc tên"
          />
        </label>

        <div className="admin-filter-groups">
          <div className="sp-quick-tabs admin-tabs-row">
            {ROLE_TABS.map((item) => (
              <button
                key={item.key}
                className={`sp-quick-tab${roleTab === item.key ? " active" : ""}`}
                onClick={() => setRoleTab(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="sp-quick-tabs admin-tabs-row">
            {STATUS_TABS.map((item) => (
              <button
                key={item.key}
                className={`sp-quick-tab${statusTab === item.key ? " active" : ""}`}
                onClick={() => setStatusTab(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <DataTable
          rows={filteredUsers}
          columns={columns}
          onRowClick={(user) => openUserDrawer(user, false)}
          empty={<EmptyState icon="group" title="Không có người dùng" desc="Không có user nào khớp bộ lọc hiện tại." />}
        />
      )}

      <DetailDrawer open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.name ?? ""} subtitle="User detail">
        {selected && (
          <div className="flex flex-col gap-5">
            <div className="admin-detail-grid">
              <div className="admin-detail-box">
                <span className="admin-detail-label">Email</span>
                <span className="admin-detail-value">{selected.email}</span>
              </div>
              <div className="admin-detail-box">
                <span className="admin-detail-label">Phone</span>
                <span className="admin-detail-value">{selected.phone ?? "Not provided"}</span>
              </div>
              <div className="admin-detail-box">
                <span className="admin-detail-label">Role</span>
                <StatusBadge label={selected.role} tone={roleTone(selected.role)} />
              </div>
              <div className="admin-detail-box">
                <span className="admin-detail-label">Status</span>
                <StatusBadge label={selected.isBanned ? "BANNED" : "ACTIVE"} tone={userStatusTone(selected.isBanned)} />
              </div>
              <div className="admin-detail-box">
                <span className="admin-detail-label">Created</span>
                <span className="admin-detail-value">{formatShortDate(selected.createdAt)}</span>
              </div>
              <div className="admin-detail-box">
                <span className="admin-detail-label">Email verified</span>
                <StatusBadge label={selected.isVerified ? "VERIFIED" : "UNVERIFIED"} tone={selected.isVerified ? "green" : "orange"} />
              </div>
            </div>

            {selected.isBanned && selected.bannedReason && (
              <div className="admin-warning-banner">
                <span className="material-symbols-outlined">block</span>
                <span>{selected.bannedReason}</span>
              </div>
            )}

            <div className="admin-detail-box">
              <span className="admin-detail-label">Seller profile</span>
              {selectedSellerProfile ? (
                <div className="admin-mini-list">
                  <span className="admin-detail-value">{selectedSellerProfile.shopName}</span>
                  <StatusBadge
                    label={normalizedStatusLabel(selectedSellerProfile.status)}
                    tone={sellerStatusTone(selectedSellerProfile.status)}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="admin-detail-label">CCCD mặt trước</span>
                      <div className="admin-id-image">
                        <AdminImage src={sellerProfileIdFront(selectedSellerProfile)} alt="CCCD mặt trước" />
                      </div>
                    </div>
                    <div>
                      <span className="admin-detail-label">CCCD mặt sau</span>
                      <div className="admin-id-image">
                        <AdminImage src={sellerProfileIdBack(selectedSellerProfile)} alt="CCCD mặt sau" />
                      </div>
                    </div>
                    <div>
                      <span className="admin-detail-label">Selfie xác minh</span>
                      <div className="admin-id-image">
                        <AdminImage src={sellerProfileSelfie(selectedSellerProfile)} alt="Selfie xác minh" />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <span className="admin-detail-value">No seller profile</span>
              )}
            </div>

            <div className="admin-detail-box">
              <span className="admin-detail-label">Đơn hàng gần đây</span>
              {selectedOrders.length === 0 ? (
                <span className="admin-detail-value">Chưa có đơn hàng gần đây</span>
              ) : (
                <div className="admin-mini-list">
                  {selectedOrders.map((order) => (
                    <div className="admin-mini-row" key={order.id}>
                      <div>
                        <strong>{order.product?.title ?? order.id}</strong>
                        <p className="admin-table-muted">{formatShortDate(order.createdAt)}</p>
                      </div>
                      <span className="sp-price text-[18px]">{formatVnd(order.totalPrice)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {drawerMessage && <p className="sp-foryou-sub" style={{ color: "#ba1a1a" }}>{drawerMessage}</p>}

            <div className="admin-detail-box">
              <span className="admin-detail-label">Thông tin tài khoản</span>
              {editOpen ? (
                <div className="mt-2 grid gap-2">
                  <input className="admin-input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Họ tên" />
                  <input className="admin-input" type="email" value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} placeholder="Email" />
                  <input className="admin-input" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} placeholder="Số điện thoại" />
                  <input className="admin-input" value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} placeholder="Địa chỉ" />
                  <input
                    className="admin-input"
                    type="password"
                    autoComplete="new-password"
                    value={edit.password}
                    onChange={(e) => setEdit({ ...edit, password: e.target.value })}
                    placeholder="Mật khẩu mới (bỏ trống nếu không đổi)"
                  />
                  <div className="flex flex-wrap gap-2">
                    <PillButton tone="green" disabled={busyId === selected.id} onClick={saveEdit}>Lưu</PillButton>
                    <PillButton tone="muted" onClick={() => setEditOpen(false)}>Huỷ</PillButton>
                  </div>
                </div>
              ) : editActionsOpen ? (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <PillButton tone="green" disabled={busyId === selected.id} onClick={openEdit}>
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    Sửa thông tin
                  </PillButton>
                  {selected.role !== "ADMIN" && (
                    <PillButton tone="red" disabled={busyId === selected.id} onClick={deleteSelected}>
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                      Xoá
                    </PillButton>
                  )}
                  <PillButton tone="muted" onClick={() => setEditActionsOpen(false)}>
                    Đóng
                  </PillButton>
                </div>
              ) : (
                <div className="mt-2">
                  <PillButton
                    tone="green"
                    onClick={() => {
                      setEditActionsOpen(true);
                      setDrawerMessage("");
                    }}
                  >
                    <span className="material-symbols-outlined text-[16px]">edit</span>
                    Chỉnh sửa
                  </PillButton>
                </div>
              )}
            </div>

            <div className="admin-detail-box">
              <span className="admin-detail-label">Điểm uy tín: {selected.reputation ?? 0}/100</span>
              <div className="mt-2 grid grid-cols-[90px_1fr_auto] gap-2 items-center">
                <input
                  className="admin-input"
                  type="number"
                  value={repDelta}
                  onChange={(event) => setRepDelta(event.target.value)}
                  placeholder="+/- điểm"
                />
                <input
                  className="admin-input"
                  value={repReason}
                  onChange={(event) => setRepReason(event.target.value)}
                  placeholder="Lý do (bắt buộc)"
                />
                <PillButton tone="green" disabled={busyId === selected.id} onClick={adjustReputation}>
                  Cập nhật
                </PillButton>
              </div>
            </div>

            {selected.role !== "ADMIN" && (
              <ResetPasswordBox
                key={selected.id}
                userId={selected.id}
                email={selected.email}
                onSuccess={(msg) => setToast(msg)}
              />
            )}

            {selected.role === "BUYER" && (
              <PillButton tone="green" disabled={busyId === selected.id} onClick={() => changeRole("SELLER")}>
                <span className="material-symbols-outlined text-[16px]">storefront</span>
                Mở shop hộ
              </PillButton>
            )}
            {selected.role === "SELLER" && (
              <PillButton tone="red" disabled={busyId === selected.id} onClick={() => changeRole("BUYER")}>
                <span className="material-symbols-outlined text-[16px]">person_off</span>
                Khoá bán hàng
              </PillButton>
            )}

            {selected.isBanned ? (
              <PillButton tone="green" disabled={busyId === selected.id} onClick={unbanUser}>
                <span className="material-symbols-outlined text-[16px]">lock_open</span>
                Mở khoá
              </PillButton>
            ) : (
              <div>
                <PillButton tone="red" disabled={busyId === selected.id} onClick={() => setBanOpen((value) => !value)}>
                  <span className="material-symbols-outlined text-[16px]">block</span>
                  Khoá tài khoản
                </PillButton>

                {banOpen && (
                  <div className="admin-reject-box">
                    <label className="admin-detail-label" htmlFor="ban-reason">Lý do khóa</label>
                    <textarea
                      id="ban-reason"
                      className="admin-textarea"
                      value={banReason}
                      onChange={(event) => setBanReason(event.target.value)}
                      placeholder="Ví dụ: spam, gian lận thanh toán, lừa đảo..."
                    />
                    <div className="mt-3">
                      <PillButton tone="red" disabled={busyId === selected.id} onClick={banUser}>
                        Xác nhận khóa
                      </PillButton>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </DetailDrawer>
    </AdminShell>
  );
}
