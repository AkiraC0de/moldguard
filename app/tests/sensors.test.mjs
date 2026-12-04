// Pure-logic checks for the sensor device model. No React Native imports, so the
// loader only needs to mark app/src/lib/*.js as ESM (same pattern as auth-lib.test.mjs).
// Run with: node --test tests/sensors.test.mjs

import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

register("./support/loader.mjs", import.meta.url);

const {
  feedHealthPatch,
  mergeDemoDevices,
  normalizeReading,
  readingAttention,
  serializeAccountState,
  toDevicePatch,
  toPersistedDevice,
} = await import("../src/lib/sensors.js");

const reading = {
  device_id: "pod-1",
  timestamp: "2026-12-03T08:00:00.000Z",
  temperature_c: 24.2,
  humidity_pct: 71.5,
  tank_distance_mm: 400,
  tank_present: true,
  mold_risk_index: 58,
  mold_risk_level: "moderate",
  tank_level_pct: 80,
  tank_full: false,
  power_on: true,
  dehumidifying: true,
  fault_code: null,
  relay: { tec1: true, tec2: true, fan1: true, fan2: true },
  led: { green: true, blue: true, yellow: false, red: false },
  buzzer: false,
};

const normalized = normalizeReading(reading);
const durable = {
  id: "pod-1",
  name: "Bedroom Pod",
  room: "Bedroom",
  on: true,
  favorite: true,
  signal: 3,
  pairedDay: "2026-12-03",
  pairedHour: 9,
  readingsReadyAt: 1_800_000_000_000,
  dehumidifierMode: "Eco",
  highPowerUntil: 1_800_000_100_000,
  previousMode: "Balanced",
  alerts: { buzzer: true, tank: true },
};

test("toPersistedDevice keeps user-owned state and drops volatile readings", () => {
  const device = { ...durable, ...toDevicePatch(normalized), feedOffline: true, feedFailures: 3, feedError: "offline" };
  const persisted = toPersistedDevice(device);

  for (const key of ["on", "favorite", "name", "room", "dehumidifierMode", "highPowerUntil", "alerts", "pairedDay", "readingsReadyAt"]) {
    assert.deepEqual(persisted[key], durable[key], `${key} must survive a restart`);
  }
  for (const key of ["temperature", "humidity", "water", "risk", "riskPercent", "mode", "lastReadingAt", "faultCode", "tankFull", "feedOffline", "feedFailures", "feedError"]) {
    assert.equal(key in persisted, false, `${key} is a poll artifact and must not be persisted`);
  }
  assert.equal(device.on, true, "stripping must not mutate the live device object");
});

test("demo data appends only missing pods and preserves paired devices", () => {
  const paired = { id: "pod-user", name: "User Pod" };
  const demo = [
    { id: "demo-pod-living", name: "Living Room Pod" },
    { id: "demo-pod-bedroom", name: "Bedroom Pod" },
  ];

  const merged = mergeDemoDevices([paired], demo);
  assert.deepEqual(merged.map(device => device.id), ["pod-user", "demo-pod-living", "demo-pod-bedroom"]);
  assert.equal(merged[0], paired, "an existing device object must not be replaced");
  assert.equal(mergeDemoDevices(merged, demo), merged, "loading the same demo data twice must be a no-op");
  assert.deepEqual(mergeDemoDevices([], [demo[0], demo[0], demo[1]]).map(device => device.id), [
    "demo-pod-living", "demo-pod-bedroom",
  ], "duplicate demo entries must be deduped too");
  assert.equal(mergeDemoDevices([], demo).length, 2);
});

test("readingAttention separates waiting, missing, stale and offline feeds", () => {
  const now = Date.parse("2026-12-03T08:00:00.000Z");
  const staleAfterMs = 30000;
  const iso = offset => new Date(now - offset).toISOString();

  assert.deepEqual(readingAttention({ readingsReadyAt: now + 60000 }, now, staleAfterMs), {
    reason: "waiting", lastReadingAt: null,
  });
  assert.deepEqual(readingAttention({ readingsReadyAt: now + 60000, lastReadingAt: iso(1000) }, now, staleAfterMs), {
    reason: "waiting", lastReadingAt: null,
  }, "the readiness window wins while the card is still waiting");
  assert.deepEqual(readingAttention({}, now, staleAfterMs), { reason: "missing", lastReadingAt: null });
  assert.deepEqual(readingAttention({ readingsReadyAt: now - 1 }, now, staleAfterMs), {
    reason: "missing", lastReadingAt: null,
  });
  assert.equal(readingAttention({ lastReadingAt: iso(10000) }, now, staleAfterMs), null);
  assert.equal(readingAttention({ lastReadingAt: now - 10000 }, now, staleAfterMs), null);
  assert.deepEqual(readingAttention({ lastReadingAt: iso(31000) }, now, staleAfterMs), {
    reason: "stale", lastReadingAt: now - 31000,
  });
  assert.deepEqual(readingAttention({ lastReadingAt: iso(1000), feedOffline: true }, now, staleAfterMs), {
    reason: "offline", lastReadingAt: now - 1000,
  });
  assert.deepEqual(readingAttention(null, now, staleAfterMs), { reason: "missing", lastReadingAt: null });
});

test("serialized account state is stable while only readings change", () => {
  const first = { ...durable, ...toDevicePatch(normalized), feedOffline: false, feedFailures: 0, feedError: null };
  const second = {
    ...durable,
    ...toDevicePatch(normalizeReading({ ...reading, humidity_pct: 44, timestamp: "2026-12-03T08:00:06.000Z" })),
    feedOffline: true,
    feedFailures: 4,
    feedError: "network down",
  };
  const base = { profile: { name: "Hayley", mode: "online" }, tourSeen: true, guideStarted: false, firstPodId: "pod-1" };

  assert.equal(
    serializeAccountState({ ...base, devices: [first] }),
    serializeAccountState({ ...base, devices: [second] }),
    "a poll must not cause a storage write",
  );
  assert.notEqual(
    serializeAccountState({ ...base, devices: [{ ...second, on: false }] }),
    serializeAccountState({ ...base, devices: [second] }),
    "a local power toggle must be persisted",
  );
});

test("feedHealthPatch only calls a pod offline once its reading is stale", () => {
  assert.deepEqual(feedHealthPatch({ ok: true, failures: 0, stale: false, error: null }), {
    feedOffline: false, feedFailures: 0, feedError: null,
  });
  assert.deepEqual(feedHealthPatch({ ok: false, failures: 1, stale: false, error: "timeout" }), {
    feedOffline: false, feedFailures: 1, feedError: "timeout",
  });
  assert.deepEqual(feedHealthPatch({ ok: false, failures: 6, stale: true, error: "timeout" }), {
    feedOffline: true, feedFailures: 6, feedError: "timeout",
  });
  assert.equal(feedHealthPatch(null), null);
  assert.equal(feedHealthPatch("nope"), null);
});

test("a reading never overwrites the local power switch", () => {
  const patch = toDevicePatch(normalized);
  assert.equal("on" in patch, false);
  assert.equal("powerOn" in patch, false);
  const device = { ...durable, on: false };
  const merged = { ...device, ...patch };
  assert.equal(merged.on, false, "device power stays under local UI control");
  assert.equal(merged.mode, "Dehumidifying", "observed mode still follows the reading");
});
