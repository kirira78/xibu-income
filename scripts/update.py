"""Public market data only. Run from repository root."""
import json, os, re
from enrich import enrich
from datetime import datetime, timezone
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo
import requests, xlrd
from bs4 import BeautifulSoup

now = datetime.now(timezone.utc)
today = now.astimezone(ZoneInfo('Asia/Shanghai')).date()
stamp = now.isoformat()
pool = json.loads(Path('scripts/universe.json').read_text())
groups = {}
items = {}
base = os.getenv('PREVIOUS','').rstrip('/')

def get(url, **params):
    r = requests.get(url, params=params, timeout=15, headers={'User-Agent':'Mozilla/5.0','Referer':'https://fund.eastmoney.com/'})
    r.raise_for_status()
    return r

def previous(name):
    try:
        if base:
            try:
                return get(base+'/'+name+'.json').json()
            except Exception:
                pass
        return json.loads(Path('public/'+name+'.json').read_text())
    except Exception:
        return {}

old = previous('market_data')
prior = previous('indices').get('groups',{})

def index(code, count):
    data = get('https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/file/autofile/cons/'+code+'cons.xls')
    sheet = xlrd.open_workbook(file_contents=data.content).sheet_by_index(0)
    hk = code == '930914'
    names = {}
    for i in range(1,sheet.nrows):
        row = sheet.row_values(i)
        num = str(row[4]).split('.')[0].zfill(5 if hk else 6)
        if num.isdigit():
            names[('HK:' if hk else 'A:')+num] = str(row[5])
    if len(names)!=count:
        raise ValueError((sheet.row_values(0),len(names)))
    return dict(names=names,source='中证 '+code,date=str(sheet.cell_value(1,0)))

def proxy():
    url=os.getenv('SP50_URL')
    if url:
        try:
            g=get(url).json()
            assert len(g['names'])==50 and g['date'] and all(re.fullmatch('A:[0-9]{6}',k) for k in g['names'])
            return dict(names=g['names'],source='标普50 · 自配成分表',date=g['date'])
        except Exception:
            print('SP50_URL unavailable, using disclosed holdings')
    # Semiannual and annual reports disclose all positions.

    for y in (today.year,today.year-1):
        html = get('https://fundf10.eastmoney.com/FundArchivesDatas.aspx',type='jjcc',code='515450',topline=100,year=y,month='').content.decode()
        for box in BeautifulSoup(html,'html.parser').select('.box'):
            names = {}
            for tr in box.select('tbody tr'):
                td = [c.get_text(strip=True) for c in tr.select('td')]
                if len(td)>2 and re.fullmatch('[036][0-9]{5}',td[1]):
                    names['A:'+td[1]]=td[2]
            if len(names)>=50:
                return dict(names=dict(list(names.items())[:50]),source='515450 披露持仓前50（代理）',date=box.select_one('h4').get_text(strip=True)[:65])
    raise ValueError('缺完整持仓')

def chart(symbol, period='5y'):
    d=get('https://query1.finance.yahoo.com/v8/finance/chart/'+symbol,range=period,interval='1d',events='div').json()['chart']['result'][0]
    meta=d['meta']
    zone=ZoneInfo(meta['exchangeTimezoneName'])
    date=lambda ts: datetime.fromtimestamp(ts,zone).date().isoformat()
    dividends=[dict(ex=date(e['date']),pay='',amount=e['amount']) for e in d.get('events',{}).get('dividends',{}).values()]
    return dict(price=meta['regularMarketPrice'],date=date(meta['regularMarketTime']),currency=meta['currency'],dividends=dividends)

def finance(s):
    fields=['annualNetIncome','annualStockholdersEquity','trailingPeRatio','trailingPbRatio','annualReturnOnEquity']
    results=get('https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/'+s,
        symbol=s,type=','.join(fields),period1=int(now.timestamp())-7*366*86400,period2=int(now.timestamp())).json()['timeseries']['result']
    series={k:{} for k in fields}
    for entry in results:
        for k in fields:
            for x in entry.get(k,[]) or []:
                if x and x.get('reportedValue',{}).get('raw') is not None:
                    series[k][x['asOfDate']]=x['reportedValue']['raw']
    net,eq,pe,pb,roe=series.values()
    dates=sorted(net)[-5:]
    last=lambda d:d[max(d)] if d else None
    r=last(roe)
    if r is None and len(dates)>=2:
        a,b=dates[-2:]
        if eq.get(a) and eq.get(b) and eq[a]+eq[b]:
            r=2*net[b]/(eq[a]+eq[b])
    return dict(profits=[net[d] for d in dates],years=dates,pe=last(pe),pb=last(pb),roe=None if r is None else round(100*r,2))

