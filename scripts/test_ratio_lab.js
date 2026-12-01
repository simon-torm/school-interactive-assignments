'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../activities/math/06-ratio-lab/lesson.js'),'utf8');
const context = vm.createContext({
  document:{getElementById(){return {addEventListener(){}};}},
  localStorage:{getItem(){return null;}}
});
const lesson=source.replace(/\nrender\(\);\s*$/, '') + '\n({tasks,stages,parse,unknown,compare,simplify})';
const {tasks,stages,parse,unknown,compare,simplify}=vm.runInContext(lesson,context);
const plain=x=>JSON.parse(JSON.stringify(x));
assert.deepEqual(plain(stages.map(s=>s.tasks.length)),[2,2,2,2,4]);
assert.deepEqual(plain(tasks.map(x=>x.expected)),[1,[2,3],0,1,[10],[4],1,[15],[3,5],0,[7.5],[9]]);
assert.equal(new Set(tasks.map(t=>t.id)).size,12);
assert.equal(tasks.every(t=>t.hint&&t.reason),true);
assert.equal(parse(' 7,5 '),7.5);
assert.equal(parse('7.50'),7.5);
for(const raw of ['', '7,5,0', '7, 5', 'Infinity', '0x10', '4e0','7 грн'])assert.equal(parse(raw),null);
assert.equal(parse('0'),0);
assert.deepEqual(plain(unknown(6,8,3,'x').expected),[4]);
assert.equal(unknown(6,8,3,'x').nonzero,true);
assert.equal(unknown('x',8,6,4).nonzero,false);
assert.equal(compare(2,3,4,6).expected,0);
assert.equal(compare(2,3,4,7).expected,1);
assert.match(simplify(12,18,6).retry([4,6]),/до найпростіших/);
assert.doesNotMatch(simplify(12,18,6).retry([3,2]),/рівне початковому/);
console.log('PASS: ratio lab answer key, practice sequence, decimal input, unknown positions and retry logic');
