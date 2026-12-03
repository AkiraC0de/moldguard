// Adapter for moldguard_sensor_data_format.pdf. One place that knows the wire format.
export const TANK_DEPTH_MM = 2000;

const RISK_LABELS = { low: 'Low', moderate: 'Medium', high: 'High' };

export function riskLevelFromIndex(index) {
  if (!Number.isFinite(index)) return null;
  if (index <= 33) return 'low';
  if (index <= 66) return 'moderate';
  return 'high';
}

export function tankLevelFromDistance(distanceMm, depthMm = TANK_DEPTH_MM) {
  if (!Number.isFinite(distanceMm)) return null;
  return Math.max(0, Math.min(100, Math.round(100 - (distanceMm / depthMm) * 100)));
}

const finiteOrNull = (value, min, max) => (
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null
);

export function normalizeReading(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const deviceId = typeof raw.device_id === 'string' ? raw.device_id.trim() : '';
  const timestamp = typeof raw.timestamp === 'string' ? raw.timestamp : '';
  if (!deviceId || !timestamp || Number.isNaN(Date.parse(timestamp))) return null;

  const humidityPct = finiteOrNull(raw.humidity_pct, 0, 100);
  const tankDistanceMm = finiteOrNull(raw.tank_distance_mm, 0, TANK_DEPTH_MM);
  const riskIndex = finiteOrNull(raw.mold_risk_index, 0, 100);

  return {
    deviceId,
    timestamp,
    temperatureC: finiteOrNull(raw.temperature_c, -40, 125),
    humidityPct,
    tankDistanceMm,
    tankPresent: typeof raw.tank_present === 'boolean' ? raw.tank_present : null,
    moldRiskIndex: riskIndex,
    moldRiskLevel: ['low', 'moderate', 'high'].includes(raw.mold_risk_level) ? raw.mold_risk_level : riskLevelFromIndex(riskIndex),
    tankLevelPct: finiteOrNull(raw.tank_level_pct, 0, 100) ?? tankLevelFromDistance(tankDistanceMm),
    tankFull: typeof raw.tank_full === 'boolean' ? raw.tank_full : null,
    powerOn: typeof raw.power_on === 'boolean' ? raw.power_on : null,
    dehumidifying: typeof raw.dehumidifying === 'boolean' ? raw.dehumidifying : null,
    faultCode: Number.isInteger(raw.fault_code) ? raw.fault_code : null,
    relay: raw.relay && typeof raw.relay === 'object' ? raw.relay : null,
    led: raw.led && typeof raw.led === 'object' ? raw.led : null,
    buzzer: typeof raw.buzzer === 'boolean' ? raw.buzzer : null,
  };
}

// Only defined fields are returned so a spread never erases local state.
export function toDevicePatch(reading) {
  if (!reading) return null;
  const patch = {};
  if (reading.temperatureC !== null) patch.temperature = reading.temperatureC;
  if (reading.humidityPct !== null) patch.humidity = reading.humidityPct;
  if (reading.tankLevelPct !== null) patch.water = reading.tankLevelPct;
  if (reading.moldRiskIndex !== null) patch.riskPercent = reading.moldRiskIndex;
  if (reading.moldRiskLevel) patch.risk = RISK_LABELS[reading.moldRiskLevel] ?? 'Low';
  if (reading.tankFull !== null) patch.tankFull = reading.tankFull;
  if (reading.tankPresent !== null) patch.tankPresent = reading.tankPresent;
  if (reading.faultCode !== null) patch.faultCode = reading.faultCode;
  if (reading.relay) patch.relay = reading.relay;
  if (reading.led) patch.led = reading.led;
  if (reading.buzzer !== null) patch.buzzer = reading.buzzer;
  if (reading.dehumidifying !== null) patch.mode = reading.dehumidifying ? 'Dehumidifying' : 'Standby';
  patch.lastReadingAt = reading.timestamp;
  return patch;
}
