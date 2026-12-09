"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Leaf,
  Send,
  User,
  LogOut,
  Bot,
  Sparkles,
  Stethoscope,
  BookOpen,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  MessageSquarePlus,
  History,
  Trash2,
  Microscope,
  CalendarCheck,
  Users,
  Settings,
  Activity,
  Pill,
} from "lucide-react";
import api from "@/lib/api";
import {
  AssessmentRecord,
  ChatMessage,
  ChatSession,
  FoodGuidanceItem,
  PatientProfile,
  PharmacyProduct,
  Product,
  SystemStatus,
  UserProfile,
} from "@/types/clinical";
import DoshaAnalyticsCard from "@/components/DoshaAnalyticsCard";
import DoshaAssessmentModal from "@/components/DoshaAssessmentModal";
import LabAnalyzerPanel from "@/components/LabAnalyzerPanel";
import CarePlanPanel from "@/components/CarePlanPanel";
import ClinicianRosterPanel from "@/components/ClinicianRosterPanel";
import AdminConsolePanel from "@/components/AdminConsolePanel";
import CatalogAndPharmacyPanel from "@/components/CatalogAndPharmacyPanel";
import ProductDetailModal from "@/components/ProductDetailModal";

type ActiveTab = "chat" | "dosha" | "labs" | "care_plans" | "catalog" | "roster" | "admin";

const WELCOME_MSG: ChatMessage = {
  id: "welcome",
  sender: "ai",
  content:
    "Namaste! I am McZEN AI, your Ayurvedic & Clinical Decision Support assistant. Ask about herbal formulations, safety interactions, dietary guidance, or upload/scan a lab report under the Lab OCR tab.",
};

