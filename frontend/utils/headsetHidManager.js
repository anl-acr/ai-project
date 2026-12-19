/**
 * Nornia WebHID USB Headset Manager
 * Supports standard USB HID Telephony (Usage Page 0x0B) & LED (Usage Page 0x08)
 * headsets across Chrome, Edge, and Electron Desktop:
 * Jabra, Poly / Plantronics, EPOS / Sennheiser, Yealink, Logitech, Cisco, etc.
 */

const USAGE_PAGE_LED = 0x08;
const USAGE_PAGE_TELEPHONY = 0x0b;

// Telephony Input Usages (Page 0x0B)
const USAGE_HOOK_SWITCH = 0x20;
const USAGE_FLASH = 0x21;
const USAGE_DROP = 0x26;
const USAGE_PHONE_MUTE = 0x2f;

// LED Output Usages (Page 0x08)
const LED_MUTE = 0x09;
const LED_OFF_HOOK = 0x17;
const LED_RING = 0x18;
const LED_HOLD = 0x20;

// Well-known professional UC / Call Center USB Headset Vendor IDs
export const KNOWN_HEADSET_VENDORS = [
  0x0b0e, // Jabra / GN Audio
  0x047f, // Poly / Plantronics
  0x1395, // EPOS / Sennheiser
  0x6993, // Yealink
  0x046d, // Logitech
  0x05a7, // Bose
  0x045e, // Microsoft Modern USB Headset
  0x1b1c, // Corsair
  0x05ac, // Apple
  0x0b05, // ASUS
  0x0951, // HyperX
  0x17ef, // Lenovo
  0x0461, // Primax / Dell
  0x413c  // Dell
];

const LS_HID_DISABLED = "nornia_hid_disabled";
const LS_HID_LAST_VID = "nornia_hid_last_vid";
const LS_HID_LAST_PID = "nornia_hid_last_pid";

function extractItemUsages(item) {
  const out = [];
  if (Array.isArray(item.usages) && item.usages.length > 0) {
    for (const u of item.usages) {
      out.push({
        usagePage: (u >>> 16) & 0xffff,
        usage: u & 0xffff
      });
    }
  } else if (
    typeof item.usageMinimum === "number" &&
    typeof item.usageMaximum === "number" &&
    item.usageMaximum >= item.usageMinimum
  ) {
    const count = Math.min(item.usageMaximum - item.usageMinimum + 1, 64);
    for (let i = 0; i < count; i++) {
      const u = item.usageMinimum + i;
      out.push({
        usagePage: (u >>> 16) & 0xffff,
        usage: u & 0xffff
      });
    }
  }
  return out;
}

