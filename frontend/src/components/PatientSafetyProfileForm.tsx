"use client";

import { useState, useEffect } from "react";
import { ShieldCheck, ShieldAlert, Save, Loader2, Search } from "lucide-react";
import api from "@/lib/api";
import { PatientProfile, SafetyGateResponse } from "@/types/clinical";

interface Props {
  profile: PatientProfile | null;
  onUpdated: (updated: PatientProfile) => void;
}

export default function PatientSafetyProfileForm({ profile, onUpdated }: Props) {
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [allergies, setAllergies] = useState("");
  const [meds, setMeds] = useState("");
  const [conditions, setConditions] = useState("");
  const [pregnant, setPregnant] = useState(false);
  const [caffeineSensitive, setCaffeineSensitive] = useState(false);
  const [skinType, setSkinType] = useState("");
  const [skinConcerns, setSkinConcerns] = useState("");
  const [hairConcerns, setHairConcerns] = useState("");
  const [currentSupplements, setCurrentSupplements] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  const [testQuery, setTestQuery] = useState("");
  const [gateRes, setGateRes] = useState<SafetyGateResponse | null>(null);
  const [checkingGate, setCheckingGate] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.full_name || "");
    setAge(profile.age != null ? String(profile.age) : "");
    setGender(profile.gender || "");
    setHeight(profile.height != null ? String(profile.height) : "");
    setWeight(profile.weight != null ? String(profile.weight) : "");
    setAllergies(profile.allergies || "");
    setMeds(profile.current_medications || "");
    setConditions(profile.chronic_conditions || "");
    setPregnant(Boolean(profile.is_pregnant_or_nursing));
    setCaffeineSensitive(Boolean(profile.caffeine_sensitive));
    setSkinType(profile.skin_type || "");
    setSkinConcerns(profile.skin_concerns || "");
    setHairConcerns(profile.hair_scalp_concerns || "");
    setCurrentSupplements(profile.current_supplements || "");
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    try {
      const payload = {
        full_name: fullName.trim() || undefined,
        age: age ? Number(age) : undefined,
        gender: gender.trim() || undefined,
        height: height ? Number(height) : undefined,
        weight: weight ? Number(weight) : undefined,
        allergies: allergies.trim(),
        current_medications: meds.trim(),
        chronic_conditions: conditions.trim(),
        is_pregnant_or_nursing: pregnant,
        caffeine_sensitive: caffeineSensitive,
        skin_type: skinType.trim() || undefined,
        skin_concerns: skinConcerns.trim(),
        hair_scalp_concerns: hairConcerns.trim(),
        current_supplements: currentSupplements.trim(),
      };
      const res = await api.put("/auth/me/profile", payload);
      onUpdated(res.data);
      setSavedMsg("Biometric & Safety Guardrail profile saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleTestGate = async () => {
    if (!testQuery.trim()) return;
    setCheckingGate(true);
    try {
      const res = await api.post("/clinical/safety-check", { query_or_substance: testQuery });
      setGateRes(res.data);
    } finally {
      setCheckingGate(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="clinical-card p-6 rounded-2xl space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-bold text-base text-[#0F2942] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0D7A5F]" /> Biometric &amp; Clinical Safety Guardrail Profile
            </h2>
            <p className="text-xs text-slate-600">
              All fields power McZEN AI&apos;s deterministic safety gate (evaluated before any AI recommendation or care plan).
            </p>
          </div>
          {profile?.bmi != null && (
            <span className="px-3 py-1 rounded-full bg-slate-100 border border-slate-300 text-xs font-bold text-[#0F2942]">
              BMI: {profile.bmi}
            </span>
          )}
        </div>

        {savedMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Age (Years)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="e.g. 34"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Gender</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            >
              <option value="">Select</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Height (cm)</label>
            <input
              type="number"
              step="0.1"
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              placeholder="e.g. 165"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="e.g. 64"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-4">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={pregnant}
                onChange={(e) => setPregnant(e.target.checked)}
                className="w-4 h-4 accent-[#0D7A5F]"
              />
              Pregnant or Nursing / Lactating
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={caffeineSensitive}
                onChange={(e) => setCaffeineSensitive(e.target.checked)}
                className="w-4 h-4 accent-[#0D7A5F]"
              />
              Caffeine Sensitive
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Allergens (comma-separated)</label>
            <input
              type="text"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="e.g. peanut, soy, dairy, sesame, shellfish"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Current Prescription Medications</label>
            <input
              type="text"
              value={meds}
              onChange={(e) => setMeds(e.target.value)}
              placeholder="e.g. Warfarin 5mg, Metformin, Levothyroxine"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Chronic Conditions</label>
            <input
              type="text"
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="e.g. Hypothyroidism, Hypertension, CKD"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">
            Skin Health, Hair/Scalp &amp; Oral Supplement Profile
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Skin Type</label>
              <select
                value={skinType}
                onChange={(e) => setSkinType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              >
                <option value="">Select Skin Type</option>
                <option value="Normal">Normal</option>
                <option value="Dry">Dry</option>
                <option value="Oily">Oily</option>
                <option value="Combination">Combination</option>
                <option value="Sensitive / Eczema-Prone">Sensitive / Eczema-Prone</option>
                <option value="Oily / Acne-Prone">Oily / Acne-Prone</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Skin Concerns</label>
              <input
                type="text"
                value={skinConcerns}
                onChange={(e) => setSkinConcerns(e.target.value)}
                placeholder="e.g. acne, pigmentation, dryness, sensitivity"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Hair &amp; Scalp Concerns</label>
              <input
                type="text"
                value={hairConcerns}
                onChange={(e) => setHairConcerns(e.target.value)}
                placeholder="e.g. hair fall, dandruff, frizz, oily scalp"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Current Supplements / Tablets</label>
              <input
                type="text"
                value={currentSupplements}
                onChange={(e) => setCurrentSupplements(e.target.value)}
                placeholder="e.g. Biotin 5000mcg, Iron 65mg, Vitamin D3, Omega-3"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-[#0D7A5F] hover:bg-[#0B664F] text-white text-xs font-bold flex items-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save Clinical Safety Profile
        </button>
      </form>

      <div className="clinical-card p-6 rounded-2xl space-y-4">
        <h3 className="font-bold text-sm text-[#0F2942] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600" /> Test Herb / Supplement Safety Interaction Checker
        </h3>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              placeholder="Enter any herb, formulation, or medicine (e.g. Ashwagandha, Guggul, Curcumin, Vitamin K2)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            />
          </div>
          <button
            type="button"
            onClick={handleTestGate}
            disabled={checkingGate}
            className="px-4 py-2 rounded-xl bg-[#0F2942] text-white text-xs font-bold"
          >
            {checkingGate ? "Checking..." : "Run Safety Gate"}
          </button>
        </div>
        {gateRes && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-2 ${
              gateRes.blocked
                ? "bg-red-50 border-red-300 text-red-950"
                : gateRes.overall_status === "CAUTION"
                ? "bg-amber-50 border-amber-300 text-amber-950"
                : "bg-emerald-50 border-emerald-300 text-emerald-950"
            }`}
          >
            <div className="font-extrabold">
              Status: {gateRes.overall_status} {gateRes.blocked ? "(BLOCKED BEFORE AI MODEL)" : ""}
            </div>
            {gateRes.alerts.length === 0 ? (
              <div>No deterministic contraindication rules matched for this substance against your profile.</div>
            ) : (
              gateRes.alerts.map((a, i) => (
                <div key={i} className="space-y-0.5">
                  <div className="font-bold">
                    [{a.severity}] {a.product_name} {a.rule_code ? `(${a.rule_code})` : ""}
                  </div>
                  <div>{a.reason}</div>
                  {a.alternative_suggestion && (
                    <div className="italic text-[#0D7A5F]">Safer Alternative: {a.alternative_suggestion}</div>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
