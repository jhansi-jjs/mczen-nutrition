"use client";

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Leaf, Activity, Stethoscope, Sparkles, LayoutDashboard } from "lucide-react";

export default function Home() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useEffect(() => {
    if (localStorage.getItem("token")) {
      setIsLoggedIn(true);
    }
  }, []);
  return (
    <main className="min-h-screen relative overflow-hidden bg-gradient-to-br from-[#E6F4EA] to-[#F8F9FA] dark:from-mczen-dark dark:to-black">
      {/* Animated Background Elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0">
        <motion.div
          animate={{ y: [0, -20, 0], opacity: [0.3, 0.6, 0.3] }}
          transition={{ repeat: Infinity, duration: 8, ease: "easeInOut" }}
          className="absolute -top-20 -left-20 w-96 h-96 bg-mczen-green rounded-full mix-blend-multiply filter blur-[100px] opacity-30"
        />
        <motion.div
          animate={{ y: [0, 30, 0], opacity: [0.2, 0.5, 0.2] }}
          transition={{ repeat: Infinity, duration: 10, ease: "easeInOut", delay: 1 }}
          className="absolute top-40 right-20 w-[30rem] h-[30rem] bg-mczen-gold rounded-full mix-blend-multiply filter blur-[120px] opacity-20"
        />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-32 pb-16">
        <nav className="fixed top-0 left-0 right-0 z-50 glass border-b-0 rounded-b-3xl mx-4 mt-4 px-6 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2 text-mczen-green font-bold text-2xl tracking-tighter">
            <Leaf className="w-8 h-8 text-mczen-gold" />
            McZEN<span className="text-mczen-gold">AI</span>
          </div>
          <div className="hidden md:flex gap-8 font-medium text-sm text-gray-600 dark:text-gray-300">
            <a href="#features" className="hover:text-mczen-green transition-colors">Features</a>
            <a href="#science" className="hover:text-mczen-green transition-colors">Science</a>
            <a href="#about" className="hover:text-mczen-green transition-colors">About</a>
          </div>
          <div className="flex gap-4">
            {isLoggedIn ? (
              <a href="/dashboard" className="px-6 py-2 rounded-full font-medium text-white bg-mczen-green shadow-lg shadow-mczen-green/30 hover:shadow-mczen-green/50 flex items-center gap-2 transition-all">
                <LayoutDashboard className="w-4 h-4" />
                Go to Dashboard
              </a>
            ) : (
              <>
                <a href="/login" className="px-6 py-2 rounded-full font-medium text-mczen-green bg-mczen-green/10 hover:bg-mczen-green/20 transition-all">
                  Login
                </a>
                <a href="/register" className="px-6 py-2 rounded-full font-medium text-white bg-mczen-green shadow-lg shadow-mczen-green/30 hover:shadow-mczen-green/50 hover:-translate-y-0.5 transition-all">
                  Get Started
                </a>
              </>
            )}
          </div>
        </nav>

        {/* Hero Section */}
        <div className="text-center mt-20 max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="px-4 py-1.5 rounded-full border border-mczen-green/20 bg-mczen-green/5 text-mczen-green text-sm font-semibold tracking-wide inline-flex items-center gap-2 mb-6">
              <Sparkles className="w-4 h-4" />
              The New Wave of Wellness
            </span>
            <h1 className="text-6xl md:text-8xl font-extrabold tracking-tight text-gray-900 dark:text-white mb-8 leading-tight">
              Ancient Wisdom.<br/>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-mczen-green to-mczen-gold">
                Modern Intelligence.
              </span>
            </h1>
            <p className="text-xl text-gray-600 dark:text-gray-400 mb-10 max-w-2xl mx-auto leading-relaxed">
              Experience the world&apos;s most advanced AI-powered Ayurvedic clinical decision support and personalized wellness platform.
            </p>
            
            <div className="flex justify-center gap-6">
              <a href={isLoggedIn ? "/dashboard" : "/register"} className="px-8 py-4 rounded-full font-semibold text-white bg-mczen-green shadow-xl shadow-mczen-green/20 hover:scale-105 transition-transform inline-block">
                {isLoggedIn ? "Open AI Portal" : "Start Health Assessment"}
              </a>
              <a href={isLoggedIn ? "/dashboard" : "/login"} className="px-8 py-4 rounded-full font-semibold text-mczen-green bg-white shadow-xl hover:scale-105 transition-transform flex items-center gap-2 border border-gray-100">
                <Stethoscope className="w-5 h-5" />
                {isLoggedIn ? "Clinical Assistant" : "For Doctors"}
              </a>
            </div>
          </motion.div>
        </div>

        {/* Premium Cards Grid */}
        <motion.div 
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="grid md:grid-cols-3 gap-8 mt-32"
        >
          <div className="glass p-8 rounded-[2rem] hover:-translate-y-2 transition-transform duration-300">
            <div className="w-14 h-14 bg-mczen-green/10 rounded-2xl flex items-center justify-center mb-6">
              <Activity className="w-7 h-7 text-mczen-green" />
            </div>
            <h3 className="text-xl font-bold mb-3 text-gray-900">AI Diagnostics</h3>
            <p className="text-gray-600">Advanced OCR and NLP to analyze your lab reports and instantly generate Ayurvedic risk scores and metabolic insights.</p>
          </div>
          
          <div className="glass p-8 rounded-[2rem] hover:-translate-y-2 transition-transform duration-300 border-mczen-gold/20 shadow-mczen-gold/5">
            <div className="w-14 h-14 bg-mczen-gold/10 rounded-2xl flex items-center justify-center mb-6">
              <Leaf className="w-7 h-7 text-mczen-gold" />
            </div>
            <h3 className="text-xl font-bold mb-3 text-gray-900">Dosha Prediction</h3>
            <p className="text-gray-600">Discover your unique body constitution (Vata, Pitta, Kapha) with our scientifically validated multimodal assessment engine.</p>
          </div>

          <div className="glass p-8 rounded-[2rem] hover:-translate-y-2 transition-transform duration-300">
            <div className="w-14 h-14 bg-mczen-green/10 rounded-2xl flex items-center justify-center mb-6">
              <Sparkles className="w-7 h-7 text-mczen-green" />
            </div>
            <h3 className="text-xl font-bold mb-3 text-gray-900">Personalized Plan</h3>
            <p className="text-gray-600">Receive dynamically generated meal plans, yoga routines, and McZEN product recommendations tailored to your goals.</p>
          </div>
        </motion.div>
      </div>
    </main>
  );
}
