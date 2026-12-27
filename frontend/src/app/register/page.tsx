"use client";

import { useState } from "react";
import { UserPlus, Mail, Lock, UserCircle, Leaf } from "lucide-react";
import api from "@/lib/api";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("PATIENT");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      await api.post("/auth/register", {
        full_name: fullName.trim() || undefined,
        email,
        password,
        role,
      });
      setSuccess(true);
      setTimeout(() => {
        window.location.href = "/login";
      }, 1500);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Failed to register");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0F2942] p-4">
        <div className="w-full max-w-md p-8 bg-white rounded-2xl text-center shadow-2xl text-slate-900">
          <div className="w-14 h-14 bg-[#0D7A5F] rounded-full flex items-center justify-center mx-auto mb-4">
            <UserPlus className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-xl font-bold text-[#0F2942] mb-2">Account Created!</h2>
          <p className="text-sm text-slate-600">Redirecting you to sign in...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0F2942] p-4">
      <div className="w-full max-w-md p-7 sm:p-8 bg-white rounded-2xl shadow-2xl border border-slate-200 text-slate-900">
        <div className="text-center mb-6">
          <div className="w-14 h-14 bg-[#0D7A5F] rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-md">
            <Leaf className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0F2942]">Join McZEN AI</h2>
          <p className="text-sm text-slate-600 mt-1">Create your clinical or patient account</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-300 text-red-800 p-3 rounded-xl mb-5 text-xs font-semibold text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Full Name</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="block w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]"
              placeholder="Enter your full name"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Account Type</label>
            <div className="relative">
              <UserCircle className="h-4 w-4 text-slate-400 absolute left-3 top-3.5" />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-xl bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]"
              >
                <option value="PATIENT">Patient Portal (/patient)</option>
                <option value="DOCTOR">Doctor / Clinician Portal (/doctor)</option>
                <option value="SPECIALIST">Ayurvedic &amp; Nutrition Specialist (/specialist)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-xl bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]"
                placeholder="user@example.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Password (min 6 chars)</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3.5" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="block w-full pl-10 pr-3 py-2.5 border border-slate-300 rounded-xl bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#0D7A5F]"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl text-sm font-bold text-white bg-[#0D7A5F] hover:bg-[#0B664F] transition-colors disabled:opacity-60"
          >
            <UserPlus className="w-4 h-4" />
            {loading ? "Creating account..." : "Create Account"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-600">
          Already have an account?{" "}
          <a href="/login" className="font-bold text-[#0D7A5F] hover:underline">
            Sign in
          </a>
        </p>
      </div>
    </div>
  );
}
