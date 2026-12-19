import json,base64,zlib
from pathlib import Path
from catalog import sources,encode
packed={}
for market in sources:
    blob=json.loads(Path('public/catalog/'+market+'.json').read_text())
    rows=json.loads(zlib.decompress(base64.b64decode(blob['data']),-15))
    packed[market]=encode(market,{r[0]:[r[1],r[2],r[3] if len(r)>3 and market!='FUND' else '',r[4] if len(r)>4 else ''] for r in rows})
    packed[market]['asof']=blob['asof']
Path('miniprogram/directory.js').write_text('module.exports='+json.dumps(packed,separators=(',',':'))+'\n')
