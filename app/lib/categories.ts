// Danh mục sản phẩm: giá trị lưu trong DB (tiếng Anh, khớp bộ lọc ở shop) và nhãn hiển thị tiếng Việt.
export const CATEGORY_OPTIONS = [
  { value: "Jackets", label: "Áo khoác" },
  { value: "Hoodies", label: "Áo nỉ & áo len" },
  { value: "Shirts", label: "Áo thun & sơ mi" },
  { value: "Dresses", label: "Đầm & váy" },
  { value: "Denim", label: "Quần" },
  { value: "Bags", label: "Túi & balo" },
  { value: "Accessories", label: "Giày & phụ kiện" },
] as const;

export function categoryLabel(value?: string | null) {
  if (!value) return "";
  return CATEGORY_OPTIONS.find((option) => option.value.toLowerCase() === value.toLowerCase())?.label ?? value;
}
