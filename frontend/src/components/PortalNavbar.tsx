"use client";

import { Leaf, LogOut, User } from "lucide-react";
import { SystemStatus, UserProfile } from "@/types/clinical";

export interface PortalNavTab {
  id: string;
  label: string;
  icon: React.ReactNode;
}

interface Props {
  portalTitle: string;
  portalSubtitle: string;
  accentColor?: string;
  userProfile: UserProfile | null;
  systemStatus: SystemStatus | null;
  tabs: PortalNavTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onLogout: () => void;
}

export default function PortalNavbar({
  portalTitle,
  portalSubtitle,
  userProfile,
  systemStatus,
  tabs,
  activeTab,
  onTabChange,
  onLogout,
}: Props) {
  return (
    <header className="sticky top-0 z-40 bg-[#0F2942] text-white border-b border-slate-800 shadow-md print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0D7A5F] flex items-center justify-center shrink-0">
            <Leaf className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base sm:text-lg tracking-tight">
                McZEN<span className="text-amber-400">AI</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
                {portalTitle}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 hidden sm:block">{portalSubtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {systemStatus && (
            <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              {systemStatus.active_model} ({systemStatus.db_backend})
            </span>
          )}

          {userProfile && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 text-xs">
              <User className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="hidden sm:inline font-medium truncate max-w-[160px]">{userProfile.email}</span>
              <span className="px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 font-bold text-[10px]">
                {userProfile.role}
              </span>
            </div>
          )}

          <button
            onClick={onLogout}
            title="Sign Out"
            className="p-2 rounded-xl bg-white/10 hover:bg-red-500/30 text-slate-200 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="bg-white text-slate-900 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
          {tabs.map((t) => {
            const active = t.id === activeTab;
            return (
              <button
                key={t.id}
                onClick={() => onTabChange(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-all ${
                  active
                    ? "bg-[#0D7A5F] text-white shadow-sm"
                    : "bg-slate-50 text-slate-700 border border-slate-200 hover:border-[#0D7A5F]"
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
