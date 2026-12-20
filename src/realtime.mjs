// Classify only standard Socket.IO transport paths. Never keep packet data or session IDs.
export function transport(value,app){
  const u=new URL(value);
  if(!/^\/socket\.io\/?$/.test(u.pathname)) return null;
  const ws=['ws:','wss:'].includes(u.protocol);
  const local=u.host===app.host && u.protocol===(ws ? (app.protocol==='https:'?'wss:':'ws:') : app.protocol);
  return {local,ws,polling:!ws && u.searchParams.get('transport')==='polling'};
}

export function realtime(url,enabled){
  const stats={enabled,detected:false,blocked:0,posts:0,pollingOK:0,websockets:0,received:false};
  function detect(value){
    const t=transport(value,url);
    if(t?.local) stats.detected=true;
    return t?.local?t:null;
  }
  return {
    stats,
    allow(request){
      const t=detect(request.url());
      if(['GET','HEAD'].includes(request.method()) && new URL(request.url()).origin===url.origin) return true;
      if(enabled && t?.polling && request.method()==='POST'){
        stats.posts++;
        return true;
      }
      if(t) stats.blocked++;
      return false;
    },
    response(res){
      if(detect(res.url())?.polling && res.status()>=200 && res.status()<300) stats.pollingOK++;
    },
    socket(socket){
      const t=detect(socket.url());
      if(!t || !enabled){
        if(t) stats.blocked++;
        return false;
      }
      stats.websockets++;
      const upstream=socket.connectToServer();
      upstream.onMessage(data=>{
        stats.received=true;
        socket.send(data);
      });
      return true;
    }
  };
}
