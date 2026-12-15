from html.parser import HTMLParser
from pathlib import Path
import json,re
root=Path('miniprogram')
class Check(HTMLParser):
    def __init__(self,path):
        super().__init__()
        self.stack=[]
        self.js=path.with_suffix('.js').read_text()
        self.feed(path.read_text())
        assert not self.stack,(path,self.stack)
    def handle_starttag(self,tag,attrs):
        self.stack.append(tag)
        for name,value in attrs:
            if name.startswith('bind'):
                assert re.search(r'\b'+value+r'\s*\(',self.js),value
    def handle_endtag(self,tag):
        assert self.stack.pop()==tag,tag

for f in root.rglob('*.wxml'):
    Check(f)
config=json.loads((root/'app.json').read_text())
assert config['pages'][0]==config['tabBar']['list'][2]['pagePath']
for p in config['pages']:
    assert (root/(p+'.js')).exists() and (root/(p+'.wxml')).exists()
q,idx=[json.loads(Path('public/'+p+'.json').read_text()) for p in ('market_data','indices')]
assert q['asof']==idx['asof']
for g in idx['groups'].values():
    assert set(g['names'])<=set(q['items'])
for k,x in q['items'].items():
    if not x.get('stale'):
        assert x['price']>0
    for d in x.get('dividends',[]):
        assert d['amount']>=0 and re.fullmatch(r'20\d\d-\d\d-\d\d',d['ex']),(k,d)
print('Templates, bindings, tabs, quotes and index references OK')
