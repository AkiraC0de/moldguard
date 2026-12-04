import assert from "node:assert/strict"
import { test } from "node:test"
import {
  FAULT_DURATION_MS,
  SIM_CYCLE_MS,
  TANK_FULL_PCT,
  generateReading,
  riskLevel,
  tankLevelPct,
} from "./sensorSimulator.js"

test("reading matches the sensor data contract", () => {
  const reading = generateReading("demo-pod-living", Date.parse("2026-12-03T08:00:00Z"))

  assert.equal(reading.device_id, "demo-pod-living")
  assert.equal(reading.timestamp, "2026-12-03T08:00:00.000Z")
  assert.equal(typeof reading.temperature_c, "number")
  assert.equal(typeof reading.humidity_pct, "number")
  assert.equal(typeof reading.tank_distance_mm, "number")
  assert.equal(typeof reading.tank_present, "boolean")
  assert.equal(typeof reading.mold_risk_index, "number")
  assert.ok(["low", "moderate", "high"].includes(reading.mold_risk_level))
  assert.equal(typeof reading.tank_level_pct, "number")
  assert.equal(typeof reading.tank_full, "boolean")
  assert.equal(typeof reading.power_on, "boolean")
  assert.equal(typeof reading.dehumidifying, "boolean")
  assert.ok(reading.fault_code === null || Number.isInteger(reading.fault_code))
  assert.deepEqual(Object.keys(reading.relay).sort(), ["fan1", "fan2", "tec1", "tec2"])
  assert.deepEqual(Object.keys(reading.led).sort(), ["blue", "green", "red", "yellow"])
  assert.equal(typeof reading.buzzer, "boolean")
})

test("values stay inside the documented ranges", () => {
  for (let i = 0; i < 50; i++) {
    const reading = generateReading(`pod-${i}`, Date.parse("2026-12-03T08:00:00Z") + i * 60_000)
    assert.ok(reading.temperature_c >= -40 && reading.temperature_c <= 125)
    assert.ok(reading.humidity_pct >= 0 && reading.humidity_pct <= 100)
    assert.ok(reading.tank_distance_mm >= 0 && reading.tank_distance_mm <= 2000)
    assert.ok(reading.mold_risk_index >= 0 && reading.mold_risk_index <= 100)
    assert.ok(reading.tank_level_pct >= 0 && reading.tank_level_pct <= 100)
  }
})

test("risk levels follow the documented thresholds", () => {
  assert.equal(riskLevel(0), "low")
  assert.equal(riskLevel(33), "low")
  assert.equal(riskLevel(34), "moderate")
  assert.equal(riskLevel(66), "moderate")
  assert.equal(riskLevel(67), "high")
  assert.equal(riskLevel(100), "high")
})

test("tank level is inverted from distance and clamped", () => {
  assert.equal(tankLevelPct(0), 100)
  assert.equal(tankLevelPct(2000), 0)
  assert.equal(tankLevelPct(500), 75)
  assert.equal(tankLevelPct(-100), 100)
  assert.equal(tankLevelPct(5000), 0)
})

test("readings are stable for the same device and time", () => {
  const at = Date.parse("2026-12-03T08:00:00Z")
  assert.deepEqual(generateReading("pod-a", at), generateReading("pod-a", at))
  assert.notDeepEqual(generateReading("pod-a", at), generateReading("pod-b", at))
})

const CYCLE_START = Date.parse("2026-12-03T00:00:00Z")

test("a full cycle exercises low, moderate and high mold risk", () => {
  const levels = new Set<string>()
  for (let device = 0; device < 4; device++) {
    for (let step = 0; step < 144; step++) {
      levels.add(generateReading(`cycle-pod-${device}`, CYCLE_START + step * 10 * 60_000).mold_risk_level)
    }
  }
  assert.deepEqual([...levels].sort(), ["high", "low", "moderate"])
})

test("risk level and tank level agree with their indices on every reading", () => {
  for (let step = 0; step < 240; step++) {
    const reading = generateReading("consistency-pod", CYCLE_START + step * 60_000)
    assert.equal(reading.mold_risk_level, riskLevel(reading.mold_risk_index))
    assert.equal(reading.tank_level_pct, tankLevelPct(reading.tank_distance_mm))
    assert.equal(reading.tank_full, reading.tank_level_pct >= TANK_FULL_PCT)
    assert.equal(reading.buzzer, reading.tank_full)
    assert.equal(reading.led.yellow, reading.tank_full)
    assert.ok(reading.temperature_c >= -40 && reading.temperature_c <= 125)
    assert.ok(reading.humidity_pct >= 0 && reading.humidity_pct <= 100)
    assert.ok(reading.tank_distance_mm >= 0 && reading.tank_distance_mm <= 2000)
    assert.ok(reading.mold_risk_index >= 0 && reading.mold_risk_index <= 100)
    assert.ok(reading.tank_level_pct >= 0 && reading.tank_level_pct <= 100)
  }
})

test("tank full is a temporary alarm window, not a permanent state", () => {
  const samples = Array.from({ length: 180 }, (_, step) =>
    generateReading("tank-pod", CYCLE_START + step * 60_000))
  const full = samples.filter(reading => reading.tank_full)
  const clean = samples.filter(reading => !reading.tank_full)

  assert.ok(full.length > 0, "the simulator never reaches tank_full")
  assert.ok(clean.length > 0, "the tank never empties")
  assert.ok(full.length < samples.length / 2, "tank_full should be a bounded window")
  for (const reading of full) {
    assert.ok(reading.tank_level_pct >= TANK_FULL_PCT)
    assert.equal(reading.buzzer, true)
  }
})

test("fault is transient and reported consistently", () => {
  const samples = Array.from({ length: (2 * SIM_CYCLE_MS) / 60_000 }, (_, step) =>
    generateReading("fault-pod", CYCLE_START + step * 60_000))
  const faulted = samples.filter(reading => reading.fault_code !== null)
  const clean = samples.filter(reading => reading.fault_code === null)

  assert.ok(faulted.length > 0, "the simulator never reports a fault")
  assert.ok(clean.length > 0, "the fault never clears")
  // Two cycles of 4h at one sample a minute can only catch a couple of 2 minute windows.
  assert.ok(faulted.length <= 8, `faults should stay short per cycle (saw ${faulted.length})`)

  const last = faulted.at(-1)!
  assert.ok(Number.isInteger(last.fault_code))
  assert.equal(last.fault_code !== null, true)

  for (const reading of faulted) {
    assert.equal(reading.led.red, true)
    assert.equal(reading.dehumidifying, false)
    assert.deepEqual(reading.relay, { tec1: false, tec2: false, fan1: false, fan2: false })
  }

  const recovered = generateReading("fault-pod", CYCLE_START + samples.indexOf(last) * 60_000 + FAULT_DURATION_MS)
  assert.equal(recovered.fault_code, null)
})

test("dehumidifying drives the relays and the blue LED", () => {
  for (let step = 0; step < 240; step++) {
    const reading = generateReading("relay-pod", CYCLE_START + step * 60_000)
    assert.equal(reading.dehumidifying, reading.humidity_pct >= 62 && reading.fault_code === null)
    assert.equal(reading.relay.tec1, reading.dehumidifying)
    assert.equal(reading.relay.tec2, reading.dehumidifying)
    assert.equal(reading.relay.fan1, reading.dehumidifying)
    assert.equal(reading.led.blue, reading.dehumidifying)
    assert.equal(reading.led.green, reading.fault_code === null && !reading.tank_full)
  }
})
