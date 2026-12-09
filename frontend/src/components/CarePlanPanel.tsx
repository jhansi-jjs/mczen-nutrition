"use client";

import { useState, useEffect, useCallback } from "react";
import { CalendarCheck, Printer, Sparkles, CheckCircle2, ShieldAlert, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { CarePlan } from "@/types/clinical";

const GOAL_OPTIONS = [
  { id: "stress", label: "Stress & Sleep" },
  { id: "gut_health", label: "Gut Health & Digestion" },
  { id: "weight_management", label: "Weight & Metabolism" },
  { id: "hormonal_balance", label: "Hormonal / PCOS" },
  { id: "menopause", label: "Menopause Support" },
  { id: "immunity", label: "Immunity & Recovery" },
  { id: "energy", label: "Energy & Focus" },
  { id: "bone_health", label: "Bone & Joint Health" },
];

interface Props {
  userRole: string;
  targetPatientId?: number | null;
}

export default function CarePlanPanel({ userRole, targetPatientId }: Props) {
  const [plans, setPlans] = useState<CarePlan[]>([]);
  const [selectedGoals, setSelectedGoals] = useState<string[]>(["stress", "gut_health"]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const isClinician = ["DOCTOR", "NUTRITIONIST", "ADMIN"].includes(userRole);

  const fetchPlans = useCallback(async () => {
    setLoading(true);
    try {
      const url = targetPatientId ? `/care-plans?patient_id=${targetPatientId}` : "/care-plans";
      const res = await api.get(url);
      setPlans(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [targetPatientId]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const toggleGoal = (id: string) => {
    setSelectedGoals((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (selectedGoals.length === 0) return;
    setGenerating(true);
    try {
      const res = await api.post("/care-plans/generate", {
        patient_id: targetPatientId || undefined,
        health_goals: selectedGoals,
      });
      setPlans((prev) => [res.data, ...prev]);
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async (planId: number) => {
    const res = await api.patch(`/care-plans/${planId}/approve`);
    setPlans((prev) => prev.map((p) => (p.id === planId ? res.data : p)));
  };

  return (
    <div className="space-y-6">
      <div className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 shadow-xl space-y-4 print:hidden">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-mczen-green" />
            <div>
              <h2 className="font-bold text-gray-900 dark:text-white">30-Day Clinical Care Plan Generator</h2>
              <p className="text-xs text-gray-500">Safety-screened formulation schedule + dietary guidance (Zero pricing exposed)</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-semibold flex items-center gap-2 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <Printer className="w-4 h-4 text-mczen-gold" />
            Print / Export PDF
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {GOAL_OPTIONS.map((g) => {
            const active = selectedGoals.includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => toggleGoal(g.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  active
                    ? "bg-mczen-green text-white border-mczen-green"
                    : "bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700"
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={generating || selectedGoals.length === 0}
          onClick={handleGenerate}
          className="px-5 py-2.5 rounded-xl bg-mczen-gold text-white text-xs font-bold hover:bg-mczen-gold/90 disabled:opacity-50 flex items-center gap-2 shadow-md"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
          Generate Personalized Care Plan
        </button>
      </div>

      {loading ? (
        <div className="text-xs text-gray-400 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading care plans...
        </div>
      ) : plans.length === 0 ? (
        <div className="p-6 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 text-center text-xs text-gray-500">
          Select health goals above and click Generate Personalized Care Plan.
        </div>
      ) : (
        plans.map((plan) => (
          <div key={plan.id} className="glass p-6 rounded-3xl border border-gray-200/60 dark:border-gray-800 space-y-4 print:border-gray-400 print:shadow-none">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="font-bold text-base text-gray-900 dark:text-white">{plan.title}</h3>
                <p className="text-[11px] text-gray-500">Clinical Protocol ID #{plan.id}</p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1 ${
                    plan.status === "APPROVED"
                      ? "bg-emerald-500/15 text-emerald-600"
                      : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {plan.status === "APPROVED" ? "Clinician Approved" : "Draft (Pending Review)"}
                </span>
                {isClinician && plan.status !== "APPROVED" && (
                  <button
                    onClick={() => handleApprove(plan.id)}
                    className="px-3 py-1 rounded-xl bg-mczen-green text-white text-xs font-semibold hover:bg-mczen-green/90 print:hidden"
                  >
                    Approve Plan
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-mczen-green">Daily Formulation Schedule</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {plan.regimen.map((item, idx) => (
                  <div key={idx} className="p-3.5 rounded-2xl bg-white/70 dark:bg-gray-900/70 border border-gray-100 dark:border-gray-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-mczen-gold">{item.time_of_day}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md font-bold flex items-center gap-1 ${
                          item.safety_status === "SAFE"
                            ? "bg-emerald-500/15 text-emerald-600"
                            : item.safety_status === "CAUTION"
                            ? "bg-amber-500/15 text-amber-600"
                            : "bg-red-500/15 text-red-600"
                        }`}
                      >
                        <ShieldAlert className="w-3 h-3" /> {item.safety_status}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-gray-900 dark:text-white">{item.product_name}</div>
                    <div className="text-xs text-gray-600 dark:text-gray-300">{item.dosage}</div>
                    {item.safety_note && <div className="text-[11px] text-gray-500">{item.safety_note}</div>}
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-gray-200/60 dark:border-gray-800 text-xs">
              <div className="space-y-1.5">
                <h4 className="font-bold text-emerald-600">Foods to Favor</h4>
                <ul className="list-disc pl-4 space-y-1 text-gray-700 dark:text-gray-300">
                  {(plan.dietary_plan.foods_to_favor || []).map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-bold text-red-500">Foods to Limit</h4>
                <ul className="list-disc pl-4 space-y-1 text-gray-700 dark:text-gray-300">
                  {(plan.dietary_plan.foods_to_limit || []).map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>

            {plan.lifestyle_notes && (
              <div className="p-3 rounded-xl bg-mczen-green/5 text-xs text-gray-700 dark:text-gray-300">
                <span className="font-bold text-mczen-green">Lifestyle & Safety Note: </span>
                {plan.lifestyle_notes}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
