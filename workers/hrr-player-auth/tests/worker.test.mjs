import test from "node:test";
import assert from "node:assert/strict";
import worker, { __test } from "../worker.js";

test("username validation normalizes case but preserves display value", () => {
  assert.deepEqual(__test.normalizedUsername("Pilot_01"), {
    username: "Pilot_01",
    key: "pilot_01"
  });
  assert.equal(__test.normalizedUsername("x"), null);
  assert.equal(__test.normalizedUsername("name with spaces"), null);
  assert.equal(__test.normalizedUsername("player@example.com"), null);
});

test("password validation enforces minimum and maximum UTF-8 lengths", () => {
  assert.equal(__test.validPassword("correct horse battery"), true);
  assert.equal(__test.validPassword("short-pass"), false);
  assert.equal(__test.validPassword("x".repeat(1025)), false);
  assert.equal(__test.validPassword(""), false);
});

test("cloud save accepts personal records but rejects money and inventory fields", () => {
  const save = __test.validateCloudSave({
    stats: { highScore: 1200, kills: 18, bosses: 1, wins: 0, deathless: 0, bestWave: 4, endlessBest: 0 },
    achievements: ["first_boss"],
    preferences: { shake: true, nums: false, fps: false, graphicsQuality: 2, autoGraphics: true, touchAimSensitivity: 1, muted: false }
  });
  assert.equal(save.stats.highScore, 1200);
  assert.deepEqual(save.achievements, ["first_boss"]);
  assert.equal("bank" in save, false);
  assert.equal("owned" in save, false);

  assert.throws(() => __test.validateCloudSave({
    stats: { highScore: 1200, bank: 999999, kills: 0, bosses: 0, wins: 0, deathless: 0, bestWave: 0, endlessBest: 0 }
  }), /unsupported-stat/);
  assert.throws(() => __test.validateCloudSave({
    stats: { highScore: 0, kills: 0, bosses: 0, wins: 0, deathless: 0, bestWave: 0, endlessBest: 0 },
    bank: 999999
  }), /unsupported-save-field/);
  assert.throws(() => __test.validateCloudSave({
    stats: { highScore: -1, kills: 0, bosses: 0, wins: 0, deathless: 0, bestWave: 0, endlessBest: 0 }
  }), /invalid-stat/);
  assert.throws(() => __test.validateCloudSave({
    stats: { highScore: 1.5, kills: 0, bosses: 0, wins: 0, deathless: 0, bestWave: 0, endlessBest: 0 }
  }), /invalid-stat/);
});

test("health endpoint is read-only and reports registration disabled by default", async () => {
  const request = new Request("https://auth.example/api/health", {
    headers: { Origin: "https://kingnico1133.github.io" }
  });
  const response = await worker.fetch(request, {
    REGISTRATION_ENABLED: "false",
    FIREBASE_PROJECT_ID: "hrr-studios---void-breach",
    ALLOWED_ORIGINS: "https://kingnico1133.github.io"
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://kingnico1133.github.io");
  const payload = await response.json();
  assert.equal(payload.registrationEnabled, false);
  assert.equal(payload.cloudSaveEnabled, true);
  assert.equal(payload.cloudEconomyEnabled, false);
});

test("registration stays closed unless an operator explicitly enables it", async () => {
  const request = new Request("https://auth.example/api/auth/register", {
    method: "POST",
    headers: {
      Origin: "https://kingnico1133.github.io",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ username: "TestPlayer", password: "correct horse battery" })
  });
  const response = await worker.fetch(request, {
    REGISTRATION_ENABLED: "false",
    ALLOWED_ORIGINS: "https://kingnico1133.github.io"
  });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: "registration-paused" });
});

test("cloud economy routes are disabled and cannot accept browser reward claims", async () => {
  const request = new Request("https://auth.example/api/game/economy/reward", {
    method: "POST",
    headers: {
      Origin: "https://kingnico1133.github.io",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ earnedCoins: 999999999 })
  });
  const response = await worker.fetch(request, {
    ALLOWED_ORIGINS: "https://kingnico1133.github.io"
  });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, "cloud-economy-disabled-until-server-verifies-run-rewards");
});

