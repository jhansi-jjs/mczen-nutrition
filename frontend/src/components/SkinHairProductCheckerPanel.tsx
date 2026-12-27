"use client";

import React, { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";
import {
  SafetyGateResponse,
  SkinHairSupplementItem,
} from "@/types/clinical";
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Layers,
  Loader2,
  Pill,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

interface SkinHairProductCheckerPanelProps {
  patientId?: number | null;
  title?: string;
  compact?: boolean;
}

const QUICK_ACTIVES = [
  "Niacinamide",
  "Azelaic Acid",
  "Retinol",
  "Salicylic Acid",
  "Glycolic Acid",
  "Ketoconazole",
  "Minoxidil",
  "Biotin",
  "Iron",
  "Vitamin D3",
  "Ceramides",
];

export default function SkinHairProductCheckerPanel({
  patientId,
  title = "Skin, Hair, Pharmacy Dermocosmetics & Oral Supplements Checker",
  compact = false,
}: SkinHairProductCheckerPanelProps) {
  const [items, setItems] = useState<SkinHairSupplementItem[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("");
  const [selectedBrand, setSelectedBrand] = useState<string>("");
  const [pharmacyOnly, setPharmacyOnly] = useState<string>("all");
  const [activeFilter, setActiveFilter] = useState<string>("");

  // Routine layering & stack checker state
  const [selectedItems, setSelectedItems] = useState<SkinHairSupplementItem[]>([]);
  const [customStackText, setCustomStackText] = useState("");
  const [checkingSafety, setCheckingSafety] = useState(false);
  const [checkResult, setCheckResult] = useState<SafetyGateResponse | null>(null);
  const [checkError, setCheckError] = useState("");

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const params: Record<string, string | number | boolean> = { limit: 350 };
      if (search.trim()) params.search = search.trim();
      if (category) params.category = category;
      if (selectedBrand) params.brand = selectedBrand;
      if (pharmacyOnly === "pharmacy") params.is_pharmacy_grade = true;
      if (pharmacyOnly === "everyday") params.is_pharmacy_grade = false;
      if (activeFilter.trim()) params.active_ingredient = activeFilter.trim();
      if (patientId) params.patient_id = patientId;

      const [res, brandRes] = await Promise.all([
        api.get("/skin-hair-supplements", { params }),
        api.get("/skin-hair-supplements/brands", {
          params: category ? { category } : {},
        }),
      ]);
      setItems(Array.isArray(res.data) ? res.data : []);
      setBrands(Array.isArray(brandRes.data) ? brandRes.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [search, category, selectedBrand, pharmacyOnly, activeFilter, patientId]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchCatalog();
    }, 220);
    return () => clearTimeout(t);
  }, [fetchCatalog]);

  const toggleSelectItem = (item: SkinHairSupplementItem) => {
    setCheckResult(null);
    setSelectedItems((prev) =>
      prev.some((x) => x.id === item.id)
        ? prev.filter((x) => x.id !== item.id)
        : [...prev, item]
    );
  };

  const runLayeringCheck = async () => {
    if (selectedItems.length === 0 && !customStackText.trim()) return;
    setCheckingSafety(true);
    setCheckError("");
    try {
      const res = await api.post("/skin-hair-supplements/safety-check", {
        patient_id: patientId ?? undefined,
        product_ids: selectedItems.map((i) => i.id),
        query_text: customStackText.trim() || undefined,
      });
      setCheckResult(res.data);
    } catch {
      setCheckError("Unable to complete deterministic safety screening right now.");
    } finally {
      setCheckingSafety(false);
    }
  };

  const badgeClass = (sev?: string | null) => {
    const s = (sev || "SAFE").toUpperCase();
    if (s === "CONTRAINDICATED") {
      return "bg-rose-50 text-rose-800 border-rose-300";
    }
    if (s === "CAUTION") {
      return "bg-amber-50 text-amber-800 border-amber-300";
    }
    return "bg-emerald-50 text-emerald-800 border-emerald-300";
  };

  return (
    <div className="space-y-6">
      {/* Deterministic Layering & Nutrient Stack Safety Checker */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-700" />
              {title}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Zero-pricing clinical database screening pregnancy/lactation actives, pediatric age rules,
              Levothyroxine/Biotin interactions, Ferritin/D3/B12 labs, and AHA/BHA + Retinol layering conflicts.
            </p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
            {items.length} products shown
          </span>
        </div>

        <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              Multi-Product Routine &amp; Tablet Layering Checker
            </span>
            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedItems([]);
                  setCheckResult(null);
                }}
                className="text-xs font-semibold text-slate-500 hover:text-rose-600"
              >
                Clear selected ({selectedItems.length})
              </button>
            )}
          </div>

          {selectedItems.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedItems.map((it) => (
                <span
                  key={it.id}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-white border border-slate-300 text-slate-800"
                >
                  {it.brand} — {it.product_name}
                  <button
                    type="button"
                    onClick={() => toggleSelectItem(it)}
                    aria-label={`Remove ${it.product_name}`}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customStackText}
              onChange={(e) => setCustomStackText(e.target.value)}
              placeholder="Or type actives/tablets to test (e.g. Retinol + Glycolic Acid toner, Minoxidil, Biotin 5000mcg)..."
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="button"
              disabled={checkingSafety || (selectedItems.length === 0 && !customStackText.trim())}
              onClick={runLayeringCheck}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
            >
              {checkingSafety ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FlaskConical className="w-3.5 h-3.5" />}
              Run Pre-LLM Safety Check
            </button>
          </div>

          {checkError && <p className="text-xs font-semibold text-rose-700">{checkError}</p>}

          {checkResult && (
            <div
              className={`rounded-xl border p-3.5 space-y-2 ${
                checkResult.overall_status === "CONTRAINDICATED"
                  ? "bg-rose-50 border-rose-300 text-rose-950"
                  : checkResult.overall_status === "CAUTION"
                  ? "bg-amber-50 border-amber-300 text-amber-950"
                  : "bg-emerald-50 border-emerald-300 text-emerald-950"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  {checkResult.overall_status === "CONTRAINDICATED" ? (
                    <ShieldAlert className="w-4 h-4 text-rose-700" />
                  ) : checkResult.overall_status === "CAUTION" ? (
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  )}
                  Overall Safety Status: {checkResult.overall_status}
                </span>
                {checkResult.blocked && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-700 text-white">
                    BLOCKED BY SAFETY GATE
                  </span>
                )}
              </div>
              <div className="space-y-1.5">
                {checkResult.alerts.map((al, i) => (
                  <div key={i} className="bg-white/80 rounded-lg border border-black/10 p-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2 font-bold">
                      <span>{al.product_name}</span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] ${badgeClass(al.severity)}`}>
                        {al.severity}
                      </span>
                      {al.rule_code && (
                        <span className="text-[10px] font-mono text-slate-500">{al.rule_code}</span>
                      )}
                    </div>
                    <p className="mt-1 text-slate-800">{al.reason}</p>
                    {al.alternative_suggestion && (
                      <p className="mt-1 text-emerald-800 font-semibold">
                        Safer Alternative: {al.alternative_suggestion}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search brand, product, active (Cetaphil, Retinol, Biotin, Minimalist)..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setSelectedBrand("");
            }}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="">All Categories (Skin, Hair, Supplements)</option>
            <option value="skin">Skincare &amp; Dermocosmetics</option>
            <option value="hair">Haircare &amp; Scalp Solutions</option>
            <option value="supplement">Oral Supplements (Tabs / Caps / Gummies)</option>
          </select>
          <select
            value={selectedBrand}
            onChange={(e) => setSelectedBrand(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="">All Brands ({brands.length})</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_ACTIVES.map((act) => {
              const active = activeFilter.toLowerCase() === act.toLowerCase();
              return (
                <button
                  key={act}
                  type="button"
                  onClick={() => setActiveFilter(active ? "" : act)}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition ${
                    active
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {act}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(["all", "pharmacy", "everyday"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setPharmacyOnly(g)}
                className={`px-2.5 py-1 rounded-lg font-bold border ${
                  pharmacyOnly === g
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {g === "all" ? "All Grades" : g === "pharmacy" ? "Pharmacy / Derm" : "Everyday Care"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Product Cards Grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-700" />
          Loading Dermocosmetics, Haircare &amp; Oral Supplements catalog...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          No products matched the current filters. Try clearing active ingredient or brand filters.
        </div>
      ) : (
        <div className={`grid grid-cols-1 ${compact ? "md:grid-cols-2" : "md:grid-cols-2 xl:grid-cols-3"} gap-4`}>
          {items.map((item) => {
            const isPicked = selectedItems.some((x) => x.id === item.id);
            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border p-4 shadow-sm flex flex-col justify-between gap-3 transition ${
                  isPicked ? "border-emerald-600 ring-2 ring-emerald-200" : "border-slate-200"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                          {item.brand}
                        </span>
                        {item.is_pharmacy_grade && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200">
                            Pharmacy / Derm
                          </span>
                        )}
                        <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-50 text-slate-600 border border-slate-200">
                          {item.sub_category || item.category}
                        </span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                        {item.product_name}
                      </h3>
                    </div>

                    {item.safety_status && (
                      <span
                        className={`shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${badgeClass(
                          item.safety_status
                        )}`}
                      >
                        {item.safety_status}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {item.key_active_ingredients.map((act, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-50/70 text-emerald-900 border border-emerald-200/80"
                      >
                        {act}
                      </span>
                    ))}
                  </div>

                  <div className="text-xs text-slate-600 space-y-1">
                    {item.suitable_for && (
                      <p>
                        <strong className="text-slate-800">Suitable For:</strong> {item.suitable_for}
                      </p>
                    )}
                    <p>
                      <strong className="text-slate-800">Form &amp; Timing:</strong>{" "}
                      {item.form_factor || "Standard"} • {item.usage_timing || "As directed"}
                    </p>
                    {(item.safety_reason || item.safety_notes) && (
                      <p
                        className={`text-[11px] p-2 rounded-lg border ${
                          item.safety_status === "CONTRAINDICATED"
                            ? "bg-rose-50 border-rose-200 text-rose-800"
                            : item.safety_status === "CAUTION"
                            ? "bg-amber-50 border-amber-200 text-amber-900"
                            : "bg-slate-50 border-slate-200 text-slate-600"
                        }`}
                      >
                        {item.safety_reason || item.safety_notes}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleSelectItem(item)}
                  className={`w-full py-2 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition ${
                    isPicked
                      ? "bg-emerald-700 text-white border-emerald-700"
                      : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {item.category === "supplement" ? (
                    <Pill className="w-3.5 h-3.5" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {isPicked ? "Selected for Layering Check" : "Add to Layering / Stack Check"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
