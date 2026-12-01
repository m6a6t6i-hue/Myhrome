"""Patch only the detached QA worktree; fail closed if source signatures changed."""
from pathlib import Path
import sys
root=Path(sys.argv[1])
(root/'shared/qa-scroll-profiler.cjs').write_text(Path(__file__).with_name('qa-scroll-profiler.cjs').read_text())
def patch(name, funcs, extra=None):
    p=root/'shared'/name
    s=p.read_text()
    # ES module android-media uses static import; rest is CommonJS.
    prefix="import { timed as qaTime } from './qa-scroll-profiler.cjs';\n" if name=='android-media.js' else "'use strict';\nconst {timed:qaTime}=require('./qa-scroll-profiler.cjs');\n"
    for fn,label in funcs:
        needle='function '+fn+'('
        assert s.count(needle)==1,(name,fn)
        s=s.replace(needle,'function '+fn+'(...args){return qaTime("'+label+'",()=>'+fn+'QAImpl(...args));}\n  function '+fn+'QAImpl(',1)
    if extra:
        for a,b in extra:
            assert s.count(a)==1,(name,a)
            s=s.replace(a,b,1)
    p.write_text(prefix+s)
patch('page-cleanup.cjs',[(f,'cleanup.'+f) for f in ['scan','adPass','recheck','collapseBatch','consentPass','skipInterstitial','nagPass','findSlotClass']])
patch('extended.cjs',[('apply','extended.apply')])
patch('video-guard.cjs',[('scan','guard.scan'),('onDown','guard.onDown'),('onClick','guard.onClick')])
patch('player.js',[('target','player.target')])
patch('android-media.js',[('scan','media.scan')])
patch('content-core.cjs',[],[
    ('if(!chunk.length)chunk=queue.take();','if(!chunk.length)chunk=qaTime("cosmetic.take",()=>queue.take());'),
    ('collectBatch(chunk.filter(e=>e.isConnected),seen);','qaTime("cosmetic.collect",()=>collectBatch(chunk.filter(e=>e.isConnected),seen));'),
    ('cleanup = startCleanup(document, { ...status, scrollFriendly:host.scrollFriendly===true, onActivity: veil.poke });','cleanup = startCleanup(document, { ...status, ads:location.hostname==="127.0.0.1"&&location.port==="18991"&&location.pathname==="/test"&&new URLSearchParams(location.search).get("qa")==="cleanup-off"?false:status.ads, scrollFriendly:host.scrollFriendly===true, onActivity: veil.poke });')
])
