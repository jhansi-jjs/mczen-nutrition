"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ClipboardCheck,
  Users,
  FileClock,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Loader2,
  Microscope,
  FileText,
} from "lucide-react";
import api from "@/lib/api";
import {
  AssessmentRecord,
  AuditLogEntry,
  CarePlan,
  CarePlanQueueItem,
  ClinicalNote,
  LabReport,
  PatientProfile,
  SafetyAlert,
  SystemStatus,
  UserProfile,
  getPortalPathForRole,
} from "@/types/clinical";
import PortalNavbar, { PortalNavTab } from "@/components/PortalNavbar";
import SkinHairProductCheckerPanel from "@/components/SkinHairProductCheckerPanel";

type DoctorTab = "queue" | "chart" | "audit";

interface ChartData {
  profile: PatientProfile;
  safety_alerts: SafetyAlert[];
  assessments: AssessmentRecord[];
  lab_reports: LabReport[];
  care_plans: CarePlan[];
  clinical_notes: ClinicalNote[];
}

export default function DoctorPortalPage() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState<DoctorTab>("queue");

  const [queue, setQueue] = useState<CarePlanQueueItem[]>([]);
  const [patients, setPatients] = useState<PatientProfile[]>([]);
  const [selectedChart, setSelectedChart] = useState<ChartData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("PENDING");

  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [editedTitles, setEditedTitles] = useState<Record<number, string>>({});
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const [subjective, setSubjective] = useState("");
  const [objective, setObjective] = useState("");
  const [assessmentText, setAssessmentText] = useState("");
  const [planText, setPlanText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const loadWorkspace = useCallback(async () => {
    const [qRes, pRes, aRes] = await Promise.all([
      api.get("/care-plans/queue"),
      api.get("/clinical/patients"),
      api.get("/clinical/audit-logs?limit=100"),
    ]);
    setQueue(qRes.data || []);
    setPatients(pRes.data || []);
    setAuditLogs(aRes.data || []);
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
        if (u.role !== "DOCTOR") {
          router.replace(getPortalPathForRole(u.role));
          return;
        }
        setUserProfile(u);
        setAuthChecking(false);
        loadWorkspace();
      })
      .catch(() => {
        localStorage.removeItem("token");
        router.replace("/login");
      });
    api.get("/system/status").then((r) => setSystemStatus(r.data)).catch(() => {});
  }, [router, loadWorkspace]);

  const openPatientChart = async (patientId: number) => {
    const res = await api.get(`/clinical/patients/${patientId}`);
    setSelectedChart(res.data);
    setActiveTab("chart");
  };

  const handleReviewDecision = async (planId: number, decision: "APPROVED" | "REJECTED") => {
    setReviewingId(planId);
    try {
      await api.patch(`/care-plans/${planId}/review`, {
        decision,
        title: editedTitles[planId] || undefined,
        doctor_review_notes: reviewNotes[planId] || `${decision} by attending Doctor.`,
      });
      await loadWorkspace();
    } finally {
      setReviewingId(null);
    }
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChart || !subjective.trim()) return;
    setSavingNote(true);
    try {
      const res = await api.post(`/clinical/patients/${selectedChart.profile.id}/notes`, {
        subjective,
        objective,
        assessment: assessmentText,
        plan: planText,
      });
      setSelectedChart((prev) => (prev ? { ...prev, clinical_notes: [res.data, ...prev.clinical_notes] } : prev));
      setSubjective("");
      setObjective("");
      setAssessmentText("");
      setPlanText("");
      loadWorkspace();
    } finally {
      setSavingNote(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center text-[#0F2942] font-bold text-sm gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D7A5F]" /> Loading Doctor Clinical Portal...
      </div>
    );
  }

  const filteredQueue = queue.filter((q) => {
    if (statusFilter === "PENDING") return q.plan.status === "DRAFT" || q.plan.status === "SPECIALIST_REVIEWED";
    if (statusFilter === "ALL") return true;
    return q.plan.status === statusFilter;
  });

  const tabs: PortalNavTab[] = [
    {
      id: "queue",
      label: `Care Plan Approval Queue (${queue.filter((x) => x.plan.status === "DRAFT" || x.plan.status === "SPECIALIST_REVIEWED").length})`,
      icon: <ClipboardCheck className="w-3.5 h-3.5" />,
    },
    { id: "chart", label: `Patient Clinical Charts (${patients.length})`, icon: <Users className="w-3.5 h-3.5" /> },
    { id: "audit", label: "Immutable Audit Trail", icon: <FileClock className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900">
      <PortalNavbar
        portalTitle="Doctor / Clinician Portal"
        portalSubtitle="30-Day Care Plan Sign-Off, Herb-Drug Safety Review, Lab Biomarkers & Audit Trail"
        userProfile={userProfile}
        systemStatus={systemStatus}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as DoctorTab)}
        onLogout={handleLogout}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {activeTab === "queue" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-extrabold text-[#0F2942]">
                Clinician 30-Day Care Plan Review Queue
              </h2>
              <div className="flex gap-2">
                {["PENDING", "APPROVED", "REJECTED", "ALL"].map((f) => (
                  <button
                    key={f}
                    onClick={() => setStatusFilter(f)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                      statusFilter === f ? "bg-[#0F2942] text-white border-[#0F2942]" : "bg-white text-slate-700 border-slate-300"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            {filteredQueue.length === 0 ? (
              <div className="clinical-card p-8 rounded-2xl text-center text-xs text-slate-600">
                No care plans in this filter state.
              </div>
            ) : (
              filteredQueue.map(({ plan, patient, safety_risks, latest_lab_triage }) => (
                <div key={plan.id} className="clinical-card p-5 rounded-2xl space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-base text-[#0F2942]">{patient.full_name}</span>
                        <span className="text-xs px-2 py-0.5 rounded bg-slate-100 font-semibold">
                          Age {patient.age ?? "?"} • {patient.dosha || "Unassessed Dosha"}
                        </span>
                        {patient.is_pregnant_or_nursing && (
                          <span className="text-xs px-2 py-0.5 rounded bg-red-100 text-red-900 font-bold">
                            PREGNANT / NURSING
                          </span>
                        )}
                        {latest_lab_triage && (
                          <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                            Lab: {latest_lab_triage}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">
                        <strong>Medications:</strong> {patient.current_medications || "None"} •{" "}
                        <strong>Allergies:</strong> {patient.allergies || "None"} •{" "}
                        <strong>Supplements:</strong> {patient.current_supplements || "None"}
                      </div>
                      {(patient.skin_type || patient.skin_concerns || patient.hair_scalp_concerns) && (
                        <div className="text-xs text-slate-600">
                          <strong>Skin ({patient.skin_type || "Unset"}):</strong> {patient.skin_concerns || "None"} •{" "}
                          <strong>Hair/Scalp:</strong> {patient.hair_scalp_concerns || "None"}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openPatientChart(patient.id)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0F2942] text-xs font-bold"
                      >
                        Inspect Full Chart &amp; Labs
                      </button>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          plan.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-900"
                            : plan.status === "REJECTED"
                            ? "bg-red-100 text-red-900"
                            : plan.status === "SPECIALIST_REVIEWED"
                            ? "bg-blue-100 text-blue-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {plan.status}
                      </span>
                    </div>
                  </div>

                  {safety_risks.length > 0 && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-1">
                      <div className="text-xs font-extrabold text-red-800 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4" /> Patient Safety &amp; Herb-Drug Warnings ({safety_risks.length})
                      </div>
                      {safety_risks.slice(0, 4).map((r, idx) => (
                        <div key={idx} className="text-xs text-red-950">
                          <strong>[{r.severity}] {r.rule_code}:</strong> {r.reason}
                        </div>
                      ))}
                    </div>
                  )}

                  {plan.specialist_notes && (
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950">
                      <strong>Specialist Note:</strong> {plan.specialist_notes}{" "}
                      {plan.seasonal_regimen ? `| Seasonal: ${plan.seasonal_regimen}` : ""}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="font-bold text-[#0F2942] mb-1">Drafted Formulations &amp; Pharmacy</div>
                      {[...plan.regimen, ...(plan.pharmacy_regimen || [])].map((it, i) => (
                        <div key={i} className="py-1 border-b border-slate-200 last:border-0">
                          <span className="font-bold">{it.product_name}</span> —{" "}
                          <span className={it.safety_status === "CONTRAINDICATED" ? "text-red-700 font-bold" : "text-slate-600"}>
                            [{it.safety_status}]
                          </span>{" "}
                          {it.dosage}
                        </div>
                      ))}
                      {plan.skin_hair_routine && plan.skin_hair_routine.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-slate-300">
                          <div className="font-bold text-emerald-900 mb-1">AM/PM Skin, Hair &amp; Supplement Routine</div>
                          {plan.skin_hair_routine.map((sr, i) => (
                            <div key={i} className="py-0.5 text-[11px]">
                              <strong>[{sr.slot}]</strong> {sr.brand} {sr.product_name}{" "}
                              <span className={sr.safety_status === "CONTRAINDICATED" ? "text-red-700 font-bold" : "text-slate-600"}>
                                ({sr.safety_status})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <label className="block font-bold text-[#0F2942]">Edit Plan Title (Optional)</label>
                      <input
                        type="text"
                        defaultValue={plan.title}
                        onChange={(e) => setEditedTitles((prev) => ({ ...prev, [plan.id]: e.target.value }))}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <label className="block font-bold text-[#0F2942]">Physician Clinical Sign-off / Rejection Rationale</label>
                      <textarea
                        rows={2}
                        value={reviewNotes[plan.id] ?? plan.doctor_review_notes ?? ""}
                        onChange={(e) => setReviewNotes((prev) => ({ ...prev, [plan.id]: e.target.value }))}
                        placeholder="Add clinician approval instructions or rejection reason (logged to immutable audit trail)..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                      <div className="flex gap-2">
                        <button
                          disabled={reviewingId === plan.id}
                          onClick={() => handleReviewDecision(plan.id, "APPROVED")}
                          className="px-4 py-2 rounded-xl bg-[#0D7A5F] hover:bg-[#0B664F] text-white font-bold flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve 30-Day Plan
                        </button>
                        <button
                          disabled={reviewingId === plan.id}
                          onClick={() => handleReviewDecision(plan.id, "REJECTED")}
                          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject &amp; Request Revision
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeTab === "chart" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 clinical-card p-4 rounded-2xl space-y-2 max-h-[700px] overflow-y-auto">
              <h3 className="font-bold text-sm text-[#0F2942] mb-2">All Patient Profiles ({patients.length})</h3>
              {patients.map((pt) => (
                <button
                  key={pt.id}
                  onClick={() => openPatientChart(pt.id)}
                  className={`w-full text-left p-3 rounded-xl border text-xs transition-all ${
                    selectedChart?.profile.id === pt.id
                      ? "bg-emerald-50 border-[#0D7A5F]"
                      : "bg-slate-50 border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="font-bold text-[#0F2942]">{pt.full_name}</div>
                  <div className="text-[11px] text-slate-600">
                    Age {pt.age ?? "?"} • {pt.dosha || "Unassessed"} • {pt.is_pregnant_or_nursing ? "Pregnant" : pt.current_medications ? "On Rx Meds" : "Standard"}
                  </div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 space-y-4">
              {!selectedChart ? (
                <div className="clinical-card p-8 rounded-2xl text-center text-xs text-slate-600">
                  Select a patient on the left to inspect biomarkers, drug interactions, and SOAP notes.
                </div>
              ) : (
                <>
                  <div className="clinical-card p-5 rounded-2xl space-y-3">
                    <h3 className="font-extrabold text-base text-[#0F2942]">{selectedChart.profile.full_name}</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <strong>Age/BMI:</strong> {selectedChart.profile.age ?? "?"} / {selectedChart.profile.bmi ?? "?"}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <strong>Dosha:</strong> {selectedChart.profile.dosha || "Unassessed"}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <strong>Allergies:</strong> {selectedChart.profile.allergies || "None"}
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                        <strong>Pregnant:</strong> {selectedChart.profile.is_pregnant_or_nursing ? "YES" : "No"}
                      </div>
                    </div>
                    <div className="text-xs text-slate-700 space-y-1">
                      <div><strong>Active Medications:</strong> {selectedChart.profile.current_medications || "None recorded"}</div>
                      <div><strong>Current Oral Supplements / Tablets:</strong> {selectedChart.profile.current_supplements || "None recorded"}</div>
                      <div>
                        <strong>Skin ({selectedChart.profile.skin_type || "Unset"}):</strong> {selectedChart.profile.skin_concerns || "None"} •{" "}
                        <strong>Hair/Scalp:</strong> {selectedChart.profile.hair_scalp_concerns || "None"}
                      </div>
                    </div>
                    {selectedChart.safety_alerts.length > 0 && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-1 text-xs text-red-950">
                        <div className="font-extrabold text-red-800">Active Safety Rule Triggers:</div>
                        {selectedChart.safety_alerts.map((s, i) => (
                          <div key={i}>
                            <strong>[{s.severity}] {s.rule_code}:</strong> {s.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="clinical-card p-5 rounded-2xl space-y-3">
                    <h4 className="font-bold text-sm text-[#0F2942] flex items-center gap-2">
                      <Microscope className="w-4 h-4 text-[#0D7A5F]" /> Extracted Lab Biomarkers ({selectedChart.lab_reports.length} reports)
                    </h4>
                    {selectedChart.lab_reports.length === 0 ? (
                      <p className="text-xs text-slate-500">No lab reports uploaded for this patient yet.</p>
                    ) : (
                      selectedChart.lab_reports.map((lr) => (
                        <div key={lr.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                          <div className="flex justify-between font-bold">
                            <span>{lr.filename}</span>
                            <span className="text-amber-800">{lr.triage_level}</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            {lr.biomarkers.map((b, idx) => (
                              <div key={idx} className="p-2 rounded bg-white border border-slate-200">
                                <div className="font-bold">{b.name}</div>
                                <div>
                                  {b.value} {b.unit} ({b.status})
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <SkinHairProductCheckerPanel
                    patientId={selectedChart.profile.id}
                    title={`Dermocosmetics, Haircare & Supplement Safety Screen (${selectedChart.profile.full_name})`}
                    compact
                  />

                  <form onSubmit={handleSaveNote} className="clinical-card p-5 rounded-2xl space-y-3">
                    <h4 className="font-bold text-sm text-[#0F2942] flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#0D7A5F]" /> Add SOAP Clinical Note (Saved to Immutable Audit Trail)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <input
                        required
                        placeholder="Subjective symptoms..."
                        value={subjective}
                        onChange={(e) => setSubjective(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                      <input
                        placeholder="Objective vitals / biomarkers..."
                        value={objective}
                        onChange={(e) => setObjective(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                      <input
                        placeholder="Clinical assessment..."
                        value={assessmentText}
                        onChange={(e) => setAssessmentText(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                      <input
                        placeholder="Medication & care plan adjustment..."
                        value={planText}
                        onChange={(e) => setPlanText(e.target.value)}
                        className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingNote}
                      className="px-4 py-2 rounded-xl bg-[#0D7A5F] text-white text-xs font-bold"
                    >
                      {savingNote ? "Saving..." : "Record Clinical Note"}
                    </button>
                    {selectedChart.clinical_notes.length > 0 && (
                      <div className="pt-2 space-y-2 text-xs">
                        {selectedChart.clinical_notes.map((n) => (
                          <div key={n.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                            <div><strong>S:</strong> {n.subjective}</div>
                            {n.plan && <div><strong>P:</strong> {n.plan}</div>}
                          </div>
                        ))}
                      </div>
                    )}
                  </form>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === "audit" && (
          <div className="clinical-card p-5 rounded-2xl space-y-4">
            <h3 className="font-extrabold text-base text-[#0F2942]">
              Immutable Clinical Audit Trail ({auditLogs.length} latest events)
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 font-bold">
                  <tr>
                    <th className="p-2.5 rounded-l-lg">Action</th>
                    <th className="p-2.5">Actor</th>
                    <th className="p-2.5">Resource</th>
                    <th className="p-2.5">Details</th>
                    <th className="p-2.5 rounded-r-lg">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="p-2.5 font-bold text-[#0F2942]">{log.action}</td>
                      <td className="p-2.5">{log.user_email || "System"}</td>
                      <td className="p-2.5">{log.resource_type} #{log.resource_id}</td>
                      <td className="p-2.5 max-w-xs truncate">{log.details_json || "—"}</td>
                      <td className="p-2.5 text-slate-500">
                        {log.created_at ? new Date(log.created_at).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
