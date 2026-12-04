// Fake sensor source that speaks the exact payload in moldguard_sensor_data_format.pdf.
// Deterministic per device id and time, but shaped like a real pod: a slow room cycle
// moves humidity, temperature and mold risk through the low/moderate/high bands, the
// tank fills and alarms for a bounded window, and a short fault appears once per cycle.
// Replacing this file with a hardware-backed provider keeps the route and the app intact.

const TANK_DEPTH_MM = 2000;
const TAU = Math.PI * 2;

// Demo-speed cycles: long enough to look like a room, short enough to exercise every
// state during a session. Keep these exported so tests can scan a full cycle.
export const SIM_CYCLE_MS = 4 * 60 * 60 * 1000;
export const TANK_CYCLE_MS = 3 * 60 * 60 * 1000;
export const FAULT_DURATION_MS = 2 * 60 * 1000;
export const TANK_FULL_PCT = 92;
export const FAULT_CODES = [12, 21, 34] as const;

export interface SensorReading {
  device_id: string;
  timestamp: string;
  temperature_c: number;
  humidity_pct: number;
  tank_distance_mm: number;
  tank_present: boolean;
  mold_risk_index: number;
  mold_risk_level: "low" | "moderate" | "high";
  tank_level_pct: number;
  tank_full: boolean;
  power_on: boolean;
  dehumidifying: boolean;
  fault_code: number | null;
  relay: { tec1: boolean; tec2: boolean; fan1: boolean; fan2: boolean };
  led: { green: boolean; blue: boolean; yellow: boolean; red: boolean };
  buzzer: boolean;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const round = (value: number, digits = 1) => Number(value.toFixed(digits));

export function riskLevel(index: number): SensorReading["mold_risk_level"] {
  if (index <= 33) return "low";
  if (index <= 66) return "moderate";
  return "high";
}

export function tankLevelPct(distanceMm: number, depthMm = TANK_DEPTH_MM): number {
  return Math.round(clamp(100 - (distanceMm / depthMm) * 100, 0, 100));
}

export function generateReading(deviceId: string, now = Date.now()): SensorReading {
  const seed = hash(deviceId);
  const devicePhase = ((seed % 997) / 997) * TAU;
  const cyclePosition = now % SIM_CYCLE_MS;

  // Slow room cycle (~4h) plus a 15 minute ripple so consecutive polls still move.
  const slow = (cyclePosition / SIM_CYCLE_MS) * TAU + devicePhase;
  const ripple = Math.sin(((now % 900_000) / 900_000) * TAU + (seed % 131));

  const temperature = round(clamp(22.5 + Math.sin(slow) * 3.4 + ripple * 0.6 + (seed % 5) * 0.25, -40, 125));
  const humidity = round(clamp(64 + Math.sin(slow - 1.15) * 23 + ripple * 3 + (seed % 7), 0, 100));

  // Derive the published risk and actuator state from the published values so the
  // payload cannot contradict itself (for example 62.0% RH shown as not dehumidifying).
  const riskIndex = Math.round(clamp((humidity - 50) * 1.6 + (temperature - 20) * 0.8 + 10, 0, 100));

  // Condensate fills the tank through its cycle, reads full near the end, then resets
  // as if the tank was emptied. Level and distance are derived from the same value so
  // the payload stays internally consistent.
  const tankCycle = (now + seed * 7919) % TANK_CYCLE_MS;
  const targetLevel = 6 + (tankCycle / TANK_CYCLE_MS) * 94;
  const tankDistance = clamp(Math.round(((100 - targetLevel) / 100) * TANK_DEPTH_MM), 0, TANK_DEPTH_MM);
  const tankLevel = tankLevelPct(tankDistance);
  const tankFull = tankLevel >= TANK_FULL_PCT;

  // One short fault window per environmental cycle, at a device-specific offset, so a
  // fault is always transient and different pods fail at different times.
  const faultStart = seed % (SIM_CYCLE_MS - FAULT_DURATION_MS);
  const faulted = cyclePosition >= faultStart && cyclePosition < faultStart + FAULT_DURATION_MS;
  const fault = faulted ? FAULT_CODES[seed % FAULT_CODES.length] : null;

  const powerOn = true;
  const dehumidifying = powerOn && !faulted && humidity >= 62;

  return {
    device_id: deviceId,
    timestamp: new Date(now).toISOString(),
    temperature_c: temperature,
    humidity_pct: humidity,
    tank_distance_mm: tankDistance,
    tank_present: true,
    mold_risk_index: riskIndex,
    mold_risk_level: riskLevel(riskIndex),
    tank_level_pct: tankLevel,
    tank_full: tankFull,
    power_on: powerOn,
    dehumidifying,
    fault_code: fault,
    relay: { tec1: dehumidifying, tec2: dehumidifying, fan1: dehumidifying, fan2: powerOn && !faulted },
    led: { green: !faulted && !tankFull, blue: dehumidifying, yellow: tankFull, red: faulted },
    buzzer: tankFull,
  };
}
