"use client";

import { useState, useEffect, useCallback } from "react";
import { ShieldCheck, RefreshCw, Plus, Trash2, Activity, Loader2 } from "lucide-react";
import api from "@/lib/api";
import { Product } from "@/types/clinical";

interface Metrics {
  db_backend: string;
  avg_llm_latency_ms: number | null;
  counts: Record<string, number>;
}

interface AuditEntry {
  id: number;
  user_email?: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  created_at?: string;
}

interface Props {
  products: Product[];
  onRefreshProducts: () => void;
}

export default function AdminConsolePanel({ products, onRefreshProducts }: Props) {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [reindexing, setReindexing] = useState(false);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [benefits, setBenefits] = useState("");
  const [usage, setUsage] = useState("");
  const [healthTags, setHealthTags] = useState("");

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, lRes] = await Promise.all([
        api.get("/admin/metrics"),
        api.get("/admin/audit-logs?limit=25"),
      ]);
      setMetrics(mRes.data);
      setLogs(lRes.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await api.post("/products", {
      name,
      category,
      ingredients,
      benefits,
      usage,
      health_tags: healthTags,
    });
    setName("");
    setCategory("");
    setIngredients("");
    setBenefits("");
    setUsage("");
    setHealthTags("");
    onRefreshProducts();
    loadAdminData();
  };

  const handleDeleteProduct = async (id: number) => {
    await api.delete(`/products/${id}`);
    onRefreshProducts();
    loadAdminData();
  };

  const handleReindex = async () => {
    setReindexing(true);
    try {
      await api.post("/products/reindex");
      onRefreshProducts();
      loadAdminData();
    } finally {
      setReindexing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Telemetry */}
      <div className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-mczen-green" />
            Platform Telemetry & Vector Knowledge Admin
          </h2>
          <button
            onClick={handleReindex}
            disabled={reindexing}
            className="px-4 py-2 rounded-xl bg-mczen-gold text-white text-xs font-semibold flex items-center gap-2 hover:bg-mczen-gold/90"
          >
            <RefreshCw className={`w-4 h-4 ${reindexing ? "animate-spin" : ""}`} />
            Re-index All Embeddings
          </button>
        </div>

        {loading || !metrics ? (
          <div className="text-xs text-gray-400 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading telemetry...
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-2xl bg-white/60 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-800">
              <div className="text-[11px] text-gray-500">DB Backend</div>
              <div className="font-bold text-sm text-mczen-green uppercase">{metrics.db_backend}</div>
            </div>
            <div className="p-3 rounded-2xl bg-white/60 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-800">
              <div className="text-[11px] text-gray-500">Avg LLM Latency</div>
              <div className="font-bold text-sm text-gray-900 dark:text-white">
                {metrics.avg_llm_latency_ms ? `${metrics.avg_llm_latency_ms} ms` : "N/A"}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-white/60 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-800">
              <div className="text-[11px] text-gray-500">Users / Assessments</div>
              <div className="font-bold text-sm text-gray-900 dark:text-white">
                {metrics.counts.users} / {metrics.counts.assessments}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-white/60 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-800">
              <div className="text-[11px] text-gray-500">Catalog / Diet Entries</div>
              <div className="font-bold text-sm text-gray-900 dark:text-white">
                {metrics.counts.products} / {metrics.counts.food_guidance}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add Catalog Formulation (No Pricing Fields!) */}
      <form onSubmit={handleAddProduct} className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 space-y-3">
        <div className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-mczen-green" />
          Add Knowledge Base Formulation (Zero-Pricing Policy Enforced)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="text" required placeholder="Formulation Name" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs" />
          <input type="text" placeholder="Category (e.g., Gut Health)" value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs" />
          <input type="text" placeholder="Health Tags (comma-separated)" value={healthTags} onChange={(e) => setHealthTags(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs" />
          <input type="text" placeholder="Key Ingredients" value={ingredients} onChange={(e) => setIngredients(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs" />
          <input type="text" placeholder="Clinical Benefits" value={benefits} onChange={(e) => setBenefits(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs" />
          <input type="text" placeholder="Dosage / Usage" value={usage} onChange={(e) => setUsage(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs" />
        </div>
        <button type="submit" className="px-4 py-2 rounded-xl bg-mczen-green text-white text-xs font-semibold hover:bg-mczen-green/90">
          Add & Auto-Embed Formulation
        </button>

        <div className="pt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
          {products.map((p) => (
            <div key={p.id} className="p-2.5 rounded-xl bg-white/60 dark:bg-gray-900/60 border border-gray-200/50 dark:border-gray-800 flex items-center justify-between text-xs">
              <span className="font-semibold truncate">{p.name}</span>
              <button type="button" onClick={() => handleDeleteProduct(p.id)} className="text-gray-400 hover:text-red-500 p-1">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </form>

      {/* Audit Trail */}
      <div className="glass p-6 rounded-3xl border border-gray-200/50 dark:border-gray-800 space-y-3">
        <h3 className="font-bold text-sm text-gray-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-mczen-gold" /> Clinical Audit Trail (Latest 25 Events)
        </h3>
        <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
          {logs.map((log) => (
            <div key={log.id} className="p-2 rounded-lg bg-white/50 dark:bg-gray-900/50 flex items-center justify-between border border-gray-100 dark:border-gray-800">
              <div>
                <span className="font-bold text-mczen-green">{log.action}</span>{" "}
                <span className="text-gray-500">({log.resource_type} #{log.resource_id || "-"})</span>
              </div>
              <span className="text-[11px] text-gray-400">{log.user_email || "system"}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
