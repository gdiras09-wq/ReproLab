const esc = text=>String(text??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function dashboard(rows,replay) {
  const groups = Object.entries(Object.groupBy(rows,r=>r.status));
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ReproLab · Investigation dashboard</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0d1421;color:#eef4ff;font:16px/1.5 system-ui}
main{width:min(1060px,92%);margin:5vh auto}header,nav,article{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header{color:#5ce1c8;letter-spacing:2px;font:600 13px monospace}header span{margin-left:auto;color:#aec2df}
h1{font-size:clamp(30px,5vw,50px);letter-spacing:-.045em;margin:.5em 0 .1em}
p,small{color:#acbdd6;margin:0 0 12px}nav{margin:30px 0 18px}
button,input{font:inherit;color:inherit;background:#192639;border:1px solid #344761;border-radius:8px;padding:9px 14px}
button{cursor:pointer}button[aria-pressed=true]{color:#052923;background:#67e8cb}input{margin-left:auto;max-width:100%}
article{padding:20px;border-bottom:1px solid #2b3a50;background:#131e30}
article[hidden]{display:none}article div{flex:1 1 380px;min-width:0;overflow-wrap:anywhere}
article p{margin:5px 0 0;font-size:14px}article b{font:600 14px monospace;min-width:115px;color:#97c6ff}
.Passed{color:#67e8cb}.Error,.Reproduced,.Inconclusive{color:#ffae89}.Skipped{color:#c6b7fc}
a{color:#82e8db;text-underline-offset:4px}footer{padding:18px 0;color:#acbdd6}
</style><main><header>REPROLAB / 1.0 RC2 <span>${replay?'LOCAL REPLAY':'OFFLINE PREVIEW'}</span></header>
<h1>Trace investigations</h1><p>${replay?'Each replay uses an isolated browser context.':'No browser actions ran. Supply --base-url to replay against a local app.'}</p>
<nav><button aria-pressed="true" data-key="">All · ${rows.length}</button>
${groups.map(([s,list])=>'<button aria-pressed="false" data-key="'+s+'">'+s+' · '+list.length+'</button>').join('')}
<input type="search" placeholder="Find a trace…" aria-label="Filter by filename"></nav>
${rows.map(r=>`<article data-status="${r.status}"><b class="${r.status}">${r.status}</b>
<div><strong>${esc(r.file)}</strong><br><small>${esc(r.stats)}</small><p>${esc(r.note)}</p></div>
${r.report?'<a href="'+esc(r.report)+'">Report ↗</a>':''}
${r.status==='Reproduced'?'<a href="'+r.id+'.issue.md">Draft</a><a download href="'+r.id+'.spec.mjs">Test ↓</a>':''}</article>`).join('')}
<footer aria-live="polite"></footer></main>
<script>
const buttons=document.querySelectorAll('button'), input=document.querySelector('input');
function filter(){
  const key=document.querySelector('[aria-pressed=true]').dataset.key;
  let shown=0;
  for(const row of document.querySelectorAll('article')){
    row.hidden=!!(key&&key!==row.dataset.status)||!row.querySelector('strong').textContent.toLowerCase().includes(input.value.toLowerCase());
    if(!row.hidden) shown++;
  }
  document.querySelector('footer').textContent=shown+' of ${rows.length} traces shown';
}
for(const button of buttons)button.onclick=()=>{for(const b of buttons)b.setAttribute('aria-pressed',b===button);filter()};
input.oninput=filter;filter();
</script></html>`;
}
