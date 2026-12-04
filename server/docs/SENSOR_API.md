# Sensor data contract

Source of truth: `moldguard_sensor_data_format.pdf` (backend team). This file records what the
server actually implements and how the app consumes it.

## Endpoint

```
GET /api/devices/:deviceId/reading
Authorization: Bearer <access token>
```

Returns one reading as JSON with `Cache-Control: no-store`. The route requires a valid bearer
token; an unauthenticated request returns `401`. A missing/blank device id or one longer than 64
characters returns `400`.

The current source is the deterministic simulator in `src/services/sensorSimulator.ts`. It produces
the exact payload below so the app exercises the real fetch path before a hardware backend exists.
Replacing it with a real source means implementing the same payload; the route and the app stay
unchanged. There is no device-command endpoint: the simulator always reports `power_on: true`.

## Payload

| Data | Field | Type | Unit | Range |
| --- | --- | --- | --- | --- |
| Temperature | `temperature_c` | float | °C | -40 to 125 |
| Humidity | `humidity_pct` | float | % RH | 0 to 100 |
| Tank distance | `tank_distance_mm` | int | mm | 0 to 2000 |
| Tank present | `tank_present` | bool | | |
| Mold risk index | `mold_risk_index` | int | | 0 to 100 |
| Mold risk level | `mold_risk_level` | string | | `low` 0-33, `moderate` 34-66, `high` 67-100 |
| Tank level | `tank_level_pct` | int | % | 0 to 100 |
| Tank full | `tank_full` | bool | | |
| Power on | `power_on` | bool | | observed device state, not a command |
| Dehumidifying | `dehumidifying` | bool | | |
| Fault code | `fault_code` | int or null | | null = no fault |
| Relay | `relay` | object | | `tec1, tec2, fan1, fan2` |
| LED | `led` | object | | `green, blue, yellow, red` |
| Buzzer | `buzzer` | bool | | tank alarm |
| Device id | `device_id` | string | | |
| Timestamp | `timestamp` | ISO 8601 string | | |

## What the app shows

The mobile app labels simulator-backed values and local-only state so none of it reads as physical
hardware behavior:

- Sensor metrics and the relay, LED, and buzzer states come from the simulator payload. The app
  shows them as sample/preview readings, not as live SHT41, VL53L0X, SSR, or Wi-Fi measurements.
- Power, dehumidifier mode, automation rules, thresholds, buzzer/LED preferences, connection mode,
  and notification preferences are stored on the phone only. There is no device-command endpoint,
  so these controls never change physical hardware.
- Push notification delivery, Bluetooth scanning, live Wi-Fi signal, and synced multi-hour history
  are not implemented. Analytics surfaces mark sample fixtures and single-reading views explicitly.

Field names, units, ranges, and risk thresholds in this document are unchanged.

## Polling, readiness and liveness

- `app/src/hooks/useSensorFeed.js` polls every 6 seconds for every device on screen. Only one poll
  cycle runs at a time, so a slow response cannot stack requests behind the interval.
- A newly paired pod is not polled before `readingsReadyAt` (set to 10 minutes after pairing by the
  pairing flow). Until then the card shows `Waiting`; `nextPollDelay()` wakes the feed at the exact
  readiness time instead of polling in the meantime. Demo pods loaded through `Load demo data` are
  ready immediately.
- Polling pauses while the app is in the background and resumes on return. Requests time out after
  10 seconds.
- A failed poll never discards the last good reading. `onHealth(deviceId, entry)` reports
  `{ ok, lastSuccessAt, lastAttemptAt, failures, stale, error }` to `MainTabs`, which stores the
  transient `feedOffline`, `feedFailures` and `feedError` fields on the device. A failure is only
  `feedOffline` when the last good reading is older than `STALE_AFTER_MS` (30 seconds); a transient
  failure beside a fresh reading is not mislabelled.
- The visible feed label is derived from `lastReadingAt`, never from the power switch:
  `Simulated` (fresh simulator reading), `Stale` (older than 30 seconds, last known values still shown)
  or `No data` (never reported). This is the honest indicator; there is no separate "reconnecting"
  animation.
- `power_on` is read from the payload but deliberately not mapped onto the device's local `on`
  switch. The local switch remains the UI authority until a real device-command API exists, so a
  simulator reading cannot flip a user's power choice.

## How the app maps the payload

- `app/src/lib/api.js` calls the endpoint with the stored access token and refreshes an expired
  session once on `401`.
- `app/src/lib/sensors.js` validates the payload and maps it onto the device model:
  - `humidity_pct` to `humidity`
  - `tank_level_pct` to `water`
  - `mold_risk_index` to `riskPercent`, `mold_risk_level` to `risk` (`Low` / `Medium` / `High`)
  - `temperature_c` to `temperature`
  - `tank_full`, `fault_code`, `relay`, `led`, `buzzer` surface on the device details screen and
    drive notifications
  - `dehumidifying` sets the observed `mode` (`Dehumidifying` when true, `Standby` otherwise)
  - `timestamp` sets `lastReadingAt`, which drives the Simulated/Stale/No data label
- Out-of-range numbers are dropped field by field instead of failing the whole reading.
- Only user-owned state is persisted to AsyncStorage: pairing identity, `on`, favorites, names,
  rooms, alerts, `dehumidifierMode`, `highPowerUntil`, profile and tour flags. Volatile readings and
  feed health are stripped by `toPersistedDevice()`; the serialized snapshot only changes when
  user-owned state changes, so a poll does not write storage every 6 seconds.

## Rate limits

- Authentication routes keep the general per-IP limit of 300 requests per 15 minutes.
- The sensor reading route has its own per-user budget of 2400 requests per 15 minutes, counted
  after authentication. Three pods polling every 6 seconds use 450 requests per window, so normal
  polling never drains the auth bucket. Exceeding the budget returns `429`
  `{"error":"Too many sensor requests"}`; the app keeps the last reading and retries on the next
  cycle.

## Assumption to confirm

`tank_level_pct` is derived as `100 - distance / 2000 * 100` when the backend does not send it. If
the tank depth differs, change `TANK_DEPTH_MM` in `app/src/lib/sensors.js` and the server simulator.

## Verifying

```bash
# server unit tests (simulator contract)
cd server && npm run test:sensors

# rate-limiter unit tests
cd server && npx tsx --test src/lib/rateLimiter.test.ts

# app helpers, including persistence and feed-health logic
cd app && node --test tests/sensors.test.mjs
cd app && node scripts/check-sensor-helpers.mjs

# cross-boundary payload check (uses server tsx)
cd app && ../server/node_modules/.bin/tsx scripts/check-sensor-contract.mjs

# live payload
curl -s http://localhost:3001/api/devices/demo-pod/reading -H "Authorization: Bearer <token>"
```

The app screens read the values automatically: device cards show temperature, mode and the
Simulated/Stale/No data feed state; device details show temperature, tank level, tank-full and
fault; notifications derive tank-full, fault and high-risk alerts from the same readings.
