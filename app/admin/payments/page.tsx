"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi, ApiError, formatVnd, type AdminWithdrawal } from "@/app/lib/api";
import { AdminShell } from "../../components/admin/AdminShell";

const inputClass = "rounded-xl border border-[#dbc1b9] px-3 py-2 text-sm focus:outline-none focus:border-[#974226]";

export default function AdminPaymentsPage() {
  const [items, setItems] = useState<AdminWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [activeId, setActiveId] = useState("");
  const [paid, setPaid] = useState<AdminWithdrawal | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [credit, setCredit] = useState({ email: "", amount: "", note: "" });
  const [crediting, setCrediting] = useState(false);

  const load = useCallback(
    () =>
      adminApi
        .withdrawals()
        .then((res) => setItems(res.data ?? []))
        .catch((err) => setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không tải được yêu cầu rút tiền." }))
        .finally(() => setLoading(false)),
    []
  );

  useEffect(() => {
    load();
  }, [load]);

  // Đang mở cửa sổ chuyển tiền: cứ vài giây kiểm tra lại, nếu tiền đã ra khỏi tài khoản sàn (SePay báo về) thì hiện thành công luôn.
  useEffect(() => {
    if (!activeId) return;
    const timer = setInterval(async () => {
      try {
        const res = await adminApi.withdrawals();
        const data = res.data ?? [];
        setItems(data);
        const current = data.find((entry) => entry.id === activeId);
        if (current && current.status === "COMPLETED") {
          setPaid(current);
          setActiveId("");
        }
      } catch {
        /* thử lại ở lần sau */
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [activeId]);

  const copy = (text: string) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {
      /* bỏ qua */
    }
  };

  const complete = async (item: AdminWithdrawal) => {
    if (!window.confirm(`Bạn đã chuyển ${formatVnd(item.amount)} về ${item.bankName} ${item.accountNumber} (${item.accountName})?`)) return;
    setBusyId(item.id);
    try {
      await adminApi.completeWithdrawal(item.id);
      setPaid(item);
      setActiveId("");
      await load();
    } catch (err) {
      setMessage({ type: "error", text: err instanceof ApiError ? err.message : "Không thể xác nhận." });
    } finally {
      setBusyId("");
    }
  };

  const reject = async (item: AdminWithdrawal) => {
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

  const pending = items.filter((item) => item.status === "PENDING");
  const active = pending.find((item) => item.id === activeId) ?? null;
  const history = items.filter((item) => item.status !== "PENDING");
  const totalPaid = history.filter((item) => item.status === "COMPLETED").reduce((sum, item) => sum + item.amount, 0);
  const pendingTotal = pending.reduce((sum, item) => sum + item.amount, 0);
  const dateTime = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }) : "-");

  return (
    <AdminShell pendingSellers={0} openReports={0}>
      <div className="flex w-full flex-col gap-6 px-10 py-8">
        <header>
          <h1 className="text-2xl font-semibold text-[#231a11]">Thanh toán</h1>
          <p className="mt-1 text-sm text-[#55433d]">
            Rút tiền ví của người bán: quét mã QR bằng app ngân hàng (đã có sẵn tài khoản, số tiền và nội dung), chuyển xong bấm &quot;Đã chuyển khoản&quot;.
          </p>
        </header>

        {message && (
          <p className={`rounded-xl px-4 py-3 text-sm ${message.type === "ok" ? "bg-[#e6efd2] text-[#3d4a22]" : "bg-[#ffdad6] text-[#93000a]"}`}>{message.text}</p>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#dbc1b9]/40 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#88726c]">Chờ chuyển</p>
            <p className="mt-1 text-xl font-bold text-[#8b4c09]">{formatVnd(pendingTotal)}</p>
            <p className="text-xs text-[#88726c]">{pending.length} yêu cầu</p>
          </div>
          <div className="rounded-2xl border border-[#dbc1b9]/40 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#88726c]">Đã chuyển</p>
            <p className="mt-1 text-xl font-bold text-[#3d4a22]">{formatVnd(totalPaid)}</p>
            <p className="text-xs text-[#88726c]">{history.filter((item) => item.status === "COMPLETED").length} giao dịch</p>
          </div>
          <div className="rounded-2xl border border-[#dbc1b9]/40 bg-white px-5 py-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#88726c]">Đã từ chối</p>
            <p className="mt-1 text-xl font-bold text-[#231a11]">{history.filter((item) => item.status === "REJECTED").length}</p>
            <p className="text-xs text-[#88726c]">đã hoàn tiền về ví</p>
          </div>
        </div>

        <h2 className="text-sm font-bold uppercase tracking-wide text-[#55433d]">Người đang yêu cầu rút tiền</h2>
        {loading ? (
          <p className="rounded-2xl border border-[#dbc1b9]/40 bg-white px-4 py-8 text-center text-sm text-[#88726c]">Đang tải...</p>
        ) : pending.length === 0 ? (
          <p className="rounded-2xl border border-[#dbc1b9]/40 bg-white px-4 py-8 text-center text-sm text-[#88726c]">
            Không có yêu cầu rút tiền nào đang chờ.
          </p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-[#dbc1b9]/40 bg-white divide-y divide-[#f2dfd1]">
            {pending.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveId(item.id)}
                className="flex w-full items-center gap-4 px-5 py-4 text-left hover:bg-[#fff8f5]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f2dfd1] text-sm font-bold text-[#974226]">
                  {(item.user.sellerProfile?.shopName ?? item.user.name).slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-[#231a11]">{item.user.sellerProfile?.shopName ?? item.user.name}</span>
                  <span className="block truncate text-xs text-[#88726c]">{item.bankName} · {item.accountNumber} · {dateTime(item.createdAt)}</span>
                </span>
                <span className="text-lg font-bold text-[#974226]">{formatVnd(item.amount)}</span>
                <span className="rounded-full bg-[#974226] px-4 py-1.5 text-xs font-semibold text-white">Thực hiện</span>
              </button>
            ))}
          </div>
        )}

        {paid && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={() => setPaid(null)}>
            <div className="w-full max-w-[400px] rounded-3xl bg-white p-8 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#e6efd2] text-[#3d4a22]">
                <span className="material-symbols-outlined text-[36px]" style={{ fontVariationSettings: "'FILL' 1" }}>check_circle</span>
              </span>
              <h3 className="mt-4 text-xl font-bold text-[#231a11]">Chuyển tiền thành công</h3>
              <p className="mt-2 text-3xl font-bold text-[#974226]">{formatVnd(paid.amount)}</p>
              <p className="mt-2 text-sm text-[#55433d]">
                {paid.user.sellerProfile?.shopName ?? paid.user.name}
                <span className="block text-xs text-[#88726c]">{paid.accountName} · {paid.bankName} {paid.accountNumber}</span>
              </p>
              <p className="mt-3 text-xs text-[#88726c]">Giao dịch đã được lưu vào Lịch sử chuyển tiền.</p>
              <button type="button" onClick={() => setPaid(null)} className="mt-5 w-full rounded-full bg-[#974226] py-2.5 text-sm font-semibold text-white hover:bg-[#b65a3c]">
                Xong
              </button>
            </div>
          </div>
        )}

        {active && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={() => setActiveId("")}>
            <div className="w-full max-w-[560px] rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-lg font-bold text-[#231a11]">Chuyển tiền cho người bán</h3>
                  <p className="truncate text-xs text-[#88726c]">{active.user.sellerProfile?.shopName ?? active.user.name} · {active.user.email}</p>
                </div>
                <button type="button" aria-label="Đóng" onClick={() => setActiveId("")} className="rounded-full p-1 text-[#88726c] hover:bg-[#f2dfd1]">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
              <div className="mt-4 flex flex-col gap-5 sm:flex-row">
                <div className="shrink-0 sm:w-[210px]">
                  {active.qrUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={active.qrUrl} alt="QR chuyển khoản" className="mx-auto w-[210px] rounded-xl border border-[#f2dfd1] bg-white" />
                  ) : (
                    <div className="flex h-[210px] w-[210px] items-center justify-center rounded-xl bg-[#fff8f5] border border-[#f2dfd1] px-3 text-center text-xs text-[#88726c]">
                      Không nhận ra ngân hàng, chuyển thủ công theo thông tin bên cạnh.
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="text-2xl font-bold text-[#974226]">{formatVnd(active.amount)}</p>
                  <dl className="mt-2 space-y-1 text-xs text-[#55433d]">
                    <div><dt className="inline text-[#88726c]">Ngân hàng: </dt><dd className="inline font-semibold">{active.bankName}</dd></div>
                    <div>
                      <dt className="inline text-[#88726c]">Số TK: </dt>
                      <dd className="inline font-mono font-semibold">{active.accountNumber}</dd>{" "}
                      <button type="button" onClick={() => copy(active.accountNumber)} className="text-[#974226] hover:underline">Sao chép</button>
                    </div>
                    <div><dt className="inline text-[#88726c]">Chủ TK: </dt><dd className="inline font-semibold">{active.accountName}</dd></div>
                    {active.transferMemo && <div><dt className="inline text-[#88726c]">Nội dung: </dt><dd className="inline font-mono">{active.transferMemo}</dd></div>}
                    <div className="text-[#88726c]">Yêu cầu lúc {dateTime(active.createdAt)}</div>
                  </dl>
                  <p className="mt-3 rounded-xl bg-[#fff8f5] px-3 py-2 text-[11px] leading-relaxed text-[#55433d]">
                    Quét QR bằng app ngân hàng. Nếu chuyển từ tài khoản sàn đã nối SePay, trang tự báo thành công; nếu không, chuyển xong bấm &quot;Đã chuyển khoản&quot;.
                  </p>
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2">
                <button disabled={busyId === active.id} onClick={() => reject(active)} className="rounded-full border border-[#dbc1b9] px-5 py-2 text-sm font-semibold text-[#55433d] hover:bg-[#feeadc] disabled:opacity-60">
                  Từ chối
                </button>
                <button disabled={busyId === active.id} onClick={() => complete(active)} className="rounded-full bg-[#556138] px-5 py-2 text-sm font-semibold text-white hover:bg-[#3f4b25] disabled:opacity-60">
                  {busyId === active.id ? "Đang xử lý..." : "Đã chuyển khoản"}
                </button>
              </div>
            </div>
          </div>
        )}


        <div className="overflow-hidden rounded-2xl border border-[#dbc1b9]/40 bg-white">
          <div className="border-b border-[#f2dfd1] bg-[#fff8f5] px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#55433d]">
            Lịch sử chuyển tiền ({history.length})
          </div>
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f8e5d6]/60 text-xs uppercase tracking-wide text-[#55433d]">
              <tr>
                <th className="px-4 py-2.5">Thời gian</th>
                <th className="px-4 py-2.5">Người bán</th>
                <th className="px-4 py-2.5">Chuyển về</th>
                <th className="px-4 py-2.5 text-right">Số tiền</th>
                <th className="px-4 py-2.5">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td className="px-4 py-6 text-center text-[#88726c]" colSpan={5}>Chưa có giao dịch nào.</td>
                </tr>
              ) : (
                history.map((item) => (
                  <tr key={item.id} className="border-t border-[#f2dfd1]">
                    <td className="px-4 py-3 text-xs text-[#55433d]">{dateTime(item.processedAt ?? item.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span className="block font-semibold text-[#231a11]">{item.user.sellerProfile?.shopName ?? item.user.name}</span>
                      <span className="text-[11px] text-[#88726c]">{item.user.email}</span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {item.bankName} · <span className="font-mono">{item.accountNumber}</span>
                      <span className="block text-[#88726c]">{item.accountName}</span>
                    </td>
                    <td className={`px-4 py-3 text-right font-semibold ${item.status === "COMPLETED" ? "text-[#3d4a22]" : "text-[#88726c] line-through"}`}>
                      {item.status === "COMPLETED" ? "-" : ""}{formatVnd(item.amount)}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 font-semibold ${item.status === "COMPLETED" ? "bg-[#e6efd2] text-[#3d4a22]" : "bg-[#ffdad6] text-[#93000a]"}`}>
                        {item.status === "COMPLETED" ? "Đã chuyển" : "Đã từ chối"}
                      </span>
                      {item.status === "REJECTED" && item.note && <span className="block text-[11px] text-[#88726c] mt-0.5">{item.note}</span>}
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
            <input required type="email" value={credit.email} onChange={(e) => setCredit({ ...credit, email: e.target.value })} placeholder="Email người nhận" className={inputClass} />
            <input required inputMode="numeric" value={credit.amount} onChange={(e) => setCredit({ ...credit, amount: e.target.value })} placeholder="Số tiền (₫)" className={inputClass} />
            <input required minLength={2} value={credit.note} onChange={(e) => setCredit({ ...credit, note: e.target.value })} placeholder="Lý do (vd: CK sai nội dung, mã GD...)" className={inputClass} />
            <button disabled={crediting} className="rounded-full bg-[#974226] px-5 py-2 text-sm font-semibold text-white hover:bg-[#b65a3c] disabled:opacity-60">
              {crediting ? "Đang cộng..." : "Cộng tiền"}
            </button>
          </div>
        </form>
      </div>
    </AdminShell>
  );
}
