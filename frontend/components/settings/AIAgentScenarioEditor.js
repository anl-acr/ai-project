import React, { useState, useEffect, useRef } from "react";
import { 
  GitBranch, 
  Save, 
  Plus, 
  Trash2, 
  Volume2, 
  Shuffle, 
  Database, 
  ArrowRight, 
  CheckCircle,
  HelpCircle,
  Settings,
  Bot,
  Layers,
  X,
  FileText,
  Activity,
  Play,
  Edit2,
  Search,
  ArrowLeft,
  Server,
  PhoneOff,
  ShieldCheck,
  MessageSquare,
  Sparkles,
  RefreshCw,
  PhoneCall,
  UserCheck,
  Send,
  Users,
  Mail
} from "lucide-react";
import { useTheme } from "../../utils/theme";
import { getApiBaseUrl, tenantFetch } from "../../utils/apiHost";

// Pre-built scenario templates
const SCENARIO_TEMPLATES = {
  sales: {
    name: "Satış & Ürün Danışmanlığı Senaryosu",
    description: "Müşteriyi selamlama, ürün teklifi sunma, fiyat sorgulama ve onay halinde satış temsilcisine aktarma akışı.",
    nodes: [
      { id: "node-1", type: "greeting", x: 60, y: 150, title: "Açılış & Selamlama", data: { text: "Merhaba! ben şirketimizin yapay zeka satış asistanıyım. Ürünlerimiz ve kampanyalarımız hakkında bilgi almak ister misiniz?", tone: "attractive" } },
      { id: "node-2", type: "intent_branch", x: 380, y: 150, title: "Müşteri Yanıt Kontrolü", data: { intents: [
        { key: "yes", label: "Müşteri İstekli / Evet Dedi", targetNode: "node-3" },
        { key: "no", label: "Müşteri İlgilenmiyor / Hayır Dedi", targetNode: "node-6" },
        { key: "transfer", label: "İnsan Temsilci İstedi", targetNode: "node-5" }
      ]} },
      { id: "node-3", type: "dialogue", x: 720, y: 80, title: "Ürün Tanıtımı & Teklif", data: { script: "Harika! Bu ay %20 indirimli Kurumsal Bulut Santral paketimizi sunuyoruz. Fiyatlandırma hakkında detaylı bilgi almak ister misiniz?" } },
      { id: "node-4", type: "kvkk", x: 1060, y: 80, title: "KVKK & Onay Kontrolü", data: { consent_text: "Devam etmeden önce kişisel verilerinizin işlenmesine onay veriyor musunuz?" } },
      { id: "node-5", type: "transfer", x: 1060, y: 280, title: "Satış Temsilcisine Aktar", data: { target_type: "queue", target: "2000", target_name: "2000 - Satış Kuyruğu", announcement: "Sizi satış uzmanımıza aktarıyorum, lütfen hatta kalınız." } },
      { id: "node-6", type: "hangup", x: 720, y: 320, title: "Kapanış & Teşekkür", data: { farewell: "Zaman ayırdığınız için teşekkür ederiz. İyi günler dileriz!" } }
    ],
    connections: [
      { id: "c1", fromNode: "node-1", fromPort: "out", toNode: "node-2", toPort: "in" },
      { id: "c2", fromNode: "node-2", fromPort: "yes", toNode: "node-3", toPort: "in" },
      { id: "c3", fromNode: "node-2", fromPort: "no", toNode: "node-6", toPort: "in" },
      { id: "c4", fromNode: "node-2", fromPort: "transfer", toNode: "node-5", toPort: "in" },
      { id: "c5", fromNode: "node-3", fromPort: "out", toNode: "node-4", toPort: "in" },
      { id: "c6", fromNode: "node-4", fromPort: "out", toNode: "node-5", toPort: "in" }
    ]
  },
  support: {
    name: "Teknik Destek & Arıza Kaydı Senaryosu",
    description: "Müşterinin teknik sorununu dinleme, çözüm önerme ve arıza kaydı oluşturma akışı.",
    nodes: [
      { id: "node-1", type: "greeting", x: 60, y: 150, title: "Açılış & Destek Karşılama", data: { text: "Merhaba, Teknik Destek asistanınızım. Yaşadığınız sorunu kısaca özetleyebilir misiniz?", tone: "calm" } },
      { id: "node-2", type: "intent_branch", x: 380, y: 150, title: "Sorun Türü Tespiti", data: { intents: [
        { key: "internet", label: "İnternet / Bağlantı Kesintisi", targetNode: "node-3" },
        { key: "hardware", label: "Cihaz Arızası", targetNode: "node-4" }
      ]} },
      { id: "node-3", type: "dialogue", x: 720, y: 80, title: "Modem Reset Yönlendirmesi", data: { script: "Lütfen modeminizi 10 saniye kapatıp tekrar açmayı deneyiniz. Sorun devam ederse sizi uzman teknik ekibimize yönlendiriyorum." } },
      { id: "node-4", type: "form_capture", x: 720, y: 280, title: "Arıza Formu Oluşturma", data: { fields: ["Ad Soyad", "Abone No", "Arıza Tanımı"] } },
      { id: "node-5", type: "transfer", x: 1060, y: 150, title: "Teknik Ekibe Transfer", data: { target_type: "extension", target: "1000", target_name: "1000 - ANIL ACAR", announcement: "Teknik uzmanımıza yönlendiriliyorsunuz." } }
    ],
    connections: [
      { id: "c1", fromNode: "node-1", fromPort: "out", toNode: "node-2", toPort: "in" },
      { id: "c2", fromNode: "node-2", fromPort: "internet", toNode: "node-3", toPort: "in" },
      { id: "c3", fromNode: "node-2", fromPort: "hardware", toNode: "node-4", toPort: "in" },
      { id: "c4", fromNode: "node-3", fromPort: "out", toNode: "node-5", toPort: "in" },
      { id: "c5", fromNode: "node-4", fromPort: "out", toNode: "node-5", toPort: "in" }
    ]
  },
  sales_lead_email: {
    name: "Satış Bilgi Toplama & E-Posta Gönderimi",
    description: "Satış hattında arayan müşterinin bilgilerini toplayıp satış ekibine otomatik e-posta gönderir.",
    nodes: [
      { id: "node-1", type: "greeting", x: 50, y: 150, title: "Satış Karşılama", data: { text: "Merhaba, Nornia Satış birimine hoş geldiniz. Size en uygun teklifi hazırlayabilmemiz için birkaç kısa bilginizi alabilir miyim?", tone: "friendly" } },
      { id: "node-2", type: "form_capture", x: 360, y: 150, title: "Müşteri Bilgileri Toplama", data: { fields: ["Ad Soyad", "Firma Adı", "Telefon Numarası", "E-Posta Adresi", "İlgilendiği Ürün / Talep Özeti"] } },
      { id: "node-3", type: "send_email", x: 680, y: 150, title: "Satış Ekibine E-Posta Gönder", data: { to_email: "satis@nornia.com.tr", cc_emails: "", subject: "Yeni Satış & Teklif Talebi", body_instructions: "Müşteriden toplanan Ad Soyad, Firma, Telefon, E-Posta ve talep özetini maddeler halinde yaz.", announcement: "Teşekkür ederim, bilgilerinizi satış ekibimize e-posta ile ilettim. Uzmanlarımız en kısa sürede size dönüş yapacaktır." } },
      { id: "node-4", type: "hangup", x: 1000, y: 150, title: "Vedalaşma & Kapatma", data: { farewell: "Bizi aradığınız için teşekkür ederiz, iyi günler dilerim." } }
    ],
    connections: [
      { id: "c1", fromNode: "node-1", fromPort: "out", toNode: "node-2", toPort: "in" },
      { id: "c2", fromNode: "node-2", fromPort: "out", toNode: "node-3", toPort: "in" },
      { id: "c3", fromNode: "node-3", fromPort: "out", toNode: "node-4", toPort: "in" }
    ]
  },
  support_tier1_escalation: {
    name: "Teknik Destek — Seviye 1 Çözüm + Arıza Maili & Eskalasyon",
    description: "Sorunu dinler, Bilgi Bankası ile ilk çözümü dener; çözülmezse arıza kaydı maili atıp isteğe veya aciliyete göre canlı teknik uzmana aktarır.",
    nodes: [
      { id: "node-1", type: "greeting", x: 40, y: 180, title: "Teknik Destek Karşılama", data: { text: "Merhaba, Nornia Teknik Destek hattına hoş geldiniz. Yaşadığınız sorunu kısaca anlatabilir misiniz?", tone: "calm" } },
      { id: "node-2", type: "dialogue", x: 350, y: 180, title: "Teşhis & İlk Çözüm Adımları", data: { script: "Müşterinin anlattığı sorunu sakin ve dikkatli dinle. Bilgi Bankasındaki dokümanlardan yararlanarak müşteriyi karmaşık teknik terimlere boğmadan, her seferinde tek bir net kontrol adımı öner. 1 veya 2 kısa adım denettikten sonra 'Bu adım sorununuzu çözdü mü?' diye sor. Eğer sistem komple kapalı, acil bir kesinti var ya da müşteri doğrudan teknik uzmanla görüşmek istiyorsa oyalamadan transfer adımına geç." } },
      { id: "node-3", type: "intent_branch", x: 660, y: 180, title: "Çözüm & Aciliyet Kontrolü", data: { intents: [
        { key: "resolved", label: "Sorun çözüldü / müşteri memnun", targetNode: "node-7" },
        { key: "ticket", label: "Sorun çözülmedi / arıza kaydı açılacak", targetNode: "node-4" },
        { key: "urgent", label: "Acil kesinti / doğrudan teknik uzman istiyor", targetNode: "node-8" }
      ] } },
      { id: "node-4", type: "form_capture", x: 990, y: 190, title: "Arıza Kaydı Bilgileri", data: { fields: ["Ad Soyad", "Firma Adı", "Telefon Numarası", "Etkilenen Özellik / Hata Özeti", "Aciliyet Durumu"] } },
      { id: "node-5", type: "send_email", x: 1310, y: 190, title: "Destek Ekibine Arıza Maili", data: { to_email: "destek@nornia.com.tr", cc_emails: "", subject: "Yeni Teknik Destek & Arıza Kaydı", body_instructions: "Müşteriden toplanan Ad Soyad, Firma, Telefon, Etkilenen Özellik/Hata Detayı, denenen ilk adımlar ve aciliyet durumunu maddeler halinde yaz.", announcement: "Arıza kaydınızı teknik ekibimize e-posta ile ilettim. İsterseniz sizi şimdi doğrudan canlı teknik uzmanımıza da bağlayabilirim, görüşmek ister misiniz?" } },
      { id: "node-6", type: "intent_branch", x: 1630, y: 190, title: "Canlı Uzman Onayı", data: { intents: [
        { key: "yes_transfer", label: "Evet, canlı teknik uzmanla görüşmek istiyor", targetNode: "node-8" },
        { key: "no_hangup", label: "Hayır, arıza kaydı yeterli", targetNode: "node-7" }
      ] } },
      { id: "node-7", type: "hangup", x: 1950, y: 60, title: "Destek Kapanış & Teşekkür", data: { farewell: "Nornia Teknik Destek'i aradığınız için teşekkür ederiz. İyi çalışmalar dilerim." } },
      { id: "node-8", type: "transfer", x: 1950, y: 340, title: "Teknik Uzmana Aktar", data: { target_type: "custom", outbound_mode: "auto", target: "", target_name: "Teknik Uzman / Nöbetçi GSM", announcement: "Sizi hemen teknik destek uzmanımıza aktarıyorum, lütfen hatta kalın." } }
    ],
    connections: [
      { id: "c1", fromNode: "node-1", fromPort: "out", toNode: "node-2", toPort: "in" },
      { id: "c2", fromNode: "node-2", fromPort: "out", toNode: "node-3", toPort: "in" },
      { id: "c3", fromNode: "node-3", fromPort: "resolved", toNode: "node-7", toPort: "in" },
      { id: "c4", fromNode: "node-3", fromPort: "ticket", toNode: "node-4", toPort: "in" },
      { id: "c5", fromNode: "node-3", fromPort: "urgent", toNode: "node-8", toPort: "in" },
      { id: "c6", fromNode: "node-4", fromPort: "out", toNode: "node-5", toPort: "in" },
      { id: "c7", fromNode: "node-5", fromPort: "out", toNode: "node-6", toPort: "in" },
      { id: "c8", fromNode: "node-6", fromPort: "yes_transfer", toNode: "node-8", toPort: "in" },
      { id: "c9", fromNode: "node-6", fromPort: "no_hangup", toNode: "node-7", toPort: "in" }
    ]
  }
};

