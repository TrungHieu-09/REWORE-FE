"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { LoadingSkeleton } from "../../../../components/admin/AdminStates";
import { PillButton } from "../../../../components/admin/PillButton";
import { StatusBadge } from "../../../../components/admin/StatusBadge";
import InstagramMediaUploader, {
  MAX_PRODUCT_MEDIA_COUNT,
  validateProductImageFile,
  type MediaSlide,
} from "../../../../components/seller/InstagramMediaUploader";
import { useAuth } from "../../../../context/AuthContext";
import { CATEGORY_OPTIONS } from "@/app/lib/categories";
import { ApiError, productsApi, type ProductCondition } from "../../../../lib/api";
import { notifySellerDataChanged } from "../../../../lib/seller-sync";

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

export default function EditSellerProductPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const productId = params?.id ?? "";
  const { user, isLoading } = useAuth();
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [slides, setSlides] = useState<MediaSlide[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pageLoading, setPageLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [toast, setToast] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [currentAvailability, setCurrentAvailability] = useState<string>("available");

  const sellerStatus = user?.sellerStatus ?? (user?.role === "SELLER" ? "APPROVED" : "NONE");
  const isSeller =
    (user?.role === "SELLER" && sellerStatus === "APPROVED") ||
    Boolean(user?.sellerStaffAccess?.permissions.includes("MANAGE_PRODUCTS"));
  const effectiveSellerId = user?.sellerStaffAccess?.sellerId ?? user?.id;

  useEffect(() => {
    if (user?.role === "ADMIN") router.replace("/admin");
  }, [router, user?.role]);

  useEffect(() => {
    if (isLoading || !productId || !user?.id || !isSeller) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      setPageLoading(true);
      setLoadError("");

      productsApi
        .get(productId)
        .then((res) => {
          const product = res.data;
          if (cancelled) return;

          if (product.sellerId !== effectiveSellerId) {
            setLoadError("Bạn không có quyền sửa sản phẩm này.");
            setSlides([]);
            return;
          }

          setCurrentAvailability(product.availabilityStatus ?? "available");
          setForm({
            title: product.title ?? "",
            description: product.description ?? "",
            price: formatVndInput(String(product.price ?? "")),
            category: product.category ?? "",
            condition: product.condition ?? "",
            availabilityStatus: product.availabilityStatus === "upcoming_drop" ? "upcoming_drop" : "available",
            brand: product.brand ?? "",
            size: product.size ?? "",
            color: product.color ?? "",
            tags: (product.tags ?? []).join(", "),
          });
          setSlides(
            (product.images ?? []).map((url, idx) => ({
              id: `existing-${idx}-${url}`,
              kind: "existing",
              url,
              label: `Ảnh hiện có #${idx + 1}`,
            }))
          );
        })
        .catch((err) => {
          if (!cancelled) setLoadError(err instanceof ApiError ? err.message : "Không tải được sản phẩm.");
        })
        .finally(() => {
          if (!cancelled) setPageLoading(false);
        });
    }, 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [effectiveSellerId, isLoading, isSeller, productId, user?.id]);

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
    if (slides.length === 0) nextErrors.productImages = "Sản phẩm cần ít nhất 1 ảnh.";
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError("");
    setToast("");

    if (!validate()) return;

    setSubmitting(true);
    try {
      await productsApi.update(productId, {
        title: form.title.trim(),
        description: form.description.trim(),
        price: parsePrice(form.price),
        category: form.category.trim(),
        condition: form.condition as ProductCondition,
        images: slides.map((slide) => (slide.kind === "existing" ? slide.url : slide.file)),
        brand: form.brand.trim(),
        size: form.size.trim(),
        color: form.color.trim(),
        ...(!["sold", "held"].includes(currentAvailability)
          ? { availabilityStatus: form.availabilityStatus }
          : {}),
        tags: parseTags(form.tags),
      });

      setToast("Đã cập nhật sản phẩm.");
      notifySellerDataChanged();
      window.setTimeout(() => router.push("/seller/inventory"), 700);
    } catch (err) {
      if (err instanceof ApiError) {
        applyApiFieldErrors(err.errors);
        setSubmitError(err.message);
      } else {
        setSubmitError("Không thể cập nhật sản phẩm. Vui lòng thử lại.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="seller-create-root">
        {toast && <div className="admin-toast">{toast}</div>}
        <main className="seller-create-layout">
          {!isLoading && !isSeller ? (
            <section className="seller-create-locked">
              <span className="material-symbols-outlined">lock</span>
              <h1>Seller tools are locked</h1>
              <p>Tài khoản của bạn chưa có quyền Seller. Vui lòng liên hệ Admin để được cấp quyền mở shop.</p>
              <Link href="/profile">Về trang cá nhân</Link>
            </section>
          ) : pageLoading ? (
            <LoadingSkeleton rows={4} />
          ) : loadError ? (
            <section className="seller-create-locked">
              <span className="material-symbols-outlined">error</span>
              <h1>Không thể sửa sản phẩm</h1>
              <p>{loadError}</p>
              <Link href="/seller/inventory">Quay lại sản phẩm của tôi</Link>
            </section>
          ) : (
            <form className="seller-create-form" onSubmit={handleSubmit}>
              <header className="seller-create-head">
                <div>
                  <div className="seller-create-kicker">
                    <span className="material-symbols-outlined">edit_square</span>
                    Đăng bán
                  </div>
                  <h1>Sửa sản phẩm</h1>
                  <p>Cập nhật thông tin listing, giữ ảnh cũ hoặc thêm ảnh mới trước khi lưu.</p>
                </div>
                <StatusBadge label="CHỈNH SỬA" tone="orange" />
              </header>

              <section className="seller-create-panel">
                <div className="seller-create-section-head">
                  <span className="material-symbols-outlined">inventory_2</span>
                  <div>
                    <h2>Thông tin sản phẩm</h2>
                    <p>Những thay đổi này sẽ cập nhật trực tiếp lên sản phẩm đã đăng.</p>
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
                      disabled={["sold", "held"].includes(currentAvailability)}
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
                    <h2>Album ảnh sản phẩm (Carousel như Instagram)</h2>
                    <p>Giữ ảnh hiện có, thêm ảnh mới (tối đa 10 ảnh), kéo thả đổi thứ tự hoặc đặt làm ảnh bìa.</p>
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
                <Link href="/seller/inventory">Huỷ</Link>
                <PillButton type="submit" tone="accent" className="seller-submit-button" disabled={submitting || isLoading}>
                  {submitting && <span className="seller-create-spinner" />}
                  {submitting ? "Đang lưu..." : "Lưu thay đổi"}
                </PillButton>
              </footer>
            </form>
          )}
        </main>
      </div>
  );
}
