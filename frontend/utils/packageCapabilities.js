// Single source-of-truth capability & package tier resolver for Nornia
// Maps existing License Center packages (Starter -> Professional -> Enterprise / Limitsiz / Trial)
// into clean UI capabilities across Sidebar, RoleSettings, AgentPanel, UserSettings, SettingsPanel,
// CallFlow / Routing Editors, Reports and Landing Page preferences.

export const CALL_CENTER_CORE_FEATURES = [
  "acd_queues",
  "breaks",
  "wallboard",
  "supervisor",
  "call_monitor",
  "callback_tasks",
  "smart_callback",
  "omnichannel_csat",
  "dialer"
];

export const CALL_CENTER_REPORT_FEATURES = [
  "reports_perf",
  "agent_timeline",
  "reports_breaks_attendance",
  "reports_notes",
  "reports_disposition",
  "reports_queue",
  "reports_queue_sla",
  "reports_missed",
  "reports_traffic_load",
  "reports_survey",
  "reports_fcr",
  "reports_repeat_callers",
  "reports_supervisor_audit",
  "reports_omnichannel",
  "reports_dialer_callback"
];

export const AI_SUITE_CORE_FEATURES = [
  "dashboard",
  "ai_agents",
  "rag_kb",
  "rule_editor",
  "ai_config_assistant",
  "live_translator",
  "lang_detect",
  "emotion_management",
  "crisis_alerts",
  "ai_whisper",
  "qa",
  "qa_triage",
  "voice_biometrics",
  "ai_providers",
  "ai_task_routing",
  "api_budgets",
  "roi_settings"
];

export const AI_REPORT_FEATURES = [
  "reports_custom_builder",
  "reports_transcripts",
  "reports_sentiment",
  "reports_sentiment_heat",
  "reports_intent",
  "reports_qa",
  "reports_wordcloud",
  "reports_friction",
  "reports_compliance",
  "reports_silence",
  "reports_roi",
  "reports_ceo_summary",
  "reports_ai_appointments_rag",
  "reports_ab_testing"
];

export const AI_WEBPHONE_SUB_FEATURES = [
  "ai_note_assistant",
  "live_translation",
  "voice_interpreter"
];

export const ENTERPRISE_ONLY_FEATURES = new Set([
  ...AI_SUITE_CORE_FEATURES,
  ...AI_REPORT_FEATURES,
  "crm_integrations",
  "active_directory",
  "universal_api",
  "api_management",
  "hotel_pms",
  "tenants"
]);

export const PRO_ONLY_FEATURES = new Set([
  ...CALL_CENTER_CORE_FEATURES,
  ...CALL_CENTER_REPORT_FEATURES,
  "calendar",
  "omnichannel",
  "channels",
  "canned_responses",
  "cti_integration",
  "customer_360"
]);

// Core PBX modules added over time that should remain auto-accessible on legacy PBX licenses
// unless explicitly excluded via "-<id>"
const LEGACY_PBX_AUTO_COMPAT = new Set([
  "ring_groups",
  "realtime_calls",
  "server_control",
  "federation_multisite",
  "kvkk_consent",
  "datetime_settings"
]);

const LEGACY_PBX_REPORT_AUTO_COMPAT = new Set([
  "reports_ring_group",
  "reports_subscriber_summary",
  "reports_direct_missed",
  "reports_recording_access"
]);

export function getAllowedFeatures(licenseStatus) {
  const af = licenseStatus?.allowed_features;
  if (!Array.isArray(af) || af.length === 0) return ["*"];
  return af;
}

export function getAllowedSubFeatures(licenseStatus) {
  const sf = licenseStatus?.allowed_sub_features;
  if (!Array.isArray(sf) || sf.length === 0) return ["*"];
  return sf;
}

export function isFeatureAllowedByLicense(licenseStatus, featId) {
  if (!featId) return true;
  const af = getAllowedFeatures(licenseStatus);
  if (af.includes("*")) return true;
  if (af.includes(`-${featId}`)) return false;
  if (af.includes(featId)) return true;

  // Backward-compatible auto-inclusion for core PBX features on older Starter/PBX keys
  if (LEGACY_PBX_AUTO_COMPAT.has(featId)) {
    const hasCorePbx = ["users", "trunks", "inbound_rules", "pbx", "subscriber_groups"].some((k) => af.includes(k));
    if (hasCorePbx) return true;
  }
  if (LEGACY_PBX_REPORT_AUTO_COMPAT.has(featId)) {
    const hasCoreReports = ["reports_audio", "reports_cdr", "reports_pano", "reports_missed", "reports_all", "reports"].some((k) => af.includes(k));
    if (hasCoreReports) return true;
  }
  return false;
}

export function isSubFeatureAllowedByLicense(licenseStatus, subId) {
  if (!subId) return true;
  const sf = getAllowedSubFeatures(licenseStatus);
  if (sf.includes("*")) return true;
  if (sf.includes(`-${subId}`)) return false;
  return sf.includes(subId);
}

export function hasCallCenterModule(licenseStatus) {
  const af = getAllowedFeatures(licenseStatus);
  if (af.includes("*")) return true;
  return CALL_CENTER_CORE_FEATURES.some((k) => af.includes(k));
}

export function hasQueueModule(licenseStatus) {
  return isFeatureAllowedByLicense(licenseStatus, "acd_queues");
}

export function hasAIModule(licenseStatus) {
  const af = getAllowedFeatures(licenseStatus);
  if (af.includes("*")) return true;
  return AI_SUITE_CORE_FEATURES.some((k) => af.includes(k));
}

export function hasOmnichannelModule(licenseStatus) {
  return isFeatureAllowedByLicense(licenseStatus, "omnichannel");
}

export function getFeatureRequiredTierBadge(featId) {
  if (!featId) return null;
  if (ENTERPRISE_ONLY_FEATURES.has(featId)) return "Enterprise";
  if (PRO_ONLY_FEATURES.has(featId)) return "Pro";
  return null;
}

export function getCallPanelDisplayName(licenseStatus) {
  return hasCallCenterModule(licenseStatus) ? "Temsilci Çağrı Paneli" : "Web Telefon";
}
