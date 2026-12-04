import AuthGuard from "@/app/components/AuthGuard";

export default function WalletLayout({ children }: { children: React.ReactNode }) {
  return <AuthGuard>{children}</AuthGuard>;
}
