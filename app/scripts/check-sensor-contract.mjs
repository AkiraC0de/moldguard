// Cross-boundary check: the simulator's payload must survive the app's normalizer
// without dropping fields, and must map onto the device model consistently.
// Run with: ../server/node_modules/.bin/tsx scripts/check-sensor-contract.mjs

import assert from 'node:assert/strict';
import { generateReading } from '../../server/src/services/sensorSimulator.ts';
import { normalizeReading, toDevicePatch } from '../src/lib/sensors.js';

const base = Date.parse('2026-12-03T00:00:00Z');
const devices = ['jessica', 'nads', 'demo-pod-living', 'demo-pod-bedroom'];
let samples = 0;

for (const id of devices) {
  for (let step = 0; step < 240; step++) {
    const raw = generateReading(id, base + step * 60_000);
    const reading = normalizeReading(raw);
    assert.ok(reading, `${id}: payload did not normalize`);
    assert.equal(reading.deviceId, id);
    assert.equal(reading.timestamp, raw.timestamp);
    for (const field of ['temperatureC', 'humidityPct', 'tankDistanceMm', 'moldRiskIndex', 'tankLevelPct']) {
      assert.notEqual(reading[field], null, `${id}: ${field} was dropped`);
    }
    assert.equal(reading.moldRiskLevel, raw.mold_risk_level);
    assert.equal(reading.tankFull, raw.tank_full);
    assert.equal(reading.tankPresent, raw.tank_present);
    assert.equal(reading.powerOn, raw.power_on);
    assert.equal(reading.dehumidifying, raw.dehumidifying);
    assert.equal(reading.faultCode, raw.fault_code);
    assert.equal(reading.buzzer, raw.buzzer);
    assert.deepEqual(reading.relay, raw.relay);
    assert.deepEqual(reading.led, raw.led);

    const patch = toDevicePatch(reading);
    assert.equal(patch.humidity, raw.humidity_pct);
    assert.equal(patch.water, raw.tank_level_pct);
    assert.equal(patch.riskPercent, raw.mold_risk_index);
    assert.equal(patch.risk, { low: 'Low', moderate: 'Medium', high: 'High' }[raw.mold_risk_level]);
    assert.equal(patch.tankFull, raw.tank_full);
    assert.equal(patch.faultCode, raw.fault_code);
    assert.equal(patch.buzzer, raw.buzzer);
    assert.equal(patch.lastReadingAt, raw.timestamp);
    assert.equal(patch.mode, raw.dehumidifying ? 'Dehumidifying' : 'Standby');
    samples += 1;
  }
}

// A pending pod is not polled: the app gates on readingsReadyAt, so a payload that
// normalizes is the only thing the UI ever receives.
console.log(`sensor contract checks passed (${samples} readings normalized)`);
