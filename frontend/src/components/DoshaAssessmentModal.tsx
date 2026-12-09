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

  const [age, setAge] = useState(existingProfile?.age?.toString() || "30");
  const [gender, setGender] = useState(existingProfile?.gender || "Female");
  const [heightCm, setHeightCm] = useState(existingProfile?.height?.toString() || "165");
  const [weightKg, setWeightKg] = useState(existingProfile?.weight?.toString() || "62");
  const [sleepHours, setSleepHours] = useState("7");
  const [stressRating, setStressRating] = useState("5");
  const [dietQuality, setDietQuality] = useState("7");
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
  const allAnswered = questions.length > 0 && answeredCount === questions.length;

  const handleSubmit = async () => {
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
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-900 rounded-3xl max-w-3xl w-full max-h-[90vh] flex flex-col border border-gray-200 dark:border-gray-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between bg-mczen-green/5">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-mczen-green" />
            <div>
              <h2 className="font-bold text-gray-900 dark:text-white">
                Prakriti (Dosha) & Clinical Safety Assessment
              </h2>
              <p className="text-xs text-gray-500">
                12-domain weighted Ayurvedic & biometric clinical evaluation
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Step Tabs */}
        <div className="px-6 py-2.5 bg-gray-50 dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 flex gap-3 text-xs font-semibold">
          <button
            onClick={() => setStep("biometrics")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              step === "biometrics"
                ? "bg-mczen-green text-white"
                : "text-gray-600 dark:text-gray-400 hover:bg-gray-200/50"
            }`}
          >
            1. Biometrics & Safety Flags
          </button>
          <button
            onClick={() => setStep("questions")}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              step === "questions"
                ? "bg-mczen-green text-white"
                : "text-gray-600 dark:text-gray-400 hover:bg-gray-200/50"
            }`}
          >
            2. Constitutional Questionnaire ({answeredCount}/{questions.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 text-xs font-medium">
              {error}
            </div>
          )}

          {step === "biometrics" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Age (yrs)</label>
                  <input type="number" min={1} max={120} value={age} onChange={(e) => setAge(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Gender</label>
                  <select value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm">
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Height (cm)</label>
                  <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Weight (kg)</label>
                  <input type="number" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Sleep (hrs/night)</label>
                  <input type="number" step="0.5" min={1} max={16} value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">Stress Level (1-10)</label>
                  <input type="number" min={1} max={10} value={stressRating} onChange={(e) => setStressRating(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                  Diet Quality Self-Rating (1-10): <span className="text-mczen-green font-bold">{dietQuality}</span>
                </label>
                <input type="range" min={1} max={10} value={dietQuality} onChange={(e) => setDietQuality(e.target.value)} className="w-full accent-mczen-green" />
              </div>

              <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                  <ShieldAlert className="w-4 h-4" />
                  Clinical Contraindication Screening
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input type="text" placeholder="Allergies (e.g., soy, oats)" value={allergies} onChange={(e) => setAllergies(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
                  <input type="text" placeholder="Current Meds (e.g., warfarin, metformin)" value={medications} onChange={(e) => setMedications(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
                  <input type="text" placeholder="Conditions (e.g., thyroid, PCOS)" value={conditions} onChange={(e) => setConditions(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs" />
                </div>
                <div className="flex flex-wrap gap-6 pt-1">
                  <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                    <input type="checkbox" checked={isPregnant} onChange={(e) => setIsPregnant(e.target.checked)} className="rounded accent-mczen-green" />
                    Pregnant or Nursing
                  </label>
                  <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                    <input type="checkbox" checked={caffeineSens} onChange={(e) => setCaffeineSens(e.target.checked)} className="rounded accent-mczen-green" />
                    Caffeine Sensitive
                  </label>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, idx) => (
                <div key={q.id} className="p-4 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-950/50 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-mczen-gold">{q.domain}</span>
                    <span className="text-xs text-gray-400">Q{idx + 1}</span>
                  </div>
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{q.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(["Vata", "Pitta", "Kapha"] as const).map((dosha) => {
                      const active = answers[q.id] === dosha;
                      return (
                        <button
                          key={dosha}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: dosha }))}
                          className={`p-3 rounded-xl text-left border text-xs transition-all ${
                            active
                              ? "border-mczen-green bg-mczen-green/10 text-gray-900 dark:text-white font-semibold ring-1 ring-mczen-green"
                              : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:border-mczen-green/50"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-mczen-green">{dosha}</span>
                            {active && <CheckCircle2 className="w-3.5 h-3.5 text-mczen-green" />}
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

        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between bg-gray-50 dark:bg-gray-950">
          {step === "biometrics" ? (
            <>
              <span className="text-xs text-gray-500">Step 1 of 2</span>
              <button
                type="button"
                onClick={() => setStep("questions")}
                className="px-5 py-2.5 rounded-xl bg-mczen-green text-white text-xs font-semibold hover:bg-mczen-green/90"
              >
                Continue to Questionnaire →
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep("biometrics")}
                className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-semibold text-gray-600 dark:text-gray-300"
              >
                ← Back
              </button>
              <button
                type="button"
                disabled={submitting || !allAnswered}
                onClick={handleSubmit}
                className="px-6 py-2.5 rounded-xl bg-mczen-gold text-white text-xs font-bold hover:bg-mczen-gold/90 disabled:opacity-50 flex items-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Calculate Dosha & Save Clinical Profile
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
