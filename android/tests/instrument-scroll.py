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
patch('page-cleanup.cjs',[(f,'cleanup.'+f) for f in ['scan','adPass','recheck','collapseBatch','consentPass','skipInterstitial','nagPass','findSlotClass','candidates','fixedRoot','visible','textOf','buttonText']])
patch('extended.cjs',[('apply','extended.apply')])
patch('video-guard.cjs',[('scan','guard.scan'),('onDown','guard.onDown'),('onClick','guard.onClick')])
patch('player.js',[('target','player.target')])
patch('android-media.js',[('scan','media.scan')],[('mediaIndex.rows(add);','qaTime("media.rows",()=>mediaIndex.rows(add));'),("performance.getEntriesByType('resource').slice(-400)","qaTime('media.resources',()=>performance.getEntriesByType('resource').slice(-400))"),('mediaIndex.take();','qaTime("media.index.take",()=>mediaIndex.take());'),('mediaIndex.mutate(records);','qaTime("media.index.mutate",()=>mediaIndex.mutate(records));')])
patch('content-core.cjs',[],[
    ('if(!chunk.length)chunk=queue.take();','if(!chunk.length)chunk=qaTime("cosmetic.take",()=>queue.take());'),
    ('collectBatch(chunk.filter(e=>e.isConnected),seen);','qaTime("cosmetic.collect",()=>collectBatch(chunk.filter(e=>e.isConnected),seen));')
])
