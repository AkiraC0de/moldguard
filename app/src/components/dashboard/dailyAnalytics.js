import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Icon, Label, ink } from './ui';
import { useThemeStyles } from './theme';
import { sharedStyles as baseSharedStyles } from './sharedStyles';
import SwipeableSheet from './swipeableSheet';

export const sampleDay = '2026-11-18';
export const sampleWeek = '2026-11-16';
export const sampleMonth = '2026-11-01';
const monthWeeks = ['W1', 'W2', 'W3', 'W4'];
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const muted = '#61778F';
const modeColors = ['#2D9164', '#328FB9', '#C7444D'];
const modes = ['Eco', 'Balanced', 'High Power'];
const hours = ['12 AM', '4 AM', '8 AM', '12 PM', '4 PM', '8 PM'];

const samples = {
  jessica: {
    risk: [15, 18, 24, 48, 36, null], spikes: 2, zone: 1, peak: '1 PM',
    sessions: [[8.5, 9.5], [13, 14.4]], auto: 2, manual: 0.4, clears: ['9:35 AM', '2:20 PM'],
    baseline: 1.8, energy: [[.04, 0, 0], [.06, 0, 0], [.07, .03, 0], [.06, .04, .08], [0, 0, .12], null],
  },
  nads: {
    risk: [22, 26, 35, 54, 42, null], spikes: 3, zone: 2, peak: '2 PM',
    sessions: [[9, 10.5], [13, 15]], auto: 3, manual: .5, clears: ['11:10 AM'],
    baseline: 1, energy: [[.02, 0, 0], [0, .04, 0], [.05, 0, 0], [0, .12, 0], [.07, 0, 0], null],
  },
};

const weeklySamples = {
  jessica: {
    zone: 0, risk: [72, 81, 78, 92, 85, 89, 77], spikes: 2,
    runtime: [1.5, 2, 3.5, 2.5, 1.5, 2, 1.5], auto: 11, manual: 3.5,
    clears: [0, 1, 0, 1, 0, 1, 0], baseline: 9,
    energy: [[.5, 0, 0], [0, .4, 0], [0, 0, .25], [0, 0, .3], [.2, .15, .05], [.3, .1, 0], [.3, .1, .15]],
  },
  nads: {
    zone: 1, risk: [66, 73, 64, 76, 78, 80, 74], spikes: 4,
    runtime: [2, 2.5, 3, 2, 2, 2, 2.5], auto: 13, manual: 3,
    clears: [0, 1, 0, 0, 1, 0, 0], baseline: 6,
    energy: [[.1, 0, 0], [.15, .1, 0], [.2, .1, .1], [.1, .15, 0], [.1, .1, 0], [.2, .15, 0], [.15, .1, 0]],
  },
};

const monthlySamples = {
  jessica: {
    zone: 1, risk: [74, 77, 79, 82], spikes: 7,
    runtime: [13, 14, 18, 16], auto: 48, manual: 13,
    clears: [3, 3, 4, 3], clearDays: 12, lastClear: 'Nov 27', baseline: 36,
    energy: [[1.3, .7, .4], [1.3, .8, .6], [1.5, .9, .7], [1.6, 1, .8]],
  },
  nads: {
    zone: 1, risk: [67, 71, 74, 76], spikes: 10,
    runtime: [14, 15, 16, 17], auto: 50, manual: 12,
    clears: [2, 3, 3, 2], clearDays: 10, lastClear: 'Nov 28', baseline: 24,
    energy: [[.9, .6, .2], [1, .7, .2], [1, .7, .3], [1.1, .8, .3]],
  },
};

export function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

// Shared disclaimer for simulator-backed readings and controls that only change
// local state. It lives beside the demo-data helpers so every surface uses the
// same wording and styling.
export function PreviewNotice({ children, style }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={[styles.previewNotice, style]}>
    <Icon name="Info" size={15} color="#8B5912" />
    <Label size={10} weight={400} color="#7A4E10" style={styles.previewNoticeText}>{children}</Label>
  </View>;
}

// Sample fixtures are demonstration data; they must never read as recorded history.
function demoSample(sample) {
  return { ...sample, demo: true };
}

