import { unzipSync, strFromU8 } from 'fflate';

export function importTrace(bytes) {
  let total = 0;
  const zip = unzipSync(bytes, {filter:entry => {
    if (!/\.(trace|network)$|^resources\//.test(entry.name)) return false;
    total += entry.originalSize;
    if (total > 128 * 1024 ** 2) throw new Error('Trace exceeds 128 MiB expanded limit');
    return true;
  }});
  const names = Object.keys(zip).filter(k => k.endsWith('.network'));
  if (names.length !== 1) throw new Error('Expected one browser context with a .network file');
  const read = name => strFromU8(zip[name]).split('\n').filter(Boolean).map(line => JSON.parse(line));
  const events = read(names[0].replace(/\.network$/, '.trace'));
  const actions = events.filter(e => e.type === 'before');
  const pages = actions.filter(e => e.method === 'goto');
  if (pages.length !== 1) throw new Error('Expected one page.goto in trace');
  const url = new URL(pages[0].params.url);
  const checks = actions.filter(e => e.method === 'expect' && !e.params.isNot &&
    e.params.expression === 'to.have.text' && e.params.expectedText?.length === 1 &&
    typeof e.params.expectedText[0].string === 'string' && e.params.selector);
  const check = checks.find(e => events.some(a => a.type === 'after' && a.callId === e.callId && a.error)) ?? checks.at(-1);
  if (!check) throw new Error('Record a locator.toHaveText("expected") assertion in the trace');
  const steps = [];
  const waits = [];
  for (const e of actions.slice(0, actions.indexOf(check))) {
    const p = e.params;
    if (e.method === 'fill') steps.push({fill:p.selector, value:p.value});
    else if (e.method === 'click') steps.push({click:p.selector});
    else if (e.method === 'dispatchEvent' && p.type === 'click') steps.push({emitClick:p.selector});
    else if (e.method === 'waitForSelector' && p.state === 'attached') waits.push(p.selector);
    else if (e.method === 'selectOption' && p.options?.length)
      steps.push({selectOption:p.selector, options:p.options.map(o=>o.valueOrLabel ?? o)});
    else if (['check','uncheck'].includes(e.method)) steps.push({[e.method]:p.selector});
    else if (e.method === 'press') steps.push({press:p.selector,key:p.key});
    else if (['selectOption','type','setInputFiles','evaluateExpression'].includes(e.method))
      throw new Error('Unsupported trace action: ' + e.method);
  }
  const requests = read(names[0]).map(e => e.snapshot).filter(s =>
    s?.request.method === 'GET' && s.response.status === 200 &&
    s.response.content.mimeType?.includes('json') && new URL(s.request.url).origin === url.origin &&
    (check.startTime == null || s._monotonicTime == null || s._monotonicTime <= check.startTime));
  if (requests.length < 2 || requests.length > 4) throw new Error('Expected 2–4 same-origin JSON GET responses');
  // HAR durations belong to the HAR start clock. Trace event delivery can lag.
  // Fall back as a group so a recording never mixes time bases.
  const harStarts=requests.map(s=>Date.parse(s.startedDateTime));
  const useHar=harStarts.every(Number.isFinite);
  const responses = requests.map((s,i) => {
    const u = new URL(s.request.url);
    const body = s.response.content;
    const file = body._file ?? 'resources/' + body._sha1;
    if (!zip[file] && !body.text) throw new Error('Response body missing. Capture with snapshots enabled.');
    // Attached markers follow recorded response completion, before sorting by request start.
    return {path:u.pathname + u.search, json:JSON.parse(zip[file] ? strFromU8(zip[file]) : body.text),
      processed:waits.length===requests.length?waits[i]:undefined,
      start:useHar?harStarts[i]:s._monotonicTime, duration:s.time};
  }).sort((a,b) => a.start - b.start);
  const timing = responses.every(r=>Number.isFinite(r.start) && Number.isFinite(r.duration) && r.duration > 0)
    ? responses.map(r=>({start:r.start-responses[0].start, duration:r.duration})) : undefined;
  for (const r of responses) {
    delete r.start;
    delete r.duration;
  }
  return {fromTrace:true, path:url.pathname + url.search, steps, responses, timing,
    selector:check.params.selector, expected:check.params.expectedText[0].string.replace(/\s+/g,' ').trim()};
}

export function orders(items) {
  if (!items.length) return [[]];
  return items.flatMap(i => orders(items.filter(j => j !== i)).map(rest => [i,...rest]));
}
