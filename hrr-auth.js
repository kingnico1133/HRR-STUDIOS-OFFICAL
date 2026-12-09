import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  signInWithCustomToken,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  runTransaction,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const API_BASE = "https://hrr-player-auth-staging.hrrstudiosofficial.workers.dev";
const firebaseConfig = {
  apiKey: "AIzaSyC4pdxzDUOYG72PHaXSED4oB4TsH6L4LuU",
  authDomain: "hrr-studios---void-breach.firebaseapp.com",
  projectId: "hrr-studios---void-breach",
  storageBucket: "hrr-studios---void-breach.firebasestorage.app",
  messagingSenderId: "75750427871",
  appId: "1:75750427871:web:8a99db3013f4fda5836d6a"
};
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

async function api(path, { method = "GET", body, token } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = "Bearer " + token;
  let response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    response = await fetch(API_BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      mode: "cors",
      signal: controller.signal
    });
  } catch (_) {
    throw new Error("service-unavailable");
  } finally {
    clearTimeout(timeout);
  }
  let result = {};
  try { result = await response.json(); } catch (_) {}
  if (!response.ok) throw new Error(result.error || "request-failed");
  return result;
}
async function tokenFor(user = auth.currentUser) {
  if (!user) throw new Error("not-signed-in");
  return user.getIdToken();
}
async function createFirebaseSession(result) {
  const credential = await signInWithCustomToken(auth, result.customToken);
  await ensureFirestoreProfile(credential.user, result.username);
  return credential;
}
async function ensureFirestoreProfile(user, rawUsername) {
  const username = String(rawUsername || "").trim();
  const key = username.toLowerCase();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) throw new Error("invalid-account-profile");
  const profileRef = doc(db, "users", user.uid);
  const usernameRef = doc(db, "usernames", key);
  await runTransaction(db, async transaction => {
    const profileSnap = await transaction.get(profileRef);
    const usernameSnap = await transaction.get(usernameRef);
    if (profileSnap.exists()) {
      if (profileSnap.data().usernameKey !== key) throw new Error("account-profile-mismatch");
      return;
    }
    if (!usernameSnap.exists()) transaction.set(usernameRef, { createdAt: serverTimestamp() });
    transaction.set(profileRef, {
      username,
      usernameKey: key,
      createdAt: serverTimestamp()
    });
  });
}
export async function registerUsernamePassword(username, password) {
  const result = await api("/api/auth/register", {
    method: "POST",
    body: { username, password }
  });
  const credential = await createFirebaseSession(result);
  return { credential, username: result.username, recoveryCodes: result.recoveryCodes || [] };
}
export async function signInUsernamePassword(username, password) {
  const result = await api("/api/auth/login", {
    method: "POST",
    body: { username, password }
  });
  const credential = await createFirebaseSession(result);
  return { credential, username: result.username };
}
export async function recoverUsernameAccount(username, recoveryCode, newPassword) {
  const result = await api("/api/auth/recover", {
    method: "POST",
    body: { username, recoveryCode, newPassword }
  });
  const credential = await createFirebaseSession(result);
  return { credential, username: result.username };
}
export async function changeAccountPassword(currentPassword, newPassword) {
  const token = await tokenFor();
  return api("/api/auth/change-password", {
    method: "POST",
    token,
    body: { currentPassword, newPassword }
  });
}
export async function verifyAccountPassword(password) {
  const token = await tokenFor();
  return api("/api/auth/verify-password", {
    method: "POST",
    token,
    body: { password }
  });
}
export async function deleteCurrentAccount(password) {
  const user = auth.currentUser;
  if (!user) throw new Error("not-signed-in");
  // Verify before deleting any Firestore profile data.
  await verifyAccountPassword(password);
  const profileRef = doc(db, "users", user.uid);
  const voteRef = doc(db, "votes", user.uid);
  const saveRef = doc(db, "users", user.uid, "gameData", "voidBreach");
  const profileSnap = await getDoc(profileRef);
  const usernameKey = profileSnap.exists() ? profileSnap.data().usernameKey : null;

  // Clear the Firestore records first while the Firebase session is still valid.
  await Promise.all([deleteDoc(voteRef), deleteDoc(saveRef)]);
  await runTransaction(db, async transaction => {
    const fresh = await transaction.get(profileRef);
    if (!fresh.exists()) return;
    const key = fresh.data().usernameKey || usernameKey;
    if (key) transaction.delete(doc(db, "usernames", key));
    transaction.delete(profileRef);
  });

  const token = await tokenFor(user);
  await api("/api/auth/delete", {
    method: "POST",
    token,
    body: { password }
  });
  await signOut(auth);
}
export async function getAccountMe() {
  const token = await tokenFor();
  return api("/api/auth/me", { token });
}
export async function getProfile(uid = auth.currentUser && auth.currentUser.uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}
export async function getServiceStatus() {
  return api("/api/health");
}

export async function getCloudSave() {
  const token = await tokenFor();
  return api("/api/game/save", { token });
}
export async function putCloudSave(save, expectedRevision) {
  const token = await tokenFor();
  return api("/api/game/save", {
    method: "PUT",
    token,
    body: { save, expectedRevision }
  });
}
export function signOutAccount() {
  return signOut(auth);
}
export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
