"use client";

import { useState, useEffect, useCallback } from "react";
import { CalendarCheck, Bell, CheckCircle2, Clock, Pill, Dumbbell, Sparkles, Loader2, ShieldAlert } from "lucide-react";
import api from "@/lib/api";
import { CarePlan, FoodGuidanceItem, PharmacyProduct, Product } from "@/types/clinical";

export default function PatientCarePlanTracker() {
  const [plans, setPlans] = useState<CarePlan[]>([]);
  const [availableGoals, setAvailableGoals] = useState<string[]>([]);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [planRes, foodRes, prodRes, pharmRes] = await Promise.all([
        api.get("/care-plans"),
        api.get("/food-guidance"),
        api.get("/products"),
        api.get("/pharmacy-products?limit=300"),
      ]);
      setPlans(planRes.data || []);

      const excluded = new Set(["psa", "ca_125", "cea", "bi_rads", "hba1c", "tsh", "ldl", "vitamin_b12", "vitamin_d", "fasting_glucose", "hemoglobin", "oncology_screening"]);
      const tagSet = new Set<string>();
      (foodRes.data as FoodGuidanceItem[]).forEach((fg) => fg.health_tag && tagSet.add(fg.health_tag.trim()));
      (prodRes.data as Product[]).forEach((p) =>
        (p.health_tags || "").split(",").forEach((t) => {
          const clean = t.trim();
          if (clean && !excluded.has(clean)) tagSet.add(clean);
        })
      );
      (pharmRes.data as PharmacyProduct[]).slice(0, 60).forEach((pp) =>
        (pp.health_tags || "").split(",").forEach((t) => {
          const clean = t.trim();
          if (clean && !excluded.has(clean)) tagSet.add(clean);
        })
      );
      setAvailableGoals(Array.from(tagSet));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleGenerate = async () => {
    if (selectedGoals.length === 0) return;
    setGenerating(true);
    try {
      const res = await api.post("/care-plans/generate", { health_goals: selectedGoals });
      setPlans((prev) => [res.data, ...prev]);
    } finally {
      setGenerating(false);
    }
  };

  const updateProgress = async (plan: CarePlan, patch: Partial<NonNullable<CarePlan["progress"]>>) => {
    const current = plan.progress || { completed_days: [], checked_tasks: {}, reminders_enabled: true };
    const next = {
      completed_days: patch.completed_days ?? current.completed_days,
      checked_tasks: patch.checked_tasks ?? current.checked_tasks,
      reminders_enabled: patch.reminders_enabled ?? current.reminders_enabled,
    };
    const res = await api.patch(`/care-plans/${plan.id}/progress`, next);
    setPlans((prev) => prev.map((p) => (p.id === plan.id ? res.data : p)));
  };

  const toggleDay = (plan: CarePlan, day: number) => {
    const days = plan.progress?.completed_days || [];
    const nextDays = days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b);
    updateProgress(plan, { completed_days: nextDays });
  };

  const toggleTask = (plan: CarePlan, key: string) => {
    const tasks = { ...(plan.progress?.checked_tasks || {}) };
    tasks[key] = !tasks[key];
    updateProgress(plan, { checked_tasks: tasks });
  };

  return (
    <div className="space-y-6">
      <div className="clinical-card p-6 rounded-2xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="font-bold text-base text-[#0F2942] flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-[#0D7A5F]" /> Request / Generate 30-Day Clinical Care Plan
            </h2>
            <p className="text-xs text-slate-600">
              Select your health goals to draft a safety-screened protocol for Specialist tailoring &amp; Doctor approval.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {availableGoals.map((tag) => {
            const active = selectedGoals.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  setSelectedGoals((prev) => (prev.includes(tag) ? prev.filter((g) => g !== tag) : [...prev, tag]))
                }
                className={`px-3 py-1 rounded-full text-xs font-bold border capitalize ${
                  active ? "bg-[#0D7A5F] text-white border-[#0D7A5F]" : "bg-slate-50 text-slate-700 border-slate-300"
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
          className="px-5 py-2.5 rounded-xl bg-[#0F2942] text-white text-xs font-bold flex items-center gap-2 disabled:opacity-50"
        >
          {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-400" />}
          Draft Personalized 30-Day Care Plan
        </button>
      </div>

      {loading ? (
        <div className="text-xs text-slate-600 flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading care plans...
        </div>
      ) : plans.length === 0 ? (
        <div className="clinical-card p-6 rounded-2xl text-center text-xs text-slate-600">
          No care plans yet. Select goals above to draft your first 30-day care plan.
        </div>
      ) : (
        plans.map((plan) => {
          const completed = plan.progress?.completed_days || [];
          const tasks = plan.progress?.checked_tasks || {};
          const remindersOn = plan.progress?.reminders_enabled ?? true;
          const pct = Math.round((completed.length / 30) * 100);

          return (
            <div key={plan.id} className="clinical-card p-6 rounded-2xl space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-base text-[#0F2942]">{plan.title}</h3>
                  <p className="text-[11px] text-slate-500">Protocol #{plan.id}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateProgress(plan, { reminders_enabled: !remindersOn })}
                    className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 border ${
                      remindersOn ? "bg-blue-50 text-blue-900 border-blue-200" : "bg-slate-100 text-slate-600 border-slate-300"
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5" /> {remindersOn ? "Daily Reminders On" : "Reminders Paused"}
                  </button>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${
                      plan.status === "APPROVED"
                        ? "bg-emerald-100 text-emerald-900"
                        : plan.status === "REJECTED"
                        ? "bg-red-100 text-red-900"
                        : plan.status === "SPECIALIST_REVIEWED"
                        ? "bg-blue-100 text-blue-900"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {plan.status === "APPROVED" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                    {plan.status}
                  </span>
                </div>
              </div>

              {plan.doctor_review_notes && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                  <strong>Doctor Note:</strong> {plan.doctor_review_notes}
                </div>
              )}
              {plan.seasonal_regimen && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                  <strong>Ayurvedic &amp; Seasonal Schedule:</strong> {plan.seasonal_regimen}
                </div>
              )}

              {/* 30-Day Adherence Tracker */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-[#0F2942]">
                  <span>30-Day Adherence Progress Tracker ({completed.length}/30 days — {pct}%)</span>
                  <span className="text-[#0D7A5F]">Click a day to mark complete</span>
                </div>
                <div className="grid grid-cols-10 sm:grid-cols-15 gap-1.5">
                  {Array.from({ length: 30 }, (_, i) => i + 1).map((day) => {
                    const done = completed.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(plan, day)}
                        className={`h-7 rounded-lg text-[11px] font-bold border transition-all ${
                          done
                            ? "bg-[#0D7A5F] text-white border-[#0D7A5F]"
                            : "bg-white text-slate-700 border-slate-300 hover:border-[#0D7A5F]"
                        }`}
                      >
                        D{day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Daily Schedule Checklist */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F2942]">Today&apos;s Daily Schedule</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {[...plan.regimen, ...(plan.pharmacy_regimen || [])].map((item, idx) => {
                    const key = `task_${idx}_${item.product_name}`;
                    const checked = Boolean(tasks[key]);
                    return (
                      <label
                        key={key}
                        className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                          checked ? "bg-emerald-50/70 border-emerald-300" : "bg-white border-slate-200"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTask(plan, key)}
                          className="mt-1 w-4 h-4 accent-[#0D7A5F]"
                        />
                        <div className="flex-1 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-amber-800">{item.time_of_day}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold flex items-center gap-1 ${
                                item.safety_status === "CONTRAINDICATED"
                                  ? "bg-red-100 text-red-900"
                                  : item.safety_status === "CAUTION"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-emerald-100 text-emerald-900"
                              }`}
                            >
                              <ShieldAlert className="w-2.5 h-2.5" /> {item.safety_status}
                            </span>
                          </div>
                          <div className={`font-bold text-slate-900 ${checked ? "line-through text-slate-500" : ""}`}>
                            <Pill className="w-3 h-3 inline mr-1 text-[#0D7A5F]" />
                            {item.product_name}
                          </div>
                          <div className="text-slate-700">{item.dosage}</div>
                          {item.safety_note && <div className="text-[11px] text-slate-500">{item.safety_note}</div>}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {plan.skin_hair_routine && plan.skin_hair_routine.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-900">
                    Integrated AM/PM Skincare, Hair &amp; Oral Supplement Schedule
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {plan.skin_hair_routine.map((sr, idx) => {
                      const skKey = `skin_hair_${idx}_${sr.product_name}`;
                      const checked = Boolean(tasks[skKey]);
                      return (
                        <label
                          key={skKey}
                          className={`p-3 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all ${
                            checked ? "bg-emerald-50/70 border-emerald-300" : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTask(plan, skKey)}
                            className="mt-1 w-4 h-4 accent-[#0D7A5F]"
                          />
                          <div className="flex-1 text-xs space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-indigo-800">{sr.slot}</span>
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                  sr.safety_status === "CONTRAINDICATED"
                                    ? "bg-red-100 text-red-900"
                                    : sr.safety_status === "CAUTION"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-emerald-100 text-emerald-900"
                                }`}
                              >
                                {sr.safety_status}
                              </span>
                            </div>
                            <div className={`font-bold text-slate-900 ${checked ? "line-through text-slate-500" : ""}`}>
                              {sr.brand} — {sr.product_name}
                            </div>
                            {sr.key_active_ingredients && sr.key_active_ingredients.length > 0 && (
                              <div className="text-[11px] text-emerald-800 font-medium">
                                Actives: {sr.key_active_ingredients.join(", ")}
                              </div>
                            )}
                            {sr.usage_timing && <div className="text-slate-700">Timing: {sr.usage_timing}</div>}
                            {sr.safety_note && <div className="text-[11px] text-slate-500">{sr.safety_note}</div>}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {plan.recommended_exercises && plan.recommended_exercises.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                    <Dumbbell className="w-3.5 h-3.5" /> Prescribed Movement &amp; Yoga
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    {plan.recommended_exercises.map((ex, i) => (
                      <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="font-bold text-slate-900">{ex.name}</div>
                        <div className="text-[#0D7A5F] font-semibold">
                          {ex.duration} • {ex.frequency}
                        </div>
                        <div className="text-slate-700 mt-0.5">{ex.why_it_helps}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 text-xs">
                <div>
                  <h4 className="font-bold text-emerald-800 mb-1">Foods to Favor</h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-800">
                    {(plan.dietary_plan?.foods_to_favor || []).map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h4 className="font-bold text-red-700 mb-1">Foods to Limit</h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-800">
                    {(plan.dietary_plan?.foods_to_limit || []).map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
