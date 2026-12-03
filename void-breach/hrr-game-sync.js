import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const config = {
  apiKey: "AIzaSyC4pdxzDUOYG72PHaXSED4oB4TsH6L4LuU",
  authDomain: "hrr-studios---void-breach.firebaseapp.com",
  projectId: "hrr-studios---void-breach",
  storageBucket: "hrr-studios---void-breach.firebasestorage.app",
  messagingSenderId: "75750427871",
  appId: "1:75750427871:web:8a99db3013f4fda5836d6a"
};

const localGet = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
const localSet = (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} };
const localRemove = key => { try { localStorage.removeItem(key); } catch (_) {} };
const parseSave = () => {
  try { return JSON.parse(localGet("vb_save") || "null"); }
  catch (_) { return null; }
};
function hasLocalProgress(save = parseSave()) {
  if (!save || typeof save !== "object" || Array.isArray(save)) return false;
  const counters = ["kills", "bosses", "wins", "deathless", "bestWave", "endlessBest", "bank"];
  if (counters.some(key => Number(save[key]) > 0)) return true;
  if (save.sel && save.sel !== "vanguard") return true;
  if (Array.isArray(save.owned) && save.owned.length > 0) return true;
  if (Array.isArray(save.guns) && save.guns.some(gun => gun !== "pistol")) return true;
  if (save.forge && typeof save.forge === "object" && Object.values(save.forge).some(level => Number(level) > 0)) return true;
  return false;
}
function preserveLocalSave(label) {
  const save = parseSave();
  const highScore = Number.parseInt(localGet("vb_hs") || "0", 10) || 0;
  const achievements = (() => {
    try {
      const value = JSON.parse(localGet("vb_ach") || "[]");
      return Array.isArray(value) ? value : [];
    } catch (_) { return []; }
  })();
  if (!hasLocalProgress(save) && highScore <= 0 && !achievements.length) return false;
  const snapshot = {
    savedAt: Date.now(),
    save,
    highScore,
    achievements,
    updatedAt: localGet("vb_save_updated_at") || null
  };
  const baseKey = label === "guest" ? "vb_guest_backup" : "vb_account_backup_" + label;
  const key = localGet(baseKey) ? baseKey + "_" + snapshot.savedAt : baseKey;
  localSet(key, JSON.stringify(snapshot));
  return true;
}
const defaults = () => ({
  kills: 0, bosses: 0, wins: 0, deathless: 0, bestWave: 0,
  bank: 0, owned: [], sel: "vanguard", forge: {},
  guns: ["pistol"], gun: "pistol", endlessBest: 0
});
function cloudPayload() {
  const raw = parseSave() || defaults();
  let achievements = [];
  try {
    const parsed = JSON.parse(localGet("vb_ach") || "[]");
    if (Array.isArray(parsed)) achievements = parsed.filter(x => typeof x === "string").slice(0,128);
  } catch (_) {}
  return {
    highScore: Math.max(0, Number.parseInt(localGet("vb_hs") || "0", 10) || 0),
    clientUpdatedAt: Number(localGet("vb_save_updated_at") || Date.now()),
    kills: Math.max(0, Number(raw.kills) || 0),
    bosses: Math.max(0, Number(raw.bosses) || 0),
    wins: Math.max(0, Number(raw.wins) || 0),
    deathless: Math.max(0, Number(raw.deathless) || 0),
    bestWave: Math.max(0, Number(raw.bestWave) || 0),
    endlessBest: Math.max(0, Number(raw.endlessBest) || 0),
    bank: Math.max(0, Number(raw.bank) || 0),
    owned: Array.isArray(raw.owned) ? raw.owned.filter(x => typeof x === "string").slice(0,64) : [],
    sel: typeof raw.sel === "string" ? raw.sel : "vanguard",
    forge: raw.forge && typeof raw.forge === "object" && !Array.isArray(raw.forge) ? raw.forge : {},
    guns: Array.isArray(raw.guns) ? raw.guns.filter(x => typeof x === "string").slice(0,32) : ["pistol"],
    gun: typeof raw.gun === "string" ? raw.gun : "pistol",
    achievements,
    updatedAt: serverTimestamp()
  };
}
function applyCloud(data, uid) {
  if (localGet("vb_account_uid") !== uid) localRemove("vb_lb");
  const save = {
    kills: Number(data.kills) || 0,
    bosses: Number(data.bosses) || 0,
    wins: Number(data.wins) || 0,
    deathless: Number(data.deathless) || 0,
    bestWave: Number(data.bestWave) || 0,
    bank: Number(data.bank) || 0,
    owned: Array.isArray(data.owned) ? data.owned : [],
    sel: typeof data.sel === "string" ? data.sel : "vanguard",
    forge: data.forge && typeof data.forge === "object" ? data.forge : {},
    guns: Array.isArray(data.guns) && data.guns.length ? data.guns : ["pistol"],
    gun: typeof data.gun === "string" ? data.gun : "pistol",
    endlessBest: Number(data.endlessBest) || 0
  };
  localSet("vb_save", JSON.stringify(save));
  localSet("vb_ach", JSON.stringify(Array.isArray(data.achievements) ? data.achievements : []));
  localSet("vb_hs", String(Math.max(0, Number(data.highScore) || 0)));
  const cloudClientTime = Number(data.clientUpdatedAt);
  localSet("vb_save_updated_at", String(Number.isFinite(cloudClientTime) && cloudClientTime > 0 ? cloudClientTime : Date.now()));
  localSet("vb_account_uid", uid);
  localRemove("vb_reset_pending");
}
function announce(status) {
  try { window.dispatchEvent(new CustomEvent("hrr-cloud-sync-status", { detail: status })); } catch (_) {}
}

