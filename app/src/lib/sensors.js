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

// Values produced by a poll. They are useful while the app is open but must not be
// written to storage: the next poll replaces them, and a persisted copy could be
// shown as if it were live after a restart.
export const VOLATILE_DEVICE_KEYS = [
  'temperature', 'humidity', 'water', 'riskPercent', 'risk',
  'tankFull', 'tankPresent', 'faultCode', 'relay', 'led', 'buzzer',
  'mode', 'lastReadingAt',
  'feedOffline', 'feedFailures', 'feedError',
];

// The durable half of a device: pairing identity, local controls and settings.
// Volatile readings and feed health are intentionally dropped.
export function toPersistedDevice(device) {
  if (!device || typeof device !== 'object') return device;
  const persisted = { ...device };
  for (const key of VOLATILE_DEVICE_KEYS) delete persisted[key];
  return persisted;
}

// Adds demo pods without replacing the user's paired devices. Loading demo data
// again is idempotent: an id that already exists keeps the device the user owns.
export function mergeDemoDevices(current = [], demoDevices = []) {
  const ids = new Set(current.map(device => device.id));
  const additions = [];
  for (const device of demoDevices) {
    if (ids.has(device.id)) continue;
    ids.add(device.id);
    additions.push(device);
  }
  return additions.length ? [...current, ...additions] : current;
}

// Stable serialization used to decide whether anything user-owned changed. Polling
// only changes volatile fields, so the string stays identical and no write happens.
export function serializeAccountState({ devices = [], profile, tourSeen, guideStarted, firstPodId }) {
  return JSON.stringify({
    devices: devices.map(toPersistedDevice),
    profile,
    tourSeen,
    guideStarted,
    firstPodId,
  });
}

// Maps a useSensorFeed health entry onto transient device state. A failed poll while
// the last reading is still fresh is not "offline"; the timestamp-based Live/Stale
// indicator stays authoritative until the reading actually ages out.
export function feedHealthPatch(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const ok = entry.ok === true;
  const failures = Number.isInteger(entry.failures) && entry.failures > 0 ? entry.failures : 0;
  return {
    feedOffline: !ok && entry.stale === true,
    feedFailures: ok ? 0 : failures,
    feedError: !ok && typeof entry.error === 'string' ? entry.error : null,
  };
}

// Why a device's readings cannot be treated as current, or null when they can.
// `waiting` is the pairing window; `missing` means the pod never reported; `stale`
// and `offline` mean the last reading must not be shown as live. Notifications use
// this to add an explicit waiting/no-data entry instead of claiming all is well.
export function readingAttention(device, now, staleAfterMs) {
  const readyAt = Number.isFinite(device?.readingsReadyAt) ? device.readingsReadyAt : null;
  if (readyAt !== null && readyAt > now) return { reason: 'waiting', lastReadingAt: null };
  const lastReadingAt = typeof device?.lastReadingAt === 'number'
    ? device.lastReadingAt
    : Date.parse(device?.lastReadingAt ?? '');
  if (!Number.isFinite(lastReadingAt)) return { reason: 'missing', lastReadingAt: null };
  if (device.feedOffline === true) return { reason: 'offline', lastReadingAt };
  if (now - lastReadingAt > staleAfterMs) return { reason: 'stale', lastReadingAt };
  return null;
}

// Only defined fields are returned so a spread never erases local state.
// power_on is deliberately not mapped: the local switch is the UI authority until a
// real device-command API exists.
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
  patch.faultCode = reading.faultCode;
  if (reading.relay) patch.relay = reading.relay;
  if (reading.led) patch.led = reading.led;
  if (reading.buzzer !== null) patch.buzzer = reading.buzzer;
  if (reading.dehumidifying !== null) patch.mode = reading.dehumidifying ? 'Dehumidifying' : 'Standby';
  patch.lastReadingAt = reading.timestamp;
  return patch;
}
