import { auth, getCloudSave, putCloudSave, watchAuth } from "../hrr-auth.js";

const LOCAL_KEYS = [
  "vb_save", "vb_ach", "vb_hs", "vb_opt", "vb_gq", "vb_auto",
  "vb_touch_aim_sens", "vb_mute", "vb_ver", "vb_lb"
];
const defaults = () => ({
  stats: { highScore: 0, kills: 0, bosses: 0, wins: 0, deathless: 0, bestWave: 0, endlessBest: 0 },
  achievements: [],
  preferences: {
    shake: true, nums: true, fps: false,
    graphicsQuality: 2, autoGraphics: true,
    touchAimSensitivity: 1, muted: false
  }
});
const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, String(value)); } catch (_) {} };
const parse = (key, fallback) => {
  try { const value = JSON.parse(read(key) || "null"); return value == null ? fallback : value; }
  catch (_) { return fallback; }
};
const number = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const safeObj = value => value && typeof value === "object" && !Array.isArray(value) ? value : {};
function localSave() {
  const save = safeObj(parse("vb_save", {}));
  const options = safeObj(parse("vb_opt", {}));
  const achievements = parse("vb_ach", []);
  const qualityRaw = read("vb_gq");
  const aimRaw = read("vb_touch_aim_sens");
  return {
    stats: {
      highScore: number(Number(read("vb_hs") || 0)),
      kills: number(save.kills), bosses: number(save.bosses), wins: number(save.wins),
      deathless: number(save.deathless), bestWave: number(save.bestWave),
      endlessBest: number(save.endlessBest)
    },
    achievements: Array.isArray(achievements)
      ? [...new Set(achievements.filter(x => typeof x === "string" && /^[a-zA-Z0-9_.:-]{1,96}$/.test(x)))].slice(0, 300)
      : [],
    preferences: {
      shake: options.shake !== false,
      nums: options.nums !== false,
      fps: options.fps === true,
      graphicsQuality: qualityRaw !== null && Number.isInteger(Number(qualityRaw)) && Number(qualityRaw) >= 0 && Number(qualityRaw) <= 3 ? Number(qualityRaw) : 2,
      autoGraphics: read("vb_auto") !== "0",
      touchAimSensitivity: aimRaw !== null && Number.isInteger(Number(aimRaw)) && Number(aimRaw) >= 0 && Number(aimRaw) <= 2 ? Number(aimRaw) : 1,
      muted: read("vb_mute") === "1"
    }
  };
}
function hasPersonalProgress(save = localSave()) {
  const changedPreferences = !equal(save.preferences, defaults().preferences);
  return Object.values(save.stats).some(value => value > 0)
    || save.achievements.length > 0
    || changedPreferences;
}
function equal(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
function mergePersonal(local, cloud) {
  const base = defaults();
  const l = local || base;
  const c = cloud || base;
  const stats = {};
  for (const key of Object.keys(base.stats)) stats[key] = Math.max(number(l.stats && l.stats[key]), number(c.stats && c.stats[key]));
  const achievements = [...new Set([...(l.achievements || []), ...(c.achievements || [])])].slice(0, 300);
  const localPreferencesChanged = !equal(l.preferences || base.preferences, base.preferences);
  const preferences = localPreferencesChanged
    ? l.preferences
    : (c.preferences || l.preferences || base.preferences);
  return { stats, achievements, preferences };
}
function applyPersonal(save) {
  const current = safeObj(parse("vb_save", {}));
  // Only personal records are copied. The local bank, ships, weapons, and upgrades are untouched.
  for (const key of ["kills", "bosses", "wins", "deathless", "bestWave", "endlessBest"]) {
    current[key] = number(save.stats && save.stats[key]);
  }
  if (!("bank" in current)) current.bank = 0;
  if (!Array.isArray(current.owned)) current.owned = [];
  if (!current.sel) current.sel = "vanguard";
  if (!current.forge || typeof current.forge !== "object") current.forge = {};
  if (!Array.isArray(current.guns)) current.guns = ["pistol"];
  if (!current.gun) current.gun = "pistol";
  write("vb_save", JSON.stringify(current));
  write("vb_hs", number(save.stats && save.stats.highScore));
  write("vb_ach", JSON.stringify(Array.isArray(save.achievements) ? save.achievements : []));
  const p = save.preferences || defaults().preferences;
  write("vb_opt", JSON.stringify({ shake: p.shake !== false, nums: p.nums !== false, fps: p.fps === true }));
  write("vb_gq", Number.isInteger(p.graphicsQuality) ? p.graphicsQuality : 2);
  write("vb_auto", p.autoGraphics === false ? "0" : "1");
  write("vb_touch_aim_sens", Number.isInteger(p.touchAimSensitivity) ? p.touchAimSensitivity : 1);
  write("vb_mute", p.muted === true ? "1" : "0");
}
function showChip(message, state = "neutral") {
  let chip = document.getElementById("hrr-cloud-status");
  if (!chip) {
    chip = document.createElement("div");
    chip.id = "hrr-cloud-status";
    chip.setAttribute("role", "status");
    chip.setAttribute("aria-live", "polite");
    chip.style.cssText = "position:fixed;z-index:9000;right:9px;top:9px;padding:7px 10px;border:1px solid #31536a;border-radius:5px;background:rgba(4,13,22,.88);color:#bfeeff;font:700 9px/1.3 monospace;letter-spacing:.08em;max-width:min(75vw,260px);pointer-events:none;backdrop-filter:blur(8px)";
    document.body.appendChild(chip);
  }
  chip.textContent = message;
  chip.style.borderColor = state === "good" ? "#1b8c9d" : state === "warn" ? "#98713b" : "#31536a";
  chip.style.color = state === "good" ? "#a8f6ff" : state === "warn" ? "#ffe0a3" : "#bfeeff";
}
function choiceDialog(title, description, choices) {
  return new Promise(resolve => {
    const overlay = document.createElement("div");
    overlay.style.cssText = "position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:18px;background:rgba(0,0,0,.82);backdrop-filter:blur(9px);font-family:-apple-system,BlinkMacSystemFont,Arial,sans-serif;color:#edf7ff";
    const panel = document.createElement("section");
    panel.style.cssText = "width:min(100%,480px);padding:22px;border:1px solid #17617e;border-radius:10px;background:linear-gradient(150deg,#102235,#070d14 75%);box-shadow:0 22px 70px #000";
    const heading = document.createElement("h2");
    heading.textContent = title;
    heading.style.cssText = "margin:0 0 10px;font-size:22px;letter-spacing:-.04em";
    const copy = document.createElement("p");
    copy.textContent = description;
    copy.style.cssText = "margin:0;color:#a8bdcc;font-size:13px;line-height:1.65";
    const actions = document.createElement("div");
    actions.style.cssText = "display:grid;gap:8px;margin-top:20px";
    for (const item of choices) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = item.label;
      button.style.cssText = "min-height:42px;padding:9px 12px;border:1px solid #23617b;border-radius:5px;background:#0b3044;color:#eafaff;font-size:11px;font-weight:800;letter-spacing:.06em;cursor:pointer";
      button.addEventListener("click", () => {
        overlay.remove();
        resolve(item.value);
      }, { once: true });
      actions.appendChild(button);
    }
    panel.append(heading, copy, actions);
    overlay.appendChild(panel);
    document.body.appendChild(overlay);
  });
}
async function saveWithRevision(save, revision) {
  try {
    return await putCloudSave(save, revision);
  } catch (error) {
    if (error.message !== "save-conflict") throw error;
    const latest = await getCloudSave();
    const merged = mergePersonal(save, latest.save || defaults());
    return putCloudSave(merged, latest.revision);
  }
}
let skippedUidForSession = null;
async function reconcileAccount(uid) {
  showChip("HRR ACCOUNT · SYNCING");
  const cloud = await getCloudSave();
  const local = localSave();
  const localUid = read("vb_cloud_account_uid");
  const skipUid = skippedUidForSession;
  if (skipUid === uid) {
    showChip("CLOUD SYNC PAUSED", "warn");
    return;
  }
  if (!cloud.save) {
    if (hasPersonalProgress(local)) {
      const choice = await choiceDialog(
        "Connect your progress?",
        "This browser has personal records. You can copy records, achievements, and settings to your HRR cloud save. Banked coins, ships, weapons, and permanent upgrades stay on this device and are not transferred.",
        [
          { label: "SYNC PERSONAL RECORDS", value: "sync" },
          { label: "KEEP LOCAL FOR NOW", value: "later" }
        ]
      );
      if (choice !== "sync") {
        skippedUidForSession = uid;
        showChip("LOCAL SAVE · CLOUD PAUSED", "warn");
        return;
      }
      const result = await putCloudSave(local, 0);
      write("vb_cloud_account_uid", uid);
      write("vb_cloud_revision", result.revision);
      showChip("PERSONAL RECORDS SYNCED", "good");
      return;
    }
    const result = await putCloudSave(defaults(), 0);
    write("vb_cloud_account_uid", uid);
    write("vb_cloud_revision", result.revision);
    showChip("CLOUD SAVE READY", "good");
    return;
  }
  let chosen = cloud.save;
  if (localUid !== uid && hasPersonalProgress(local)) {
    const choice = await choiceDialog(
      "Choose which records to use",
      "This device has local personal records and your HRR account already has cloud records. Merge them, use the cloud records on this device, or leave cloud sync paused. Coins, ships, weapons, and upgrades are never moved by this step.",
      [
        { label: "MERGE PERSONAL RECORDS", value: "merge" },
        { label: "USE CLOUD RECORDS", value: "cloud" },
        { label: "KEEP LOCAL FOR NOW", value: "later" }
      ]
    );
    if (choice === "later") {
      skippedUidForSession = uid;
      showChip("LOCAL SAVE · CLOUD PAUSED", "warn");
      return;
    }
    if (choice === "merge") chosen = mergePersonal(local, cloud.save);
  } else {
    chosen = mergePersonal(local, cloud.save);
  }
  applyPersonal(chosen);
  const result = await saveWithRevision(chosen, cloud.revision);
  write("vb_cloud_account_uid", uid);
  write("vb_cloud_revision", result.revision);
  skippedUidForSession = null;
  showChip("PERSONAL RECORDS · SYNCED", "good");
}
let activeUid = null;
let syncReady = false;
let syncTimer = null;
let syncInFlight = false;
let syncQueued = false;
async function flush() {
  if (!activeUid || !syncReady) return;
  if (syncInFlight) { syncQueued = true; return; }
  syncInFlight = true;
  try {
    const cloud = await getCloudSave();
    const local = localSave();
    const merged = mergePersonal(local, cloud.save || defaults());
    const result = await saveWithRevision(merged, cloud.revision);
    write("vb_cloud_account_uid", activeUid);
    write("vb_cloud_revision", result.revision);
    showChip("PERSONAL RECORDS · SYNCED", "good");
  } catch (_) {
    showChip(navigator.onLine ? "CLOUD SYNC · RETRYING" : "OFFLINE · LOCAL SAVE", "warn");
  } finally {
    syncInFlight = false;
    if (syncQueued) { syncQueued = false; schedule(); }
  }
}
function schedule() {
  if (!activeUid || !syncReady) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(flush, 1100);
}
export async function prepareGameSync() {
  let firstUser = null;
  let unsubscribe = null;
  const firstAuth = new Promise(resolve => {
    unsubscribe = watchAuth(user => {
      firstUser = user && !user.isAnonymous ? user : null;
      if (unsubscribe) unsubscribe();
      resolve(true);
    });
  });
  let timeoutId;
  const timedOut = await Promise.race([
    firstAuth.then(() => false),
    new Promise(resolve => { timeoutId = setTimeout(() => resolve(true), 4500); })
  ]);
  if (timeoutId) clearTimeout(timeoutId);
  if (unsubscribe) unsubscribe();
  if (timedOut) {
    showChip("GUEST · LOCAL SAVE", "warn");
    watchAuth(nextUser => {
      if (nextUser && !nextUser.isAnonymous) window.location.reload();
    });
    return;
  }
  activeUid = firstUser ? firstUser.uid : null;
  if (!activeUid) {
    showChip("GUEST · THIS DEVICE");
    return;
  }
  try {
    await reconcileAccount(activeUid);
    syncReady = read("vb_cloud_account_uid") === activeUid;
  } catch (error) {
    showChip("CLOUD UNAVAILABLE · LOCAL SAVE", "warn");
    console.warn("[HRR cloud save] Initial sync unavailable; local progress remains on this device.", error);
  }
  window.addEventListener("hrr-save-updated", schedule);
  window.addEventListener("online", async () => {
    if (activeUid && !syncReady) {
      try {
        await reconcileAccount(activeUid);
        syncReady = read("vb_cloud_account_uid") === activeUid;
      } catch (_) {
        showChip("CLOUD UNAVAILABLE · LOCAL SAVE", "warn");
      }
    }
    if (syncReady) schedule();
  });
  watchAuth(nextUser => {
    const nextUid = nextUser && !nextUser.isAnonymous ? nextUser.uid : null;
    if (nextUid !== activeUid) {
      // Reboot so the next account starts with the correct local identity state.
      window.location.reload();
    }
  });
}
