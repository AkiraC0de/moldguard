// Dependency-free checks for the pure helpers behind the sensor UI.
// Run with: node scripts/check-sensor-helpers.mjs
// The helpers live inside screen/component modules that import React Native, so this
// harness extracts their source and evaluates only the function bodies.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = file => readFileSync(join(root, file), 'utf8');

function extractFunction(source, name) {
  const marker = `export function ${name}(`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Could not find ${name}()`);
  const bodyStart = source.indexOf('{', source.indexOf(')', start));
  if (bodyStart < 0) throw new Error(`Could not find the body of ${name}()`);
  let depth = 0;
  for (let index = bodyStart; index < source.length; index++) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1).replace(/^export /, '');
    }
  }
  throw new Error(`Unbalanced braces in ${name}()`);
}

async function load(body, exportNames, prelude = '') {
  const code = `${prelude}\n${body}\nexport { ${exportNames.join(', ')} };`;
  return import(`data:text/javascript,${encodeURIComponent(code)}`);
}

const staleAfterMs = Number(read('src/hooks/useSensorFeed.js').match(/export const STALE_AFTER_MS = (\d+);/)?.[1]);
assert.ok(Number.isFinite(staleAfterMs), 'STALE_AFTER_MS should be exported from useSensorFeed');

const hook = read('src/hooks/useSensorFeed.js');
const { pollAllowed, nextPollDelay } = await load(
  `${extractFunction(hook, 'pollAllowed')}\n${extractFunction(hook, 'nextPollDelay')}`,
  ['pollAllowed', 'nextPollDelay'],
);

const details = read('src/screens/sensorDetails.js');
const { dewPointC } = await load(extractFunction(details, 'dewPointC'), ['dewPointC']);

const card = read('src/components/dashboard/deviceCard.js');
const { feedStatus } = await load(extractFunction(card, 'feedStatus'), ['feedStatus'], `const STALE_AFTER_MS = ${staleAfterMs};`);

const notifications = read('src/screens/notifications.js');
const { readingTimeLabel } = await load(extractFunction(notifications, 'readingTimeLabel'), ['readingTimeLabel']);

const close = (actual, expected, label, tolerance = 0.1) => {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected ~${expected}, got ${actual}`);
  console.log(`ok   ${label} (${actual.toFixed(2)})`);
};

// Magnus–Tetens reference values.
close(dewPointC(25, 50), 13.8, 'dew point 25C/50%');
close(dewPointC(20, 60), 12.0, 'dew point 20C/60%');
close(dewPointC(25, 100), 25, 'dew point at saturation equals air temperature', 0.05);
close(dewPointC(30, 80), 26.1, 'dew point 30C/80%');
assert.equal(dewPointC(25, 0), null);
assert.equal(dewPointC(null, 50), null);
assert.equal(dewPointC(25, Number.NaN), null);
assert.ok(dewPointC(28, 150) <= 28 + 0.01, 'humidity above 100 is clamped, not amplified');
console.log('ok   dew point guards missing and non-positive humidity');

const now = Date.parse('2026-12-03T08:00:00Z');

assert.equal(pollAllowed({}, now), true);
assert.equal(pollAllowed({ readingsReadyAt: now - 1 }, now), true);
assert.equal(pollAllowed({ readingsReadyAt: now + 1 }, now), false);
assert.equal(nextPollDelay([{ readingsReadyAt: now + 120_000 }], 6000, now), 120_000);
assert.equal(nextPollDelay([{ readingsReadyAt: now + 2_000 }], 6000, now), 2_000);
assert.equal(nextPollDelay([{}, { readingsReadyAt: now + 120_000 }], 6000, now), 6000);
assert.equal(nextPollDelay([{}, {}], 6000, now), 6000);
console.log('ok   polling waits for readingsReadyAt and wakes on time');

assert.deepEqual(feedStatus({}, now), { label: 'No data', color: '#6B7C8C' });
assert.equal(feedStatus({ lastReadingAt: new Date(now - 5_000).toISOString() }, now).label, 'Simulated');
assert.equal(feedStatus({ lastReadingAt: new Date(now - staleAfterMs).toISOString() }, now).label, 'Simulated');
assert.equal(feedStatus({ lastReadingAt: new Date(now - staleAfterMs - 1_000).toISOString() }, now).label, 'Stale');
assert.equal(feedStatus({ lastReadingAt: 'not-a-date' }, now).label, 'No data');
console.log('ok   feed status separates simulated, stale and unknown');

assert.equal(readingTimeLabel(new Date(now - 12_000).toISOString(), now), '12 s ago');
assert.equal(readingTimeLabel(new Date(now - 5 * 60_000).toISOString(), now), '5 min ago');
assert.equal(readingTimeLabel(new Date(now - 2 * 3_600_000).toISOString(), now), '2 h ago');
assert.equal(readingTimeLabel(undefined, now), 'Time unknown');
assert.equal(readingTimeLabel(new Date(now + 5_000).toISOString(), now), 'Now');
console.log('ok   notification times derive from reading timestamps');

console.log('sensor helper checks passed');
