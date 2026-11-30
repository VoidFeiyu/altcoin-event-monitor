'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const logic = fs.readFileSync('tradingview/brooks_plans.js', 'utf8');
const context = vm.createContext({});
const track = vm.runInContext(`${logic}\ntrackBrooksPlan`, context);
assert.equal(vm.runInContext('brooksStatuses.pending',context),'等候开单');
assert.equal(vm.runInContext('brooksStatuses.target',context),'已止盈');
assert.equal(vm.runInContext('brooksStatuses.stop',context),'已止损');
assert.equal(vm.runInContext('brooksStatuses.cancelled',context),'失效');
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

async function testSeparateTrackingCursors(){
  const page=fs.readFileSync('tradingview/brooks_opening_signals.html','utf8');
  const tracking=page.slice(page.indexOf('function trackingKey('),page.indexOf('function fillPairs('));
  const latest={...plan,id:'latest',market:'SPOT:BTCUSDT',signalAt:step*200,checked:step*200};
  const older={...plan,id:'older',market:latest.market,signalAt:step};
  const cursors=[];
  let saved=[older,latest];
  Object.assign(context,{
    URLSearchParams,
    localStorage:{getItem:()=>JSON.stringify(saved),setItem:(_,json)=>{saved=JSON.parse(json);}},
    fetch: async url=>{
      const after=Number(new URLSearchParams(url.split('?')[1]).get('after'));
      cursors.push(after);
      const points=after===latest.checked?[bar(201,100,107,99)]:[];
      return {ok:true,json:async()=>({points})};
    },
    daysByMinutes:{5:1},request:1,drawPlans:()=>{},get:()=>({}),trackingNotes:new Map(),
  });
  await vm.runInContext(`${tracking}\ntrackSavedPlans([{key:'SPOT:BTCUSDT',pair:'BTCUSDT'}],1)`,context);
  assert.deepEqual(cursors,[older.checked,latest.checked]);
  assert.equal(saved[0].status,'pending');
  assert.equal(saved[1].status,'target');
}

testSeparateTrackingCursors().then(()=>{
  console.log('PASS: Brooks trigger/exit ordering and independent tracking cursors');
}).catch(error=>{console.error(error);process.exitCode=1;});
