import {inspect} from './project.mjs';
import {summarize,compare,validateReport} from './summary.mjs';

const row=(root,label,value)=>{
  const div=node('div',null,'row');
  div.append(node('b',label),node('span',value));
  root.append(div);
};
$('pick').onclick=()=>$('folder').click();
$('folder').onchange=async()=>{
  const root=$('overview');
  root.textContent='Reading project metadata…';
  try {
    const info=await inspect(Array.from($('folder').files));
    root.replaceChildren(node('h2',info.name));
    row(root,'Files inspected',info.total);
    row(root,'Languages',info.languages.join(', ')||'Unknown');
    row(root,'Tools detected',info.stack.join(', ')||'No matching framework');
    row(root,'JS / PHP dependencies',info.dependencies+' declarations');
    row(root,'Test files',info.tests+' by filename');
    row(root,'Playwright',info.configs?info.configs+' config file(s)':info.playwright?'Dependency found':'No config or dependency detected');
    if(info.starts.length){
      root.append(node('h2','Available start scripts'),node('p','Review the scripts in your project before running one in its folder.'));
      for(const start of info.starts) root.append(node('code',start),node('br'));
    }
    for(const warning of info.warnings) root.append(node('p',warning));
    if(info.traces.length){
      root.append(node('h2','Test recordings'));
      for(const file of info.traces){
        const b=node('button','Preview '+file.webkitRelativePath);
        b.onclick=()=>{location.hash='traces';upload(file).catch(error);};
        root.append(b);
      }
    } else root.append(node('p','No Playwright trace found. You can still check a running local page.'));
  } catch(e){root.textContent=e.message;}
  $('folder').value='';
};
const feedback=$('checkStatus');
let previous;
const mode=r=>r.realtime?.enabled?'Socket.IO allowed':'Restricted';
function comparison(root,a,b){
  const panel=node('div','', 'compare');
  panel.append(node('strong','Before → After'),node('p',mode(a)+' → '+mode(b)));
  for(const [label,x,y] of [['Metric','Before','After'],...compare(a,b)]){
    const line=node('div',null,'contrast');
    line.append(node('span',label),node('span',x),node('span',y));
    panel.append(line);
  }
  panel.append(node('small','A single load can vary. Differences alone do not prove a fix.'));
  root.append(panel);
}
async function compareFiles(){
  const root=$('comparison');
  root.replaceChildren();
  const files=[$('before').files[0],$('after').files[0]];
  if(!files.every(Boolean)) return;
  try{
    if(files.some(f=>f.size>4194304)) throw new Error('Select reports under 4 MiB each.');
    const [a,b]=await Promise.all(files.map(async f=>validateReport(JSON.parse(await f.text()))));
    comparison(root,a,b);
  }catch(e){root.textContent=e instanceof SyntaxError?'Invalid JSON report.':e.message;}
}
$('before').onchange=$('after').onchange=compareFiles;

