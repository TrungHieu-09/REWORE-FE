"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CATEGORY_OPTIONS, categoryLabel } from "../../lib/categories";
import { adminApi, ApiError, apiAssetUrl, productsApi, sellerDisplayName, type Product } from "../../lib/api";
import { AdminShell } from "../../components/admin/AdminShell";
import { useAdminBadges } from "../../components/admin/useAdminBadges";

const formatVnd = (n: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(n);

type Sort = "newest" | "price_asc" | "price_desc" | "popular";

function AdminBrowseContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Từ khoá lấy từ URL (?q=) để thanh tìm kiếm trên đầu trang và ô tìm trong trang dùng chung.
  const query = searchParams.get("q") ?? "";
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(query);
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [selected, setSelected] = useState<Product | null>(null);
  const [imgIndex, setImgIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const { pendingSellers, openReports } = useAdminBadges();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearch(query);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    productsApi
      .list({ limit: 48, status: "ACTIVE", sortBy: sort, search: query || undefined, category: category || undefined })
      .then((res) => !cancelled && setItems(res.data))
      .catch(() => !cancelled && setItems([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query, category, sort]);

  const moderate = async (product: Product, kind: "hide" | "remove") => {
    const confirmText = kind === "hide" ? `Ẩn "${product.title}" khỏi chợ?` : `Xoá "${product.title}"? Hành động này không thể hoàn tác.`;
    if (!window.confirm(confirmText)) return;
    const reason = kind === "hide" ? "Admin ẩn khỏi chợ" : "Admin xoá món";
    setBusy(true);
    setNote(null);
    try {
      if (kind === "hide") await adminApi.hideProduct(product.id, reason);
      else await adminApi.removeProduct(product.id, reason);
      setItems((list) => list.filter((item) => item.id !== product.id));
      setSelected(null);
      setNote({ ok: true, text: kind === "hide" ? "Đã ẩn món khỏi chợ." : "Đã xoá món." });
    } catch (err) {
      const activeOrder = err instanceof ApiError && err.status === 409;
      setNote({
        ok: false,
        text: activeOrder ? "Món này đang có đơn hàng chưa hoàn tất nên chưa xoá hoặc ẩn được. Hãy đợi đơn xong hoặc huỷ đơn trước." : err instanceof ApiError ? err.message : "Không thể thực hiện.",
      });
    } finally {
      setBusy(false);
    }
  };

  const open = (product: Product) => {
    setSelected(product);
    setImgIndex(0);
  };

  return (
    <AdminShell pendingSellers={pendingSellers} openReports={openReports}>
    <div className="w-full space-y-6 px-10 py-8">
      <div>
        <h1 className="text-3xl font-bold text-[#231a11]" style={{ fontFamily: "'Playfair Display', serif" }}>Xem chợ</h1>
        <p className="text-sm text-[#55433d] mt-1">Xem chợ như người mua thấy, ngay trong trang quản trị. Bấm vào món để xem chi tiết, ẩn khỏi chợ hoặc xoá khi vi phạm.</p>
      </div>

      {note && <p className={`rounded-xl px-4 py-3 text-sm ${note.ok ? "bg-[#e6efd2] text-[#3d4a22]" : "bg-[#ffdad6] text-[#93000a]"}`}>{note.text}</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const q = search.trim();
          router.push(q ? `/admin/browse?q=${encodeURIComponent(q)}` : "/admin/browse");
        }}
        className="flex flex-wrap gap-3 items-center"
      >
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm món đồ..." className="flex-1 min-w-[220px] px-4 py-2.5 rounded-full border border-[#dbc1b9]/60 bg-white text-sm focus:outline-none focus:border-[#974226]" />
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-4 py-2.5 rounded-full border border-[#dbc1b9]/60 bg-white text-sm">
          <option value="">Tất cả danh mục</option>
          {CATEGORY_OPTIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="px-4 py-2.5 rounded-full border border-[#dbc1b9]/60 bg-white text-sm">
          <option value="newest">Mới nhất</option>
          <option value="price_asc">Giá tăng dần</option>
          <option value="price_desc">Giá giảm dần</option>
          <option value="popular">Nổi bật</option>
        </select>
        <button className="px-5 py-2.5 rounded-full bg-[#974226] text-white text-sm font-semibold hover:bg-[#b65a3c]">Tìm</button>
      </form>

      {loading ? (
        <p className="text-sm text-[#88726c]">Đang tải...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-[#88726c] py-16 text-center">Không có món nào phù hợp.</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-5">
          {items.map((p) => (
            <button key={p.id} onClick={() => open(p)} className="text-left bg-white rounded-2xl border border-[#f2dfd1] overflow-hidden hover:shadow-md transition-shadow">
              <div className="aspect-[4/5] bg-[#feeadc]">
                {p.images?.[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={apiAssetUrl(p.images[0])} alt={p.title} className="w-full h-full object-cover" />
                )}
              </div>
              <div className="p-3">
                <p className="text-[11px] text-[#88726c] truncate">{sellerDisplayName(p.seller)}</p>
                <p className="font-semibold text-sm truncate">{p.title}</p>
                <p className="font-bold text-[#974226] mt-1">{formatVnd(p.price)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-auto grid md:grid-cols-2" onClick={(e) => e.stopPropagation()}>
            <div className="bg-[#feeadc]">
              {selected.images?.[imgIndex] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={apiAssetUrl(selected.images[imgIndex])} alt={selected.title} className="w-full aspect-[4/5] object-cover" />
              )}
              {selected.images?.length > 1 && (
                <div className="flex gap-2 p-3 overflow-x-auto">
                  {selected.images.map((img, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={apiAssetUrl(img)} alt="" onClick={() => setImgIndex(i)} className={`w-14 h-14 object-cover rounded-lg cursor-pointer border-2 ${i === imgIndex ? "border-[#974226]" : "border-transparent"}`} />
                  ))}
                </div>
              )}
            </div>
            <div className="p-6 space-y-3">
              <div className="flex justify-between gap-3">
                <h2 className="text-xl font-bold" style={{ fontFamily: "'Playfair Display', serif" }}>{selected.title}</h2>
                <button onClick={() => setSelected(null)} aria-label="Đóng" className="material-symbols-outlined text-[#88726c]">close</button>
              </div>
              <p className="text-2xl font-bold text-[#974226]">{formatVnd(selected.price)}</p>
              <p className="text-sm text-[#55433d]">{[categoryLabel(selected.category), selected.brand, selected.size && `Size ${selected.size}`, selected.color].filter(Boolean).join(" · ")}</p>
              <p className="text-sm whitespace-pre-line text-[#231a11]">{selected.description}</p>
              <p className="text-xs text-[#88726c]">Shop: {sellerDisplayName(selected.seller)}</p>
              <div className="flex flex-wrap gap-2 pt-2">
                <button disabled={busy} onClick={() => moderate(selected, "hide")} className="rounded-full border border-[#dbc1b9] px-4 py-2 text-sm font-semibold text-[#55433d] hover:bg-[#feeadc] disabled:opacity-60">Ẩn khỏi chợ</button>
                <button disabled={busy} onClick={() => moderate(selected, "remove")} className="rounded-full bg-[#ba1a1a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#93000a] disabled:opacity-60">Xoá món</button>
              </div>
              <p className="rounded-xl bg-[#fff2de] text-[#8b4c09] text-xs px-3 py-2">Admin xem chợ để kiểm duyệt, không mua hàng.</p>
            </div>
          </div>
        </div>
      )}
    </div>
    </AdminShell>
  );
}

export default function AdminBrowsePage() {
  return (
    <Suspense fallback={<p className="text-sm text-[#88726c]">Đang tải...</p>}>
      <AdminBrowseContent />
    </Suspense>
  );
}

