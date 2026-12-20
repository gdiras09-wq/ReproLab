export function summarize(report) {
  const entries = new Map();
  let blockedConsole=0, socketBlocks=0;
  for(const e of report.diagnostics){
    const key=JSON.stringify([e.kind,e.source,e.line,e.column,e.method,e.type,e.status,e.message]);
    if(!entries.has(key)) entries.set(key,{...e,count:0,relatedConsole:[]});
    const group=entries.get(key);
    group.count++;
    group.relatedConsole.push(...(e.relatedConsole||[]));
    if(e.kind==='Blocked'){
      blockedConsole+=e.relatedConsole?.length||0;
      if(/\/socket\.io\/?$/.test(e.source)) socketBlocks++;
    }
  }
  const independent=report.consoleErrors-blockedConsole;
  const review=!!(report.workerBlocked || independent || report.exceptions || report.failed || report.httpErrors.length);
  const groups=[...entries.values()];
  return {groups,blockedConsole,independent,socketBlocks,review};
}

export function compare(before,after){
  return [
    ['HTTP status',before.status,after.status],
    ['Load time (ms)',before.loadMs,after.loadMs],
    ['JS exceptions',before.exceptions,after.exceptions],
    ['Console errors',before.consoleErrors,after.consoleErrors],
    ['HTTP errors',before.httpErrors.length,after.httpErrors.length],
    ['Failed requests',before.failed,after.failed],
    ['Blocked',before.blocked,after.blocked],
    ['Socket.IO blocks',summarize(before).socketBlocks,summarize(after).socketBlocks]
  ];
}

export function validateReport(data){
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  if(!data || ![data.status,data.loadMs,data.exceptions,data.consoleErrors,data.failed,data.blocked].every(count)
      || !Array.isArray(data.httpErrors) || !Array.isArray(data.diagnostics)
      || !data.diagnostics.every(e=>e && typeof e.kind==='string' &&
        (!e.relatedConsole || Array.isArray(e.relatedConsole) && e.relatedConsole.every(s=>typeof s==='string'))))
    throw new Error('Use a ReproLab v0.7 or newer page-check JSON file.');
  return data;
}
