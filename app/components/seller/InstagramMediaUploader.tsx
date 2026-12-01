"use client";

import { ChangeEvent, DragEvent, useEffect, useId, useRef, useState } from "react";
import { apiAssetUrl } from "../../lib/api";

export const MAX_PRODUCT_MEDIA_COUNT = 10;
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export type MediaSlide =
  | { id: string; kind: "existing"; url: string; label?: string }
  | { id: string; kind: "file"; file: File; previewUrl: string; label?: string };

interface InstagramMediaUploaderProps {
  slides: MediaSlide[];
  onChange: (nextSlides: MediaSlide[]) => void;
  error?: string;
  onError?: (message?: string) => void;
  maxImages?: number;
}

const slideSrc = (slide: MediaSlide) =>
  slide.kind === "file" ? slide.previewUrl : apiAssetUrl(slide.url);

export function validateProductImageFile(file: File): string {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) return "Ảnh phải là JPG, PNG hoặc WEBP.";
  if (file.size > MAX_IMAGE_SIZE_BYTES) return "Mỗi ảnh tối đa 5MB.";
  return "";
}

/** Instagram-inspired multi-photo carousel uploader with stage preview, drag-reorder, and cover selection. */
export default function InstagramMediaUploader({
  slides,
  onChange,
  error,
  onError,
  maxImages = MAX_PRODUCT_MEDIA_COUNT,
}: InstagramMediaUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const slidesRef = useRef<MediaSlide[]>(slides);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  useEffect(() => {
    slidesRef.current = slides;
  }, [slides]);

  // Revoke any object URLs created for newly picked files on unmount.
  useEffect(() => {
    return () => {
      slidesRef.current.forEach((slide) => {
        if (slide.kind === "file") URL.revokeObjectURL(slide.previewUrl);
      });
    };
  }, []);

  const safeActiveIndex = slides.length === 0 ? 0 : Math.min(activeIndex, slides.length - 1);
  const activeSlide = slides[safeActiveIndex];

  const appendFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;

    const remainingSlots = maxImages - slides.length;
    if (remainingSlots <= 0) {
      onError?.(`Mỗi bài đăng tối đa ${maxImages} ảnh.`);
      return;
    }

    const firstInvalid = incoming.map(validateProductImageFile).find(Boolean);
    if (firstInvalid) {
      onError?.(firstInvalid);
      return;
    }

    const accepted = incoming.slice(0, remainingSlots);
    const created: MediaSlide[] = accepted.map((file) => ({
      id: `${file.name}-${file.lastModified}-${crypto.randomUUID()}`,
      kind: "file",
      file,
      previewUrl: URL.createObjectURL(file),
      label: file.name,
    }));

    const next = [...slides, ...created];
    onChange(next);
    setActiveIndex(slides.length);

    if (incoming.length > remainingSlots) {
      onError?.(`Đã thêm ${accepted.length} ảnh (tối đa ${maxImages} ảnh mỗi bài).`);
    } else {
      onError?.(undefined);
    }
  };

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    appendFiles(picked);
    event.target.value = "";
  };

  const handleStageDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (draggedIndex !== null) return;
    const dropped = Array.from(event.dataTransfer.files ?? []);
    appendFiles(dropped);
  };

  const removeSlide = (index: number) => {
    const target = slides[index];
    if (target?.kind === "file") URL.revokeObjectURL(target.previewUrl);
    const next = slides.filter((_, idx) => idx !== index);
    onChange(next);
    setActiveIndex((prev) => Math.max(0, Math.min(prev, next.length - 1)));
    onError?.(undefined);
  };

  const moveSlide = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= slides.length || to >= slides.length) return;
    const next = [...slides];
    const [picked] = next.splice(from, 1);
    next.splice(to, 0, picked);
    onChange(next);
    setActiveIndex(to);
  };

  const makeCover = (index: number) => {
    if (index <= 0 || index >= slides.length) return;
    moveSlide(index, 0);
  };

  const stepSlide = (delta: -1 | 1) => {
    if (slides.length <= 1) return;
    setActiveIndex((safeActiveIndex + delta + slides.length) % slides.length);
  };

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={handleFileInput}
        className="hidden"
      />

      {/* Instagram Carousel Preview Stage */}
      {slides.length === 0 ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleStageDrop}
          className={`flex flex-col items-center justify-center text-center rounded-[20px] border-2 border-dashed px-6 py-12 cursor-pointer transition-all ${
            dragActive
              ? "border-[#974226] bg-[#fff1e8]"
              : "border-[#dbc1b9] bg-[#fff8f5] hover:border-[#974226]/70 hover:bg-[#fff4ec]"
          }`}
        >
          <div className="w-14 h-14 rounded-2xl bg-[#feeadc] text-[#974226] flex items-center justify-center mb-3">
            <span className="material-symbols-outlined text-[28px]">add_photo_alternate</span>
          </div>
          <p className="text-sm font-bold text-[#231a11]">
            Chọn hoặc kéo thả nhiều ảnh vào đây
          </p>
          <p className="text-xs text-[#655d52] mt-1 max-w-sm">
            Hỗ trợ chọn cùng lúc nhiều ảnh (tối đa {maxImages} ảnh, JPG/PNG/WEBP, mỗi ảnh ≤ 5MB) như đăng bài Instagram. Ảnh #1 là ảnh bìa.
          </p>
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#974226] text-white px-4 py-2 text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">collections</span>
            Chọn ảnh từ máy
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          <div
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                stepSlide(-1);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                stepSlide(1);
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (draggedIndex === null) setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleStageDrop}
            className={`relative aspect-[4/5] max-h-[460px] w-full max-w-[400px] mx-auto rounded-[20px] overflow-hidden bg-[#f5ebe1] border transition-colors focus:outline-none ${
              dragActive ? "border-[#974226] ring-2 ring-[#974226]/30" : "border-[#231a11]/[0.08]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slideSrc(activeSlide)}
              alt={`Ảnh sản phẩm ${safeActiveIndex + 1}`}
              className="w-full h-full object-cover select-none"
            />

            {/* Top bar: Cover status / Set cover + Slide counter + Delete */}
            <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 z-10">
              {safeActiveIndex === 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#231a11]/82 backdrop-blur-md text-[#fff8f5] px-2.5 py-1 text-[11px] font-semibold">
                  <span className="material-symbols-outlined text-[13px] text-[#ffb59e]" style={{ fontVariationSettings: "'FILL' 1" }}>
                    star
                  </span>
                  Ảnh bìa
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => makeCover(safeActiveIndex)}
                  className="inline-flex items-center gap-1 rounded-full bg-white/90 hover:bg-white backdrop-blur-md text-[#231a11] px-2.5 py-1 text-[11px] font-semibold shadow-xs transition-colors"
                >
                  <span className="material-symbols-outlined text-[13px] text-[#974226]">star</span>
                  Đặt làm ảnh bìa
                </button>
              )}

              <div className="flex items-center gap-1.5">
                <span className="tabular-nums rounded-full bg-[#231a11]/78 backdrop-blur-md text-white px-2.5 py-1 text-[11px] font-bold">
                  {safeActiveIndex + 1} / {slides.length}
                </span>
                <button
                  type="button"
                  onClick={() => removeSlide(safeActiveIndex)}
                  className="w-7 h-7 rounded-full bg-[#231a11]/78 hover:bg-[#ba1a1a] text-white flex items-center justify-center backdrop-blur-md transition-colors"
                  aria-label="Xóa ảnh đang xem"
                  title="Xóa ảnh này"
                >
                  <span className="material-symbols-outlined text-[15px]">delete</span>
                </button>
              </div>
            </div>

            {/* Carousel Left / Right Arrows */}
            {slides.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => stepSlide(-1)}
                  aria-label="Ảnh trước"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/88 hover:bg-white text-[#231a11] shadow-md flex items-center justify-center backdrop-blur-sm transition-transform active:scale-95"
                >
                  <span className="material-symbols-outlined text-[20px]">chevron_left</span>
                </button>
                <button
                  type="button"
                  onClick={() => stepSlide(1)}
                  aria-label="Ảnh tiếp theo"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/88 hover:bg-white text-[#231a11] shadow-md flex items-center justify-center backdrop-blur-sm transition-transform active:scale-95"
                >
                  <span className="material-symbols-outlined text-[20px]">chevron_right</span>
                </button>
              </>
            )}

            {/* Instagram Pagination Dots */}
            {slides.length > 1 && (
              <div className="absolute bottom-3 inset-x-0 flex items-center justify-center gap-1.5 z-10 pointer-events-auto">
                {slides.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Xem ảnh ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === safeActiveIndex
                        ? "w-4 bg-white shadow-xs"
                        : "w-1.5 bg-white/55 hover:bg-white/85"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Reorderable Multi-Photo Strip + Add More Tile */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[#655d52]">
              <span>
                Kéo thả ảnh để đổi thứ tự hiển thị · Ảnh #1 sẽ hiện ngoài trang chủ &amp; /shop
              </span>
              <span className="tabular-nums font-semibold text-[#231a11]">
                {slides.length}/{maxImages} ảnh
              </span>
            </div>

            <div className="flex items-center gap-2.5 overflow-x-auto pb-1.5 pt-1">
              {slides.map((slide, index) => {
                const isSelected = index === safeActiveIndex;
                return (
                  <div
                    key={slide.id}
                    draggable
                    onDragStart={() => setDraggedIndex(index)}
                    onDragEnd={() => setDraggedIndex(null)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedIndex !== null && draggedIndex !== index) {
                        moveSlide(draggedIndex, index);
                      }
                      setDraggedIndex(null);
                    }}
                    className={`group relative w-20 h-24 rounded-xl overflow-hidden shrink-0 border-2 cursor-grab active:cursor-grabbing transition-all ${
                      isSelected
                        ? "border-[#974226] shadow-sm"
                        : "border-transparent opacity-80 hover:opacity-100"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveIndex(index)}
                      className="w-full h-full block"
                      aria-label={`Chọn ảnh ${index + 1}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={slideSrc(slide)}
                        alt={slide.label || `Ảnh ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>

                    <span className="tabular-nums absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#231a11]/75 text-white text-[10px] font-bold">
                      {index === 0 ? "Bìa" : index + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => removeSlide(index)}
                      aria-label={`Xóa ảnh ${index + 1}`}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#231a11]/75 hover:bg-[#ba1a1a] text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <span className="material-symbols-outlined text-[12px]">close</span>
                    </button>

                    {slides.length > 1 && (
                      <div className="absolute bottom-1 inset-x-1 flex items-center justify-between opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveSlide(index, index - 1)}
                          aria-label="Đưa ảnh sang trái"
                          className="w-5 h-5 rounded-full bg-white/90 text-[#231a11] flex items-center justify-center disabled:opacity-35 shadow-xs"
                        >
                          <span className="material-symbols-outlined text-[13px]">chevron_left</span>
                        </button>
                        <button
                          type="button"
                          disabled={index === slides.length - 1}
                          onClick={() => moveSlide(index, index + 1)}
                          aria-label="Đưa ảnh sang phải"
                          className="w-5 h-5 rounded-full bg-white/90 text-[#231a11] flex items-center justify-center disabled:opacity-35 shadow-xs"
                        >
                          <span className="material-symbols-outlined text-[13px]">chevron_right</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {slides.length < maxImages && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="w-20 h-24 rounded-xl border-2 border-dashed border-[#dbc1b9] hover:border-[#974226] bg-[#fff8f5] hover:bg-[#fff1e8] text-[#974226] shrink-0 flex flex-col items-center justify-center gap-1 transition-colors"
                >
                  <span className="material-symbols-outlined text-[22px]">add</span>
                  <span className="text-[11px] font-semibold">Thêm ảnh</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {error && <p className="seller-form-error">{error}</p>}
    </div>
  );
}
