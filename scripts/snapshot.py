import json
from pathlib import Path
data,idx=[json.loads(Path('public/'+f+'.json').read_text()) for f in ('market_data','indices')]
assert data['asof']==idx['asof']
data.update(idx)
Path('miniprogram/snapshot.js').write_text('module.exports='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
