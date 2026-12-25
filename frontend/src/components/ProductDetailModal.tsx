"use client";

import { X, Leaf, Pill, FlaskConical, CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import { PharmacyProduct, Product } from "@/types/clinical";

interface Props {
  product?: Product | null;
  pharmacyItem?: PharmacyProduct | null;
  onClose: () => void;
}

export default function ProductDetailModal({ product, pharmacyItem, onClose }: Props) {
  if (!product && !pharmacyItem) return null;

  const isPharmacy = Boolean(pharmacyItem);
  const title = product?.name || pharmacyItem?.name || "";
  const category = product?.category || pharmacyItem?.category || pharmacyItem?.drug_class || "";
  const description = product?.description || pharmacyItem?.description || "";
  const ingredientsText = product?.ingredients || pharmacyItem?.active_ingredients || "";
  const whyToUse = product?.why_to_use || product?.benefits || pharmacyItem?.why_to_use || "";
  const regimen = product?.usage || product?.dosage || pharmacyItem?.typical_regimen || "";
  const warnings = product?.warnings || product?.side_effects || pharmacyItem?.warnings || "";
  const tags = (product?.health_tags || pharmacyItem?.health_tags || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const ingredientsList = ingredientsText
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col border border-slate-300 shadow-2xl overflow-hidden text-slate-900">
        <div className="px-5 py-4 bg-[#0F2942] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isPharmacy ? "bg-blue-600" : "bg-[#0D7A5F]"}`}>
              {isPharmacy ? <Pill className="w-5 h-5 text-white" /> : <Leaf className="w-5 h-5 text-white" />}
            </div>
            <div>
              <h2 className="font-extrabold text-base sm:text-lg">{title}</h2>
              <p className="text-xs text-slate-300">
                {isPharmacy ? pharmacyItem?.drug_class : `${product?.brand_line || "McZEN"} • ${product?.form || ""} ${product?.pack_size || ""}`}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {category && (
              <span className="text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 font-bold">
                {category}
              </span>
            )}
            {isPharmacy && (
              <span
                className={`text-xs px-3 py-1 rounded-full font-bold ${
                  pharmacyItem?.prescription_required
                    ? "bg-red-100 text-red-900 border border-red-300"
                    : "bg-blue-100 text-blue-900 border border-blue-300"
                }`}
              >
                {pharmacyItem?.prescription_required
                  ? "Prescription Required (Consult Doctor)"
                  : "Pharmacy OTC Supplement / Medicine"}
              </span>
            )}
            {isPharmacy && pharmacyItem?.source_database && (
              <span className="text-xs px-3 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-300 font-semibold">
                {pharmacyItem.source_database}
              </span>
            )}
          </div>

          {description && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">Description</div>
              <p className="text-sm text-slate-800 leading-relaxed">{description}</p>
            </div>
          )}

          {whyToUse && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#0D7A5F] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Why You Should Use This
              </div>
              <p className="text-sm text-slate-800 leading-relaxed">{whyToUse}</p>
            </div>
          )}

          {ingredientsList.length > 0 && (
            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942] flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4 text-[#0D7A5F]" /> Ingredients &amp; Composition ({ingredientsList.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ingredientsList.map((ing, i) => (
                  <span key={i} className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 font-medium">
                    {ing}
                  </span>
                ))}
              </div>
            </div>
          )}

          {regimen && (
            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Recommended Regimen / Dosage
              </div>
              <p className="text-sm text-slate-800">{regimen}</p>
            </div>
          )}

          {warnings && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-1">
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Clinical Warnings &amp; Precautions
              </div>
              <p className="text-xs text-amber-950 leading-relaxed">{warnings}</p>
            </div>
          )}

          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {tags.map((t) => (
                <span key={t} className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold capitalize">
                  #{t.replace(/_/g, " ")}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
