"use client";

import { useState, useEffect } from "react";
import { X, ClipboardList, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import api from "@/lib/api";
import { AssessmentRecord, DoshaQuestion, PatientProfile } from "@/types/clinical";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  existingProfile?: PatientProfile | null;
  targetPatientId?: number | null;
  onCompleted: (assessment: AssessmentRecord) => void;
}

export default function DoshaAssessmentModal({
  isOpen,
  onClose,
  existingProfile,
  targetPatientId,
  onCompleted,
}: Props) {
  const [questions, setQuestions] = useState<DoshaQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, "Vata" | "Pitta" | "Kapha">>({});
  const [step, setStep] = useState<"biometrics" | "questions">("biometrics");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // No synthetic defaults — only pre-populate if real saved profile values exist
  const [age, setAge] = useState(existingProfile?.age != null ? String(existingProfile.age) : "");
  const [gender, setGender] = useState(existingProfile?.gender || "");
  const [heightCm, setHeightCm] = useState(existingProfile?.height != null ? String(existingProfile.height) : "");
  const [weightKg, setWeightKg] = useState(existingProfile?.weight != null ? String(existingProfile.weight) : "");
  const [sleepHours, setSleepHours] = useState("");
  const [stressRating, setStressRating] = useState("");
  const [dietQuality, setDietQuality] = useState("");
  const [allergies, setAllergies] = useState(existingProfile?.allergies || "");
  const [medications, setMedications] = useState(existingProfile?.current_medications || "");
  const [conditions, setConditions] = useState(existingProfile?.chronic_conditions || "");
  const [isPregnant, setIsPregnant] = useState(Boolean(existingProfile?.is_pregnant_or_nursing));
  const [caffeineSens, setCaffeineSens] = useState(Boolean(existingProfile?.caffeine_sensitive));

  useEffect(() => {
    if (!isOpen) return;
    api
      .get("/assessments/questions")
      .then((res) => setQuestions(res.data.questions || []))
      .catch(() => setError("Unable to load assessment questions."));
  }, [isOpen]);

  if (!isOpen) return null;

  const answeredCount = Object.keys(answers).length;
  const biometricsValid =
    Number(age) >= 1 &&
    gender !== "" &&
    Number(heightCm) > 30 &&
    Number(weightKg) > 5 &&
    Number(sleepHours) >= 1 &&
    Number(stressRating) >= 1 &&
    Number(dietQuality) >= 1;
  const allAnswered = questions.length > 0 && answeredCount === questions.length;

  const handleSubmit = async () => {
    if (!biometricsValid) {
      setError("Please fill in all real biometric measurements in Step 1.");
      setStep("biometrics");
      return;
    }
    if (!allAnswered) {
      setError(`Please answer all ${questions.length} constitutional questions.`);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const payload = {
        patient_id: targetPatientId || undefined,
        age: Number(age),
        gender,
        height_cm: Number(heightCm),
        weight_kg: Number(weightKg),
        sleep_hours: Number(sleepHours),
        stress_rating: Number(stressRating),
        diet_quality_rating: Number(dietQuality),
        allergies: allergies.trim() || null,
        current_medications: medications.trim() || null,
        chronic_conditions: conditions.trim() || null,
        is_pregnant_or_nursing: isPregnant,
        caffeine_sensitive: caffeineSens,
        answers: Object.entries(answers).map(([question_id, selected_dosha]) => ({
          question_id,
          selected_dosha,
        })),
      };
      const res = await api.post("/assessments/dosha", payload);
      onCompleted(res.data);
      onClose();
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setError(typeof detail === "string" ? detail : "Failed to submit assessment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col border border-slate-300 shadow-2xl overflow-hidden text-slate-900">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-[#0F2942] text-white">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-bold text-sm sm:text-base">Prakriti (Dosha) & Safety Assessment</h2>
              <p className="text-xs text-slate-300">Enter your real measurements & answer all {questions.length || 12} questions</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-slate-100 border-b border-slate-200 flex gap-2 text-xs font-semibold overflow-x-auto">
          <button
            onClick={() => setStep("biometrics")}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap ${
              step === "biometrics" ? "bg-[#0D7A5F] text-white" : "bg-white text-slate-700 border border-slate-300"
            }`}
          >
            1. Biometrics & Safety
          </button>
          <button
            onClick={() => setStep("questions")}
            className={`px-3 py-1.5 rounded-lg whitespace-nowrap ${
              step === "questions" ? "bg-[#0D7A5F] text-white" : "bg-white text-slate-700 border border-slate-300"
            }`}
          >
            2. Questionnaire ({answeredCount}/{questions.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-white">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs font-semibold">
              {error}
            </div>
          )}

          {step === "biometrics" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Age (years) *</label>
                  <input type="number" min={1} max={120} placeholder="e.g. 28" value={age} onChange={(e) => setAge(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Gender *</label>
                  <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm">
                    <option value="">Select gender</option>
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Height (cm) *</label>
                  <input type="number" min={40} max={250} placeholder="e.g. 168" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Weight (kg) *</label>
                  <input type="number" min={10} max={300} placeholder="e.g. 64" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Avg Sleep (hrs/night) *</label>
                  <input type="number" step="0.5" min={1} max={16} placeholder="e.g. 7.5" value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stress Rating (1-10) *</label>
                  <input type="number" min={1} max={10} placeholder="1 (low) to 10 (high)" value={stressRating} onChange={(e) => setStressRating(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Diet Quality Rating (1-10) *
                </label>
                <input type="number" min={1} max={10} placeholder="1 (poor) to 10 (balanced)" value={dietQuality} onChange={(e) => setDietQuality(e.target.value)} className="w-full sm:w-1/3 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm" />
              </div>

              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <ShieldAlert className="w-4 h-4 text-amber-700" />
                  Clinical Contraindication & Safety Screening (Optional)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input type="text" placeholder="Allergies (e.g., soy, oats)" value={allergies} onChange={(e) => setAllergies(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs" />
                  <input type="text" placeholder="Medications (e.g., warfarin)" value={medications} onChange={(e) => setMedications(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs" />
                  <input type="text" placeholder="Conditions (e.g., thyroid, PCOS)" value={conditions} onChange={(e) => setConditions(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs" />
                </div>
                <div className="flex flex-wrap gap-6 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input type="checkbox" checked={isPregnant} onChange={(e) => setIsPregnant(e.target.checked)} className="rounded accent-[#0D7A5F] w-4 h-4" />
                    Pregnant or Nursing
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                    <input type="checkbox" checked={caffeineSens} onChange={(e) => setCaffeineSens(e.target.checked)} className="rounded accent-[#0D7A5F] w-4 h-4" />
                    Caffeine Sensitive
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, idx) => (
                <div key={q.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">{q.domain}</span>
                    <span className="text-xs font-semibold text-slate-500">Q{idx + 1}</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900">{q.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {(["Vata", "Pitta", "Kapha"] as const).map((dosha) => {
                      const active = answers[q.id] === dosha;
                      return (
                        <button
                          key={dosha}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: dosha }))}
                          className={`p-3 rounded-xl text-left border text-xs transition-all ${
                            active
                              ? "border-[#0D7A5F] bg-emerald-50 text-slate-900 font-semibold ring-2 ring-[#0D7A5F]"
                              : "border-slate-300 bg-white text-slate-700 hover:border-[#0D7A5F]"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-[#0D7A5F]">{dosha}</span>
                            {active && <CheckCircle2 className="w-4 h-4 text-[#0D7A5F]" />}
                          </div>
                          <span>{q.options[dosha]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-5 py-4 border-t border-slate-200 flex items-center justify-between bg-slate-50">
          {step === "biometrics" ? (
            <>
              <span className="text-xs font-medium text-slate-600">Step 1 of 2</span>
              <button
                type="button"
                onClick={() => {
                  if (!biometricsValid) {
                    setError("Please complete all required (*) biometric fields.");
                    return;
                  }
                  setError("");
                  setStep("questions");
                }}
                className="px-5 py-2.5 rounded-xl bg-[#0D7A5F] text-white text-xs font-bold hover:bg-[#0B664F]"
              >
                Continue to Questionnaire →
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep("biometrics")}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700"
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={submitting || !allAnswered}
                onClick={handleSubmit}
                className="px-6 py-2.5 rounded-xl bg-[#0F2942] text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 flex items-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Calculate Dosha & Save Profile
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
