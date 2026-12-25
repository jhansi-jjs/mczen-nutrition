"use client";

import { useState, useEffect, useCallback } from "react";
import { CalendarCheck, Printer, Sparkles, CheckCircle2, ShieldAlert, Loader2, Pill, Dumbbell } from "lucide-react";
import api from "@/lib/api";
import { CarePlan, FoodGuidanceItem, PharmacyProduct, Product } from "@/types/clinical";

interface Props {
  userRole: string;
  targetPatientId?: number | null;
}

export default function CarePlanPanel({ userRole, targetPatientId }: Props) {
  const [plans, setPlans] = useState<CarePlan[]>([]);
  const [availableGoals, setAvailableGoals] = useState<string[]>([]);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const isClinician = ["DOCTOR", "NUTRITIONIST", "ADMIN"].includes(userRole);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const planUrl = targetPatientId ? `/care-plans?patient_id=${targetPatientId}` : "/care-plans";
      const [planRes, foodRes, prodRes, pharmRes] = await Promise.all([
        api.get(planUrl),
        api.get("/food-guidance"),
        api.get("/products"),
        api.get("/pharmacy-products"),
      ]);
      setPlans(planRes.data || []);

      // Dynamically derive problem focus tags directly from FoodGuidance, Company Catalog & Pharmacy DB
      const excludedLabCodes = new Set(["psa", "ca_125", "cea", "bi_rads", "hba1c", "tsh", "ldl", "vitamin_b12", "vitamin_d", "fasting_glucose", "hemoglobin", "oncology_screening"]);
      const tagSet = new Set<string>();
      (foodRes.data as FoodGuidanceItem[]).forEach((fg) => {
        if (fg.health_tag) tagSet.add(fg.health_tag.trim());
      });
      (prodRes.data as Product[]).forEach((p) => {
        if (p.health_tags) {
          p.health_tags.split(",").forEach((t) => {
            const clean = t.trim();
            if (clean && !excludedLabCodes.has(clean)) tagSet.add(clean);
          });
        }
      });
      (pharmRes.data as PharmacyProduct[]).forEach((pp) => {
        if (pp.health_tags) {
          pp.health_tags.split(",").forEach((t) => {
            const clean = t.trim();
            if (clean && !excludedLabCodes.has(clean)) tagSet.add(clean);
          });
        }
      });
      setAvailableGoals(Array.from(tagSet));
    } finally {
      setLoading(false);
    }
  }, [targetPatientId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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
      <div className="clinical-card p-5 sm:p-6 rounded-2xl space-y-4 print:hidden">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarCheck className="w-5 h-5 text-[#0D7A5F]" />
            <div>
              <h2 className="font-bold text-slate-900 text-base">30-Day Clinical Care Plan Generator</h2>
              <p className="text-xs text-slate-600">Select your live health focus tags derived from our database</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center gap-2"
          >
            <Printer className="w-4 h-4 text-[#0F2942]" />
            Print / Export PDF
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {availableGoals.map((tag) => {
            const active = selectedGoals.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleGoal(tag)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all capitalize ${
                  active
                    ? "bg-[#0D7A5F] text-white border-[#0D7A5F]"
                    : "bg-slate-50 text-slate-700 border-slate-300 hover:border-[#0D7A5F]"
                }`}
              >
                {tag.replace(/_/g, " ")}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={generating || selectedGoals.length === 0}
          onClick={handleGenerate}
          className="px-5 py-2.5 rounded-xl bg-[#0F2942] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 flex items-center gap-2"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-400" />}
          Generate Personalized Care Plan
        </button>
      </div>

      {loading ? (
        <div className="text-xs text-slate-600 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading care plans...
        </div>
      ) : plans.length === 0 ? (
        <div className="clinical-card p-6 rounded-2xl border-dashed text-center text-xs text-slate-600">
          Select one or more health focus tags above to generate a dynamic safety-screened care plan.
        </div>
      ) : (
        plans.map((plan) => (
          <div key={plan.id} className="clinical-card p-6 rounded-2xl space-y-4 print:border-slate-400 print:shadow-none">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h3 className="font-bold text-base text-slate-900">{plan.title}</h3>
                <p className="text-[11px] text-slate-500">Clinical Protocol ID #{plan.id}</p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-xs px-3 py-1 rounded-full font-bold flex items-center gap-1 ${
                    plan.status === "APPROVED"
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-amber-100 text-amber-900"
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {plan.status === "APPROVED" ? "Clinician Approved" : "Draft (Pending Review)"}
                </span>
                {isClinician && plan.status !== "APPROVED" && (
                  <button
                    onClick={() => handleApprove(plan.id)}
                    className="px-3 py-1 rounded-xl bg-[#0D7A5F] text-white text-xs font-bold hover:bg-[#0B664F] print:hidden"
                  >
                    Approve Plan
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#0D7A5F]">Company Formulations Schedule</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {plan.regimen.map((item, idx) => (
                  <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-amber-800">{item.time_of_day}</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold flex items-center gap-1 ${
                          item.safety_status === "SAFE"
                            ? "bg-emerald-100 text-emerald-900"
                            : item.safety_status === "CAUTION"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-red-100 text-red-900"
                        }`}
                      >
                        <ShieldAlert className="w-3 h-3" /> {item.safety_status}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-slate-900">{item.product_name}</div>
                    <div className="text-xs text-slate-700">{item.dosage}</div>
                    {item.safety_note && <div className="text-[11px] text-slate-600">{item.safety_note}</div>}
                  </div>
                ))}
              </div>
            </div>

            {plan.pharmacy_regimen && plan.pharmacy_regimen.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
                  <Pill className="w-3.5 h-3.5 text-blue-700" /> Pharmacy Medicines &amp; OTC Support
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {plan.pharmacy_regimen.map((item, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-blue-900">{item.category}</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                            item.prescription_required ? "bg-red-100 text-red-900" : "bg-blue-100 text-blue-900"
                          }`}
                        >
                          {item.prescription_required ? "Rx Required" : "Pharmacy OTC"}
                        </span>
                      </div>
                      <div className="font-bold text-sm text-slate-900">{item.product_name}</div>
                      <div className="text-xs text-slate-700">{item.dosage}</div>
                      {item.safety_note && <div className="text-[11px] text-slate-600">{item.safety_note}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {plan.recommended_exercises && plan.recommended_exercises.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                  <Dumbbell className="w-3.5 h-3.5" /> Recommended Exercise Plan
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {plan.recommended_exercises.map((ex, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                      <div className="font-bold text-slate-900">{ex.name}</div>
                      <div className="text-[#0D7A5F] font-semibold">
                        {ex.duration} • {ex.frequency} • {ex.intensity}
                      </div>
                      <div className="text-slate-700">{ex.why_it_helps}</div>
                      {ex.precaution && <div className="text-[11px] text-amber-800">{ex.precaution}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-xs">
              <div className="space-y-1.5">
                <h4 className="font-bold text-emerald-800">Foods to Favor</h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-800">
                  {(plan.dietary_plan.foods_to_favor || []).map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-1.5">
                <h4 className="font-bold text-red-700">Foods to Limit</h4>
                <ul className="list-disc pl-4 space-y-1 text-slate-800">
                  {(plan.dietary_plan.foods_to_limit || []).map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
              </div>
            </div>

            {plan.lifestyle_notes && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800">
                <span className="font-bold text-[#0F2942]">Lifestyle & Safety Note: </span>
                {plan.lifestyle_notes}
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
