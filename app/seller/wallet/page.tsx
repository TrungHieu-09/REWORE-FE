"use client";

import WalletPanel from "../../components/WalletPanel";

export default function SellerWalletPage() {
  return (
    <div className="max-w-[860px] mx-auto space-y-6 pb-10">
      <header className="flex items-start gap-4">
        <span className="w-12 h-12 rounded-2xl bg-[#ffdbd0] text-[#974226] flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-[26px]" style={{ fontVariationSettings: "'FILL' 1" }}>
            account_balance_wallet
          </span>
        </span>
        <div>
          <h1 className="font-[family-name:var(--font-playfair)] text-3xl font-bold text-[#231a11] leading-tight">Ví của tôi</h1>
          <p className="text-sm text-[#55433d] mt-1 max-w-xl leading-relaxed">
            Nạp tiền để trả phí sàn khi đăng bán. Tiền bán hàng do người mua chuyển thẳng vào tài khoản ngân hàng của bạn.
          </p>
        </div>
      </header>
      <WalletPanel />
    </div>
  );
}
