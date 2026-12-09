"use client";

import { useState } from "react";
import { LogIn, Mail, Lock, Leaf } from "lucide-react";
import api from "@/lib/api";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const formData = new URLSearchParams();
      formData.append("username", email);
      formData.append("password", password);

      const res = await api.post("/auth/login", formData, {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });

      localStorage.setItem("token", res.data.access_token);
      window.location.href = "/dashboard";
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0F2942] p-4">
      <div className="w-full max-w-md p-7 sm:p-8 bg-white rounded-2xl shadow-2xl border border-slate-200 text-slate-900">
        <div className="text-center mb-7">
          <div className="w-14 h-14 bg-[#0D7A5F] rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-md">
            <Leaf className="w-7 h-7 text-white" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#0F2942]">Welcome Back to McZEN AI</h2>
          <p className="text-sm text-slate-600 mt-1">Sign in to your clinical portal</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-300 text-red-800 p-3 rounded-xl mb-5 text-xs font-semibold text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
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
                placeholder="doctor@mczen.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-3.5" />
              <input
                type="password"
                required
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
            <LogIn className="w-4 h-4" />
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-600">
          Don&apos;t have an account?{" "}
          <a href="/register" className="font-bold text-[#0D7A5F] hover:underline">
            Sign up now
          </a>
        </p>
      </div>
    </div>
  );
}