export default function DashboardPage() {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [statusError, setStatusError] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [pharmacyProducts, setPharmacyProducts] = useState<PharmacyProduct[]>([]);
  const [foodTags, setFoodTags] = useState<FoodGuidanceItem[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState(false);

  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailPharmacy, setDetailPharmacy] = useState<PharmacyProduct | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("chat");
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<PatientProfile | null>(null);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MSG]);
  const [inputQuery, setInputQuery] = useState("");
  const [loadingChat, setLoadingChat] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const isClinician = Boolean(
    userProfile && ["DOCTOR", "NUTRITIONIST", "ADMIN"].includes(userProfile.role)
  );
  const isAdmin = userProfile?.role === "ADMIN";
  const targetPatientProfile = selectedPatient || userProfile?.patient_profile || null;
  const targetPatientId = selectedPatient?.id || null;

  const fetchProducts = useCallback(() => {
    setLoadingProducts(true);
    setProductError(false);
    Promise.all([api.get("/products"), api.get("/pharmacy-products"), api.get("/food-guidance")])
      .then(([pRes, phRes, fRes]) => {
        setProducts(pRes.data || []);
        setPharmacyProducts(phRes.data || []);
        setFoodTags(fRes.data || []);
      })
      .catch(() => setProductError(true))
      .finally(() => setLoadingProducts(false));
  }, []);

  const fetchAssessments = useCallback((patientId?: number | null) => {
    const url = patientId ? `/assessments/history?patient_id=${patientId}` : "/assessments/history";
    api
      .get(url)
      .then((res) => setAssessments(res.data || []))
      .catch(() => setAssessments([]));
  }, []);

  const fetchSessions = useCallback(() => {
    api
      .get("/rag/sessions")
      .then((res) => setSessions(res.data || []))
      .catch(() => setSessions([]));
  }, []);

  const refreshProfile = useCallback(() => {
    api.get("/auth/me").then((res) => setUserProfile(res.data));
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      window.location.href = "/login";
      return;
    }

    api
      .get("/auth/me")
      .then((res) => {
        setUserProfile(res.data);
        fetchAssessments();
        fetchSessions();
      })
      .catch(() => {
        localStorage.removeItem("token");
        window.location.href = "/login";
      })
      .finally(() => setAuthChecking(false));

    api
      .get("/system/status")
      .then((res) => setSystemStatus(res.data))
      .catch(() => setStatusError(true));

    fetchProducts();
  }, [fetchAssessments, fetchProducts, fetchSessions]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    window.location.href = "/login";
  };

  const handleSelectSession = (session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages.length > 0 ? session.messages : [WELCOME_MSG]);
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages([WELCOME_MSG]);
  };

  const handleDeleteSession = async (sessionId: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await api.delete(`/rag/sessions/${sessionId}`);
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (activeSessionId === sessionId) {
      handleNewChat();
    }
  };

  const handleSendMessage = async (queryText?: string) => {
    const textToSend = queryText || inputQuery;
    if (!textToSend.trim() || loadingChat) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: "user",
      content: textToSend,
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!queryText) setInputQuery("");
    setLoadingChat(true);

    try {
      const res = await api.post("/rag/ask", {
        query: textToSend,
        session_id: activeSessionId || undefined,
        patient_id: targetPatientId || undefined,
      });

      const aiMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        sender: "ai",
        content: res.data.answer,
        sources: res.data.sources,
        safety_alerts: res.data.safety_alerts,
        model_used: res.data.model_used,
        latency_ms: res.data.latency_ms,
      };

      setMessages((prev) => [...prev, aiMsg]);
      if (res.data.session_id && !activeSessionId) {
        setActiveSessionId(res.data.session_id);
      }
      fetchSessions();
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      const friendlyError =
        typeof detail === "string"
          ? detail
          : "Assistant temporarily unavailable. Please try again in a moment.";

      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: "ai",
          content: `⚠️ ${friendlyError}`,
        },
      ]);
    } finally {
      setLoadingChat(false);
    }
  };

  const handleAssessmentCompleted = (newAssessment: AssessmentRecord) => {
    setAssessments((prev) => [newAssessment, ...prev]);
    refreshProfile();
    if (selectedPatient && selectedPatient.id === newAssessment.patient_id) {
      setSelectedPatient((prev) =>
        prev
          ? {
              ...prev,
              dosha: newAssessment.dominant_dosha,
              vata_percentage: newAssessment.vata_percentage,
              pitta_percentage: newAssessment.pitta_percentage,
              kapha_percentage: newAssessment.kapha_percentage,
              bmi: newAssessment.bmi,
            }
          : prev
      );
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-[#0D7A5F] mx-auto" />
          <p className="text-slate-700 font-semibold">Loading McZEN Clinical Portal...</p>
        </div>
      </div>
    );
  }

  const badgeText = statusError
    ? "Status Unavailable"
    : systemStatus
    ? `${systemStatus.active_model} Active`
    : "Loading Model...";

  // Derive prompt suggestions dynamically from live DB food guidance tags
  const dynamicPrompts = foodTags.slice(0, 4).map((fg) => ({
    label: fg.health_tag.replace(/_/g, " "),
    query: `What formulations and dietary guidance help with ${fg.health_tag.replace(/_/g, " ")}?`,
  }));

  const tabs: { id: ActiveTab; label: string; shortLabel: string; icon: React.ReactNode; visible: boolean }[] = [
    { id: "chat", label: "Clinical Chat", shortLabel: "Chat", icon: <Stethoscope className="w-4 h-4" />, visible: true },
    { id: "labs", label: "Lab & OCR Scan", shortLabel: "Lab OCR", icon: <Microscope className="w-4 h-4" />, visible: true },
    { id: "catalog", label: "Catalog & Pharmacy", shortLabel: "Catalog", icon: <Pill className="w-4 h-4" />, visible: true },
    { id: "dosha", label: "Dosha & History", shortLabel: "Dosha", icon: <Activity className="w-4 h-4" />, visible: true },
    { id: "care_plans", label: "Care Plans & PDF", shortLabel: "Plans", icon: <CalendarCheck className="w-4 h-4" />, visible: true },
    { id: "roster", label: "Patient Roster", shortLabel: "Roster", icon: <Users className="w-4 h-4" />, visible: isClinician },
    { id: "admin", label: "Admin Console", shortLabel: "Admin", icon: <Settings className="w-4 h-4" />, visible: isAdmin },
  ];

  const visibleTabs = tabs.filter((t) => t.visible);

  return (
    <div className="min-h-screen bg-[#F4F7FB] text-slate-900 flex flex-col pb-20 md:pb-6">
      {/* High-Contrast Navy Header */}
      <header className="sticky top-0 z-40 bg-[#0F2942] text-white border-b border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between shadow-md print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-[#0D7A5F] rounded-xl flex items-center justify-center shadow">
            <Leaf className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
          </div>
          <div>
            <h1 className="font-extrabold text-lg sm:text-xl tracking-tight text-white flex items-center gap-2">
              McZEN<span className="text-amber-400">AI</span>
              <span className="hidden sm:inline-block text-[11px] px-2 py-0.5 rounded-full bg-white/15 text-emerald-200 font-semibold">
                Clinical CDSS v{systemStatus?.version || "2.0"}
              </span>
            </h1>
            <p className="text-[11px] text-slate-300 hidden sm:block">
              Ayurvedic Clinical Decision Support &amp; Screening OCR
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {selectedPatient && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 text-amber-200 text-xs font-bold">
              Patient: {selectedPatient.full_name}
              <button
                onClick={() => {
                  setSelectedPatient(null);
                  fetchAssessments();
                }}
                className="underline ml-1"
              >
                Reset
              </button>
            </div>
          )}

          <div className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/10 text-xs font-medium text-white">
            <User className="w-4 h-4 text-emerald-300" />
            <span className="max-w-[160px] truncate">{userProfile?.email}</span>
            <span className="uppercase px-2 py-0.5 bg-amber-400 text-slate-950 font-extrabold rounded-md text-[10px]">
              {userProfile?.role}
            </span>
          </div>

          <button
            onClick={handleLogout}
            className="p-2 rounded-xl text-slate-200 hover:text-white hover:bg-red-600/80 transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Desktop Navigation Tabs */}
      <div className="hidden md:flex max-w-7xl w-full mx-auto px-6 pt-4 items-center gap-2 overflow-x-auto no-scrollbar print:hidden">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
              activeTab === t.id
                ? "bg-[#0D7A5F] text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-300 hover:border-[#0D7A5F]"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <div className="lg:col-span-8">
          {activeTab === "chat" && (
            <div className="clinical-card rounded-2xl overflow-hidden h-[calc(100vh-210px)] min-h-[480px] flex">
              {/* Session History Rail */}
              <div className="hidden md:flex w-56 border-r border-slate-200 bg-slate-50 flex-col">
                <div className="p-3 border-b border-slate-200">
                  <button
                    onClick={handleNewChat}
                    className="w-full py-2 px-3 rounded-xl bg-[#0D7A5F] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#0B664F]"
                  >
                    <MessageSquarePlus className="w-4 h-4" /> New Consultation
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                    <History className="w-3 h-3" /> Saved Sessions
                  </div>
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      onClick={() => handleSelectSession(s)}
                      className={`group p-2.5 rounded-xl text-xs cursor-pointer flex items-center justify-between gap-1 transition-all ${
                        activeSessionId === s.id
                          ? "bg-emerald-100 text-[#0D7A5F] font-bold"
                          : "text-slate-700 hover:bg-slate-200/70"
                      }`}
                    >
                      <span className="truncate">{s.title}</span>
                      <button
                        onClick={(e) => handleDeleteSession(s.id, e)}
                        className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-red-600 p-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chat Column */}
              <div className="flex-1 flex flex-col bg-white">
                <div className="p-3.5 sm:p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Stethoscope className="w-5 h-5 text-[#0D7A5F]" />
                    <h2 className="font-bold text-slate-900 text-sm sm:text-base">
                      Clinical Decision Support Assistant
                    </h2>
                  </div>
                  <span className="text-xs text-slate-700 font-semibold flex items-center gap-1.5 bg-white px-2.5 py-1 rounded-full border border-slate-200">
                    <span className={`w-2 h-2 rounded-full ${statusError ? "bg-red-600" : "bg-emerald-600"}`} />
                    {badgeText}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-white">
                  <AnimatePresence initial={false}>
                    {messages.map((msg) => (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex gap-3 ${msg.sender === "user" ? "flex-row-reverse" : "flex-row"}`}
                      >
                        <div
                          className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 shadow-sm ${
                            msg.sender === "user" ? "bg-[#0F2942] text-white" : "bg-[#0D7A5F] text-white"
                          }`}
                        >
                          {msg.sender === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                        </div>

                        <div className="max-w-[85%] space-y-2">
                          <div
                            className={`p-3.5 sm:p-4 rounded-2xl text-sm leading-relaxed ${
                              msg.sender === "user"
                                ? "bg-[#0F2942] text-white rounded-tr-none"
                                : "bg-slate-50 border border-slate-200 text-slate-900 rounded-tl-none"
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          </div>

                          {msg.safety_alerts && msg.safety_alerts.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.safety_alerts.map((a, idx) => (
                                <span
                                  key={idx}
                                  title={a.reason}
                                  className={`text-[11px] px-2.5 py-0.5 rounded-lg font-bold flex items-center gap-1 border ${
                                    a.severity === "SAFE"
                                      ? "bg-emerald-50 text-emerald-900 border-emerald-300"
                                      : a.severity === "CAUTION"
                                      ? "bg-amber-50 text-amber-900 border-amber-300"
                                      : "bg-red-50 text-red-900 border-red-300"
                                  }`}
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  {a.product_name}: {a.severity}
                                </span>
                              ))}
                            </div>
                          )}

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-0.5">
                              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                                <BookOpen className="w-3.5 h-3.5 text-amber-700" /> Sources:
                              </span>
                              {msg.sources.map((s, idx) => (
                                <span
                                  key={`${s.id}-${idx}`}
                                  className="text-xs px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-300 font-semibold flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3 h-3 text-amber-700" />
                                  {s.name} ({Math.round(s.relevance_score * 100)}%)
                                </span>
                              ))}
                            </div>
                          )}

                          {msg.model_used && (
                            <p className="text-[11px] font-medium text-slate-500">
                              Model: {msg.model_used} {msg.latency_ms ? `• ${msg.latency_ms} ms` : ""}
                            </p>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  {loadingChat && (
                    <div className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-[#0D7A5F] text-white flex items-center justify-center">
                        <Bot className="w-4 h-4" />
                      </div>
                      <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-2xl flex items-center gap-3">
                        <Loader2 className="w-4 h-4 animate-spin text-[#0D7A5F]" />
                        <span className="text-xs text-slate-700 font-semibold">
                          Searching Knowledge Vectors &amp; Screening Safety...
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Dynamic Prompt Suggestions from DB Tags */}
                {dynamicPrompts.length > 0 && (
                  <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center gap-2 overflow-x-auto text-xs no-scrollbar">
                    <span className="text-slate-600 font-bold whitespace-nowrap flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-amber-700" /> Topics:
                    </span>
                    {dynamicPrompts.map((dp) => (
                      <button
                        key={dp.label}
                        onClick={() => handleSendMessage(dp.query)}
                        className="px-3 py-1 rounded-full bg-white border border-slate-300 text-slate-800 font-semibold hover:border-[#0D7A5F] hover:text-[#0D7A5F] whitespace-nowrap capitalize"
                      >
                        {dp.label}
                      </button>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="p-3 sm:p-4 bg-white border-t border-slate-200 flex gap-2"
                >
                  <input
                    type="text"
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder="Ask about formulations, safety flags, or dietary guidance..."
                    className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]"
                    disabled={loadingChat}
                  />
                  <button
                    type="submit"
                    disabled={loadingChat || !inputQuery.trim()}
                    className="px-4 sm:px-5 bg-[#0D7A5F] hover:bg-[#0B664F] text-white rounded-xl font-bold text-sm flex items-center justify-center disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "dosha" && (
            <div className="space-y-4">
              <div className="clinical-card p-5 rounded-2xl flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">Longitudinal Dosha &amp; Wellness History</h2>
                  <p className="text-xs text-slate-600">Completed constitutional assessments and clinical recommendations</p>
                </div>
                <button
                  onClick={() => setAssessmentModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-[#0D7A5F] text-white text-xs font-bold hover:bg-[#0B664F]"
                >
                  New Assessment
                </button>
              </div>

              {assessments.length === 0 ? (
                <div className="clinical-card p-8 rounded-2xl text-center text-xs text-slate-600">
                  No completed assessments yet. Click &quot;Take Assessment&quot; to determine your Prakriti constitution.
                </div>
              ) : (
                assessments.map((a) => (
                  <div key={a.id} className="clinical-card p-5 rounded-2xl space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-[#0D7A5F]">
                        Dominant Constitution: {a.dominant_dosha}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        Vata {a.vata_percentage}% • Pitta {a.pitta_percentage}% • Kapha {a.kapha_percentage}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">Sleep Score: <strong>{a.sleep_score}</strong></div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">Nutrition Score: <strong>{a.nutrition_score}</strong></div>
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">Risk Score: <strong>{a.disease_risk_score}</strong></div>
                    </div>
                    {a.ai_summary && <p className="text-xs text-slate-800 leading-relaxed">{a.ai_summary}</p>}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "labs" && <LabAnalyzerPanel targetPatientId={targetPatientId} />}

          {activeTab === "catalog" && (
            <CatalogAndPharmacyPanel
              products={products}
              pharmacyProducts={pharmacyProducts}
              onSelectProduct={(p) => setDetailProduct(p)}
              onSelectPharmacy={(pp) => setDetailPharmacy(pp)}
            />
          )}

          {activeTab === "care_plans" && (
            <CarePlanPanel
              userRole={userProfile?.role || "PATIENT"}
              targetPatientId={targetPatientId}
            />
          )}

          {activeTab === "roster" && isClinician && (
            <ClinicianRosterPanel
              selectedPatientId={targetPatientId}
              onSelectPatient={(p) => {
                setSelectedPatient(p);
                fetchAssessments(p.id);
              }}
            />
          )}

          {activeTab === "admin" && isAdmin && (
            <AdminConsolePanel products={products} onRefreshProducts={fetchProducts} />
          )}
        </div>

        {/* Right Sidebar (4 cols) */}
        <div className="lg:col-span-4 space-y-6 print:hidden">
          <DoshaAnalyticsCard
            profile={targetPatientProfile}
            latestAssessment={assessments[0] || null}
            onOpenAssessment={() => setAssessmentModalOpen(true)}
          />

          <div className="clinical-card p-5 rounded-2xl space-y-4">
            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
              <Leaf className="w-5 h-5 text-[#0D7A5F]" />
              Embedded Formulations ({products.length})
            </h3>

            {loadingProducts ? (
              <div className="flex items-center justify-center py-6 text-xs text-slate-600 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#0D7A5F]" />
                Fetching Live Database Knowledge...
              </div>
            ) : productError ? (
              <p className="text-xs text-red-700 font-semibold text-center py-4">
                Unable to load formulations. Please try again.
              </p>
            ) : products.length > 0 ? (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setDetailProduct(p)}
                    className="w-full text-left p-3 bg-slate-50 rounded-xl border border-slate-200 hover:border-[#0D7A5F] transition-all space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-sm text-slate-900 truncate">{p.name}</h4>
                      {p.category && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-bold shrink-0">
                          {p.category}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {p.description || p.benefits || p.ingredients}
                    </p>
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600 text-center py-4">
                No formulations found in knowledge base.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Bottom App Bar (Android / Phone UX) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0F2942] text-white border-t border-slate-800 flex items-center justify-around py-2 px-1 shadow-lg print:hidden">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-bold transition-colors ${
              activeTab === t.id ? "bg-[#0D7A5F] text-white" : "text-slate-300"
            }`}
          >
            {t.icon}
            <span>{t.shortLabel}</span>
          </button>
        ))}
      </nav>

      <DoshaAssessmentModal
        isOpen={assessmentModalOpen}
        onClose={() => setAssessmentModalOpen(false)}
        existingProfile={targetPatientProfile}
        targetPatientId={targetPatientId}
        onCompleted={handleAssessmentCompleted}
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
