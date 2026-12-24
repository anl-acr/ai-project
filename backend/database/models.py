import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean, JSON, Float, UniqueConstraint, LargeBinary
from sqlalchemy.orm import relationship
from pgvector.sqlalchemy import Vector
from backend.database.config import Base

class Tenant(Base):
    __tablename__ = "tenants"

    id = Column(String, primary_key=True, index=True)  # e.g. "tenant-default", "tenant-acme"
    name = Column(String, nullable=False)
    code = Column(String, nullable=False, unique=True, index=True)
    status = Column(String, default="active")  # active, passive
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    license_expires_at = Column(DateTime, nullable=True)  # Expiration date for automatic passive locking
    license_key = Column(String, nullable=True)  # Cryptographic or unique license key code e.g. AIDA-9812-7634
    plan_tier = Column(String, default="professional")  # trial, starter, professional, enterprise
    
    # 1. Yapay Zeka Kotaları
    max_agents = Column(Integer, default=20)
    max_rag_docs = Column(Integer, default=100)
    max_scenarios = Column(Integer, default=20)
    
    # 2. Santral Kotaları
    max_users = Column(Integer, default=50)
    max_announcements = Column(Integer, default=20)
    max_queues = Column(Integer, default=10)
    max_inbound_rules = Column(Integer, default=25)
    max_outbound_rules = Column(Integer, default=25)
    max_pickup_groups = Column(Integer, default=10)
    max_subscriber_groups = Column(Integer, default=10)
    max_phonebook_contacts = Column(Integer, default=500)
    max_trunks = Column(Integer, default=5)
    max_conference_rooms = Column(Integer, default=5)
    max_speed_dials = Column(Integer, default=50)
    max_blacklist_entries = Column(Integer, default=100)
    max_locations = Column(Integer, default=5)
    max_departments = Column(Integer, default=10)
    
    # 3. Çağrı Yönlendirme & Akış Kotaları
    max_call_flows = Column(Integer, default=10)
    max_dialers = Column(Integer, default=5)


class Call(Base):
    __tablename__ = "calls"

    id = Column(String, primary_key=True, index=True)  # Asterisk Unique ID
    tenant_id = Column(String, default="tenant-default", index=True)
    caller_number = Column(String, nullable=False)
    callee_number = Column(String, nullable=False)
    status = Column(String, default="in_progress")  # in_progress, completed, transferred
    start_time = Column(DateTime, default=datetime.datetime.utcnow)
    end_time = Column(DateTime, nullable=True)
    recording_path = Column(String, nullable=True)  # Path to local NAS file
    summary = Column(Text, nullable=True)
    agent_topic = Column(String, nullable=True)
    agent_notes = Column(Text, nullable=True)
    sentiment = Column(String, nullable=True)
    qa_score = Column(Integer, nullable=True)
    qa_report = Column(Text, nullable=True)
    hangup_source = Column(String, nullable=True)
    agent_name = Column(String, nullable=True)
    ended_by = Column(String, nullable=True)
    trunk_name = Column(String, nullable=True)
    answered_at = Column(DateTime, nullable=True)
    talk_duration = Column(Integer, nullable=True)
    ivr_events = Column(JSON, nullable=True)
    callflow_trace = Column(Text, nullable=True)
    transfer_details = Column(JSON, nullable=True)
    acoustic_metrics = Column(JSON, nullable=True)
    silence_percent = Column(Float, nullable=True)
    interruption_count = Column(Integer, nullable=True)
    ai_latency_ms = Column(Integer, nullable=True)
    ai_latency_p95_ms = Column(Integer, nullable=True)
    ai_tokens_used = Column(Integer, nullable=True)
    ai_cost_usd = Column(Float, nullable=True)
    extracted_data = Column(JSON, nullable=True)

    transcripts = relationship("Transcript", back_populates="call", cascade="all, delete-orphan")
    appointments = relationship("Appointment", back_populates="call")


class Transcript(Base):
    __tablename__ = "transcripts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    call_id = Column(String, ForeignKey("calls.id"), nullable=False)
    speaker = Column(String, nullable=False)  # customer, ai, human
    text = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    call = relationship("Call", back_populates="transcripts")


class Rule(Base):
    __tablename__ = "rules"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    rule_type = Column(String, nullable=False)  # faq, routing, prompt
    trigger_keyword = Column(String, nullable=True)  # triggers if keyword matched
    response_text = Column(Text, nullable=True)
    action_to_trigger = Column(String, nullable=True)  # transfer_to_human, book_appointment
    is_active = Column(Boolean, default=True)


class Appointment(Base):
    __tablename__ = "appointments"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    call_id = Column(String, ForeignKey("calls.id"), nullable=True)
    customer_name = Column(String, nullable=False)
    customer_phone = Column(String, nullable=False)
    customer_email = Column(String, nullable=True)
    appointment_time = Column(DateTime, nullable=False)
    status = Column(String, default="confirmed")  # confirmed, cancelled
    notes = Column(Text, nullable=True)

    call = relationship("Call", back_populates="appointments")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    filename = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    embedding = Column(Vector(768), nullable=False)  # Gemini Text Embedding Dimension is 768


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id = Column(String, primary_key=True, index=True)  # UUID string
    tenant_id = Column(String, default="tenant-default", index=True)
    channel = Column(String, nullable=False)  # whatsapp, instagram, telegram, facebook, mail
    sender_info = Column(String, nullable=False)  # Phone number, username, or email
    status = Column(String, default="active")  # active, closed
    assigned_agent = Column(String, default="ai")  # ai, human
    assigned_user = Column(String, nullable=True)  # Name of human agent who took over
    last_message_time = Column(DateTime, default=datetime.datetime.utcnow)
    qa_score = Column(Integer, nullable=True)
    qa_report = Column(Text, nullable=True)
    recipient_info = Column(String, nullable=True)  # Line account name or target phone number ID

    messages = relationship("ChatMessage", back_populates="session", cascade="all, delete-orphan")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    session_id = Column(String, ForeignKey("chat_sessions.id"), nullable=False)
    direction = Column(String, nullable=False)  # inbound, outbound
    sender = Column(String, nullable=False)  # customer, ai, human
    text = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    session = relationship("ChatSession", back_populates="messages")

class InternalChatMessage(Base):
    __tablename__ = "internal_chat_messages"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    sender_id = Column(String, nullable=False, index=True) # extension or username
    receiver_id = Column(String, nullable=False, index=True) # extension, username or 'broadcast'
    text = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    delivered_at = Column(DateTime, nullable=True)
    read_at = Column(DateTime, nullable=True)
    deleted_by = Column(Text, nullable=True)

