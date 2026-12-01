import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opticalLinkBudget, radioLinkBudget } from '../src/link-budget.js';

const optical = {txDbm:0,fiberKm:20,attenuationDbPerKm:0.25,connectorLossDb:1,spliceLossDb:0.5,otherLossDb:0.5,receiverSensitivityDbm:-18,receiverMaxDbm:-3};
const radio = {frequencyGHz:2.4,distanceKm:1,txDbm:20,txGainDbi:10,rxGainDbi:10,otherLossDb:2,receiverSensitivityDbm:-80};
const near = (a,b,tol=0.01) => assert.ok(Math.abs(a-b)<tol, `${a} ≠ ${b}`);
test('bilan optique : pertes, marges et plage de réception',()=>{
  const r=opticalLinkBudget(optical);
  assert.equal(r.fiberLossDb,5);assert.equal(r.totalLossDb,7);assert.equal(r.rxDbm,-7);
  assert.equal(r.sensitivityMarginDb,11);assert.equal(r.overloadMarginDb,4);assert.equal(r.withinReceiverRange,true);
  assert.equal(opticalLinkBudget({...optical,txDbm:10}).withinReceiverRange,false);
  assert.equal(opticalLinkBudget({...optical,fiberKm:80}).withinReceiverRange,false);
});
test('radio : Friis à 2,4 GHz sur 1 km et marge',()=>{
  const r=radioLinkBudget(radio); near(r.freeSpaceLossDb,100.05);near(r.rxDbm,-62.05);near(r.sensitivityMarginDb,17.95);
  near(radioLinkBudget({...radio,distanceKm:2}).freeSpaceLossDb-r.freeSpaceLossDb,6.0206);
});
test('valeurs absentes, non finies et physiquement invalides refusées',()=>{
  for(const value of ['',null,NaN,Infinity,-1]) assert.throws(()=>radioLinkBudget({...radio,distanceKm:value}));
  assert.throws(()=>opticalLinkBudget({...optical,connectorLossDb:-1}));
  assert.throws(()=>opticalLinkBudget({...optical,receiverSensitivityDbm:-2,receiverMaxDbm:-5}));
});
