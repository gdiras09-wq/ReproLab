import { explain } from './analysis.mjs';
const escape = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function timeline(timing) {
  if (!timing) return '<small>No recorded timing available.</small>';
  const end = Math.max(...timing.map(r=>r.start+r.duration));
  return '<h2>Recorded requests</h2><small>Open a row to inspect timing relative to the first request.</small>' +
    timing.map(({start,duration},i)=>`<details class="lane">
      <summary>#${i} <span class="track"><i style="left:${100*start/end}%;width:${100*duration/end}%"></i></span> ${Math.round(duration)} ms</summary>
      Started at +${start.toFixed(1)} ms · Finished at +${(start+duration).toFixed(1)} ms
    </details>`).join('');
}
export function report(scenario, trials, summary) {
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ReproLab • Response order</title>
<style>
body{margin:6vh auto;padding:0 5%;max-width:820px;font:17px/1.6 system-ui;background:#101622;color:#eef4ff}
header{color:#67e8cb;font:bold 14px monospace;letter-spacing:2px}
h1{font-size:clamp(28px,6vw,44px);line-height:1.1}
p,details{padding:18px;background:#1b2537;border-radius:12px;overflow-wrap:anywhere}
summary{cursor:pointer}table{border-collapse:collapse;width:100%;text-align:left}
td,th{padding:12px;border-bottom:1px solid #344258}
.Pass{color:#67e8cb}.Mismatch{color:#ffa48e}small{color:#b3bfda}
.lane{margin:6px 0;padding:10px;font:14px/2 monospace}
.track{display:inline-block;position:relative;width:60%;height:12px;background:#334156;border-radius:4px}
i{position:absolute;background:#67e8cb;height:100%;min-width:2px;border-radius:4px}
.lane[open] i{background:#ffa48e}h2{margin-bottom:8px}label{cursor:pointer}
body:has(#mismatches:checked) tbody tr:not(:has(.Mismatch)){display:none}
</style><header>REPROLAB / 1.0 RC2</header><h1>Response order analysis</h1>
<p><strong>${escape(summary)}</strong><br>${escape(explain(scenario,trials))}</p>
${timeline(scenario.timing)}
<details open><summary>${scenario.steps.length} actions · ${scenario.responses.length} API calls</summary>
<ol start="0">${scenario.responses.map(r=>'<li>GET '+escape(r.path.split('?')[0])+' · '+(r.processed?'DOM marker':'150 ms delay')+'</li>').join('')}</ol>
Check text at <code>${escape(scenario.selector)}</code></details>
<h2>Experiments</h2>
<label><input id="mismatches" type="checkbox"> Show mismatches only</label>
<table><thead><tr><th>Delivery order</th><th>Result</th></tr></thead><tbody>
${trials.map(t=>'<tr><td>'+t.order.join(' → ')+'</td><td class="'+t.status+'">'+t.status+(t.reason?' · '+escape(t.reason):'')+'</td></tr>').join('')}
</tbody></table><small>Numbers follow request start order. Each row is one initial trial. A mismatch indicates different text, not proof of the exact cause.</small></html>`;
}