function parseDeviceCapabilities(device) {
  const inputMap = new Map(); // reportId -> { byteLength, fields: [{ usagePage, usage, bitOffset, bitSize, isAbsolute }] }
  const outputMap = new Map(); // reportId -> { byteLength, fields: [{ usagePage, usage, bitOffset, bitSize }] }

  const collections = Array.isArray(device?.collections) ? device.collections : [];
  let hasTelephonyInput = false;
  let hasLedOutput = false;

  for (const col of collections) {
    // Parse Input Reports (Telephony buttons)
    const inReports = Array.isArray(col.inputReports) ? col.inputReports : [];
    for (const rep of inReports) {
      const reportId = Number(rep.reportId || 0);
      let bitOffset = 0;
      const fields = [];

      for (const item of rep.items || []) {
        const reportSize = Number(item.reportSize || 0);
        const reportCount = Number(item.reportCount || 0);
        const totalBits = reportSize * reportCount;
        if (!item.isConstant && reportSize > 0 && reportCount > 0) {
          const usages = extractItemUsages(item);
          for (let i = 0; i < reportCount; i++) {
            const u = usages[i] || usages[usages.length - 1];
            if (u && u.usagePage === USAGE_PAGE_TELEPHONY) {
              if (
                u.usage === USAGE_HOOK_SWITCH ||
                u.usage === USAGE_PHONE_MUTE ||
                u.usage === USAGE_FLASH ||
                u.usage === USAGE_DROP
              ) {
                hasTelephonyInput = true;
                fields.push({
                  usagePage: u.usagePage,
                  usage: u.usage,
                  bitOffset: bitOffset + i * reportSize,
                  bitSize: reportSize,
                  isAbsolute: item.isAbsolute !== false,
                  isArray: Boolean(item.isArray)
                });
              }
            }
          }
        }
        bitOffset += totalBits;
      }

      if (fields.length > 0) {
        const existing = inputMap.get(reportId);
        const byteLength = Math.ceil(bitOffset / 8);
        if (existing) {
          existing.byteLength = Math.max(existing.byteLength, byteLength);
          existing.fields.push(...fields);
        } else {
          inputMap.set(reportId, { byteLength, fields });
        }
      }
    }

    // Parse Output Reports (LEDs: Ring, Off-Hook, Mute, Hold)
    const outReports = Array.isArray(col.outputReports) ? col.outputReports : [];
    for (const rep of outReports) {
      const reportId = Number(rep.reportId || 0);
      let bitOffset = 0;
      const fields = [];

      for (const item of rep.items || []) {
        const reportSize = Number(item.reportSize || 0);
        const reportCount = Number(item.reportCount || 0);
        const totalBits = reportSize * reportCount;
        if (!item.isConstant && reportSize > 0 && reportCount > 0) {
          const usages = extractItemUsages(item);
          for (let i = 0; i < reportCount; i++) {
            const u = usages[i] || usages[usages.length - 1];
            if (u && u.usagePage === USAGE_PAGE_LED) {
              if (
                u.usage === LED_OFF_HOOK ||
                u.usage === LED_RING ||
                u.usage === LED_MUTE ||
                u.usage === LED_HOLD
              ) {
                hasLedOutput = true;
                fields.push({
                  usagePage: u.usagePage,
                  usage: u.usage,
                  bitOffset: bitOffset + i * reportSize,
                  bitSize: reportSize
                });
              }
            }
          }
        }
        bitOffset += totalBits;
      }

      if (fields.length > 0) {
        const existing = outputMap.get(reportId);
        const byteLength = Math.ceil(bitOffset / 8);
        if (existing) {
          existing.byteLength = Math.max(existing.byteLength, byteLength);
          existing.fields.push(...fields);
        } else {
          outputMap.set(reportId, { byteLength, fields });
        }
      }
    }
  }

  return { inputMap, outputMap, hasTelephonyInput, hasLedOutput };
}

function readBitField(dataView, bitOffset, bitSize) {
  if (!dataView || bitSize <= 0) return 0;
  let val = 0;
  for (let b = 0; b < bitSize; b++) {
    const pos = bitOffset + b;
    const byteIdx = pos >> 3;
    const bitIdx = pos & 7;
    if (byteIdx >= dataView.byteLength) break;
    const bit = (dataView.getUint8(byteIdx) >> bitIdx) & 1;
    val |= bit << b;
  }
  return val;
}

function writeBitField(bytes, bitOffset, bitSize, value) {
  if (!bytes || bitSize <= 0) return;
  for (let b = 0; b < bitSize; b++) {
    const pos = bitOffset + b;
    const byteIdx = pos >> 3;
    const bitIdx = pos & 7;
    if (byteIdx >= bytes.length) break;
    const bit = (value >> b) & 1;
    if (bit) {
      bytes[byteIdx] |= 1 << bitIdx;
    } else {
      bytes[byteIdx] &= ~(1 << bitIdx);
    }
  }
}

function isTelephonyDevice(device) {
  if (!device || !Array.isArray(device.collections)) return false;
  return device.collections.some(
    (c) =>
      c.usagePage === USAGE_PAGE_TELEPHONY ||
      (Array.isArray(c.inputReports) &&
        c.inputReports.some((r) =>
          (r.items || []).some((it) =>
            extractItemUsages(it).some((u) => u.usagePage === USAGE_PAGE_TELEPHONY)
          )
        ))
  );
}

