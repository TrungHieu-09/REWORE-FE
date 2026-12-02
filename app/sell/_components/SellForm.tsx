"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import { CATEGORY_OPTIONS } from "@/app/lib/categories";
import TopupModal from "@/app/components/TopupModal";
import { ApiError, authApi, productsApi, sellerApi, walletApi, type ProductCondition, type ReputationInfo } from "@/app/lib/api";

type Form = {
  title: string;
  description: string;
  price: string;
  category: string;
  condition: ProductCondition | "";
  brand: string;
  size: string;
  color: string;
  tags: string;
};

const EMPTY: Form = { title: "", description: "", price: "", category: "", condition: "", brand: "", size: "", color: "", tags: "" };

const CONDITIONS: { value: ProductCondition; label: string; hint: string }[] = [
  { value: "NEW", label: "Mới, còn tag", hint: "Chưa mặc" },
  { value: "LIKE_NEW", label: "Như mới", hint: "Mặc 1-2 lần" },
  { value: "GOOD", label: "Còn tốt", hint: "Dùng nhẹ, không lỗi" },
  { value: "FAIR", label: "Đã dùng nhiều", hint: "Có dấu hiệu sử dụng" },
  { value: "POOR", label: "Cũ, có lỗi", hint: "Ghi rõ lỗi trong mô tả" },
];

