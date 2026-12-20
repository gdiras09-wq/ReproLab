import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {diagnostics,redact,stackLocation} from '../src/diagnostics.mjs';

const url='http://localhost:3000/admin/main.js?token=private-value';
const request=()=>({url:()=>url,resourceType:()=> 'fetch',method:()=> 'GET',failure:()=>({errorText:'net::ERR_CONNECTION_RESET'})});
const message=(text)=>({type:()=> 'error',text:()=>text,location:()=>({url,lineNumber:7,columnNumber:4})});

test('blocked events and network failures are exclusive, even with the same URL',()=>{
  const page=new EventEmitter(), log=diagnostics(page);
  const blocked=request();
  log.block(blocked,'Different origin');
  page.emit('requestfailed',blocked);
  page.emit('requestfailed',request());
  page.emit('console',message('Failed to load resource: net::ERR_FAILED'));
  const result=log.finish();
  assert.equal(result.blocked,1);
  assert.equal(result.failed,1);
  assert.equal(result.linkedConsole,0);
  assert.equal(result.diagnostics.length,3);
  assert.equal(result.diagnostics[1].message,'net::ERR_CONNECTION_RESET');
});
test('matches resource messages by URL while preserving independent console errors',()=>{
  const page=new EventEmitter(), log=diagnostics(page);
  page.emit('console',message('Failed to load resource: net::ERR_FAILED'));
  page.emit('console',message('Example console error'));
  log.block(request(),'Different origin');
  log.socket('ws://localhost:3000/live?key=private-value');
  const result=log.finish();
  assert.equal(result.linkedConsole,1);
  assert.equal(result.consoleErrors,2);
  assert.equal(result.diagnostics[0].relatedConsole.length,1);
  assert.equal(result.diagnostics[0].severity,'Info');
  assert.equal(result.diagnostics[2].line,8);
  assert.equal(result.diagnostics[2].column,5);
  assert.doesNotMatch(JSON.stringify(result),/private-value/);
});
test('preserves stack positions, removes URL credentials and common private fields',()=>{
  assert.deepEqual(stackLocation('Error: bad\n    at render ('+url+':12:31)'),{
    source:'http://localhost:3000/admin/main.js',line:12,column:31
  });
  assert.doesNotMatch(redact('https://user:secret@test.local/path?email=private token=private password="private data" private@demo.com'),/private|secret/);
});
test('HTTP diagnostics include response status and guidance without reading bodies',()=>{
  const page=new EventEmitter(),log=diagnostics(page);
  for(const status of [200,403,404,503]) page.emit('response',{status:()=>status,request});
  const results=log.finish();
  assert.deepEqual(results.diagnostics.map(e=>e.severity),['Warning','Warning','Error']);
  assert.match(results.diagnostics[0].suggestion,/sign-in/);
  assert.match(results.diagnostics[2].suggestion,/server log/);
});