class Contact(Base):
    __tablename__ = "contacts"
    __table_args__ = (UniqueConstraint("tenant_id", "phone_number", name="uq_contacts_tenant_phone"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    first_name = Column(String, nullable=False)
    last_name = Column(String, nullable=False)
    phone_number = Column(String, nullable=False, index=True)
    email = Column(String, nullable=True, index=True)
    voiceprint = Column(Text, nullable=True)
    is_vip = Column(Boolean, default=False)
    vip_priority = Column(Integer, default=10)
    vip_assigned_extension = Column(String, nullable=True)


class CannedResponse(Base):
    __tablename__ = "canned_responses"
    __table_args__ = (UniqueConstraint("tenant_id", "shortcut", name="uq_canned_tenant_shortcut"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    shortcut = Column(String, nullable=False, index=True)
    title = Column(String, nullable=False)
    content = Column(Text, nullable=False)


class BlacklistItem(Base):
    __tablename__ = "blacklist_items"
    __table_args__ = (UniqueConstraint("tenant_id", "value", name="uq_blacklist_tenant_value"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    type = Column(String, nullable=False)  # phone or email
    value = Column(String, nullable=False, index=True)
    reason = Column(String, nullable=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)


class BlockWord(Base):
    __tablename__ = "block_words"
    __table_args__ = (UniqueConstraint("tenant_id", "word", name="uq_blockword_tenant_word"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    word = Column(String, nullable=False, index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)


class QAQuestion(Base):
    __tablename__ = "qa_questions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    question = Column(String, nullable=False)
    max_score = Column(Integer, default=10)
    is_active = Column(Boolean, default=True)


class EventLog(Base):
    __tablename__ = "event_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    user_id = Column(String, nullable=True)  # Who did the action
    action = Column(String, nullable=False)  # e.g., UPDATE_USER, DELETE_QUEUE
    module = Column(String, nullable=False)  # e.g., Users, Queues, System
    details = Column(Text, nullable=True)    # JSON string of the changes
    ip_address = Column(String, nullable=True)

class SystemSetting(Base):
    __tablename__ = "system_settings"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    key = Column(String, unique=True, index=True, nullable=False)
    value = Column(JSON, nullable=False)

class SystemUser(Base):
    __tablename__ = "system_users"
    __table_args__ = (UniqueConstraint("tenant_id", "extension", name="uq_system_users_tenant_ext"),)
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    full_name = Column(String, nullable=False)
    email = Column(String, nullable=False)
    extension = Column(String, nullable=False, index=True)
    avatar = Column(Text, nullable=True)
    role = Column(String, nullable=False, default="agent")
    is_active = Column(Boolean, default=True)
    gsm_number = Column(String, nullable=True)
    mobile_transfer_enabled = Column(Boolean, default=False)
    theme_color = Column(String, default="rose")
    password = Column(String, nullable=True)
    sip_username = Column(String, nullable=True)
    sip_password = Column(String, nullable=True)
    max_activations = Column(Integer, default=1)
    outbound_caller_id = Column(String, nullable=True)
    forwarding_always = Column(JSON, nullable=True)
    forwarding_busy = Column(JSON, nullable=True)
    forwarding_no_answer = Column(JSON, nullable=True)
    voicemail_active = Column(Boolean, default=False)
    voicemail_announcement = Column(String, nullable=True)
    voicemail_pin = Column(String, nullable=True)
    voicemail_to_email = Column(Boolean, default=False)
    recording_active = Column(Boolean, default=True)
    call_waiting = Column(Boolean, default=True)
    auto_answer_enabled = Column(Boolean, default=False)
    auto_answer_delay_sec = Column(Integer, default=1)
    missed_call_notify = Column(JSON, default=dict)
    ai_secretary = Column(JSON, default=dict)
    ai_concierge_enabled = Column(Boolean, default=False)
    ai_concierge_agent_id = Column(String, nullable=True)
    transport = Column(String, default="UDP")
    active_sessions = Column(JSON, default=list)
    location_id = Column(String, nullable=True)
    department_id = Column(String, nullable=True)
    active_profile = Column(String, default="available")
    profiles = Column(JSON, default=list)
    follow_me = Column(JSON, nullable=True)
    two_factor_enabled = Column(Boolean, default=False)
    two_factor_method = Column(String, default="google_auth")
    two_factor_secret = Column(String, nullable=True)
    two_factor_enrolled = Column(Boolean, default=False)
    managed_users = Column(JSON, default=list)
    managed_queues = Column(JSON, default=list)
    cti_config = Column(JSON, default=dict)
    theme_mode = Column(String, default="light")
    ui_language = Column(String, default="tr")
    call_panel_prefs = Column(JSON, default=dict)
    wallboard_layout = Column(JSON, default=dict)
    max_concurrent_outbound = Column(Integer, default=0)
    outbound_quarantined = Column(Boolean, default=False)
    sip_devices = Column(JSON, default=list)
    boss_secretary = Column(JSON, default=dict)
    hotdesk_config = Column(JSON, default=dict)

class SystemRole(Base):
    __tablename__ = "system_roles"
    __table_args__ = (UniqueConstraint("tenant_id", "role_code", name="uq_system_roles_tenant_code"),)
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    role_code = Column(String, nullable=False, index=True)
    name = Column(String, nullable=False)
    permissions = Column(JSON, default=list)
    allowed_breaks = Column(JSON, default=list)

class Trunk(Base):
    __tablename__ = "trunks"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    trunk_type = Column(String, nullable=False, default="register") # register, peer, account
    trunk_name = Column(String, nullable=False)
    host = Column(String, nullable=True, default="")
    username = Column(String, nullable=True)
    password = Column(String, nullable=True)
    port = Column(Integer, default=5060)
    did_number = Column(String, nullable=True, default="")
    protocol = Column(String, default="udp") # udp, tcp, tls
    greeting_prompt = Column(String, nullable=True)
    transfer_target_type = Column(String, default="extension")
    transfer_target = Column(String, nullable=True, default="200")
    codec = Column(String, default="alaw,ulaw,g722,g729")
    codecs = Column(JSON, default=lambda: ["alaw", "ulaw", "g722", "g729"])
    call_limit_enabled = Column(Boolean, default=False)
    call_limit_direction = Column(String, default="both") # both, outbound, inbound
    max_channels = Column(Integer, default=30)
    monthly_package_minutes = Column(Integer, default=0)
    package_reset_day = Column(Integer, default=1)
    billing_period_seconds = Column(Integer, default=60)
    sip_headers = Column(JSON, default=dict)
    is_active = Column(Boolean, default=True)


class PBXQueue(Base):
    __tablename__ = "pbx_queues"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    extension = Column(String)
    name = Column(String, nullable=False)
    strategy = Column(String, default="ringall")
    timeout = Column(Integer, default=15)
    wrapuptime = Column(Integer, default=0)
    maxlen = Column(Integer, default=0)
    joinempty = Column(String, default="yes")
    leavewhenempty = Column(String, default="no")
    ringinuse = Column(String, default="no")
    queueMembers = Column(JSON, default=list)
    supervisors = Column(JSON, default=list)
    
    # Missing frontend fields
    max_calls = Column(Integer, default=0)
    ring_time = Column(Integer, default=15)
    acw_time = Column(Integer, default=5)
    smart_acw_enabled = Column(Boolean, default=True)
    smart_acw_inactivity_sec = Column(Integer, default=12)
    smart_acw_max_sec = Column(Integer, default=90)
    require_disposition = Column(Boolean, default=False)
    max_concurrent_breaks = Column(Integer, default=0)
    disposition_codes = Column(JSON, default=list)
    join_announcement_enabled = Column(Boolean, default=False)
    join_announcement = Column(String, nullable=True)
    periodic_announcement_enabled = Column(Boolean, default=False)
    periodic_announcement = Column(String, nullable=True)
    periodic_announcement_interval = Column(Integer, default=30)
    hold_music_class = Column(String, default="default")
    position_announcement_enabled = Column(Boolean, default=False)
    position_announcement_interval = Column(Integer, default=60)
    estimated_hold_time_enabled = Column(Boolean, default=False)
    estimated_hold_time_interval = Column(Integer, default=60)
    announce_language = Column(String, default="tr")
    ivr_routes = Column(JSON, default=dict)
    notify_missed_calls = Column(Boolean, default=False)
    notify_missed_channels = Column(JSON, default=lambda: ["notification", "email"])
    show_queue_name = Column(Boolean, default=False)

    # Per-Queue Short Abandon Threshold (Kısa Terk Eşiği — Kayıp / SLA / Callback Hariç Tutma)
    short_abandon_enabled = Column(Boolean, default=False)
    short_abandon_threshold_sec = Column(Integer, default=10)
    short_abandon_exclude_callback = Column(Boolean, default=True)
    omnichannel_max_chats_per_agent = Column(Integer, nullable=True)

    # Per-Queue Agent Call Script (Temsilci Konuşma Metni)
    call_script_enabled = Column(Boolean, default=False)
    call_script_text = Column(Text, default="")

    # Per-Queue Wallboard Proactive Threshold Alerts (Kuyruk Yöneticisi Proaktif Eşik Alarmları)
    wallboard_alert_enabled = Column(Boolean, default=False)
    wallboard_alert_channels = Column(String, default="both")  # both | whatsapp | email
    wallboard_alert_min_sla_pct = Column(Integer, default=80)
    wallboard_alert_max_waiting = Column(Integer, default=5)
    wallboard_alert_max_wait_sec = Column(Integer, default=60)
    wallboard_alert_cooldown_min = Column(Integer, default=15)
    
    # All Agents Busy Fallback Routing
    all_busy_routing_enabled = Column(Boolean, default=False)
    all_busy_destination_type = Column(String, default="")
    all_busy_destination_target = Column(String, default="")
    all_busy_post_announcement_action = Column(String, default="hangup")
    all_busy_post_announcement_target = Column(String, default="")

    # Max Wait Time Fallback Routing
    max_wait_time_enabled = Column(Boolean, default=False)
    max_wait_time = Column(Integer, default=120)
    max_wait_destination_type = Column(String, default="")
    max_wait_destination_target = Column(String, default="")
    max_wait_post_announcement_action = Column(String, default="hangup")
    max_wait_post_announcement_target = Column(String, default="")

    # Max Active Call Duration (Maksimum Görüşme Süresi & WebPhone Uyarısı)
    max_call_duration_enabled = Column(Boolean, default=False)
    max_call_duration_seconds = Column(Integer, default=900)
    max_call_duration_warn_seconds = Column(Integer, default=60)

    # Per-Queue Smart Callback (Otomatik Geri Arama)
    smart_callback_enabled = Column(Boolean, default=False)
    smart_callback_max_wait_seconds = Column(Integer, default=60)
    smart_callback_queue_threshold = Column(Integer, default=3)
    smart_callback_max_retries = Column(Integer, default=3)
    smart_callback_retry_interval = Column(Integer, default=60)
    smart_callback_priority_level = Column(String, default="high")
    smart_callback_outbound_trunk_id = Column(Integer, default=1)
    smart_callback_missed_call_auto = Column(Boolean, default=True)

    # Per-Queue Post-Call Satisfaction Survey (Memnuniyet Anketi)
    survey_enabled = Column(Boolean, default=False)
    survey_channel = Column(String, default="dtmf")  # dtmf | whatsapp | both
    survey_scale = Column(String, default="1-5")  # 1-5 (CSAT) | 0-10 (NPS)
    survey_whatsapp_message = Column(Text, default="")
    survey_question_announcement = Column(String, default="")
    survey_thank_you_announcement = Column(String, default="")
    survey_thank_you_text = Column(String, default="")
    survey_thank_you_voice = Column(String, default="tr-TR-EmelNeural")
    survey_questions = Column(JSON, default=list)
    survey_timeout_sec = Column(Integer, default=10)
    survey_low_score_threshold = Column(Integer, default=2)
    survey_optin_enabled = Column(Boolean, default=False)
    survey_optin_announcement = Column(String, default="")
    survey_optin_text = Column(String, default="")
    survey_optin_voice = Column(String, default="tr-TR-EmelNeural")
    survey_optin_accept_digit = Column(String, default="1")
    survey_optin_timeout_sec = Column(Integer, default=4)
    survey_optin_default_join = Column(Boolean, default=False)

    # Per-Queue Auto-Pause (Otomatik Mola - Çağrı Kaçırma & Bağlantı Kopması)
    auto_pause_missed_enabled = Column(Boolean, default=False)
    auto_pause_missed_count = Column(Integer, default=1)
    auto_pause_disconnect_enabled = Column(Boolean, default=False)
    auto_pause_disconnect_grace_sec = Column(Integer, default=15)
    auto_pause_reconnect_mode = Column(String, default="manual")  # manual | auto
    auto_pause_notify_user = Column(Boolean, default=True)
    auto_pause_notify_channels = Column(String, default="both")  # both | whatsapp | email
    auto_pause_notify_supervisor = Column(Boolean, default=False)
    auto_pause_supervisor_channels = Column(String, default="both")  # both | whatsapp | email

    # Per-Queue Auto-Logout (Otomatik Çıkış - Mesai Sonu & Özel Saat/Gün Takvimi)
    auto_logout_enabled = Column(Boolean, default=False)
    auto_logout_mode = Column(String, default="system_work_hours")  # system_work_hours | custom_schedule
    auto_logout_time = Column(String, default="18:00")
    auto_logout_days = Column(JSON, default=lambda: ["monday", "tuesday", "wednesday", "thursday", "friday"])
    auto_logout_custom_schedule = Column(JSON, default=dict)
    auto_logout_action = Column(String, default="full_logout")  # full_logout | queue_pause
    auto_logout_graceful_incall = Column(Boolean, default=True)
    auto_logout_close_breaks = Column(Boolean, default=True)
    auto_logout_block_offhours_login = Column(Boolean, default=False)

class AIAgent(Base):
    __tablename__ = "ai_agents"
    id = Column(String, primary_key=True, index=True) # UUID or string ID
    tenant_id = Column(String, default="tenant-default", index=True)
    name = Column(String, nullable=False)
    voice = Column(String, nullable=False)
    tone = Column(String, nullable=False)
    model = Column(String, nullable=False)
    temperature = Column(Float, default=0.7)
    max_tokens = Column(Integer, default=300)
    system_instruction = Column(Text, nullable=False)
    status = Column(String, default="active")
    transfer_target = Column(String, nullable=False)
    scenario_flow = Column(JSON, nullable=True)

class BreakType(Base):
    __tablename__ = "break_types"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    name = Column(String, nullable=False)
    color = Column(String, nullable=False)

class AgentBreakLog(Base):
    __tablename__ = "agent_break_logs"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    user_id = Column(String, nullable=True, index=True)
    extension = Column(String, nullable=True, index=True)
    agent_name = Column(String, nullable=True)
    break_name = Column(String, nullable=False)
    start_time = Column(DateTime, default=datetime.datetime.utcnow, nullable=False)
    end_time = Column(DateTime, nullable=True)
    duration_seconds = Column(Integer, default=0)

class QueueSurveyResponse(Base):
    __tablename__ = "queue_survey_responses"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    call_id = Column(String, nullable=True, index=True)
    queue_extension = Column(String, nullable=True, index=True)
    queue_name = Column(String, nullable=True)
    agent_extension = Column(String, nullable=True, index=True)
    agent_name = Column(String, nullable=True)
    caller_number = Column(String, nullable=True, index=True)
    score = Column(Integer, nullable=True)
    max_score = Column(Integer, default=5)
    channel = Column(String, default="dtmf")  # dtmf | whatsapp
    survey_scale = Column(String, default="1-5")  # 1-5 | 0-10
    question_answers = Column(JSON, default=list)
    status = Column(String, default="completed")  # completed, timeout, invalid
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class VoipQualityLog(Base):
    __tablename__ = "voip_quality_logs"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    call_id = Column(String, nullable=True, index=True)
    extension = Column(String, nullable=True, index=True)
    agent_name = Column(String, nullable=True)
    remote_number = Column(String, nullable=True, index=True)
    direction = Column(String, default="outbound")
    mos_score = Column(Float, default=4.4)
    jitter_ms = Column(Float, default=0.0)
    packet_loss_pct = Column(Float, default=0.0)
    rx_jitter_ms = Column(Float, default=0.0)
    rx_packet_loss_pct = Column(Float, default=0.0)
    tx_jitter_ms = Column(Float, default=0.0)
    tx_packet_loss_pct = Column(Float, default=0.0)
    rtt_ms = Column(Float, default=0.0)
    packets_received = Column(Integer, default=0)
    packets_lost = Column(Integer, default=0)
    packets_sent = Column(Integer, default=0)
    tx_packets_lost = Column(Integer, default=0)
    issue_direction = Column(String, default="none")  # none, upload, download, both
    network_interface = Column(String, nullable=True)  # e.g. ens192, ens224, wg0
    connection_path = Column(String, default="direct")  # tunnel, direct_lan, direct_wan, sip_trunk
    leg_type = Column(String, default="agent", index=True)  # trunk (Dış Hat / Müşteri) or agent (Agent Hattı)
    remote_ip = Column(String, nullable=True)  # Peer RTP/SIP IP address for interface route verification
    channel_name = Column(String, nullable=True)  # Asterisk channel name or WebRTC
    tunnel_jitter_ms = Column(Float, nullable=True)
    tunnel_rtt_ms = Column(Float, nullable=True)
    user_leg_jitter_ms = Column(Float, nullable=True)
    root_cause_segment = Column(String, default="none")  # none, user_network, tunnel_link, trunk_interface, mixed
    codec = Column(String, default="opus/48000")
    quality_grade = Column(String, default="excellent")  # excellent, good, fair, poor
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class VoicemailMessage(Base):
    __tablename__ = "voicemail_messages"
    id = Column(String, primary_key=True, index=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    call_id = Column(String, nullable=True, index=True)
    extension = Column(String, nullable=False, index=True)
    caller_number = Column(String, nullable=False)
    caller_name = Column(String, nullable=True)
    recording_path = Column(String, nullable=False)
    duration_seconds = Column(Integer, default=0)
    is_read = Column(Boolean, default=False, index=True)
    email_sent = Column(Boolean, default=False)
    transcript_text = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class UserConsentLog(Base):
    __tablename__ = "user_consent_logs"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    user_id = Column(String, nullable=False, index=True)
    username = Column(String, nullable=True, index=True)
    full_name = Column(String, nullable=True)
    email = Column(String, nullable=True)
    extension = Column(String, nullable=True, index=True)
    policy_version = Column(String, nullable=False, default="v1.0", index=True)
    kvkk_sha256 = Column(String, nullable=False)
    privacy_sha256 = Column(String, nullable=False)
    kvkk_snapshot_text = Column(Text, nullable=False)
    privacy_snapshot_text = Column(Text, nullable=False)
    accepted_kvkk = Column(Boolean, default=True, nullable=False)
    accepted_privacy = Column(Boolean, default=True, nullable=False)
    ip_address = Column(String, nullable=True)
    user_agent = Column(Text, nullable=True)
    client_platform = Column(String, default="web_phone")  # web_phone | pc_app | mobile_app
    record_hmac = Column(String, nullable=False)
    accepted_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False, index=True)


class BreakApprovalRequest(Base):
    __tablename__ = "break_approval_requests"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    agent_user_id = Column(String, nullable=False, index=True)
    agent_extension = Column(String, nullable=True, index=True)
    agent_name = Column(String, nullable=True)
    break_id = Column(String, nullable=True)
    break_name = Column(String, nullable=False)
    break_color = Column(String, default="#f59e0b")
    reason_type = Column(String, nullable=False, default="daily_quota_exceeded")  # daily_quota_exceeded | queue_concurrent_limit
    limit_detail = Column(Text, nullable=True)
    agent_note = Column(Text, nullable=True)
    queue_name = Column(String, nullable=True)
    target_supervisors = Column(JSON, default=list)
    status = Column(String, nullable=False, default="pending", index=True)  # pending | approved | rejected | cancelled | expired
    approved_extra_minutes = Column(Integer, default=0)
    reviewer_user_id = Column(String, nullable=True)
    reviewer_name = Column(String, nullable=True)
    reviewer_note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, nullable=False, index=True)
    resolved_at = Column(DateTime, nullable=True)
    expires_at = Column(DateTime, nullable=True, index=True)


class AgentSessionLog(Base):
    __tablename__ = "agent_session_logs"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    user_id = Column(String, nullable=True, index=True)
    extension = Column(String, nullable=True, index=True)
    agent_name = Column(String, nullable=True)
    login_time = Column(DateTime, default=datetime.datetime.utcnow, nullable=False, index=True)
    logout_time = Column(DateTime, nullable=True)
    duration_seconds = Column(Integer, default=0)
    logout_reason = Column(String, default="active")  # active | manual_logout | auto_logout | disconnect | session_replaced
    disconnect_count = Column(Integer, default=0)
    ip_address = Column(String, nullable=True)


class FederationSite(Base):
    __tablename__ = "federation_sites"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    site_code = Column(String, nullable=False, unique=True, index=True)
    site_name = Column(String, nullable=False)
    role = Column(String, default="edge")  # hub | edge
    edge_mode = Column(String, default="active_local")  # active_local | srst_failover
    extension_range_start = Column(String, default="2000")
    extension_range_end = Column(String, default="2999")
    local_lan_ip = Column(String, nullable=True)
    wireguard_ip = Column(String, nullable=True)
    sip_trunk_port = Column(Integer, default=5060)
    pairing_token = Column(String, nullable=False)
    outbound_primary_trunk = Column(String, nullable=True)
    outbound_failover_trunk = Column(String, nullable=True)
    media_sync_policy = Column(JSON, default=dict)
    status = Column(String, default="pairing")  # online | offline | pairing
    last_seen_at = Column(DateTime, nullable=True)
    last_config_version_applied = Column(Integer, default=0)
    target_config_version = Column(Integer, default=1)
    pending_cdr_count = Column(Integer, default=0)
    pending_media_count = Column(Integer, default=0)
    pending_media_mb = Column(Float, default=0.0)
    registered_phones_count = Column(Integer, default=0)
    active_calls_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class FederationConfigOutbox(Base):
    __tablename__ = "federation_config_outbox"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    site_code = Column(String, nullable=False, index=True)
    config_version = Column(Integer, nullable=False, default=1)
    change_summary = Column(String, nullable=True)
    config_snapshot = Column(JSON, default=dict)
    status = Column(String, default="pending", index=True)  # pending | applied | failed
    created_by = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    applied_at = Column(DateTime, nullable=True)


class FederationSyncQueue(Base):
    __tablename__ = "federation_sync_queue"
    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    record_type = Column(String, nullable=False, index=True)  # call | break | session | survey | recording
    origin_record_id = Column(String, nullable=False, index=True)
    payload = Column(JSON, default=dict)
    file_path = Column(String, nullable=True)
    file_sha256 = Column(String, nullable=True)
    uploaded_bytes = Column(Integer, default=0)
    total_bytes = Column(Integer, default=0)
    sync_status = Column(String, default="pending", index=True)  # pending | uploading | synced | failed
    retry_count = Column(Integer, default=0)
    last_error = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    synced_at = Column(DateTime, nullable=True)


class OmnichannelCsatSurvey(Base):
    __tablename__ = "omnichannel_csat_surveys"

    id = Column(String, primary_key=True, index=True)  # UUID
    tenant_id = Column(String, default="tenant-default", index=True)
    session_id = Column(String, nullable=False, index=True)
    channel = Column(String, nullable=False, index=True)  # whatsapp, telegram, instagram, facebook, mail
    sender_info = Column(String, nullable=False, index=True)
    assigned_agent = Column(String, default="ai")  # ai | human
    assigned_user = Column(String, nullable=True)
    status = Column(String, default="pending", index=True)  # pending | rated | commented | expired
    score = Column(Integer, nullable=True)  # 1..5
    rating_label = Column(String, nullable=True)
    feedback_text = Column(Text, nullable=True)
    supervisor_alerted = Column(Boolean, default=False)
    sent_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    responded_at = Column(DateTime, nullable=True)


class HotelRoom(Base):
    __tablename__ = "hotel_rooms"
    __table_args__ = (UniqueConstraint("tenant_id", "room_number", name="uq_hotel_rooms_tenant_room"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    room_number = Column(String, nullable=False, index=True)
    extension = Column(String, nullable=False, index=True)
    floor = Column(String, default="1")
    building = Column(String, default="Ana Bina")
    room_type = Column(String, default="standard")  # standard | deluxe | suite | vip
    occupancy_status = Column(String, default="vacant", index=True)  # vacant | occupied
    housekeeping_status = Column(String, default="clean", index=True)  # clean | dirty | maintenance | inspected
    guest_name = Column(String, nullable=True)
    guest_language = Column(String, default="tr")  # tr | en | de | ru | ar | fr
    guest_vip = Column(Boolean, default=False)
    reservation_code = Column(String, nullable=True)
    family_group = Column(String, nullable=True)  # Rooms with same family_group can dial each other
    dnd_enabled = Column(Boolean, default=False)
    outbound_allowed = Column(Boolean, default=False)
    checkin_at = Column(DateTime, nullable=True)
    checkout_at = Column(DateTime, nullable=True)
    notes = Column(Text, nullable=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class HotelWakeupCall(Base):
    __tablename__ = "hotel_wakeup_calls"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    room_number = Column(String, nullable=False, index=True)
    extension = Column(String, nullable=False, index=True)
    scheduled_time = Column(String, nullable=False)  # HH:MM
    scheduled_date = Column(String, default="daily")  # YYYY-MM-DD or "daily"
    language = Column(String, default="tr")
    guest_name = Column(String, nullable=True)
    custom_message = Column(Text, nullable=True)
    status = Column(String, default="scheduled", index=True)  # scheduled | ringing | answered | retry_pending | missed_alarm | cancelled
    retries = Column(Integer, default=0)
    max_retries = Column(Integer, default=2)
    next_retry_at = Column(DateTime, nullable=True)
    last_attempt_at = Column(DateTime, nullable=True)
    created_by = Column(String, default="reception")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class HotelCallCharge(Base):
    __tablename__ = "hotel_call_charges"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    room_number = Column(String, nullable=False, index=True)
    extension = Column(String, nullable=False, index=True)
    reservation_code = Column(String, nullable=True)
    guest_name = Column(String, nullable=True)
    called_number = Column(String, nullable=False)
    call_category = Column(String, default="local")  # local | gsm | international | minibar | service
    duration_seconds = Column(Integer, default=0)
    billable_minutes = Column(Integer, default=0)
    rate_per_min = Column(Float, default=0.0)
    total_cost = Column(Float, default=0.0)
    currency = Column(String, default="TRY")
    posted_to_pms = Column(Boolean, default=False)
    call_time = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class HotelPmsEventLog(Base):
    __tablename__ = "hotel_pms_event_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    source = Column(String, default="panel")  # panel | phone | elektra | fias | api
    event_type = Column(String, nullable=False, index=True)  # CHECKIN | CHECKOUT | HOUSEKEEPING | WAKEUP | WAKEUP_ALARM | CALL_CHARGE | FIAS
    room_number = Column(String, nullable=True, index=True)
    details = Column(Text, nullable=True)
    status = Column(String, default="ok")  # ok | warning | error
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class RingGroup(Base):
    __tablename__ = "ring_groups"
    __table_args__ = (UniqueConstraint("tenant_id", "extension", name="uq_ring_groups_tenant_ext"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    extension = Column(String, nullable=False, index=True)
    name = Column(String, nullable=False)
    description = Column(String, default="")
    strategy = Column(String, default="ringall")  # ringall | hunt | roundrobin | memoryhunt | random
    ring_time = Column(Integer, default=15)  # seconds per step (or total for ringall)
    skip_busy = Column(Boolean, default=True)
    show_group_name = Column(Boolean, default=False)
    notify_missed_calls = Column(Boolean, default=False)

    # Announcements & Hold Music (parity with QueueEditModal)
    join_announcement_enabled = Column(Boolean, default=False)
    join_announcement = Column(String, default="")
    periodic_announcement_enabled = Column(Boolean, default=False)
    periodic_announcement = Column(String, default="")
    periodic_announcement_interval = Column(Integer, default=30)
    hold_music_class = Column(String, default="ring")  # 'ring' (standard ringback) | 'default' | MOH class

    # Max Wait Time & Failover Routing (parity with QueueEditModal)
    max_wait_time_enabled = Column(Boolean, default=True)
    max_wait_time = Column(Integer, default=60)
    max_wait_destination_type = Column(String, default="")
    max_wait_destination_target = Column(String, default="")
    max_wait_post_announcement_action = Column(String, default="hangup")
    max_wait_post_announcement_target = Column(String, default="")

    # Members & Supervisors (parity with QueueEditModal)
    members = Column(JSON, default=list)        # ordered list of extension strings / member objects
    supervisors = Column(JSON, default=list)    # list of user_id / extension strings
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class EmergencyAlertProfile(Base):
    __tablename__ = "emergency_alert_profiles"
    __table_args__ = (UniqueConstraint("tenant_id", "extension", name="uq_emergency_alerts_tenant_ext"),)

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    extension = Column(String, nullable=False, index=True)  # e.g. "9000"
    name = Column(String, nullable=False)
    description = Column(Text, default="")
    announcement_type = Column(String, default="recorded")  # "recorded" | "tts"
    announcement_file = Column(String, default="")
    tts_text = Column(Text, default="")
    trigger_announcement_type = Column(String, default="none")  # "none" | "recorded" | "tts"
    trigger_announcement_file = Column(String, default="")
    trigger_tts_text = Column(Text, default="")
    targets = Column(JSON, default=list)  # [{"type":"internal"|"gsm", "number":"...", "name":"...", "contact_id":...}]
    dtmf_enabled = Column(Boolean, default=True)
    dtmf_options = Column(JSON, default=dict)  # {"1": "Onaylıyorum", "2": "Müsait Değilim", "3": "Destek Lazım"}
    dtmf_actions = Column(JSON, default=dict)  # {"1": {"confirm_type": "none|recorded|tts", "confirm_file": "", "confirm_text": "", "action_type": "hangup|extension|queue|ring_group", "action_target": ""}}
    dtmf_timeout_sec = Column(Integer, default=8)
    announcement_repeat = Column(Integer, default=2)
    ring_timeout_sec = Column(Integer, default=30)
    max_retries = Column(Integer, default=3)
    retry_interval_sec = Column(Integer, default=45)
    retry_on_no_dtmf = Column(Boolean, default=False)
    pin_enabled = Column(Boolean, default=False)
    pin_code = Column(String, default="")
    allowed_callers_enabled = Column(Boolean, default=False)
    allowed_callers = Column(JSON, default=list)  # [{"type":"internal"|"external", "number":"...", "name":"...", "contact_id":...}]
    double_trigger_guard_enabled = Column(Boolean, default=True)
    cooldown_sec = Column(Integer, default=60)
    concurrency_limit_enabled = Column(Boolean, default=False)
    max_concurrent_calls = Column(Integer, default=10)
    outbound_trunk_id = Column(String, default="auto")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class EmergencyAlertRun(Base):
    __tablename__ = "emergency_alert_runs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    profile_id = Column(Integer, index=True, nullable=False)
    profile_extension = Column(String, default="", index=True)
    profile_name = Column(String, default="")
    trigger_source = Column(String, default="web_panel")  # "internal_call" | "did_inbound" | "web_panel"
    triggered_by = Column(String, default="admin")
    status = Column(String, default="running", index=True)  # "running" | "completed" | "stopped"
    total_targets = Column(Integer, default=0)
    answered_count = Column(Integer, default=0)
    dtmf_count = Column(Integer, default=0)
    unanswered_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)
    started_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    completed_at = Column(DateTime, nullable=True)


class EmergencyAlertAttempt(Base):
    __tablename__ = "emergency_alert_attempts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    run_id = Column(Integer, index=True, nullable=False)
    profile_id = Column(Integer, index=True, nullable=False)
    target_type = Column(String, default="gsm")  # "internal" | "gsm"
    target_number = Column(String, nullable=False, index=True)
    target_name = Column(String, default="")
    attempt_no = Column(Integer, default=1)
    status = Column(String, default="queued", index=True)  # queued|dialing|ringing|answered|dtmf_received|no_answer|busy|failed|cancelled
    dtmf_digit = Column(String, default="")
    dtmf_label = Column(String, default="")
    ring_duration_sec = Column(Integer, default=0)
    talk_duration_sec = Column(Integer, default=0)
    next_retry_at = Column(DateTime, nullable=True)
    started_at = Column(DateTime, nullable=True)
    answered_at = Column(DateTime, nullable=True)
    ended_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class SystemErrorEvent(Base):
    __tablename__ = "system_error_events"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    error_code = Column(String, index=True, nullable=False)
    tenant_id = Column(String, default="tenant-default", index=True)
    fingerprint = Column(String, index=True, nullable=False)
    source = Column(String, default="backend", index=True)      # backend | frontend | sip | worker
    severity = Column(String, default="error", index=True)      # critical | error | warning
    status = Column(String, default="open", index=True)         # open | investigating | resolved | ignored
    error_type = Column(String, default="Exception", index=True)
    message = Column(Text, default="")
    stack_trace = Column(Text, default="")
    http_method = Column(String, default="")
    endpoint = Column(String, default="", index=True)
    status_code = Column(Integer, default=500, index=True)
    client_ip = Column(String, default="")
    user_label = Column(String, default="")
    user_agent = Column(String, default="")
    request_context = Column(Text, default="{}")
    occurrence_count = Column(Integer, default=1)
    first_seen = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    last_seen = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    resolved_by = Column(String, default="")
    resolved_at = Column(DateTime, nullable=True)
    resolution_note = Column(Text, default="")


class QATriageCase(Base):
    """3-Tier Smart QA Funnel & Supervisor Exception Inbox record."""
    __tablename__ = "qa_triage_cases"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    call_id = Column(String, index=True, nullable=False)
    caller_number = Column(String, default="", index=True)
    callee_number = Column(String, default="")
    agent_name = Column(String, default="", index=True)
    agent_ext = Column(String, default="", index=True)
    queue_name = Column(String, default="", index=True)
    call_duration = Column(Integer, default=0)

    # Funnel progression: tier1_clean | tier1_sampled | tier2_ai_done | tier3_triage
    funnel_tier = Column(String, default="tier1_clean", index=True)
    tier1_score = Column(Integer, default=0)
    final_risk_score = Column(Integer, default=0, index=True)
    qa_score = Column(Integer, nullable=True)
    churn_risk = Column(Integer, default=0)
    compliance_breach = Column(Boolean, default=False, index=True)
    compliance_reason = Column(String, default="")
    root_cause_tag = Column(String, default="", index=True)
    severity = Column(String, default="low", index=True)  # critical | high | medium | low

    # Supervisor workflow: auto_clean | pending | in_review | coached | callback_scheduled | false_positive | dismissed
    status = Column(String, default="auto_clean", index=True)
    risk_flags = Column(JSON, nullable=True)
    evidence_quote = Column(Text, default="")
    evidence_offset_sec = Column(Integer, default=0)
    ai_summary = Column(Text, default="")
    ai_coaching = Column(Text, default="")
    qa_breakdown = Column(JSON, nullable=True)

    assigned_supervisor = Column(String, default="", index=True)
    reviewed_by = Column(String, default="")
    reviewed_at = Column(DateTime, nullable=True)
    resolution_note = Column(Text, default="")
    callback_id = Column(String, default="")
    coaching_sent = Column(Boolean, default=False)

    call_started_at = Column(DateTime, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class QACoachingNote(Base):
    """Supervisor & Auto-AI micro-coaching notes delivered to agents."""
    __tablename__ = "qa_coaching_notes"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    triage_case_id = Column(Integer, nullable=True, index=True)
    call_id = Column(String, default="", index=True)
    agent_name = Column(String, default="", index=True)
    agent_ext = Column(String, default="", index=True)
    supervisor_name = Column(String, default="AI Koçluk Asistanı")
    source = Column(String, default="supervisor", index=True)  # supervisor | auto_ai
    category = Column(String, default="quality")  # compliance | empathy | churn | script | quality
    message = Column(Text, default="")
    is_read = Column(Boolean, default=False, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class SupervisorBroadcast(Base):
    """Real-time supervisor broadcast / crisis ticker banner pushed to agents."""
    __tablename__ = "supervisor_broadcasts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    title = Column(String, default="")
    message = Column(Text, nullable=False)
    severity = Column(String, default="warning", index=True)  # info | warning | critical
    sender_id = Column(String, default="")
    sender_name = Column(String, default="Süpervizör")
    target_queues = Column(JSON, default=list)  # list of queue names/extensions; empty = all managed/tenant
    require_ack = Column(Boolean, default=True)
    is_active = Column(Boolean, default=True, index=True)
    expires_at = Column(DateTime, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class SupervisorBroadcastAck(Base):
    """Per-agent acknowledgment ('Okudum / Anladım') for a supervisor broadcast."""
    __tablename__ = "supervisor_broadcast_acks"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    broadcast_id = Column(Integer, index=True, nullable=False)
    user_id = Column(String, default="")
    agent_ext = Column(String, default="", index=True)
    agent_name = Column(String, default="")
    acked_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class ScreenCapture(Base):
    """On-demand or automatic agent screen screenshots & low-FPS WebM recordings."""
    __tablename__ = "screen_captures"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    call_id = Column(String, default="", index=True)
    agent_ext = Column(String, default="", index=True)
    agent_name = Column(String, default="")
    capture_type = Column(String, default="screenshot", index=True)  # screenshot | video
    source = Column(String, default="manual", index=True)  # manual | auto
    file_path = Column(String, nullable=False)
    mime_type = Column(String, default="image/webp")
    file_size_bytes = Column(Integer, default=0)
    duration_sec = Column(Integer, default=0)
    captured_by = Column(String, default="Otomatik")
    note = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class CallTechnicalTrace(Base):
    """
    Lightweight per-call technical archive stored outside the main `calls` table so CDR & report queries
    stay zero-overhead. Holds gzipped SIP signaling packets (no RTP -> ~3 KB/call), gzipped filtered
    Asterisk/dialplan logs (~1.5 KB/call), and structured chronology rows for instant lookup & on-demand .pcap export.
    """
    __tablename__ = "call_technical_traces"

    call_id = Column(String, primary_key=True, index=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    asterisk_uniqueid = Column(String, default="", index=True)
    channel = Column(String, default="")
    peer_channel = Column(String, default="")
    sip_call_ids = Column(JSON, default=list)
    sip_nodes = Column(JSON, default=list)
    sip_packet_count = Column(Integer, default=0)
    sip_packets_gz = Column(LargeBinary, nullable=True)
    log_line_count = Column(Integer, default=0)
    asterisk_logs_gz = Column(LargeBinary, nullable=True)
    chronology = Column(JSON, default=list)
    ai_diagnosis = Column(JSON, nullable=True)
    stored_bytes = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


# ==============================================================================
# NORNIA CX / VoC SUITE (ADD-ON LICENSABLE MODULE — ALL 3 PHASES)
# ==============================================================================
class CxSurvey(Base):
    """Multi-question branching Web/SMS/WhatsApp/Email & Anonymous EX survey definition."""
    __tablename__ = "cx_surveys"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    title = Column(String, nullable=False)
    description = Column(Text, default="")
    survey_type = Column(String, default="cx_nps", index=True)  # cx_nps | cx_csat | cx_ces | ex_pulse | ex_enps
    is_anonymous = Column(Boolean, default=False)
    min_anon_group_size = Column(Integer, default=5)
    channels = Column(JSON, default=lambda: ["web", "whatsapp", "email"])
    auto_trigger = Column(String, default="manual", index=True)  # manual | call_end | chat_end | scheduled
    questions = Column(JSON, default=list)
    low_score_auto_case = Column(Boolean, default=True)
    default_case_department = Column(String, default="Müşteri İlişkileri")
    default_sla_hours = Column(Integer, default=4)
    thank_you_message = Column(Text, default="Değerli geri bildiriminiz için teşekkür ederiz.")
    active = Column(Boolean, default=True, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class CxSurveyInvite(Base):
    """Unique one-time survey invitation token (/s/{token}) with channel & call linkage."""
    __tablename__ = "cx_survey_invites"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    survey_id = Column(Integer, index=True, nullable=False)
    token = Column(String, unique=True, index=True, nullable=False)
    recipient_name = Column(String, default="")
    recipient_contact = Column(String, default="")
    department = Column(String, default="")
    agent_ext = Column(String, default="", index=True)
    call_id = Column(String, default="", index=True)
    channel = Column(String, default="web")
    status = Column(String, default="pending", index=True)  # pending | completed | expired
    sent_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    completed_at = Column(DateTime, nullable=True)


class CxSurveyResponse(Base):
    """Submitted survey answers with computed NPS/CSAT/CES and AI topic/sentiment tags."""
    __tablename__ = "cx_survey_responses"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    survey_id = Column(Integer, index=True, nullable=False)
    invite_id = Column(Integer, nullable=True, index=True)
    respondent_hash = Column(String, default="", index=True)  # For EX anonymous deduplication
    respondent_name = Column(String, default="")  # Empty when is_anonymous=True
    respondent_contact = Column(String, default="")
    department = Column(String, default="", index=True)
    agent_ext = Column(String, default="", index=True)
    call_id = Column(String, default="", index=True)
    nps_score = Column(Integer, nullable=True)   # 0..10
    csat_score = Column(Integer, nullable=True)  # 1..5
    ces_score = Column(Integer, nullable=True)   # 1..7
    answers = Column(JSON, default=dict)
    comment_text = Column(Text, default="")
    ai_sentiment = Column(String, default="neutral", index=True)  # positive | neutral | negative
    ai_topics = Column(JSON, default=list)
    ai_summary = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class CxCase(Base):
    """Closed-Loop Customer Recovery Case / Ticket with SLA countdown & resolution verification."""
    __tablename__ = "cx_cases"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    case_no = Column(String, unique=True, index=True, nullable=False)
    tenant_id = Column(String, default="tenant-default", index=True)
    source = Column(String, default="manual", index=True)  # survey_low_score | ai_call_negative | reputation_review | manual
    source_ref_id = Column(String, default="", index=True)
    customer_name = Column(String, default="")
    customer_phone = Column(String, default="")
    customer_email = Column(String, default="")
    title = Column(String, nullable=False)
    description = Column(Text, default="")
    topic_tag = Column(String, default="Genel", index=True)
    priority = Column(String, default="normal", index=True)  # low | normal | high | critical
    status = Column(String, default="open", index=True)  # open | in_progress | contacted | verification_sent | closed
    assigned_department = Column(String, default="Müşteri İlişkileri", index=True)
    assigned_user_id = Column(String, default="")
    assigned_user_name = Column(String, default="")
    sla_hours = Column(Integer, default=4)
    sla_due_at = Column(DateTime, nullable=True, index=True)
    resolution_note = Column(Text, default="")
    verification_token = Column(String, default="")
    verification_score = Column(Integer, nullable=True)
    comments = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
    closed_at = Column(DateTime, nullable=True)


class CxReputationSource(Base):
    """Official API & Universal Webhook sources for Brand Reputation & Competitor Intelligence."""
    __tablename__ = "cx_reputation_sources"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    name = Column(String, nullable=False)
    platform = Column(String, default="google_business", index=True)
    # google_business | instagram_comments | facebook_comments | app_store | google_play | webhook_custom
    brand_name = Column(String, default="")
    is_competitor = Column(Boolean, default=False, index=True)
    external_id = Column(String, default="")
    api_token_masked = Column(String, default="")
    webhook_secret = Column(String, default="")
    active = Column(Boolean, default=True)
    last_sync_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)


class CxReputationReview(Base):
    """Unified public reviews & competitor reviews with AI attribute-level scoring."""
    __tablename__ = "cx_reputation_reviews"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tenant_id = Column(String, default="tenant-default", index=True)
    source_id = Column(Integer, nullable=True, index=True)
    platform = Column(String, default="google_business", index=True)
    brand_name = Column(String, default="", index=True)
    is_competitor = Column(Boolean, default=False, index=True)
    external_review_id = Column(String, default="", index=True)
    author_name = Column(String, default="Anonim")
    rating = Column(Integer, default=5, index=True)  # 1..5
    review_text = Column(Text, default="")
    review_date = Column(DateTime, default=datetime.datetime.utcnow, index=True)
    ai_sentiment = Column(String, default="neutral", index=True)
    ai_topics = Column(JSON, default=list)
    ai_attributes = Column(JSON, default=dict)  # {"Fiyat": 80, "Kargo": 40, "Müşteri Hizmetleri": 90, ...}
    ai_suggested_reply = Column(Text, default="")
    reply_text = Column(Text, default="")
    replied_at = Column(DateTime, nullable=True)
    replied_by = Column(String, default="")
    linked_case_id = Column(Integer, nullable=True, index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)













