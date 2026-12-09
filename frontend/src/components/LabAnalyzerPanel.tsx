"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Microscope,
  Upload,
  Camera,
  Plus,
  Trash2,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Stethoscope,
  Home,
  Pill,
  ShoppingBag,
  ShieldAlert,
  Dumbbell,
  Clock,
} from "lucide-react";
import api from "@/lib/api";
import { BiomarkerItem, LabReport } from "@/types/clinical";

interface Props {
  targetPatientId?: number | null;
}

export default function LabAnalyzerPanel({ targetPatientId }: Props) {
  const [reports, setReports] = useState<LabReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [reportTitle, setReportTitle] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  // Start with a blank row — zero synthetic/pre-filled fake numbers
  const [biomarkers, setBiomarkers] = useState<BiomarkerItem[]>([
    { name: "", value: "", unit: "", status: "NORMAL" },
  ]);

  const fetchLabs = useCallback(async () => {
    setLoading(true);
    try {
      const url = targetPatientId ? `/labs?patient_id=${targetPatientId}` : "/labs";
      const res = await api.get(url);
      setReports(res.data || []);
    } catch {
      setError("Failed to fetch lab history.");
    } finally {
      setLoading(false);
    }
  }, [targetPatientId]);

  useEffect(() => {
    fetchLabs();
  }, [fetchLabs]);

  const handleAnalyzePanel = async (e: React.FormEvent) => {
    e.preventDefault();
    const validMarkers = biomarkers.filter((b) => b.name.trim() && b.value.trim());
    if (validMarkers.length === 0 && !clinicalNotes.trim()) {
      setError("Enter at least one real biomarker value or paste report findings, or scan/upload a report above.");
      return;
    }

    setAnalyzing(true);
    setError("");
    try {
      const res = await api.post("/labs/analyze-panel", {
        patient_id: targetPatientId || undefined,
        report_title: reportTitle.trim() || "Clinical Lab / Screening Report",
        biomarkers: validMarkers,
        notes: clinicalNotes.trim() || undefined,
      });
      setReports((prev) => [res.data, ...prev]);
      setReportTitle("");
      setClinicalNotes("");
      setBiomarkers([{ name: "", value: "", unit: "", status: "NORMAL" }]);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Lab analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnalyzing(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      if (targetPatientId) formData.append("patient_id", String(targetPatientId));
      const res = await api.post("/labs/analyze", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setReports((prev) => [res.data, ...prev]);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "OCR extraction failed. Ensure image/PDF text is legible.");
    } finally {
      setAnalyzing(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-6">
      {/* Scanner & Upload Card */}
      <div className="clinical-card p-5 sm:p-6 rounded-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F2942] text-white flex items-center justify-center shrink-0">
              <Microscope className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 text-base">
                Real-Time Lab & Early-Screening OCR Analyzer
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Scan physical reports via phone camera or upload PDF/image (Blood panels, Thyroid, HbA1c, CA-125, PSA, CEA, Biopsy/BI-RADS).
              </p>
            </div>
          </div>
        </div>

        {/* Mobile Camera + File Upload Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="cursor-pointer px-4 py-3.5 rounded-xl bg-[#0D7A5F] hover:bg-[#0B664F] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors">
            {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
            Scan Report with Phone Camera
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileUpload}
              className="hidden"
              disabled={analyzing}
            />
          </label>

          <label className="cursor-pointer px-4 py-3.5 rounded-xl bg-[#0F2942] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-colors">
            {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload Report (PNG / JPG / PDF)
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.pdf"
              onChange={handleFileUpload}
              className="hidden"
              disabled={analyzing}
            />
          </label>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Manual Biomarker & Pathology Impression Form */}
        <form onSubmit={handleAnalyzePanel} className="space-y-3 pt-4 border-t border-slate-200">
          <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
            Or Enter Actual Report Values Manually
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="flex-1 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
              placeholder="Report Title (e.g., CBC + CA-125 / Metabolic Panel)"
            />
            <button
              type="button"
              onClick={() => setBiomarkers((prev) => [...prev, { name: "", value: "", unit: "", status: "NORMAL" }])}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" /> Add Marker
            </button>
          </div>

          <div className="space-y-2">
            {biomarkers.map((bm, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Marker (e.g. Vitamin D3, PSA, CA-125)"
                  value={bm.name}
                  onChange={(e) => {
                    const copy = [...biomarkers];
                    copy[idx] = { ...copy[idx], name: e.target.value };
                    setBiomarkers(copy);
                  }}
                  className="col-span-5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
                />
                <input
                  type="text"
                  placeholder="Value"
                  value={bm.value}
                  onChange={(e) => {
                    const copy = [...biomarkers];
                    copy[idx] = { ...copy[idx], value: e.target.value };
                    setBiomarkers(copy);
                  }}
                  className="col-span-3 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
                />
                <input
                  type="text"
                  placeholder="Unit"
                  value={bm.unit || ""}
                  onChange={(e) => {
                    const copy = [...biomarkers];
                    copy[idx] = { ...copy[idx], unit: e.target.value };
                    setBiomarkers(copy);
                  }}
                  className="col-span-3 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setBiomarkers((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 p-2 text-slate-500 hover:text-red-600 flex justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <textarea
            rows={2}
            value={clinicalNotes}
            onChange={(e) => setClinicalNotes(e.target.value)}
            placeholder="Optional: paste radiology/pathology/cytology impression text (e.g., BI-RADS score, ultrasound nodule note, biopsy text)..."
            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm"
          />

          <button
            type="submit"
            disabled={analyzing}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#0D7A5F] hover:bg-[#0B664F] text-white text-xs sm:text-sm font-bold disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
            Run Screening Triage & Support Analysis
          </button>
        </form>
      </div>

      {/* Analyzed Reports List */}
      <div className="space-y-4">
        <h3 className="font-bold text-sm text-slate-800">Analyzed Lab & Screening Reports ({reports.length})</h3>
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="clinical-card p-6 rounded-2xl border-dashed text-center text-xs text-slate-600">
            No lab reports analyzed yet. Scan a report with your camera, upload a PDF/image, or enter real lab markers above.
          </div>
        ) : (
          reports.map((rep) => {
            const isUrgent = rep.triage_level === "URGENT_DOCTOR_REQUIRED";
            const isFollowup = rep.triage_level === "DOCTOR_FOLLOWUP_RECOMMENDED";

            return (
              <div key={rep.id} className="clinical-card p-5 rounded-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-base text-slate-900">{rep.filename}</h4>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Category: {rep.report_category.replace("_", " ")}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {rep.recommended_tags.map((t) => (
                      <span key={t} className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Doctor Required / Treat at Home Triage Banner */}
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                    isUrgent
                      ? "bg-red-50 border-red-300 text-red-900"
                      : isFollowup
                      ? "bg-amber-50 border-amber-300 text-amber-900"
                      : "bg-emerald-50 border-emerald-300 text-emerald-900"
                  }`}
                >
                  <Stethoscope className="w-5 h-5 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-extrabold uppercase tracking-wide">
                      {isUrgent
                        ? "Cannot Treat at Home — Urgent Doctor / Oncologist Consultation Required"
                        : isFollowup
                        ? "Doctor Follow-Up Recommended Before Self-Treatment"
                        : "Safe for Routine Home Care & Wellness Support"}
                    </div>
                    <p className="leading-relaxed">{rep.doctor_recommendation}</p>
                  </div>
                </div>

                {/* Extracted Biomarkers Grid */}
                {rep.biomarkers.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {rep.biomarkers.map((b, i) => (
                      <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-slate-900">{b.name}</div>
                          <div className="text-slate-600">{b.value} {b.unit}</div>
                        </div>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-md font-extrabold ${
                            b.status === "NORMAL"
                              ? "bg-emerald-100 text-emerald-900"
                              : b.status === "CRITICAL"
                              ? "bg-red-600 text-white"
                              : "bg-amber-200 text-amber-950"
                          }`}
                        >
                          {b.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {rep.risk_flags.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                    {rep.risk_flags.map((rf, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 font-medium">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" /> {rf}
                      </div>
                    ))}
                  </div>
                )}

                {/* Supportive Home Remedies */}
                {rep.home_remedies.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div className="font-bold text-[#0F2942] flex items-center gap-1.5">
                      <Home className="w-4 h-4 text-[#0D7A5F]" /> Supportive Home Remedies & Nutrition
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-slate-800">
                      {rep.home_remedies.map((rem, i) => (
                        <li key={i}>{rem}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Company Supplements vs Pharmacy Options */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {rep.company_supplements.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs">
                      <div className="font-bold text-[#0D7A5F] flex items-center gap-1.5">
                        <ShoppingBag className="w-4 h-4" /> Company Formulations (Safety Screened)
                      </div>
                      {rep.company_supplements.map((s, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{s.name}</span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded font-bold flex items-center gap-1 ${
                                s.safety_status === "SAFE"
                                  ? "bg-emerald-100 text-emerald-900"
                                  : s.safety_status === "CAUTION"
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-red-100 text-red-900"
                              }`}
                            >
                              <ShieldAlert className="w-3 h-3" /> {s.safety_status}
                            </span>
                          </div>
                          <div className="text-slate-600">{s.rationale} • {s.dosage_or_note}</div>
                          {s.safety_note && <div className="text-[11px] text-slate-700 font-medium">{s.safety_note}</div>}
                        </div>
                      ))}
                    </div>
                  )}

                  {rep.pharmacy_options.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2 text-xs">
                      <div className="font-bold text-[#0F2942] flex items-center gap-1.5">
                        <Pill className="w-4 h-4 text-blue-700" /> Pharmacy / OTC Support (Confirm with Doctor)
                      </div>
                      {rep.pharmacy_options.map((s, i) => (
                        <div key={i} className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{s.name}</span>
                            <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${s.prescription_required ? "bg-red-100 text-red-900" : "bg-blue-100 text-blue-900"}`}>
                              {s.prescription_required ? "Rx Required" : "Pharmacy OTC"}
                            </span>
                          </div>
                          {s.active_ingredients && (
                            <div className="text-[11px] text-slate-600"><strong>Ingredients:</strong> {s.active_ingredients}</div>
                          )}
                          <div className="text-slate-700">{s.why_to_use || s.rationale}</div>
                          <div className="text-[11px] text-slate-600"><strong>Regimen:</strong> {s.dosage_or_note}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Daily Regimen & Recommended Exercises */}
                {(rep.daily_regimen.length > 0 || rep.recommended_exercises.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {rep.daily_regimen.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                        <div className="font-bold text-[#0F2942] flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-[#0D7A5F]" /> Recommended Daily Regimen
                        </div>
                        {rep.daily_regimen.map((step, i) => (
                          <div key={i} className="p-2 rounded-lg bg-white border border-slate-200">
                            <div className="font-bold text-[#0D7A5F]">{step.time_of_day} — {step.action}</div>
                            <div className="text-slate-700 mt-0.5">{step.details}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {rep.recommended_exercises.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                        <div className="font-bold text-[#0F2942] flex items-center gap-1.5">
                          <Dumbbell className="w-4 h-4 text-amber-700" /> Recommended Exercises
                        </div>
                        {rep.recommended_exercises.map((ex, i) => (
                          <div key={i} className="p-2 rounded-lg bg-white border border-slate-200 space-y-0.5">
                            <div className="font-bold text-slate-900">{ex.name}</div>
                            <div className="text-[11px] text-[#0D7A5F] font-semibold">
                              {ex.duration} • {ex.frequency} • {ex.intensity}
                            </div>
                            <div className="text-slate-700">{ex.why_it_helps}</div>
                            {ex.precaution && <div className="text-[11px] text-amber-800 font-medium">Note: {ex.precaution}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {rep.ai_interpretation && (
                  <div className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div className="font-bold text-[#0F2942] flex items-center gap-1.5 mb-1">
                      <CheckCircle2 className="w-4 h-4 text-[#0D7A5F]" /> AI Clinical Interpretation & Disclaimer
                    </div>
                    {rep.ai_interpretation}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
