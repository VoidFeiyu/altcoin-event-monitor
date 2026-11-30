'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('tradingview/alpha_market_radar.html', 'utf8');
const logic = html.slice(html.indexOf('const brooksStorageKey='), html.indexOf('function brooksMarket('));
const context = vm.createContext({});
const track = vm.runInContext(`${logic}\ntrackBrooksPlan`, context);
const step = 300_000;
const plan = {side: 'long', entry: 101, stop: 98, target: 106, status: 'pending', interval: step, checked: step};
const bar = (at, open, high, low, extra={}) => ({time: at*step, open, high, low, trades: 1, ...extra});

// A signal candle cannot trigger its own plan. Resume from the last complete candle.
const start = track(plan, [bar(1, 99, 105, 95), bar(2, 100, 104, 99), bar(3, 100, 107, 97, {partial:true})]);
assert.equal(start.plan.checked, 2*step);
assert.equal(start.plan.status, 'triggered');
assert.equal(start.plan.triggeredAt, 2*step);
assert.equal(start.blocked, false);
assert.equal(track(start.plan,[bar(3,104,107,99)]).plan.status,'target');

// Missing candles or unknown within-bar order cannot turn into a confirmed fill or exit.
assert.equal(track(plan,[bar(3,104,107,99)]).blocked,true);
assert.equal(track(plan,[bar(2,99,106,97)]).plan.status,'ambiguous');
assert.equal(track(plan,[bar(2,97,106,96)]).plan.status,'cancelled');
assert.equal(track(plan,[bar(2,107,108,105)]).plan.status,'gap');
assert.equal(track(start.plan,[bar(3,104,107,97)]).plan.status,'ambiguous');
assert.equal(track(start.plan,[bar(3,97,107,96)]).plan.status,'stop');
assert.equal(track(plan,[bar(2,100,104,99,{trades:0})]).plan.status,'pending');

const short = {...plan,side:'short',entry:99,stop:102,target:94};
const down = track(short,[bar(2,98,100,95),bar(3,95,96,93)]).plan;
assert.equal(down.status,'target');
assert.equal(down.fill,98);
assert.equal(down.statusAt,3*step);
console.log('PASS: Brooks stop entries, completed candles, range gaps and ambiguous order');
