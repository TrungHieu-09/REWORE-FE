"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { PillButton } from "../../../components/admin/PillButton";
import { StatusBadge } from "../../../components/admin/StatusBadge";
import InstagramMediaUploader, {
  MAX_PRODUCT_MEDIA_COUNT,
  validateProductImageFile,
  type MediaSlide,
} from "../../../components/seller/InstagramMediaUploader";
import { useAuth } from "../../../context/AuthContext";
import { CATEGORY_OPTIONS } from "@/app/lib/categories";
import {
  ApiError,
  authApi,
  productsApi,
  sellerApi,
  sellerSubscriptionApi,
  type ProductCondition,
  type ReputationInfo,
  type SellerSubscriptionData,
} from "../../../lib/api";
import TopupModal from "../../../components/TopupModal";
import { notifySellerDataChanged } from "../../../lib/seller-sync";

type ProductForm = {
  title: string;
  description: string;
  price: string;
  category: string;
  condition: ProductCondition | "";
  availabilityStatus: "available" | "upcoming_drop";
  brand: string;
  size: string;
  color: string;
  tags: string;
};

type FieldErrors = Partial<Record<keyof ProductForm | "productImages", string>>;

const CONDITIONS: { value: ProductCondition; label: string }[] = [
  { value: "NEW", label: "Mới" },
  { value: "LIKE_NEW", label: "Như mới" },
  { value: "GOOD", label: "Tốt" },
  { value: "FAIR", label: "Khá" },
  { value: "POOR", label: "Cũ" },
];

const emptyForm: ProductForm = {
  title: "",
  description: "",
  price: "",
  category: "",
  condition: "",
  availabilityStatus: "available",
  brand: "",
  size: "",
  color: "",
  tags: "",
};

const digitsOnly = (value: string) => value.replace(/[^\d]/g, "");
const formatVndInput = (value: string) => {
  const digits = digitsOnly(value);
  return digits ? new Intl.NumberFormat("vi-VN").format(Number(digits)) : "";
};
const parsePrice = (value: string) => Number(digitsOnly(value));
const parseTags = (value: string) =>
  value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);

