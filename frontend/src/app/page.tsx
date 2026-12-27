"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Leaf, Activity, Stethoscope, Sparkles, LayoutDashboard, Microscope, ShieldCheck } from "lucide-react";

export default function Home() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    if (localStorage.getItem("token")) {
      setIsLoggedIn(true);
    }
  }, []);

  return (
    <main className="min-h-screen bg-[#F4F7FB] text-slate-900">
      <nav className="sticky top-0 z-50 bg-[#0F2942] text-white border-b border-slate-800 px-4 sm:px-8 py-4 flex justify-between items-center shadow-md">
        <div className="flex items-center gap-2.5 font-extrabold text-xl sm:text-2xl tracking-tight">
          <div className="w-9 h-9 rounded-xl bg-[#0D7A5F] flex items-center justify-center">
            <Leaf className="w-5 h-5 text-white" />
          </div>
          <span>
            McZEN<span className="text-amber-400">AI</span>
          </span>
        </div>

        <div className="flex gap-3">
          {isLoggedIn ? (
            <a
              href="/dashboard"
              className="px-5 py-2 rounded-xl font-bold text-sm text-white bg-[#0D7A5F] hover:bg-[#0B664F] flex items-center gap-2 transition-colors"
            >
              <LayoutDashboard className="w-4 h-4" />
              Open Portal
            </a>
          ) : (
            <>
              <a
                href="/login"
                className="px-4 py-2 rounded-xl font-bold text-sm text-white border border-white/30 hover:bg-white/10 transition-colors"
              >
                Sign In
              </a>
              <a
                href="/register"
                className="px-5 py-2 rounded-xl font-bold text-sm text-white bg-[#0D7A5F] hover:bg-[#0B664F] transition-colors"
              >
                Get Started
              </a>
            </>
          )}
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="text-center max-w-4xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <span className="px-4 py-1.5 rounded-full border border-[#0D7A5F]/30 bg-emerald-50 text-[#0D7A5F] text-xs sm:text-sm font-bold inline-flex items-center gap-2 mb-6">
              <Sparkles className="w-4 h-4" />
              3-Portal Clinical Nutrition &amp; Ayurvedic Decision Support
            </span>
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-[#0F2942] mb-6 leading-tight">
              Clinical Precision.<br />
              <span className="text-[#0D7A5F]">Ayurvedic Intelligence.</span>
            </h1>
            <p className="text-base sm:text-xl text-slate-700 mb-10 max-w-2xl mx-auto leading-relaxed">
              Experience the world&apos;s most advanced clinical decision support system — combining phone-camera Lab &amp; Screening OCR, safety guardrails, Prakriti profiling, and evidence-grounded care plans.
            </p>

            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <a
                href={isLoggedIn ? "/dashboard" : "/register"}
                className="px-8 py-3.5 rounded-xl font-bold text-white bg-[#0D7A5F] hover:bg-[#0B664F] shadow-md transition-colors text-center"
              >
                {isLoggedIn ? "Open Clinical Dashboard" : "Create Clinical Account"}
              </a>
              <a
                href={isLoggedIn ? "/dashboard" : "/login"}
                className="px-8 py-3.5 rounded-xl font-bold text-[#0F2942] bg-white border border-slate-300 hover:bg-slate-50 shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Stethoscope className="w-5 h-5 text-[#0D7A5F]" />
                {isLoggedIn ? "Consult AI Assistant" : "Doctor / Patient Sign In"}
              </a>
            </div>
          </motion.div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16">
          <div className="clinical-card p-7 rounded-2xl space-y-3">
            <div className="w-12 h-12 bg-emerald-100 rounded-xl flex items-center justify-center">
              <Microscope className="w-6 h-6 text-[#0D7A5F]" />
            </div>
            <h3 className="text-lg font-bold text-[#0F2942]">Camera Lab &amp; Oncology OCR</h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Scan blood panels, pathology, or early-stage screening reports from your phone camera for instant triage, doctor escalation alerts, and supportive guidance.
            </p>
          </div>

          <div className="clinical-card p-7 rounded-2xl space-y-3">
            <div className="w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center">
              <Activity className="w-6 h-6 text-amber-800" />
            </div>
            <h3 className="text-lg font-bold text-[#0F2942]">12-Domain Dosha Engine</h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Weighted constitutional evaluation computing Vata, Pitta, and Kapha ratios, BMI, sleep, nutrition, and metabolic risk indices with zero fabricated defaults.
            </p>
          </div>

          <div className="clinical-card p-7 rounded-2xl space-y-3">
            <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-[#0F2942]" />
            </div>
            <h3 className="text-lg font-bold text-[#0F2942]">Safety &amp; Contraindication Guardrails</h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              Screens company formulations and OTC options against allergies, medications, pregnancy, pediatric age, and hormone-sensitive screening flags.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
