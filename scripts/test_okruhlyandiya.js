'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const activityPath = path.join(__dirname, '../activities/math/05-okruhlyandiya/index.html');
const html = fs.readFileSync(activityPath, 'utf8');
const scriptMatch = html.match(/<script>\s*\(function\(\)\{([\s\S]*?)\}\)\(\);\s*<\/script>/);
assert.ok(scriptMatch, 'Okruglyandiya inline application script is extractable');
const source = scriptMatch[1];
const coreStart = source.indexOf('const $=');
const coreEnd = source.indexOf('/* ============ app state ============ */');
assert.ok(coreStart >= 0 && coreEnd > coreStart, 'generator core boundaries exist');
const generatorCore = `${source.slice(coreStart, coreEnd)}\nglobalThis.__core={mk,num,roundV,neighbours,digitAt,fmt,fmtHL,applyDir,dirPlan,build,LEVELS,P10,isHalf};`;

function seededMath(initialSeed) {
  const math = Object.create(Math);
  let value = initialSeed >>> 0;
  math.setSeed = (seed) => { value = seed >>> 0; };
  math.random = () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let next = value;
    next = Math.imul(next ^ (next >>> 15), next | 1);
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
  return math;
}

const math = seededMath(0);
const context = {
  Math: math,
  localStorage: { getItem: () => null, setItem: () => {} },
  window: {},
  document: { querySelector: () => null, createElement: () => ({}) },
};
vm.runInNewContext(generatorCore, context, { filename: 'okruhlyandiya-generator-core.js' });
const core = context.__core;

function power10(exponent) {
  assert.ok(Number.isInteger(exponent) && exponent >= 0, `non-negative integer exponent: ${exponent}`);
  return 10 ** exponent;
}

// Independent integer oracle: Ukrainian school convention rounds exact halves
// away from zero (round the absolute value by 0–4 / 5–9, then restore sign).
function oracleRound(value, exponent) {
  const sign = value.i < 0 ? -1 : 1;
  const factor = power10(exponent + value.s);
  const absolute = Math.abs(value.i);
  const quotient = Math.floor(absolute / factor);
  const remainder = absolute - quotient * factor;
  const rounded = quotient + (remainder * 2 >= factor ? 1 : 0);
  const scale = Math.max(0, -exponent);
  return { i: sign * rounded * power10(exponent + scale), s: scale };
}

function numeric(value) {
  return value.i / power10(value.s);
}

function sameExact(left, right) {
  return left.i === right.i && left.s === right.s;
}