export default function NewSellerProductPage() {
  const router = useRouter();
  const { user, isLoading, refreshMe } = useAuth();
  const [reputation, setReputation] = useState<ReputationInfo | null>(null);
  const [sub, setSub] = useState<SellerSubscriptionData | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [slides, setSlides] = useState<MediaSlide[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [topupNeeded, setTopupNeeded] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const [submitting, setSubmitting] = useState(false);


  const [feeRate, setFeeRate] = useState(5);
  const sellerStatus = user?.sellerStatus ?? (user?.role === "SELLER" ? "APPROVED" : "NONE");
  const canManageProducts =
    (user?.role === "SELLER" && sellerStatus === "APPROVED") ||
    Boolean(user?.sellerStaffAccess?.permissions.includes("MANAGE_PRODUCTS"));

  const isPremiumPlan = sub ? sub.effectivePlan === "PREMIUM" : user?.sellerSubscriptionPlan === "PREMIUM";
  const freeMonthlyLimit = sub?.monthlyFreeProductLimit ?? 25;
  const freeMonthlyUsed = sub?.monthlyUsedCount ?? 0;
  const freeMonthlyRemaining = sub?.monthlyRemaining ?? Math.max(0, freeMonthlyLimit - freeMonthlyUsed);
  const freeLimitReached = Boolean(sub && !isPremiumPlan && freeMonthlyUsed >= freeMonthlyLimit);

  useEffect(() => {
    authApi
      .reputation()
      .then((res) => setReputation(res.data))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!canManageProducts) return;
    sellerApi
      .stats()
      .then((res) => setFeeRate(res.data.platformFees.rate))
      .catch(() => undefined);
    sellerSubscriptionApi
      .get()
      .then((res) => setSub(res.data))
      .catch(() => undefined);
  }, [canManageProducts]);

  useEffect(() => {
    if (user?.role === "ADMIN") router.replace("/admin");
  }, [router, user?.role]);

  const updateForm = (field: keyof ProductForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const validate = () => {
    const nextErrors: FieldErrors = {};
    if (form.title.trim().length < 3) nextErrors.title = "Tên sản phẩm tối thiểu 3 ký tự.";
    if (form.description.trim().length < 10) nextErrors.description = "Mô tả tối thiểu 10 ký tự.";
    if (parsePrice(form.price) <= 0) nextErrors.price = "Giá phải là số dương.";
    if (!form.category.trim()) nextErrors.category = "Chọn loại đồ.";
    if (!form.condition) nextErrors.condition = "Chọn tình trạng sản phẩm.";
    if (slides.length === 0) nextErrors.productImages = "Nên tải ít nhất 1 ảnh sản phẩm.";
    if (slides.length > MAX_PRODUCT_MEDIA_COUNT) nextErrors.productImages = `Tối đa ${MAX_PRODUCT_MEDIA_COUNT} ảnh.`;

    const imageError = slides
      .filter((slide): slide is Extract<MediaSlide, { kind: "file" }> => slide.kind === "file")
      .map((slide) => validateProductImageFile(slide.file))
      .find(Boolean);
    if (imageError) nextErrors.productImages = imageError;

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const applyApiFieldErrors = (apiErrors?: Record<string, string[]>) => {
    if (!apiErrors) return;

    const mappedErrors: FieldErrors = {};
    (Object.entries(apiErrors) as [keyof FieldErrors, string[]][]).forEach(([field, messages]) => {
      mappedErrors[field] = messages?.[0];
    });
    setErrors((current) => ({ ...current, ...mappedErrors }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void doSubmit();
  };

  const doSubmit = async () => {
    setSubmitError("");
    setToast("");

    if (freeLimitReached) {
      setSubmitError(`Gói FREE chỉ được đăng tối đa ${freeMonthlyLimit} sản phẩm mỗi tháng. Nâng cấp Premium để đăng không giới hạn.`);
      return;
    }

    if (!validate()) return;

    setSubmitting(true);
    try {
      await productsApi.create({
        title: form.title.trim(),
        description: form.description.trim(),
        price: parsePrice(form.price),
        category: form.category.trim(),
        condition: form.condition as ProductCondition,
        quantity: 1,
        images: slides.map((slide) => (slide.kind === "existing" ? slide.url : slide.file)),
        brand: form.brand.trim() || undefined,
        size: form.size.trim() || undefined,
        color: form.color.trim() || undefined,
        availabilityStatus: form.availabilityStatus,
        tags: parseTags(form.tags),
      });

      setToast("Đã đăng sản phẩm thành công.");
      notifySellerDataChanged();
      await refreshMe();
      window.setTimeout(() => router.push("/seller/inventory"), 700);
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) {
        setTopupNeeded(Math.round((parsePrice(form.price) * feeRate) / 100));
      } else if (err instanceof ApiError) {
        applyApiFieldErrors(err.errors);
        setSubmitError(err.message);
      } else {
        setSubmitError("Không thể đăng sản phẩm. Vui lòng thử lại.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="seller-create-root">
        {toast && <div className="admin-toast">{toast}</div>}
        {topupNeeded !== null && (
          <TopupModal
            required={topupNeeded}
            messagesHref="/seller/messages"
            onClose={() => setTopupNeeded(null)}
            onPaid={() => {
              setTopupNeeded(null);
              void doSubmit();
            }}
          />
        )}
        <main className="seller-create-layout">
          {!isLoading && !canManageProducts ? (
            <section className="seller-create-locked">
              <span className="material-symbols-outlined">lock</span>
              <h1>Seller tools are locked</h1>
              <p>Tài khoản của bạn chưa có quyền Seller. Vui lòng liên hệ Admin để được cấp quyền mở shop trước khi đăng sản phẩm.</p>
              <Link href="/profile">Về trang cá nhân</Link>
            </section>
          ) : (
            <form className="seller-create-form" onSubmit={handleSubmit}>
              <header className="seller-create-head">
                <div>
                  <div className="seller-create-kicker">
                    <span className="material-symbols-outlined">storefront</span>
                    Đăng bán
                  </div>
                  <h1>Đăng sản phẩm</h1>
                  <p>Đăng bán ngay một món đồ second-hand hoặc lên lịch Upcoming Drop, ảnh sản phẩm sẽ được gửi bằng multipart/form-data.</p>
                </div>
                <StatusBadge
                  label={form.availabilityStatus === "upcoming_drop" ? "UPCOMING DROP" : "ĐĂNG BÁN NGAY"}
                  tone={form.availabilityStatus === "upcoming_drop" ? "orange" : "green"}
                />
              </header>

              {reputation && (
                <p
                  className={`rounded-xl px-4 py-3 text-sm ${
                    reputation.score >= reputation.minToSell ? "bg-[#f2f6e6] text-[#3d4a22]" : "bg-[#ffdad6] text-[#93000a]"
                  }`}
                >
                  Điểm uy tín của bạn: <strong>{reputation.score}</strong>.{" "}
                  {reputation.score >= reputation.minToSell
                    ? `Đủ điều kiện đăng bán (tối thiểu ${reputation.minToSell} điểm).`
                    : `Bạn cần từ ${reputation.minToSell} điểm mới đăng bán được.`}
                </p>
              )}

              {sub && (
                <div
                  className={`rounded-xl px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3 border ${
                    freeLimitReached
                      ? "bg-[#ffdad6] text-[#93000a] border-[#ba1a1a]/30"
                      : isPremiumPlan
                      ? "bg-[#fff8f5] text-[#231a11] border-[#974226]/25"
                      : "bg-[#faf4ee] text-[#55433d] border-[#dbc1b9]"
                  }`}
                >
                  <div className="space-y-0.5">
                    {isPremiumPlan ? (
                      <p>
                        <strong>Gói Seller Premium:</strong> Đăng bán{" "}
                        <strong>không giới hạn</strong> số lượng sản phẩm trong tháng.
                      </p>
                    ) : freeLimitReached ? (
                      <p>
                        <strong>Đã đạt giới hạn gói FREE ({freeMonthlyUsed}/{freeMonthlyLimit} món/tháng):</strong>{" "}
                        Shop chưa có gói Premium chỉ được đăng tối đa {freeMonthlyLimit} món hàng mỗi tháng.
                      </p>
                    ) : (
                      <p>
                        <strong>Gói FREE:</strong> Đã đăng{" "}
                        <strong>
                          {freeMonthlyUsed}/{freeMonthlyLimit}
                        </strong>{" "}
                        món hàng trong tháng này (còn <strong>{freeMonthlyRemaining}</strong> món). Nâng cấp Premium để đăng không giới hạn.
                      </p>
                    )}
                  </div>
                  {!isPremiumPlan && (
                    <Link
                      href="/seller/premium"
                      className="px-3.5 py-1.5 rounded-lg bg-[#974226] hover:bg-[#b65a3c] text-white text-xs font-bold shrink-0"
                    >
                      Nâng cấp Premium
                    </Link>
                  )}
                </div>
              )}

              <section className="seller-create-panel">
                <div className="seller-create-section-head">
                  <span className="material-symbols-outlined">inventory_2</span>
                  <div>
                    <h2>Thông tin sản phẩm</h2>
                    <p>Nhập đúng thông tin người mua cần xem trước khi quyết định mua.</p>
                  </div>
                </div>

                <div className="seller-create-grid">
                  <label className="seller-field seller-field-wide">
                    <span>Tên sản phẩm</span>
                    <input
                      value={form.title}
                      onChange={(event) => updateForm("title", event.target.value)}
                      placeholder="Ví dụ: Áo khoác bomber nâu gạch"
                    />
                    {errors.title && <small>{errors.title}</small>}
                  </label>

                  <label className="seller-field seller-field-wide">
                    <span>Mô tả</span>
                    <textarea
                      value={form.description}
                      onChange={(event) => updateForm("description", event.target.value)}
                      placeholder="Mô tả chất liệu, form dáng, tình trạng và lưu ý nhỏ nếu có"
                    />
                    {errors.description && <small>{errors.description}</small>}
                  </label>

                  <label className="seller-field">
                    <span>Giá bán</span>
                    <input
                      value={form.price}
                      inputMode="numeric"
                      onChange={(event) => updateForm("price", formatVndInput(event.target.value))}
                      placeholder="250.000"
                    />
                    {form.price && <em>{formatVndInput(form.price)} ₫</em>}
                    {form.price && parsePrice(form.price) > 0 && (
                      <em>
                        Phí sàn {feeRate}% = {formatVndInput(String(Math.round((parsePrice(form.price) * feeRate) / 100)))} ₫ · Bạn nhận ≈ {formatVndInput(String(parsePrice(form.price) - Math.round((parsePrice(form.price) * feeRate) / 100)))} ₫
                      </em>
                    )}
                    {errors.price && <small>{errors.price}</small>}
                  </label>

                  <label className="seller-field">
                    <span>Danh mục</span>
                    <select value={form.category} onChange={(event) => updateForm("category", event.target.value)}>
                      <option value="">Chọn loại đồ</option>
                      {CATEGORY_OPTIONS.map((option) => (
                        <option value={option.value} key={option.value}>
                          {option.label}
                        </option>
                      ))}
                      {form.category && !CATEGORY_OPTIONS.some((option) => option.value === form.category) && (
                        <option value={form.category}>{form.category}</option>
                      )}
                    </select>
                    {errors.category && <small>{errors.category}</small>}
                  </label>

                  <label className="seller-field">
                    <span>Tình trạng</span>
                    <select
                      value={form.condition}
                      onChange={(event) => updateForm("condition", event.target.value)}
                    >
                      <option value="">Chọn tình trạng</option>
                      {CONDITIONS.map((condition) => (
                        <option value={condition.value} key={condition.value}>
                          {condition.label}
                        </option>
                      ))}
                    </select>
                    {errors.condition && <small>{errors.condition}</small>}
                  </label>

                  <label className="seller-field">
                    <span>Thương hiệu</span>
                    <input value={form.brand} onChange={(event) => updateForm("brand", event.target.value)} placeholder="Không bắt buộc" />
                  </label>

                  <label className="seller-field">
                    <span>Size</span>
                    <input value={form.size} onChange={(event) => updateForm("size", event.target.value)} placeholder="S / M / L / 38..." />
                  </label>

                  <label className="seller-field">
                    <span>Màu sắc</span>
                    <input value={form.color} onChange={(event) => updateForm("color", event.target.value)} placeholder="Kem, nâu, đen..." />
                  </label>

                  <label className="seller-field">
                    <span>Loại mở bán</span>
                    <select
                      value={form.availabilityStatus}
                      onChange={(event) =>
                        updateForm(
                          "availabilityStatus",
                          event.target.value === "upcoming_drop" ? "upcoming_drop" : "available"
                        )
                      }
                    >
                      <option value="available">Đăng bán ngay (Live Catalog)</option>
                      <option value="upcoming_drop">Sắp mở bán (Upcoming Drop)</option>
                    </select>
                  </label>

                  <label className="seller-field seller-field-wide">
                    <span>Thẻ tìm kiếm</span>
                    <input
                      value={form.tags}
                      onChange={(event) => updateForm("tags", event.target.value)}
                      placeholder="đồ si, áo khoác, basic"
                    />
                  </label>
                </div>
              </section>

              <section className="seller-create-panel">
                <div className="seller-create-section-head">
                  <span className="material-symbols-outlined">photo_library</span>
                  <div>
                    <h2>Album ảnh sản phẩm</h2>
                    <p>Chọn tối đa 10 ảnh (JPG/PNG/WEBP, mỗi ảnh ≤ 5MB), kéo sắp xếp thứ tự và đặt ảnh bìa.</p>
                  </div>
                </div>

                <InstagramMediaUploader
                  slides={slides}
                  onChange={setSlides}
                  error={errors.productImages}
                  onError={(message) => setErrors((current) => ({ ...current, productImages: message }))}
                />
              </section>

              {submitError && (
                <div className="admin-warning-banner">
                  <span className="material-symbols-outlined">error</span>
                  <span>{submitError}</span>
                </div>
              )}

              <footer className="seller-create-actions">
                <Link href="/seller/dashboard">Huỷ</Link>
                <PillButton type="submit" tone="accent" className="seller-submit-button" disabled={submitting || isLoading || freeLimitReached}>
                  {submitting && <span className="seller-create-spinner" />}
                  {submitting
                    ? "Đang đăng..."
                    : form.availabilityStatus === "upcoming_drop"
                      ? "Đăng lịch Drop"
                      : "Đăng bán ngay"}
                </PillButton>
              </footer>
            </form>
          )}
        </main>
      </div>
  );
}
