"use client";

import { useState } from "react";
import { Leaf, Pill, Search, ChevronRight } from "lucide-react";
import { PharmacyProduct, Product } from "@/types/clinical";

interface Props {
  products: Product[];
  pharmacyProducts: PharmacyProduct[];
  onSelectProduct: (p: Product) => void;
  onSelectPharmacy: (pp: PharmacyProduct) => void;
}

export default function CatalogAndPharmacyPanel({
  products,
  pharmacyProducts,
  onSelectProduct,
  onSelectPharmacy,
}: Props) {
  const [subTab, setSubTab] = useState<"company" | "pharmacy">("company");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();

  const filteredProducts = products.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.category || "").toLowerCase().includes(q) ||
      (p.ingredients || "").toLowerCase().includes(q) ||
      (p.benefits || "").toLowerCase().includes(q) ||
      (p.health_tags || "").toLowerCase().includes(q)
  );

  const filteredPharmacy = pharmacyProducts.filter(
    (pp) =>
      !q ||
      pp.name.toLowerCase().includes(q) ||
      (pp.generic_name || "").toLowerCase().includes(q) ||
      (pp.active_ingredients || "").toLowerCase().includes(q) ||
      (pp.why_to_use || "").toLowerCase().includes(q) ||
      (pp.health_tags || "").toLowerCase().includes(q)
  );

  return (
    <div className="space-y-5">
      <div className="clinical-card p-5 rounded-2xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-slate-900 text-base">
              Company Formulations &amp; Pharmacy Knowledge Databases
            </h2>
            <p className="text-xs text-slate-600">
              Company catalog + integrated U.S. FDA openFDA &amp; NIH DSLD pharmacy databases. Click any card for full ingredients &amp; regimen.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setSubTab("company")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                subTab === "company"
                  ? "bg-[#0D7A5F] text-white"
                  : "bg-slate-100 text-slate-700 border border-slate-300"
              }`}
            >
              <Leaf className="w-3.5 h-3.5" /> Company ({products.length})
            </button>
            <button
              onClick={() => setSubTab("pharmacy")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                subTab === "pharmacy"
                  ? "bg-[#0F2942] text-white"
                  : "bg-slate-100 text-slate-700 border border-slate-300"
              }`}
            >
              <Pill className="w-3.5 h-3.5" /> Pharmacy DB ({pharmacyProducts.length})
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by ingredient, condition, medicine name, or tag..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
          />
        </div>
      </div>

      {subTab === "company" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProducts.map((p) => (
            <button
              key={p.id}
              onClick={() => onSelectProduct(p)}
              className="clinical-card p-4 rounded-2xl text-left hover:border-[#0D7A5F] transition-all space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-[#0F2942]">{p.name}</h3>
                  <span className="text-[11px] font-semibold text-slate-500">{p.form} • {p.pack_size}</span>
                </div>
                {p.category && (
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-bold shrink-0">
                    {p.category}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700 line-clamp-2">{p.description || p.benefits}</p>
              <div className="text-[11px] font-bold text-[#0D7A5F] flex items-center gap-1">
                View Description, Ingredients &amp; Why to Use <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPharmacy.map((pp) => (
            <button
              key={pp.id}
              onClick={() => onSelectPharmacy(pp)}
              className="clinical-card p-4 rounded-2xl text-left hover:border-[#0F2942] transition-all space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-[#0F2942]">{pp.name}</h3>
                  <span className="text-[11px] font-semibold text-slate-500">{pp.drug_class}</span>
                </div>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-md font-bold shrink-0 ${
                    pp.prescription_required
                      ? "bg-red-100 text-red-900"
                      : "bg-blue-100 text-blue-900"
                  }`}
                >
                  {pp.prescription_required ? "Rx Required" : "OTC"}
                </span>
              </div>
              {pp.source_database && (
                <div className="text-[10px] font-bold text-[#0D7A5F] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md inline-block">
                  Source: {pp.source_database}
                </div>
              )}
              <p className="text-xs text-slate-700 line-clamp-2">{pp.why_to_use || pp.description}</p>
              <div className="text-[11px] font-bold text-[#0F2942] flex items-center gap-1">
                View Active Ingredients &amp; Regimen <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
