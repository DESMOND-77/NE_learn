import {test} from 'node:test';
import assert from 'node:assert/strict';
import {capacityPlan,availabilityPlan} from '../src/engineering.js';
test('capacité : utilisation, réserve et capacité minimale',()=>{
  const r=capacityPlan({trafficMbps:70,capacityMbps:100,reservePercent:20});
  assert.equal(r.utilizationPercent,70);assert.equal(r.usableMbps,80);assert.equal(r.requiredMbps,87.5);assert.equal(r.withinTarget,true);
  assert.equal(capacityPlan({trafficMbps:90,capacityMbps:100,reservePercent:20}).withinTarget,false);
});
test('disponibilité : hypothèses et unités',()=>{
  const r=availabilityPlan({uptimeHours:999,repairHours:1,horizonHours:1000});
  assert.equal(r.availabilityPercent,99.9);assert.ok(Math.abs(r.expectedDowntimeHours-1)<1e-9);
  assert.equal(availabilityPlan({uptimeHours:1,repairHours:0}).availabilityPercent,100);
});
test('données manquantes, non finies ou hors domaine rejetées',()=>{
  for(const x of ['',null,Infinity,-1]) assert.throws(()=>capacityPlan({trafficMbps:x,capacityMbps:100,reservePercent:20}));
  assert.throws(()=>capacityPlan({trafficMbps:0,capacityMbps:0,reservePercent:20}));
  assert.throws(()=>capacityPlan({trafficMbps:1,capacityMbps:1,reservePercent:100}));
  assert.throws(()=>availabilityPlan({uptimeHours:0,repairHours:1}));
});
