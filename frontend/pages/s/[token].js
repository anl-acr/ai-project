import React, { useState, useEffect, useMemo } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { CheckCircle2, Star, Shield, AlertTriangle, Send } from "lucide-react";
import { getBackendHost } from "../../utils/apiHost";

function isQuestionVisible(q, answers) {
  const rule = q?.branch_if;
  if (!rule || !rule.source_question_id) return true;
  const srcVal = answers[rule.source_question_id];
  if (srcVal === undefined || srcVal === null || srcVal === "") return false;
  const numVal = Number(srcVal);
  const target = Number(rule.value);
  if (rule.operator === "lte") return !Number.isNaN(numVal) && numVal <= target;
  if (rule.operator === "gte") return !Number.isNaN(numVal) && numVal >= target;
  if (rule.operator === "eq") return String(srcVal) === String(rule.value);
  return true;
}

export default function PublicSurveyPage() {
  const router = useRouter();
  const { token } = router.query;
  const backendHost = getBackendHost();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [survey, setSurvey] = useState(null);
  const [recipientName, setRecipientName] = useState("");
  const [isKiosk, setIsKiosk] = useState(false);
  const [kioskName, setKioskName] = useState("");
  const [kioskContact, setKioskContact] = useState("");
  const [alreadyDone, setAlreadyDone] = useState(false);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState("");

  useEffect(() => {
    if (!token) return;
    let active = true;
    const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
    setLoading(true);
    fetch(`${proto}//${backendHost}/api/public/survey/${encodeURIComponent(String(token))}`)
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.detail || "Anket bulunamadı.");
        return d;
      })
      .then((d) => {
        if (!active) return;
        setSurvey(d.survey);
        setRecipientName(d.recipient_name || "");
        setIsKiosk(Boolean(d.is_kiosk));
        setAlreadyDone(Boolean(d.already_completed));
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token, backendHost]);

  const visibleQuestions = useMemo(() => {
    if (!survey?.questions) return [];
    return survey.questions.filter((q) => isQuestionVisible(q, answers));
  }, [survey, answers]);

  const setAnswer = (qid, val) => {
    setAnswers((prev) => ({ ...prev, [qid]: val }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    for (const q of visibleQuestions) {
      if (q.required && (answers[q.id] === undefined || answers[q.id] === "")) {
        setError(`Lütfen zorunlu soruyu yanıtlayın: "${q.text}"`);
        return;
      }
    }
    setSubmitting(true);
    try {
      const proto = typeof window !== "undefined" ? window.location.protocol : "https:";
      const res = await fetch(`${proto}//${backendHost}/api/public/survey/${encodeURIComponent(String(token))}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers,
          ...(isKiosk && !survey?.is_anonymous ? { respondent_name: kioskName.trim(), respondent_contact: kioskContact.trim() } : {})
        })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.detail || "Yanıtınız gönderilemedi.");
      setSubmittedMsg(d.thank_you_message || "Değerli geri bildiriminiz için teşekkür ederiz!");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Head>
        <title>{survey?.title ? `${survey.title} — Nornia CX` : "Nornia Memnuniyet Anketi"}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-sky-50/40 to-indigo-50/50 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 py-8 px-4 flex items-center justify-center">
        <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden">
          <div className="px-6 py-5 bg-slate-950 text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={survey?.brand_logo || "/favicon.svg"}
                alt={survey?.brand_name || "Nornia"}
                onError={(e) => { e.currentTarget.src = "/favicon.svg"; }}
                className="w-9 h-9 rounded-xl object-contain bg-white/10 p-1"
              />
              <div>
                <div className="text-xs font-black tracking-wider uppercase text-sky-400">
                  {survey?.brand_name || "Nornia CX / VoC"}
                </div>
                <div className="text-sm font-extrabold">
                  {survey?.title || "Geri Bildirim Anketi"}
                </div>
              </div>
            </div>
            {survey?.is_anonymous && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-extrabold">
                <Shield size={11} />
                %100 Anonim
              </span>
            )}
          </div>

          <div className="p-6 sm:p-7">
            {loading ? (
              <div className="py-12 text-center text-sm font-semibold text-slate-500">
                Anket yükleniyor...
              </div>
            ) : submittedMsg || alreadyDone ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center">
                  <CheckCircle2 size={34} />
                </div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  {alreadyDone ? "Bu Anket Daha Önce Yanıtlandı" : "Teşekkür Ederiz!"}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  {submittedMsg || survey?.thank_you_message || "Katılımınız ve geri bildiriminiz kaydedildi."}
                </p>
                {isKiosk && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubmittedMsg("");
                      setAnswers({});
                      setKioskName("");
                      setKioskContact("");
                      setError("");
                    }}
                    className="mt-2 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold cursor-pointer"
                  >
                    Yeni Yanıt Gönder
                  </button>
                )}
              </div>
            ) : error && !survey ? (
              <div className="py-10 text-center space-y-3">
                <AlertTriangle size={34} className="mx-auto text-rose-500" />
                <div className="text-sm font-bold text-rose-600 dark:text-rose-400">{error}</div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-6">
                {(recipientName || survey?.description) && (
                  <div className="space-y-1">
                    {recipientName && !survey.is_anonymous && (
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Merhaba {recipientName},
                      </div>
                    )}
                    {survey?.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {survey.description}
                      </p>
                    )}
                  </div>
                )}

                {error && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                    <AlertTriangle size={15} />
                    <span>{error}</span>
                  </div>
                )}

                {isKiosk && !survey?.is_anonymous && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800">
                    <input
                      type="text"
                      placeholder="Adınız Soyadınız (opsiyonel)"
                      value={kioskName}
                      onChange={(e) => setKioskName(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Telefon veya E-posta (geri dönüş için opsiyonel)"
                      value={kioskContact}
                      onChange={(e) => setKioskContact(e.target.value)}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                    />
                  </div>
                )}

                {visibleQuestions.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-3"
                  >
                    <div className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {idx + 1}. {q.text}{" "}
                      {q.required && <span className="text-rose-500">*</span>}
                    </div>

                    {q.type === "nps" && (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-11 gap-1">
                          {Array.from({ length: 11 }, (_, n) => {
                            const selected = answers[q.id] === n;
                            return (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setAnswer(q.id, n)}
                                className={`py-2 rounded-lg text-xs font-extrabold border transition cursor-pointer ${
                                  selected
                                    ? n >= 9
                                      ? "bg-emerald-600 text-white border-emerald-600"
                                      : n >= 7
                                        ? "bg-amber-500 text-white border-amber-500"
                                        : "bg-rose-600 text-white border-rose-600"
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400"
                                }`}
                              >
                                {n}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                          <span>0 — Hiç Olası Değil</span>
                          <span>10 — Kesinlikle Tavsiye Ederim</span>
                        </div>
                      </div>
                    )}

                    {q.type === "csat" && (
                      <div className="flex items-center gap-2">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const active = Number(answers[q.id] || 0) >= star;
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setAnswer(q.id, star)}
                              className="p-1.5 rounded-xl hover:scale-110 transition cursor-pointer"
                              aria-label={`${star} yıldız`}
                            >
                              <Star
                                size={28}
                                className={active ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-700"}
                              />
                            </button>
                          );
                        })}
                        {answers[q.id] && (
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-300 ml-1">
                            {answers[q.id]} / 5
                          </span>
                        )}
                      </div>
                    )}

                    {q.type === "ces" && (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-7 gap-1.5">
                          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setAnswer(q.id, n)}
                              className={`py-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                                answers[q.id] === n
                                  ? "bg-sky-600 text-white border-sky-600"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400"
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                        <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                          <span>1 — Çok Zor</span>
                          <span>7 — Çok Kolay</span>
                        </div>
                      </div>
                    )}

                    {q.type === "choice" && (
                      <div className="flex flex-wrap gap-2">
                        {(q.options || []).map((opt) => {
                          const selected = answers[q.id] === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setAnswer(q.id, opt)}
                              className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                selected
                                  ? "bg-sky-600 text-white border-sky-600"
                                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400"
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.type === "text" && (
                      <textarea
                        rows={3}
                        value={answers[q.id] || ""}
                        onChange={(e) => setAnswer(q.id, e.target.value)}
                        placeholder="Görüşünüzü buraya yazabilirsiniz..."
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-sky-500"
                      />
                    )}
                  </div>
                ))}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-extrabold shadow-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send size={15} />
                  <span>{submitting ? "Gönderiliyor..." : "Anketi Gönder"}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
