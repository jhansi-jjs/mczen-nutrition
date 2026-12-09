"use client";

import { useState, useEffect, useCallback } from "react";
import { Microscope, Upload, Plus, Trash2, Loader2, AlertTriangle, CheckCircle2 } from "lucide-react";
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
  const [reportTitle, setReportTitle] = useState("Metabolic & Micronutrient Panel");
  const [biomarkers, setBiomarkers] = useState<BiomarkerItem[]>([
    { name: "Vitamin D3", value: "18", unit: "ng/mL", status: "NORMAL" },
    { name: "HbA1c", value: "6.1", unit: "%", status: "NORMAL" },
    { name: "Vitamin B12", value: "310", unit: "pg/mL", status: "NORMAL" },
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
    setAnalyzing(true);
    setError("");
    try {
      const res = await api.post("/labs/analyze-panel", {
        patient_id: targetPatientId || undefined,
        report_title: reportTitle,
        biomarkers: biomarkers.filter((b) => b.name.trim() && b.value.trim()),
      });
      setReports((prev) => [res.data, ...prev]);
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
      setError(typeof detail === "string" ? detail : "OCR extraction failed. You can enter biomarkers manually below.");
    } finally {
      setAnalyzing(false);
      e.target.value = "";
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Microscope className="w-5 h-5 text-mczen-green" />
            <div>
              <h2 className="font-bold text-gray-900 dark:text-white">Lab Report OCR & Biomarker Analyzer</h2>
              <p className="text-xs text-gray-500">Upload a lab image/PDF for Gemini Vision OCR or enter biomarker values directly</p>
            </div>
          </div>

          <label className="cursor-pointer px-4 py-2 rounded-xl bg-mczen-gold text-white text-xs font-semibold hover:bg-mczen-gold/90 flex items-center gap-2 shadow-md">
            <Upload className="w-4 h-4" />
            Upload Lab Image / PDF
            <input type="file" accept=".png,.jpg,.jpeg,.webp,.pdf" onChange={handleFileUpload} className="hidden" disabled={analyzing} />
          </label>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-xs">{error}</div>
        )}

        <form onSubmit={handleAnalyzePanel} className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <input
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-semibold"
              placeholder="Panel Title"
            />
            <button
              type="button"
              onClick={() => setBiomarkers((prev) => [...prev, { name: "", value: "", unit: "", status: "NORMAL" }])}
              className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-medium flex items-center gap-1 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <Plus className="w-3.5 h-3.5" /> Add Marker
            </button>
          </div>

          <div className="space-y-2">
            {biomarkers.map((bm, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Biomarker (e.g., Vitamin D3)"
                  value={bm.name}
                  onChange={(e) => {
                    const copy = [...biomarkers];
                    copy[idx] = { ...copy[idx], name: e.target.value };
                    setBiomarkers(copy);
                  }}
                  className="col-span-5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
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
                  className="col-span-3 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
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
                  className="col-span-3 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setBiomarkers((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 p-2 text-gray-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="px-5 py-2.5 rounded-xl bg-mczen-green text-white text-xs font-semibold hover:bg-mczen-green/90 disabled:opacity-50 flex items-center gap-2"
          >
            {analyzing && <Loader2 className="w-4 h-4 animate-spin" />}
            Analyze Biomarkers & Generate Clinical Insights
          </button>
        </form>
      </div>

      {/* Lab Report History */}
      <div className="space-y-4">
        <h3 className="font-bold text-sm text-gray-700 dark:text-gray-300">Analyzed Lab Reports ({reports.length})</h3>
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="p-6 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 text-center text-xs text-gray-500">
            No lab reports analyzed yet. Upload a report or analyze a panel above.
          </div>
        ) : (
          reports.map((rep) => (
            <div key={rep.id} className="glass p-5 rounded-2xl border border-gray-200/60 dark:border-gray-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-gray-900 dark:text-white">{rep.filename}</h4>
                <div className="flex flex-wrap gap-1.5">
                  {rep.recommended_tags.map((t) => (
                    <span key={t} className="text-[10px] px-2 py-0.5 rounded-full bg-mczen-green/10 text-mczen-green font-semibold">
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {rep.biomarkers.map((b, i) => (
                  <div key={i} className="p-2.5 rounded-xl bg-white/70 dark:bg-gray-900/70 border border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-gray-800 dark:text-gray-200">{b.name}</div>
                      <div className="text-[11px] text-gray-500">{b.value} {b.unit}</div>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                        b.status === "NORMAL"
                          ? "bg-emerald-500/15 text-emerald-600"
                          : "bg-amber-500/15 text-amber-600"
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                ))}
              </div>

              {rep.risk_flags.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                  {rep.risk_flags.map((rf, idx) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {rf}
                    </div>
                  ))}
                </div>
              )}

              {rep.ai_interpretation && (
                <div className="text-xs text-gray-700 dark:text-gray-300 whitespace-pre-wrap leading-relaxed bg-white/50 dark:bg-gray-950/50 p-3 rounded-xl border border-gray-100 dark:border-gray-800">
                  <div className="font-semibold text-mczen-green flex items-center gap-1 mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Clinical Interpretation
                  </div>
                  {rep.ai_interpretation}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