function overview(output,result){
  const {review,independent,blockedConsole,socketBlocks}=summarize(result);
  const flagged=result.screens?.some(screen=>screen.total);
  output.replaceChildren(node('h2',review || flagged?'Review these signals':result.blocked?'Only check restrictions observed':'No errors observed on load'));
  const live=result.realtime;
  if(result.workerBlocked) output.append(node('p','Service worker registration was blocked. The page may be blank or incomplete even with HTTP 200. Compare it in a normal browser before relying on these results.','summary-note'));
  const panel=node('div',null,'summary-note');
  panel.append(node('strong',live?.detected?'Socket.IO endpoint detected':mode(result)+' check'));
  panel.append(node('p',blockedConsole+' of '+result.consoleErrors+' console errors matched blocked requests. '+independent+' unmatched.'));
  if(live?.detected){
    panel.append(node('p',socketBlocks+' blocked operations · '+live.pollingOK+' successful polling responses · '+live.websockets+' WebSocket attempts.'));
    panel.append(node('small',live.received?'Received a WebSocket message. App-level behavior needs a separate test.':
      live.enabled?'No WebSocket message observed in this short window. Polling may still work.':
      'Real-time delivery was restricted. To compare, enable local Socket.IO on a trusted test app and check again.'));
  }
  output.append(panel);
}
function layoutReport(root,result){
  const {timing,screens}=result;
  if(screens){
    root.append(node('h2','Layout checks'));
    const first=screens.find(s=>s.total);
    for(const s of screens){
      const group=node('details',null,'signals');
      group.open=s===first;
      const label=s.total?s.total+' to review':'No flags';
      group.append(node('summary',s.name+' · '+s.width+' × '+s.height+' · '+label));
      const coverage=node('div',null,'signal');
      coverage.append(node('small',s.tested+' of '+s.buttons+' button centers tested · '+s.fields+' fields · '+s.links+' links · '+s.images+' images'));
      if(s.required) coverage.append(node('small',s.invalidRejected+' of '+s.required+' required fields flagged empty values on detached copies.'));
      group.append(coverage);
      for(const item of s.findings){
        const card=node('article',null,'signal Warning');
        card.append(node('b',item.area),node('code',item.selector),node('p',item.message),node('strong','Next step'),node('span',item.fix));
        group.append(card);
      }
      if(s.total>s.findings.length) group.append(node('small','Showing the first '+s.findings.length+' findings.'));
      root.append(group);
    }
    root.append(node('small','Review flags manually. A blocked resource can affect every size. This check does not verify clicks, other pages, sign-in or server validation.'));
  }
  if(timing){
    const panel=node('details',null,'signals');
    panel.append(node('summary','Initial load · Performance'));
    const body=node('div',null,'signal');
    for(const [label,ms] of [['Response start',timing.responseStartMs],['First contentful paint',timing.firstPaintMs],['DOM ready',timing.domReadyMs],['Longest resource',timing.longestResourceMs]])
      row(body,label,ms==null?'Unavailable':ms+' ms');
    row(body,'Resources observed',timing.resources);
    body.append(node('small','One desktop load before resizing. Repeat under similar conditions to compare.'));
    panel.append(body);
    root.append(panel);
  }
}
function showDiagnostics(root,result){
  const entries=result.diagnostics && summarize(result).groups;
  if(!entries){
    root.append(node('p','This server returns counts only. Start the latest ReproLab dashboard to see details.'));
    return;
  }
  const groups=[
    ['Errors to investigate',entries.filter(e=>e.severity==='Error')],
    ['Warnings to review',entries.filter(e=>e.severity==='Warning')],
    ['Blocked by ReproLab',entries.filter(e=>e.kind==='Blocked')]
  ];
  for(const [title,items] of groups){
    if(!items.length) continue;
    const group=node('details',null,'signals');
    group.open=items[0].kind!=='Blocked';
    const total=items.reduce((n,e)=>n+e.count,0);
    group.append(node('summary',title+' · '+total+(total>items.length?' in '+items.length+' groups':'')));
    for(const entry of items){
      const card=node('article',null,'signal '+entry.severity);
      const location=[entry.source,entry.line,entry.column].filter(Boolean).join(':');
      card.append(node('b',[entry.severity,entry.kind,entry.method,entry.type,entry.count>1?'× '+entry.count:''].filter(Boolean).join(' · ')));
      card.append(node('code',entry.message));
      if(location) card.append(node('small',location));
      for(const line of new Set(entry.relatedConsole)) card.append(node('small','Related console message · '+line));
      card.append(node('p',entry.explanation),node('strong','Next step'),node('span',entry.suggestion));
      group.append(card);
    }
    root.append(group);
  }
}
function ready(){
  if($('checkButton').disabled) return;
  feedback.className='';
  feedback.textContent=$('record').checked
    ? 'Recording enabled. Enter the local app URL and click Check page. A ZIP download will appear after the check.'
    : 'Click Check page to run without a recording.';
}
$('record').onchange=ready;
$('pageURL').oninput=ready;
$('check').onsubmit=async e=>{
  e.preventDefault();
  const output=$('findings');
  const input=$('pageURL');
  const raw=input.value.trim();
  if(/^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(raw)) input.value='http://'+raw;
  let target;
  try {target=new URL(input.value);} catch {}
  if(!target || !['http:','https:'].includes(target.protocol) || !['localhost','127.0.0.1','[::1]'].includes(target.hostname) ||
      target.username || target.password || target.port===location.port) {
    feedback.className='Mismatch';
    feedback.textContent=raw?'Use the local URL of your running project, not the ReproLab address.':'Enter your project URL first. Start your app and copy its localhost address from your browser.';
    input.focus();
    return;
  }
  output.replaceChildren();
  feedback.className='';
  const recording=$('record').checked;
  const layout=$('layout').checked;
  $('layout').disabled=true;
  const socket=$('socket').checked;
  $('socket').checked=false;
  $('socket').disabled=true;
  const began=Date.now();
  const update=()=>{feedback.textContent=(recording?'Checking and recording':'Checking page')+' in the background · '+Math.floor((Date.now()-began)/1000)+' s';};
  update();
  const timer=setInterval(update,1000);
  input.disabled=$('record').disabled=true;
  $('checkButton').textContent='Checking…';
  $('checkButton').disabled=true;
  try{
    const params=new URLSearchParams({url:input.value,record:recording?'yes':'no',socket:socket?'yes':'no',layout:layout?'yes':'no'});
    const result=await (await api('/check?'+params,'')).json();
    feedback.className='Pass';
    feedback.textContent=result.recorded?'Check complete. Download your recording below.':'Check complete. Results are below.';
    overview(output,result);
    if(previous?.url===target.href) comparison(output,previous.result,result);
    previous={url:target.href,result};
    row(output,'Page response','HTTP '+result.status);
    row(output,'Load event',result.loadMs+' ms');
    row(output,'JS exceptions',result.exceptions);
    row(output,'Console errors',result.consoleErrors);
    row(output,'HTTP errors',result.httpErrors.length);
    row(output,'Failed requests',result.failed);
    row(output,'Blocked by check',result.blocked);
    if(result.linkedConsole) output.append(node('small',result.linkedConsole+' console message(s) grouped by matching request URL. Counts can overlap.'));
    if(result.blocked) output.append(node('p','Blocked requests are excluded from failed requests. Some page errors may still be side effects of blocking.'));
    showDiagnostics(output,result);
    layoutReport(output,result);
    output.append(node('small','Check messages and file paths for private data before sharing this report.'));
    const exportResult=node('button','↓ JSON report');
    exportResult.onclick=()=>{
      const link=node('a');
      link.href=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
      link.download='page-check.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
    };
    output.append(exportResult);
    if(result.recorded){
      const b=node('button','↓ Recording ZIP');
      b.onclick=()=>download(result,'zip').catch(e=>output.append(node('p',e.message)));
      output.prepend(b);
      output.append(node('p','Open this recording in Playwright Trace Viewer. It has no test assertion for response-order replay.'));
    }
  } catch(err){
    feedback.className='Mismatch';
    if(err.message==='Failed to fetch'){
      feedback.textContent='Dashboard disconnected. Restart ReproLab with npm start and open the newly printed address.';
    } else if(err.message==='Start the app and check the local port.'){
      feedback.textContent='Connection refused at '+target.origin+'. Start your project in its own terminal, verify the page opens in your browser, then try again. No recording was saved.';
    } else feedback.textContent=err.message;
  } finally {
    clearInterval(timer);
    input.disabled=$('record').disabled=$('checkButton').disabled=$('socket').disabled=$('layout').disabled=false;
    $('checkButton').textContent='Check page';
  }
};
