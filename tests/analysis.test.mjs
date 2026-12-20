import {test} from 'node:test';
import assert from 'node:assert/strict';
import {explain, issue, overlap} from '../src/analysis.mjs';
import {orders} from '../src/trace.mjs';
import {report} from '../src/report.mjs';

const scenario = {steps:[], responses:[0,1,2].map(i=>({path:'/secret?key='+i})),
  timing:[{start:0,duration:50},{start:10,duration:20},{start:20,duration:60}]};
const trials = orders([0,1,2]).map(order=>({order,actual:'PRIVATE_TEXT_493',status:order.at(-1)===2?'Pass':'Mismatch'}));

test('requires a shared window across all requests',()=>{
  assert.equal(overlap(scenario.timing),10);
  assert.equal(overlap([{start:0,duration:1},{start:1,duration:2}]),0);
  assert.equal(overlap(undefined),undefined);
});
test('hypothesis requires all permutations and consistent evidence',()=>{
  assert.match(explain(scenario,trials),/response 2 arrived last/);
  assert.doesNotMatch(explain(scenario,trials.slice(0,3)),/overwrite/);
  assert.match(explain(scenario,[...trials,{status:'Inconclusive'}]),/could not finish/);
  assert.match(explain(scenario,[{status:'Mismatch'}]),/baseline/);
});
test('draft omits inputs, response bodies, paths and actual values',()=>{
  const result = issue(scenario,trials,'Verified');
  assert.doesNotMatch(result,/secret|PRIVATE_TEXT_493/);
  assert.match(result,/0 → 2 → 1/);
});
test('timeline has one interactive row per response',()=>{
  const html = report(scenario,trials,'Verified');
  assert.equal(html.match(/class="lane"/g).length,3);
  assert.match(html,/Show mismatches only/);
  assert.doesNotMatch(html,/PRIVATE_TEXT_493|key=/);
});
