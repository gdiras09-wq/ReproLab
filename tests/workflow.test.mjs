import test from 'node:test';
import assert from 'node:assert/strict';
import {score,validatePlan,pathFailure} from '../src/workflow.mjs';

const origin='http://127.0.0.1:9999';
test('path diagnostics hide queries, fragments and external destinations',()=>{
  const start=new URL(origin);
  const note=pathFailure(start,'/cashier/?user=private',origin+'/admin/#private');
  assert.match(note,/Expected \/cashier\/ · Actual \/admin\//);
  assert.doesNotMatch(note,/private/);
  assert.doesNotMatch(pathFailure(start,'/','https://example.org/private'),/example|private/);
});
const plan={url:'http://localhost:3000',steps:[{action:'path',target:'/list'}]};
test('form checks count as outcomes even without click steps',()=>{
  const {steps}=validatePlan({...plan,steps:[{action:'visible',target:'form'},{action:'required',target:'#name'}]},origin);
  assert.deepEqual(score(steps.map((s,i)=>({...s,status:i?'Failed':'Passed'}))),{passed:1,planned:2,percent:50});
});
test('requires a bounded local workflow with expected outcomes',()=>{
  assert.equal(validatePlan(plan,origin).visual,false);
  for(const change of [{url:origin},{url:'https://example.org'},{steps:[]},
    {steps:Array(21).fill(plan.steps[0])},{steps:[{action:'click',target:'#go'}]},
    {steps:[{action:'visit',target:'//example.org'},...plan.steps]},
    {steps:[{action:'text',target:'p',value:''}]}]){
    assert.throws(()=>validatePlan({...plan,...change},origin));
  }
});
test('counts skipped outcomes and excludes actions from workflow scores',()=>{
  const result=score([{action:'click',status:'Passed'},{action:'path',status:'Passed'},
    {action:'text',status:'Failed'},{action:'text',status:'Skipped'}]);
  assert.deepEqual(result,{passed:1,planned:3,percent:33});
});
