const fs=require('fs'),{Resvg}=require('@resvg/resvg-js')
const __toESM=x=>({default:x}),SingletonAction=class {}
function png(svg){return new Resvg(svg,{fitTo:{mode:'width',value:144},font:{defaultFontFamily:'Segoe UI'}}).render().asPng()}
function log(s){try{fs.writeFileSync('status.txt',new Date().toISOString()+' '+s)}catch{}}
const plugin_default={ui:{sendToPropertyInspector:payload=>send('sendToPropertyInspector',payload.context,payload)}}
let ws
function send(event,context,payload={}){
 const msg={event,action:ACTION_UUID,context,payload}
 if(ws?.readyState===1)ws.send(JSON.stringify(msg))
}
// src/plugin.mjs
var import_node_fs5 = __toESM(require("node:fs"), 1);

// src/usage-client.mjs
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_os = __toESM(require("node:os"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var ERROR_CODES = /* @__PURE__ */ new Set(["LOGIN", "AUTH", "ACCESS", "AUTH_READ", "AUTH_FORMAT", "AUTH_CONFIG", "STORAGE", "API_KEY", "NETWORK", "TIMEOUT", "RATE_LIMIT", "SERVER", "ENDPOINT", "HTTP"]);
var transient = (error40) => ["NETWORK", "TIMEOUT", "RATE_LIMIT", "SERVER"].includes(error40?.code);
var failure = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
function authSource(override = "", env = process.env, home = import_node_os.default.homedir()) {
  const root = env.CODEX_HOME || import_node_path.default.join(home, ".codex");
  const expand = (value) => value.replace(/^~(?=[\\/]|$)/, home);
  const file2 = import_node_path.default.resolve(expand(override || import_node_path.default.join(root, "auth.json")));
  return { file: file2, config: override ? null : import_node_path.default.resolve(expand(import_node_path.default.join(root, "config.toml"))), key: `${override ? "explicit" : "auto"}:${process.platform === "win32" ? file2.toLowerCase() : file2}`, label: override ? "Custom file" : env.CODEX_HOME ? "CODEX_HOME" : "Default Codex file" };
}
function sourceRevision(source) {
  return [source.file, source.config].map((file2) => {
    if (!file2) return "";
    try {
      const s = import_node_fs.default.statSync(file2, { bigint: true });
      return `${s.ino}:${s.size}:${s.mtimeNs}:${s.ctimeNs}`;
    } catch (e) {
      return e.code;
    }
  }).join("|");
}
function readCredentials(source) {
  let store = "file";
  if (source.config) {
    try {
      const text2 = import_node_fs.default.readFileSync(source.config, "utf8");
      const root = text2.split(/^\s*\[/m)[0];
      const match = root.match(/^\s*cli_auth_credentials_store\s*=\s*["']([^"']+)["']\s*(?:#.*)?$/m);
      if (match) store = match[1];
      else if (/^\s*cli_auth_credentials_store\s*=/m.test(root)) throw failure("AUTH_CONFIG");
    } catch (e) {
      if (e.code !== "ENOENT") throw failure("AUTH_CONFIG");
    }
  }
  if (!["file", "auto", "keyring", "ephemeral"].includes(store)) throw failure("AUTH_CONFIG");
  if (store !== "file") throw failure("STORAGE", { storage: store });
  let text;
  try {
    text = import_node_fs.default.readFileSync(source.file, "utf8");
  } catch (e) {
    throw failure(e.code === "ENOENT" ? store === "auto" ? "STORAGE" : "LOGIN" : "AUTH_READ");
  }
  let auth;
  try {
    auth = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw failure("AUTH_FORMAT");
  }
  if (auth?.auth_mode === "apikey" || !auth?.tokens?.access_token && auth?.OPENAI_API_KEY) throw failure("API_KEY");
  const accessToken = auth?.tokens?.access_token;
  const accountId = auth?.tokens?.account_id;
  if (typeof accessToken !== "string" || !accessToken || typeof accountId !== "string" || !accountId) throw failure("LOGIN");
  return { accessToken, accountId };
}
async function requestJson(url2, credentials, { fetchImpl = fetch, timeoutMs = 12e3, now = Date.now } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url2, {
      signal: controller.signal,
      redirect: "error",
      headers: { Authorization: `Bearer ${credentials.accessToken}`, "ChatGPT-Account-Id": credentials.accountId, "User-Agent": "codex-cli", Accept: "application/json" }
    });
    if (!response.ok) {
      const status = response.status;
      const raw = response.headers.get("retry-after");
      const seconds = raw == null ? NaN : Number(raw);
      const retryAfterMs = Math.max(0, Number.isFinite(seconds) ? seconds * 1e3 : (Date.parse(raw) || 0) - now());
      throw failure(status === 401 ? "AUTH" : status === 403 ? "ACCESS" : status === 429 ? "RATE_LIMIT" : status >= 500 ? "SERVER" : status === 404 ? "ENDPOINT" : "HTTP", { status, retryAfterMs });
    }
    try {
      return await response.json();
    } catch (e) {
      throw controller.signal.aborted ? failure("TIMEOUT") : failure("ENDPOINT");
    }
  } catch (e) {
    if (ERROR_CODES.has(e.code)) throw e;
    throw failure(controller.signal.aborted ? "TIMEOUT" : "NETWORK");
  } finally {
    clearTimeout(timer);
  }
}
var SharedPoller = class {
  constructor(load, { now = Date.now, revision = sourceRevision, random = Math.random } = {}) {
    this.load = load;
    this.now = now;
    this.revision = revision;
    this.random = random;
    this.entries = /* @__PURE__ */ new Map();
  }
  entry(source) {
    const revision = this.revision(source);
    let entry = this.entries.get(source.key);
    if (!entry || entry.revision !== revision) {
      entry = { revision, failures: 0, retryAt: 0, value: null, pending: null };
      this.entries.set(source.key, entry);
    }
    return entry;
  }
  async get(source, { maxAgeMs = 3e5, manual = false } = {}) {
    const entry = this.entry(source);
    if (entry.pending) return entry.pending;
    if (entry.error && this.now() < entry.retryAt) throw entry.error;
    if (!entry.error && entry.value && this.now() - entry.updatedAt < (manual ? 1e3 : maxAgeMs)) return entry.value;
    entry.pending = (async () => {
      try {
        const value = await this.load(source);
        entry.updatedAt = this.now();
        entry.value = { ...value, updatedAt: new Date(entry.updatedAt).toISOString(), revision: entry.revision };
        entry.error = null;
        entry.failures = 0;
        entry.retryAt = 0;
        return entry.value;
      } catch (e) {
        entry.error = e;
        entry.failures++;
        const delay = transient(e) ? Math.min(3e5, 15e3 * 2 ** Math.min(entry.failures - 1, 5)) * (1 + this.random() * 0.2) : 3e4;
        entry.retryAt = this.now() + Math.max(delay, e.retryAfterMs || 0);
        throw e;
      } finally {
        entry.pending = null;
      }
    })();
    return entry.pending;
  }
  prune(keys) {
    for (const key of this.entries.keys()) if (!keys.has(key)) this.entries.delete(key);
  }
};

var ACTION_UUID = "com.local.codexusage.usage";
var USAGE_URL = "https://chatgpt.com/backend-api/wham/usage";
var RESET_CREDITS_URL = "https://chatgpt.com/backend-api/wham/rate-limit-reset-credits";
var PLUGIN_VERSION = "0.1.13.0";
var FIVE_HOUR_MAX_SECONDS = 24 * 60 * 60;
var WEEKLY_MIN_SECONDS = 3 * 24 * 60 * 60;
var actions = /* @__PURE__ */ new Map();
var detailsBudgets = /* @__PURE__ */ new Map();
async function loadResetDetails(source, credentials) {
  const revision = sourceRevision(source);
  const previous = detailsBudgets.get(source.key);
  if (previous?.revision === revision && Date.now() < previous.retryAt) throw previous.error;
  try {
    const result = await fetchResetDetails(credentials);
    detailsBudgets.delete(source.key);
    return result;
  } catch (error40) {
    const failures = previous?.revision === revision ? previous.failures + 1 : 1;
    const delay = transient(error40) ? Math.min(3e5, 15e3 * 2 ** Math.min(failures - 1, 5)) : 3e5;
    detailsBudgets.set(source.key, { revision, error: error40, failures, retryAt: Date.now() + Math.max(delay, error40.retryAfterMs || 0) });
    throw error40;
  }
}
var poller = new SharedPoller(async (source) => {
  const mock = process.env.CODEX_USAGE_MOCK_PAYLOAD || process.env.CODEX_USAGE_MOCK_ERROR;
  if(!mock && source.file.toLowerCase()===authSource().file.toLowerCase()){
    try{
      const data=await readLimits()
      const win=w=>w&&({used_percent:w.usedPercent,limit_window_seconds:w.windowDurationMins*60,reset_at:w.resetsAt,reset_after_seconds:Math.max(0,w.resetsAt-Math.floor(Date.now()/1000))})
      const limits=r=>({primary_window:win(r.primary),secondary_window:win(r.secondary)})
      const usage={viaCodex:true,plan_type:data.planType,rate_limit:limits(data),additional_rate_limits:Object.values(data.extra||{}).filter(x=>x.limitId?.includes('spark')).map(x=>({limit_name:x.limitName||'Spark',rate_limit:limits(x)}))}
      if(!hasRecognizedWindows(usage.rate_limit))throw Error('Missing limits')
      return {usage,details:null,detailsError:null}
    }catch{
      const local=recentUsage()
      if(local)return {usage:local,details:null,detailsError:null}
    }
  }
  const credentials = mock ? null : readCredentials(source);
  const [usage, details] = await Promise.allSettled([
    fetchCodexUsage(credentials),
    loadResetDetails(source, credentials)
  ]);
  if(usage.status==="rejected"){if(!mock&&source.config&&["ACCESS","NETWORK","TIMEOUT","SERVER"].includes(usage.reason.code)){const local=recentUsage();if(local)return {usage:local,details:null,detailsError:usage.reason}}throw usage.reason}
  return {
    usage: usage.value,
    details: details.status === "fulfilled" ? details.value : null,
    detailsError: details.status === "rejected" ? details.reason : null
  };
});
var recoveryTimer = setInterval(() => {
  const keys = /* @__PURE__ */ new Set();
  for (const action2 of actions.values()) {
    const source = authSource(action2.settings.authPath);
    keys.add(source.key);
    const revision = sourceRevision(source);
    if (action2.authRevision !== revision) {
      action2.authRevision = revision;
      action2.lastUsage = null;
      action2.lastResetDetails = null;
      action2.lastUpdatedAt = null;
      refreshAction(action2.context, { manual: true }).catch(() => {
      });
      continue;
    } else if (action2.lastError && action2.lastUsage) {
      renderAction(action2, action2.lastUsage).catch(() => {
      });
    }
    const entry = poller.entry(source);
    if (action2.lastError && !entry.pending && entry.retryAt <= Date.now()) {
      refreshAction(action2.context, { manual: true }).catch(() => {
      });
    }
  }
  poller.prune(keys);
  for (const key of detailsBudgets.keys()) if (!keys.has(key)) detailsBudgets.delete(key);
}, 2e3);
recoveryTimer.unref();
var CodexUsageAction = class extends SingletonAction {
  constructor() {
    super();
    this.manifestId = ACTION_UUID;
  }
  async onWillAppear(ev) {
    const context = ev.action.id;
    const settings2 = normalizeSettings(ev.payload?.settings);
    actions.set(context, {
      context,
      sdkAction: ev.action,
      settings: settings2,
      refreshTimer: null,
      flickerTimer: null,
      flickerOn: false,
      lastUsage: null,
      lastResetDetails: null,
      resetDetailsError: null,
      lastError: null,
      lastUpdatedAt: null
    });
    scheduleRefresh(context);
    await refreshAction(context, {});
  }
  onWillDisappear(ev) {
    const action2 = actions.get(ev.action.id);
    clearActionTimers(action2);
    if (action2) action2.requestId = (action2.requestId || 0) + 1;
    actions.delete(ev.action.id);
  }
  async onKeyDown(ev) {
    await refreshAction(ev.action.id, { manual: true, feedback: true });
  }
  async onDidReceiveSettings(ev) {
    const context = ev.action.id;
    const settings2 = normalizeSettings(ev.payload?.settings);
    const existing = actions.get(context);
    const action2 = existing || {
      context,
      sdkAction: ev.action,
      refreshTimer: null,
      flickerTimer: null,
      flickerOn: false,
      lastUsage: null,
      lastResetDetails: null,
      resetDetailsError: null,
      lastError: null,
      lastUpdatedAt: null
    };
    const authPathChanged = action2.settings?.authPath !== settings2.authPath;
    const refreshChanged = action2.settings?.refreshSeconds !== settings2.refreshSeconds;
    action2.sdkAction = ev.action;
    action2.settings = settings2;
    actions.set(context, action2);
    if (!existing || refreshChanged) {
      scheduleRefresh(context);
    }
    if (authPathChanged) {
      action2.lastUsage = null;
      action2.lastResetDetails = null;
      action2.lastUpdatedAt = null;
      action2.lastError = null;
      action2.authRevision = null;
    }
    if (!existing || authPathChanged || !action2.lastUsage && !action2.lastError) {
      await refreshAction(context, {});
      return;
    }
    if (action2.lastUsage) {
      action2.flickerOn = false;
      await renderAction(action2, action2.lastUsage);
      scheduleFlicker(context);
    } else if (action2.lastError) {
      await renderError(action2, action2.lastError);
    }
    await sendUsageStatus(action2);
  }
  async onSendToPlugin(ev) {
    if (ev.payload?.type === "refresh") {
      await refreshAction(ev.action.id, { manual: true, feedback: true });
    } else if (ev.payload?.type === "request-status") {
      const action2 = actions.get(ev.action.id);
      if (action2) {
        await sendUsageStatus(action2);
      }
    }
  }
  async onPropertyInspectorDidAppear(ev) {
    const action2 = actions.get(ev.action.id);
    if (action2) {
      await sendUsageStatus(action2);
    }
  }
};
function scheduleRefresh(context) {
  const action2 = actions.get(context);
  if (!action2) {
    return;
  }
  if (action2.refreshTimer) {
    clearInterval(action2.refreshTimer);
    action2.refreshTimer = null;
  }
  const refreshMs = Math.max(15, action2.settings.refreshSeconds) * 1e3;
  action2.refreshTimer = setInterval(() => {
    refreshAction(context, {}).catch(() => {
    });
  }, refreshMs);
}
function clearActionTimers(action2) {
  if (!action2) {
    return;
  }
  if (action2.refreshTimer) {
    clearInterval(action2.refreshTimer);
    action2.refreshTimer = null;
  }
  if (action2.flickerTimer) {
    clearInterval(action2.flickerTimer);
    action2.flickerTimer = null;
  }
}
function stopFlicker(action2) {
  if (!action2) {
    return;
  }
  if (action2.flickerTimer) {
    clearInterval(action2.flickerTimer);
    action2.flickerTimer = null;
  }
  action2.flickerOn = false;
}
function scheduleFlicker(context) {
  const action2 = actions.get(context);
  if (!action2?.lastUsage || action2.lastError) {
    stopFlicker(action2);
    return;
  }
  stopFlicker(action2);
  const snapshot = makeSnapshot(action2.lastUsage, action2.settings, action2.lastResetDetails);
  const level = activeDisplayLevel(snapshot, action2.settings);
  const config2 = flickerConfig(action2.settings, level);
  if (!config2?.enabled) {
    return;
  }
  const intervalMs = clampNumber(config2.seconds, 2, 1, 30) * 1e3;
  action2.flickerTimer = setInterval(() => {
    const current = actions.get(context);
    if (!current?.lastUsage || current.lastError) {
      stopFlicker(current);
      return;
    }
    current.flickerOn = !current.flickerOn;
    renderAction(current, current.lastUsage).catch(() => {
    });
  }, intervalMs);
}
async function refreshAction(context, options = {}) {
  const action2 = actions.get(context);
  if (!action2) {
    return;
  }
  const source = authSource(action2.settings.authPath);
  const revision = sourceRevision(source);
  if (action2.authRevision && action2.authRevision !== revision) {
    action2.lastUsage = null;
    action2.lastResetDetails = null;
    action2.lastUpdatedAt = null;
  }
  action2.authRevision = revision;
  const requestId = action2.requestId = (action2.requestId || 0) + 1;
  const current = () => actions.get(context) === action2 && action2.requestId === requestId && authSource(action2.settings.authPath).key === source.key && sourceRevision(source) === revision;
  await sendUsageStatus(action2, "refreshing");
  try {
    const result = await poller.get(source, { maxAgeMs: action2.settings.refreshSeconds * 1e3, manual: options.manual });
    if (!current()) return;
    action2.lastUsage = result.usage;
    action2.lastResetDetails = result.details;
    action2.resetDetailsError = result.detailsError;
    action2.lastError = null;
    action2.lastUpdatedAt = result.usage.localTime ? new Date(result.usage.localTime).toISOString() : result.updatedAt;
    action2.flickerOn = false;
    await renderAction(action2, result.usage);
    scheduleFlicker(context);
    await sendUsageStatus(action2, "ok");
    if (options.feedback) await action2.sdkAction.showOk();
  } catch (error40) {
    if (!current()) return;
    action2.lastError = error40;
    if (!transient(error40)) {
      action2.lastUsage = null;
      action2.lastResetDetails = null;
      action2.resetDetailsError = null;
    }
    stopFlicker(action2);
    if (action2.lastUsage) await renderAction(action2, action2.lastUsage);
    else await renderError(action2, error40);
    await sendUsageStatus(action2, action2.lastUsage ? "stale" : "error", error40);
    if (options.feedback) await action2.sdkAction.showAlert();
  }
}
function defaultSettings() {
  return {
    displayMode: "dual-bars",
    refreshSeconds: 300,
    yellowThreshold: 50,
    redThreshold: 20,
    criticalThreshold: 10,
    yellowFlicker: false,
    yellowFlickerSeconds: 4,
    redFlicker: false,
    redFlickerSeconds: 2,
    criticalFlicker: false,
    criticalFlickerSeconds: 1,
    showReset: true,
    showManualResets: true,
    use24HourTime: false,
    authPath: "",
    basis: "remaining",
    singleWindow: "auto"
  };
}
function normalizeSettings(raw = {}) {
  const defaults = defaultSettings();
  const legacyDisplayMode = pick3(raw.displayMode, defaults.displayMode);
  return {
    displayMode: normalizeDisplayMode(legacyDisplayMode),
    refreshSeconds: clampNumber(raw.refreshSeconds, defaults.refreshSeconds, 15, 3600),
    yellowThreshold: clampNumber(raw.yellowThreshold, defaults.yellowThreshold, 1, 99),
    redThreshold: clampNumber(raw.redThreshold, defaults.redThreshold, 1, 99),
    criticalThreshold: clampNumber(raw.criticalThreshold, defaults.criticalThreshold, 1, 99),
    yellowFlicker: toBool(raw.yellowFlicker, defaults.yellowFlicker),
    yellowFlickerSeconds: clampNumber(raw.yellowFlickerSeconds, defaults.yellowFlickerSeconds, 1, 30),
    redFlicker: toBool(raw.redFlicker, defaults.redFlicker),
    redFlickerSeconds: clampNumber(raw.redFlickerSeconds, defaults.redFlickerSeconds, 1, 30),
    criticalFlicker: toBool(raw.criticalFlicker, defaults.criticalFlicker),
    criticalFlickerSeconds: clampNumber(raw.criticalFlickerSeconds, defaults.criticalFlickerSeconds, 1, 30),
    showReset: toBool(raw.showReset, defaults.showReset),
    showManualResets: toBool(raw.showManualResets, defaults.showManualResets),
    use24HourTime: toBool(raw.use24HourTime, defaults.use24HourTime),
    authPath: typeof raw.authPath === "string" ? raw.authPath.trim() : defaults.authPath,
    basis: pick3(raw.basis, defaults.basis),
    singleWindow: normalizeSingleWindow(raw.singleWindow, legacyDisplayMode, defaults.singleWindow, raw.showSpark)
  };
}
function pick3(value, fallback) {
  return typeof value === "string" && value.length > 0 ? value : fallback;
}
function normalizeDisplayMode(value) {
  if (value === "dual-bars" || value === "ring" || value === "warning-tile" || value === "split" || value === "reset-details") {
    return value;
  }
  if (value === "weekly-tile" || value === "lowest") {
    return "ring";
  }
  return "dual-bars";
}
function normalizeSingleWindow(value, displayMode, fallback, legacyShowSpark = false) {
  if (value === "primary" || value === "weekly" || value === "auto" || value === "spark") {
    return value;
  }
  if (toBool(legacyShowSpark, false)) {
    return "spark";
  }
  if (displayMode === "weekly-tile") {
    return "weekly";
  }
  return fallback;
}
function toBool(value, fallback) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    return value === "true" || value === "1" || value === "on";
  }
  return fallback;
}
function clampNumber(value, fallback, min, max) {
  const number4 = Number(value);
  if (!Number.isFinite(number4)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(number4)));
}
async function fetchCodexUsage(credentials) {
  if (process.env.CODEX_USAGE_MOCK_ERROR) {
    const err = new Error(`Mock ${process.env.CODEX_USAGE_MOCK_ERROR}`);
    err.code = process.env.CODEX_USAGE_MOCK_ERROR;
    throw err;
  }
  if (process.env.CODEX_USAGE_MOCK_PAYLOAD) {
    const payload2 = JSON.parse(import_node_fs5.default.readFileSync(process.env.CODEX_USAGE_MOCK_PAYLOAD, "utf8"));
    if (!hasRecognizedWindows(payload2?.rate_limit)) {
      const err = new Error("Mock Codex usage response changed shape.");
      err.code = "ENDPOINT";
      throw err;
    }
    return payload2;
  }
  const payload = await requestJson(USAGE_URL, credentials);
  if (!hasRecognizedWindows(payload?.rate_limit)) {
    const err = new Error("Codex usage response changed shape.");
    err.code = "ENDPOINT";
    throw err;
  }
  return payload;
}
async function fetchResetDetails(credentials) {
  if (process.env.CODEX_RESET_CREDITS_MOCK_ERROR) {
    const err = new Error(`Mock ${process.env.CODEX_RESET_CREDITS_MOCK_ERROR}`);
    err.code = process.env.CODEX_RESET_CREDITS_MOCK_ERROR;
    throw err;
  }
  if (process.env.CODEX_RESET_CREDITS_MOCK_PAYLOAD) {
    return JSON.parse(import_node_fs5.default.readFileSync(process.env.CODEX_RESET_CREDITS_MOCK_PAYLOAD, "utf8"));
  }
  if (process.env.CODEX_USAGE_MOCK_PAYLOAD || process.env.CODEX_USAGE_MOCK_ERROR) {
    return null;
  }
  return requestJson(RESET_CREDITS_URL, credentials);
}
async function renderAction(action2, payload) {
  const snapshot = makeSnapshot(payload, action2.settings, action2.lastResetDetails);
  let svg = renderUsageSvg(snapshot, action2.settings, { flickerOn: action2.flickerOn });
  if(payload.localTime){const age=Math.floor((Date.now()-payload.localTime)/60000);svg=svg.replace("</svg>",`<rect x="44" y="130" width="56" height="14" rx="5" fill="#171717"/><text x="72" y="141" font-family="Segoe UI" text-anchor="middle" font-size="11" fill="#ffd47a">L ${age}m</text></svg>`)}
  if (action2.lastError) {
    const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(action2.lastUpdatedAt)) / 6e4));
    const age = minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h`;
    svg = svg.replace("</svg>", `<rect x="0" y="0" width="144" height="144" rx="28" fill="#000" opacity="0.4"/><rect x="10" y="2" width="124" height="22" rx="6" fill="#ffb020"/><text x="72" y="18" text-anchor="middle" font-family="Arial" font-size="13" font-weight="bold" fill="#111">STALE \xB7 ${age} AGO</text></svg>`);
  }
  await action2.sdkAction.setImage(`data:image/svg+xml,${encodeURIComponent(svg)}`, { target: 0 });
  await action2.sdkAction.setTitle("");
}
async function renderError(action2, error40) {
  const svg = renderErrorSvg(error40);
  await action2.sdkAction.setImage(`data:image/svg+xml,${encodeURIComponent(svg)}`, { target: 0 });
  await action2.sdkAction.setTitle("");
}
async function sendUsageStatus(action2, state = null, error40 = null) {
  if (!action2) {
    return;
  }
  const snapshot = action2.lastUsage ? makeSnapshot(action2.lastUsage, action2.settings, action2.lastResetDetails) : null;
  const resolvedState = state || (action2.lastError ? action2.lastUsage ? "stale" : "error" : action2.lastUsage ? "ok" : "refreshing");
  const statusError = error40 || action2.lastError;
  const knownErrorCodes = ERROR_CODES;
  const errorCode = (resolvedState === "error" || resolvedState === "stale") && knownErrorCodes.has(statusError?.code) ? statusError.code : null;
  try {
    await plugin_default.ui.sendToPropertyInspector({
      type: "usage-status",
      context: action2.context,
      state: resolvedState,
      lastUpdatedAt: action2.lastUpdatedAt,
      authSource: action2.lastUsage?.viaCodex ? "Codex app-server" : action2.lastUsage?.localTime ? "Local snapshot" : authSource(action2.settings.authPath).label,
      retryAt: poller.entry(authSource(action2.settings.authPath)).retryAt || null,
      resetCredits: {
        availableCount: snapshot?.resetCredits.availableCount ?? null,
        applicableAvailableCount: snapshot?.resetCredits.applicableAvailableCount ?? null,
        applicableReported: snapshot?.resetCredits.applicableReported ?? false,
        detailsReported: snapshot?.resetCredits.details.detailsReported ?? false,
        title: snapshot?.resetCredits.details.title ?? null,
        resetType: snapshot?.resetCredits.details.resetType ?? null,
        status: snapshot?.resetCredits.details.status ?? null,
        expiresAt: snapshot?.resetCredits.details.expiresAt ?? null,
        detailsError: action2.resetDetailsError ? sanitizeErrorCode(action2.resetDetailsError) : null
      },
      capabilities: {
        sparkAvailable: Boolean(snapshot?.spark)
      },
      errorCode
    });
  } catch {
  }
}
function makeSnapshot(payload, settings2, resetDetailsPayload = null) {
  const windows = classifyRateLimitWindows(payload.rate_limit);
  const primary = windows.fiveHour || makeOpenWindow("5H");
  const weekly = windows.weekly || makeOpenWindow("WK");
  const lowest = lowestAvailableWindow([primary, weekly]);
  const level = getLevel(lowest.remainingPercent, settings2);
  const rawSpark = (payload.additional_rate_limits || []).find((limit) => limit.limit_name || limit.metered_feature);
  const sparkWindows = rawSpark ? classifyRateLimitWindows(rawSpark.rate_limit, "SP") : null;
  const sparkAvailable = sparkWindows ? [sparkWindows.fiveHour, sparkWindows.weekly].filter(Boolean) : [];
  const spark = rawSpark && sparkAvailable.length > 0 ? {
    name: rawSpark.limit_name || rawSpark.metered_feature || "Extra",
    fiveHour: sparkWindows.fiveHour,
    weekly: sparkWindows.weekly,
    lowest: lowestAvailableWindow(sparkAvailable)
  } : null;
  const usageResetCredits = normalizeResetCredits(payload.rate_limit_reset_credits);
  const resetDetails = normalizeResetDetails(resetDetailsPayload);
  const bankedCount = resetDetails.availableCount ?? usageResetCredits.availableCount;
  const resetCredits = {
    ...usageResetCredits,
    availableCount: bankedCount,
    keyDisplayCount: bankedCount,
    details: resetDetails
  };
  return {
    planType: payload.plan_type || "codex",
    primary,
    weekly,
    lowest,
    level,
    spark,
    resetCredits,
    credits: payload.credits || null,
    allowed: payload.rate_limit?.allowed !== false,
    limitReached: payload.rate_limit?.limit_reached === true
  };
}
function normalizeResetCredits(raw) {
  if (!raw || typeof raw !== "object") {
    return {
      availableCount: null,
      applicableAvailableCount: null,
      applicableReported: false,
      keyDisplayCount: null
    };
  }
  const applicableReported = Object.prototype.hasOwnProperty.call(raw, "applicable_available_count");
  const availableCount = normalizeNonNegativeInteger(raw.available_count);
  const applicableAvailableCount = applicableReported ? normalizeNonNegativeInteger(raw.applicable_available_count) : null;
  return {
    availableCount,
    applicableAvailableCount,
    applicableReported,
    keyDisplayCount: availableCount
  };
}
function normalizeResetDetails(raw) {
  const empty = {
    detailsReported: false,
    availableCount: null,
    title: null,
    resetType: null,
    status: null,
    expiresAt: null
  };
  if (!raw || typeof raw !== "object") {
    return empty;
  }
  const availableCount = normalizeNonNegativeInteger(raw.available_count);
  const credits = Array.isArray(raw.credits) ? raw.credits : [];
  const availableCredits = credits.filter((credit) => credit && typeof credit === "object" && credit.status === "available" && credit.is_supported_by_plan !== false);
  const selected = availableCredits.map((credit) => ({ credit, expiresAt: normalizeIsoTimestamp(credit.expires_at) })).sort((left, right) => {
    if (left.expiresAt == null) return 1;
    if (right.expiresAt == null) return -1;
    return Date.parse(left.expiresAt) - Date.parse(right.expiresAt);
  })[0];
  return {
    detailsReported: true,
    availableCount,
    title: normalizeDisplayText(selected?.credit.title, 32),
    resetType: normalizeDisplayText(selected?.credit.reset_type, 40),
    status: normalizeDisplayText(selected?.credit.status, 24),
    expiresAt: selected?.expiresAt ?? null
  };
}
function normalizeIsoTimestamp(value) {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}
function normalizeDisplayText(value, maxLength) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().replace(/\s+/g, " ");
  return normalized.length > 0 ? normalized.slice(0, maxLength) : null;
}
function sanitizeErrorCode(error40) {
  const knownErrorCodes = ERROR_CODES;
  return knownErrorCodes.has(error40?.code) ? error40.code : "HTTP";
}
function normalizeNonNegativeInteger(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}
function hasRecognizedWindows(rateLimit) {
  const windows = classifyRateLimitWindows(rateLimit);
  return Boolean(windows.fiveHour || windows.weekly);
}
function classifyRateLimitWindows(rateLimit, label = null) {
  const result = { fiveHour: null, weekly: null };
  for (const raw of [rateLimit?.primary_window, rateLimit?.secondary_window]) {
    const seconds = Number(raw?.limit_window_seconds || 0);
    if (seconds > 0 && seconds <= FIVE_HOUR_MAX_SECONDS && !result.fiveHour) {
      result.fiveHour = makeWindow(label || "5H", raw, rateLimit);
    } else if (seconds >= WEEKLY_MIN_SECONDS && !result.weekly) {
      result.weekly = makeWindow(label || "WK", raw, rateLimit);
    }
  }
  return result;
}
function lowestAvailableWindow(windows) {
  return windows.filter((window) => window?.available).reduce((lowest, window) => !lowest || window.remainingPercent < lowest.remainingPercent ? window : lowest, null);
}
function makeWindow(label, raw, root = {}) {
  const usedPercent = clampNumber(raw?.used_percent, 0, 0, 100);
  const remainingPercent = 100 - usedPercent;
  const resetAt = Number(raw?.reset_at || 0);
  return {
    label,
    available: true,
    usedPercent,
    remainingPercent,
    windowSeconds: Number(raw?.limit_window_seconds || 0),
    resetAfterSeconds: Number(raw?.reset_after_seconds || 0),
    resetAt,
    resetText: formatReset(raw?.reset_after_seconds),
    allowed: root.allowed !== false,
    limitReached: root.limit_reached === true
  };
}
function makeOpenWindow(label) {
  return {
    label,
    available: false,
    usedPercent: null,
    remainingPercent: null,
    windowSeconds: 0,
    resetAfterSeconds: 0,
    resetAt: 0,
    resetText: "",
    allowed: true,
    limitReached: false
  };
}
function getLevel(remaining, settings2) {
  if (remaining <= settings2.redThreshold) {
    return remaining <= settings2.criticalThreshold ? "critical" : "red";
  }
  if (remaining <= settings2.yellowThreshold) {
    return "yellow";
  }
  return "green";
}
function renderUsageSvg(snapshot, settings2, state = {}) {
  switch (settings2.displayMode) {
    case "reset-details":
      return renderResetDetails(snapshot, settings2, state);
    case "ring":
      return renderRing(snapshot, settings2, state);
    case "warning-tile":
      return renderWarningTile(snapshot, settings2, state);
    case "split":
      return renderSplit(snapshot, settings2, state);
    case "dual-bars":
    default:
      return renderDualBars(snapshot, settings2, state);
  }
}
function palette(level) {
  if (level === "critical") {
    return {
      bg: "#000000",
      panel: "#000000",
      accent: "#ff335d",
      soft: "#ffb1c0",
      text: "#fff8fb",
      muted: "#a99aa9",
      track: "#34303f",
      flash: "#3b1630"
    };
  }
  if (level === "red") {
    return {
      bg: "#000000",
      panel: "#000000",
      accent: "#ffb020",
      soft: "#ffd28a",
      text: "#fffaf1",
      muted: "#aea0a4",
      track: "#34303f",
      flash: "#3a2416"
    };
  }
  if (level === "yellow") {
    return {
      bg: "#000000",
      panel: "#000000",
      accent: "#f6d84d",
      soft: "#fff2a6",
      text: "#fffbe5",
      muted: "#a9a692",
      track: "#333640",
      flash: "#3c3518"
    };
  }
  return {
    bg: "#000000",
    panel: "#000000",
    accent: "#34e977",
    soft: "#9dffbe",
    text: "#f6fff8",
    muted: "#9ba9a9",
    track: "#303030",
    flash: "#16352d"
  };
}
function base(p, state = {}) {
  const panelFill = state.flickerOn ? p.flash : p.panel;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <defs>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="7" stdDeviation="6" flood-color="#000" flood-opacity=".36"/>
    </filter>
  </defs>
  <rect width="144" height="144" rx="28" fill="${p.bg}"/>
  <rect x="10" y="10" width="124" height="124" rx="23" fill="${panelFill}" filter="url(#shadow)"/>`;
}
function end() {
  return "</svg>";
}
function renderDualBars(snapshot, settings2, state = {}) {
  const p = palette(snapshot.level);
  const primaryPalette = palette(levelForWindow(snapshot.primary, settings2));
  const weeklyPalette = palette(levelForWindow(snapshot.weekly, settings2));
  const primary = displayValue(snapshot.primary, settings2);
  const weekly = displayValue(snapshot.weekly, settings2);
  const primaryWidth = Math.max(4, barValue(snapshot.primary, settings2) * 0.83);
  const weeklyWidth = Math.max(4, barValue(snapshot.weekly, settings2) * 0.83);
  const percentFont = [primary, weekly].some((value) => value === "OPEN" || Number(value) >= 100) ? 23 : 26;
  const primarySecondary = keySecondaryText(snapshot.primary, snapshot, settings2, snapshot.primary === snapshot.lowest);
  const weeklySecondary = keySecondaryText(snapshot.weekly, snapshot, settings2, snapshot.weekly === snapshot.lowest);
  const primarySecondaryX = manualResetVisible(snapshot, settings2, snapshot.primary === snapshot.lowest) ? 109 : 116;
  const weeklySecondaryX = manualResetVisible(snapshot, settings2, snapshot.weekly === snapshot.lowest) ? 109 : 116;
  return `${base(p, state)}
  <text x="20" y="45" fill="${p.text}" font-size="${percentFont}" font-family="Arial, sans-serif" font-weight="800">${primary}${snapshot.primary.available ? "%" : ""}</text>
  <text x="116" y="33" fill="${primaryPalette.accent}" font-size="16" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">5H</text>
  <text x="${primarySecondaryX}" y="53" fill="${p.text}" font-size="${secondaryFontSize(primarySecondary, 14)}" font-family="Arial, sans-serif" font-weight="800" text-anchor="middle">${esc2(primarySecondary || " ")}</text>
  <line x1="24" y1="65" x2="107" y2="65" stroke="${p.track}" stroke-width="6" stroke-linecap="round"/>
  <line x1="24" y1="65" x2="${24 + primaryWidth}" y2="65" stroke="${primaryPalette.accent}" stroke-width="6" stroke-linecap="round"/>
  <text x="20" y="103" fill="${p.text}" font-size="${percentFont}" font-family="Arial, sans-serif" font-weight="800">${weekly}${snapshot.weekly.available ? "%" : ""}</text>
  <text x="116" y="91" fill="${weeklyPalette.accent}" font-size="16" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">WK</text>
  <text x="${weeklySecondaryX}" y="111" fill="${p.text}" font-size="${secondaryFontSize(weeklySecondary, 14)}" font-family="Arial, sans-serif" font-weight="800" text-anchor="middle">${esc2(weeklySecondary || " ")}</text>
  <line x1="24" y1="123" x2="107" y2="123" stroke="${p.track}" stroke-width="6" stroke-linecap="round"/>
  <line x1="24" y1="123" x2="${24 + weeklyWidth}" y2="123" stroke="${weeklyPalette.accent}" stroke-width="6" stroke-linecap="round"/>
${end()}`;
}
function renderRing(snapshot, settings2, state = {}) {
  const active = selectSingleWindow(snapshot, settings2, "lowest");
  const level = levelForWindow(active, settings2);
  const p = palette(level);
  const value = displayValue(active, settings2);
  const ringStart = -125;
  const ringSweep = 250;
  const arc = ringArc(72, 72, 46, Math.max(0.01, barValue(active, settings2) / 100), ringStart, ringSweep);
  const track = `<path d="${ringArc(72, 72, 46, 1, ringStart, ringSweep)}" fill="none" stroke="${p.track}" stroke-width="10" stroke-linecap="round"/>`;
  const secondary = keySecondaryText(active, snapshot, settings2, active.label !== "SP");
  return `${base(p, state)}
  ${track}
  <path d="${arc}" fill="none" stroke="${p.accent}" stroke-width="10" stroke-linecap="round"/>
  <text x="72" y="71" fill="${p.text}" font-size="${active.available ? 27 : 24}" font-family="Arial, sans-serif" font-weight="800" text-anchor="middle">${value}${active.available ? "%" : ""}</text>
  <text x="72" y="89" fill="${p.text}" font-size="16" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${active.label}</text>
  <text x="72" y="117" fill="${p.text}" font-size="${secondaryFontSize(secondary, 17)}" font-family="Arial, sans-serif" font-weight="800" text-anchor="middle">${esc2(secondary)}</text>
${end()}`;
}
function renderWarningTile(snapshot, settings2, state = {}) {
  const active = selectSingleWindow(snapshot, settings2, "lowest");
  const level = levelForWindow(active, settings2);
  const p = palette(level);
  const value = displayValue(active, settings2);
  const label = warningWindowLabel(active.label);
  const resetDuration = settings2.showReset && active.available ? formatResetVerbose(active.resetAfterSeconds) : "";
  const resetIndicator = manualResetVisible(snapshot, settings2, active.label !== "SP") ? `R${snapshot.resetCredits.keyDisplayCount}` : "";
  const resetLine = [resetDuration, resetIndicator].filter(Boolean).join(" \xB7 ");
  const resetClock = settings2.showReset && active.available ? formatResetClock(active.resetAt, settings2.use24HourTime) : "";
  return `${base(p, state)}
  <text x="72" y="32" fill="${p.accent}" font-size="20" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${esc2(label)}</text>
  <text x="72" y="75" fill="${p.text}" font-size="${active.available ? 47 : 36}" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${value}${active.available ? "%" : ""}</text>
  <line x1="30" y1="91" x2="113" y2="91" stroke="${p.track}" stroke-width="9" stroke-linecap="round"/>
  <line x1="30" y1="91" x2="${30 + Math.max(5, barValue(active, settings2) * 0.83)}" y2="91" stroke="${p.accent}" stroke-width="9" stroke-linecap="round"/>
  <text x="72" y="113" fill="${p.text}" font-size="${warningDetailFontSize(resetLine)}" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${esc2(resetLine)}</text>
  <text x="72" y="130" fill="${p.text}" font-size="13" font-family="Arial, sans-serif" font-weight="800" text-anchor="middle">${esc2(resetClock)}</text>
${end()}`;
}
function renderSplit(snapshot, settings2, state = {}) {
  const p = palette(snapshot.level);
  const primaryPalette = palette(levelForWindow(snapshot.primary, settings2));
  const weeklyPalette = palette(levelForWindow(snapshot.weekly, settings2));
  const p1 = displayValue(snapshot.primary, settings2);
  const w1 = displayValue(snapshot.weekly, settings2);
  const panelFill = state.flickerOn ? p.flash : p.panel;
  const primarySecondary = keySecondaryText(snapshot.primary, snapshot, settings2, snapshot.primary === snapshot.lowest);
  const weeklySecondary = keySecondaryText(snapshot.weekly, snapshot, settings2, snapshot.weekly === snapshot.lowest);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="28" fill="${p.bg}"/>
  <rect x="10" y="10" width="124" height="59" rx="21" fill="${panelFill}"/>
  <rect x="10" y="75" width="124" height="59" rx="21" fill="${panelFill}"/>
  <text x="24" y="35" fill="${primaryPalette.accent}" font-size="16" font-family="Arial, sans-serif" font-weight="900">5H</text>
  <text x="24" y="59" fill="${p.text}" font-size="${snapshot.primary.available ? 28 : 22}" font-family="Arial, sans-serif" font-weight="900">${p1}${snapshot.primary.available ? "%" : ""}</text>
  <text x="122" y="35" fill="#ffffff" font-size="${secondaryFontSize(primarySecondary, 18)}" font-family="Arial, sans-serif" font-weight="900" text-anchor="end">${esc2(primarySecondary)}</text>
  <text x="24" y="100" fill="${weeklyPalette.accent}" font-size="16" font-family="Arial, sans-serif" font-weight="900">WK</text>
  <text x="24" y="124" fill="${p.text}" font-size="${snapshot.weekly.available ? 28 : 22}" font-family="Arial, sans-serif" font-weight="900">${w1}${snapshot.weekly.available ? "%" : ""}</text>
  <text x="122" y="100" fill="#ffffff" font-size="${secondaryFontSize(weeklySecondary, 18)}" font-family="Arial, sans-serif" font-weight="900" text-anchor="end">${esc2(weeklySecondary)}</text>
${end()}`;
}
function renderResetDetails(snapshot, settings2, state = {}) {
  const count = snapshot.resetCredits.availableCount;
  const hasReset = Number.isInteger(count) && count > 0;
  const countLabel = hasReset ? `R${count}` : count === 0 ? "NONE" : "\u2014";
  const details = snapshot.resetCredits.details;
  const expiresDate = formatExpirationDate(details.expiresAt);
  const expirationLabel = hasReset ? expiresDate ? expiresDate.toUpperCase() : details.detailsReported ? "EXPIRY NOT REPORTED" : "DETAILS UNAVAILABLE" : count === 0 ? "NO RESET AVAILABLE" : "DETAILS UNAVAILABLE";
  const p = hasReset ? palette("green") : {
    ...palette("green"),
    accent: "#8f9baa",
    soft: "#c7d0db"
  };
  const expirationBlock = hasReset && expiresDate ? `<text x="72" y="96" fill="${p.accent}" font-size="11" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">EXPIRES</text>
  <text x="72" y="123" fill="${p.accent}" font-size="24" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${esc2(expirationLabel)}</text>` : `<text x="72" y="117" fill="${p.soft}" font-size="${resetExpirationFontSize(expirationLabel)}" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${esc2(expirationLabel)}</text>`;
  return `${base(p, state)}
  <text x="72" y="75" fill="${p.text}" font-size="${hasReset ? 58 : 34}" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${esc2(countLabel)}</text>
  ${expirationBlock}
${end()}`;
}
function resetExpirationFontSize(label) {
  return String(label || "").length > 16 ? 11 : 13;
}
function keySecondaryText(window, snapshot, settings2, includeManualResets) {
  const parts = [];
  if (settings2.showReset && window.available && window.resetText) {
    parts.push(window.resetText);
  }
  if (manualResetVisible(snapshot, settings2, includeManualResets)) {
    parts.push(`R${snapshot.resetCredits.keyDisplayCount}`);
  }
  return parts.join(" \xB7 ");
}
function manualResetVisible(snapshot, settings2, includeManualResets) {
  const resetCount = snapshot.resetCredits.keyDisplayCount;
  return Boolean(
    includeManualResets && settings2.showManualResets && Number.isInteger(resetCount) && resetCount > 0
  );
}
function secondaryFontSize(text, baseSize) {
  return text.length > 5 ? Math.max(12, baseSize - 3) : baseSize;
}
function warningWindowLabel(label) {
  return {
    "5H": "5 Hours",
    WK: "Week",
    SP: "Spark"
  }[label] || label;
}
function warningDetailFontSize(text) {
  if (text.length > 12) {
    return 14;
  }
  if (text.length > 8) {
    return 15;
  }
  return 17;
}
function renderErrorSvg(error40) {
  const state = errorState(error40);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" rx="28" fill="${state.bg}"/>
  <rect x="10" y="10" width="124" height="124" rx="23" fill="${state.panel}"/>
  <circle cx="72" cy="49" r="22" fill="none" stroke="${state.accent}" stroke-width="8"/>
  ${state.icon}
  <text x="72" y="94" fill="#fff8ef" font-size="${state.size}" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${state.label}</text>
  <text x="72" y="115" fill="#fff8ef" font-size="17" font-family="Arial, sans-serif" font-weight="900" text-anchor="middle">${state.sub}</text>
  <text x="72" y="130" fill="#b8abb6" font-size="9" font-family="Arial, sans-serif" font-weight="800" text-anchor="middle">v${PLUGIN_VERSION}</text>
</svg>`;
}
function errorState(error40) {
  const labels = { ACCESS: ["ACCESS", "DENIED"], AUTH_READ: ["AUTH FILE", "UNREADABLE"], AUTH_FORMAT: ["AUTH FILE", "INVALID"], AUTH_CONFIG: ["CONFIG", "CHECK"], STORAGE: ["AUTH STORE", "CHECK"], API_KEY: ["API KEY", "UNSUPPORTED"], TIMEOUT: ["TIMEOUT", "RETRY"], RATE_LIMIT: ["RATE LIMIT", "WAIT"], SERVER: ["SERVICE", "RETRY"] };
  if (labels[error40.code]) return { bg: "#000000", panel: "#000000", accent: "#ffb020", label: labels[error40.code][0], sub: labels[error40.code][1], size: "18", icon: '<path d="M72 31v24" stroke="#ffb020" stroke-width="8" stroke-linecap="round"/>' };
  if (error40.code === "LOGIN") {
    return {
      bg: "#000000",
      panel: "#000000",
      accent: "#34e977",
      label: "LOGIN",
      sub: "CODEX",
      size: "24",
      icon: `<path d="M62 49h20M72 39v20" stroke="#34e977" stroke-width="7" stroke-linecap="round"/>`
    };
  }
  if (error40.code === "AUTH") {
    return {
      bg: "#000000",
      panel: "#000000",
      accent: "#ffb020",
      label: "AUTH",
      sub: "SIGN IN",
      size: "24",
      icon: `<path d="M72 31v24" stroke="#ffb020" stroke-width="8" stroke-linecap="round"/><circle cx="72" cy="66" r="4" fill="#ffb020"/>`
    };
  }
  if (error40.code === "NETWORK") {
    return {
      bg: "#000000",
      panel: "#000000",
      accent: "#60a5fa",
      label: "NETWORK",
      sub: "RETRY",
      size: "19",
      icon: `<path d="M58 50q14-15 28 0M64 58q8-8 16 0" fill="none" stroke="#60a5fa" stroke-width="6" stroke-linecap="round"/>`
    };
  }
  if (error40.code === "ENDPOINT") {
    return {
      bg: "#000000",
      panel: "#000000",
      accent: "#ff5f7c",
      label: "API",
      sub: "CHANGED",
      size: "26",
      icon: `<path d="M72 31v24" stroke="#ff5f7c" stroke-width="8" stroke-linecap="round"/><circle cx="72" cy="66" r="4" fill="#ff5f7c"/>`
    };
  }
  return {
    bg: "#000000",
    panel: "#000000",
    accent: "#ffb020",
    label: "RETRY",
    sub: "USAGE",
    size: "24",
    icon: `<path d="M72 31v24" stroke="#ffb020" stroke-width="8" stroke-linecap="round"/><circle cx="72" cy="66" r="4" fill="#ffb020"/>`
  };
}
function selectSingleWindow(snapshot, settings2, fallback) {
  if (settings2.singleWindow === "primary") {
    return snapshot.primary;
  }
  if (settings2.singleWindow === "weekly") {
    return snapshot.weekly;
  }
  if (settings2.singleWindow === "spark" && snapshot.spark?.lowest) {
    return snapshot.spark.lowest;
  }
  return fallback === "weekly" ? snapshot.weekly : snapshot.lowest;
}
function activeDisplayLevel(snapshot, settings2) {
  if (settings2.displayMode === "reset-details") {
    return "green";
  }
  if (settings2.displayMode === "ring" || settings2.displayMode === "warning-tile") {
    return levelForWindow(selectSingleWindow(snapshot, settings2, "lowest"), settings2);
  }
  return snapshot.level;
}
function flickerConfig(settings2, level) {
  return {
    yellow: { enabled: settings2.yellowFlicker, seconds: settings2.yellowFlickerSeconds },
    red: { enabled: settings2.redFlicker, seconds: settings2.redFlickerSeconds },
    critical: { enabled: settings2.criticalFlicker, seconds: settings2.criticalFlickerSeconds }
  }[level];
}
function valueFor(window, settings2) {
  return settings2.basis === "used" ? window.usedPercent : window.remainingPercent;
}
function displayValue(window, settings2) {
  return window.available ? valueFor(window, settings2) : "OPEN";
}
function barValue(window, settings2) {
  return window.available ? valueFor(window, settings2) : 100;
}
function levelForWindow(window, settings2) {
  return window.available ? getLevel(window.remainingPercent, settings2) : "green";
}
function formatReset(seconds) {
  const value = Number(seconds || 0);
  if (value <= 0) {
    return "now";
  }
  const minutes = Math.ceil(value / 60);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  return `${days}d`;
}
function formatResetVerbose(seconds) {
  const value = Number(seconds || 0);
  if (value <= 0) {
    return "now";
  }
  const minutes = Math.ceil(value / 60);
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"}`;
}
function formatResetClock(resetAt, use24HourTime = false) {
  const timestamp = Number(resetAt);
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return "";
  }
  const date5 = new Date(timestamp * 1e3);
  if (!Number.isFinite(date5.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(void 0, {
    hour: use24HourTime ? "2-digit" : "numeric",
    minute: "2-digit",
    ...use24HourTime ? { hourCycle: "h23" } : { hour12: true }
  }).format(date5);
}
function formatExpirationDate(expiresAt) {
  const date5 = new Date(expiresAt || "");
  if (!Number.isFinite(date5.getTime())) {
    return "";
  }
  return new Intl.DateTimeFormat(void 0, {
    month: "short",
    day: "numeric"
  }).format(date5);
}
function ringArc(cx, cy, r, fraction, start = -140, sweep = 280) {
  const end2 = start + sweep * fraction;
  const s = polar(cx, cy, r, start);
  const e = polar(cx, cy, r, end2);
  const large = end2 - start <= 180 ? 0 : 1;
  return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
}
function polar(cx, cy, r, degrees) {
  const rad = (degrees - 90) * Math.PI / 180;
  return {
    x: Number((cx + r * Math.cos(rad)).toFixed(2)),
    y: Number((cy + r * Math.sin(rad)).toFixed(2))
  };
}
function esc2(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
/*! Bundled license information:

@elgato/schemas/dist/streamdeck/plugins/index.mjs:
  (**!
   * @author Elgato
   * @module elgato/streamdeck
   * @license MIT
   * @copyright Copyright (c) Corsair Memory Inc.
   *)
*/

const handler=new CodexUsageAction()
async function receive({event,context,payload,action}){
 if(!context || (action && action!==ACTION_UUID))return
 const method={willAppear:'onWillAppear',willDisappear:'onWillDisappear',keyDown:'onKeyDown',didReceiveSettings:'onDidReceiveSettings',sendToPlugin:'onSendToPlugin',propertyInspectorDidAppear:'onPropertyInspectorDidAppear'}[event]
 if(!method)return
 if(event==='willAppear'&&actions.has(context))handler.onWillDisappear({action:{id:context}})
 const sdk={id:context,setTitle:title=>send('setTitle',context,{title,target:0}),showOk:()=>send('showOk',context),showAlert:()=>send('showAlert',context),setImage:url=>{
 const image=png(decodeURIComponent(url.slice(url.indexOf(',')+1)))
 send('setImage',context,{image:'data:image/png;base64,'+image.toString('base64'),target:0})
 log((actions.get(context)?.lastUsage?.viaCodex?'Codex live':actions.get(context)?.lastUsage?'Snapshot':'Error')+' PNG '+image.length)
 }}
 await handler[method]({action:sdk,payload:payload||{}})
}
function start(){
 const args=process.argv.slice(2)
 function value(name){let i=args.findIndex(a=>a.replace(/^-+/,'').toLowerCase()===name);return i<0?'':args[i+1]}
 const port=value('port'),uuid=value('pluginuuid'),event=value('registerevent')
 if(!/^\d+$/.test(port)||!uuid||!event){log('Missing parameters '+args.filter(a=>/^-\w+$/.test(a)).join(' '));return}
 ws=new WebSocket('ws://127.0.0.1:'+port)
 ws.onopen=()=>{ws.send(JSON.stringify({uuid,event}));log('Connected')}
 ws.onmessage=e=>{try{receive(JSON.parse(e.data)).catch(err=>log(err.name+' '+err.stack.split('\n')[1]))}catch{}}
 ws.onerror=()=>log('WebSocket error')
 ws.onclose=()=>process.exit()
}
if(require.main===module)start()
else module.exports={png,receive,actions,authSource,poller,makeSnapshot,normalizeSettings,renderUsageSvg}

function recentUsage(){
 const path=require('path'),root=path.join(process.env.CODEX_HOME||path.join(require('os').homedir(),'.codex'),'sessions')
 const files=[]
 for(let n=0;n<3;n++){
 const d=new Date(Date.now()-n*86400000),dir=path.join(root,String(d.getFullYear()),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0'))
 if(fs.existsSync(dir))for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.jsonl'))){
 const file=path.join(dir,name),s=fs.statSync(file); files.push({file,size:s.size,time:s.mtimeMs})
 }}
 let best
 for(const f of files.sort((a,b)=>b.time-a.time).slice(0,6)){
 if(best&&best.localTime>f.time)break
 const buf=Buffer.alloc(Math.min(f.size,2097152)),fd=fs.openSync(f.file,'r')
 try{fs.readSync(fd,buf,0,buf.length,f.size-buf.length)}finally{fs.closeSync(fd)}
 for(const line of buf.toString().split('\n').reverse()){
 if(!line.includes('"token_count"'))continue
 let e;try{e=JSON.parse(line)}catch{continue}
 const r=e.payload?.rate_limits,t=Date.parse(e.timestamp)
 if(e.payload?.type!=='token_count'||r?.limit_id!=='codex'||!r.primary||!r.secondary||!(t>Date.now()-86400000)||t<=best?.localTime)continue
 function win(w){return {used_percent:w.used_percent,limit_window_seconds:w.window_minutes*60,reset_at:w.resets_at,reset_after_seconds:Math.max(0,w.resets_at-Math.floor(Date.now()/1000))}}
 best={localTime:t,rate_limit:{primary_window:win(r.primary),secondary_window:win(r.secondary)}}
 break
 }}
 return best
}

function readLimits(){return new Promise((resolve,reject)=>{
const child=require('child_process').spawn(require('path').join(process.env.LOCALAPPDATA,'Programs/OpenAI/Codex/bin/codex.exe'),['app-server'],{windowsHide:true,stdio:['pipe','pipe','ignore']})
const timer=setTimeout(()=>done(),15000)
function done(r){clearTimeout(timer);child.kill();if(r?.primary)resolve(r);else reject(new Error('Unavailable'))}
child.on('error',()=>done());child.stdin.on('error',()=>done());child.once('exit',()=>done())
const send=m=>child.stdin.write(JSON.stringify(m)+'\n')
require('readline').createInterface({input:child.stdout}).on('line',line=>{
let m;try{m=JSON.parse(line)}catch{return}
if(m.id===1){send({method:'initialized',params:{}});send({id:2,method:'account/rateLimits/read',params:{}})}
if(m.id===2)done({... (m.result?.rateLimitsByLimitId?.codex||m.result?.rateLimits),extra:m.result?.rateLimitsByLimitId})
})
send({id:1,method:'initialize',params:{clientInfo:{name:'ajazz_usage',title:'AJAZZ Usage',version:'1.0.0'}}})
})}
