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
      {/* Patient List */}
      <div className="lg:col-span-5 glass p-5 rounded-3xl border border-gray-200/50 dark:border-gray-800 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2 text-sm">
            <Users className="w-4 h-4 text-mczen-green" />
            Patient Roster ({patients.length})
          </h3>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search patients by name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
          />
        </div>

        {loading ? (
          <div className="text-xs text-gray-400 flex items-center gap-2 py-4">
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
                  className={`w-full text-left p-3 rounded-2xl border transition-all ${
                    isSelected
                      ? "border-mczen-green bg-mczen-green/10"
                      : "border-gray-200/60 dark:border-gray-800 bg-white/60 dark:bg-gray-900/60 hover:border-mczen-green/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-gray-900 dark:text-white">{p.full_name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-mczen-gold/15 text-mczen-gold font-semibold">
                      {p.dosha || "Unassessed"}
                    </span>
                  </div>
                  <div className="text-[11px] text-gray-500 mt-1 flex gap-3">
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

      {/* Patient Chart & SOAP Notes */}
      <div className="lg:col-span-7 glass p-5 rounded-3xl border border-gray-200/50 dark:border-gray-800 space-y-5">
        {!chart ? (
          <div className="py-16 text-center text-xs text-gray-500">
            Select a patient from the roster to inspect their clinical chart, safety flags, and SOAP notes.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-200 dark:border-gray-800">
              <div>
                <h3 className="font-bold text-base text-gray-900 dark:text-white">{chart.profile.full_name}</h3>
                <p className="text-xs text-gray-500">
                  Dosha: {chart.profile.dosha || "Not Assessed"} • Assessments: {chart.assessments.length} • Labs: {chart.lab_reports.length} • Care Plans: {chart.care_plans.length}
                </p>
              </div>
              <span className="text-xs px-3 py-1 rounded-full bg-mczen-green/10 text-mczen-green font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Active Chart
              </span>
            </div>

            {(chart.profile.allergies || chart.profile.current_medications || chart.profile.is_pregnant_or_nursing) && (
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" /> Clinical Safety Flags
                </div>
                {chart.profile.allergies && <div>Allergies: {chart.profile.allergies}</div>}
                {chart.profile.current_medications && <div>Medications: {chart.profile.current_medications}</div>}
                {chart.profile.is_pregnant_or_nursing && <div>Pregnant / Nursing: Yes</div>}
              </div>
            )}

            <form onSubmit={handleAddNote} className="space-y-3 p-4 rounded-2xl bg-white/60 dark:bg-gray-900/60 border border-gray-200/60 dark:border-gray-800">
              <div className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-mczen-gold" /> Add SOAP Clinical Note
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input type="text" required placeholder="Subjective (symptoms, complaints)" value={subjective} onChange={(e) => setSubjective(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
                <input type="text" placeholder="Objective (vitals, lab markers)" value={objective} onChange={(e) => setObjective(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
                <input type="text" placeholder="Assessment (clinical impression)" value={assessmentText} onChange={(e) => setAssessmentText(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
                <input type="text" placeholder="Plan (protocol / follow-up)" value={planText} onChange={(e) => setPlanText(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
              </div>
              <button type="submit" disabled={savingNote} className="px-4 py-2 rounded-xl bg-mczen-green text-white text-xs font-semibold hover:bg-mczen-green/90">
                {savingNote ? "Saving..." : "Save Clinical Note"}
              </button>
            </form>

            <div className="space-y-2 max-h-[240px] overflow-y-auto">
              {chart.clinical_notes.map((n) => (
                <div key={n.id} className="p-3 rounded-xl bg-white/50 dark:bg-gray-900/50 border border-gray-100 dark:border-gray-800 text-xs space-y-1">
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
