"use client";

// Tên hiển thị khớp với danh sách ngân hàng server dùng để tạo mã VietQR (server/src/lib/banks.ts).
export const BANK_NAMES = [
  "Vietcombank", "Techcombank", "MB Bank", "ACB", "VPBank", "BIDV", "VietinBank", "TPBank", "Sacombank",
  "Agribank", "HDBank", "SHB", "VIB", "OCB", "MSB", "SCB", "Eximbank", "SeABank", "LPBank", "Nam A Bank",
  "ABBANK", "Bac A Bank", "VietABank", "PVcomBank", "NCB", "Kienlongbank", "Viet Capital Bank", "Cake", "Ubank", "Timo",
];

type Props = {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
};

export default function BankSelect({ id, value, onChange, disabled, className }: Props) {
  const known = !value || BANK_NAMES.some((name) => name.toLowerCase() === value.toLowerCase());
  const selected = known ? BANK_NAMES.find((name) => name.toLowerCase() === value.toLowerCase()) ?? "" : value;
  return (
    <select id={id} disabled={disabled} value={selected} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">Chọn ngân hàng</option>
      {!known && <option value={value}>{value}</option>}
      {BANK_NAMES.map((name) => (
        <option key={name} value={name}>{name}</option>
      ))}
    </select>
  );
}
