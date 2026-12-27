"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import api from "@/lib/api";
import { getPortalPathForRole } from "@/types/clinical";

export default function DashboardRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.replace("/login");
      return;
    }
    api
      .get("/auth/me")
      .then((res) => {
        router.replace(getPortalPathForRole(res.data?.role));
      })
      .catch(() => {
        localStorage.removeItem("token");
        router.replace("/login");
      });
  }, [router]);

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center text-[#0F2942]">
      <div className="flex items-center gap-3 font-bold text-sm">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D7A5F]" /> Routing to your McZEN AI Portal...
      </div>
    </div>
  );
}
