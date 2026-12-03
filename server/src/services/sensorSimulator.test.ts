import assert from "node:assert/strict"
import { test } from "node:test"
import { generateReading, riskLevel, tankLevelPct } from "./sensorSimulator.js"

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
