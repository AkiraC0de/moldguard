import { useEffect, useRef } from 'react';
import { apiGet } from '../lib/api';
import { normalizeReading } from '../lib/sensors';

// Polls the sensor contract for every device. Failures are silent: the last good reading stays.
export function useSensorFeed(devices, onReading, intervalMs = 6000) {
  const ids = devices.map(device => device.id).join(',');
  const handler = useRef(onReading);
  handler.current = onReading;

  useEffect(() => {
    if (!ids) return undefined;
    const list = ids.split(',');
    let active = true;

    const tick = async () => {
      for (const id of list) {
        try {
          const raw = await apiGet(`/api/devices/${encodeURIComponent(id)}/reading`);
          const reading = normalizeReading(raw);
          if (reading && active) handler.current(id, reading);
        } catch {
          // Offline or expired session: keep the last values, retry on the next tick.
        }
      }
    };

    tick();
    const timer = setInterval(tick, intervalMs);
    return () => { active = false; clearInterval(timer); };
  }, [ids, intervalMs]);
}
