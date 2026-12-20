import {test} from 'node:test';
import assert from 'node:assert/strict';
import {replay} from '../src/replay.mjs';
import {summarize} from '../studio/summary.mjs';

const scenario={path:'/',steps:[],selector:'output',
  responses:['/one','/two'].map(path=>({path,processed:'span',json:{}}))};
function fixture(delay){
  const routes=[],delivered=[];
  const page={
    setDefaultTimeout(){},
    route(match,handler){routes.push(handler);},
    goto(){
      const send=i=>routes[i]({request:()=>({method:()=>'GET'}),fulfill:()=>delivered.push(i)});
      send(0);
      if(delay!==null) setTimeout(()=>send(1),delay);
    },
    locator(){return {waitFor(){},innerText:()=>delivered.join(',')};}
  };
  return page;
}
test('full replay waits for a request delayed beyond the short minimization probe',async()=>{
  assert.equal(await replay(fixture(850),'http://localhost',scenario,[1,0]),'1,0');
});
test('missing requests report only counts and timeout',async()=>{
  await assert.rejects(replay(fixture(null),'http://localhost',scenario,[0,1],30),{
    message:'Missing concurrent requests',detail:'Received 1 of 2 expected requests within 30 ms after the last action.'
  });
});
test('blocked worker requires review even when HTTP succeeded with no page errors',()=>{
  const report={diagnostics:[],consoleErrors:0,exceptions:0,failed:0,httpErrors:[],status:200};
  assert.equal(summarize(report).review,false);
  assert.equal(summarize({...report,workerBlocked:true}).review,true);
});