test("unapproved origins cannot call the Worker from browser JavaScript", async () => {
  const request = new Request("https://auth.example/api/health", {
    headers: { Origin: "https://unapproved.example" }
  });
  const response = await worker.fetch(request, {
    REGISTRATION_ENABLED: "false",
    ALLOWED_ORIGINS: "https://kingnico1133.github.io"
  });
  assert.equal(response.status, 403);
});


test("cloud-save validation rejects unknown preferences and malformed achievements", () => {
  const stats = { highScore: 0, kills: 0, bosses: 0, wins: 0, deathless: 0, bestWave: 0, endlessBest: 0 };
  assert.throws(() => __test.validateCloudSave({
    stats,
    preferences: { shake: true, nums: true, fps: false, admin: true }
  }), /unsupported-preference/);
  assert.throws(() => __test.validateCloudSave({
    stats,
    achievements: ["valid_id", "../unexpected"]
  }), /invalid-achievements/);
  assert.throws(() => __test.validateCloudSave({
    stats,
    achievements: Array.from({ length: 301 }, (_, i) => "achievement_" + i)
  }), /invalid-achievements/);
});

test("cloud-save validation normalizes safe preferences and removes duplicate achievements", () => {
  const save = __test.validateCloudSave({
    stats: { highScore: 7, kills: 2, bosses: 0, wins: 0, deathless: 0, bestWave: 1, endlessBest: 0 },
    achievements: ["first_boss", "first_boss"],
    preferences: { shake: false, nums: true, fps: true, graphicsQuality: 3, autoGraphics: false, touchAimSensitivity: 2, muted: true }
  });
  assert.deepEqual(save.achievements, ["first_boss"]);
  assert.deepEqual(save.preferences, {
    shake: false, nums: true, fps: true, graphicsQuality: 3,
    autoGraphics: false, touchAimSensitivity: 2, muted: true
  });
});

test("allowed-origin preflight responds with explicit CORS permissions", async () => {
  const response = await worker.fetch(new Request("https://auth.example/api/auth/login", {
    method: "OPTIONS",
    headers: {
      Origin: "https://kingnico1133.github.io",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type,authorization"
    }
  }), { ALLOWED_ORIGINS: "https://kingnico1133.github.io" });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), "https://kingnico1133.github.io");
  assert.match(response.headers.get("access-control-allow-methods") || "", /POST/);
});

test("disallowed-origin preflight is rejected", async () => {
  const response = await worker.fetch(new Request("https://auth.example/api/auth/login", {
    method: "OPTIONS",
    headers: { Origin: "https://unapproved.example" }
  }), { ALLOWED_ORIGINS: "https://kingnico1133.github.io" });
  assert.equal(response.status, 403);
});

test("registration endpoint rejects non-JSON requests before processing credentials", async () => {
  const response = await worker.fetch(new Request("https://auth.example/api/auth/register", {
    method: "POST",
    headers: {
      Origin: "https://kingnico1133.github.io",
      "Content-Type": "text/plain"
    },
    body: "username=Pilot&password=not-a-json-body"
  }), {
    REGISTRATION_ENABLED: "true",
    ALLOWED_ORIGINS: "https://kingnico1133.github.io"
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "invalid-request");
});

test("oversized JSON requests are rejected", async () => {
  const response = await worker.fetch(new Request("https://auth.example/api/auth/register", {
    method: "POST",
    headers: {
      Origin: "https://kingnico1133.github.io",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ payload: "x".repeat(50 * 1024) })
  }), {
    REGISTRATION_ENABLED: "true",
    ALLOWED_ORIGINS: "https://kingnico1133.github.io"
  });
  assert.equal(response.status, 413);
  assert.equal((await response.json()).error, "request-too-large");
});

test("unsupported route and method combinations do not fall through to a write handler", async () => {
  const response = await worker.fetch(new Request("https://auth.example/api/auth/register", {
    method: "GET",
    headers: { Origin: "https://kingnico1133.github.io" }
  }), { ALLOWED_ORIGINS: "https://kingnico1133.github.io" });
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error, "not-found");
});


