"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Send,
  Bot,
  Stethoscope,
  Loader2,
  ShieldAlert,
  MessageSquarePlus,
  History,
  Trash2,
  Microscope,
  CalendarCheck,
  Activity,
  Pill,
  UserCheck,
  BookOpen,
  Sparkles,
} from "lucide-react";
import api from "@/lib/api";
import {
  AssessmentRecord,
  ChatMessage,
  ChatSession,
  PatientProfile,
  PharmacyProduct,
  Product,
  SystemStatus,
  UserProfile,
  getPortalPathForRole,
} from "@/types/clinical";
import PortalNavbar, { PortalNavTab } from "@/components/PortalNavbar";
import DoshaAnalyticsCard from "@/components/DoshaAnalyticsCard";
import DoshaAssessmentModal from "@/components/DoshaAssessmentModal";
import LabAnalyzerPanel from "@/components/LabAnalyzerPanel";
import PatientSafetyProfileForm from "@/components/PatientSafetyProfileForm";
import PatientCarePlanTracker from "@/components/PatientCarePlanTracker";
import CatalogAndPharmacyPanel from "@/components/CatalogAndPharmacyPanel";
import SkinHairProductCheckerPanel from "@/components/SkinHairProductCheckerPanel";
import ProductDetailModal from "@/components/ProductDetailModal";

type PatientTab = "chat" | "profile" | "dosha" | "labs" | "care_plan" | "skin_hair" | "catalog";

const WELCOME_MSG: ChatMessage = {
  id: "welcome",
  sender: "ai",
  content:
    "Namaste! I am your McZEN AI Clinical Consultation Assistant. All queries first pass through a deterministic safety gate checking your age, pregnancy/nursing status, allergens, caffeine sensitivity, and prescription medications before any recommendation is generated.",
};

