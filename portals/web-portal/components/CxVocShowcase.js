import React from "react";
import {
  Sparkles,
  CheckCircle2,
  BarChart3,
  ShieldCheck,
  MessageSquare,
  Globe,
  TrendingUp,
  ArrowRight,
  BookOpen,
  Layers,
  ExternalLink,
  AlertTriangle,
  Users,
} from "lucide-react";

const CX_PILLARS = [
  {
    badge: "Faz 1 • Çok Kanallı Anket",
    title: "Dallanan Anket Stüdyosu (NPS • CSAT • CES)",
    desc: "Çağrı, WhatsApp veya sohbet kapandığında müşteriye otomatik SMS, WhatsApp veya e-posta anket linki (/s/{token}) gönderin. Düşük puanda koşullu takip soruları dinamik açılır.",
    icon: "survey",
    tone: "indigo",
  },
  {
    badge: "Faz 1 • Kapalı Döngü Aksiyon",
    title: "Otomatik Vaka (Ticket) & SLA Yönetimi",
    desc: "NPS ≤ 6 veya CSAT/CES ≤ 2 yanıtları anında yüksek öncelikli vakaya dönüşür. İlgili departmana atanır, SLA geri sayımı başlar ve müşteri geri aranarak döngü kapatılır.",
    icon: "case",
    tone: "rose",
  },
  {
    badge: "Faz 2 • K-Anonimlik Garantili",
    title: "Anonim Çalışan Deneyimi (EX / eNPS)",
    desc: "Kurum içi nabız anketlerini departman bazında güvenle dağıtın. Tek yönlü hash ile çift oy engellenir; 5 yanıttan az departmanlarda kimlik maskelemesi otomatik devreye girer.",
    icon: "ex",
    tone: "emerald",
  },
  {
    badge: "Faz 2 • Çoklu Kaynak + AI",
    title: "Marka İtibarı Hub & AI Yanıt Asistanı",
    desc: "Google Business, Trustpilot, App Store/Play, Şikayetvar ve Webhook kaynaklarındaki tüm yorumları tek ekranda toplayın; Türkçe AI yanıt taslağı oluşturun veya tek tıkla vaka açın.",
    icon: "reputation",
    tone: "amber",
  },
  {
    badge: "Faz 1-2 • Türkçe NLP Motoru",
    title: "AI Duygu, Konu & Kök Neden Analitiği",
    desc: "Açık uçlu tüm müşteri ve çalışan yorumları yapay zeka ile anında pozitif/nötr/negatif duygu, konu (fiyat, teslimat, destek, teknik) ve öznitelik bazında sınıflandırılır.",
    icon: "nlp",
    tone: "sky",
  },
  {
    badge: "Faz 3 • Yönetici Kıyaslama",
    title: "Rekabet İstihbaratı & Kıyaslama Matrisi",
    desc: "Kendi markanızın memnuniyet skorunu, yorum hacmini ve öznitelik performansını sektördeki rakiplerinizle tek bir canlı kıyaslama matrisinde izleyin.",
    icon: "competitive",
    tone: "violet",
  },
];

const CX_METRICS = [
  { label: "Canlı NPS Skoru", value: "+64", sub: "Çağrı & Dijital Birleşik", tone: "text-emerald-700 bg-emerald-50 border-emerald-200" },
  { label: "Ortalama CSAT", value: "4.7 / 5", sub: "Dallanan Anket Stüdyosu", tone: "text-indigo-700 bg-indigo-50 border-indigo-200" },
  { label: "Kapalı Döngü SLA", value: "%96", sub: "Otomatik Vaka Kapatma", tone: "text-rose-700 bg-rose-50 border-rose-200" },
  { label: "Çalışan eNPS", value: "+42", sub: "Anonim (Min. 5 K-Maske)", tone: "text-sky-700 bg-sky-50 border-sky-200" },
  { label: "Yanıt Kotası", value: "Sınırsız", sub: "Ayrı SaaS Ücreti Yok", tone: "text-violet-700 bg-violet-50 border-violet-200" },
];

