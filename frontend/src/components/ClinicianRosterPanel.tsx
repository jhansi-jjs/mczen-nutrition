"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, Search, FileText, CheckCircle2, ShieldAlert, Loader2 } from "lucide-react";
import api from "@/lib/api";
import {
  AssessmentRecord,
  CarePlan,
  ClinicalNote,
  LabReport,
  PatientProfile,
} from "@/types/clinical";

interface Props {
  selectedPatientId: number | null;
  onSelectPatient: (patient: PatientProfile) => void;
}

interface ChartData {
  profile: PatientProfile;
  assessments: AssessmentRecord[];
  lab_reports: LabReport[];
  care_plans: CarePlan[];
  clinical_notes: ClinicalNote[];
}

export default function ClinicianRosterPanel({ selectedPatientId, onSelectPatient }: Props) {
  const [patients, setPatients] = useState<PatientProfile[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [chart, setChart] = useState<ChartData | null>(null);
  const [subjective, setSubjective] = useState("");
  const [objective, setObjective] = useState("");
  const [assessmentText, setAssessmentText] = useState("");
  const [planText, setPlanText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const loadRoster = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/clinical/patients", { params: search ? { search } : {} });
      setPatients(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const loadChart = async (patient: PatientProfile) => {
    onSelectPatient(patient);
    const res = await api.get(`/clinical/patients/${patient.id}`);
    setChart(res.data);
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chart || !subjective.trim()) return;
    setSavingNote(true);
    try {
      const res = await api.post(`/clinical/patients/${chart.profile.id}/notes`, {
        subjective,
        objective,
        assessment: assessmentText,
        plan: planText,
      });
      setChart((prev) =>
        prev ? { ...prev, clinical_notes: [res.data, ...prev.clinical_notes] } : prev
      );
      setSubjective("");
      setObjective("");
      setAssessmentText("");
      setPlanText("");
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 clinical-card p-5 rounded-2xl space-y-4">
        <h3 className="font-bold text-slate-900 flex items-center gap-2 text-sm">
          <Users className="w-4 h-4 text-[#0D7A5F]" />
          Patient Roster ({patients.length})
        </h3>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search patients by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs"
          />
        </div>

        {loading ? (
          <div className="text-xs text-slate-500 flex items-center gap-2 py-4">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading roster...
          </div>
        ) : (
          <div className="space-y-2 max-h-[450px] overflow-y-auto">
            {patients.map((p) => {
              const isSelected = selectedPatientId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => loadChart(p)}
                  className={`w-full text-left p-3 rounded-xl border transition-all ${
                    isSelected
                      ? "border-[#0D7A5F] bg-emerald-50 ring-1 ring-[#0D7A5F]"
                      : "border-slate-200 bg-slate-50 hover:border-[#0D7A5F]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900">{p.full_name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
                      {p.dosha || "Unassessed"}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 flex gap-3">
                    <span>Age: {p.age ?? "-"}</span>
                    <span>BMI: {p.bmi ?? "-"}</span>
                    <span>Score: {p.health_score ?? "-"}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="lg:col-span-7 clinical-card p-5 rounded-2xl space-y-5">
        {!chart ? (
          <div className="py-16 text-center text-xs text-slate-600">
            Select a patient from the roster to inspect their clinical chart, safety flags, and SOAP notes.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <h3 className="font-bold text-base text-slate-900">{chart.profile.full_name}</h3>
                <p className="text-xs text-slate-600">
                  Dosha: {chart.profile.dosha || "Not Assessed"} • Assessments: {chart.assessments.length} • Labs: {chart.lab_reports.length} • Care Plans: {chart.care_plans.length}
                </p>
              </div>
              <span className="text-xs px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Active Chart
              </span>
            </div>

            {(chart.profile.allergies || chart.profile.current_medications || chart.profile.is_pregnant_or_nursing) && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-700" /> Clinical Safety Flags
                </div>
                {chart.profile.allergies && <div>Allergies: {chart.profile.allergies}</div>}
                {chart.profile.current_medications && <div>Medications: {chart.profile.current_medications}</div>}
                {chart.profile.is_pregnant_or_nursing && <div>Pregnant / Nursing: Yes</div>}
              </div>
            )}

            <form onSubmit={handleAddNote} className="space-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#0D7A5F]" /> Add SOAP Clinical Note
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input type="text" required placeholder="Subjective (symptoms, complaints)" value={subjective} onChange={(e) => setSubjective(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs" />
                <input type="text" placeholder="Objective (vitals, lab markers)" value={objective} onChange={(e) => setObjective(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs" />
                <input type="text" placeholder="Assessment (clinical impression)" value={assessmentText} onChange={(e) => setAssessmentText(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs" />
                <input type="text" placeholder="Plan (protocol / follow-up)" value={planText} onChange={(e) => setPlanText(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs" />
              </div>
              <button type="submit" disabled={savingNote} className="px-4 py-2 rounded-xl bg-[#0D7A5F] text-white text-xs font-bold hover:bg-[#0B664F]">
                {savingNote ? "Saving..." : "Save Clinical Note"}
              </button>
            </form>

            <div className="space-y-2 max-h-[240px] overflow-y-auto">
              {chart.clinical_notes.map((n) => (
                <div key={n.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 space-y-1">
                  <div><span className="font-bold">S:</span> {n.subjective}</div>
                  {n.objective && <div><span className="font-bold">O:</span> {n.objective}</div>}
                  {n.assessment && <div><span className="font-bold">A:</span> {n.assessment}</div>}
                  {n.plan && <div><span className="font-bold">P:</span> {n.plan}</div>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
