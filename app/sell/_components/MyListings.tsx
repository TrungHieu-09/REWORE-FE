"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { categoryLabel } from "@/app/lib/categories";
import { ApiError, apiAssetUrl, productsApi, type Product, type ProductStatus } from "@/app/lib/api";

const formatVnd = (amount: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);

const STATUS: Partial<Record<ProductStatus, { label: string; tone: string }>> = {
  ACTIVE: { label: "Đang bán", tone: "bg-[#dae9b5]/70 text-[#3f4b25]" },
  SOLD: { label: "Đã bán", tone: "bg-[#f2dfd1] text-[#55433d]" },
  AUCTION: { label: "Đang đấu giá", tone: "bg-[#ffdbd0]/70 text-[#7b2e14]" },
  PENDING_REVIEW: { label: "Chờ admin duyệt", tone: "bg-[#fff2de] text-[#8b4c09]" },
  REJECTED: { label: "Bị từ chối", tone: "bg-[#ffdad6] text-[#93000a]" },
  HIDDEN: { label: "Đang ẩn", tone: "bg-[#ede1d2] text-[#4d463b]" },
  INACTIVE: { label: "Tạm dừng", tone: "bg-[#ede1d2] text-[#4d463b]" },
};

export default function MyListings({ refreshKey }: { refreshKey: number }) {
  const { user } = useAuth();
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await productsApi.list({ sellerId: user.id, limit: 100, sortBy: "newest" });
      setItems(res.data.filter((product) => product.status !== "REMOVED"));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    // Tải lại danh sách khi mở tab hoặc khi vừa đăng món mới.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load, refreshKey]);

  const changePrice = async (product: Product) => {
    const input = window.prompt(`Giá mới cho "${product.title}" (₫):`, String(product.price));
    if (input === null) return;
    const price = Number(input.replace(/[^\d]/g, ""));
    if (!price || price <= 0) {
      setMessage("Giá không hợp lệ.");
      return;
    }
    setBusyId(product.id);
    setMessage("");
    try {
      await productsApi.update(product.id, { price });
      setMessage("Đã đổi giá.");
      await load();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể đổi giá.");
    } finally {
      setBusyId("");
    }
  };

  const remove = async (product: Product) => {
    if (!window.confirm(`Gỡ "${product.title}" khỏi cửa hàng?`)) return;
    setBusyId(product.id);
    setMessage("");
    try {
      await productsApi.delete(product.id);
      setMessage("Đã gỡ món đồ.");
      await load();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : "Không thể gỡ món đồ.");
    } finally {
      setBusyId("");
    }
  };

  if (loading) return <p className="text-sm text-[#88726c]">Đang tải...</p>;

  return (
    <div className="space-y-4">
      {message && <p className="rounded-xl bg-[#fff2de] px-4 py-3 text-sm text-[#8b4c09]" role="status">{message}</p>}

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#dbc1b9] p-10 text-center text-[#88726c]">
          <span className="material-symbols-outlined text-[48px] text-[#dbc1b9] block mb-2">inventory_2</span>
          <p className="text-sm">Bạn chưa đăng món nào. Qua tab &quot;Đăng bán&quot; để đăng món đầu tiên.</p>
        </div>
      ) : (
        items.map((product) => {
          const status = STATUS[product.status] ?? { label: product.status, tone: "bg-[#f2dfd1] text-[#55433d]" };
          const image = product.images?.[0] ? apiAssetUrl(product.images[0]) : "";
          const pending = product.status === "PENDING_REVIEW";
          const rejected = product.status === "REJECTED";
          const editable = product.status === "ACTIVE" || product.status === "HIDDEN" || pending;
          return (
            <div key={product.id} className="bg-white rounded-2xl border border-[#f2dfd1] p-4 flex flex-col sm:flex-row gap-4">
              <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-[#feeadc] shrink-0">
                {image && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image} alt={product.title} className="w-full h-full object-cover" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold truncate">{product.title}</h4>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${status.tone}`}>{status.label}</span>
                  {product.availabilityStatus === "held" && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#fff2de] text-[#8b4c09]">Đang được giữ</span>
                  )}
                </div>
                <p className="text-xs text-[#88726c] mt-1">{[categoryLabel(product.category), product.brand, product.size && `Size ${product.size}`].filter(Boolean).join(" · ")}</p>
                <p className="font-[family-name:var(--font-playfair)] text-xl font-bold mt-2">{formatVnd(product.price)}</p>
                {pending && <p className="text-xs text-[#8b4c09] mt-1">Admin đang xem xét. Được duyệt thì món đồ sẽ lên cửa hàng.</p>}
                {rejected && (
                  <p className="text-xs text-[#93000a] mt-1">
                    Lý do: {product.reviewNote || "Chưa ghi lý do"}. Bạn có thể gỡ món này rồi đăng lại sau khi chỉnh sửa.
                  </p>
                )}
              </div>
              <div className="sm:w-40 flex sm:flex-col gap-2 justify-center">
                {product.status !== "REJECTED" && (
                  <Link href={`/products/${product.id}`} className="flex-1 sm:flex-none text-center py-2 rounded-full border border-[#dbc1b9] text-sm font-semibold hover:bg-[#feeadc]">
                    Xem
                  </Link>
                )}
                {(editable || rejected) && (
                  <>
                    {!rejected && <button disabled={busyId === product.id} onClick={() => changePrice(product)} className="flex-1 sm:flex-none py-2 rounded-full border border-[#974226] text-[#974226] text-sm font-semibold hover:bg-[#feeadc] disabled:opacity-60">
                      Đổi giá
                    </button>}
                    <button disabled={busyId === product.id} onClick={() => remove(product)} className="flex-1 sm:flex-none py-2 rounded-full text-sm font-semibold text-[#ba1a1a] hover:bg-[#ffdad6] disabled:opacity-60">
                      Gỡ bán
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