export async function prepareGameSync() {
  const app = getApps().length ? getApp() : initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  let activeUid = null;
  let stopActive = null;
  let firstAuthResolved = false;
  let resolveFirstAuth;
  const firstAuth = new Promise(resolve => { resolveFirstAuth = resolve; });

  function sameProgress(local, cloud) {
    const keys = [
      "highScore", "kills", "bosses", "wins", "deathless", "bestWave",
      "endlessBest", "bank", "owned", "sel", "forge", "guns", "gun", "achievements"
    ];
    const stable = value => {
      if (Array.isArray(value)) return value.map(stable);
      if (value && typeof value === "object") {
        return Object.keys(value).sort().reduce((out, key) => {
          out[key] = stable(value[key]);
          return out;
        }, {});
      }
      return value;
    };
    return keys.every(key => JSON.stringify(stable(local[key])) === JSON.stringify(stable(cloud[key])));
  }

  async function activateUser(user) {
    const nextUid = user && !user.isAnonymous ? user.uid : null;
    if (nextUid === activeUid) return;
    if (stopActive) {
      stopActive();
      stopActive = null;
    }
    activeUid = nextUid;
    if (!nextUid) {
      announce(user && user.isAnonymous ? "guest" : "signed-out");
      return;
    }

    const uid = nextUid;
    const saveRef = doc(db, "users", uid, "gameData", "voidBreach");
    let pending = null;
    let syncing = false;
    let queued = false;
    let ready = false;
    let reconciling = false;
    let dirtyBeforeReady = false;
    let disposed = false;
    const isCurrent = () => !disposed && activeUid === uid;
    const onSaveUpdated = () => schedule();
    const onOnline = () => {
      if (!ready) reconcile();
      else schedule();
    };

    function cleanup() {
      disposed = true;
      if (pending) clearTimeout(pending);
      window.removeEventListener("hrr-save-updated", onSaveUpdated);
      window.removeEventListener("online", onOnline);
    }
    stopActive = cleanup;

    async function flush() {
      if (!isCurrent() || !ready || localGet("vb_account_uid") !== uid) return;
      if (syncing) { queued = true; return; }
      syncing = true;
      try {
        const payload = cloudPayload();
        await setDoc(saveRef, payload);
        if (isCurrent()) {
          localRemove("vb_reset_pending");
          announce("synced");
        }
      } catch (error) {
        if (isCurrent()) {
          console.warn("[HRR cloud save] Sync failed; the browser save remains available locally.", error);
          announce("offline");
        }
      } finally {
        syncing = false;
        if (queued && isCurrent()) {
          queued = false;
          flush();
        }
      }
    }

    function schedule() {
      if (!isCurrent()) return;
      if (!ready) {
        dirtyBeforeReady = true;
        reconcile();
        return;
      }
      if (localGet("vb_account_uid") !== uid) return;
      if (pending) clearTimeout(pending);
      pending = setTimeout(flush, 650);
    }

    async function reconcile() {
      if (!isCurrent() || ready || reconciling) return;
      reconciling = true;
      try {
        const localUid = localGet("vb_account_uid");
        const snapshot = await getDoc(saveRef);
        if (!isCurrent()) return;

        const localSave = parseSave();
        const localAchievements = (() => {
          try {
            const value = JSON.parse(localGet("vb_ach") || "[]");
            return Array.isArray(value) ? value : [];
          } catch (_) { return []; }
        })();
        const localHasProgress = hasLocalProgress(localSave)
          || Number(localGet("vb_hs") || "0") > 0
          || localAchievements.length > 0;

        if (localUid && localUid !== uid) {
          preserveLocalSave(localUid);
          if (snapshot.exists()) {
            applyCloud(snapshot.data(), uid);
          } else {
            ["vb_save", "vb_hs", "vb_ach", "vb_lb", "vb_save_updated_at", "vb_reset_pending"].forEach(localRemove);
            localSet("vb_account_uid", uid);
          }
        } else if (snapshot.exists()) {
          const cloud = snapshot.data();
          if (localUid === uid && localGet("vb_reset_pending") === "1") {
            // A deliberate in-game reset is an explicit choice to replace this account's save.
            await setDoc(saveRef, cloudPayload());
            if (!isCurrent()) return;
            localRemove("vb_reset_pending");
            localSet("vb_account_uid", uid);
          } else {
            const localPayload = cloudPayload();
            if (localUid === uid && localHasProgress && !sameProgress(localPayload, cloud)) {
              preserveLocalSave(uid);
              console.warn("[HRR cloud save] Local/cloud saves differed. The local version was backed up; the existing cloud save was kept.");
              announce("save-conflict-local-backed-up");
            } else if (!localUid && localHasProgress) {
              preserveLocalSave("guest");
              announce("cloud-kept-guest-backup");
            }
            applyCloud(cloud, uid);
          }
        } else {
          localSet("vb_account_uid", uid);
          if (localHasProgress && (!localUid || localUid === uid)) {
            await setDoc(saveRef, cloudPayload());
            if (!isCurrent()) return;
          }
          localRemove("vb_reset_pending");
        }

        if (!isCurrent()) return;
        ready = true;
        announce("synced");
        if (dirtyBeforeReady) {
          dirtyBeforeReady = false;
          schedule();
        }
      } catch (error) {
        if (isCurrent()) {
          console.warn("[HRR cloud save] Initial sync unavailable; local saves will continue and retry when online.", error);
          announce("offline");
        }
      } finally {
        reconciling = false;
      }
    }

    window.addEventListener("hrr-save-updated", onSaveUpdated);
    window.addEventListener("online", onOnline);
    await reconcile();
    if (isCurrent()) {
      try {
        window.dispatchEvent(new CustomEvent("hrr-cloud-save-applied", { detail: { uid } }));
      } catch (_) {}
    }
  }

  const unsubscribe = onAuthStateChanged(auth, async user => {
    try {
      await activateUser(user);
    } catch (error) {
      console.warn("[HRR cloud save] Could not start account sync; local saves remain available.", error);
      announce("offline");
    } finally {
      if (!firstAuthResolved) {
        firstAuthResolved = true;
        resolveFirstAuth();
      }
    }
  });

  await firstAuth;
  // Keep observing auth changes for the lifetime of this game page.
  window.addEventListener("pagehide", () => {
    if (stopActive) stopActive();
    unsubscribe();
  }, { once: true });
}