const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const digits = (value: string) => value.replace(/[^\d]/g, "");
const formatInput = (value: string) => (digits(value) ? new Intl.NumberFormat("vi-VN").format(Number(digits(value))) : "");
const formatVnd = (amount: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(amount);

const inputClass =
  "w-full px-4 py-2.5 bg-white border border-[#dbc1b9]/60 rounded-xl text-sm text-[#231a11] focus:outline-none focus:border-[#974226]";

type Preview = { id: string; file: File; url: string };

export default function SellForm({ onPosted, stacked = false }: { onPosted: () => void; stacked?: boolean }) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [images, setImages] = useState<Preview[]>([]);
  const imagesRef = useRef<Preview[]>([]);
  const [errors, setErrors] = useState<Partial<Record<keyof Form | "images", string>>>({});
  const [submitError, setSubmitError] = useState("");
  const [topupNeeded, setTopupNeeded] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [reputation, setReputation] = useState<ReputationInfo | null>(null);
  const [feeRate, setFeeRate] = useState(5);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);

  useEffect(() => {
    authApi.reputation().then((res) => setReputation(res.data)).catch(() => undefined);
    sellerApi.stats().then((res) => setFeeRate(res.data.platformFees.rate)).catch(() => undefined);
    walletApi.get().then((res) => { setFeeRate(res.data.feePercent); setWalletBalance(res.data.balance); }).catch(() => undefined);
  }, []);

  // Số dư ví tự cập nhật khi vừa nạp tiền xong hoặc khi quay lại tab trình duyệt.
  useEffect(() => {
    const refresh = () => {
      walletApi.get().then((res) => setWalletBalance(res.data.balance)).catch(() => undefined);
    };
    window.addEventListener("rewore:wallet-changed", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("rewore:wallet-changed", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => () => imagesRef.current.forEach((image) => URL.revokeObjectURL(image.url)), []);

  const set = (key: keyof Form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const addImages = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    const bad = files.find((file) => !TYPES.has(file.type) || file.size > MAX_BYTES);
    if (bad) {
      setErrors((current) => ({ ...current, images: "Ảnh phải là JPG, PNG hoặc WEBP và tối đa 5MB mỗi ảnh." }));
      return;
    }
    if (images.length + files.length > MAX_IMAGES) {
      setErrors((current) => ({ ...current, images: `Tối đa ${MAX_IMAGES} ảnh.` }));
      return;
    }
    setImages((current) => [...current, ...files.map((file) => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) }))]);
    setErrors((current) => ({ ...current, images: undefined }));
  };

  const removeImage = (id: string) => {
    setImages((current) => {
      const target = current.find((image) => image.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return current.filter((image) => image.id !== id);
    });
  };

  const validate = () => {
    const next: typeof errors = {};
    if (form.title.trim().length < 3) next.title = "Tên món đồ tối thiểu 3 ký tự.";
    if (Number(digits(form.price)) <= 0) next.price = "Nhập giá bán lớn hơn 0.";
    if (!form.category) next.category = "Chọn loại đồ.";
    if (!form.condition) next.condition = "Chọn tình trạng.";
    if (images.length === 0) next.images = "Thêm ít nhất 1 ảnh thật của món đồ.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void doSubmit();
  };

  const doSubmit = async (skipWalletCheck = false) => {
    setSubmitError("");
    if (!validate()) return;
    // Ví chưa đủ tiền trả phí: mở mã QR nạp đúng số còn thiếu, nạp xong tự đăng tiếp.
    if (!skipWalletCheck && walletBalance !== null && fee > walletBalance) {
      setTopupNeeded(fee);
      return;
    }
    setSubmitting(true);
    try {
      await productsApi.create({
        title: form.title.trim(),
        description: form.description.trim(),
        price: Number(digits(form.price)),
        category: form.category,
        condition: form.condition as ProductCondition,
        quantity: 1,
        images: images.map((image) => image.file),
        brand: form.brand.trim() || undefined,
        size: form.size.trim() || undefined,
        color: form.color.trim() || undefined,
        tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      });
      images.forEach((image) => URL.revokeObjectURL(image.url));
      setImages([]);
      setForm(EMPTY);
      setDone(true);
      walletApi.get().then((res) => setWalletBalance(res.data.balance)).catch(() => undefined);
      onPosted();
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        setTopupNeeded(fee);
      } else if (err instanceof ApiError) {
        const fields = err.errors ? Object.values(err.errors)[0]?.[0] : undefined;
        setSubmitError(fields ?? err.message);
      } else {
        setSubmitError("Không thể đăng món đồ. Vui lòng thử lại.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const price = Number(digits(form.price));
  const fee = Math.round((price * feeRate) / 100);
  const blocked = reputation ? reputation.score < reputation.minToSell : false;

  return (
    <form onSubmit={submit} className={stacked ? "grid grid-cols-1 gap-6" : "grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"}>
      <div className={stacked ? "space-y-6" : "lg:col-span-8 space-y-6"}>
        {reputation && (
          <p className={`rounded-xl px-4 py-3 text-sm ${blocked ? "bg-[#ffdad6] text-[#93000a]" : "bg-[#f2f6e6] text-[#3d4a22]"}`}>
            Điểm uy tín của bạn: <strong>{reputation.score}</strong>. Món bạn đăng sẽ được admin duyệt trước khi lên cửa hàng.{" "}
            {blocked ? `Cần từ ${reputation.minToSell} điểm mới đăng bán được.` : `Cần từ ${reputation.minToSell} điểm để đăng bán.`}
          </p>
        )}

        {done && (
          <p className="rounded-xl bg-[#dae9b5]/60 px-4 py-3 text-sm text-[#3f4b25]" role="status">
            Đã gửi món đồ cho admin xem xét. Được duyệt thì món đồ sẽ lên cửa hàng, bạn theo dõi ở tab &quot;Đồ đang bán&quot;.
          </p>
        )}

        <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 md:p-8 space-y-4">
          <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold">Thông tin món đồ</h2>

          <label className="block text-sm">
            <span className="block text-xs font-bold text-[#55433d] mb-1">Tên món đồ</span>
            <input className={inputClass} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Ví dụ: Áo khoác bomber nâu gạch" maxLength={120} />
            {errors.title && <small className="text-[#ba1a1a]">{errors.title}</small>}
          </label>

          <label className="block text-sm">
            <span className="block text-xs font-bold text-[#55433d] mb-1">Mô tả</span>
            <textarea
              className={`${inputClass} resize-none`}
              rows={4}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Chất liệu, form dáng, đã mặc bao lâu, có vết sờn hay lỗi nào không..."
            />
            {errors.description && <small className="text-[#ba1a1a]">{errors.description}</small>}
          </label>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block text-sm">
              <span className="block text-xs font-bold text-[#55433d] mb-1">Loại đồ</span>
              <select className={inputClass} value={form.category} onChange={(e) => set("category", e.target.value)}>
                <option value="">Chọn loại đồ</option>
                {CATEGORY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
              {errors.category && <small className="text-[#ba1a1a]">{errors.category}</small>}
            </label>

            <label className="block text-sm">
              <span className="block text-xs font-bold text-[#55433d] mb-1">Tình trạng</span>
              <select className={inputClass} value={form.condition} onChange={(e) => set("condition", e.target.value)}>
                <option value="">Chọn tình trạng</option>
                {CONDITIONS.map((condition) => (
                  <option key={condition.value} value={condition.value}>{condition.label} · {condition.hint}</option>
                ))}
              </select>
              {errors.condition && <small className="text-[#ba1a1a]">{errors.condition}</small>}
            </label>

            <label className="block text-sm">
              <span className="block text-xs font-bold text-[#55433d] mb-1">Giá bán (₫)</span>
              <input className={inputClass} inputMode="numeric" value={form.price} onChange={(e) => set("price", formatInput(e.target.value))} placeholder="250.000" />
              {errors.price && <small className="text-[#ba1a1a]">{errors.price}</small>}
            </label>

            <label className="block text-sm">
              <span className="block text-xs font-bold text-[#55433d] mb-1">Hãng (không bắt buộc)</span>
              <input className={inputClass} value={form.brand} onChange={(e) => set("brand", e.target.value)} placeholder="Zara, Uniqlo, Levi's..." />
            </label>

            <label className="block text-sm">
              <span className="block text-xs font-bold text-[#55433d] mb-1">Size (không bắt buộc)</span>
              <input className={inputClass} value={form.size} onChange={(e) => set("size", e.target.value)} placeholder="S / M / L / 38..." />
            </label>

            <label className="block text-sm">
              <span className="block text-xs font-bold text-[#55433d] mb-1">Màu sắc (không bắt buộc)</span>
              <input className={inputClass} value={form.color} onChange={(e) => set("color", e.target.value)} placeholder="Kem, nâu, đen..." />
            </label>
          </div>

          <label className="block text-sm">
            <span className="block text-xs font-bold text-[#55433d] mb-1">Thẻ tìm kiếm (không bắt buộc, cách nhau bằng dấu phẩy)</span>
            <input className={inputClass} value={form.tags} onChange={(e) => set("tags", e.target.value)} placeholder="đồ si, áo khoác, basic" />
          </label>
        </section>

        <section className="bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 md:p-8">
          <h2 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold mb-1">Ảnh thật của món đồ</h2>
          <p className="text-xs text-[#88726c] mb-4">JPG, PNG hoặc WEBP, tối đa 5MB mỗi ảnh, tối đa {MAX_IMAGES} ảnh. Chụp rõ tổng thể, chi tiết và vết sờn nếu có.</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {images.map((image) => (
              <div key={image.id} className="relative aspect-square rounded-xl overflow-hidden border border-[#dbc1b9]/40 bg-[#feeadc]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.url} alt={image.file.name} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(image.id)}
                  className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center"
                  aria-label="Xoá ảnh"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <label className="aspect-square rounded-xl border-2 border-dashed border-[#dbc1b9] hover:border-[#974226] flex flex-col items-center justify-center gap-1 text-[#88726c] hover:text-[#974226] cursor-pointer transition-colors">
                <span className="material-symbols-outlined text-[28px]">add_a_photo</span>
                <span className="text-xs font-semibold">Thêm ảnh</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={addImages} />
              </label>
            )}
          </div>
          {errors.images && <p className="mt-3 text-sm text-[#ba1a1a]">{errors.images}</p>}
        </section>
      </div>

      <aside className={`${stacked ? "" : "lg:col-span-4 lg:sticky lg:top-28 "}bg-white rounded-3xl border border-[#dbc1b9]/40 shadow-sm p-6 space-y-4`}>
        <h3 className="font-[family-name:var(--font-playfair)] text-2xl font-semibold">Phí đăng bán</h3>
        <div className="space-y-2 text-sm text-[#55433d]">
          <div className="flex justify-between"><span>Giá bán</span><span className="font-medium text-[#231a11]">{formatVnd(price)}</span></div>
          <div className="flex justify-between"><span>Phí sàn ({feeRate}%) trừ vào ví</span><span className="font-medium text-[#231a11]">{formatVnd(fee)}</span></div>
          <div className="flex justify-between"><span>Số dư ví</span><span className={`font-medium ${walletBalance !== null && walletBalance < fee ? "text-[#ba1a1a]" : "text-[#231a11]"}`}>{walletBalance === null ? "..." : formatVnd(walletBalance)}</span></div>
          <div className="pt-3 border-t border-[#f2dfd1] flex justify-between items-baseline">
            <span className="font-bold text-[#231a11]">Người mua trả bạn</span>
            <span className="font-[family-name:var(--font-playfair)] text-2xl font-bold text-[#974226]">{formatVnd(price)}</span>
          </div>
        </div>
        {walletBalance !== null && fee > walletBalance && (
          <p className="rounded-xl bg-[#fff2de] px-4 py-3 text-xs text-[#8b4c09]">Ví chưa đủ để trả phí. Vào tab &quot;Ví&quot; để nạp thêm tiền trước khi đăng.</p>
        )}
        <p className="text-xs text-[#88726c]">Người mua chuyển tiền thẳng vào tài khoản ngân hàng của bạn. Phí sàn được trừ từ ví khi đăng và hoàn lại nếu admin từ chối món đồ.</p>

        {submitError && <p className="rounded-xl bg-[#ffdad6] px-4 py-3 text-sm text-[#93000a]">{submitError}</p>}

        <button
          type="submit"
          disabled={submitting || blocked}
          className="w-full py-3.5 rounded-2xl bg-[#974226] hover:bg-[#b65a3c] text-white text-sm font-semibold disabled:opacity-60 transition-colors"
        >
          {submitting ? "Đang đăng..." : "Đăng bán"}
        </button>
      </aside>
      {topupNeeded !== null && (
        <TopupModal
          required={topupNeeded}
          onClose={() => setTopupNeeded(null)}
          onPaid={() => {
            setTopupNeeded(null);
            walletApi.get().then((res) => setWalletBalance(res.data.balance)).catch(() => undefined);
            void doSubmit(true);
          }}
        />
      )}
    </form>
  );
}