function verifyQuestion(question, label, seenTypes) {
  seenTypes.add(question.type);
  assert.ok(Number.isInteger(question.e) && question.e >= -3 && question.e <= 6, `${label}: bounded rounding place`);
  assert.ok(question.cor && Number.isSafeInteger(question.cor.i) && Number.isInteger(question.cor.s), `${label}: finite exact answer`);
  assert.doesNotMatch(JSON.stringify(question), /\b(?:NaN|undefined)\b/, `${label}: no leaked invalid value`);
  assert.doesNotMatch(question.task, /вагау|об’єм[ау]у|[,.!?]{2,}/i, `${label}: well-formed Ukrainian task copy`);

  if (question.v) {
    const expected = oracleRound(question.v, question.e);
    assert.ok(sameExact(question.cor, expected), `${label}: answer matches independent integer oracle`);
    const highlighted = core.fmtHL(question.v, question.e);
    assert.match(highlighted, /class="d-place"/, `${label}: requested digit is highlighted`);
    assert.match(highlighted, /class="d-next"/, `${label}: deciding digit is highlighted`);
    assert.equal(highlighted.replace(/<[^>]+>/g, ''), core.fmt(question.v), `${label}: highlighting preserves displayed value`);
  }

  if (question.type === 'choice') {
    const displays = question.opts.map((option) => core.fmt(option.v));
    assert.equal(new Set(displays).size, displays.length, `${label}: unique single-choice options`);
    const optionIsCorrect = (option) => question.v
      ? sameExact(option.v, question.cor)
      : sameExact(oracleRound(option.v, question.e), question.cor);
    const independentlyCorrect = question.opts.filter(optionIsCorrect);
    assert.equal(independentlyCorrect.length, 1, `${label}: exactly one mathematically correct option`);
    assert.equal(question.opts.filter((option) => option.ok).length, 1, `${label}: exactly one marked option`);
    for (const option of question.opts) {
      assert.equal(option.ok, optionIsCorrect(option), `${label}: option flag matches oracle`);
    }
  } else if (question.type === 'multi') {
    const displays = question.opts.map((option) => core.fmt(option.v));
    assert.equal(new Set(displays).size, displays.length, `${label}: unique multi-select options`);
    const correctCount = question.opts.filter((option) => option.ok).length;
    assert.ok(correctCount >= 2 && correctCount < question.opts.length, `${label}: useful, non-trivial multi-select answer set`);
    for (const option of question.opts) {
      assert.equal(option.ok, sameExact(oracleRound(option.v, question.e), question.cor), `${label}: multi-select flag matches oracle`);
    }
  } else if (question.type === 'line') {
    const factor = power10(question.e + question.v.s);
    const leftUnits = Math.floor(question.v.i / factor) * factor;
    const left = oracleRound({ i: leftUnits, s: question.v.s }, question.e);
    const right = oracleRound({ i: leftUnits + factor, s: question.v.s }, question.e);
    assert.ok(sameExact(question.nb.left, left), `${label}: number-line left neighbour`);
    assert.ok(sameExact(question.nb.right, right), `${label}: number-line right neighbour`);
    const position = (question.v.i - leftUnits) / factor;
    assert.ok(position > 0 && position < 1, `${label}: point lies strictly between neighbours`);
    const expectedSide = position < 0.5 ? left : position > 0.5 ? right : (Math.abs(numeric(left)) > Math.abs(numeric(right)) ? left : right);
    assert.ok(sameExact(question.cor, expectedSide), `${label}: midpoint and side placement agree with answer`);
  } else {
    assert.equal(question.type, 'input', `${label}: known task family`);
  }
}

const fixed = [
  [{ i: 1995, s: 0 }, 1, { i: 2000, s: 0 }],
  [{ i: 999500000, s: 0 }, 6, { i: 1000000000, s: 0 }],
  [{ i: 997, s: 2 }, -1, { i: 100, s: 1 }],
  [{ i: 5996, s: 3 }, -2, { i: 600, s: 2 }],
  [{ i: -35, s: 1 }, 0, { i: -4, s: 0 }],
  [{ i: -5, s: 1 }, 0, { i: -1, s: 0 }],
  [{ i: 5, s: 1 }, 0, { i: 1, s: 0 }],
  [{ i: -45, s: 2 }, -1, { i: -5, s: 1 }],
  [{ i: 1342, s: 3 }, -2, { i: 134, s: 2 }],
];
for (const [value, exponent, expected] of fixed) {
  assert.deepEqual(oracleRound(value, exponent), expected, 'independent fixed-case oracle sanity');
  assert.ok(sameExact(core.roundV(value, exponent), expected), `fixed rounding case ${JSON.stringify(value)} at ${exponent}`);
}
assert.equal(core.fmt(core.roundV({ i: 997, s: 2 }, -1)), '10,0', 'carry keeps one required decimal place');
assert.equal(core.fmt(core.roundV({ i: 5996, s: 3 }, -2)), '6,00', 'carry keeps two required decimal places');

// Boundary semantics for reverse tasks: positive targets include the lower half,
// negative targets include the upper half, and zero excludes both exact halves.
assert.ok(sameExact(oracleRound({ i: 235, s: 2 }, -1), { i: 24, s: 1 }), 'positive lower exact half belongs to upper target');
assert.ok(sameExact(oracleRound({ i: 245, s: 2 }, -1), { i: 25, s: 1 }), 'positive upper exact half leaves lower target');
assert.ok(sameExact(oracleRound({ i: -235, s: 2 }, -1), { i: -24, s: 1 }), 'negative upper exact half belongs to lower target');
assert.ok(sameExact(oracleRound({ i: -245, s: 2 }, -1), { i: -25, s: 1 }), 'negative lower exact half leaves upper target');
assert.ok(numeric(oracleRound({ i: -5, s: 1 }, 0)) === -1 && numeric(oracleRound({ i: 5, s: 1 }, 0)) === 1, 'zero interval excludes both exact halves');

