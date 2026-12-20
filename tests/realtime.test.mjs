import test from 'node:test';
import assert from 'node:assert/strict';
import {realtime} from '../src/realtime.mjs';
import {summarize,validateReport,compare} from '../studio/summary.mjs';

const origin=new URL('http://localhost:3000/admin/');
const req=(path,method='POST')=>({url:()=>new URL(path,origin).href,method:()=>method});
const path='/socket.io/?transport=polling';

test('only explicitly allowed local polling POSTs pass',()=>{
  const restricted=realtime(origin,false);
  assert.equal(restricted.allow(req(path)),false);
  assert.equal(restricted.allow(req(path,'GET')),true);
  const enabled=realtime(origin,true);
  assert.equal(enabled.allow(req(path)),true);
  for(const other of ['/save','/socket.io/private?transport=polling','/socket.io/','http://localhost:4000'+path,'https://localhost:3000'+path])
    assert.equal(enabled.allow(req(other)),false);
  assert.equal(enabled.allow(req(path,'DELETE')),false);
  assert.equal(enabled.stats.posts,1);
});
test('other WebSocket paths and origins stay blocked',()=>{
  const live=realtime(origin,true);
  for(const u of ['ws://localhost:3000/app','ws://localhost:4000/socket.io/','wss://localhost:3000/socket.io/'])
    assert.equal(live.socket({url:()=>u}),false);
});
test('four polling POSTs and two sockets collapse into two groups without losing counts',()=>{
  const before={status:200,exceptions:0,consoleErrors:4,failed:0,blocked:6,loadMs:991,httpErrors:[],diagnostics:
    Array.from({length:6},(_,i)=>i<4?
      {kind:'Blocked',source:'http://localhost:3000/socket.io/',type:'xhr',method:'POST',relatedConsole:['ERR_FAILED']}:
      {kind:'Blocked',source:'ws://localhost:3000/socket.io/',type:'websocket'})};
  const summary=summarize(validateReport(before));
  assert.deepEqual(summary.groups.map(g=>g.count),[4,2]);
  assert.equal(summary.blockedConsole,4);
  assert.equal(summary.review,false);
  assert.equal(summarize({...before,consoleErrors:5}).review,true);
  const after={...before,blocked:0,consoleErrors:0,diagnostics:[]};
  assert.deepEqual(compare(before,after).at(-1),['Socket.IO blocks',6,0]);
  assert.throws(()=>validateReport({}),/JSON/);
});
test('HTTP failures still warrant review even with linked console output',()=>{
  assert.equal(summarize({diagnostics:[],consoleErrors:0,httpErrors:[{status:500}]}).review,true);
});