def fund(code):
    js=get('https://fund.eastmoney.com/pingzhongdata/'+code+'.js').content.decode()
    nav=json.loads(re.search(r'Data_netWorthTrend\s*=\s*(\[.*?\])\s*;',js).group(1))[-1]
    return dict(price=nav['y'],currency='CNY',date=datetime.fromtimestamp(nav['x']/1000,ZoneInfo('Asia/Shanghai')).date().isoformat(),dividends=fund_div(code))

def fund_div(code):
    html=get('https://fundf10.eastmoney.com/fhsp_'+code+'.html').content.decode()
    div=[]
    for tr in BeautifulSoup(html,'html.parser').select('tr'):
        cells=[c.get_text(strip=True) for c in tr.select('td')]
        dates=re.findall(r'20\d\d-\d\d-\d\d',' '.join(cells))
        val=re.search(r'每([0-9.]*)份派现金([0-9.]+)元',''.join(cells))
        if len(dates)>=3 and val:
            div.append(dict(ex=dates[1],pay=dates[2],amount=float(val[2])/float(val[1] or 1)))
    return div

def book_ratio(s,d,fx):
    fields=['quarterlyStockholdersEquity','quarterlyOrdinarySharesNumber']
    rows=get('https://query2.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/'+s,
        symbol=s,type=','.join(fields),period1=int(now.timestamp())-2*366*86400,period2=int(now.timestamp())).json()['timeseries']['result']
    series={f:{x['asOfDate']:x for r in rows for x in r.get(f,[]) if x} for f in fields}
    eq,shares=series.values()
    date=max(eq.keys() & shares.keys())
    rates={'CNY':1,**{k:v['rate'] for k,v in fx.items() if v}}
    return round(d['price']*rates[d['currency']]*shares[date]['reportedValue']['raw']/(eq[date]['reportedValue']['raw']*rates[eq[date]['currencyCode']]),3)

fx={}
def quote(k):
    market,c=k.split(':')
    try:
        if market=='FUND':
            d=fund(c)
        else:
            s=c if market=='US' else (c.zfill(5).lstrip('0').zfill(4)+'.HK' if market=='HK' else c+('.SS' if c.startswith(('5','6')) else '.SZ'))
            try:
                d=chart(s) if not (market=='A' and c.startswith(('4','8','9'))) else {}
            except Exception:
                d={}
            enrich(get,k,d,fx)
            if market=='ETF':
                try:
                    d['dividends']=fund_div(c) or d['dividends']
                except Exception as e:
                    print('ETF',k,e)
            if market in ('US','HK') and c!='SCHD':
                try:
                    d['pb']=book_ratio(s,d,fx)
                except Exception as e:
                    print('book',k,str(e)[:70])
            if market!='ETF' and not d.get('profits'):
                try:
                    for field,value in finance(s).items():
                        d.setdefault(field,value)
                except Exception as e:
                    print('finance',k,str(e)[:100])
        if d['currency'] not in ('USD','CNY','HKD') or not d['price'] or not d['price']>0:
            raise ValueError(d['currency'])
        return dict(d,name=pool[k])
    except Exception as e:
        print('quote',k,str(e)[:110])
        return dict(old.get('items',{}).get(k,{}),name=pool[k],stale=True)

def main():
    for name,code,n in [('中证红利','000922',100),('中证红利低波','H30269',50),('标普红利低波50','',50),('港股通高股息','930914',30)]:
        try:
            g=index(code,n) if code else proxy()
        except Exception as e:
            print(name,e)
            g=dict(prior.get(name,{'names':{},'source':'暂缺'}),stale=True)
        groups[name]=g
        pool.update(g['names'])
    for c in ('USD','HKD'):
        try:
            q=chart(c+'CNY=X','5d')
            fx[c]=dict(rate=q['price'],date=q['date'])
        except Exception as e:
            print(c,e)
            fx[c]=old.get('fx',{}).get(c)
    with ThreadPoolExecutor(7) as workers:
        items.update(zip(pool,workers.map(quote,pool)))
    good=sum(bool(v.get('price')) and not v.get('stale') for v in items.values())
    print('fresh',good,len(items),{k:len(g['names']) for k,g in groups.items()},fx)
    if good<0.65*len(pool) or not all(fx.values()) or not any(g['names'] for g in groups.values()):
        raise SystemExit('Incomplete data; keeping prior deployment')
    Path('public').mkdir(exist_ok=True)
    for f,d in [('market_data',dict(items=items,fx=fx)),('indices',dict(groups=groups))]:
        Path('public/'+f+'.json').write_text(json.dumps(dict(d,asof=stamp),ensure_ascii=False,separators=(',',':'),allow_nan=False))

if __name__=='__main__':
    main()
