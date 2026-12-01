import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  deleteUser,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  getAdditionalUserInfo,
  sendEmailVerification,
  sendPasswordResetEmail,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  deleteDoc,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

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
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export function createEmailAccount(email, password) {
  throw new Error("registration-paused");
}
export function signInEmail(email, password) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}
export async function signInGoogle() {
  const credential = await signInWithPopup(auth, googleProvider);
  if (getAdditionalUserInfo(credential)?.isNewUser) {
    await deleteUser(credential.user);
    throw new Error("registration-paused");
  }
  return credential;
}
export function signOutAccount() {
  return signOut(auth);
}
export function sendVerification(user = auth.currentUser) {
  if (!user) throw new Error("not-signed-in");
  return sendEmailVerification(user);
}
export function sendPasswordReset(email) {
  return sendPasswordResetEmail(auth, email.trim());
}
export function watchAuth(callback) {
  return onAuthStateChanged(auth, callback);
}
export async function getProfile(uid) {
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? snap.data() : null;
}
export async function claimUsername(uid, rawUsername) {
  const username = String(rawUsername || "").trim();
  const usernameKey = username.toLowerCase();
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) {
    throw new Error("invalid-username");
  }
  const usernameRef = doc(db, "usernames", usernameKey);
  const profileRef = doc(db, "users", uid);
  await runTransaction(db, async transaction => {
    const usernameSnap = await transaction.get(usernameRef);
    const profileSnap = await transaction.get(profileRef);
    if (profileSnap.exists()) {
      if (profileSnap.data().usernameKey === usernameKey) return;
      throw new Error("username-already-set");
    }
    if (usernameSnap.exists()) throw new Error("username-taken");
    transaction.set(usernameRef, {
      createdAt: serverTimestamp()
    });
    transaction.set(profileRef, {
      username,
      usernameKey,
      createdAt: serverTimestamp()
    });
  });
}

export async function deleteCurrentAccount(password = "") {
  const user = auth.currentUser;
  if (!user) throw new Error("not-signed-in");
  const providers = (user.providerData || []).map(item => item.providerId);
  if (user.isAnonymous) {
    // The current anonymous session is the available proof of control.
  } else if (providers.includes("google.com")) {
    await reauthenticateWithPopup(user, googleProvider);
  } else if (user.email && providers.includes("password")) {
    if (!password) throw new Error("reauth-password-required");
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
  } else {
    throw new Error("reauth-method-unavailable");
  }

  const uid = user.uid;
  const profileRef = doc(db, "users", uid);
  const voteRef = doc(db, "votes", uid);
  const saveRef = doc(db, "users", uid, "gameData", "voidBreach");
  const profileSnap = await getDoc(profileRef);
  const voteSnap = await getDoc(voteRef);
  const saveSnap = await getDoc(saveRef);

  if (voteSnap.exists()) await deleteDoc(voteRef);
  if (saveSnap.exists()) await deleteDoc(saveRef);

  if (profileSnap.exists()) {
    await runTransaction(db, async transaction => {
      const freshProfile = await transaction.get(profileRef);
      if (!freshProfile.exists()) return;
      const key = freshProfile.data().usernameKey;
      if (key) transaction.delete(doc(db, "usernames", key));
      transaction.delete(profileRef);
    });
  }

  await deleteUser(user);
}
