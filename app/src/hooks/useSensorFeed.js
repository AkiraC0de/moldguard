import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { apiGet } from '../lib/api';
import { normalizeReading } from '../lib/sensors';

// A pod whose last good reading is older than this is reported as stale.
export const STALE_AFTER_MS = 30000;

// A request that never settles must not freeze the feed forever.
const READ_TIMEOUT_MS = 10000;

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Sensor request timed out')), timeoutMs);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); },
    );
  });
}

// A pod may only be polled after the readingsReadyAt time the pairing flow promised.
export function pollAllowed(device, now = Date.now()) {
  const readyAt = Number.isFinite(device?.readingsReadyAt) ? device.readingsReadyAt : 0;
  return readyAt <= now;
}

// Delay until the next poll: wake for the first pod that becomes ready, otherwise
// keep the normal interval. While every pod is still collecting, wait for the earliest.
export function nextPollDelay(devices, intervalMs = 6000, now = Date.now()) {
  const pending = devices
    .filter(device => !pollAllowed(device, now))
    .map(device => device.readingsReadyAt)
    .sort((a, b) => a - b);
  if (!pending.length) return intervalMs;
  const wait = Math.max(0, pending[0] - now);
  return devices.length > pending.length ? Math.min(intervalMs, wait) : wait;
}

// Polls the sensor contract for every device.
// - A device is never polled before the readingsReadyAt time the pairing flow promised.
// - One poll cycle at a time, so a slow request cannot stack up behind the interval.
// - Polling pauses while the app is in the background and stops cleanly on unmount.
// - A failed poll keeps the last good reading and is reported through onHealth.
//
// onHealth(deviceId, entry) receives:
//   { deviceId, ok, lastSuccessAt, lastAttemptAt, failures, stale, error }
// lastSuccessAt stays at the previous success across failures, so consumers can show
// "last updated" and a stale state without discarding the last good reading.
export function useSensorFeed(devices, onReading, intervalMs = 6000, onHealth) {
  const ids = devices.map(device => device.id).join(',');
  const devicesRef = useRef(devices);
  devicesRef.current = devices;
  const handler = useRef(onReading);
  handler.current = onReading;
  const healthHandler = useRef(onHealth);
  healthHandler.current = onHealth;

  useEffect(() => {
    if (!ids) return undefined;
    let stopped = false;
    let paused = AppState.currentState === 'background';
    let inFlight = false;
    let timer = null;
    const health = new Map();

    const report = (deviceId, entry) => {
      health.set(deviceId, entry);
      if (healthHandler.current) healthHandler.current(deviceId, entry);
    };

    const schedule = delay => {
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(tick, Math.max(0, delay));
    };

    // Wake when the first pending pod is allowed to report, otherwise on the normal interval.
    const nextDelay = () => nextPollDelay(devicesRef.current, intervalMs);

    async function tick() {
      if (stopped || paused || inFlight) return;
      inFlight = true;
      try {
        for (const device of devicesRef.current) {
          if (stopped || paused) return;
          if (!pollAllowed(device)) continue;
          const attemptedAt = Date.now();
          try {
            const raw = await withTimeout(apiGet(`/api/devices/${encodeURIComponent(device.id)}/reading`), READ_TIMEOUT_MS);
            const reading = normalizeReading(raw);
            if (!reading) throw new Error('Unreadable sensor reading');
            if (stopped || paused) return;
            const lastSuccessAt = Date.now();
            handler.current(device.id, reading);
            report(device.id, { deviceId: device.id, ok: true, lastSuccessAt, lastAttemptAt: attemptedAt, failures: 0, stale: false, error: null });
          } catch (error) {
            if (stopped) return;
            const previous = health.get(device.id);
            const lastSuccessAt = previous?.lastSuccessAt ?? null;
            report(device.id, {
              deviceId: device.id,
              ok: false,
              lastSuccessAt,
              lastAttemptAt: attemptedAt,
              failures: (previous?.failures ?? 0) + 1,
              stale: lastSuccessAt === null || attemptedAt - lastSuccessAt > STALE_AFTER_MS,
              error: error instanceof Error ? error.message : 'Reading failed',
            });
          }
        }
      } finally {
        inFlight = false;
        if (!stopped && !paused) schedule(nextDelay());
      }
    }

    const subscription = AppState.addEventListener('change', state => {
      const next = state === 'background';
      if (next === paused) return;
      paused = next;
      if (paused) {
        clearTimeout(timer);
        return;
      }
      tick();
    });

    tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [ids, intervalMs]);
}
