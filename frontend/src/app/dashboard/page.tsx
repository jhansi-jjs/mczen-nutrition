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
} from "lucide-react";
import api from "@/lib/api";
import {
  AssessmentRecord,
  ChatMessage,
  ChatSession,
  PatientProfile,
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

type ActiveTab = "chat" | "dosha" | "labs" | "care_plans" | "roster" | "admin";

const WELCOME_MSG: ChatMessage = {
  id: "welcome",
  sender: "ai",
  content:
    "Namaste! I am **McZEN AI**, your Ayurvedic Clinical Decision Support assistant. Ask me about herbal formulations, clinical safety interactions, dietary guidance, or lab-aligned nutrition.",
};

export default function DashboardPage() {
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus | null>(null);
  const [statusError, setStatusError] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productError, setProductError] = useState(false);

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
    api
      .get("/products")
      .then((res) => setProducts(res.data || []))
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
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-black flex items-center justify-center">
        <div className="text-center space-y-4">
          <Loader2 className="w-10 h-10 animate-spin text-mczen-green mx-auto" />
          <p className="text-gray-600 dark:text-gray-400 font-medium">Loading McZEN Clinical Portal...</p>
        </div>
      </div>
    );
  }

  const badgeText = statusError
    ? "Status Unavailable"
    : systemStatus
    ? `${systemStatus.active_model} Active`
    : "Loading Model...";

  const tabs: { id: ActiveTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
    { id: "chat", label: "Clinical Chat", icon: <Stethoscope className="w-4 h-4" />, visible: true },
    { id: "dosha", label: "Dosha & History", icon: <Activity className="w-4 h-4" />, visible: true },
    { id: "labs", label: "Lab Analyzer", icon: <Microscope className="w-4 h-4" />, visible: true },
    { id: "care_plans", label: "Care Plans & PDF", icon: <CalendarCheck className="w-4 h-4" />, visible: true },
    { id: "roster", label: "Patient Roster", icon: <Users className="w-4 h-4" />, visible: isClinician },
    { id: "admin", label: "Admin Console", icon: <Settings className="w-4 h-4" />, visible: isAdmin },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#E6F4EA]/40 via-[#F8F9FA] to-[#F8F9FA] dark:from-black dark:to-gray-950 flex flex-col">
      {/* Header */}
      <header className="glass sticky top-0 z-40 border-b border-gray-200/50 dark:border-gray-800 px-4 sm:px-6 py-3 flex items-center justify-between print:hidden">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-mczen-green rounded-xl flex items-center justify-center shadow-lg shadow-mczen-green/30">
            <Leaf className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="font-extrabold text-xl tracking-tight text-gray-900 dark:text-white flex items-center gap-2">
              McZEN<span className="text-mczen-gold">AI</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-mczen-green/10 text-mczen-green border border-mczen-green/20 font-semibold">
                Clinical CDSS v{systemStatus?.version || "2.0"}
              </span>
            </h1>
            <p className="text-xs text-gray-500">Ayurvedic Clinical Decision Support & Personalized Nutrition</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {selectedPatient && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1 rounded-full bg-mczen-gold/15 text-mczen-gold text-xs font-bold">
              Patient Context: {selectedPatient.full_name}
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

          <div className="hidden sm:flex items-center gap-3 px-3 py-1.5 rounded-full bg-gray-100 dark:bg-gray-800 text-xs font-medium text-gray-700 dark:text-gray-200">
            <User className="w-4 h-4 text-mczen-green" />
            <span>{userProfile?.email}</span>
            <span className="capitalize px-2 py-0.5 bg-mczen-gold/20 text-mczen-gold font-bold rounded-md">
              {userProfile?.role}
            </span>
          </div>

          <button
            onClick={handleLogout}
            className="p-2.5 rounded-xl text-gray-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            title="Sign Out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Sub-navigation Tabs */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4 flex items-center gap-2 overflow-x-auto no-scrollbar print:hidden">
        {tabs
          .filter((t) => t.visible)
          .map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all ${
                activeTab === t.id
                  ? "bg-mczen-green text-white shadow-md shadow-mczen-green/20"
                  : "glass text-gray-600 dark:text-gray-300 hover:border-mczen-green/40"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
      </div>

      {/* Main Workspace */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Main Area (8 cols) */}
        <div className="lg:col-span-8">
          {activeTab === "chat" && (
            <div className="glass rounded-3xl overflow-hidden border border-gray-200/50 dark:border-gray-800 shadow-xl h-[calc(100vh-200px)] flex">
              {/* Session History Rail */}
              <div className="hidden md:flex w-56 border-r border-gray-200/50 dark:border-gray-800 bg-white/30 dark:bg-black/20 flex-col">
                <div className="p-3 border-b border-gray-200/50 dark:border-gray-800">
                  <button
                    onClick={handleNewChat}
                    className="w-full py-2 px-3 rounded-xl bg-mczen-green text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-mczen-green/90"
                  >
                    <MessageSquarePlus className="w-4 h-4" /> New Consultation
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400 flex items-center gap-1">
                    <History className="w-3 h-3" /> Saved Sessions
                  </div>
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      onClick={() => handleSelectSession(s)}
                      className={`group p-2.5 rounded-xl text-xs cursor-pointer flex items-center justify-between gap-1 transition-all ${
                        activeSessionId === s.id
                          ? "bg-mczen-green/15 text-mczen-green font-semibold"
                          : "text-gray-600 dark:text-gray-300 hover:bg-gray-100/60 dark:hover:bg-gray-800/40"
                      }`}
                    >
                      <span className="truncate">{s.title}</span>
                      <button
                        onClick={(e) => handleDeleteSession(s.id, e)}
                        className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 p-0.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chat Column */}
              <div className="flex-1 flex flex-col">
                <div className="p-4 border-b border-gray-200/50 dark:border-gray-800 bg-white/40 dark:bg-black/40 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Stethoscope className="w-5 h-5 text-mczen-green" />
                    <h2 className="font-bold text-gray-900 dark:text-white text-sm sm:text-base">
                      Clinical Decision Support Assistant
                    </h2>
                  </div>
                  <span className="text-xs text-gray-500 flex items-center gap-1.5 font-medium">
                    <span className={`w-2 h-2 rounded-full ${statusError ? "bg-red-500" : "bg-green-500 animate-pulse"}`} />
                    {badgeText}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
                  <AnimatePresence initial={false}>
                    {messages.map((msg) => (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`flex gap-3 ${msg.sender === "user" ? "flex-row-reverse" : "flex-row"}`}
                      >
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 shadow-md ${
                            msg.sender === "user" ? "bg-mczen-gold text-white" : "bg-mczen-green text-white"
                          }`}
                        >
                          {msg.sender === "user" ? <User className="w-5 h-5" /> : <Bot className="w-5 h-5" />}
                        </div>

                        <div className="max-w-[85%] space-y-2">
                          <div
                            className={`p-4 rounded-2xl text-sm leading-relaxed shadow-sm ${
                              msg.sender === "user"
                                ? "bg-mczen-green text-white rounded-tr-none"
                                : "bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 text-gray-800 dark:text-gray-100 rounded-tl-none"
                            }`}
                          >
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          </div>

                          {/* Safety Screening Alerts */}
                          {msg.safety_alerts && msg.safety_alerts.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.safety_alerts.map((a, idx) => (
                                <span
                                  key={idx}
                                  title={a.reason}
                                  className={`text-[11px] px-2.5 py-0.5 rounded-lg font-semibold flex items-center gap-1 border ${
                                    a.severity === "SAFE"
                                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                      : a.severity === "CAUTION"
                                      ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                                      : "bg-red-500/10 text-red-600 border-red-500/20"
                                  }`}
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  {a.product_name}: {a.severity}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Grounded Sources with Real Cosine Similarity */}
                          {msg.sources && msg.sources.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-0.5">
                              <span className="text-xs text-gray-400 flex items-center gap-1">
                                <BookOpen className="w-3 h-3 text-mczen-gold" /> Sources:
                              </span>
                              {msg.sources.map((s, idx) => (
                                <span
                                  key={`${s.id}-${idx}`}
                                  className="text-xs px-2.5 py-1 rounded-lg bg-mczen-gold/10 text-mczen-gold border border-mczen-gold/20 font-medium flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3 h-3 text-mczen-gold" />
                                  {s.name} ({Math.round(s.relevance_score * 100)}%)
                                </span>
                              ))}
                            </div>
                          )}

                          {msg.model_used && (
                            <p className="text-[10px] text-gray-400">
                              Model: {msg.model_used} {msg.latency_ms ? `• ${msg.latency_ms} ms` : ""}
                            </p>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  {loadingChat && (
                    <div className="flex gap-3">
                      <div className="w-9 h-9 rounded-full bg-mczen-green text-white flex items-center justify-center">
                        <Bot className="w-5 h-5" />
                      </div>
                      <div className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 p-4 rounded-2xl flex items-center gap-3">
                        <Loader2 className="w-4 h-4 animate-spin text-mczen-green" />
                        <span className="text-xs text-gray-500 font-medium">
                          Searching Knowledge Vectors & Safety Screening...
                        </span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Quick Prompts */}
                <div className="px-4 py-2 bg-gray-50/50 dark:bg-gray-900/50 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2 overflow-x-auto text-xs no-scrollbar">
                  <span className="text-gray-400 font-medium whitespace-nowrap flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-mczen-gold" /> Try:
                  </span>
                  <button
                    onClick={() => handleSendMessage("What do you recommend for gut health, bloating, and digestion?")}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-mczen-green whitespace-nowrap"
                  >
                    🌱 Gut Health & Diet
                  </button>
                  <button
                    onClick={() => handleSendMessage("Recommend stress relief and sleep support with foods to favor.")}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-mczen-green whitespace-nowrap"
                  >
                    ☕ Stress & Sleep
                  </button>
                  <button
                    onClick={() => handleSendMessage("What supports hormonal balance or PCOS/menopause safely?")}
                    className="px-3 py-1.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 hover:border-mczen-green whitespace-nowrap"
                  >
                    ⚖️ Hormonal Balance
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="p-4 bg-white dark:bg-black border-t border-gray-200/50 dark:border-gray-800 flex gap-2"
                >
                  <input
                    type="text"
                    value={inputQuery}
                    onChange={(e) => setInputQuery(e.target.value)}
                    placeholder="Ask McZEN AI about formulations, safety alerts, or dietary guidance..."
                    className="flex-1 bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-mczen-green"
                    disabled={loadingChat}
                  />
                  <button
                    type="submit"
                    disabled={loadingChat || !inputQuery.trim()}
                    className="px-5 bg-mczen-green hover:bg-mczen-green/90 text-white rounded-xl font-medium text-sm flex items-center justify-center disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}

          {activeTab === "dosha" && (
            <div className="space-y-4">
              <div className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 flex items-center justify-between">
                <div>
                  <h2 className="font-bold text-gray-900 dark:text-white">Longitudinal Dosha & Wellness History</h2>
                  <p className="text-xs text-gray-500">Completed constitutional assessments and clinical recommendations</p>
                </div>
                <button
                  onClick={() => setAssessmentModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-mczen-gold text-white text-xs font-bold hover:bg-mczen-gold/90"
                >
                  New Assessment
                </button>
              </div>

              {assessments.length === 0 ? (
                <div className="glass p-8 rounded-3xl text-center text-xs text-gray-500">
                  No completed assessments yet. Click &quot;Take Assessment&quot; to determine your Prakriti constitution.
                </div>
              ) : (
                assessments.map((a) => (
                  <div key={a.id} className="glass p-5 rounded-3xl border border-gray-200/50 dark:border-gray-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-mczen-green">
                        Dominant Constitution: {a.dominant_dosha}
                      </span>
                      <span className="text-xs text-gray-400">
                        Vata {a.vata_percentage}% • Pitta {a.pitta_percentage}% • Kapha {a.kapha_percentage}%
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div className="p-2.5 rounded-xl bg-white/60 dark:bg-gray-900/60">Sleep Score: <strong>{a.sleep_score}</strong></div>
                      <div className="p-2.5 rounded-xl bg-white/60 dark:bg-gray-900/60">Nutrition Score: <strong>{a.nutrition_score}</strong></div>
                      <div className="p-2.5 rounded-xl bg-white/60 dark:bg-gray-900/60">Risk Score: <strong>{a.disease_risk_score}</strong></div>
                    </div>
                    {a.ai_summary && <p className="text-xs text-gray-700 dark:text-gray-300">{a.ai_summary}</p>}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "labs" && <LabAnalyzerPanel targetPatientId={targetPatientId} />}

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

          <div className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 shadow-xl space-y-4">
            <h3 className="font-bold text-gray-900 dark:text-white text-base flex items-center gap-2">
              <Leaf className="w-5 h-5 text-mczen-green" />
              Embedded Formulations ({products.length})
            </h3>

            {loadingProducts ? (
              <div className="flex items-center justify-center py-6 text-xs text-gray-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-mczen-green" />
                Fetching Live Database Knowledge...
              </div>
            ) : productError ? (
              <p className="text-xs text-red-400 text-center py-4">
                Unable to load formulations. Please try again.
              </p>
            ) : products.length > 0 ? (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 bg-white/60 dark:bg-gray-900/60 rounded-xl border border-gray-100 dark:border-gray-800 hover:border-mczen-green/30 transition-all space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-sm text-gray-900 dark:text-white truncate">
                        {p.name}
                      </h4>
                      {p.category && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-mczen-green/10 text-mczen-green font-medium shrink-0 border border-mczen-green/20">
                          {p.category}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 line-clamp-2">
                      {p.benefits || p.ingredients}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400 text-center py-4">
                No formulations found in knowledge base.
              </p>
            )}
          </div>
        </div>
      </div>

      <DoshaAssessmentModal
        isOpen={assessmentModalOpen}
        onClose={() => setAssessmentModalOpen(false)}
        existingProfile={targetPatientProfile}
        targetPatientId={targetPatientId}
        onCompleted={handleAssessmentCompleted}
      />
    </div>
  );
}
