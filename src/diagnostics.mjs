// Keep raw URLs only while matching browser events within this page check.
export function displayURL(value) {
  try {
    const u=new URL(value);
    if(!['http:','https:','ws:','wss:'].includes(u.protocol)) return '[inline resource]';
    return (u.origin+u.pathname.replace(/\/(?:[a-f0-9-]{24,}|\d{6,})(?=\/|$)/ig,'/[id]')).slice(0,320);
  } catch { return ''; }
}

export function redact(value) {
  return String(value).slice(0,4096)
    .replace(/(?:https?|wss?):\/\/[^\s"'<>]+/gi,displayURL)
    .replace(/\b(?:authorization|cookie|set-cookie)\s*[:=].*/gi,'[private header]')
    .replace(/\bBearer\s+\S+/gi,'Bearer [hidden]')
    .replace(/(["']?(?:password|passwd|token|access_token|refresh_token|secret|api[_-]?key|session)["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,'$1[hidden]')
    .replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi,'[email]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g,'[hidden]')
    .slice(0,700);
}

export function stackLocation(stack='') {
  for(const frame of stack.split('\n').slice(1)) {
    const match=frame.match(/(https?:\/\/[^\s]+):(\d+):(\d+)\)?$/);
    if(match) return {source:displayURL(match[1]),line:Number(match[2]),column:Number(match[3])};
  }
  return {};
}

function advice({kind,message,status}) {
  if(kind==='Blocked') return ['Info','ReproLab prevented this operation during the check.','Compare with a normal browser using test data before changing the app.'];
  if(kind==='Network') return ['Warning','The browser did not complete this request.','Check the Network panel for cancellation, a connection failure or a browser policy message.'];
  if(status>=500) return ['Error','The server returned an error response.','Check the matching server log and verify that the API and its dependencies are running.'];
  if(status===401 || status===403) return ['Warning','This fresh browser has no existing sign-in session.','Check whether the page requires sign-in and compare with a signed-in test account.'];
  if(status===404) return ['Warning','The requested resource was not found.','Check the route, file name, letter case and configured base path.'];
  if(status) return ['Warning','The server rejected this request.','Inspect the returned status and request parameters in DevTools.'];
  if(/cannot read propert|is not a function/i.test(message))
    return ['Error','A value may be missing or have an unexpected type.','Inspect the value at the reported line and verify the data before rendering.'];
  if(/is not defined/i.test(message))
    return ['Error','A referenced name may be unavailable.','Check the import, spelling and script load order. Review blocked scripts too.'];
  if(/failed to fetch|networkerror/i.test(message))
    return ['Warning','A fetch did not finish. A blocked request could be involved.','Compare the request with the blocked list and check the API in a normal session.'];
  if(kind==='Exception') return ['Error','JavaScript raised an uncaught exception.','Inspect the first stack frame in DevTools and reproduce with the same test data.'];
  return ['Warning','The browser or page logged an error.','Check the indicated source in DevTools. A console message alone does not establish a bug.'];
}

export function diagnostics(page) {
  const blocked=new WeakSet(), network=new Map(), logs=[], entries=[];
  const result={exceptions:0,consoleErrors:0,httpErrors:[],failed:0,blocked:0,linkedConsole:0};
  function resource(request,kind,message,status) {
    const url=request.url();
    const entry={kind,message,source:displayURL(url),method:request.method(),type:request.resourceType(),status};
    entries.push(entry);
    if(!network.has(url)) network.set(url,[]);
    network.get(url).push(entry);
  }
  page.on('pageerror',err=>{
    result.exceptions++;
    entries.push({kind:'Exception',message:redact(err.name+': '+err.message),...stackLocation(err.stack)});
  });
  page.on('console',msg=>{
    if(msg.type()!=='error') return;
    result.consoleErrors++;
    const {url,lineNumber,columnNumber}=msg.location();
    logs.push({url,lineNumber,columnNumber,message:redact(msg.text())});
  });
  page.on('response',res=>{
    const status=res.status();
    if(status<400) return;
    result.httpErrors.push({status,type:res.request().resourceType()});
    resource(res.request(),'HTTP','HTTP '+status,status);
  });
  page.on('requestfailed',req=>{
    if(blocked.has(req)) return;
    result.failed++;
    resource(req,'Network',redact(req.failure()?.errorText || 'Request failed'));
  });
  return {
    block(req,reason) {
      blocked.add(req);
      result.blocked++;
      resource(req,'Blocked',reason);
    },
    socket(url) {
      result.blocked++;
      entries.push({kind:'Blocked',message:'WebSocket disabled',source:displayURL(url),type:'websocket'});
    },
    finish(){
      for(const log of logs) {
        const matches=network.get(log.url);
        // Exact URL plus a browser resource error is evidence of a link, not proof of causality.
        if(matches?.length===1 && /^Failed to load resource:/i.test(log.message)){
          (matches[0].relatedConsole??=[]).push(log.message);
          result.linkedConsole++;
          continue;
        }
        const entry={kind:'Console',message:log.message,source:displayURL(log.url)};
        if(log.url && log.lineNumber>=0 && !/^Failed to load resource:/i.test(log.message)) {
          entry.line=log.lineNumber+1;
          if(log.columnNumber>=0) entry.column=log.columnNumber+1;
        }
        entries.push(entry);
      }
      result.diagnostics=entries.map(entry=>{
        const [severity,explanation,suggestion]=advice(entry);
        return {...entry,severity,explanation,suggestion};
      });
      return result;
    }
  };
}
