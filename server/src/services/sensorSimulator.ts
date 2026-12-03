// Fake sensor source that speaks the exact payload in moldguard_sensor_data_format.pdf.
// Deterministic per device id, varies with time, so the app can poll it like real hardware.

const TANK_DEPTH_MM = 2000;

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
  const phase = (now / 60000) % 60; // slow drift over an hour
  const wave = Math.sin((phase / 60) * Math.PI * 2 + (seed % 7));
  const jitter = (Math.sin(now / 9000 + seed) + 1) / 2;

  const temperature = clamp(24 + wave * 3 + jitter * 1.5 + (seed % 5) / 3, -40, 125);
  const humidity = clamp(58 + wave * 12 + jitter * 6 + (seed % 11), 0, 100);
  const tankDistance = clamp(600 + ((seed % 400) - 200) + jitter * 120, 0, 2000);

  const riskIndex = Math.round(clamp((humidity - 50) * 1.6 + (temperature - 20) * 0.8 + 10, 0, 100));
  const level = riskLevel(riskIndex);
  const tankLevel = tankLevelPct(tankDistance);
  const tankPresent = true;
  const tankFull = tankLevel >= 92;
  const dehumidifying = humidity >= 62;
  const fault = (seed % 97 === 0) ? 12 : null;
  const powerOn = true;

  return {
    device_id: deviceId,
    timestamp: new Date(now).toISOString(),
    temperature_c: round(temperature),
    humidity_pct: round(humidity),
    tank_distance_mm: Math.round(tankDistance),
    tank_present: tankPresent,
    mold_risk_index: riskIndex,
    mold_risk_level: level,
    tank_level_pct: tankLevel,
    tank_full: tankFull,
    power_on: powerOn,
    dehumidifying,
    fault_code: fault,
    relay: { tec1: dehumidifying, tec2: dehumidifying, fan1: dehumidifying, fan2: powerOn },
    led: { green: fault === null && !tankFull, blue: dehumidifying, yellow: tankFull, red: fault !== null },
    buzzer: tankFull,
  };
}