function PillarIcon({ icon }) {
  switch (icon) {
    case "survey":
      return <MessageSquare className="h-5 w-5 text-indigo-600" aria-hidden="true" />;
    case "case":
      return <AlertTriangle className="h-5 w-5 text-rose-600" aria-hidden="true" />;
    case "ex":
      return <Users className="h-5 w-5 text-emerald-600" aria-hidden="true" />;
    case "reputation":
      return <Globe className="h-5 w-5 text-amber-600" aria-hidden="true" />;
    case "nlp":
      return <BarChart3 className="h-5 w-5 text-sky-600" aria-hidden="true" />;
    default:
      return <TrendingUp className="h-5 w-5 text-violet-600" aria-hidden="true" />;
  }
}

function pillarBg(tone) {
  switch (tone) {
    case "rose":
      return "bg-rose-50 ring-rose-100";
    case "emerald":
      return "bg-emerald-50 ring-emerald-100";
    case "amber":
      return "bg-amber-50 ring-amber-100";
    case "sky":
      return "bg-sky-50 ring-sky-100";
    case "violet":
      return "bg-violet-50 ring-violet-100";
    default:
      return "bg-indigo-50 ring-indigo-100";
  }
}

export default function CxVocShowcase({ onRequestCxDemo }) {
  return (
    <section
      id="cx-voc"
      className="relative overflow-hidden border-t border-slate-200/80 bg-gradient-to-b from-white via-indigo-50/35 to-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Nornia CX / VoC Suite
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                <Layers className="h-3 w-3" aria-hidden="true" />
                Opsiyonel Kurumsal Eklenti (Add-On)
              </span>
            </div>

            <h2 className="mt-3.5 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
              Santralinizin İçinde Yerleşik Müşteri &amp; Çalışan Deneyimi (CX / VoC) Platformu
            </h2>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              Ayrı bir deneyim yönetimi (VoC) yazılımı satın alıp yanıt başına ücret ödemek yerine;
              dallanan NPS/CSAT/CES anketlerini, kapalı döngü vaka/SLA takibini, anonim çalışan
              nabzını (EX/eNPS), dış marka itibarını ve rakip kıyaslamasını doğrudan santral ve
              omnichannel akışınızın içinde yönetin.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <a
              href="#demo"
              onClick={() => onRequestCxDemo && onRequestCxDemo()}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-indigo-950 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-900 transition"
            >
              CX / VoC Demo Talep Et
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            <a
              href="https://dokuman.nornia.com.tr/musteri-deneyimi-cx-voc/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
            >
              <BookOpen className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Teknik Kılavuz
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Live KPI Strip */}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {CX_METRICS.map((m) => (
            <div
              key={m.label}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {m.label}
                </span>
                <span
                  className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-extrabold ${m.tone}`}
                >
                  {m.value}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">{m.sub}</p>
            </div>
          ))}
        </div>

        {/* 6 Capability Cards */}
        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CX_PILLARS.map((item) => (
            <div
              key={item.title}
              className="group flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm hover:border-indigo-200 hover:shadow-md transition"
            >
              <div className="flex items-center justify-between gap-3">
                <span
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ring-1 ring-inset ${pillarBg(
                    item.tone
                  )}`}
                >
                  <PillarIcon icon={item.icon} />
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                  {item.badge}
                </span>
              </div>
              <h3 className="mt-4 text-base font-extrabold tracking-tight text-slate-950">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 flex-1">
                {item.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Bottom Advantage Bar */}
        <div className="mt-8 rounded-2xl border border-indigo-200/80 bg-indigo-950 px-6 py-5 text-white shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-400" aria-hidden="true" />
              <div>
                <div className="text-sm font-extrabold tracking-tight">
                  Santral + AI + Omnichannel + CX / VoC Tek Çatı Altında
                </div>
                <p className="mt-1 text-xs leading-relaxed text-indigo-100/90">
                  Müşterinin ses kaydı, AI transkripti, NPS anket yanıtı, açık SLA vakası ve dış
                  platform yorumları tek bir Müşteri 360° zaman çizelgesinde birleşir. Ayrı lisans
                  modülü olarak Starter, Professional veya Enterprise paketlerine eklenebilir.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-emerald-300 shrink-0">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                KVKK &amp; On-Premise Veri Sahipliği
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Yanıt Başına Maliyet Yok
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