export default function PatientPortalPage() {
  const router = useRouter();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [pharmacyProducts, setPharmacyProducts] = useState<PharmacyProduct[]>([]);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailPharmacy, setDetailPharmacy] = useState<PharmacyProduct | null>(null);

  const [activeTab, setActiveTab] = useState<PatientTab>("chat");
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MSG]);
  const [inputQuery, setInputQuery] = useState("");
  const [loadingChat, setLoadingChat] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    try {
      const [histRes, sessRes] = await Promise.all([
        api.get("/assessments/history"),
        api.get("/rag/sessions"),
      ]);
      setAssessments(histRes.data || []);
      setSessions(sessRes.data || []);
    } catch {
      // handled cleanly
    }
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
        if (u.role !== "PATIENT") {
          router.replace(getPortalPathForRole(u.role));
          return;
        }
        setUserProfile(u);
        setAuthChecking(false);
        loadHistory();
      })
      .catch(() => {
        localStorage.removeItem("token");
        router.replace("/login");
      });

    api.get("/system/status").then((res) => setSystemStatus(res.data)).catch(() => {});
    Promise.all([api.get("/products"), api.get("/pharmacy-products?limit=300")])
      .then(([pRes, phRes]) => {
        setProducts(pRes.data || []);
        setPharmacyProducts(phRes.data || []);
      })
      .catch(() => {});
  }, [router, loadHistory]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    router.push("/login");
  };

  const startNewChat = () => {
    setActiveSessionId(null);
    setMessages([WELCOME_MSG]);
  };

  const selectSession = (sess: ChatSession) => {
    setActiveSessionId(sess.id);
    setMessages(sess.messages.length ? sess.messages : [WELCOME_MSG]);
  };

  const deleteSession = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await api.delete(`/rag/sessions/${id}`);
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) startNewChat();
  };

  const handleSend = async (e?: React.FormEvent, preset?: string) => {
    if (e) e.preventDefault();
    const q = (preset ?? inputQuery).trim();
    if (!q || loadingChat) return;

    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, sender: "user", content: q }]);
    if (!preset) setInputQuery("");
    setLoadingChat(true);

    try {
      const res = await api.post("/rag/ask", {
        query: q,
        session_id: activeSessionId ?? undefined,
      });
      const data = res.data;
      if (data.session_id && !activeSessionId) {
        setActiveSessionId(data.session_id);
        api.get("/rag/sessions").then((sr) => setSessions(sr.data || []));
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: "ai",
          content: data.answer,
          sources: data.sources,
          safety_alerts: data.safety_alerts,
          blocked_by_safety_gate: Boolean(data.blocked_by_safety_gate),
          model_used: data.model_used,
          latency_ms: data.latency_ms,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: "ai",
          content: "Assistant temporarily unavailable. Please try again in a moment.",
        },
      ]);
    } finally {
      setLoadingChat(false);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center text-[#0F2942] font-bold text-sm gap-2">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D7A5F]" /> Loading Patient Portal...
      </div>
    );
  }

  const profile: PatientProfile | null = userProfile?.patient_profile || null;

  const tabs: PortalNavTab[] = [
    { id: "chat", label: "Consultation Chat", icon: <Stethoscope className="w-3.5 h-3.5" /> },
    { id: "profile", label: "Biometrics & Safety", icon: <UserCheck className="w-3.5 h-3.5" /> },
    { id: "dosha", label: "12-Domain Prakriti", icon: <Activity className="w-3.5 h-3.5" /> },
    { id: "labs", label: "Lab OCR & Triage", icon: <Microscope className="w-3.5 h-3.5" /> },
    { id: "care_plan", label: "30-Day Care Plan", icon: <CalendarCheck className="w-3.5 h-3.5" /> },
    { id: "skin_hair", label: "Skin, Hair & Supplements", icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: "catalog", label: "Formulations & Pharmacy", icon: <Pill className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900">
      <PortalNavbar
        portalTitle="Patient Portal"
        portalSubtitle="Prakriti Profiling, Safety-Gated AI Consultation, Lab OCR & 30-Day Tracker"
        userProfile={userProfile}
        systemStatus={systemStatus}
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as PatientTab)}
        onLogout={handleLogout}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className={activeTab === "chat" ? "lg:col-span-8 space-y-6" : "lg:col-span-12 space-y-6"}>
          {activeTab === "chat" && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-4 clinical-card p-4 rounded-2xl flex flex-col max-h-[650px]">
                <button
                  onClick={startNewChat}
                  className="w-full py-2.5 px-3 rounded-xl bg-[#0D7A5F] hover:bg-[#0B664F] text-white text-xs font-bold flex items-center justify-center gap-2 mb-3"
                >
                  <MessageSquarePlus className="w-4 h-4" /> New Consultation
                </button>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2">
                  <History className="w-3.5 h-3.5" /> Past Sessions ({sessions.length})
                </div>
                <div className="flex-1 overflow-y-auto space-y-1.5">
                  {sessions.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">No saved chats yet.</p>
                  ) : (
                    sessions.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => selectSession(s)}
                        className={`p-2.5 rounded-xl text-xs cursor-pointer flex items-center justify-between gap-2 border ${
                          activeSessionId === s.id
                            ? "bg-emerald-50 border-[#0D7A5F] font-bold text-[#0F2942]"
                            : "bg-slate-50 border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <span className="truncate">{s.title}</span>
                        <button
                          onClick={(e) => deleteSession(s.id, e)}
                          className="text-slate-400 hover:text-red-600 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="md:col-span-8 clinical-card rounded-2xl flex flex-col h-[650px] overflow-hidden">
                <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-[#0F2942]">
                    <Bot className="w-4 h-4 text-[#0D7A5F]" /> Safety-Gated Clinical Consultation
                  </div>
                  <span className="text-[11px] font-bold text-[#0D7A5F]">
                    {profile?.dosha ? `${profile.dosha} Dosha` : "Safety Gate Active"}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {messages.map((m) => (
                    <div key={m.id} className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm space-y-2 ${
                          m.sender === "user"
                            ? "bg-[#0F2942] text-white"
                            : m.blocked_by_safety_gate
                            ? "bg-red-50 border-2 border-red-400 text-red-950"
                            : "bg-slate-50 border border-slate-200 text-slate-900"
                        }`}
                      >
                        {m.blocked_by_safety_gate && (
                          <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-red-700">
                            <ShieldAlert className="w-4 h-4" /> Blocked by Deterministic Safety Gate (Before AI Call)
                          </div>
                        )}
                        <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>

                        {m.safety_alerts && m.safety_alerts.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/70 flex flex-wrap gap-1.5">
                            {m.safety_alerts.map((al, i) => (
                              <span
                                key={i}
                                title={al.reason}
                                className={`text-[10px] px-2 py-0.5 rounded-md font-bold inline-flex items-center gap-1 ${
                                  al.severity === "CONTRAINDICATED"
                                    ? "bg-red-100 text-red-900 border border-red-300"
                                    : al.severity === "CAUTION"
                                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                                    : "bg-emerald-100 text-emerald-900 border border-emerald-300"
                                }`}
                              >
                                <ShieldAlert className="w-3 h-3" /> {al.product_name}: {al.severity}
                              </span>
                            ))}
                          </div>
                        )}

                        {m.sources && m.sources.length > 0 && (
                          <div className="pt-1 flex flex-wrap gap-1.5 text-[10px]">
                            {m.sources.map((s, i) => (
                              <span
                                key={i}
                                className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold text-slate-700 inline-flex items-center gap-1"
                              >
                                <BookOpen className="w-2.5 h-2.5 text-[#0D7A5F]" /> {s.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {loadingChat && (
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0D7A5F]" /> Screening safety rules &amp; querying clinical KB...
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                <form onSubmit={(e) => handleSend(e)} className="p-3 border-t border-slate-200 bg-white flex gap-2">
                  <input
                    type="text"
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder="Ask about symptoms, herbs, medications, foods, or safety..."
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]"
                  />
                  <button
                    type="submit"
                    disabled={loadingChat || !inputQuery.trim()}
                    className="px-4 py-2.5 rounded-xl bg-[#0D7A5F] hover:bg-[#0B664F] text-white font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" /> Ask
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "profile" && (
            <PatientSafetyProfileForm
              profile={profile}
              onUpdated={(updated) =>
                setUserProfile((prev) => (prev ? { ...prev, patient_profile: updated } : prev))
              }
            />
          )}

          {activeTab === "dosha" && (
            <div className="space-y-6">
              <DoshaAnalyticsCard
                profile={profile}
                latestAssessment={assessments[0] || null}
                onOpenAssessment={() => setAssessmentModalOpen(true)}
              />
            </div>
          )}

          {activeTab === "labs" && <LabAnalyzerPanel />}

          {activeTab === "care_plan" && <PatientCarePlanTracker />}

          {activeTab === "skin_hair" && <SkinHairProductCheckerPanel />}

          {activeTab === "catalog" && (
            <CatalogAndPharmacyPanel
              products={products}
              pharmacyProducts={pharmacyProducts}
              onSelectProduct={(p) => setDetailProduct(p)}
              onSelectPharmacy={(pp) => setDetailPharmacy(pp)}
            />
          )}
        </div>

        {activeTab === "chat" && (
          <div className="lg:col-span-4 space-y-6">
            <DoshaAnalyticsCard
              profile={profile}
              latestAssessment={assessments[0] || null}
              onOpenAssessment={() => setAssessmentModalOpen(true)}
            />

            <div className="clinical-card p-5 rounded-2xl space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#0F2942]">
                Quick Profile Guardrails
              </div>
              <div className="text-xs space-y-1.5 text-slate-700">
                <div><strong>Age:</strong> {profile?.age ?? "Not set"}</div>
                <div><strong>Pregnant/Nursing:</strong> {profile?.is_pregnant_or_nursing ? "Yes (Protected)" : "No"}</div>
                <div><strong>Caffeine Sensitive:</strong> {profile?.caffeine_sensitive ? "Yes (Blocked)" : "No"}</div>
                <div><strong>Allergens:</strong> {profile?.allergies || "None recorded"}</div>
                <div><strong>Medications:</strong> {profile?.current_medications || "None recorded"}</div>
                <div><strong>Skin Type:</strong> {profile?.skin_type || "Not set"}</div>
                <div><strong>Supplements:</strong> {profile?.current_supplements || "None recorded"}</div>
              </div>
              <button
                onClick={() => setActiveTab("profile")}
                className="w-full py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-[#0F2942]"
              >
                Update Safety Profile
              </button>
            </div>
          </div>
        )}
      </main>

      <DoshaAssessmentModal
        isOpen={assessmentModalOpen}
        onClose={() => setAssessmentModalOpen(false)}
        existingProfile={profile}
        onCompleted={() => {
          api.get("/auth/me").then((r) => setUserProfile(r.data));
          loadHistory();
        }}
      />

      <ProductDetailModal
        product={detailProduct}
        pharmacyItem={detailPharmacy}
        onClose={() => {
          setDetailProduct(null);
          setDetailPharmacy(null);
        }}
      />
    </div>
  );
}
