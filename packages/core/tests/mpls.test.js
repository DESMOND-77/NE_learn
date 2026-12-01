import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mplsOperation} from '../src/mpls.js';
test('pile MPLS : ajout, remplacement, retrait et fond de pile',()=>{
  let r=mplsOperation([],'push',100);assert.deepEqual(r.labels,[{value:100,bottomOfStack:true}]);
  r=mplsOperation(r.stack,'push',200);assert.deepEqual(r.labels,[{value:200,bottomOfStack:false},{value:100,bottomOfStack:true}]);
  r=mplsOperation(r.stack,'swap',300);assert.deepEqual(r.stack,[300,100]);
  r=mplsOperation(r.stack,'pop');assert.deepEqual(r.labels,[{value:100,bottomOfStack:true}]);
  r=mplsOperation(r.stack,'pop');assert.deepEqual(r.stack,[]);
});
test('pile : rejet des opérations invalides et labels réservés',()=>{
  assert.throws(()=>mplsOperation([],'pop'));assert.throws(()=>mplsOperation([],'swap',20));
  for(const n of ['',15,1048576,-1,2.5,Infinity]) assert.throws(()=>mplsOperation([],'push',n));
  assert.throws(()=>mplsOperation(Array(8).fill(16),'push',20));assert.throws(()=>mplsOperation([],'unknown'));
});