const seenTypes = new Set();
const directionCounts = { down: 0, up: 0 };
let generated = 0;
for (let seed = 0; seed < 500; seed += 1) {
  math.setSeed(seed);
  const snapshot = [];
  for (const mode of ['natural', 'decimal']) {
    for (let levelIndex = 0; levelIndex < 5; levelIndex += 1) {
      const level = core.LEVELS[mode][levelIndex];
      for (let iteration = 0; iteration < 10; iteration += 1) {
        const type = level.types[iteration % level.types.length];
        const direction = iteration % 2 ? 'up' : 'down';
        directionCounts[direction] += 1;
        const sourceValue = level.make(iteration % 8);
        const value = core.applyDir(sourceValue.v, sourceValue.e, direction);
        const question = core.build(type, value, sourceValue.e, type === 'input' && iteration % 3 === 0);
        verifyQuestion(question, `${seed}:${mode}:${levelIndex}:${iteration}:${type}`, seenTypes);
        if (seed < 20) snapshot.push(JSON.stringify(question));
        generated += 1;
      }
    }
  }
  if (seed < 20) {
    math.setSeed(seed);
    const replay = [];
    for (const mode of ['natural', 'decimal']) {
      for (let levelIndex = 0; levelIndex < 5; levelIndex += 1) {
        const level = core.LEVELS[mode][levelIndex];
        for (let iteration = 0; iteration < 10; iteration += 1) {
          const type = level.types[iteration % level.types.length];
          const direction = iteration % 2 ? 'up' : 'down';
          const sourceValue = level.make(iteration % 8);
          replay.push(JSON.stringify(core.build(type, core.applyDir(sourceValue.v, sourceValue.e, direction), sourceValue.e, type === 'input' && iteration % 3 === 0)));
        }
      }
    }
    assert.deepEqual(snapshot, replay, `${seed}: deterministic seeded replay`);
  }
}

assert.equal(generated, 50000, '50,000 generated questions verified');
assert.deepEqual([...seenTypes].sort(), ['choice', 'input', 'line', 'multi'], 'all rendered task families covered (reverse renders as choice)');
assert.equal(directionCounts.down, 25000, 'balanced downward generation');
assert.equal(directionCounts.up, 25000, 'balanced upward generation');
for (let seed = 0; seed < 1000; seed += 1) {
  math.setSeed(seed);
  const plan = core.dirPlan(12);
  assert.equal(plan.filter((direction) => direction === 'down').length, 6, `${seed}: marathon down balance`);
  assert.equal(plan.filter((direction) => direction === 'up').length, 6, `${seed}: marathon up balance`);
}

assert.equal((html.match(/class="catalog-link"/g) || []).length, 1, 'exactly one catalog return link');
assert.match(html, /<a class="catalog-link" href="\.\.\/\.\.\/\.\.\/">До каталогу<\/a>/, 'catalog link targets the repository root in the same tab');
assert.match(html, /@media \(prefers-reduced-motion: reduce\)/, 'reduced-motion support');
assert.match(html, /prefers-color-scheme: dark/, 'automatic dark theme');
assert.match(html, /id="hint"[^>]*aria-expanded="false"[^>]*aria-controls="hintText"/, 'one accessible contextual hint control');
assert.match(html, /На точній середині обираємо число, яке далі від нуля/, 'midpoint hint states exact-half convention');
assert.doesNotMatch(html, /fonts\.(?:googleapis|gstatic)\.com|https?:\/\/[^"']+\.(?:js|css|woff2?)/i, 'no remote runtime dependency');
assert.doesNotMatch(html, /<form\b/i, 'no forms or learner-data submission');
assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/, 'no network primitives');
assert.match(source, /try\{localStorage\.setItem\([\s\S]*?\}catch\(e\)\{\}/, 'localStorage writes fail safely');

console.log('PASS: 50,000 seeded Okruglyandiya questions, independent integer oracle, replay, exact-half boundaries, display precision, options, hints and privacy');
