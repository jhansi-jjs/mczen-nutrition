"use client";

import { Activity, AlertCircle, ClipboardList, CheckCircle2, Sparkles } from "lucide-react";
import { AssessmentRecord, PatientProfile } from "@/types/clinical";

interface Props {
  profile?: PatientProfile | null;
  latestAssessment?: AssessmentRecord | null;
  onOpenAssessment: () => void;
}

export default function DoshaAnalyticsCard({
  profile,
  latestAssessment,
  onOpenAssessment,
}: Props) {
  const hasDoshaData =
    profile?.vata_percentage != null &&
    profile?.pitta_percentage != null &&
    profile?.kapha_percentage != null;

  return (
    <div className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 shadow-xl space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-gray-900 dark:text-white text-base flex items-center gap-2">
          <Activity className="w-5 h-5 text-mczen-gold" />
          Dosha Balance Monitor
        </h3>
        {hasDoshaData && profile?.dosha && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-mczen-gold/15 text-mczen-gold font-bold">
            {profile.dosha}
          </span>
        )}
      </div>

      {hasDoshaData ? (
        <div className="space-y-4 pt-1">
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-blue-600 dark:text-blue-400">Vata (Air & Ether)</span>
                <span className="text-gray-500">{profile?.vata_percentage}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-800 h-2 rounded-full overflow-hidden">
                <div className="bg-blue-500 h-full rounded-full transition-all" style={{ width: `${profile?.vata_percentage}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-red-500 dark:text-red-400">Pitta (Fire & Water)</span>
                <span className="text-gray-500">{profile?.pitta_percentage}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-800 h-2 rounded-full overflow-hidden">
                <div className="bg-red-500 h-full rounded-full transition-all" style={{ width: `${profile?.pitta_percentage}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold mb-1">
                <span className="text-emerald-600 dark:text-emerald-400">Kapha (Earth & Water)</span>
                <span className="text-gray-500">{profile?.kapha_percentage}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-800 h-2 rounded-full overflow-hidden">
                <div className="bg-emerald-500 h-full rounded-full transition-all" style={{ width: `${profile?.kapha_percentage}%` }} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-200/60 dark:border-gray-800 text-center">
            <div className="p-2 rounded-xl bg-white/60 dark:bg-gray-900/60">
              <div className="text-[10px] text-gray-500">Health Score</div>
              <div className="text-sm font-bold text-mczen-green">{profile?.health_score ?? "-"}/100</div>
            </div>
            <div className="p-2 rounded-xl bg-white/60 dark:bg-gray-900/60">
              <div className="text-[10px] text-gray-500">BMI</div>
              <div className="text-sm font-bold text-gray-800 dark:text-gray-200">{profile?.bmi ?? "-"}</div>
            </div>
            <div className="p-2 rounded-xl bg-white/60 dark:bg-gray-900/60">
              <div className="text-[10px] text-gray-500">Stress</div>
              <div className="text-sm font-bold text-amber-600">{profile?.stress_level ?? "-"}</div>
            </div>
          </div>

          {latestAssessment?.dosha_diet_guidance && (
            <div className="p-3 rounded-2xl bg-mczen-green/5 border border-mczen-green/20 space-y-1.5 text-xs">
              <div className="font-bold text-mczen-green flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Constitutional Guidance Unlocked
              </div>
              <p className="text-gray-600 dark:text-gray-300 text-[11px]">
                {latestAssessment.dosha_diet_guidance.favor[0]}
              </p>
            </div>
          )}

          <button
            onClick={onOpenAssessment}
            className="w-full py-2 px-3 border border-mczen-gold/40 text-mczen-gold hover:bg-mczen-gold/10 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Update / Retake Assessment
          </button>
        </div>
      ) : (
        <div className="p-4 bg-gray-50 dark:bg-gray-900/60 rounded-2xl border border-dashed border-gray-200 dark:border-gray-800 text-center space-y-3">
          <div className="w-10 h-10 bg-mczen-gold/10 text-mczen-gold rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-gray-900 dark:text-white">Not Yet Assessed</h4>
            <p className="text-xs text-gray-500 mt-1">
              Complete your 12-point clinical Prakriti assessment to compute your Vata, Pitta, and Kapha metrics.
            </p>
          </div>
          <button
            onClick={onOpenAssessment}
            className="w-full py-2.5 px-4 bg-mczen-gold hover:bg-mczen-gold/90 text-white rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 shadow-md shadow-mczen-gold/20"
          >
            <ClipboardList className="w-4 h-4" />
            Take Assessment
          </button>
        </div>
      )}
    </div>
  );
}