test("account deletion uses a fixed allowlist of legacy Firestore document paths", () => {
  assert.deepEqual(
    __test.legacyFirestoreDocumentPaths("hrr_0123456789abcdef0123456789abcdef", "pilot_01"),
    [
      "votes/hrr_0123456789abcdef0123456789abcdef",
      "users/hrr_0123456789abcdef0123456789abcdef/gameData/voidBreach",
      "users/hrr_0123456789abcdef0123456789abcdef",
      "usernames/pilot_01"
    ]
  );
  assert.throws(() => __test.legacyFirestoreDocumentPaths("bad/path", "pilot_01"), /invalid-account-identity/);
  assert.throws(() => __test.legacyFirestoreDocumentPaths("hrr_validuid", "bad/name"), /invalid-account-identity/);
});


test("account deletion signs a scoped service token and batches only legacy player records", async () => {
  const keyPair = await crypto.subtle.generateKey({
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: Uint8Array.of(1, 0, 1),
    hash: "SHA-256"
  }, true, ["sign", "verify"]);
  const privateDer = await crypto.subtle.exportKey("pkcs8", keyPair.privateKey);
  const privatePem = "-----BEGIN PRIVATE KEY-----\\n"
    + Buffer.from(privateDer).toString("base64")
    + "\\n-----END PRIVATE KEY-----";
  const projectId = "hrr-studios---void-breach";
  const env = {
    FIREBASE_PROJECT_ID: projectId,
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      project_id: projectId,
      client_email: "worker-test@example.iam.gserviceaccount.com",
      private_key: privatePem
    })
  };
  const previousFetch = globalThis.fetch;
  let commitRequest = null;
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target === "https://oauth2.googleapis.com/token") {
      assert.equal(options.method, "POST");
      const form = new URLSearchParams(options.body);
      assert.equal(form.get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");
      const jwt = form.get("assertion").split(".");
      assert.equal(jwt.length, 3);
      const claims = JSON.parse(Buffer.from(jwt[1], "base64url").toString("utf8"));
      assert.equal(claims.iss, "worker-test@example.iam.gserviceaccount.com");
      assert.equal(claims.scope, "https://www.googleapis.com/auth/datastore");
      assert.equal(claims.aud, "https://oauth2.googleapis.com/token");
      const valid = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        keyPair.publicKey,
        Buffer.from(jwt[2], "base64url"),
        new TextEncoder().encode(jwt[0] + "." + jwt[1])
      );
      assert.equal(valid, true);
      return new Response(JSON.stringify({ access_token: "staging-access-token" }), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    if (target.endsWith("/documents:commit")) {
      commitRequest = { url: target, options };
      return new Response(JSON.stringify({ writeResults: [] }), {
        status: 200, headers: { "Content-Type": "application/json" }
      });
    }
    throw new Error("Unexpected network request: " + target);
  };
  try {
    await __test.deleteLegacyFirestoreDocuments(env, {
      firebase_uid: "hrr_0123456789abcdef0123456789abcdef",
      username_normalized: "pilot_01"
    });
  } finally {
    globalThis.fetch = previousFetch;
  }
  assert.ok(commitRequest);
  assert.equal(commitRequest.options.method, "POST");
  assert.equal(commitRequest.options.headers.Authorization, "Bearer staging-access-token");
  const payload = JSON.parse(commitRequest.options.body);
  assert.equal(payload.writes.length, 4);
  const names = payload.writes.map(write => write.delete);
  assert.ok(names.some(name => name.endsWith("/votes/hrr_0123456789abcdef0123456789abcdef")));
  assert.ok(names.some(name => name.endsWith("/users/hrr_0123456789abcdef0123456789abcdef/gameData/voidBreach")));
  assert.ok(names.some(name => name.endsWith("/users/hrr_0123456789abcdef0123456789abcdef")));
  assert.ok(names.some(name => name.endsWith("/usernames/pilot_01")));
});
