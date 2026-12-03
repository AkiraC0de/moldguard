# Sensor data contract

Source of truth: `moldguard_sensor_data_format.pdf` (backend team). This file records how the app consumes it.

## Endpoint

```
GET /api/devices/:deviceId/reading
Authorization: Bearer <access token>
```

Returns one reading as JSON. The current implementation is a deterministic simulator (`src/services/sensorSimulator.ts`) so the app can exercise the real fetch path before the hardware backend exists. Replacing it with a real source means implementing the same payload from the device backend; the app does not change.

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
| Power on | `power_on` | bool | | |
| Dehumidifying | `dehumidifying` | bool | | |
| Fault code | `fault_code` | int or null | | null = no fault |
| Relay | `relay` | object | | `tec1, tec2, fan1, fan2` |
| LED | `led` | object | | `green, blue, yellow, red` |
| Buzzer | `buzzer` | bool | | tank alarm |
| Device id | `device_id` | string | | |
| Timestamp | `timestamp` | ISO 8601 string | | |

## How the app uses it

- `app/src/lib/api.js` calls the endpoint with the stored access token.
- `app/src/hooks/useSensorFeed.js` polls every 6 seconds for every device on screen. Failures are silent; the last good reading stays.
- `app/src/lib/sensors.js` validates the payload and maps it onto the device model:
  - `humidity_pct` to `humidity`
  - `tank_level_pct` to `water`
  - `mold_risk_index` to `riskPercent`, `mold_risk_level` to `risk` (`Low` / `Medium` / `High`)
  - `temperature_c` to `temperature`
  - `tank_full`, `fault_code`, `relay`, `led`, `buzzer` surface on the device details screen and drive notifications
  - `dehumidifying` sets the mode (`Dehumidifying` when true, `Standby` otherwise)
- Out-of-range numbers are dropped field by field instead of failing the whole reading.

## Assumption to confirm

`tank_level_pct` is derived as `100 - distance / 2000 * 100` when the backend does not send it. If the tank depth differs, change `TANK_DEPTH_MM` in `app/src/lib/sensors.js` and the server simulator.

## Verifying

```bash
# server unit tests, includes the simulator contract
cd server && npm run test:sensors

# live payload
curl -s http://localhost:3001/api/devices/demo-pod/reading -H "Authorization: Bearer <token>"
```

The app screens read the values automatically: device cards show temperature and mode, device details show temperature, tank level, tank-full and fault, notifications derive tank-full, fault and high-risk alerts from the same readings.
