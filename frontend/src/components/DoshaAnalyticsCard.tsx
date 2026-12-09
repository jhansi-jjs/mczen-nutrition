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
    <div className="clinical-card p-5 rounded-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
          <Activity className="w-5 h-5 text-amber-600" />
          Dosha Balance Monitor
        </h3>
        {hasDoshaData && profile?.dosha && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-bold">
            {profile.dosha}
          </span>
        )}
      </div>

      {hasDoshaData ? (
        <div className="space-y-4 pt-1">
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-blue-700">Vata (Air & Ether)</span>
                <span className="text-slate-700">{profile?.vata_percentage}%</span>
              </div>
              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div className="bg-blue-600 h-full rounded-full transition-all" style={{ width: `${profile?.vata_percentage}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-rose-700">Pitta (Fire & Water)</span>
                <span className="text-slate-700">{profile?.pitta_percentage}%</span>
              </div>
              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div className="bg-rose-600 h-full rounded-full transition-all" style={{ width: `${profile?.pitta_percentage}%` }} />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold mb-1">
                <span className="text-emerald-700">Kapha (Earth & Water)</span>
                <span className="text-slate-700">{profile?.kapha_percentage}%</span>
              </div>
              <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                <div className="bg-emerald-600 h-full rounded-full transition-all" style={{ width: `${profile?.kapha_percentage}%` }} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-center">
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-medium text-slate-600">Health Score</div>
              <div className="text-sm font-bold text-[#0D7A5F]">{profile?.health_score ?? "-"}/100</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-medium text-slate-600">BMI</div>
              <div className="text-sm font-bold text-slate-900">{profile?.bmi ?? "-"}</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-medium text-slate-600">Stress</div>
              <div className="text-sm font-bold text-amber-700">{profile?.stress_level ?? "-"}</div>
            </div>
          </div>

          {latestAssessment?.dosha_diet_guidance && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1 text-xs">
              <div className="font-bold text-[#0D7A5F] flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Assessed Diet Principle
              </div>
              <p className="text-slate-700 text-[11px]">
                {latestAssessment.dosha_diet_guidance.favor[0]}
              </p>
            </div>
          )}

          <button
            onClick={onOpenAssessment}
            className="w-full py-2.5 px-3 border border-[#0F2942] text-[#0F2942] hover:bg-slate-100 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4 text-[#0D7A5F]" />
            Update / Retake Assessment
          </button>
        </div>
      ) : (
        <div className="p-4 bg-slate-50 rounded-2xl border border-dashed border-slate-300 text-center space-y-3">
          <div className="w-10 h-10 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">Not Yet Assessed</h4>
            <p className="text-xs text-slate-600 mt-1">
              Complete your 12-point Prakriti assessment to compute your real Vata, Pitta, and Kapha metrics.
            </p>
          </div>
          <button
            onClick={onOpenAssessment}
            className="w-full py-2.5 px-4 bg-[#0D7A5F] hover:bg-[#0B664F] text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-sm"
          >
            <ClipboardList className="w-4 h-4" />
            Take Assessment
          </button>
        </div>
      )}
    </div>
  );
}
