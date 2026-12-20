import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8, unzipSync, strFromU8 } from 'fflate';
import {overlap} from '../src/analysis.mjs';
import { importTrace, orders } from '../src/trace.mjs';
import { report } from '../src/report.mjs';

function trace(withCheck = true, extra = []) {
  const before = (method,params) => ({type:'before',method,params});
  const lines = rows => strToU8(rows.map(r=>JSON.stringify(r)).join('\n'));
  const actions = [before('goto',{url:'http://localhost/search'}),
    before('fill',{selector:'#q',value:'hello'}),
    before('click',{selector:'#button'}),...extra.map(([name,p])=>before(name,p))];
  if (withCheck) actions.push(before('expect',{selector:'#result',expression:'to.have.text',
    expectedText:[{string:'latest'}]}));
  return zipSync({
    '0-trace.trace':lines(actions),
    '0-trace.network':lines([2,1].map(i=>({snapshot:{
      _monotonicTime:i,request:{url:'http://localhost/api?q='+i,method:'GET'},
      response:{status:200,content:{mimeType:'application/json',_sha1:'body'}}
    }}))),
    'resources/body':strToU8('{"ok":true}')
  });
}

test('HAR durations use matching start times even when trace events lag',()=>{
  const zip=unzipSync(trace());
  const entries=strFromU8(zip['0-trace.network']).split('\n').map(line=>JSON.parse(line));
  const load=()=>{
    zip['0-trace.network']=strToU8(entries.map(e=>JSON.stringify(e)).join('\n'));
    return importTrace(zipSync(zip)).timing;
  };
  Object.assign(entries[1].snapshot,{startedDateTime:'2026-01-01T00:00:00.000Z',time:1353,_monotonicTime:9401});
  Object.assign(entries[0].snapshot,{startedDateTime:'2026-01-01T00:00:01.524Z',time:27,_monotonicTime:10539});
  assert.equal(overlap(load()),-171);
  delete entries[0].snapshot.startedDateTime;
  assert.equal(overlap(load()),27);
});

test('out-of-order responses keep their recorded readiness markers after sorting',()=>{
  const data=importTrace(trace(true,[
    ['waitForSelector',{state:'attached',selector:'#done-two'}],
    ['waitForSelector',{state:'attached',selector:'#done-one'}]
  ]));
  assert.deepEqual(data.responses.map(r=>[r.path,r.processed]),[
    ['/api?q=1','#done-one'],['/api?q=2','#done-two']
  ]);
});

test('imports a numbered context archive in request start order',()=>{
  const data = importTrace(trace());
  assert.equal(data.expected,'latest');
  assert.equal(data.responses[0].path,'/api?q=1');
  assert.deepEqual(data.responses[1].json,{ok:true});
  assert.deepEqual(data.steps,[{fill:'#q',value:'hello'},{click:'#button'}]);
});
test('requires a text assertion',()=>{
  assert.throws(()=>importTrace(trace(false)), /toHaveText/);
});
test('imports dropdown, keyboard and checkbox actions',()=>{
  const data = importTrace(trace(true,[
    ['selectOption',{selector:'#docs',options:[{label:'Second'}]}],
    ['press',{selector:'#q',key:'Enter'}],
    ['check',{selector:'#agree'}],
    ['uncheck',{selector:'#agree'}]
  ]));
  assert.deepEqual(data.steps.slice(2),[
    {selectOption:'#docs',options:[{label:'Second'}]},
    {press:'#q',key:'Enter'}, {check:'#agree'}, {uncheck:'#agree'}
  ]);
});
test('enumerates every order once and starts with control',()=>{
  for (const [n,total] of [[2,2],[3,6],[4,24]]) {
    const indexes = Array.from({length:n},(_,i)=>i);
    const runs = orders(indexes);
    assert.deepEqual(runs[0],indexes);
    assert.equal(new Set(runs.map(String)).size,total);
    assert.equal(runs.length,total);
  }
});
test('report escapes selectors and omits query values and input text',()=>{
  const data = importTrace(trace());
  data.selector = '<img src=x>';
  const html = report(data, [], 'Preview');
  assert.doesNotMatch(html, /<img|hello|q=1/);
  assert.match(html, /&lt;img/);
});
