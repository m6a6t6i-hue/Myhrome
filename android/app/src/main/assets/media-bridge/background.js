const frames=new Map(),key=(tab,frame)=>tab+'/'+frame;
browser.webRequest.onBeforeRequest.addListener(d=>{if(d.type==='main_frame')for(const k of frames.keys())if(k.startsWith(d.tabId+'/'))frames.delete(k);if(d.type==='sub_frame')frames.delete(key(d.tabId,d.frameId));},{urls:['<all_urls>']});
browser.webRequest.onHeadersReceived.addListener(d=>{if(d.statusCode>=400||!(d.responseHeaders||[]).some(h=>h.name.toLowerCase()==='content-type'&&/mpegurl|dash\+xml/i.test(h.value)))return;const k=key(d.tabId,d.frameId),a=frames.get(k)||new Set();a.add(d.url);if(a.size>30)a.delete(a.values().next().value);frames.set(k,a);},{urls:['<all_urls>']},['responseHeaders']);
browser.tabs.onRemoved.addListener(id=>{for(const k of frames.keys())if(k.startsWith(id+'/'))frames.delete(k);});
browser.runtime.onMessage.addListener((m,s)=>{if(s.tab&&m.type==='manifests')return Promise.resolve([...(frames.get(key(s.tab.id,s.frameId))||[])]);});
