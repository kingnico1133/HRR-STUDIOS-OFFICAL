/**
 * HRR PLAYER AUTH — development implementation
 * Username/password authentication + optional personal cloud saves.
 *
 * IMPORTANT:
 * - Registration is disabled unless REGISTRATION_ENABLED is explicitly "true".
 * - Do not deploy until the D1 migration is applied to a staging database and tests pass.
 * - Cloud saves deliberately exclude bank, owned items, paid upgrades, and rewards.
 * - Never accept client-submitted coin balances or reward totals.
 */
const PASSWORD_ITERATIONS = 600000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUTH_ATTEMPTS = 8;
const MAX_BODY_BYTES = 48 * 1024;
const encoder = new TextEncoder();
let firebaseKeysCache = null;
let firebaseKeysExpiry = 0;

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers
  }
});
const error = (message, status = 400) => json({ error: message }, status);
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const fromB64url = value => {
  const normalized = String(value).replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), ch => ch.charCodeAt(0));
};
const hex = bytes => [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, "0")).join("");
const randomBytes = size => crypto.getRandomValues(new Uint8Array(size));
const randomId = () => crypto.randomUUID();
const safeEqual = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};
const normalizedUsername = value => {
  if (typeof value !== "string") return null;
  const username = value.trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) return null;
  return { username, key: username.toLowerCase() };
};
const normalizePassword = value => typeof value === "string" ? value.normalize("NFC") : "";
const validPassword = value => {
  const password = normalizePassword(value);
  const bytes = encoder.encode(password);
  return bytes.byteLength >= 12 && bytes.byteLength <= 1024;
};
const parseJson = async request => {
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().includes("application/json")) throw new Error("json-required");
  const raw = await request.text();
  if (encoder.encode(raw).byteLength > MAX_BODY_BYTES) throw new Error("body-too-large");
  let value;
  try { value = JSON.parse(raw); } catch (_) { throw new Error("invalid-body"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid-body");
  return value;
};
const sha256 = async bytes => crypto.subtle.digest("SHA-256", bytes);
const joinBytes = (...arrays) => {
  const size = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const a of arrays) { out.set(a, offset); offset += a.length; }
  return out;
};
async function passwordHash(password, salt, iterations = PASSWORD_ITERATIONS) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(normalizePassword(password)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    256
  );
  return hex(bits);
}
async function recoveryHash(code, salt) {
  return hex(await sha256(joinBytes(salt, encoder.encode(code))));
}
async function rateLimit(env, request, identifier, maximum = MAX_AUTH_ATTEMPTS) {
  if (!env.RATE_LIMIT_SECRET) throw new Error("rate-limit-secret-missing");
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = await crypto.subtle.importKey("raw", encoder.encode(env.RATE_LIMIT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, encoder.encode(ip + "|" + identifier));
  const id = hex(digest);
  const now = Date.now();
  const windowStart = Math.floor(now / RATE_WINDOW_MS) * RATE_WINDOW_MS;
  const row = await env.DB.prepare(
    "INSERT INTO auth_rate_limits (bucket_id, window_started, attempts, updated_at) VALUES (?, ?, 1, ?) " +
    "ON CONFLICT(bucket_id) DO UPDATE SET " +
    "attempts = CASE WHEN auth_rate_limits.window_started < ? THEN 1 ELSE auth_rate_limits.attempts + 1 END, " +
    "window_started = CASE WHEN auth_rate_limits.window_started < ? THEN ? ELSE auth_rate_limits.window_started END, " +
    "updated_at = excluded.updated_at RETURNING attempts"
  ).bind(id, windowStart, now, windowStart, windowStart, windowStart).first();
  if (Math.random() < 0.02) {
    await env.DB.prepare("DELETE FROM auth_rate_limits WHERE updated_at < ?").bind(now - 24 * 60 * 60 * 1000).run();
  }
  return Number(row && row.attempts || 0) <= maximum;
}
async function makeFirebaseCustomToken(env, uid) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON || !env.FIREBASE_PROJECT_ID) throw new Error("firebase-service-account-not-configured");
  const service = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!service.client_email || !service.private_key || !service.project_id) throw new Error("firebase-service-account-invalid");
  if (service.project_id !== env.FIREBASE_PROJECT_ID) throw new Error("firebase-project-mismatch");
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = b64url(encoder.encode(JSON.stringify({
    iss: service.client_email,
    sub: service.client_email,
    aud: "https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit",
    iat: now,
    exp: now + 3600,
    uid
  })));
  const input = header + "." + payload;
  const pem = service.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), ch => ch.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(input));
  return input + "." + b64url(signature);
}
async function getFirebaseJwks() {
  const now = Date.now();
  if (firebaseKeysCache && now < firebaseKeysExpiry) return firebaseKeysCache;
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com", {
    headers: { Accept: "application/json" }
  });
  if (!response.ok) throw new Error("firebase-key-fetch-failed");
  const data = await response.json();
  if (!Array.isArray(data.keys) || !data.keys.length) throw new Error("firebase-key-set-invalid");
  firebaseKeysCache = data.keys;
  const cacheHeader = response.headers.get("cache-control") || "";
  const match = cacheHeader.match(/max-age=(\d+)/i);
  firebaseKeysExpiry = now + Math.min(3600, Number(match && match[1] || 3600)) * 1000;
  return firebaseKeysCache;
}
async function verifyFirebaseIdToken(env, request) {
  const authHeader = request.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) throw new Error("not-authenticated");
  const token = authHeader.slice(7).trim();
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("invalid-auth-token");
  const header = JSON.parse(new TextDecoder().decode(fromB64url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("invalid-auth-token");
  const project = env.FIREBASE_PROJECT_ID;
  const now = Math.floor(Date.now() / 1000);
  if (!project || claims.aud !== project || claims.iss !== "https://securetoken.google.com/" + project ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128 ||
      !Number.isFinite(claims.exp) || claims.exp <= now ||
      !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
      !Number.isFinite(claims.auth_time) || claims.auth_time > now + 60) {
    throw new Error("invalid-auth-token");
  }
  const keys = await getFirebaseJwks();
  const jwk = keys.find(item => item.kid === header.kid && item.kty === "RSA");
  if (!jwk) {
    firebaseKeysCache = null;
    throw new Error("unknown-auth-key");
  }
  const publicKey = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const verified = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    fromB64url(parts[2]),
    encoder.encode(parts[0] + "." + parts[1])
  );
  if (!verified) throw new Error("invalid-auth-token");
  return { uid: claims.sub, claims };
}
async function getAuthenticatedAccount(env, request) {
  const identity = await verifyFirebaseIdToken(env, request);
  const account = await env.DB.prepare(
    "SELECT id, firebase_uid, username, username_normalized, password_hash, password_salt, password_iterations " +
    "FROM accounts WHERE firebase_uid = ?"
  ).bind(identity.uid).first();
  if (!account) throw new Error("account-not-found");
  return { ...identity, account };
}
async function findAccount(env, usernameKey) {
  return env.DB.prepare(
    "SELECT id, firebase_uid, username, username_normalized, password_hash, password_salt, password_iterations " +
    "FROM accounts WHERE username_normalized = ?"
  ).bind(usernameKey).first();
}
function newRecoveryCodes() {
  return Array.from({ length: 8 }, () => {
    const raw = hex(randomBytes(12)).toUpperCase();
    return "HRR-" + raw.slice(0, 6) + "-" + raw.slice(6, 12) + "-" + raw.slice(12, 18) + "-" + raw.slice(18);
  });
}
async function buildRecoveryRows(accountId, codes) {
  const rows = [];
  for (const code of codes) {
    const salt = randomBytes(16);
    rows.push({
      id: randomId(),
      accountId,
      salt: hex(salt),
      hash: await recoveryHash(code, salt)
    });
  }
  return rows;
}
function validateCloudSave(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) throw new Error("invalid-save");
  const allowedRoot = ["stats", "achievements", "preferences"];
  if (Object.keys(source).some(key => !allowedRoot.includes(key))) throw new Error("unsupported-save-field");
  const statsSource = source.stats;
  if (!statsSource || typeof statsSource !== "object" || Array.isArray(statsSource)) throw new Error("invalid-stats");
  const statKeys = ["highScore", "kills", "bosses", "wins", "deathless", "bestWave", "endlessBest"];
  if (Object.keys(statsSource).some(key => !statKeys.includes(key))) throw new Error("unsupported-stat");
  const stats = {};
  for (const key of statKeys) {
    const value = statsSource[key] === undefined ? 0 : statsSource[key];
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("invalid-stat");
    stats[key] = value;
  }
  const achievements = source.achievements === undefined ? [] : source.achievements;
  if (!Array.isArray(achievements) || achievements.length > 300 ||
      !achievements.every(value => typeof value === "string" && /^[a-zA-Z0-9_.:-]{1,96}$/.test(value))) {
    throw new Error("invalid-achievements");
  }
  const prefSource = source.preferences === undefined ? {} : source.preferences;
  if (!prefSource || typeof prefSource !== "object" || Array.isArray(prefSource)) throw new Error("invalid-preferences");
  const prefKeys = ["shake", "nums", "fps", "graphicsQuality", "autoGraphics", "touchAimSensitivity", "muted"];
  if (Object.keys(prefSource).some(key => !prefKeys.includes(key))) throw new Error("unsupported-preference");
  const preferences = {
    shake: prefSource.shake !== false,
    nums: prefSource.nums !== false,
    fps: prefSource.fps === true,
    graphicsQuality: Number.isInteger(prefSource.graphicsQuality) && prefSource.graphicsQuality >= 0 && prefSource.graphicsQuality <= 3 ? prefSource.graphicsQuality : 2,
    autoGraphics: prefSource.autoGraphics !== false,
    touchAimSensitivity: Number.isInteger(prefSource.touchAimSensitivity) && prefSource.touchAimSensitivity >= 0 && prefSource.touchAimSensitivity <= 2 ? prefSource.touchAimSensitivity : 1,
    muted: prefSource.muted === true
  };
  return { stats, achievements: [...new Set(achievements)], preferences };
}
async function handleRegister(env, request) {
  if (env.REGISTRATION_ENABLED !== "true") return error("registration-paused", 403);
  const body = await parseJson(request);
  const username = normalizedUsername(body.username);
  if (!username || !validPassword(body.password)) return error("invalid-credentials-format");
  if (!await rateLimit(env, request, "register-user|" + username.key, 5) ||
      !await rateLimit(env, request, "register-ip", 15)) return error("too-many-attempts", 429);
  const legacyReservation = await env.DB.prepare(
    "SELECT username_normalized FROM legacy_username_reservations WHERE username_normalized = ?"
  ).bind(username.key).first();
  if (legacyReservation) return error("username-unavailable", 409);
  const accountId = randomId();
  const firebaseUid = "hrr_" + randomId().replace(/-/g, "");
  const salt = randomBytes(16);
  const iterations = PASSWORD_ITERATIONS;
  const hash = await passwordHash(body.password, salt, iterations);
  const codes = newRecoveryCodes();
  const recoveryRows = await buildRecoveryRows(accountId, codes);
  const customToken = await makeFirebaseCustomToken(env, firebaseUid);
  const now = Date.now();
  const statements = [
    env.DB.prepare(
      "INSERT INTO accounts (id, firebase_uid, username, username_normalized, password_hash, password_salt, password_iterations, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).bind(accountId, firebaseUid, username.username, username.key, hash, hex(salt), iterations, now, now),
    env.DB.prepare("INSERT INTO wallets (account_id, balance, updated_at) VALUES (?, 0, ?)").bind(accountId, now)
  ];
  for (const row of recoveryRows) {
    statements.push(env.DB.prepare(
      "INSERT INTO recovery_codes (id, account_id, code_hash, code_salt, created_at, used_at) VALUES (?, ?, ?, ?, ?, NULL)"
    ).bind(row.id, row.accountId, row.hash, row.salt, now));
  }
  try {
    await env.DB.batch(statements);
  } catch (_) {
    return error("username-unavailable", 409);
  }
  return json({ customToken, username: username.username, recoveryCodes: codes }, 201);
}
async function handleLogin(env, request) {
  const body = await parseJson(request);
  const username = normalizedUsername(body.username);
  const password = normalizePassword(body.password);
  if (!username || !password || encoder.encode(password).byteLength > 1024) return error("invalid-credentials", 401);
  if (!await rateLimit(env, request, "login-user|" + username.key, 8) ||
      !await rateLimit(env, request, "login-ip", 30)) return error("too-many-attempts", 429);
  const account = await findAccount(env, username.key);
  const salt = account ? fromHex(account.password_salt) : new Uint8Array(16);
  const iterations = account ? Number(account.password_iterations) : PASSWORD_ITERATIONS;
  const actual = await passwordHash(password, salt, iterations);
  if (!account || !safeEqual(actual, account.password_hash)) return error("invalid-credentials", 401);
  const customToken = await makeFirebaseCustomToken(env, account.firebase_uid);
  return json({ customToken, username: account.username });
}
async function handleRecovery(env, request) {
  const body = await parseJson(request);
  const username = normalizedUsername(body.username);
  const code = typeof body.recoveryCode === "string" ? body.recoveryCode.trim().toUpperCase() : "";
  if (!username || !/^[A-Z0-9-]{20,48}$/.test(code) || !validPassword(body.newPassword)) return error("invalid-recovery-details", 400);
  if (!await rateLimit(env, request, "recovery-user|" + username.key, 5) ||
      !await rateLimit(env, request, "recovery-ip", 15)) return error("too-many-attempts", 429);
  const account = await findAccount(env, username.key);
  if (!account) {
    await recoveryHash(code, randomBytes(16));
    return error("invalid-recovery-code", 401);
  }
  const rows = await env.DB.prepare(
    "SELECT id, code_hash, code_salt FROM recovery_codes WHERE account_id = ? AND used_at IS NULL"
  ).bind(account.id).all();
  let matched = null;
  for (const row of (rows.results || [])) {
    const candidate = await recoveryHash(code, fromHex(row.code_salt));
    if (safeEqual(candidate, row.code_hash)) matched = row;
  }
  if (!matched) return error("invalid-recovery-code", 401);
  const salt = randomBytes(16);
  const hash = await passwordHash(body.newPassword, salt, PASSWORD_ITERATIONS);
  const now = Date.now();
  // Claim the code with a single conditional UPDATE before changing the password.
  // Concurrent requests using the same code cannot both receive the returned row.
  const claimed = await env.DB.prepare(
    "UPDATE recovery_codes SET used_at = ? WHERE id = ? AND account_id = ? AND used_at IS NULL RETURNING id"
  ).bind(now, matched.id, account.id).first();
  if (!claimed) return error("invalid-recovery-code", 401);
  const changed = await env.DB.prepare(
    "UPDATE accounts SET password_hash = ?, password_salt = ?, password_iterations = ?, updated_at = ? WHERE id = ?"
  ).bind(hash, hex(salt), PASSWORD_ITERATIONS, now, account.id).run();
  if (!changed.meta?.changes) return error("account-update-failed", 500);
  const customToken = await makeFirebaseCustomToken(env, account.firebase_uid);
  return json({ customToken, username: account.username });
}
function fromHex(value) {
  if (typeof value !== "string" || value.length % 2) return new Uint8Array(0);
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(value.slice(i * 2, i * 2 + 2), 16);
  return out;
}
async function handleMe(env, request) {
  const { account } = await getAuthenticatedAccount(env, request);
  return json({ username: account.username });
}
async function handleSaveGet(env, request) {
  const { account } = await getAuthenticatedAccount(env, request);
  const row = await env.DB.prepare(
    "SELECT save_json, revision, updated_at FROM game_saves WHERE account_id = ?"
  ).bind(account.id).first();
  return json({
    save: row ? JSON.parse(row.save_json) : null,
    revision: row ? Number(row.revision) : 0,
    updatedAt: row ? Number(row.updated_at) : null
  });
}
async function handleSavePut(env, request) {
  const { account } = await getAuthenticatedAccount(env, request);
  const body = await parseJson(request);
  if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) return error("invalid-revision");
  let save;
  try { save = validateCloudSave(body.save); }
  catch (e) { return error(e.message || "invalid-save"); }
  const serialized = JSON.stringify(save);
  if (encoder.encode(serialized).byteLength > 32000) return error("save-too-large", 413);
  const now = Date.now();
  let row;
  if (body.expectedRevision === 0) {
    row = await env.DB.prepare(
      "INSERT INTO game_saves (account_id, save_json, schema_version, revision, updated_at) " +
      "VALUES (?, ?, 1, 1, ?) ON CONFLICT(account_id) DO NOTHING RETURNING revision"
    ).bind(account.id, serialized, now).first();
  } else {
    row = await env.DB.prepare(
      "UPDATE game_saves SET save_json = ?, revision = revision + 1, updated_at = ? " +
      "WHERE account_id = ? AND revision = ? RETURNING revision"
    ).bind(serialized, now, account.id, body.expectedRevision).first();
  }
  if (!row) return error("save-conflict", 409);
  return json({ ok: true, revision: Number(row.revision), updatedAt: now });
}
async function handleChangePassword(env, request) {
  const { account } = await getAuthenticatedAccount(env, request);
  const body = await parseJson(request);
  if (!validPassword(body.newPassword) || typeof body.currentPassword !== "string") return error("invalid-password");
  if (!await rateLimit(env, request, "change-password-user|" + account.username_normalized, 5) ||
      !await rateLimit(env, request, "change-password-ip", 15)) return error("too-many-attempts", 429);
  const actual = await passwordHash(body.currentPassword, fromHex(account.password_salt), Number(account.password_iterations));
  if (!safeEqual(actual, account.password_hash)) return error("invalid-credentials", 401);
  const salt = randomBytes(16);
  const hash = await passwordHash(body.newPassword, salt, PASSWORD_ITERATIONS);
  await env.DB.prepare(
    "UPDATE accounts SET password_hash = ?, password_salt = ?, password_iterations = ?, updated_at = ? WHERE id = ?"
  ).bind(hash, hex(salt), PASSWORD_ITERATIONS, Date.now(), account.id).run();
  return json({ ok: true });
}
async function handleVerifyPassword(env, request) {
  const { account } = await getAuthenticatedAccount(env, request);
  const body = await parseJson(request);
  if (typeof body.password !== "string") return error("password-required");
  if (!await rateLimit(env, request, "verify-password-user|" + account.username_normalized, 6) ||
      !await rateLimit(env, request, "verify-password-ip", 20)) return error("too-many-attempts", 429);
  const actual = await passwordHash(body.password, fromHex(account.password_salt), Number(account.password_iterations));
  if (!safeEqual(actual, account.password_hash)) return error("invalid-credentials", 401);
  return json({ valid: true });
}
function legacyFirestoreDocumentPaths(firebaseUid, usernameKey) {
  if (typeof firebaseUid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(firebaseUid)) {
    throw new Error("invalid-account-identity");
  }
  if (typeof usernameKey !== "string" || !/^[a-z0-9_]{3,16}$/.test(usernameKey)) {
    throw new Error("invalid-account-identity");
  }
  // These are the only legacy per-player documents created by the previous
  // account/voting flow. Firestore document deletion does not cascade, so the
  // nested game save is listed separately from its parent user document.
  return [
    `votes/${firebaseUid}`,
    `users/${firebaseUid}/gameData/voidBreach`,
    `users/${firebaseUid}`,
    `usernames/${usernameKey}`
  ];
}
async function makeGoogleAccessToken(env, scope) {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON || !env.FIREBASE_PROJECT_ID) {
    throw new Error("firebase-service-account-not-configured");
  }
  const service = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  if (!service.client_email || !service.private_key || !service.project_id ||
      service.project_id !== env.FIREBASE_PROJECT_ID) {
    throw new Error("firebase-service-account-invalid");
  }
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = b64url(encoder.encode(JSON.stringify({
    iss: service.client_email,
    scope,
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  })));
  const input = header + "." + payload;
  const pem = service.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), ch => ch.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, encoder.encode(input));
  const assertion = input + "." + b64url(signature);
  const form = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: form.toString()
  });
  if (!response.ok) throw new Error("google-access-token-failed");
  const result = await response.json();
  if (typeof result.access_token !== "string" || !result.access_token) {
    throw new Error("google-access-token-failed");
  }
  return result.access_token;
}
async function deleteLegacyFirestoreDocuments(env, account) {
  const paths = legacyFirestoreDocumentPaths(account.firebase_uid, account.username_normalized);
  const accessToken = await makeGoogleAccessToken(env, "https://www.googleapis.com/auth/datastore");
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents`;
  const writes = paths.map(documentPath => ({
    delete: base + "/" + documentPath.split("/").map(encodeURIComponent).join("/")
  }));
  // Commit all legacy deletions as one Firestore batch so a failed cleanup
  // cannot leave only some of the known player documents removed.
  const response = await fetch(base + ":commit", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + accessToken,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({ writes })
  });
  if (!response.ok) throw new Error("firestore-account-cleanup-failed");
}
async function handleDeleteAccount(env, request) {
  const { account } = await getAuthenticatedAccount(env, request);
  const body = await parseJson(request);
  if (typeof body.password !== "string") return error("password-required");
  if (!await rateLimit(env, request, "delete-account-user|" + account.username_normalized, 5) ||
      !await rateLimit(env, request, "delete-account-ip", 10)) return error("too-many-attempts", 429);
  const actual = await passwordHash(body.password, fromHex(account.password_salt), Number(account.password_iterations));
  if (!safeEqual(actual, account.password_hash)) return error("invalid-credentials", 401);
  if (!env.FIREBASE_WEB_API_KEY) return error("account-deletion-not-configured", 503);
  // Clean up old Firestore player records using the Worker service account.
  // The browser is intentionally not allowed to read/write these legacy paths.
  await deleteLegacyFirestoreDocuments(env, account);
  const token = (request.headers.get("authorization") || "").slice(7);
  const response = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:delete?key=" + encodeURIComponent(env.FIREBASE_WEB_API_KEY),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token })
    }
  );
  if (!response.ok) return error("account-deletion-failed", 502);
  await env.DB.prepare("DELETE FROM accounts WHERE id = ?").bind(account.id).run();
  return json({ ok: true });
}
function corsHeaders(origin, env) {
  const allowed = (env.ALLOWED_ORIGINS || "https://kingnico1133.github.io").split(",").map(v => v.trim()).filter(Boolean);
  if (origin && allowed.includes(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "600",
      "Vary": "Origin"
    };
  }
  return {};
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const cors = corsHeaders(origin, env);
    if (request.method === "OPTIONS") {
      if (!cors["Access-Control-Allow-Origin"]) return error("origin-not-allowed", 403);
      return new Response(null, { status: 204, headers: cors });
    }
    if (origin && !cors["Access-Control-Allow-Origin"]) return error("origin-not-allowed", 403);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    try {
      if (request.method === "GET" && path === "/api/health") {
        return json({
          ok: true,
          service: "HRR Player Auth",
          registrationEnabled: env.REGISTRATION_ENABLED === "true",
          cloudSaveEnabled: true,
          cloudEconomyEnabled: false
        }, 200, cors);
      }
      if (request.method === "POST" && path === "/api/auth/register") return addCors(await handleRegister(env, request), cors);
      if (request.method === "POST" && path === "/api/auth/login") return addCors(await handleLogin(env, request), cors);
      if (request.method === "POST" && path === "/api/auth/recover") return addCors(await handleRecovery(env, request), cors);
      if (request.method === "GET" && path === "/api/auth/me") return addCors(await handleMe(env, request), cors);
      if (request.method === "POST" && path === "/api/auth/change-password") return addCors(await handleChangePassword(env, request), cors);
      if (request.method === "POST" && path === "/api/auth/verify-password") return addCors(await handleVerifyPassword(env, request), cors);
      if (request.method === "POST" && path === "/api/auth/delete") return addCors(await handleDeleteAccount(env, request), cors);
      if (request.method === "GET" && path === "/api/game/save") return addCors(await handleSaveGet(env, request), cors);
      if (request.method === "PUT" && path === "/api/game/save") return addCors(await handleSavePut(env, request), cors);
      if (path.startsWith("/api/game/economy")) return addCors(error("cloud-economy-disabled-until-server-verifies-run-rewards", 503), cors);
      return addCors(error("not-found", 404), cors);
    } catch (e) {
      if (e.message === "rate-limit-secret-missing" || e.message === "firebase-service-account-not-configured" ||
          e.message === "firebase-service-account-invalid" || e.message === "firebase-project-mismatch" ||
          e.message === "google-access-token-failed") {
        return addCors(error("service-not-configured", 503), cors);
      }
      if (e.message === "firestore-account-cleanup-failed") {
        return addCors(error("account-deletion-failed", 502), cors);
      }
      if (e.message === "not-authenticated" || e.message === "invalid-auth-token" ||
          e.message === "unknown-auth-key" || e.message === "account-not-found") {
        return addCors(error("not-authenticated", 401), cors);
      }
      if (e.message === "json-required" || e.message === "invalid-body") return addCors(error("invalid-request", 400), cors);
      if (e.message === "body-too-large") return addCors(error("request-too-large", 413), cors);
      // Do not log passwords, request bodies, recovery codes, tokens, or service-account material.
      console.error("[HRR Player Auth] Request failed:", String(e && e.message || "unknown"));
      return addCors(error("service-error", 500), cors);
    }
  }
};
function addCors(response, headers) {
  const combined = new Headers(response.headers);
  for (const [key, value] of Object.entries(headers)) combined.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: combined });
}

export const __test = { normalizedUsername, validPassword, validateCloudSave, b64url, fromB64url, legacyFirestoreDocumentPaths, deleteLegacyFirestoreDocuments };
