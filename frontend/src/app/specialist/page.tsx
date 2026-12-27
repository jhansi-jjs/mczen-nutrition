"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Leaf,
  Pill,
  Apple,
  Search,
  Sparkles,
  Plus,
  Loader2,
  CheckCircle2,
  ShieldAlert,
} from "lucide-react";
import api from "@/lib/api";
import {
  CarePlanQueueItem,
  FoodItem,
  PharmacyProduct,
  SafetyRule,
  SystemStatus,
  UserProfile,
  getPortalPathForRole,
} from "@/types/clinical";
import PortalNavbar, { PortalNavTab } from "@/components/PortalNavbar";
import ProductDetailModal from "@/components/ProductDetailModal";
import SkinHairProductCheckerPanel from "@/components/SkinHairProductCheckerPanel";

type SpecialistTab = "customizer" | "skin_hair" | "formulations" | "foods" | "rules";

export default function SpecialistPortalPage() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<SpecialistTab>("customizer");

  const [queue, setQueue] = useState<CarePlanQueueItem[]>([]);
  const [pharmacyItems, setPharmacyItems] = useState<PharmacyProduct[]>([]);
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [safetyRules, setSafetyRules] = useState<SafetyRule[]>([]);
  const [detailPharmacy, setDetailPharmacy] = useState<PharmacyProduct | null>(null);

  // Filters for 210+ Formulations
  const [formSearch, setFormSearch] = useState("");
  const [dosageFormFilter, setDosageFormFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");

  // Filters for 330+ Foods KB
  const [foodSearch, setFoodSearch] = useState("");
  const [prakritiFilter, setPrakritiFilter] = useState("");
  const [biomarkerFilter, setBiomarkerFilter] = useState("");
  const [glFilter, setGlFilter] = useState("");

  // Customizer state per plan
  const [seasonalMap, setSeasonalMap] = useState<Record<number, string>>({});
  const [specNoteMap, setSpecNoteMap] = useState<Record<number, string>>({});
  const [savingPlanId, setSavingPlanId] = useState<number | null>(null);

  // Add new formulation state
  const [newFormName, setNewFormName] = useState("");
  const [newFormDosageForm, setNewFormDosageForm] = useState("Churna");
  const [newFormIngredients, setNewFormIngredients] = useState("");
  const [newFormDosha, setNewFormDosha] = useState("Tridoshic");
  const [newFormWhy, setNewFormWhy] = useState("");
  const [addingForm, setAddingForm] = useState(false);

  const loadData = useCallback(async () => {
    const [qRes, phRes, fRes, rRes] = await Promise.all([
      api.get("/care-plans/queue"),
      api.get("/pharmacy-products?limit=300"),
      api.get("/foods?limit=400"),
      api.get("/clinical/safety-rules"),
    ]);
    setQueue(qRes.data || []);
    setPharmacyItems(phRes.data || []);
    setFoods(fRes.data || []);
    setSafetyRules(rRes.data || []);
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      router.replace("/login");
      return;
    }
    api
      .get("/auth/me")
      .then((res) => {
        const u: UserProfile = res.data;
        if (u.role !== "SPECIALIST" && u.role !== "NUTRITIONIST") {
          router.replace(getPortalPathForRole(u.role));
          return;
        }
        setUserProfile(u);
        setAuthChecking(false);
        loadData();
      })
      .catch(() => {
        localStorage.removeItem("token");
        router.replace("/login");
      });
    api.get("/system/status").then((r) => setSystemStatus(r.data)).catch(() => {});
  }, [router, loadData]);

  const handleCustomizePlan = async (planId: number) => {
    setSavingPlanId(planId);
    try {
      await api.patch(`/care-plans/${planId}/specialist-customize`, {
        seasonal_regimen: seasonalMap[planId],
        specialist_notes: specNoteMap[planId],
      });
      await loadData();
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleAddFormulation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFormName.trim() || !newFormIngredients.trim()) return;
    setAddingForm(true);
    try {
      await api.post("/pharmacy-products", {
        name: newFormName,
        dosage_form: newFormDosageForm,
        ayurvedic_classification: "Classical Ayurveda",
        dosha_effect: newFormDosha,
        active_ingredients: newFormIngredients,
        why_to_use: newFormWhy || "Specialist-added Ayurvedic / clinical formulation",
        source_database: "McZEN Specialist Formulary",
      });
      setNewFormName("");
      setNewFormIngredients("");
      setNewFormWhy("");
      await loadData();
    } finally {
      setAddingForm(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center text-[#0F2942] font-bold text-sm gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D7A5F]" /> Loading Specialist Portal...
      </div>
    );
  }

  const filteredForms = pharmacyItems.filter((pp) => {
    const q = formSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      pp.name.toLowerCase().includes(q) ||
      (pp.active_ingredients || "").toLowerCase().includes(q) ||
      (pp.target_biomarkers || "").toLowerCase().includes(q) ||
      (pp.dosha_effect || "").toLowerCase().includes(q);
    const matchForm = !dosageFormFilter || (pp.dosage_form || "").toLowerCase().includes(dosageFormFilter.toLowerCase());
    const matchCls = !classFilter || (pp.ayurvedic_classification || "").toLowerCase().includes(classFilter.toLowerCase());
    return matchQ && matchForm && matchCls;
  });

  const filteredFoods = foods.filter((f) => {
    const q = foodSearch.trim().toLowerCase();
    const matchQ =
      !q ||
      f.name.toLowerCase().includes(q) ||
      (f.target_biomarkers || "").toLowerCase().includes(q) ||
      (f.food_group || "").toLowerCase().includes(q);
    const pLow = prakritiFilter.toLowerCase();
    const matchPrakriti =
      !pLow ||
      (pLow === "vata" && (f.vata_effect || "").toLowerCase().includes("pacif")) ||
      (pLow === "pitta" && (f.pitta_effect || "").toLowerCase().includes("pacif")) ||
      (pLow === "kapha" && (f.kapha_effect || "").toLowerCase().includes("pacif")) ||
      (f.prakriti_suitability || "").toLowerCase().includes(pLow);
    const matchBio =
      !biomarkerFilter ||
      (f.target_biomarkers || "").toLowerCase().includes(biomarkerFilter.toLowerCase()) ||
      (biomarkerFilter === "iron" && (f.iron_mg || 0) >= 2) ||
      (biomarkerFilter === "calcium" && (f.calcium_mg || 0) >= 100) ||
      (biomarkerFilter === "vitamin d" && (f.vitamin_d_mcg || 0) >= 2) ||
      (biomarkerFilter === "b12" && (f.vitamin_b12_mcg || 0) >= 1);
    const matchGl = !glFilter || (f.glycemic_load || "").toLowerCase().includes(glFilter.toLowerCase());
    return matchQ && matchPrakriti && matchBio && matchGl;
  });

  const tabs: PortalNavTab[] = [
    { id: "customizer", label: `Prakriti & Seasonal Schedules (${queue.length})`, icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: "skin_hair", label: "Skin, Hair & Derm Brands", icon: <Leaf className="w-3.5 h-3.5" /> },
    { id: "formulations", label: `Formulations & Herbs (${pharmacyItems.length})`, icon: <Pill className="w-3.5 h-3.5" /> },
    { id: "foods", label: `Foods & Biomarker KB (${foods.length})`, icon: <Apple className="w-3.5 h-3.5" /> },
    { id: "rules", label: `Safety Rules (${safetyRules.length})`, icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900">
      <PortalNavbar
        portalTitle="Ayurvedic & Nutrition Specialist Portal"
        portalSubtitle="Prakriti Dietary Mapping, Seasonal Ritu Schedules, 210+ Formulations & 330+ IFCT/USDA Foods"
        userProfile={userProfile}
        systemStatus={systemStatus}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as SpecialistTab)}
        onLogout={handleLogout}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {activeTab === "customizer" && (
          <div className="space-y-4">
            <h2 className="text-lg font-extrabold text-[#0F2942]">
              Patient Prakriti &amp; Seasonal Care Plan Tailoring
            </h2>
            {queue.map(({ plan, patient, safety_risks }) => (
              <div key={plan.id} className="clinical-card p-5 rounded-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-sm text-[#0F2942]">
                      {patient.full_name} — {plan.title}
                    </div>
                    <div className="text-xs text-slate-600">
                      Dosha: <strong>{patient.dosha || "Unassessed"}</strong> • Meds:{" "}
                      {patient.current_medications || "None"} • Allergies: {patient.allergies || "None"}
                      {patient.skin_type ? ` • Skin: ${patient.skin_type}` : ""}
                      {patient.hair_scalp_concerns ? ` • Hair: ${patient.hair_scalp_concerns}` : ""}
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-xs font-bold">{plan.status}</span>
                </div>

                {safety_risks.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                    <strong>Active Guardrails:</strong>{" "}
                    {safety_risks.map((s) => `${s.rule_code} (${s.severity})`).join(", ")}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-[#0F2942] mb-1">Seasonal / Ritu &amp; Dosha Meal Schedule</label>
                    <textarea
                      rows={2}
                      defaultValue={plan.seasonal_regimen || ""}
                      onChange={(e) => setSeasonalMap((prev) => ({ ...prev, [plan.id]: e.target.value }))}
                      placeholder="e.g. Vasanta Kapha-light meals, warm jeera water, early 7 PM dinner..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#0F2942] mb-1">Specialist Herb-Diet Notes for MD Sign-Off</label>
                    <textarea
                      rows={2}
                      defaultValue={plan.specialist_notes || ""}
                      onChange={(e) => setSpecNoteMap((prev) => ({ ...prev, [plan.id]: e.target.value }))}
                      placeholder="e.g. Adjusted Ashwagandha to Brahmi-Chamomile tea due to thyroid/pregnancy screen..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>
                <button
                  disabled={savingPlanId === plan.id}
                  onClick={() => handleCustomizePlan(plan.id)}
                  className="px-4 py-2 rounded-xl bg-[#0D7A5F] hover:bg-[#0B664F] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {savingPlanId === plan.id ? "Saving..." : "Save Specialist Customization -> Ready for Doctor Review"}
                </button>
                {plan.skin_hair_routine && plan.skin_hair_routine.length > 0 && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div className="font-bold text-[#0F2942] mb-1">Curated Topical &amp; Oral Routine ({plan.skin_hair_routine.length} steps):</div>
                    <div className="flex flex-wrap gap-2">
                      {plan.skin_hair_routine.map((sr, i) => (
                        <span key={i} className="px-2 py-1 rounded-lg bg-white border border-slate-200">
                          <strong>{sr.slot}:</strong> {sr.brand} {sr.product_name} ({sr.safety_status})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === "skin_hair" && (
          <SkinHairProductCheckerPanel
            title="Specialist Dermocosmetics, Haircare, Pharmacy Brands & Oral Supplements Catalog"
          />
        )}

        {activeTab === "formulations" && (
          <div className="space-y-5">
            <form onSubmit={handleAddFormulation} className="clinical-card p-5 rounded-2xl space-y-3">
              <div className="font-bold text-sm text-[#0F2942] flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#0D7A5F]" /> Add Formulation to Knowledge Base
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <input
                  required
                  placeholder="Formulation Name"
                  value={newFormName}
                  onChange={(e) => setNewFormName(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
                <select
                  value={newFormDosageForm}
                  onChange={(e) => setNewFormDosageForm(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {["Churna", "Vati", "Rasayana", "Kashayam", "Taila", "Ghrita", "Capsule", "Tablet"].map((df) => (
                    <option key={df} value={df}>{df}</option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Active Herbs / Ingredients"
                  value={newFormIngredients}
                  onChange={(e) => setNewFormIngredients(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
                <input
                  placeholder="Dosha Effect (e.g. Pacifies Vata-Kapha)"
                  value={newFormDosha}
                  onChange={(e) => setNewFormDosha(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <div className="flex gap-2">
                <input
                  placeholder="Clinical indication / why to use..."
                  value={newFormWhy}
                  onChange={(e) => setNewFormWhy(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                />
                <button
                  type="submit"
                  disabled={addingForm}
                  className="px-4 py-2 rounded-xl bg-[#0D7A5F] text-white text-xs font-bold"
                >
                  {addingForm ? "Adding..." : "Add & Embed"}
                </button>
              </div>
            </form>

            <div className="clinical-card p-5 rounded-2xl space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div className="relative sm:col-span-2">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    placeholder="Search 210+ formulations by herb, biomarker, or Dosha..."
                    value={formSearch}
                    onChange={(e) => setFormSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
                <select
                  value={dosageFormFilter}
                  onChange={(e) => setDosageFormFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">All Dosage Forms</option>
                  {["Churna", "Vati", "Rasayana", "Kashayam", "Taila", "Ghrita", "Capsule", "Tablet"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">All Classifications</option>
                  <option value="Classical Ayurveda">Classical Ayurveda</option>
                  <option value="Nutraceutical">Nutraceutical / DSLD</option>
                  <option value="Rx Pharmaceutical">Rx Pharmaceutical</option>
                </select>
              </div>
              <div className="text-xs font-bold text-slate-600">
                Showing {filteredForms.length} of {pharmacyItems.length} catalog entries
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredForms.map((pp) => (
                  <button
                    key={pp.id}
                    onClick={() => setDetailPharmacy(pp)}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-[#0D7A5F] text-left space-y-1.5"
                  >
                    <div className="flex justify-between gap-2 items-start">
                      <span className="font-bold text-xs text-[#0F2942]">{pp.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold shrink-0">
                        {pp.dosage_form || "Form"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 line-clamp-1">{pp.dosha_effect}</div>
                    <div className="text-[11px] text-slate-700 line-clamp-2">{pp.why_to_use || pp.description}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === "foods" && (
          <div className="clinical-card p-5 rounded-2xl space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  placeholder="Search 330+ foods or nutrients..."
                  value={foodSearch}
                  onChange={(e) => setFoodSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>
              <select
                value={prakritiFilter}
                onChange={(e) => setPrakritiFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="">All Prakriti / Doshas</option>
                <option value="Vata">Pacifies Vata</option>
                <option value="Pitta">Pacifies Pitta</option>
                <option value="Kapha">Pacifies Kapha</option>
              </select>
              <select
                value={biomarkerFilter}
                onChange={(e) => setBiomarkerFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="">All Target Biomarkers</option>
                <option value="HbA1c">HbA1c / Glucose</option>
                <option value="LDL">LDL / Heart</option>
                <option value="iron">Iron / Anemia</option>
                <option value="calcium">Calcium / Bone</option>
                <option value="vitamin d">Vitamin D3</option>
                <option value="b12">Vitamin B12</option>
              </select>
              <select
                value={glFilter}
                onChange={(e) => setGlFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
              >
                <option value="">All Glycemic Loads</option>
                <option value="Low">Low GL</option>
                <option value="Medium">Medium GL</option>
              </select>
            </div>
            <div className="text-xs font-bold text-slate-600">
              Showing {filteredFoods.length} of {foods.length} IFCT/USDA foods
            </div>
            <div className="overflow-x-auto max-h-[560px]">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-800 font-bold sticky top-0">
                  <tr>
                    <th className="p-2.5">Food</th>
                    <th className="p-2.5">Group</th>
                    <th className="p-2.5">Kcal / P / Fib</th>
                    <th className="p-2.5">Fe / Ca / D / B12</th>
                    <th className="p-2.5">GI (GL)</th>
                    <th className="p-2.5">Prakriti (V / P / K)</th>
                    <th className="p-2.5">Target Biomarkers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredFoods.slice(0, 120).map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50">
                      <td className="p-2.5 font-bold text-[#0F2942]">{f.name}</td>
                      <td className="p-2.5 text-slate-600">{f.food_group}</td>
                      <td className="p-2.5">{f.calories_kcal} kcal • {f.protein_g}g P • {f.fiber_g}g F</td>
                      <td className="p-2.5">
                        Fe {f.iron_mg}mg • Ca {f.calcium_mg}mg • D {f.vitamin_d_mcg}mcg • B12 {f.vitamin_b12_mcg}mcg
                      </td>
                      <td className="p-2.5">{f.glycemic_index} ({f.glycemic_load})</td>
                      <td className="p-2.5">{f.prakriti_suitability}</td>
                      <td className="p-2.5 text-[#0D7A5F] font-semibold">{f.target_biomarkers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "rules" && (
          <div className="clinical-card p-5 rounded-2xl space-y-3">
            <h3 className="font-extrabold text-base text-[#0F2942]">
              Relational Deterministic Safety &amp; Contraindication Rules ({safetyRules.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {safetyRules.map((r) => (
                <div key={r.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-extrabold text-[#0F2942]">{r.rule_code}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                        r.severity === "CONTRAINDICATED" ? "bg-red-100 text-red-900" : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {r.severity}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500">{r.rule_category} • Trigger: {r.trigger_keyword}</div>
                  <div className="text-slate-800">{r.clinical_rationale}</div>
                  {r.alternative_suggestion && (
                    <div className="text-[#0D7A5F] italic">Alternative: {r.alternative_suggestion}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <ProductDetailModal
        pharmacyItem={detailPharmacy}
        onClose={() => setDetailPharmacy(null)}
      />
    </div>
  );
}
