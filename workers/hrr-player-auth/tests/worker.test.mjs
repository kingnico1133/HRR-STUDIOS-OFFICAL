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