function zoneFromRisk(riskPercent) {
  if (!Number.isFinite(riskPercent)) return 0;
  if (riskPercent > 66) return 2;
  if (riskPercent > 33) return 1;
  return 0;
}

// Only a reading that actually arrived on the selected day can be shown. The app
// keeps no multi-hour history, so the result is marked as a single-reading view.
function sampleForDevice(device, date, key, latest, source) {
  if (date === latest && source[device.id]) return demoSample(source[device.id]);
  if (key !== 'day') return undefined;
  const readingAt = typeof device.lastReadingAt === 'number' ? device.lastReadingAt : Date.parse(device.lastReadingAt ?? '');
  if (!Number.isFinite(readingAt) || localDay(new Date(readingAt)) !== date) return undefined;
  const riskPercent = Number(device.riskPercent);
  const risk = device.riskPercent != null && Number.isFinite(riskPercent) ? riskPercent : null;
  const bucket = Math.floor(new Date(readingAt).getHours() / 4);
  return {
    risk: hours.map((_, index) => index === bucket ? risk : null),
    energy: hours.map((_, index) => index === bucket ? [0, 0, 0] : null),
    spikes: 0, zone: zoneFromRisk(risk), peak: hours[bucket], sessions: [], auto: 0, manual: 0, clears: [], baseline: 0,
    demo: false, limited: true,
  };
}

