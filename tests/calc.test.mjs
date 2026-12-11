// Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calc.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);

test('weeks start on Monday', () => {
  assert.equal(C.dowOf(C.parseISO('2026-12-07')), 0);          // a Monday
  assert.equal(C.dowOf(C.parseISO('2026-12-13')), 6);          // the Sunday after
  assert.equal(C.isoOf(C.mondayOf('2026-12-10')), '2026-12-07');
  assert.equal(C.isoOf(C.mondayOf('2026-12-13')), '2026-12-07');
});

test('average skips empty days and is null when nothing is logged', () => {
  near(C.average([76, null, 77, undefined]), 76.5);
  assert.equal(C.average([null, null]), null);
});

test('weeklyWeights groups Mon–Fri into numbered weeks of one phase', () => {
  const weights = [
    { day: '2026-11-30', kg: 76 }, { day: '2026-12-02', kg: 77 },
    { day: '2026-12-07', kg: 78 }
  ];
  // the phase ends 14 Dec, so its last week is the one starting 7 Dec
  const weeks = C.weeklyWeights(weights, '2026-11-30', '2026-12-14');
  assert.deepEqual(weeks.map(w => w.label), ['W1', 'W2']);
  assert.deepEqual(weeks[0].days, [76, null, 77, null, null]);
  near(weeks[0].avg, 76.5);
  assert.equal(weeks[1].monday, '2026-12-07');
  near(weeks[1].avg, 78);
  assert.deepEqual(C.weeklyWeights([], '2026-11-30', '2026-12-14'), []);
});

test('caffeine limit shrinks towards bedtime and wraps past midnight', () => {
  near(C.hoursUntilSleep('22:00', '23:30'), 1.5);
  near(C.hoursUntilSleep('23:00', '01:00'), 2);                 // bedtime after midnight
  assert.equal(C.caffeineLimit(12).mg, 395);
  assert.equal(C.caffeineLimit(7.5).mg, 200);
  assert.equal(C.caffeineLimit(1).mg, 0);
});

test('caffeine cutoff is the latest time that still allows the dose', () => {
  assert.equal(C.caffeineCutoff('23:30', 200), '16:30');        // 7 h before
  assert.equal(C.caffeineCutoff('02:00', 395), '14:00');        // 12 h before, across midnight
});

test('conversion uses the rates, and setRates changes them', () => {
  near(C.convert(10000, 'steps', 'incline'), 10000 / 262);
  near(C.convert(30, 'incline', 'kcal'), 30 * 262 * 0.043);
  C.setRates({ incline: 300, flat: 120, stepper: 400, kcal: 0.05 });
  near(C.convert(30, 'incline', 'steps'), 9000);
  near(C.convert(30, 'incline', 'kcal'), 450);
  C.setRates(C.DEFAULT_RATES);
  near(C.convert(30, 'incline', 'steps'), 7860);
});

test('cardio counts time across pauses and adds the machine steps to the start', () => {
  const running = { machine: 'incline', steps: 4000, ms: 10 * 60000, since: 1000 };
  const now = 1000 + 30 * 60000;                                // 10 min banked + 30 running
  near(C.cardioMs(running, now), 40 * 60000);
  assert.deepEqual(C.cardioSteps(running, now), { made: 10480, target: 14480 });
  near(C.cardioMs({ ...running, since: null }, now), 10 * 60000);   // paused
  near(C.cardioMs(running, 0), 10 * 60000);                     // the clock was set back
});

test('verdictFor follows the weekly-change rule', () => {
  const { fast, slow, cutBy, addBy } = C.RULES;
  assert.equal(C.verdictFor(null).amount, 0);
  assert.deepEqual([C.verdictFor(fast + 0.01).lab, C.verdictFor(fast + 0.01).amount], ['Above target', -cutBy]);
  assert.deepEqual([C.verdictFor(slow - 0.01).lab, C.verdictFor(slow - 0.01).amount], ['Below target', addBy]);
  assert.equal(C.verdictFor(fast).lab, 'On target');            // the edges belong to the window
  assert.equal(C.verdictFor(slow).lab, 'On target');
  assert.match(C.verdictFor(-0.3).text, /^Lost 0\.30 kg/);
});
