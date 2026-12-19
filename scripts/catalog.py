"""Daily public instrument directory. Never reads personal holdings."""
import base64, csv, io, json, math, re, unicodedata, zlib
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
import openpyxl, requests
from opencc import OpenCC

NOW=datetime.now(timezone.utc).isoformat()
OUT=Path('public/catalog')
CC=OpenCC('t2s')
SINA='https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNode'
def get(url,**params):
    r=requests.get(url,params=params,headers={'User-Agent':'Mozilla/5.0'},timeout=26)
    r.raise_for_status()
    return r.content

def price(v):
    try:
        x=float(v)
        if math.isfinite(x) and x>0:
            return x
    except (ValueError,TypeError):
        pass

def sina(node):
    def page(i):
        return json.loads(get(SINA+'DataSimple',node=node,page=i,num=1000,sort='symbol',asc=1))
    count=int(json.loads(get(SINA+'StockCountSimple',node=node)))
    with ThreadPoolExecutor(3) as workers:
        rows=[r for group in workers.map(page,range(1,math.ceil(count/1000)+1)) for r in group]
    if len(rows)<count*0.97:
        for i in range(1,math.ceil((count-len(rows))/1000)+2):
            rows.extend(json.loads(get(SINA+'DataSimple',node=node,page=i,num=1000,sort='symbol',asc=0)))
    if len({r['symbol'] for r in rows})<count*0.97 and node!='hs_z':
        raise ValueError('incomplete '+node)
    return {r['code']:[r['name'],price(r['trade'])] for r in rows}

def cn():
    out=sina('hs_a')
    try:
        for r in json.loads(get('https://www.cninfo.com.cn/new/data/szse_stock.json'))['stockList']:
            if r['category']=='A股' and r['code'] in out:
                x=out[r['code']]
                out[r['code']]=[r['zwjc'],x[1],x[0]+' '+r['pinyin']]
    except Exception as e:
        print('A aliases',e)
    return out

def bonds():
    data=json.loads(get('https://www.cninfo.com.cn/new/data/bond_stock.json'))
    out={r['code']:[r['zwjc'],None,r['category']] for r in data['stockList']}
    for node in ('hs_z','hskzz_z'):
        try:
            for k,(name,p) in sina(node).items():
                out[k]=[name,None,out.get(k,[None,None,'可转债' if node=='hskzz_z' else '沪深债券'])[2]]
        except Exception as e:
            print(node,e)
    return out

def hk():
    raw=get('https://www.hkex.com.hk/chi/services/trading/securities/securitieslists/ListOfSecurities_c.xlsx')
    sheet=openpyxl.load_workbook(io.BytesIO(raw),read_only=True).active
    sheet.reset_dimensions()
    out={}
    for r in sheet.values:
        if len(r)<4 or r[2] not in ('股本','房地產投資信託基金','交易所買賣產品'):continue
        title=unicodedata.normalize('NFKC',str(r[1]))
        out[str(r[0]).zfill(5)]=[CC.convert(title),None,title, 'REIT' if r[2]=='房地產投資信託基金' else '']
    return out

def us():
    raw=get('https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqtraded.txt')
    aliases={'TSLA':'特斯拉','NVDA':'英伟达','GOOG':'谷歌','GOOGL':'谷歌','AMZN':'亚马逊','META':'脸书','BABA':'阿里巴巴','PDD':'拼多多','JD':'京东','BRK.B':'伯克希尔','AAPL':'苹果','MSFT':'微软','KO':'可口可乐','AVGO':'博通','TSM':'台积电','AMD':'超威半导体','INTC':'英特尔','MCD':'麦当劳','JPM':'摩根大通','NFLX':'奈飞','DIS':'迪士尼'}
    return {r['Symbol']:[r['Security Name'].strip(),None,aliases.get(r['Symbol'],'')] for r in csv.DictReader(io.StringIO(raw.decode('utf-8-sig')),delimiter='|') if r['Test Issue']=='N' and r['Nasdaq Traded']=='Y'}

def fundlist():
    s=get('https://fund.eastmoney.com/js/fundcode_search.js').decode('utf-8-sig')
    return json.loads(s[s.index('['):s.rindex(']')+1])

def funds():
    s=get('https://fund.eastmoney.com/Data/Fund_JJJZ_Data.aspx',t=1,lx=1,letter='',gsid='',text='',sort='bzdm,asc',page='1,40000',dt=0,atfc='',onlySale=0).decode()
    rows=json.loads(s.split('datas:',1)[1].split(',count:',1)[0])
    dates=json.loads(s.split('showday:',1)[1].split(']',1)[0]+']')
    out={r[0]:[r[1],price(r[3]),r[2],'',dates[0]] for r in rows if not r[0].startswith(('508','180','181'))}
    for code,abbr,name,kind,*_ in fundlist():
        if kind.lower()!='reits' and not ('ETF' in name and '联接' not in name):
            out.setdefault(code,[name,None,abbr])
    return out

def reits():
    return {r[0]:[r[2],None,r[1],'REIT'] for r in fundlist() if r[3].lower()=='reits'}

def supplement(market,rows):
    def batch(codes):
        try:
            symbols=[('sh' if k.startswith('5') else 'sz')+k if market=='REIT' else market.lower()+k for k in codes]
            s=get('https://qt.gtimg.cn/q='+','.join(symbols)).decode('gb18030','replace')
            for line in s.splitlines():
                fields=line.split('~')
                if len(fields)<31:continue
                k=fields[0].split('=')[0].split('_')[-1][2:]
                if k not in rows or not price(fields[3]):continue
                date=re.sub('[^0-9]','',fields[30])[:8]
                if len(date)!=8:continue
                if market=='HK' and not any(x=='HKD' for x in fields):continue
                if market=='US' and fields[35]!='USD':continue
                r=rows[k]
                r[1]=price(fields[3])
                if market=='US':r[2]=fields[1]+' '+r[2]
                if len(r)<4:r.append('')
                r.append(date[:4]+'-'+date[4:6]+'-'+date[6:])
        except Exception as ex:
            print('supplement',market,str(ex)[:65])
    codes=[k for k in rows if re.fullmatch('[A-Za-z0-9.]+',k)]
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(batch,[codes[i:i+100] for i in range(0,len(codes),100)]))

def encode(market,rows):
    raw=json.dumps([[k,*v] for k,v in sorted(rows.items())],ensure_ascii=False,separators=(',',':')).encode()
    return dict(market=market,asof=NOW,count=len(rows),size=len(raw),data=base64.b64encode(zlib.compress(raw,9)[2:-4]).decode())

sources={'A':(cn,5000),'ETF':(lambda:sina('etf_hq_fund'),1200),'HK':(hk,2300),'REIT':(reits,70),'FUND':(funds,22000),'BOND':(bonds,20000),'US':(us,8000)}
def main():
    OUT.mkdir(parents=True,exist_ok=True)
    for market,(source,minimum) in sources.items():
        try:
            rows=source()
            if len(rows)<minimum:raise ValueError('incomplete list')
            if market in ('HK','US','REIT'):supplement(market,rows)
            packed=encode(market,rows)
            print(market,len(rows),sum(bool(x[1]) for x in rows.values()),len(packed['data']),flush=True)
            (OUT/(market+'.json')).write_text(json.dumps(packed))
        except Exception as e:
            print('::warning::catalog',market,str(e)[:120])
if __name__=='__main__':main()
