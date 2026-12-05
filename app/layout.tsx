import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "./context/AuthContext";
import { SellerProvider } from "./context/SellerContext";

export const metadata: Metadata = {
  title: "REWORE — Chợ đồ 2hand",
  description:
    "Chợ đồ 2hand: mua bán quần áo, giày, túi đã qua sử dụng giá tốt, an tâm với giữ tiền trung gian.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,600;0,700;1,400;1,600;1,700&display=swap"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
        />
      </head>
      <body className="min-h-screen">
        <AuthProvider>
          <SellerProvider>
            {children}
          </SellerProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