class HeadsetHidManager {
  constructor() {
    this.device = null;
    this.caps = null;
    this.initialized = false;
    this.actionHandler = null;
    this.stateListeners = new Set();

    // Track last seen input values per reportId+usage to detect edges cleanly
    this._prevInputValues = new Map();
    this._lastActionTs = new Map();

    // Current call state mirrored from webphoneManager
    this._callState = {
      callStatus: "Idle", // Idle | Ringing | Calling | InCall
      isMuted: false,
      isOnHold: false
    };

    this.state = {
      supported: false,
      connected: false,
      connecting: false,
      deviceName: "",
      vendorId: 0,
      productId: 0,
      hasLedSupport: false,
      lastButtonEvent: "",
      lastError: ""
    };

    this._boundInputReport = this._handleInputReport.bind(this);
    this._boundHidConnect = this._handleHidConnect.bind(this);
    this._boundHidDisconnect = this._handleHidDisconnect.bind(this);
  }

  isSupported() {
    return typeof window !== "undefined" && typeof navigator !== "undefined" && Boolean(navigator.hid);
  }

  subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    this.stateListeners.add(listener);
    try {
      listener(this.getState());
    } catch {}
    return () => this.stateListeners.delete(listener);
  }

  getState() {
    return { ...this.state };
  }

  _setState(patch) {
    this.state = { ...this.state, ...patch };
    for (const cb of this.stateListeners) {
      try {
        cb(this.getState());
      } catch {}
    }
  }

  setActionHandler(handler) {
    this.actionHandler = typeof handler === "function" ? handler : null;
  }

  async init() {
    const supported = this.isSupported();
    this._setState({ supported });
    if (!supported) return;

    if (!this.initialized) {
      this.initialized = true;
      try {
        navigator.hid.addEventListener("connect", this._boundHidConnect);
        navigator.hid.addEventListener("disconnect", this._boundHidDisconnect);
      } catch {}
    }

    // Respect user's explicit disconnect preference
    try {
      if (localStorage.getItem(LS_HID_DISABLED) === "1") return;
    } catch {}

    await this.autoConnectAuthorizedDevice();
  }

  async autoConnectAuthorizedDevice() {
    if (!this.isSupported() || this.device?.opened) return false;
    try {
      const devices = await navigator.hid.getDevices();
      if (!Array.isArray(devices) || devices.length === 0) return false;

      let lastVid = 0;
      let lastPid = 0;
      try {
        lastVid = Number(localStorage.getItem(LS_HID_LAST_VID) || 0);
        lastPid = Number(localStorage.getItem(LS_HID_LAST_PID) || 0);
      } catch {}

      // Prefer exact last paired telephony headset, otherwise any authorized telephony headset
      const telephonyDevices = devices.filter(isTelephonyDevice);
      const preferred =
        telephonyDevices.find((d) => d.vendorId === lastVid && d.productId === lastPid) ||
        telephonyDevices[0];

      if (!preferred) return false;
      return await this._attachDevice(preferred);
    } catch (err) {
      console.warn("[HeadsetHID] Auto-connect warning:", err?.message || err);
      return false;
    }
  }

  async requestAndConnect() {
    if (!this.isSupported()) {
      const msg = "Bu tarayıcı WebHID desteklemiyor. Chrome, Edge veya Nornia Masaüstü uygulaması kullanın.";
      this._setState({ lastError: msg });
      return { ok: false, error: msg };
    }

    this._setState({ connecting: true, lastError: "" });
    try {
      try {
        localStorage.removeItem(LS_HID_DISABLED);
      } catch {}

      const filters = [{ usagePage: USAGE_PAGE_TELEPHONY }];
      for (const vid of KNOWN_HEADSET_VENDORS) {
        filters.push({ vendorId: vid, usagePage: USAGE_PAGE_TELEPHONY });
      }

      const selected = await navigator.hid.requestDevice({ filters });
      if (!Array.isArray(selected) || selected.length === 0) {
        this._setState({ connecting: false });
        return { ok: false, cancelled: true };
      }

      const target = selected.find(isTelephonyDevice) || selected[0];
      const attached = await this._attachDevice(target);
      this._setState({ connecting: false });
      return { ok: attached, deviceName: this.state.deviceName };
    } catch (err) {
      const msg = err?.message || "USB kulaklık bağlantısı kurulamadı.";
      console.warn("[HeadsetHID] requestDevice error:", msg);
      this._setState({ connecting: false, lastError: msg });
      return { ok: false, error: msg };
    }
  }

  async _attachDevice(device) {
    if (!device) return false;
    try {
      if (this.device && this.device !== device) {
        await this.disconnect({ rememberDisabled: false });
      }

      if (!device.opened) {
        await device.open();
      }

      const caps = parseDeviceCapabilities(device);
      this.device = device;
      this.caps = caps;
      this._prevInputValues.clear();
      this._lastActionTs.clear();

      device.removeEventListener("inputreport", this._boundInputReport);
      device.addEventListener("inputreport", this._boundInputReport);

      const cleanName = String(device.productName || "USB Çağrı Kulaklığı").trim();
      try {
        localStorage.setItem(LS_HID_LAST_VID, String(device.vendorId || 0));
        localStorage.setItem(LS_HID_LAST_PID, String(device.productId || 0));
        localStorage.removeItem(LS_HID_DISABLED);
      } catch {}

      this._setState({
        connected: true,
        connecting: false,
        deviceName: cleanName,
        vendorId: device.vendorId || 0,
        productId: device.productId || 0,
        hasLedSupport: caps.hasLedOutput,
        lastError: ""
      });

      // Immediately synchronize current call/mute/hold LEDs
      await this._pushLedState();
      return true;
    } catch (err) {
      const msg = err?.message || "USB kulaklık açılamadı.";
      console.warn("[HeadsetHID] attach error:", msg);
      this._setState({ connected: false, connecting: false, lastError: msg });
      return false;
    }
  }

  async disconnect({ rememberDisabled = true } = {}) {
    if (rememberDisabled) {
      try {
        localStorage.setItem(LS_HID_DISABLED, "1");
      } catch {}
    }

    const dev = this.device;
    this.device = null;
    this.caps = null;
    this._prevInputValues.clear();

    if (dev) {
      try {
        dev.removeEventListener("inputreport", this._boundInputReport);
      } catch {}
      try {
        if (dev.opened) {
          await dev.close();
        }
      } catch {}
    }

    this._setState({
      connected: false,
      connecting: false,
      deviceName: "",
      vendorId: 0,
      productId: 0,
      hasLedSupport: false,
      lastButtonEvent: ""
    });
  }

  _handleHidConnect(ev) {
    const dev = ev?.device;
    if (!dev || !isTelephonyDevice(dev)) return;
    try {
      if (localStorage.getItem(LS_HID_DISABLED) === "1") return;
    } catch {}
    if (!this.device || !this.device.opened) {
      this._attachDevice(dev);
    }
  }

  _handleHidDisconnect(ev) {
    const dev = ev?.device;
    if (!dev || dev !== this.device) return;
    this.disconnect({ rememberDisabled: false });
  }

  _canEmitAction(actionKey, cooldownMs = 260) {
    const now = Date.now();
    const last = this._lastActionTs.get(actionKey) || 0;
    if (now - last < cooldownMs) return false;
    this._lastActionTs.set(actionKey, now);
    return true;
  }

  _emitAction(action, detail = {}) {
    if (!this._canEmitAction(action)) return;
    this._setState({ lastButtonEvent: `${action} (${new Date().toLocaleTimeString("tr-TR")})` });
    if (this.actionHandler) {
      try {
        this.actionHandler(action, detail);
      } catch (err) {
        console.warn("[HeadsetHID] action handler error:", err);
      }
    }
  }

  _handleInputReport(event) {
    if (!this.caps || !event) return;
    const reportId = Number(event.reportId || 0);
    const repDef = this.caps.inputMap.get(reportId);
    if (!repDef || !repDef.fields.length) return;

    const view = event.data;
    const { callStatus, isMuted } = this._callState;

    for (const f of repDef.fields) {
      const val = readBitField(view, f.bitOffset, f.bitSize);
      const key = `${reportId}:${f.usage}:${f.bitOffset}`;
      const hadPrev = this._prevInputValues.has(key);
      const prev = hadPrev ? this._prevInputValues.get(key) : 0;
      this._prevInputValues.set(key, val);

      // 1. HOOK SWITCH (Answer / Hangup)
      if (f.usage === USAGE_HOOK_SWITCH) {
        if (!f.isAbsolute) {
          // Relative momentary button press
          if (val === 1) {
            if (callStatus === "Ringing") this._emitAction("answer");
            else if (callStatus === "InCall" || callStatus === "Calling") this._emitAction("hangup");
          }
        } else {
          // Absolute latching hook state: 0 -> 1 off-hook (answer), 1 -> 0 on-hook (hangup)
          if (val === 1 && prev === 0) {
            if (callStatus === "Ringing") {
              this._emitAction("answer");
            }
          } else if (val === 0 && prev === 1) {
            if (callStatus === "InCall" || callStatus === "Calling") {
              this._emitAction("hangup");
            }
          }
        }
      }

      // 2. DROP / REJECT
      if (f.usage === USAGE_DROP) {
        if (val === 1 && prev === 0) {
          if (callStatus === "Ringing" || callStatus === "InCall" || callStatus === "Calling") {
            this._emitAction("hangup", { source: "drop" });
          }
        }
      }

      // 3. PHONE MUTE
      if (f.usage === USAGE_PHONE_MUTE) {
        if (callStatus === "InCall" || callStatus === "Calling") {
          if (!f.isAbsolute) {
            if (val === 1) this._emitAction("toggle_mute");
          } else {
            // Some headsets pulse 1->0 as a toggle, others latch 1=muted / 0=unmuted
            if (val === 1 && prev === 0) {
              this._emitAction("toggle_mute");
            } else if (hadPrev && val === 0 && prev === 1 && isMuted) {
              // If headset uses latching mute switch, wait slightly or only sync if mismatch
              // Most Jabra/Poly USB headsets send relative mute toggles (0->1->0), so only act on rising edge 0->1
            }
          }
        }
      }

      // 4. FLASH / HOLD
      if (f.usage === USAGE_FLASH) {
        if (val === 1 && prev === 0 && callStatus === "InCall") {
          this._emitAction("toggle_hold");
        }
      }
    }
  }

  async syncCallState({ callStatus, isMuted, isOnHold }) {
    const next = {
      callStatus: callStatus || "Idle",
      isMuted: Boolean(isMuted),
      isOnHold: Boolean(isOnHold)
    };
    const changed =
      next.callStatus !== this._callState.callStatus ||
      next.isMuted !== this._callState.isMuted ||
      next.isOnHold !== this._callState.isOnHold;
    this._callState = next;
    if (changed && this.device?.opened) {
      await this._pushLedState();
    }
  }

  async _pushLedState() {
    if (!this.device?.opened || !this.caps || !this.caps.hasLedOutput) return;
    const { callStatus, isMuted, isOnHold } = this._callState;
    const isRinging = callStatus === "Ringing";
    const isOffHook = callStatus === "InCall" || callStatus === "Calling";
    const muteLed = isOffHook && isMuted;
    const holdLed = isOffHook && isOnHold;

    for (const [reportId, repDef] of this.caps.outputMap.entries()) {
      try {
        const bytes = new Uint8Array(Math.max(1, repDef.byteLength));
        let touched = false;
        for (const f of repDef.fields) {
          if (f.usage === LED_RING) {
            writeBitField(bytes, f.bitOffset, f.bitSize, isRinging ? 1 : 0);
            touched = true;
          } else if (f.usage === LED_OFF_HOOK) {
            writeBitField(bytes, f.bitOffset, f.bitSize, isOffHook ? 1 : 0);
            touched = true;
          } else if (f.usage === LED_MUTE) {
            writeBitField(bytes, f.bitOffset, f.bitSize, muteLed ? 1 : 0);
            touched = true;
          } else if (f.usage === LED_HOLD) {
            writeBitField(bytes, f.bitOffset, f.bitSize, holdLed ? 1 : 0);
            touched = true;
          }
        }
        if (touched) {
          await this.device.sendReport(reportId, bytes);
        }
      } catch (err) {
        // Ignore non-applicable output reports silently
        console.debug("[HeadsetHID] LED report skipped:", reportId, err?.message || err);
      }
    }
  }
}

const headsetHidManager = new HeadsetHidManager();
export default headsetHidManager;