export default function AIAgentScenarioEditor({ agent, backendHost = "localhost:8000", onBack }) {
  const { bg, hover, text, border, ring, lightBg, lightText, borderLight, colorCode } = useTheme();
  
  const [nodes, setNodes] = useState([]);
  const [connections, setConnections] = useState([]);
  const [selectedNodeId, setSelectedNodeId] = useState(null);

  // System Users, Queues, Ring Groups, IVR Workflows, Trunks & Outbound Rules for Transfer Node Selection
  const [systemUsers, setSystemUsers] = useState([]);
  const [systemQueues, setSystemQueues] = useState([]);
  const [systemRingGroups, setSystemRingGroups] = useState([]);
  const [systemWorkflows, setSystemWorkflows] = useState([]);
  const [systemAiAgents, setSystemAiAgents] = useState([]);
  const [systemTrunks, setSystemTrunks] = useState([]);
  const [systemOutboundRules, setSystemOutboundRules] = useState([]);
  const [targetSearch, setTargetSearch] = useState("");

  // Dragging state for canvas nodes
  const [draggingNodeId, setDraggingNodeId] = useState(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  // Manual node connection state (supports both drag-to-connect and click-to-connect)
  const [connectingFrom, setConnectingFrom] = useState(null); // { nodeId, portKey, x, y, startedAt }
  const [connectCursor, setConnectCursor] = useState(null);   // { x, y }
  const [hoveredConnId, setHoveredConnId] = useState(null);

  // Node editing modal/drawer state
  const [editingNode, setEditingNode] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [gsmTestLoading, setGsmTestLoading] = useState(false);
  const [gsmTestResult, setGsmTestResult] = useState(null);

  // General Status & Feedback
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // AI Natural Language Scenario Builder Engine
  const [aiPromptText, setAiPromptText] = useState("");
  const [generatingScenario, setGeneratingScenario] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  // Test Simulator Panel state
  const [isSimulatorOpen, setIsSimulatorOpen] = useState(false);
  const [personaTestModalOpen, setPersonaTestModalOpen] = useState(false);
  const [personaTestLoading, setPersonaTestLoading] = useState(false);
  const [personaTestReport, setPersonaTestReport] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [simulating, setSimulating] = useState(false);

  const canvasRef = useRef(null);
  const API_BASE = getApiBaseUrl(backendHost);

  // AI Scenario Generator Engine via Backend AI Service + Semantic Parser
  const handleGenerateScenarioFromPrompt = async (inputPrompt) => {
    const prompt = (inputPrompt || aiPromptText).trim();
    if (!prompt) return;

    setGeneratingScenario(true);

    try {
      const res = await fetch(`${API_BASE}/api/settings/ai-agents/generate-scenario`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt })
      });

      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.nodes) && data.nodes.length > 0) {
          setNodes(data.nodes);
          setConnections(data.connections || []);
          setSelectedNodeId(null);
          setAiPromptText("");
          setIsAiModalOpen(false);
          setGeneratingScenario(false);
          return;
        }
      }
    } catch (err) {
      console.warn("Backend scenario generation API failed, using semantic parser:", err);
    }

    // Semantic Parser Fallback
    const lower = prompt.toLowerCase();
    const rawLines = prompt.split(/\n+|\d+[\.\)]|•|-/).map(l => l.trim()).filter(Boolean);
    const lines = rawLines.length > 0 ? rawLines : prompt.split('.').map(l => l.trim()).filter(Boolean);

    let generatedNodes = [];
    let generatedConns = [];

    // 1. Greeting Node (from user text)
    const firstSentence = lines[0] || prompt;
    const greetingText = firstSentence.length > 130 ? firstSentence.substring(0, 127) + "..." : firstSentence;

    generatedNodes.push({
      id: "node-1",
      type: "greeting",
      x: 60,
      y: 160,
      title: "1. Açılış & Karşılama",
      data: { text: greetingText, tone: "friendly" }
    });

    let currentStep = 2;
    let lastNodeId = "node-1";
    let currentX = 380;

    const remainingLines = lines.slice(1);

    // 2. Check for KVKK
    if (lower.includes("kvkk") || lower.includes("onay") || lower.includes("izin") || lower.includes("aydınlatma")) {
      const kvkkLine = remainingLines.find(l => /kvkk|onay|izin/i.test(l)) || "Devam etmeden önce kişisel verilerinizin işlenmesine onay veriyor musunuz?";
      const kvkkId = `node-${currentStep}`;
      generatedNodes.push({
        id: kvkkId,
        type: "kvkk",
        x: currentX,
        y: 160,
        title: `${currentStep}. KVKK & Onay Kontrolü`,
        data: { consent_text: kvkkLine }
      });
      generatedConns.push({
        id: `c-${lastNodeId}-${kvkkId}`,
        fromNode: lastNodeId,
        fromPort: "out",
        toNode: kvkkId,
        toPort: "in"
      });
      lastNodeId = kvkkId;
      currentStep++;
      currentX += 340;
    }

    // 3. Check for Intent Branching
    const branchTriggers = ["eğer", "ise", "derse", "seçerse", "istediğinde", "isterse", "tercih", "veya", "ya da"];
    const hasBranch = remainingLines.some(l => branchTriggers.some(bt => l.toLowerCase().includes(bt))) || (lower.includes("satış") && lower.includes("destek"));

    if (hasBranch) {
      const branchId = `node-${currentStep}`;
      const branchLines = remainingLines.filter(l => branchTriggers.some(bt => l.toLowerCase().includes(bt)) || /satış|destek|iade|rehber|temsilci|bilgi/i.test(l));
      const activeBranchLines = branchLines.length > 0 ? branchLines : ["Satış veya Ürün Talebi", "Teknik Destek veya Arıza", "Diğer / İnsan Temsilci"];

      const intents = activeBranchLines.slice(0, 4).map((bl, idx) => ({
        key: `intent_${idx + 1}`,
        label: bl.length > 35 ? bl.substring(0, 32) + "..." : bl,
        targetNode: ""
      }));

      generatedNodes.push({
        id: branchId,
        type: "intent_branch",
        x: currentX,
        y: 160,
        title: `${currentStep}. Müşteri Niyeti & Dallanma`,
        data: { intents }
      });

      generatedConns.push({
        id: `c-${lastNodeId}-${branchId}`,
        fromNode: lastNodeId,
        fromPort: "out",
        toNode: branchId,
        toPort: "in"
      });

      const branchX = currentX + 340;
      let branchY = 60;

      intents.forEach((intent) => {
        const ikey = intent.key;
        const ilabel = intent.label.toLowerCase();
        const targetId = `node-${currentStep}_${ikey}`;

        if (/rehber|isim|personel/i.test(ilabel)) {
          generatedNodes.push({
            id: targetId,
            type: "directory_lookup",
            x: branchX,
            y: branchY,
            title: "İsimle Personel Aktarımı",
            data: { announcement: "Aradığınız personeli rehberden sorgulayıp aktarıyorum.", fallback_target: "1000", fallback_name: "1000 - ANIL ACAR" }
          });
        } else if (/form|kayıt|arıza/i.test(ilabel)) {
          const fields = ["Ad Soyad", "Telefon"];
          if (/tarih|saat/i.test(ilabel)) fields.push("Tarih / Saat");
          if (/sipariş/i.test(ilabel)) fields.push("Sipariş No");
          generatedNodes.push({
            id: targetId,
            type: "form_capture",
            x: branchX,
            y: branchY,
            title: "Bilgi & Form Kaydı",
            data: { fields }
          });
        } else if (/kapat|sonlandır|hayır|vazgeç/i.test(ilabel)) {
          generatedNodes.push({
            id: targetId,
            type: "hangup",
            x: branchX,
            y: branchY,
            title: "Görüşme Kapatma",
            data: { farewell: "Zaman ayırdığınız için teşekkür ederiz. İyi günler dileriz!" }
          });
        } else if (/aktar|bağla|temsilci|kuyruk|satış|destek/i.test(ilabel)) {
          const numMatch = ilabel.match(/\b(1\d{3}|2\d{3}|3\d{3}|4\d{3})\b/);
          const targetNum = numMatch ? numMatch[1] : (ilabel.includes("satış") ? "2000" : "1000");
          generatedNodes.push({
            id: targetId,
            type: "transfer",
            x: branchX,
            y: branchY,
            title: "Temsilciye Aktarım",
            data: { target_type: targetNum.startsWith("2") ? "queue" : "extension", target: targetNum, target_name: `${targetNum} - Birim/Kuyruk`, announcement: "Sizi ilgili birime bağlıyorum." }
          });
        } else {
          generatedNodes.push({
            id: targetId,
            type: "dialogue",
            x: branchX,
            y: branchY,
            title: "Diyalog Adımı",
            data: { script: intent.label }
          });
        }

        generatedConns.push({
          id: `c-b-${ikey}`,
          fromNode: branchId,
          fromPort: ikey,
          toNode: targetId,
          toPort: "in"
        });

        branchY += 180;
      });

    } else {
      // Sequential flow from remaining sentences
      remainingLines.forEach((line) => {
        if (!line) return;
        const lineLower = line.toLowerCase();
        const stepId = `node-${currentStep}`;

        if (/rehber|isim|personel/i.test(lineLower)) {
          generatedNodes.push({
            id: stepId,
            type: "directory_lookup",
            x: currentX,
            y: 160,
            title: `${currentStep}. İsimle Dahili Aktarımı`,
            data: {
              announcement: line,
              max_retries: 3,
              not_found_message: "Üzgünüm, belirttiğiniz ismi sistem rehberimizde bulamadım. İsim veya soyismini tekrar paylaşabilir misiniz?",
              fallback_type: "extension",
              fallback_target: "1000",
              fallback_name: "1000 - ANIL ACAR",
              fallback_announcement: "Aradığınız kişiyi rehberde bulamadım, sizi ilgili birimimize aktarıyorum."
            }
          });
        } else if (/form|kayıt|arıza|bilgi al/i.test(lineLower)) {
          const fields = ["Ad Soyad", "Telefon"];
          if (/tarih|saat/i.test(lineLower)) fields.push("Tarih / Saat");
          if (/sipariş/i.test(lineLower)) fields.push("Sipariş No");
          generatedNodes.push({
            id: stepId,
            type: "form_capture",
            x: currentX,
            y: 160,
            title: `${currentStep}. Veri & Form Toplama`,
            data: { fields }
          });
        } else if (/aktar|bağla|yönlendir|kuyruk|temsilci/i.test(lineLower)) {
          const numMatch = lineLower.match(/\b(1\d{3}|2\d{3}|3\d{3}|4\d{3})\b/);
          const targetNum = numMatch ? numMatch[1] : "2000";
          generatedNodes.push({
            id: stepId,
            type: "transfer",
            x: currentX,
            y: 160,
            title: `${currentStep}. Temsilciye Aktarım`,
            data: { target_type: targetNum.startsWith("2") ? "queue" : "extension", target: targetNum, target_name: `${targetNum} - Birim/Kuyruk`, announcement: line }
          });
        } else if (/kapat|sonlandır|vedalaş/i.test(lineLower)) {
          generatedNodes.push({
            id: stepId,
            type: "hangup",
            x: currentX,
            y: 160,
            title: `${currentStep}. Çağrı Kapatma`,
            data: { farewell: line }
          });
        } else {
          generatedNodes.push({
            id: stepId,
            type: "dialogue",
            x: currentX,
            y: 160,
            title: `${currentStep}. Bilgi Sunumu`,
            data: { script: line }
          });
        }

        generatedConns.push({
          id: `c-${lastNodeId}-${stepId}`,
          fromNode: lastNodeId,
          fromPort: "out",
          toNode: stepId,
          toPort: "in"
        });
        lastNodeId = stepId;
        currentStep++;
        currentX += 340;
      });
    }

    setNodes(generatedNodes);
    setConnections(generatedConns);
    setSelectedNodeId(null);
    setGeneratingScenario(false);
    setAiPromptText("");
    setIsAiModalOpen(false);
  };

  useEffect(() => {
    // Fetch Real System Users & Extensions (exclude non-subscriber built-in admin)
    fetch(`${API_BASE}/api/settings/users?tenant_id=all`)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data)) {
          setSystemUsers(data.filter((u) => {
            const ext = String(u?.extension || "").trim();
            const uid = String(u?.id || "").trim().toLowerCase();
            const uname = String(u?.username || "").trim().toLowerCase();
            return /^\d+$/.test(ext) && ext !== "9999" && uid !== "admin" && uid !== "9999" && uname !== "admin";
          }));
        }
      })
      .catch(err => console.error("Users fetch error:", err));

    // Fetch Real ACD Queues
    fetch(`${API_BASE}/api/settings/queues?tenant_id=all`)
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setSystemQueues(data); })
      .catch(err => console.error("Queues fetch error:", err));

    // Fetch Real Ring Groups (Çalma Grupları)
    fetch(`${API_BASE}/api/settings/ring-groups`)
      .then(res => res.json())
      .then(data => { if (Array.isArray(data)) setSystemRingGroups(data); })
      .catch(err => console.error("RingGroups fetch error:", err));

    // Fetch SIP Trunks (Dış Hatlar) for GSM / External Transfers
    tenantFetch(`${API_BASE}/api/settings/trunks`)
      .then(res => res.json())
      .then(data => {
        const list = Array.isArray(data) ? data : (Array.isArray(data?.trunks) ? data.trunks : []);
        setSystemTrunks(list.filter(t => t && t.is_active !== false));
      })
      .catch(err => console.error("Trunks fetch error:", err));

    // Fetch Outbound Rules (Giden Arama Kuralları) for GSM / External Transfers
    tenantFetch(`${API_BASE}/api/settings/outbound_rules`)
      .then(res => res.json())
      .then(data => {
        const list = Array.isArray(data) ? data : (Array.isArray(data?.outbound_rules) ? data.outbound_rules : []);
        setSystemOutboundRules(list.filter(r => r && r.is_active !== false));
      })
      .catch(err => console.error("OutboundRules fetch error:", err));

    // Fetch IVR / CallFlow Workflows for Fallback Routing
    tenantFetch(`${API_BASE}/api/settings/call-flow/workflows`)
      .then(res => res.json())
      .then(data => {
        const list = Array.isArray(data) ? data : (Array.isArray(data?.workflows) ? data.workflows : []);
        setSystemWorkflows(list);
      })
      .catch(err => console.error("Workflows fetch error:", err));

    // Fetch Peer AI Agents for Smart Directory & AI -> AI Handoff
    tenantFetch(`${API_BASE}/api/settings/ai-agents`)
      .then(res => res.json())
      .then(data => {
        const list = Array.isArray(data) ? data : (Array.isArray(data?.agents) ? data.agents : []);
        setSystemAiAgents(list.filter(a => a && a.is_active !== false));
      })
      .catch(err => console.error("AI Agents fetch error:", err));
  }, [API_BASE]);

  useEffect(() => {
    if (agent && agent.id) {
      fetchAgentScenario();
    } else {
      loadTemplate("sales");
    }
  }, [agent]);

  const fetchAgentScenario = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/settings/ai-agents/${agent.id}/scenario?t=${Date.now()}`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.nodes && data.nodes.length > 0) {
          setNodes(data.nodes);
          setConnections(data.connections || []);
        } else {
          loadTemplate("sales");
        }
      } else {
        loadTemplate("sales");
      }
    } catch (err) {
      console.error("Scenario fetch error:", err);
      loadTemplate("sales");
    } finally {
      setLoading(false);
    }
  };

  const loadTemplate = (key) => {
    const tmpl = SCENARIO_TEMPLATES[key];
    if (tmpl) {
      setNodes(JSON.parse(JSON.stringify(tmpl.nodes)));
      setConnections(JSON.parse(JSON.stringify(tmpl.connections)));
      setSelectedNodeId(null);
    }
  };

  // Node Creation Handler
  const handleAddNode = (type) => {
    const newId = `node-${Date.now()}`;
    const defaultTitles = {
      greeting: "Karşılama & Açılış",
      dialogue: "Diyalog & Konuşma Adımı",
      intent_branch: "Niyet & Koşul Dallanması",
      kvkk: "KVKK Onay Kontrolü",
      form_capture: "Form & Veri Toplama",
      send_email: "E-Posta Gönder",
      directory_lookup: "İsimle Dahili / Personel Transferi",
      transfer: "Temsilciye Transfer",
      hangup: "Çağrı Sonlandırma",
      api_lookup: "CRM / API Sorgusu"
    };

    const newNode = {
      id: newId,
      type,
      x: 100 + Math.random() * 80,
      y: 100 + Math.random() * 80,
      title: defaultTitles[type] || "Yeni Düğüm",
      data: getDefaultDataForType(type)
    };

    setNodes(prev => [...prev, newNode]);
    setSelectedNodeId(newId);
  };

  const getDefaultDataForType = (type) => {
    switch (type) {
      case "greeting":
        return { text: "Merhaba, size nasıl yardımcı olabilirim?", tone: "friendly" };
      case "dialogue":
        return { script: "Konuşma detaylarını buraya giriniz." };
      case "intent_branch":
        return { intents: [
          { key: "yes", label: "Müşteri Onay Verdi", targetNode: "" },
          { key: "no", label: "Müşteri Reddetti", targetNode: "" }
        ]};
      case "kvkk":
        return { consent_text: "Kişisel verilerinizin işlenmesini onaylıyor musunuz?" };
      case "form_capture":
        return { fields: ["Ad Soyad", "Firma Adı", "Telefon", "E-Posta", "Talep Özeti"] };
      case "send_email":
        return {
          to_email: "",
          cc_emails: "",
          subject: "Yeni Müşteri Talebi",
          body_instructions: "Müşteriden toplanan tüm bilgileri ve talep özetini maddeler halinde yaz.",
          announcement: "Bilgilerinizi ilgili ekibimize e-posta ile ilettim, en kısa sürede size dönüş yapılacaktır."
        };
      case "directory_lookup":
        return {
          include_users: true,
          include_queues: true,
          include_ring_groups: true,
          include_ai_agents: true,
          announcement: "Sizi aradığınız kişi veya birime yönlendiriyorum, lütfen hatta kalınız.",
          max_retries: 3,
          not_found_message: "Üzgünüm, belirttiğiniz kişi veya birimi sistem rehberimizde bulamadım. İsmi veya birim adını tekrar paylaşabilir misiniz?",
          fallback_type: "extension",
          fallback_target: "1000",
          fallback_name: "1000 - ANIL ACAR",
          fallback_announcement: "Aradığınız kişi veya birimi rehberde bulamadım, sizi ilgili birimimize aktarıyorum.",
          outbound_mode: "auto",
          outbound_trunk_id: "",
          outbound_rule_id: ""
        };
      case "transfer":
        return { target_type: "extension", target: "1000", target_name: "1000 - ANIL ACAR", announcement: "Sizi ilgili birime aktarıyorum." };
      case "hangup":
        return { farewell: "İyi günler dileriz!" };
      case "api_lookup":
        return { url: "https://api.sirketiniz.com/crm/user", method: "GET" };
      default:
        return {};
    }
  };

  // Cancel active connection mode with Escape key
  useEffect(() => {
    if (!connectingFrom) return;
    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        setConnectingFrom(null);
        setConnectCursor(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [connectingFrom]);

  const getCanvasPoint = (e) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: e.clientX - rect.left + (canvasRef.current?.scrollLeft || 0),
      y: e.clientY - rect.top + (canvasRef.current?.scrollTop || 0)
    };
  };

  const getOutputPortCoords = (node, portKey = "out") => {
    const baseX = (node.x || 0) + 256;
    if (node.type === "intent_branch" && Array.isArray(node.data?.intents) && portKey && portKey !== "out") {
      const idx = node.data.intents.findIndex((it, i) => (it.key || `intent_${i}`) === portKey);
      if (idx >= 0) {
        return { x: baseX, y: (node.y || 0) + 64 + idx * 28 };
      }
    }
    return { x: baseX, y: (node.y || 0) + 40 };
  };

  const handleStartConnection = (e, nodeId, portKey = "out") => {
    e.stopPropagation();
    e.preventDefault();
    const srcNode = nodes.find((n) => n.id === nodeId);
    if (!srcNode) return;
    const coords = getOutputPortCoords(srcNode, portKey);
    const pt = getCanvasPoint(e);
    setDraggingNodeId(null);
    setConnectingFrom({ nodeId, portKey, x: coords.x, y: coords.y, startedAt: Date.now() });
    setConnectCursor(pt);
  };

  const handleCompleteConnection = (e, targetNodeId) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (!connectingFrom) return;
    if (connectingFrom.nodeId === targetNodeId) {
      setConnectingFrom(null);
      setConnectCursor(null);
      return;
    }
    const alreadyExists = connections.some(
      (c) =>
        c.fromNode === connectingFrom.nodeId &&
        (c.fromPort || "out") === (connectingFrom.portKey || "out") &&
        c.toNode === targetNodeId
    );
    if (!alreadyExists) {
      const newConn = {
        id: `c-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        fromNode: connectingFrom.nodeId,
        fromPort: connectingFrom.portKey || "out",
        toNode: targetNodeId,
        toPort: "in"
      };
      setConnections((prev) => [...prev, newConn]);
    }
    setConnectingFrom(null);
    setConnectCursor(null);
  };

  const handleDeleteConnection = (e, connId) => {
    if (e) e.stopPropagation();
    setConnections((prev) => prev.filter((c) => c.id !== connId));
  };

  // Canvas Mouse Dragging Handlers
  const handleMouseDown = (e, nodeId) => {
    e.stopPropagation();
    if (connectingFrom && connectingFrom.nodeId !== nodeId) {
      handleCompleteConnection(e, nodeId);
      return;
    }
    setSelectedNodeId(nodeId);
    setDraggingNodeId(nodeId);
    const node = nodes.find(n => n.id === nodeId);
    if (node) {
      setDragOffset({
        x: e.clientX - node.x,
        y: e.clientY - node.y
      });
    }
  };

  const handleMouseMove = (e) => {
    if (connectingFrom) {
      setConnectCursor(getCanvasPoint(e));
      return;
    }
    if (draggingNodeId) {
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!canvasRect) return;

      const newX = Math.max(10, e.clientX - dragOffset.x);
      const newY = Math.max(10, e.clientY - dragOffset.y);

      setNodes(prev => prev.map(node => {
        if (node.id === draggingNodeId) {
          return { ...node, x: newX, y: newY };
        }
        return node;
      }));
    }
  };

  const handleMouseUp = () => {
    setDraggingNodeId(null);
    // If user dragged for >220ms and released on empty canvas, cancel connection; quick click stays in click-to-connect mode
    if (connectingFrom && Date.now() - (connectingFrom.startedAt || 0) > 220) {
      setConnectingFrom(null);
      setConnectCursor(null);
    }
  };

  const handleDeleteNode = (nodeId) => {
    setNodes(prev => prev.filter(n => n.id !== nodeId));
    setConnections(prev => prev.filter(c => c.fromNode !== nodeId && c.toNode !== nodeId));
    if (selectedNodeId === nodeId) setSelectedNodeId(null);
  };

  const handleOpenEditModal = (node) => {
    const cloned = JSON.parse(JSON.stringify(node));
    if (cloned.type === "form_capture") {
      cloned.data = {
        ...(cloned.data || {}),
        fieldsText: Array.isArray(cloned.data?.fields)
          ? cloned.data.fields.join("\n")
          : String(cloned.data?.fields || "")
      };
    }
    if (cloned.type === "directory_lookup") {
      cloned.data = {
        announcement: "Sizi aradığınız kişiye yönlendiriyorum, lütfen hatta kalınız.",
        max_retries: 3,
        not_found_message: "Üzgünüm, belirttiğiniz ismi sistem rehberimizde bulamadım. İsim veya soyismini tekrar paylaşabilir misiniz?",
        fallback_type: "extension",
        fallback_target: "1000",
        fallback_name: "1000 - ANIL ACAR",
        fallback_announcement: "Aradığınız kişiyi rehberde bulamadım, sizi ilgili birimimize aktarıyorum.",
        outbound_mode: "auto",
        outbound_trunk_id: "",
        outbound_rule_id: "",
        ...(cloned.data || {})
      };
    }
    setEditingNode(cloned);
    setTargetSearch("");
    setGsmTestResult(null);
    setIsEditModalOpen(true);
  };

  const handleTestGsmTransfer = async (dialNow = false) => {
    if (!editingNode?.data?.target?.trim()) {
      setGsmTestResult({ status: "error", message: "Önce cep telefonu numarasını girin." });
      return;
    }
    setGsmTestLoading(true);
    setGsmTestResult(null);
    try {
      const res = await tenantFetch(`${API_BASE}/api/settings/ai-agents/test-gsm-transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: editingNode.data?.target || "",
          outbound_mode: editingNode.data?.outbound_mode || "auto",
          outbound_trunk_id: editingNode.data?.outbound_trunk_id || "",
          outbound_rule_id: editingNode.data?.outbound_rule_id || "",
          dial_now: dialNow
        })
      });
      const data = await res.json();
      setGsmTestResult(data);
    } catch (err) {
      setGsmTestResult({ status: "error", message: `Test isteği başarısız: ${err.message}` });
    } finally {
      setGsmTestLoading(false);
    }
  };

  const handleSaveNodeEdit = () => {
    if (!editingNode) return;
    let nodeToSave = editingNode;
    if (editingNode.type === "form_capture") {
      const rawText =
        typeof editingNode.data?.fieldsText === "string"
          ? editingNode.data.fieldsText
          : Array.isArray(editingNode.data?.fields)
          ? editingNode.data.fields.join("\n")
          : String(editingNode.data?.fields || "");
      const parsedFields = rawText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const { fieldsText, ...restData } = editingNode.data || {};
      nodeToSave = {
        ...editingNode,
        data: {
          ...restData,
          fields: parsedFields
        }
      };
    }
    setNodes(prev => prev.map(n => n.id === nodeToSave.id ? nodeToSave : n));
    setIsEditModalOpen(false);
    setEditingNode(null);
  };

  // Save Scenario to Backend API
  const handleSaveScenario = async () => {
    if (!agent || !agent.id) return;
    setSaving(true);
    setSaveSuccess(false);
    setErrorMsg("");

    try {
      const payload = {
        nodes,
        connections
      };

      const res = await fetch(`${API_BASE}/api/settings/ai-agents/${agent.id}/scenario`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 4000);
      } else {
        const errData = await res.json().catch(() => ({}));
        setErrorMsg(errData.detail || "Senaryo kaydedilirken bir hata oluştu.");
      }
    } catch (err) {
      console.error("Save scenario error:", err);
      setErrorMsg("Sunucuya bağlanırken hata oluştu.");
    } finally {
      setSaving(false);
    }
  };

  // Simulator Test Handlers
  const handleStartSimulator = () => {
    setIsSimulatorOpen(true);
    const greetingNode = nodes.find(n => n.type === "greeting");
    const initMsg = greetingNode?.data?.text || "Merhaba, ben yapay zeka temsilciniz. Size nasıl yardımcı olabilirim?";
    setChatMessages([
      { sender: "ai", text: initMsg, timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }
    ]);
  };

  const handleSendChatMessage = async () => {
    if (!chatInput.trim() || simulating) return;

    const userText = chatInput.trim();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const prevMsgs = [...chatMessages];
    setChatInput("");
    setChatMessages(prev => [...prev, { sender: "user", text: userText, timestamp: nowTime }]);
    setSimulating(true);

    try {
      const targetId = selectedAgentId || (agents[0]?.id);
      const res = await fetch(`${API_BASE}/api/settings/ai-agents/${encodeURIComponent(targetId || "default")}/simulate-turn`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          history: prevMsgs.map(m => ({ sender: m.sender, text: m.text })),
          scenario_flow: { nodes, connections }
        })
      });
      if (res.ok) {
        const data = await res.json();
        const actSuffix = Array.isArray(data.actions_detected) && data.actions_detected.length > 0
          ? ` ${data.actions_detected.join(" ")}`
          : "";
        const latTag = data.latency_ms ? ` (${data.latency_ms} ms)` : "";
        setChatMessages(prev => [...prev, {
          sender: "ai",
          text: `${data.reply || "Yanıt alınamadı."}${actSuffix}${latTag}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]);
      } else {
        setChatMessages(prev => [...prev, {
          sender: "ai",
          text: "LLM simülasyon sunucusundan yanıt alınamadı. Lütfen API anahtarınızı kontrol edin.",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }]);
      }
    } catch (err) {
      setChatMessages(prev => [...prev, {
        sender: "ai",
        text: `Simülasyon bağlantı hatası: ${err.message}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }]);
    } finally {
      setSimulating(false);
    }
  };

  const handleRunPersonaTestSuite = async () => {
    const targetId = selectedAgentId || (agents[0]?.id);
    if (!targetId) return;
    setPersonaTestModalOpen(true);
    setPersonaTestLoading(true);
    setPersonaTestReport(null);
    try {
      const res = await fetch(`${API_BASE}/api/settings/ai-agents/${encodeURIComponent(targetId)}/simulate-personas`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });
      if (res.ok) {
        setPersonaTestReport(await res.json());
      } else {
        setPersonaTestReport({ error: "Persona testi çalıştırılamadı." });
      }
    } catch (e) {
      setPersonaTestReport({ error: e.message });
    } finally {
      setPersonaTestLoading(false);
    }
  };

  // Filter Users / Queues for Target Selection
  const filteredUsers = systemUsers.filter(u => {
    const q = targetSearch.toLowerCase();
    return (
      (u.extension && u.extension.toLowerCase().includes(q)) ||
      (u.full_name && u.full_name.toLowerCase().includes(q)) ||
      (u.role && u.role.toLowerCase().includes(q))
    );
  });

  const filteredQueues = systemQueues.filter(q => {
    const query = targetSearch.toLowerCase();
    return (
      (q.extension && String(q.extension).toLowerCase().includes(query)) ||
      (q.name && q.name.toLowerCase().includes(query))
    );
  });

  const filteredRingGroups = systemRingGroups.filter(rg => {
    const query = targetSearch.toLowerCase();
    return (
      (rg.extension && String(rg.extension).toLowerCase().includes(query)) ||
      (rg.name && rg.name.toLowerCase().includes(query))
    );
  });

  const filteredWorkflows = systemWorkflows.filter(wf => {
    const query = targetSearch.toLowerCase();
    return (
      (wf.name && String(wf.name).toLowerCase().includes(query)) ||
      (wf.id && String(wf.id).toLowerCase().includes(query))
    );
  });

  return (
    <div className="w-full flex flex-col h-[calc(100vh-140px)] min-h-[600px] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 overflow-hidden text-slate-900 dark:text-white relative shadow-sm">
      
      {/* Top Header Toolbar */}
      <div className="px-5 py-3.5 bg-slate-50/90 dark:bg-slate-950/90 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 transition-colors shadow-sm"
            title="Temsilci Listesine Dön"
          >
            <ArrowLeft size={16} />
          </button>
          
          <div className="flex items-center gap-2.5">
            <div className={"p-2 rounded-xl " + lightBg + " " + lightText}>
              <GitBranch size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {agent?.name || "Yapay Zeka Temsilcisi"} - Senaryo & Davranış Editörü
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                AI temsilcinizin çağrı esnasında ne söyleyeceğini, niyetlere göre nasıl dallanacağını ve aksiyonlarını tasarlayın.
              </p>
            </div>
          </div>
        </div>

        {/* Toolbar Buttons */}
        <div className="flex items-center gap-2.5">
          <select
            onChange={(e) => loadTemplate(e.target.value)}
            className="px-3 py-1.5 rounded-xl text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer shadow-sm"
          >
            <option value="">Hazır Şablon Yükle...</option>
            <option value="sales_lead_email">Satış Bilgi Toplama &amp; E-Posta</option>
            <option value="support_tier1_escalation">Teknik Destek — Seviye 1 Çözüm + Arıza Maili &amp; Eskalasyon</option>
            <option value="sales">Satış &amp; Ürün Danışmanlığı</option>
            <option value="support">Teknik Destek &amp; Arıza Kaydı</option>
          </select>

          <button
            onClick={() => setIsAiModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 dark:hover:bg-purple-900/60 transition-colors shadow-sm"
            title="Yazarak Otomatik Senaryo Çiz"
          >
            <Sparkles size={14} className="text-purple-500 animate-pulse" />
            <span>✨ AI ile Otomatik Çiz</span>
          </button>

          <button
            onClick={handleStartSimulator}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors shadow-sm"
          >
            <Play size={14} />
            <span>Canlı LLM Test</span>
          </button>

          <button
            onClick={handleRunPersonaTestSuite}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border ${borderLight} ${lightBg} ${text} hover:opacity-85 transition-all shadow-sm`}
            title="Otomatik AI-to-AI Çoklu Müşteri Persona Test Paketi"
          >
            <ShieldCheck size={14} />
            <span>Persona Testi</span>
          </button>

          <button
            onClick={handleSaveScenario}
            disabled={saving}
            className={"flex items-center gap-2 px-4 py-1.5 rounded-xl text-xs font-bold text-white shadow-sm transition-all " + bg + " " + hover + " disabled:opacity-50"}
          >
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{saving ? "Kaydediliyor..." : "Kaydet ve Yayınla"}</span>
          </button>
        </div>
      </div>

      {/* AI Scenario Assistant Modal Popup */}
      {isAiModalOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/80">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20">
                  <Sparkles size={22} className="animate-pulse" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>AI Senaryo Asistanı</span>
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-semibold border border-purple-300 dark:border-purple-800">
                      Doğal Dil İle Akış Tasarımı
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Temsilcinizin çağrı esnasında izleyeceği adımları detaylıca yazın, şemayı yapay zeka otomatik çizsin.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsAiModalOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                  <span>Senaryo Açıklamanız (Türkçe Metin)</span>
                  <span className="text-[11px] font-normal text-slate-400">İstediğiniz kadar detaylı yazabilirsiniz</span>
                </label>
                <textarea
                  rows={7}
                  value={aiPromptText}
                  onChange={(e) => setAiPromptText(e.target.value)}
                  placeholder={`Örn:\n1. Gelen müşteriyi KVKK aydınlatma metni okuyarak karşıla.\n2. Bu aya özel avantajlı Kurumsal Bulut Santral paketlerimiz hakkında bilgi ver.\n3. Müşteri evet derse veya satış ile ilgilenirse 2000 Satış Kuyruğuna aktar.\n4. Müşteri belirli bir çalışanın ismini söylerse dahili rehberden sorgulayıp 1000 Anıl Acar dahili hattına aktar.\n5. Hayır derse veya sonlandırmak isterse kibarca teşekkür edip aramayı kapat.`}
                  className="w-full p-4 rounded-2xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/40 shadow-inner font-mono leading-relaxed resize-none"
                />
              </div>

              {/* Quick Presets */}
              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Örnek Hazır Senaryo Komutları:
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setAiPromptText("Gelen müşteriyi KVKK ile karşıla, indirimli bulut santral teklifi yap, kabul ederse 2000 satış kuyruğuna, insan temsilci isterse dahili rehberden aktar")}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 hover:bg-purple-50/60 dark:hover:bg-purple-950/40 border border-slate-200 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-800 text-left transition-all group"
                  >
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-purple-600 dark:group-hover:text-purple-400 flex items-center gap-1.5">
                      <Sparkles size={12} className="text-purple-500" />
                      Satış & KVKK Akışı
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      Karşılama, onay, teklif ve 2000 kuyruğuna aktarım.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAiPromptText("Teknik destek ve arıza bildirim modunda karşıla, arıza detaylarını form olarak al ve 1000 Anıl Acar dahilisini bağla")}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 hover:bg-cyan-50/60 dark:hover:bg-cyan-950/40 border border-slate-200 dark:border-slate-800 hover:border-cyan-300 dark:hover:border-cyan-800 text-left transition-all group"
                  >
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 flex items-center gap-1.5">
                      <Sparkles size={12} className="text-cyan-500" />
                      Arıza & Destek Kaydı
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      Destek karşılama, form toplama ve dahili aktarım.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAiPromptText("Müşteri ismiyle rehberden dahili sorgula ve direkt personel telefonuna aktar")}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-800 text-left transition-all group"
                  >
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 flex items-center gap-1.5">
                      <Sparkles size={12} className="text-emerald-500" />
                      İsimle Dahili Rehber
                    </span>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      Sesli rehber eşleştirmesi ve doğrudan dahili aktarımı.
                    </p>
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-slate-50/90 dark:bg-slate-950/90 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsAiModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white shadow-sm shadow-rose-500/20 transition-all cursor-pointer"
              >
                Vazgeç
              </button>

              <button
                type="button"
                onClick={() => handleGenerateScenarioFromPrompt()}
                disabled={generatingScenario || !aiPromptText.trim()}
                className={"flex items-center gap-2 px-6 py-2 rounded-xl text-xs font-bold text-white shadow-md transition-all " + bg + " " + hover + " disabled:opacity-50"}
              >
                {generatingScenario ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>Akış Çiziliyor...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>✨ Senaryoyu Çiz ve Oluştur</span>
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Main Content Area: Sidebar Palette + Node Canvas */}
      <div className="flex-1 flex min-h-0 relative">
        
        {/* Left Palette: Add Node Types */}
        <div className="w-56 bg-slate-50/70 dark:bg-slate-950/60 border-r border-slate-200/80 dark:border-slate-800 p-3 flex flex-col gap-2 shrink-0 overflow-y-auto">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1">
            Düğüm Bileşenleri
          </span>

          <div className="space-y-1.5">
            <button
              onClick={() => handleAddNode("greeting")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <Volume2 size={14} className="text-emerald-500 dark:text-emerald-400 shrink-0" />
              <span>Açılış / Karşılama</span>
            </button>

            <button
              onClick={() => handleAddNode("dialogue")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <FileText size={14} className="text-blue-500 dark:text-blue-400 shrink-0" />
              <span>Diyalog / Konuşma Adımı</span>
            </button>

            <button
              onClick={() => handleAddNode("intent_branch")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <Shuffle size={14} className="text-purple-500 dark:text-purple-400 shrink-0" />
              <span>Niyet Dallanması</span>
            </button>

            <button
              onClick={() => handleAddNode("kvkk")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <ShieldCheck size={14} className="text-amber-500 dark:text-amber-400 shrink-0" />
              <span>KVKK & Onay Kontrolü</span>
            </button>

            <button
              onClick={() => handleAddNode("form_capture")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <UserCheck size={14} className="text-cyan-500 dark:text-cyan-400 shrink-0" />
              <span>Form & Veri Toplama</span>
            </button>

            <button
              onClick={() => handleAddNode("send_email")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <Mail size={14} className="text-orange-500 dark:text-orange-400 shrink-0" />
              <span>E-Posta Gönder</span>
            </button>

            <button
              onClick={() => handleAddNode("directory_lookup")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <Users size={14} className="text-emerald-500 dark:text-emerald-400 shrink-0" />
              <span>İsimle Dahili Transferi</span>
            </button>

            <button
              onClick={() => handleAddNode("transfer")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <PhoneCall size={14} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
              <span>Temsilciye Transfer</span>
            </button>

            <button
              onClick={() => handleAddNode("hangup")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <PhoneOff size={14} className="text-rose-500 dark:text-rose-400 shrink-0" />
              <span>Çağrı Sonlandırma</span>
            </button>

            <button
              onClick={() => handleAddNode("api_lookup")}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 transition-colors text-left shadow-sm"
            >
              <Database size={14} className="text-teal-500 dark:text-teal-400 shrink-0" />
              <span>CRM / Webhook Sorgusu</span>
            </button>
          </div>
        </div>

        {/* Center Interactive Node Canvas */}
        <div
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onClick={() => {
            if (connectingFrom && Date.now() - (connectingFrom.startedAt || 0) > 150) {
              setConnectingFrom(null);
              setConnectCursor(null);
            }
          }}
          className="flex-1 bg-slate-50/50 dark:bg-slate-900/50 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] relative overflow-auto select-none p-6"
        >
          {/* Floating connection mode banner */}
          {connectingFrom && (
            <div className={`sticky top-2 left-1/2 -translate-x-1/2 w-fit z-30 px-3.5 py-1.5 rounded-full ${bg} text-white text-[11px] font-bold shadow-lg flex items-center gap-2 pointer-events-auto`}>
              <GitBranch size={13} />
              <span>Bağlantı modu aktif — Hedef düğüme veya sol giriş noktasına tıklayın (ESC iptal)</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setConnectingFrom(null); setConnectCursor(null); }}
                className="ml-1 px-1.5 py-0.5 rounded bg-white/20 hover:bg-white/30 text-[10px]"
              >
                İptal
              </button>
            </div>
          )}

          {/* SVG Connection Lines Canvas */}
          {(() => {
            const maxX = nodes.reduce((m, n) => Math.max(m, (n.x || 0) + 320), 1600);
            const maxY = nodes.reduce((m, n) => Math.max(m, (n.y || 0) + 260), 860);
            return (
              <svg
                style={{ width: maxX, height: maxY }}
                className="absolute top-0 left-0 pointer-events-none z-0"
              >
                {connections.map(conn => {
                  const fromNode = nodes.find(n => n.id === conn.fromNode);
                  const toNode = nodes.find(n => n.id === conn.toNode);
                  if (!fromNode || !toNode) return null;

                  const outCoords = getOutputPortCoords(fromNode, conn.fromPort || "out");
                  const x1 = outCoords.x;
                  const y1 = outCoords.y;
                  const x2 = toNode.x;
                  const y2 = toNode.y + 40;
                  const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);

                  const path = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                  const midX = (x1 + x2) / 2;
                  const midY = (y1 + y2) / 2;
                  const isHovered = hoveredConnId === conn.id;

                  return (
                    <g
                      key={conn.id}
                      className="pointer-events-auto cursor-pointer"
                      onMouseEnter={() => setHoveredConnId(conn.id)}
                      onMouseLeave={() => setHoveredConnId(null)}
                    >
                      {/* Wide invisible hit target for easy hover/click */}
                      <path
                        d={path}
                        fill="none"
                        stroke="transparent"
                        strokeWidth="16"
                        onClick={(e) => handleDeleteConnection(e, conn.id)}
                      />
                      <path
                        d={path}
                        fill="none"
                        stroke={isHovered ? "#e11d48" : "#0284c7"}
                        strokeWidth={isHovered ? "3" : "2.5"}
                        strokeDasharray="4 2"
                        className="animate-[dash_20s_linear_infinite] transition-colors"
                      />
                      {/* Delete badge on midpoint */}
                      <g
                        onClick={(e) => handleDeleteConnection(e, conn.id)}
                        className={isHovered ? "opacity-100" : "opacity-60 hover:opacity-100"}
                      >
                        <circle cx={midX} cy={midY} r="9" fill={isHovered ? "#e11d48" : "#ffffff"} stroke={isHovered ? "#e11d48" : "#0284c7"} strokeWidth="1.5" />
                        <text
                          x={midX}
                          y={midY + 3.5}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="bold"
                          fill={isHovered ? "#ffffff" : "#64748b"}
                        >
                          ×
                        </text>
                      </g>
                    </g>
                  );
                })}

                {/* Live preview Bezier line while connecting */}
                {connectingFrom && connectCursor && (() => {
                  const x1 = connectingFrom.x;
                  const y1 = connectingFrom.y;
                  const x2 = connectCursor.x;
                  const y2 = connectCursor.y;
                  const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);
                  const livePath = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
                  return (
                    <path
                      d={livePath}
                      fill="none"
                      stroke="#0ea5e9"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                    />
                  );
                })()}
              </svg>
            );
          })()}

          {/* Render Nodes */}
          {nodes.map(node => {
            const isSelected = selectedNodeId === node.id;
            const isValidDropTarget = connectingFrom && connectingFrom.nodeId !== node.id;
            return (
              <div
                key={node.id}
                onMouseDown={(e) => handleMouseDown(e, node.id)}
                onMouseUp={(e) => {
                  if (connectingFrom && connectingFrom.nodeId !== node.id) {
                    handleCompleteConnection(e, node.id);
                  }
                }}
                style={{ left: node.x, top: node.y }}
                className={`absolute w-64 bg-white/95 dark:bg-slate-950/90 rounded-2xl border backdrop-blur-md shadow-lg transition-all z-10 ${
                  isValidDropTarget
                    ? "border-primary ring-2 ring-primary/30 cursor-crosshair"
                    : isSelected 
                    ? "border-sky-500 ring-2 ring-sky-500/30" 
                    : "border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                {/* Left Input Port (target for incoming arrows) */}
                {node.type !== "greeting" && (
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      if (connectingFrom && connectingFrom.nodeId !== node.id) {
                        handleCompleteConnection(e, node.id);
                      }
                    }}
                    onMouseUp={(e) => {
                      if (connectingFrom && connectingFrom.nodeId !== node.id) {
                        handleCompleteConnection(e, node.id);
                      }
                    }}
                    title="Giriş Noktası (Bağlantıyı buraya bırakın veya tıklayın)"
                    className={`absolute -left-2.5 top-[32px] w-5 h-5 rounded-full border-2 border-white dark:border-slate-900 shadow-md flex items-center justify-center z-20 transition-transform ${
                      isValidDropTarget
                        ? `${bg} scale-125 ring-4 ring-primary/30 cursor-pointer`
                        : "bg-slate-300 dark:bg-slate-600 hover:bg-primary hover:scale-110 cursor-crosshair"
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  </button>
                )}

                {/* Right Output Port (source for outgoing arrows) */}
                {node.type !== "hangup" && (
                  <button
                    type="button"
                    onMouseDown={(e) => handleStartConnection(e, node.id, "out")}
                    title="Çıkış Noktası — Sürükleyin veya tıklayarak başka bir düğüme bağlayın"
                    className={`absolute -right-2.5 top-[32px] w-5 h-5 rounded-full ${bg} ${hover} border-2 border-white dark:border-slate-900 shadow-md flex items-center justify-center z-20 cursor-crosshair transition-transform hover:scale-125 ${
                      connectingFrom?.nodeId === node.id && connectingFrom?.portKey === "out"
                        ? "scale-125 ring-4 ring-primary/35"
                        : ""
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                  </button>
                )}
                {/* Node Card Header */}
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-900/50 rounded-t-2xl">
                  <div className="flex items-center gap-2 truncate">
                    <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{node.title}</span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleOpenEditModal(node); }}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      title="Düğümü Düzenle"
                    >
                      <Edit2 size={12} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteNode(node.id); }}
                      className="p-1 text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 rounded-md hover:bg-slate-200/60 dark:hover:bg-slate-800"
                      title="Düğümü Sil"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {/* Node Card Content */}
                <div className="p-3 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5">
                  {node.type === "greeting" && (
                    <p className="italic text-slate-500 dark:text-slate-400 truncate">"{node.data?.text}"</p>
                  )}
                  {node.type === "dialogue" && (
                    <p className="text-slate-700 dark:text-slate-300 line-clamp-2">{node.data?.script}</p>
                  )}
                  {node.type === "intent_branch" && (
                    <div className="space-y-1">
                      {node.data?.intents?.map((intent, idx) => {
                        const portKey = intent.key || `intent_${idx}`;
                        const isConnActive = connectingFrom?.nodeId === node.id && connectingFrom?.portKey === portKey;
                        return (
                          <div key={idx} className="relative flex items-center justify-between text-[10px] bg-slate-100 dark:bg-slate-900/80 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                            <span className={`${text} font-medium truncate pr-2`}>{intent.label}</span>
                            <button
                              type="button"
                              onMouseDown={(e) => handleStartConnection(e, node.id, portKey)}
                              title={`"${intent.label}" dalını bir düğüme bağla`}
                              className={`w-4 h-4 rounded-full ${bg} ${hover} text-white flex items-center justify-center shrink-0 cursor-crosshair transition-transform hover:scale-125 ${
                                isConnActive ? "scale-125 ring-2 ring-primary/40" : ""
                              }`}
                            >
                              <ArrowRight size={9} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {node.type === "directory_lookup" && (() => {
                    const retries = Number(node.data?.max_retries) || 3;
                    const fbType = node.data?.fallback_type || "extension";
                    const incUsers = node.data?.include_users !== false;
                    const incQueues = node.data?.include_queues !== false;
                    const incRgs = node.data?.include_ring_groups !== false;
                    const incAis = node.data?.include_ai_agents !== false;
                    const activeScopes = [
                      incUsers && "Dahili",
                      incQueues && "Kuyruk",
                      incRgs && "Çalma Grubu",
                      incAis && "AI"
                    ].filter(Boolean);
                    const fbTypeLabelMap = {
                      extension: "Dahili",
                      queue: "ACD Kuyruk",
                      ring_group: "Çalma Grubu",
                      ai_agent: "AI Temsilci",
                      ivr: "IVR / Akış",
                      custom: "Özel / GSM",
                      hangup: "Kapat"
                    };
                    const fbTypeLabel = fbTypeLabelMap[fbType] || "Dahili";
                    const fbTargetLabel = fbType === "hangup"
                      ? "Çağrıyı Sonlandır"
                      : (node.data?.fallback_name || node.data?.fallback_target || "Belirtilmedi");
                    return (
                      <div className="space-y-1.5">
                        <p className={`${text} font-semibold truncate`}>
                          Akıllı Rehber ({activeScopes.join(" + ") || "Dahili"})
                        </p>
                        <div className="flex flex-wrap gap-1">
                          <span className={`inline-block text-[9px] px-1.5 py-0.5 rounded ${lightBg} ${lightText} font-mono border ${borderLight}`}>
                            {retries} Deneme Hakkı
                          </span>
                          <span className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-mono border border-slate-200 dark:border-slate-700 truncate max-w-[165px]">
                            Yedek ({fbTypeLabel}): {fbTargetLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })()}
                  {node.type === "transfer" && (
                    <div className="space-y-1">
                      <p className="text-indigo-600 dark:text-indigo-300 font-semibold truncate">
                        Hedef: {node.data?.target_name || node.data?.target || "Belirtilmedi"}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        <span className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-mono border border-indigo-200/50 dark:border-indigo-900/40">
                          {node.data?.target_type === "queue" ? "ACD Kuyruk" : node.data?.target_type === "ring_group" ? "Çalma Grubu" : node.data?.target_type === "custom" ? "Özel / GSM" : "Dahili Temsilci"}
                        </span>
                        {node.data?.target_type === "custom" && node.data?.outbound_mode === "rule" && node.data?.outbound_rule_name && (
                          <span className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-mono border border-amber-200/60 dark:border-amber-900/40 truncate max-w-[160px]">
                            Kural: {node.data.outbound_rule_name}
                          </span>
                        )}
                        {node.data?.target_type === "custom" && node.data?.outbound_mode === "trunk" && node.data?.outbound_trunk_name && (
                          <span className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-mono border border-emerald-200/60 dark:border-emerald-900/40 truncate max-w-[160px]">
                            Hat: {node.data.outbound_trunk_name}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  {node.type === "kvkk" && (
                    <p className="italic text-amber-600 dark:text-amber-300 line-clamp-2">"{node.data?.consent_text || "KVKK onayı"}"</p>
                  )}
                  {node.type === "form_capture" && (
                    <div className="flex flex-wrap gap-1">
                      {(Array.isArray(node.data?.fields) ? node.data.fields : []).map((f, idx) => (
                        <span key={idx} className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 font-semibold border border-cyan-200/60 dark:border-cyan-900/40">
                          {f}
                        </span>
                      ))}
                    </div>
                  )}
                  {node.type === "send_email" && (
                    <div className="space-y-1">
                      <p className="text-orange-600 dark:text-orange-300 font-semibold truncate">
                        Alıcı: {node.data?.to_email || "E-posta girilmedi"}
                      </p>
                      <span className="inline-block text-[9px] px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 font-mono border border-orange-200/60 dark:border-orange-900/40 truncate max-w-full">
                        Konu: {node.data?.subject || "Yeni Müşteri Talebi"}
                      </span>
                    </div>
                  )}
                  {node.type === "api_lookup" && (
                    <p className="font-mono text-[10px] text-teal-600 dark:text-teal-300 truncate">
                      {node.data?.method || "GET"} {node.data?.url || "URL tanımlanmadı"}
                    </p>
                  )}
                  {node.type === "hangup" && (
                    <p className="text-rose-600 dark:text-rose-300 italic">"{node.data?.farewell}"</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Chat Simulator Drawer Panel */}
        {isSimulatorOpen && (
          <div className="w-80 bg-white dark:bg-slate-950 border-l border-slate-200/80 dark:border-slate-800 flex flex-col shrink-0 z-20 shadow-xl">
            <div className="p-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-amber-500 dark:text-amber-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-slate-200">Senaryo Test Simülatörü</span>
              </div>
              <button
                onClick={() => setIsSimulatorOpen(false)}
                className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Chat Messages Log */}
            <div className="flex-1 p-3 overflow-y-auto space-y-2.5 text-xs bg-slate-50/50 dark:bg-slate-900/40">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[85%] px-3 py-2 rounded-2xl ${
                      msg.sender === "user"
                        ? "bg-sky-600 text-white rounded-br-none shadow-sm"
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-none shadow-sm"
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="text-[9px] text-slate-400 mt-1">{msg.timestamp}</span>
                </div>
              ))}
              {simulating && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500 italic">
                  <RefreshCw size={11} className="animate-spin" />
                  <span>AI temsilci düşünüyor...</span>
                </div>
              )}
            </div>

            {/* Chat Input Bar */}
            <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 flex gap-2 bg-white dark:bg-slate-950">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSendChatMessage()}
                placeholder="Müşteri gibi mesaj yazın..."
                className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                onClick={handleSendChatMessage}
                className={"p-2 rounded-xl text-white shadow-sm " + bg}
              >
                <Send size={14} />
              </button>
            </div>
          </div>
        )}

      </div>

      {/* Edit Node Modal Drawer */}
      {personaTestModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-extrabold flex items-center gap-2">
                <ShieldCheck size={16} className={text} />
                Otomatik AI-to-AI Persona Test Paketi
              </h3>
              <button onClick={() => setPersonaTestModalOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                <X size={16} />
              </button>
            </div>
            {personaTestLoading ? (
              <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                <RefreshCw size={22} className={`animate-spin ${text}`} />
                <span>4 farklı müşteri personasıyla canlı LLM testi çalıştırılıyor...</span>
              </div>
            ) : personaTestReport?.error ? (
              <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">{personaTestReport.error}</div>
            ) : personaTestReport ? (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold">BAŞARI ORANI</div>
                    <div className="text-lg font-black">{personaTestReport.pass_rate}%</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold">GEÇEN TEST</div>
                    <div className="text-lg font-black">{personaTestReport.passed}/{personaTestReport.total}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-[10px] text-slate-400 font-bold">ORT. GECİKME</div>
                    <div className="text-lg font-black">{personaTestReport.avg_latency_ms} ms</div>
                  </div>
                </div>
                {(personaTestReport.results || []).map((r, i) => (
                  <div key={i} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold">{r.persona_name}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.passed ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                        {r.passed ? "BAŞARILI" : "UYARI / BAŞARISIZ"}
                      </span>
                    </div>
                    {(r.turns || []).map((t, j) => (
                      <div key={j} className="text-[11px] bg-slate-50 dark:bg-slate-950 p-2 rounded-lg space-y-0.5">
                        <div><strong>Müşteri:</strong> {t.user}</div>
                        <div><strong>AI ({t.latency_ms}ms):</strong> {t.ai}</div>
                      </div>
                    ))}
                    {Array.isArray(r.notes) && r.notes.length > 0 && (
                      <div className="text-[10px] text-amber-600 font-semibold">{r.notes.join(" | ")}</div>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {isEditModalOpen && editingNode && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4 text-slate-900 dark:text-white max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Edit2 size={16} className="text-sky-500" />
                Düğüm Özelliklerini Düzenle
              </h3>
              <button onClick={() => setIsEditModalOpen(false)} className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Düğüm Başlığı</label>
                <input
                  type="text"
                  value={editingNode.title}
                  onChange={(e) => setEditingNode(prev => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                />
              </div>

              {editingNode.type === "greeting" && (
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Açılış Metni</label>
                  <textarea
                    rows={3}
                    value={editingNode.data?.text || ""}
                    onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, text: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              )}

              {editingNode.type === "dialogue" && (
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Diyalog / Konuşma Scripti</label>
                  <textarea
                    rows={4}
                    value={editingNode.data?.script || ""}
                    onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, script: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              )}

              {editingNode.type === "intent_branch" && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold">Niyet / Koşul Dalları</label>
                    <button
                      type="button"
                      onClick={() => {
                        const existing = Array.isArray(editingNode.data?.intents) ? editingNode.data.intents : [];
                        const nextKey = `branch_${Date.now()}`;
                        setEditingNode(prev => ({
                          ...prev,
                          data: {
                            ...prev.data,
                            intents: [...existing, { key: nextKey, label: `Yeni Koşul ${existing.length + 1}`, targetNode: "" }]
                          }
                        }));
                      }}
                      title="Yeni Niyet Dalı Ekle"
                      className={`${bg} ${hover} text-white rounded-xl h-8 w-8 flex items-center justify-center shrink-0 transition`}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {(Array.isArray(editingNode.data?.intents) ? editingNode.data.intents : []).map((intent, idx) => (
                      <div key={intent.key || idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={intent.label || ""}
                          onChange={(e) => {
                            const updated = (editingNode.data?.intents || []).map((it, i) =>
                              i === idx ? { ...it, label: e.target.value } : it
                            );
                            setEditingNode(prev => ({ ...prev, data: { ...prev.data, intents: updated } }));
                          }}
                          placeholder="Örn: Evet, satış temsilcisi ile görüşmek istiyor"
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const updated = (editingNode.data?.intents || []).filter((_, i) => i !== idx);
                            setEditingNode(prev => ({ ...prev, data: { ...prev.data, intents: updated } }));
                          }}
                          title="Dalı Sil"
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500 hover:border-rose-300 transition"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Her dalın sağındaki ok noktasından sürükleyerek veya tıklayarak hedef düğüme bağlayabilirsiniz.
                  </p>
                </div>
              )}

              {editingNode.type === "directory_lookup" && (() => {
                const fbType = editingNode.data?.fallback_type || "extension";
                const maxRetries = Number(editingNode.data?.max_retries) || 3;
                const incUsers = editingNode.data?.include_users !== false;
                const incQueues = editingNode.data?.include_queues !== false;
                const incRgs = editingNode.data?.include_ring_groups !== false;
                const incAis = editingNode.data?.include_ai_agents !== false;
                const peerAiAgents = systemAiAgents.filter((a) => String(a.id) !== String(agent?.id || ""));
                const filteredPeerAiAgents = peerAiAgents.filter((a) => {
                  const q = (targetSearch || "").toLowerCase().trim();
                  if (!q) return true;
                  return (a.name || "").toLowerCase().includes(q) || (a.id || "").toLowerCase().includes(q);
                });
                const scopeItems = [
                  { key: "include_users", label: "Personel / Dahililer", count: systemUsers.length, active: incUsers },
                  { key: "include_queues", label: "ACD Kuyrukları", count: systemQueues.length, active: incQueues },
                  { key: "include_ring_groups", label: "Çalma Grupları", count: systemRingGroups.length, active: incRgs },
                  { key: "include_ai_agents", label: "AI Temsilciler (AI → AI)", count: peerAiAgents.length, active: incAis }
                ];
                const fallbackTypeOptions = [
                  { id: "extension", label: "Dahili" },
                  { id: "queue", label: "ACD Kuyruk" },
                  { id: "ring_group", label: "Çalma Grubu" },
                  { id: "ai_agent", label: "AI Temsilci" },
                  { id: "ivr", label: "IVR / Akış" },
                  { id: "custom", label: "Özel / GSM" },
                  { id: "hangup", label: "Kapat" }
                ];
                return (
                <div className="space-y-3.5">
                  <div className={`p-3 ${lightBg} border ${borderLight} rounded-xl text-xs ${lightText}`}>
                    <p className="font-bold mb-1">Akıllı Rehber &amp; Birim / AI Aktarım Motoru</p>
                    <p className="text-[11px] leading-relaxed opacity-90">
                      Arayan kişi bir personelin adını (&ldquo;Anıl Acar&rdquo;), bir departman/kuyruk veya çalma grubunu (&ldquo;Muhasebe&rdquo;) ya da başka bir AI temsilciyi (&ldquo;Teknik Destek&rdquo;) söylediğinde AI otomatik eşleştirip doğrudan bağlar. AI → AI aktarımda hat kesilmeden diğer AI asistan kendi akışıyla devralır.
                    </p>
                  </div>

                  {/* 4-Scope Selector */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    <label className="block text-slate-700 dark:text-slate-300 font-bold text-xs">
                      Rehber Kapsamı (AI Nerelere Bağlayabilir?)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {scopeItems.map((sc) => (
                        <button
                          key={sc.key}
                          type="button"
                          onClick={() =>
                            setEditingNode((prev) => ({
                              ...prev,
                              data: { ...prev.data, [sc.key]: !sc.active }
                            }))
                          }
                          className={`px-2.5 py-2 rounded-xl border text-left transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                            sc.active
                              ? `${lightBg} ${border} ${lightText} font-bold shadow-xs`
                              : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <span className="text-[11px] truncate">{sc.active ? "✓ " : ""}{sc.label}</span>
                          <span className="text-[10px] font-mono opacity-80 shrink-0">{sc.count}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Kişi Bulunduğunda Transfer Öncesi Anons</label>
                    <input
                      type="text"
                      value={editingNode.data?.announcement || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, announcement: e.target.value } }))}
                      placeholder="Örn: Sizi aradığınız kişiye yönlendiriyorum, lütfen hatta kalınız..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  {/* Max Retries Selector */}
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-slate-700 dark:text-slate-300 font-bold text-xs">
                        Kişi Bulunamazsa Deneme Hakkı
                      </label>
                      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-lg ${lightBg} ${lightText}`}>
                        {maxRetries} Deneme
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[1, 2, 3, 4, 5].map((cnt) => {
                        const isAct = maxRetries === cnt;
                        return (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => setEditingNode(prev => ({ ...prev, data: { ...prev.data, max_retries: cnt } }))}
                            className={`py-1.5 rounded-lg text-xs font-bold border transition-all ${
                              isAct
                                ? `${bg} ${border} text-white shadow-sm`
                                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700"
                            }`}
                          >
                            {cnt} Kez
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Kişi rehberde bulunamadığında AI bunu açıkça bildirir ve {maxRetries} kez tekrar isim sorar; yalnızca {maxRetries}. denemede de bulunamazsa aşağıdaki varsayılan hedefe geçer.
                    </p>
                  </div>

                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Kişi Bulunamadığında Söylenecek Uyarı Mesajı</label>
                    <input
                      type="text"
                      value={editingNode.data?.not_found_message || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, not_found_message: e.target.value } }))}
                      placeholder="Örn: Üzgünüm, belirttiğiniz ismi sistem rehberimizde bulamadım. İsim veya soyismini tekrar paylaşabilir misiniz?"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  {/* Fallback Destination Type Switcher */}
                  <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                    <div>
                      <label className="block text-slate-700 dark:text-slate-300 font-bold text-xs mb-1.5">
                        Deneme Hakkı Dolunca Yönlendirilecek Varsayılan Hedef
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                        {fallbackTypeOptions.map((opt) => {
                          const isAct = fbType === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setTargetSearch("");
                                setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    fallback_type: opt.id,
                                    fallback_target: opt.id === "hangup" ? "" : (prev.data?.fallback_type === opt.id ? prev.data?.fallback_target : ""),
                                    fallback_name: opt.id === "hangup" ? "Çağrıyı Sonlandır" : (prev.data?.fallback_type === opt.id ? prev.data?.fallback_name : "")
                                  }
                                }));
                              }}
                              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-all ${
                                isAct
                                  ? `${bg} text-white shadow-sm`
                                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {fbType === "extension" && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-slate-600 dark:text-slate-400 font-semibold text-xs">Varsayılan Dahili Seçimi</label>
                          <span className="text-[10px] text-slate-400">{filteredUsers.length} Temsilci</span>
                        </div>
                        <div className="relative mb-2">
                          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                          <input
                            type="text"
                            value={targetSearch}
                            onChange={(e) => setTargetSearch(e.target.value)}
                            placeholder="Dahili veya isim ara..."
                            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                          />
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-200 dark:border-slate-800 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950">
                          {filteredUsers.map((u) => {
                            const isSelected = editingNode.data?.fallback_target === str(u.extension);
                            return (
                              <div
                                key={u.id || u.extension}
                                onClick={() => setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    fallback_target: str(u.extension),
                                    fallback_name: `${u.extension} - ${u.full_name}`
                                  }
                                }))}
                                className={`p-2 rounded-lg flex items-center justify-between cursor-pointer border text-xs transition-colors ${
                                  isSelected
                                    ? `${lightBg} ${border} ${lightText} font-bold shadow-sm`
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300"
                                }`}
                              >
                                <span className="font-mono font-bold text-xs">{u.extension} - {u.full_name}</span>
                                <span className="text-[10px] text-slate-400 capitalize">{u.role}</span>
                              </div>
                            );
                          })}
                          {filteredUsers.length === 0 && (
                            <p className="text-center py-3 text-slate-400 text-[11px] italic">Eşleşen temsilci bulunamadı.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {fbType === "queue" && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-slate-600 dark:text-slate-400 font-semibold text-xs">Varsayılan ACD Kuyruk Seçimi</label>
                          <span className="text-[10px] text-slate-400">{filteredQueues.length} Kuyruk</span>
                        </div>
                        <div className="relative mb-2">
                          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                          <input
                            type="text"
                            value={targetSearch}
                            onChange={(e) => setTargetSearch(e.target.value)}
                            placeholder="Kuyruk adı veya numarası ara..."
                            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                          />
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-200 dark:border-slate-800 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950">
                          {filteredQueues.map((q) => {
                            const qVal = q.extension ? str(q.extension) : str(q.name);
                            const qLabel = q.extension ? `${q.extension} - ${q.name}` : q.name;
                            const isSelected = editingNode.data?.fallback_target === qVal;
                            return (
                              <div
                                key={q.id || qVal}
                                onClick={() => setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    fallback_target: qVal,
                                    fallback_name: qLabel
                                  }
                                }))}
                                className={`p-2 rounded-lg flex items-center justify-between cursor-pointer border text-xs transition-colors ${
                                  isSelected
                                    ? `${lightBg} ${border} ${lightText} font-bold shadow-sm`
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300"
                                }`}
                              >
                                <span className="font-mono font-bold text-xs truncate">{qLabel}</span>
                                <span className="text-[10px] text-slate-400 uppercase">{q.strategy || "ACD"}</span>
                              </div>
                            );
                          })}
                          {filteredQueues.length === 0 && (
                            <p className="text-center py-3 text-slate-400 text-[11px] italic">Eşleşen kuyruk bulunamadı.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {fbType === "ring_group" && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-slate-600 dark:text-slate-400 font-semibold text-xs">Varsayılan Çalma Grubu Seçimi</label>
                          <span className="text-[10px] text-slate-400">{filteredRingGroups.length} Grup</span>
                        </div>
                        <div className="relative mb-2">
                          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                          <input
                            type="text"
                            value={targetSearch}
                            onChange={(e) => setTargetSearch(e.target.value)}
                            placeholder="Çalma grubu adı veya numarası ara..."
                            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                          />
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-200 dark:border-slate-800 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950">
                          {filteredRingGroups.map((rg) => {
                            const rgVal = String(rg.extension || rg.name);
                            const rgLabel = `${rg.extension} - ${rg.name}`;
                            const isSelected = editingNode.data?.fallback_target === rgVal;
                            return (
                              <div
                                key={rg.id || rgVal}
                                onClick={() => setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    fallback_target: rgVal,
                                    fallback_name: rgLabel
                                  }
                                }))}
                                className={`p-2 rounded-lg flex items-center justify-between cursor-pointer border text-xs transition-colors ${
                                  isSelected
                                    ? `${lightBg} ${border} ${lightText} font-bold shadow-sm`
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300"
                                }`}
                              >
                                <span className="font-mono font-bold text-xs truncate">{rgLabel}</span>
                                <span className="text-[10px] text-slate-400 uppercase">{rg.strategy || "ringall"}</span>
                              </div>
                            );
                          })}
                          {filteredRingGroups.length === 0 && (
                            <p className="text-center py-3 text-slate-400 text-[11px] italic">Eşleşen çalma grubu bulunamadı.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {fbType === "ai_agent" && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-slate-600 dark:text-slate-400 font-semibold text-xs">Varsayılan AI Temsilci Seçimi</label>
                          <span className="text-[10px] text-slate-400">{filteredPeerAiAgents.length} AI Temsilci</span>
                        </div>
                        <div className="relative mb-2">
                          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                          <input
                            type="text"
                            value={targetSearch}
                            onChange={(e) => setTargetSearch(e.target.value)}
                            placeholder="AI temsilci adı ara..."
                            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                          />
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-200 dark:border-slate-800 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950">
                          {filteredPeerAiAgents.map((ag) => {
                            const agVal = String(ag.id);
                            const isSelected = editingNode.data?.fallback_target === agVal;
                            return (
                              <div
                                key={agVal}
                                onClick={() => setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    fallback_target: agVal,
                                    fallback_name: ag.name || agVal
                                  }
                                }))}
                                className={`p-2 rounded-lg flex items-center justify-between cursor-pointer border text-xs transition-colors ${
                                  isSelected
                                    ? `${lightBg} ${border} ${lightText} font-bold shadow-sm`
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300"
                                }`}
                              >
                                <span className="font-bold text-xs truncate">{ag.name || agVal}</span>
                                <span className="text-[10px] text-slate-400 font-mono">{agVal}</span>
                              </div>
                            );
                          })}
                          {filteredPeerAiAgents.length === 0 && (
                            <p className="text-center py-3 text-slate-400 text-[11px] italic">Aktarılabilecek başka aktif AI temsilci bulunamadı.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {fbType === "ivr" && (
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-slate-600 dark:text-slate-400 font-semibold text-xs">Varsayılan IVR / Çağrı Akışı Seçimi</label>
                          <span className="text-[10px] text-slate-400">{filteredWorkflows.length} Akış</span>
                        </div>
                        <div className="relative mb-2">
                          <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                          <input
                            type="text"
                            value={targetSearch}
                            onChange={(e) => setTargetSearch(e.target.value)}
                            placeholder="IVR veya çağrı akışı adı ara..."
                            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                          />
                        </div>
                        <div className="max-h-36 overflow-y-auto space-y-1 pr-1 border border-slate-200 dark:border-slate-800 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-950">
                          {filteredWorkflows.map((wf) => {
                            const wfId = String(wf.id || "");
                            const wfName = wf.name || wfId;
                            const isSelected = editingNode.data?.fallback_target === wfId;
                            return (
                              <div
                                key={wfId}
                                onClick={() => setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    fallback_target: wfId,
                                    fallback_name: wfName
                                  }
                                }))}
                                className={`p-2 rounded-lg flex items-center justify-between cursor-pointer border text-xs transition-colors ${
                                  isSelected
                                    ? `${lightBg} ${border} ${lightText} font-bold shadow-sm`
                                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-slate-300"
                                }`}
                              >
                                <span className="font-semibold text-xs truncate">{wfName}</span>
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${wf.status === "active" ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-slate-200 dark:bg-slate-800 text-slate-500"}`}>
                                  {wf.status === "active" ? "Aktif" : "Pasif"}
                                </span>
                              </div>
                            );
                          })}
                          {filteredWorkflows.length === 0 && (
                            <p className="text-center py-3 text-slate-400 text-[11px] italic">Kayıtlı IVR / çağrı akışı bulunamadı.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {fbType === "custom" && (
                      <div className="space-y-2.5">
                        <div>
                          <label className="block text-slate-600 dark:text-slate-400 font-semibold text-xs mb-1">Harici Numara / GSM</label>
                          <input
                            type="text"
                            value={editingNode.data?.fallback_target || ""}
                            onChange={(e) => setEditingNode(prev => ({
                              ...prev,
                              data: {
                                ...prev.data,
                                fallback_target: e.target.value,
                                fallback_name: e.target.value
                              }
                            }))}
                            placeholder="Örn: 05071796372"
                            className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none font-mono"
                          />
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                          <label className="block text-slate-600 dark:text-slate-400 font-semibold text-[11px]">
                            Dış Arama Çıkış Yöntemi
                          </label>
                          <div className="grid grid-cols-3 gap-1 p-0.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                            {[
                              { id: "rule", label: "Giden Kural" },
                              { id: "trunk", label: "SIP Trunk" },
                              { id: "auto", label: "Otomatik" }
                            ].map((opt) => {
                              const activeMode = editingNode.data?.outbound_mode || "auto";
                              const isAct = activeMode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setEditingNode(prev => ({
                                    ...prev,
                                    data: {
                                      ...prev.data,
                                      outbound_mode: opt.id,
                                      ...(opt.id === "auto" ? { outbound_trunk_id: "", outbound_rule_id: "" } : {})
                                    }
                                  }))}
                                  className={`py-1 rounded-md text-[11px] font-semibold transition-colors ${
                                    isAct ? `${bg} text-white` : "text-slate-500 dark:text-slate-400"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                          {(editingNode.data?.outbound_mode || "auto") === "rule" && (
                            <select
                              value={editingNode.data?.outbound_rule_id || ""}
                              onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, outbound_rule_id: e.target.value, outbound_trunk_id: "" } }))}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                            >
                              <option value="">-- Giden Arama Kuralı Seçin --</option>
                              {systemOutboundRules.map((r) => (
                                <option key={r.id || r.name} value={r.id || r.name}>{r.name} {r.prefix ? `(${r.prefix})` : ""}</option>
                              ))}
                            </select>
                          )}
                          {(editingNode.data?.outbound_mode || "auto") === "trunk" && (
                            <select
                              value={editingNode.data?.outbound_trunk_id || ""}
                              onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, outbound_trunk_id: e.target.value, outbound_rule_id: "" } }))}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white"
                            >
                              <option value="">-- SIP Trunk (Dış Hat) Seçin --</option>
                              {systemTrunks.map((t) => (
                                <option key={t.id || t.name} value={t.id || t.name}>{t.name}</option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    )}

                    {fbType === "hangup" && (
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                        Arayan kişi {maxRetries} denemede de rehberde bulunamadığında AI aşağıdaki vedalaşma cümlesini okuyarak çağrıyı nazikçe sonlandırır.
                      </div>
                    )}

                    <div>
                      <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1 text-xs">
                        {fbType === "hangup" ? "Deneme Hakkı Dolunca Vedalaşma Mesajı" : "Deneme Hakkı Dolunca Varsayılan Hedefe Geçiş Anonsu"}
                      </label>
                      <input
                        type="text"
                        value={editingNode.data?.fallback_announcement || ""}
                        onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, fallback_announcement: e.target.value } }))}
                        placeholder={fbType === "hangup"
                          ? "Örn: Aradığınız kişiyi rehberde bulamadım, iyi günler dilerim."
                          : "Örn: Aradığınız kişiyi rehberde bulamadım, sizi ilgili birimimize aktarıyorum."
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
                );
              })()}

              {editingNode.type === "transfer" && (
                <div className="space-y-3">
                  {/* Transfer Target Type Switcher */}
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Hedef Türü</label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setEditingNode(prev => ({ ...prev, data: { ...prev.data, target_type: "extension" } }))}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                          (editingNode.data?.target_type || "extension") === "extension"
                            ? "bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 shadow-sm"
                            : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                      >
                        <Users size={13} />
                        <span>Dahili</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingNode(prev => ({ ...prev, data: { ...prev.data, target_type: "ring_group" } }))}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                          editingNode.data?.target_type === "ring_group"
                            ? "bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-sm"
                            : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                      >
                        <PhoneCall size={13} />
                        <span>Çalma Grubu</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingNode(prev => ({ ...prev, data: { ...prev.data, target_type: "queue" } }))}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                          editingNode.data?.target_type === "queue"
                            ? "bg-white dark:bg-slate-800 text-purple-600 dark:text-purple-400 shadow-sm"
                            : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                      >
                        <Layers size={13} />
                        <span>ACD Kuyruk</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEditingNode(prev => ({ ...prev, data: { ...prev.data, target_type: "custom" } }))}
                        className={`py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
                          editingNode.data?.target_type === "custom"
                            ? "bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-sm"
                            : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                        }`}
                      >
                        <PhoneCall size={13} />
                        <span>Özel / GSM</span>
                      </button>
                    </div>
                  </div>

                  {/* Transfer Announcement Prompt */}
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Transfer Öncesi Anons Metni</label>
                    <input
                      type="text"
                      value={editingNode.data?.announcement || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, announcement: e.target.value } }))}
                      placeholder="Örn: Sizi müşteri hizmetleri temsilcimize aktarıyorum..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>

                  {/* Target Selection Lists */}
                  {(editingNode.data?.target_type || "extension") === "extension" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-slate-600 dark:text-slate-400 font-semibold">Dahili Temsilci Seçimi</label>
                        <span className="text-[10px] text-slate-400">{filteredUsers.length} Temsilci</span>
                      </div>

                      {/* Search Input Filter */}
                      <div className="relative">
                        <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                        <input
                          type="text"
                          value={targetSearch}
                          onChange={(e) => setTargetSearch(e.target.value)}
                          placeholder="Dahili veya isim ile ara..."
                          className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                        />
                      </div>

                      {/* Scrollable Users List */}
                      <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                        {filteredUsers.map((u) => {
                          const isSelected = editingNode.data?.target === str(u.extension);
                          return (
                            <div
                              key={u.id || u.extension}
                              onClick={() => setEditingNode(prev => ({
                                ...prev,
                                data: {
                                  ...prev.data,
                                  target: str(u.extension),
                                  target_name: `${u.extension} - ${u.full_name}`
                                }
                              }))}
                              className={`p-2 rounded-xl flex items-center justify-between cursor-pointer border transition-colors ${
                                isSelected
                                  ? "bg-sky-50 dark:bg-sky-950/40 border-sky-500 text-sky-700 dark:text-sky-300 font-bold shadow-sm"
                                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200"
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <span className="font-mono font-bold text-xs bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded">{u.extension}</span>
                                <span className="truncate">{u.full_name}</span>
                              </div>
                              <span className="text-[10px] text-slate-400 capitalize">{u.role}</span>
                            </div>
                          );
                        })}
                        {filteredUsers.length === 0 && (
                          <p className="text-center py-3 text-slate-400 text-[11px] italic">Eşleşen dahili temsilci bulunamadı.</p>
                        )}
                      </div>
                    </div>
                  )}

                  {editingNode.data?.target_type === "ring_group" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-slate-600 dark:text-slate-400 font-semibold">Çalma Grubu Seçimi</label>
                        <span className="text-[10px] text-slate-400">{filteredRingGroups.length} Grup</span>
                      </div>
                      <div className="relative">
                        <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                        <input
                          type="text"
                          value={targetSearch}
                          onChange={(e) => setTargetSearch(e.target.value)}
                          placeholder="Çalma grubu adı veya numarası ile ara..."
                          className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                        />
                      </div>
                      <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                        {filteredRingGroups.map((rg) => {
                          const rgVal = String(rg.extension || rg.name);
                          const rgLabel = `${rg.extension} - ${rg.name}`;
                          const isSelected = editingNode.data?.target === rgVal;
                          return (
                            <div
                              key={rg.id || rgVal}
                              onClick={() => setEditingNode(prev => ({
                                ...prev,
                                data: { ...prev.data, target: rgVal, target_name: rgLabel }
                              }))}
                              className={`p-2 rounded-xl flex items-center justify-between cursor-pointer border transition-colors ${
                                isSelected
                                  ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold shadow-sm"
                                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200"
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <span className="font-mono font-bold text-xs bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded">{rg.extension}</span>
                                <span className="truncate">{rg.name}</span>
                              </div>
                              <span className="text-[10px] text-slate-400 uppercase">{rg.strategy || "ringall"}</span>
                            </div>
                          );
                        })}
                        {filteredRingGroups.length === 0 && (
                          <p className="text-center py-3 text-slate-400 text-[11px] italic">Eşleşen çalma grubu bulunamadı.</p>
                        )}
                      </div>
                    </div>
                  )}

                  {editingNode.data?.target_type === "queue" && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-slate-600 dark:text-slate-400 font-semibold">ACD Kuyruk Seçimi</label>
                        <span className="text-[10px] text-slate-400">{filteredQueues.length} Kuyruk</span>
                      </div>

                      {/* Search Input Filter */}
                      <div className="relative">
                        <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                        <input
                          type="text"
                          value={targetSearch}
                          onChange={(e) => setTargetSearch(e.target.value)}
                          placeholder="Kuyruk adı veya numarası ile ara..."
                          className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                        />
                      </div>

                      {/* Scrollable Queues List */}
                      <div className="max-h-48 overflow-y-auto space-y-1 pr-1">
                        {filteredQueues.map((q) => {
                          const qVal = q.extension ? str(q.extension) : str(q.name);
                          const qLabel = q.extension ? `${q.extension} - ${q.name}` : q.name;
                          const isSelected = editingNode.data?.target === qVal;
                          return (
                            <div
                              key={q.id || qVal}
                              onClick={() => setEditingNode(prev => ({
                                ...prev,
                                data: {
                                  ...prev.data,
                                  target: qVal,
                                  target_name: qLabel
                                }
                              }))}
                              className={`p-2 rounded-xl flex items-center justify-between cursor-pointer border transition-colors ${
                                isSelected
                                  ? "bg-purple-50 dark:bg-purple-950/40 border-purple-500 text-purple-700 dark:text-purple-300 font-bold shadow-sm"
                                  : "bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200"
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                {q.extension && <span className="font-mono font-bold text-xs bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 rounded">{q.extension}</span>}
                                <span className="truncate">{q.name}</span>
                              </div>
                              <span className="text-[10px] text-slate-400 uppercase">{q.strategy || "ACD"}</span>
                            </div>
                          );
                        })}
                        {filteredQueues.length === 0 && (
                          <p className="text-center py-3 text-slate-400 text-[11px] italic">Eşleşen ACD kuyruğu bulunamadı.</p>
                        )}
                      </div>
                    </div>
                  )}

                  {editingNode.data?.target_type === "custom" && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Harici Numara / GSM</label>
                        <input
                          type="text"
                          value={editingNode.data?.target || ""}
                          onChange={(e) => setEditingNode(prev => ({
                            ...prev,
                            data: {
                              ...prev.data,
                              target: e.target.value,
                              target_name: e.target.value
                            }
                          }))}
                          placeholder="Örn: 05071796372"
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none font-mono"
                        />
                      </div>

                      {/* Outbound Route / Trunk Selection for GSM Transfer */}
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2.5">
                        <label className="block text-slate-700 dark:text-slate-300 font-bold text-xs">
                          Dış Arama Çıkış Yöntemi (Hangi Hat / Kural Üzerinden Arasın?)
                        </label>
                        <div className="grid grid-cols-3 gap-1.5 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                          {[
                            { id: "rule", label: "Giden Kural" },
                            { id: "trunk", label: "SIP Trunk" },
                            { id: "auto", label: "Otomatik" }
                          ].map((opt) => {
                            const activeMode = editingNode.data?.outbound_mode || "auto";
                            const isAct = activeMode === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    outbound_mode: opt.id
                                  }
                                }))}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors ${
                                  isAct
                                    ? `${bg} text-white shadow-sm`
                                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        {(editingNode.data?.outbound_mode || "auto") === "rule" && (
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-slate-400 font-semibold mb-1">
                              Kullanılacak Giden Arama Kuralı
                            </label>
                            <select
                              value={editingNode.data?.outbound_rule_id || ""}
                              onChange={(e) => {
                                const rId = e.target.value;
                                const rObj = systemOutboundRules.find(r => String(r.id || r.name) === rId);
                                setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    outbound_rule_id: rId,
                                    outbound_rule_name: rObj ? (rObj.name || rId) : "",
                                    outbound_trunk_id: "",
                                    outbound_trunk_name: ""
                                  }
                                }));
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                            >
                              <option value="">-- Giden Arama Kuralı Seçin --</option>
                              {systemOutboundRules.map((r) => {
                                const rVal = String(r.id || r.name);
                                const trkLabel = r.trunk_name || r.trunk || "";
                                return (
                                  <option key={rVal} value={rVal}>
                                    {r.name || rVal}{trkLabel ? ` (${trkLabel})` : ""}
                                  </option>
                                );
                              })}
                            </select>
                            {systemOutboundRules.length === 0 && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                                Tanımlı aktif giden arama kuralı bulunamadı. Doğrudan SIP Trunk seçebilirsiniz.
                              </p>
                            )}
                          </div>
                        )}

                        {(editingNode.data?.outbound_mode || "auto") === "trunk" && (
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-slate-400 font-semibold mb-1">
                              Doğrudan Çıkış Yapılacak SIP Trunk (Dış Hat)
                            </label>
                            <select
                              value={editingNode.data?.outbound_trunk_id || ""}
                              onChange={(e) => {
                                const tVal = e.target.value;
                                const tObj = systemTrunks.find(t => String(t.trunk_name || t.id) === tVal);
                                setEditingNode(prev => ({
                                  ...prev,
                                  data: {
                                    ...prev.data,
                                    outbound_trunk_id: tVal,
                                    outbound_trunk_name: tObj ? (tObj.trunk_name || tObj.name || tVal) : "",
                                    outbound_rule_id: "",
                                    outbound_rule_name: ""
                                  }
                                }));
                              }}
                              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs focus:outline-none"
                            >
                              <option value="">-- SIP Trunk Seçin --</option>
                              {systemTrunks.map((t) => {
                                const tVal = String(t.trunk_name || t.id);
                                const did = t.did_number || t.username || "";
                                return (
                                  <option key={tVal} value={tVal}>
                                    {t.trunk_name || t.name || tVal}{did ? ` (${did})` : ""}
                                  </option>
                                );
                              })}
                            </select>
                            {systemTrunks.length === 0 && (
                              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                                Aktif SIP Trunk bulunamadı.
                              </p>
                            )}
                          </div>
                        )}

                        {(editingNode.data?.outbound_mode || "auto") === "auto" && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Santral mevcut giden arama kuralları ve varsayılan dış hat üzerinden otomatik çıkış yapar.
                          </p>
                        )}

                        {/* Fast GSM Route Check & Live Ring Test Buttons */}
                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={gsmTestLoading}
                            onClick={() => handleTestGsmTransfer(false)}
                            className="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                          >
                            <Activity size={12} />
                            <span>{gsmTestLoading ? "Kontrol..." : "Rotayı Kontrol Et"}</span>
                          </button>
                          <button
                            type="button"
                            disabled={gsmTestLoading}
                            onClick={() => handleTestGsmTransfer(true)}
                            className={`flex-1 px-3 py-1.5 rounded-xl ${bg} ${hover} text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-50`}
                          >
                            <PhoneCall size={12} />
                            <span>{gsmTestLoading ? "Aranıyor..." : "GSM'i Şimdi Çaldır"}</span>
                          </button>
                        </div>

                        {gsmTestResult && (
                          <div
                            className={`p-2.5 rounded-xl text-[11px] border space-y-1 ${
                              gsmTestResult.status === "success"
                                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
                                : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            <p className="font-bold">{gsmTestResult.message}</p>
                            {gsmTestResult.dial_string && (
                              <p className="font-mono text-[10px] opacity-85 break-all">
                                ACL: {gsmTestResult.acl} | Hat: {gsmTestResult.trunk_name || "-"} | CID: {gsmTestResult.caller_id || "-"}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {editingNode.type === "kvkk" && (
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">KVKK Aydınlatma & Onay Metni</label>
                  <textarea
                    rows={3}
                    value={editingNode.data?.consent_text || ""}
                    onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, consent_text: e.target.value } }))}
                    placeholder="Örn: Kişisel verilerinizin işlenmesini onaylıyor musunuz?"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              )}

              {editingNode.type === "form_capture" && (
                <div className="space-y-2">
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold">
                    Toplanacak Bilgiler (Her satıra veya virgülle bir alan yazın)
                  </label>
                  <textarea
                    rows={5}
                    value={
                      typeof editingNode.data?.fieldsText === "string"
                        ? editingNode.data.fieldsText
                        : Array.isArray(editingNode.data?.fields)
                        ? editingNode.data.fields.join("\n")
                        : (editingNode.data?.fields || "")
                    }
                    onChange={(e) => {
                      setEditingNode(prev => ({
                        ...prev,
                        data: { ...prev.data, fieldsText: e.target.value }
                      }));
                    }}
                    placeholder={"Ad Soyad\nFirma Adı\nTelefon Numarası\nE-Posta Adresi\nTalep Özeti"}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                  <p className="text-[10px] text-slate-500">
                    AI temsilci bu alanları müşteriye sırasıyla sorar, teyit eder ve sonraki adıma (ör. E-Posta Gönder) aktarır.
                  </p>
                </div>
              )}

              {editingNode.type === "send_email" && (
                <div className="space-y-3">
                  <div className="p-3 bg-orange-50 dark:bg-orange-950/30 border border-orange-200 dark:border-orange-800/60 rounded-xl text-[11px] text-orange-800 dark:text-orange-200 leading-relaxed">
                    Bilgiler toplandığında AI temsilci arayan numara, saat ve toplanan tüm form bilgilerini aşağıdaki adrese SMTP üzerinden otomatik e-posta olarak gönderir.
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Alıcı E-Posta Adresi (To)</label>
                    <input
                      type="text"
                      value={editingNode.data?.to_email || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, to_email: e.target.value } }))}
                      placeholder="satis@firmaniz.com (birden fazla için virgülle ayırın)"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Bilgi / CC (Opsiyonel)</label>
                    <input
                      type="text"
                      value={editingNode.data?.cc_emails || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, cc_emails: e.target.value } }))}
                      placeholder="yonetim@firmaniz.com"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">E-Posta Konusu</label>
                    <input
                      type="text"
                      value={editingNode.data?.subject || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, subject: e.target.value } }))}
                      placeholder="Yeni Satış & Teklif Talebi"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">E-Posta İçerik Talimatı</label>
                    <textarea
                      rows={2}
                      value={editingNode.data?.body_instructions || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, body_instructions: e.target.value } }))}
                      placeholder="Toplanan tüm bilgileri maddeler halinde özetle."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Gönderim Sonrası Müşteriye Söylenecek Bilgi</label>
                    <input
                      type="text"
                      value={editingNode.data?.announcement || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, announcement: e.target.value } }))}
                      placeholder="Bilgilerinizi satış ekibimize ilettim, en kısa sürede dönüş yapılacaktır."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {editingNode.type === "api_lookup" && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">HTTP Metodu</label>
                    <select
                      value={editingNode.data?.method || "GET"}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, method: e.target.value } }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">API / Webhook URL</label>
                    <input
                      type="text"
                      value={editingNode.data?.url || ""}
                      onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, url: e.target.value } }))}
                      placeholder="https://api.firmaniz.com/crm/sorgu"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none font-mono"
                    />
                  </div>
                </div>
              )}

              {editingNode.type === "hangup" && (
                <div>
                  <label className="block text-slate-600 dark:text-slate-400 font-semibold mb-1">Kapanış Anonsu</label>
                  <input
                    type="text"
                    value={editingNode.data?.farewell || ""}
                    onChange={(e) => setEditingNode(prev => ({ ...prev, data: { ...prev.data, farewell: e.target.value } }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                onClick={handleSaveNodeEdit}
                className={"px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm " + bg}
              >
                Değişiklikleri Kaydet
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// Helper to stringify values safely
function str(val) {
  return val !== null && val !== undefined ? String(val) : "";
}
