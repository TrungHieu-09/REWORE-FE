"use client";

import WalletPanel from "../../components/WalletPanel";

export default function SellerWalletPage() {
  return (
    <div className="p-6 max-w-[820px] mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-[#231a11]" style={{ fontFamily: "'Playfair Display', serif" }}>Ví của tôi</h1>
        <p className="text-sm text-[#55433d] mt-1">Nạp tiền để trả phí sàn khi đăng bán. Tiền bán hàng do người mua chuyển thẳng vào tài khoản ngân hàng của bạn.</p>
      </div>
      <WalletPanel />
    </div>
  );
}