function shiftDay(day, delta) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function displayDay(day) {
  return new Date(day + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}

function displayWeek(start) {
  const end = shiftDay(start, 6);
  const [startLabel, startYear] = displayDay(start).split(', ');
  const [endLabel, endYear] = displayDay(end).split(', ');
  if (startYear !== endYear) return displayDay(start) + ' – ' + displayDay(end);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return startLabel + (sameMonth ? '–' + Number(end.slice(-2)) : ' – ' + endLabel) + ', ' + endYear;
}

function shiftMonth(start, delta) {
  const date = new Date(start + 'T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 10);
}

function displayMonth(start) {
  return new Date(start + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

const periods = {
  '24 Hours': { noun: 'day', key: 'day', latest: sampleDay, format: displayDay, shift: shiftDay, labels: hours, samples, overviewMax: .4, savingsMax: .2 },
  Weekly: {
    noun: 'week', key: 'week', latest: sampleWeek, format: displayWeek, shift: (start, delta) => shiftDay(start, delta * 7),
    labels: weekdays, samples: weeklySamples, overviewMax: 1, savingsMax: .6,
  },
  Monthly: {
    noun: 'month', key: 'month', latest: sampleMonth, format: displayMonth, shift: shiftMonth,
    labels: monthWeeks, samples: monthlySamples, overviewMax: 6, savingsMax: 4,
  },
};

export function AnalyticsPeriod({ period, onPeriod, day, onDay, week, onWeek, month, onMonth, dailyOnly, today, hasNewPods }) {
  const styles = useThemeStyles(baseStyles);
  const shared = useThemeStyles(baseSharedStyles);
  const [draft, setDraft] = useState(null);
  const { key, latest: sampleLatest, noun, format, shift } = periods[period];
  const latest = (dailyOnly || (hasNewPods && key === 'day' && today > sampleLatest)) ? today : sampleLatest;
  const selected = { day, week, month }[key];
  const select = { day: onDay, week: onWeek, month: onMonth }[key];
  const pickerOffsets = key === 'month' ? [0, -1, -2] : [0, -1, -2, -3];
  const pickerStart = selected >= shift(latest, pickerOffsets.at(-1)) ? latest : selected;
  return <View style={styles.period}>
    <View style={styles.periodOptions}>
      {(dailyOnly ? ['24 Hours'] : Object.keys(periods)).map(item => <Pressable key={item}
        accessibilityRole="tab" accessibilityState={{ selected: item === period }} aria-selected={item === period}
        onPress={() => onPeriod(item)} hitSlop={{ top: 8, bottom: 8 }}
        style={[styles.pill, item === period && styles.active]}>
        <Label size={10} weight={700} color={item === period ? '#FFF' : muted}>{item}</Label>
      </Pressable>)}
    </View>
    <View style={styles.dateRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Previous ' + noun} hitSlop={10} style={styles.dateArrow} onPress={() => select(shift(selected, -1))}>
        <Icon name="Back" size={14} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={'Choose a ' + noun + ', ' + format(selected)} hitSlop={{ top: 8, bottom: 8 }} style={styles.dateLabel} onPress={() => setDraft(selected)}>
        <Label size={10} weight={700}>{format(selected)}</Label><View style={styles.dateCaret}><Icon name="ChevronRight" size={11} /></View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={'Next ' + noun} hitSlop={10} disabled={selected >= latest}
        style={[styles.dateArrow, selected >= latest && styles.disabled]} onPress={() => select(shift(selected, 1))}>
        <Icon name="ChevronRight" size={14} />
      </Pressable>
    </View>
    {draft !== null && <Modal transparent animationType="fade" statusBarTranslucent onRequestClose={() => setDraft(null)}>
      <View style={[shared.alertBackdrop, styles.backdrop]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close day picker" onPress={() => setDraft(null)} />
        <SwipeableSheet style={styles.sheet} onDismiss={() => setDraft(null)}>
          <Label size={19} weight={700} accessibilityRole="header">Choose a {noun}</Label>
          {pickerOffsets.map(offset => {
            const date = shift(pickerStart, offset);
            return <Pressable key={date} accessibilityRole="radio" accessibilityState={{ checked: draft === date }}
              style={[styles.dateOption, draft === date && styles.dateSelected]} onPress={() => setDraft(date)}>
              <Label size={12} weight={draft === date ? 700 : 500}>{format(date)}</Label>
              <View style={styles.legendItem}>{key !== 'day' && date === latest && <Label size={9} color="#247B50">Current</Label>}{draft === date && <Icon name="CheckCircle" size={16} color="#247B50" />}</View>
            </Pressable>;
          })}
          {key === 'day' && <Label size={10} color={muted}>Only the latest reading is stored; earlier hours have no history.</Label>}
          <Pressable accessibilityRole="button" style={styles.apply} onPress={() => { select(draft); setDraft(null); }}>
            <Label size={13} weight={700} color="#FFF">Apply</Label>
          </Pressable>
        </SwipeableSheet>
      </View>
    </Modal>}
  </View>;
}

function Chart({ title, values, max, colors, legend, percent = false, embedded = false, labels = hours, unit = 'kilowatt-hours', highlight, secondary = '#ACD3E4' }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={embedded ? styles.overviewSection : styles.card}>
    {!!title && <Label size={13} weight={700}>{title}</Label>}
    {legend && <View style={styles.legend}>{modes.map((mode, i) => <View key={mode} style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: colors[i] }]} /><Label size={8} color={muted}>{mode}</Label>
    </View>)}</View>}
    <View style={styles.chart}>
      <View style={styles.axis}>
        {[1, .75, .5, .25, 0].map(fraction => <Label key={fraction} size={8} color={muted}>
          {Number((fraction * max).toFixed(2))}{percent ? '%' : ''}
        </Label>)}
      </View>
      <View style={styles.plot}>
        <View style={styles.grid} pointerEvents="none">
          {[0, 1, 2, 3, 4].map(row => <View key={row} style={styles.gridLine} />)}
        </View>
        {values.map((segments, index) => <View key={labels[index]} style={styles.column} accessible
          accessibilityLabel={labels[index] + ', ' + (segments ? segments.map((v, i) => legend ? modes[i] + ' ' + v.toFixed(2) + ' kilowatt-hours' : Number(v.toFixed(2)) + (percent ? ' percent' : ' ' + unit)).join(', ') : 'no readings')}>
          <View style={styles.stack}>
            {segments?.map((value, i) => value > 0 && <View key={i}
              style={{ height: (value / max * 100) + '%', backgroundColor: highlight !== undefined && index !== highlight ? secondary : colors[i] }} />)}
          </View>
          <Label size={8} color={muted} style={styles.hour}>{labels[index]}</Label>
        </View>)}
      </View>
    </View>
  </View>;
}

function Metric({ title, value, unit, icon, energy = false, embedded = false, children }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={embedded ? styles.overviewSection : styles.card}>
    <View style={styles.heading}>
      <View style={[styles.icon, energy && styles.energyIcon]}><Icon name={icon} size={20} color={energy ? '#247B50' : '#248BB2'} /></View>
      <View style={styles.fill}><Label size={13} weight={700}>{title}</Label>{children}</View>
    </View>
    <View style={styles.metric}><Label size={36} weight={700}>{value}</Label><Label size={13} weight={700} color={energy ? '#247B50' : '#248BB2'}>{unit}</Label></View>
    {energy && !embedded && <Label size={10} color={muted}>Compared with baseline energy use</Label>}
  </View>;
}

function Stats({ pairs }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={styles.pairs}>{pairs.map(([title, value]) => <View key={title} style={[styles.card, styles.fill]}>
    <Label size={10} color={muted}>{title}</Label><Label size={19} weight={700}>{value}</Label>
  </View>)}</View>;
}

function Insight({ children, title = 'Today’s insight', energy = false }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={[styles.insight, energy && styles.energyIcon]}>
    <Icon name={energy ? 'Bolt' : 'Info'} size={19} />
    <View style={styles.fill}><Label size={11} weight={700}>{title}</Label><Label size={10} color={muted}>{children}</Label></View>
  </View>;
}

const sum = values => values.reduce((total, value) => total + value, 0);
const savings = sample => sum(sample.energy.flatMap(row => row ?? []));

export function EnergyOverview({ devices, period, ...dates }) {
  const styles = useThemeStyles(baseStyles);
  const { key, noun, labels, latest, samples: source, overviewMax } = periods[period];
  const included = devices.map(device => sampleForDevice(device, dates[key], key, latest, source)).filter(Boolean);
  if (!included.length) return <View style={styles.card}><Label size={15} weight={700}>Energy overview</Label>
    <Label size={11} color={muted}>No readings yet for this {noun}.</Label></View>;
  const demo = included.some(sample => sample.demo);
  const limited = !demo && included.every(sample => sample.limited);
  if (limited) return <View style={styles.card}><Label size={15} weight={700}>Energy overview</Label>
    <Label size={11} color={muted}>Limited history — energy use is not recorded yet. Only the latest reading is available.</Label></View>;
  const saved = sum(included.map(savings));
  const baseline = sum(included.map(sample => sample.baseline));
  const values = labels.map((_, i) => {
    const rows = included.map(sample => sample.energy[i]).filter(Boolean);
    return rows.length ? [sum(rows.flat())] : null;
  });
  return <View style={styles.dailyOverview}>
    <Metric title="Energy overview" value={saved.toFixed(1)} unit="kWh saved" icon="Bolt" energy embedded>
      <Label size={10} color={muted}>All pods, estimated savings</Label>
    </Metric>
    {demo && <Label size={9} color="#8B5912" style={styles.overviewNote}>Sample analytics — demo data, not live history.</Label>}
    {key !== 'day' && <Label size={11} weight={700} color="#247B50" style={styles.overviewComparison}>
      {Math.round(saved / baseline * 100)}% below baseline
    </Label>}
    <Chart embedded labels={labels} values={values} max={overviewMax} colors={['#2D9164']}
      secondary="#A9D8C4" highlight={peakIndex(values.map(row => row?.[0] ?? 0))} />
    <Label size={10} color={muted} style={styles.overviewFooter}>{(baseline - saved).toFixed(1)} kWh used / {baseline.toFixed(1)} kWh baseline</Label>
  </View>;
}

const reportTabs = ['Mold Risk', 'Dehumidifier', 'Water Tank', 'Power Saved'];

export function PodReport({ device, period, renderGrade, ...dates }) {
  const styles = useThemeStyles(baseStyles);
  const [tab, setTab] = useState(reportTabs[0]);
  const { key, noun, labels, latest, samples: source, savingsMax } = periods[period];
  const data = sampleForDevice(device, dates[key], key, latest, source);
  const daily = key === 'day';
  const demo = !!data?.demo;
  const limited = !!data?.limited;
  const riskValues = data ? data.risk.filter(value => value !== null) : [];
  const highestRisk = riskValues.length ? Math.max(...riskValues) : null;
  const saved = data ? savings(data) : 0;
  const displayedRuntime = data ? (data.auto + data.manual).toFixed(1) : '';
  // The "now" marker belongs to the reading, not to the moment the screen rendered.
  const readingAt = Date.parse(device.lastReadingAt ?? '');
  const readingOnDay = Number.isFinite(readingAt) && localDay(new Date(readingAt)) === dates.day;
  const nowFraction = daily && readingOnDay
    ? ((new Date(readingAt).getHours() * 60 + new Date(readingAt).getMinutes()) / (24 * 60)) * 100
    : null;
  const nowLabel = nowFraction === null ? null
    : 'Now, ' + new Date(readingAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return <View style={styles.content}>
    <View style={styles.tabs}>{reportTabs.map(item => <Pressable key={item} accessibilityRole="tab"
      accessibilityState={{ selected: tab === item }} aria-selected={tab === item} onPress={() => setTab(item)} style={[styles.tab, tab === item && styles.active]}>
      <Label size={9} weight={700} style={styles.tabText} color={tab === item ? '#FFF' : undefined}>{item}</Label>
    </Pressable>)}</View>
    {demo && <Label size={9} color="#8B5912" style={styles.historyNote}>Sample analytics — demo data, not live history.</Label>}
    {limited && <Label size={9} color={muted} style={styles.historyNote}>Limited history — only the latest reading is stored.</Label>}
    {!data ? <View style={styles.card}><Label weight={700}>{tab}</Label><Label size={11} color={muted}>No readings yet for this {noun}.</Label></View>
      : limited && tab !== 'Mold Risk' ? <View style={styles.card}><Label weight={700}>{tab}</Label>
        <Label size={11} color={muted}>No history is recorded for this {noun} yet. Only the latest reading is available.</Label></View>
      : !daily && tab !== 'Power Saved' ? <PeriodDetail data={data} tab={tab} labels={labels} noun={noun} renderGrade={renderGrade} />
      : tab === 'Mold Risk' ? <>
        {renderGrade({ zone: data.zone, summary: demo ? 'Sample data: humidity crossed 75% ' + data.spikes + ' times today.'
          : limited ? (highestRisk == null ? 'Latest reading has no mold risk value. Full-day history is not recorded.'
            : 'Latest mold risk index is ' + highestRisk + '%. Full-day history is not recorded.')
          : 'Humidity crossed 75% ' + data.spikes + ' times today.' })}
        <Chart title="Hourly mold risk index" values={data.risk.map(v => v === null ? null : [v])} max={100} colors={['#248BB2']} percent />
        <Stats pairs={[['Highest risk', highestRisk == null ? '—' : highestRisk + '%'], ['Humidity spikes', limited ? '—' : data.spikes]]} />
        <Insight>{demo ? 'Sample analytics for demonstration; these values are not live readings.'
          : limited ? 'Only the latest reading is stored. Later readings and full-day history are not recorded.'
          : 'Risk peaked at ' + data.peak + '. Later hours are shown as readings arrive.'}</Insight>
      </> : tab === 'Dehumidifier' ? <>
        <Metric title="Total dehumidifier runtime" value={displayedRuntime} unit="h" icon="Bolt" />
        <View style={styles.card}>
          <Label size={13} weight={700}>Dehumidifier activity</Label><Label size={9} color={muted}>Running</Label>
          <View style={styles.timeline}>
            {data.sessions.map(([start, end]) => <View key={start}
              style={[styles.runtime, { left: (start / 24 * 100) + '%', width: ((end - start) / 24 * 100) + '%' }]} />)}
            {data.sessions.length > 0 && nowFraction !== null && <View style={[styles.nowLine, { left: nowFraction + '%' }]} />}
          </View>
          {data.sessions.length > 0 && nowLabel && <Label size={9} style={styles.nowLabel} color={muted}>{nowLabel}</Label>}
          <View style={styles.spread}>{['12 AM', '6 AM', '12 PM', '6 PM', '12 AM'].map((hour, index) => <Label key={index} size={8} color={muted}>{hour}</Label>)}</View>
          <View style={styles.legend}><View style={styles.legendItem}><View style={[styles.dot, styles.runtimeColor]} /><Label size={9} color={muted}>Running</Label></View>
            <View style={styles.legendItem}><View style={[styles.dot, styles.timeline]} /><Label size={9} color={muted}>Idle</Label></View></View>
        </View>
        <Stats pairs={[['Auto mode', data.auto.toFixed(1) + ' h'], ['Manual mode', data.manual.toFixed(1) + ' h']]} />
        <Insight>{data.sessions.length} completed sessions today.</Insight>
      </> : tab === 'Water Tank' ? <>
        <Metric title="Water tank cleared" value={data.clears.length} unit="clears" icon="Drop" />
        <View style={styles.card}><Label size={13} weight={700}>Tank clear history</Label>
          {data.clears.length === 0 && <Label size={11} color={muted}>No tank clears recorded.</Label>}
          {data.clears.map(time => <View key={time} style={styles.event}><Icon name="Drop" color="#248BB2" size={17} />
            <View><Label size={12} weight={700}>{time}</Label><Label size={10} color={muted}>Water tank cleared</Label></View>
          </View>)}
        </View>
        <Stats pairs={[['Clears today', data.clears.length], ['Last cleared', data.clears.at(-1) ?? '—']]} />
        <Insight>{data.clears.length} tank clears have been recorded today.</Insight>
      </> : <>
        <Metric title="Estimated energy saved" value={saved.toFixed(1)} unit="kWh" icon="Bolt" energy />
        <Chart title={'Savings by ' + (daily ? 'hour group' : key === 'week' ? 'day' : 'week') + ' (kWh)'} labels={labels} values={data.energy} max={savingsMax} colors={modeColors} legend />
        <View style={styles.card}><Label size={13} weight={700}>Estimated savings by mode</Label>
          {modes.map((mode, index) => <View key={mode} style={styles.spread}>
            <View style={styles.legendItem}><View style={[styles.dot, { backgroundColor: modeColors[index] }]} /><Label size={10}>{mode}</Label></View>
            <Label size={11} weight={700}>{sum(data.energy.map(row => row?.[index] ?? 0)).toFixed(2)} kWh</Label>
          </View>)}
        </View>
        {daily && <Insight title="How savings are estimated" energy>Savings compare actual use with the baseline for the same hours.</Insight>}
        <Stats pairs={[['Baseline use', data.baseline.toFixed(1) + ' kWh'], ['Actual use', (data.baseline - saved).toFixed(1) + ' kWh']]} />
        {!daily && <Insight title="How savings are estimated" energy>Savings compare actual use with the baseline for the same {noun}.</Insight>}
      </>}
  </View>;
}

function peakIndex(values) {
  return values.indexOf(Math.max(...values));
}

function PeriodDetail({ data, tab, labels, noun, renderGrade }) {
  const monthly = noun === 'month';
  const interval = monthly ? 'week' : 'day';
  const columnValues = values => values.map(value => [value]);
  if (tab === 'Mold Risk') {
    const lowRisk = Math.round(sum(data.risk) / labels.length);
    return <>
      {renderGrade({ zone: data.zone, summary: 'Your room stayed in the low-risk zone ' + lowRisk + '% of the ' + noun + '.' })}
      <Chart title={'Low-risk time by ' + interval} labels={labels} values={columnValues(data.risk)} max={100}
        colors={['#248BB2']} percent highlight={peakIndex(data.risk)} />
      <Stats pairs={[['Low-risk time', lowRisk + '%'], ['High-risk events', data.spikes]]} />
      <Insight title="Period insight">High-risk events clustered on humid afternoons.</Insight>
    </>;
  }
  if (tab === 'Dehumidifier') {
    const longest = peakIndex(data.runtime);
    return <>
      <Metric title="Total dehumidifier runtime" value={sum(data.runtime).toFixed(1)} unit="h" icon="Bolt" />
      <Chart title={'Runtime by ' + interval + ' (hours)'} labels={labels} values={columnValues(data.runtime)} max={monthly ? 20 : 4}
        colors={['#248BB2']} unit="hours" highlight={longest} />
      <Stats pairs={[['Auto mode', data.auto.toFixed(1) + ' h'], ['Manual mode', data.manual.toFixed(1) + ' h']]} />
      <Insight title="Period insight">{monthly ? 'Week ' + (longest + 1) : labels[longest]} had the longest runtime this {noun}.</Insight>
    </>;
  }
  const lastClear = data.lastClear ?? labels[data.clears.findLastIndex(value => value > 0)];
  return <>
    <Metric title="Water tank cleared" value={sum(data.clears)} unit="clears" icon="Drop" />
    <Chart title={'Tank clears by ' + interval} labels={labels} values={columnValues(data.clears)} max={monthly ? 4 : 2}
      colors={['#248BB2']} unit="clears" highlight={peakIndex(data.clears)} />
    <Stats pairs={[['Days with clears', data.clearDays ?? data.clears.filter(Boolean).length], ['Last cleared', lastClear]]} />
    <Insight title="Period insight">The last tank clear was on {lastClear}.</Insight>
  </>;
}

const baseStyles = StyleSheet.create({
  period: { gap: 8, marginBottom: 8 },
  periodOptions: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  pill: { minHeight: 34, minWidth: 76, paddingHorizontal: 12, borderRadius: 20, backgroundColor: '#F1F7FA', alignItems: 'center', justifyContent: 'center' },
  active: { backgroundColor: ink },
  disabled: { opacity: .5 },
  dateRow: { flexDirection: 'row', borderRadius: 7, backgroundColor: '#F2F8FB' },
  dateArrow: { width: 38, minHeight: 32, alignItems: 'center', justifyContent: 'center' },
  dateCaret: { transform: [{ rotate: '90deg' }] },
  dateLabel: { flex: 1, gap: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  backdrop: { alignItems: 'center', justifyContent: 'flex-end' },
  sheet: { paddingHorizontal: 23, paddingBottom: 28, gap: 9 },
  dateOption: { minHeight: 44, paddingHorizontal: 12, borderRadius: 9, backgroundColor: '#F1F6F9', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateSelected: { backgroundColor: '#DFF3EA' },
  apply: { minHeight: 44, backgroundColor: ink, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 9 },
  content: { gap: 9 },
  previewNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 7, paddingHorizontal: 11, paddingVertical: 9,
    borderRadius: 11, borderWidth: 1, borderColor: '#E9C27A', backgroundColor: '#FFF8E8' },
  previewNoticeText: { flex: 1, lineHeight: 15 },
  historyNote: { paddingHorizontal: 2 },
  tabs: { flexDirection: 'row', gap: 4 },
  tab: { flex: 1, minHeight: 36, paddingHorizontal: 2, backgroundColor: '#E8F1F6', borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
  tabText: { textAlign: 'center' },
  card: { borderRadius: 15, borderWidth: 1, borderColor: '#D9E7EF', backgroundColor: '#FFF', padding: 13, gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fill: { flex: 1 },
  icon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5F3F9', borderRadius: 9 },
  energyIcon: { backgroundColor: '#DFF3EA' },
  metric: { flexDirection: 'row', alignItems: 'baseline', gap: 5 },
  dailyOverview: { backgroundColor: '#FFF', borderRadius: 15, marginBottom: 9 },
  overviewSection: { paddingHorizontal: 13, paddingTop: 11, gap: 6 },
  overviewComparison: { paddingHorizontal: 13 },
  overviewNote: { paddingHorizontal: 13 },
  overviewFooter: { paddingHorizontal: 13, paddingBottom: 11 },
  chart: { flexDirection: 'row', paddingBottom: 17, paddingTop: 4, gap: 5 },
  axis: { height: 93, justifyContent: 'space-between', alignItems: 'flex-end' },
  plot: { flex: 1, height: 93, flexDirection: 'row' },
  grid: { ...StyleSheet.absoluteFillObject, justifyContent: 'space-between' },
  gridLine: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#DCE8EF' },
  column: { flex: 1, alignItems: 'center' },
  stack: { height: '100%', width: '51%', maxWidth: 36, flexDirection: 'column-reverse', borderRadius: 3, overflow: 'hidden' },
  hour: { position: 'absolute', top: 98 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 2 },
  pairs: { flexDirection: 'row', gap: 8 },
  insight: { flexDirection: 'row', gap: 9, padding: 12, alignItems: 'center', backgroundColor: '#E8F4F9', borderRadius: 12 },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeline: { height: 19, borderRadius: 5, backgroundColor: '#E5EFF4' },
  runtimeColor: { backgroundColor: '#248BB2' },
  runtime: { position: 'absolute', backgroundColor: '#248BB2', height: '100%', borderRadius: 3 },
  nowLine: { position: 'absolute', top: -4, bottom: -4, width: 1, backgroundColor: ink },
  nowLabel: { alignSelf: 'center' },
  event: { minHeight: 44, flexDirection: 'row', gap: 9, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#D9E7EF' },
});
