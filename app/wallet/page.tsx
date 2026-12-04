"use client";

import Link from "next/link";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import PageTitle from "../components/PageTitle";
import WalletPanel from "../components/WalletPanel";

export default function UserWalletPage() {
  return (
    <div className="bg-[#fff8f5] text-[#231a11] font-body-md antialiased min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow w-full max-w-[860px] mx-auto px-5 sm:px-6 py-8 space-y-6">
        <section className="pb-4 border-b border-[#dbc1b9]/30">
          <PageTitle eyebrow="REWORE · Của bạn" accent="Ví" size="md">
            của tôi
          </PageTitle>
          <p className="text-sm text-[#55433d] mt-1">
            Nạp tiền để có cọc ra giá đấu giá, rút tiền về ngân hàng khi cần.{" "}
            <Link href="/auctions" className="font-semibold text-[#974226] hover:underline">
              Xem đấu giá
            </Link>
          </p>
        </section>
        <WalletPanel audience="user" />
      </main>
      <Footer />
    </div>
  );
}
