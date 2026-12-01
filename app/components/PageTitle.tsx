import type { ReactNode } from "react";

// Tiêu đề trang mang dấu nhận diện REWORE: nhãn nhỏ màu đất nung, chữ nhấn nghiêng và chấm xanh olive giống logo.
export default function PageTitle({
  eyebrow,
  accent,
  children,
  size = "lg",
}: {
  eyebrow?: string;
  accent?: string;
  children?: ReactNode;
  size?: "md" | "lg";
}) {
  return (
    <div>
      {eyebrow && (
        <p className="mb-2 flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#974226]">
          <span aria-hidden="true" className="h-[2px] w-7 rounded-full bg-[#974226]" />
          {eyebrow}
        </p>
      )}
      <h1
        className={`font-display-lg font-bold leading-[1.08] tracking-[-0.02em] text-[#231a11] ${
          size === "lg" ? "text-4xl sm:text-[52px]" : "text-3xl sm:text-5xl"
        }`}
      >
        {accent && <span className="italic font-semibold text-[#974226]">{accent}</span>}
        {accent && children ? " " : ""}
        {children}
        <span aria-hidden="true" className="text-[#556138]">.</span>
      </h1>
    </div>
  );
}
