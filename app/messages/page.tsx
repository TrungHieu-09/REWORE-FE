"use client";

import { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import Navbar from "../components/Navbar";
import MessagingWorkspace from "../components/messages/MessagingWorkspace";
import { useAuth } from "../context/AuthContext";

function MessagesGate() {
  const router = useRouter();
  const { isLoggedIn, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !isLoggedIn) router.replace("/login");
  }, [isLoading, isLoggedIn, router]);

  return (
    <div className="bg-[#fff8f5] text-[#231a11] min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-grow w-full max-w-[1200px] mx-auto px-4 sm:px-6 pt-24 pb-6">
        <MessagingWorkspace variant="storefront" basePath="/messages" defaultFilter="all" />
      </main>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#fff8f5]" />}>
      <MessagesGate />
    </Suspense>
  );
}
