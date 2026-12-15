import re
from datetime import datetime

def enrich(get, k, d, fx):
    market,c=k.split(':')
    if market=='FUND':
        return
    prefix={'HK':'hk','US':'us'}.get(market,'sh' if c.startswith(('5','6')) else 'bj' if c.startswith(('4','8','9')) else 'sz')
    sec=c+'.'+prefix.upper()
    try:
        fields=get('https://qt.gtimg.cn/q='+prefix+c).content.decode('gbk').split('~')
        if market=='US':
            sec=fields[2].replace('.OQ','.O').replace('.NYS','.N')
        if not d.get('price') and float(fields[3])>0:
            ts=re.sub('[^0-9]','',fields[30])[:8]
            d.update(price=float(fields[3]),currency={'HK':'HKD','US':'USD'}.get(market,'CNY'),
                     date=datetime.strptime(ts,'%Y%m%d').date().isoformat(),dividends=[])
        if market!='ETF' and fields[39]:
            d['pe']=float(fields[39])
        if market=='A' and fields[46]:
            d['pb']=float(fields[46])
    except Exception as e:
        print('tencent',k,str(e)[:80])
    if market=='ETF':
        return
    def report(t):
        return get('https://datacenter.eastmoney.com/securities/api/data/v1/get',
                   reportName=t,columns='ALL',filter=f'(SECUCODE="{sec}")',pageSize=60,
                   sortColumns='REPORT_DATE' if 'DIV' not in t else 'NOTICE_DATE',sortTypes=-1).json()['result']['data']
    try:
        table,profit,roe={
            'A':('RPT_F10_FINANCE_MAINFINADATA','PARENTNETPROFIT','ROEJQ'),
            'HK':('RPT_HKF10_FN_MAININDICATOR','HOLDER_PROFIT','ROE_AVG'),
            'US':('RPT_USF10_FN_GMAININDICATOR','PARENT_HOLDER_NETPROFIT','ROE_AVG')
        }[market]
        rows=report(table)
        annual={}
        for row in rows:
            if ('年报' in str(row.get('REPORT_TYPE')) or row.get('DATE_TYPE_CODE')=='001' or row.get('DATE_TYPE')=='年报') and row.get(profit)!=None:
                annual[row['REPORT_DATE'][:10]]=row
        dates=sorted(annual)[-5:]
        if dates and len(dates)>=len(d.get('profits',[])):
            d.update(years=dates,profits=[annual[x][profit] for x in dates])
            if annual[dates[-1]].get(roe)!=None:
                d['roe']=annual[dates[-1]][roe]
        if market in ('HK','US'):
            r=rows[0]
            book=r.get('BPS') or r.get('BVPS') or r.get('BASIC_BPS')
            currency=r.get('CURRENCY') or r.get('CURRENCY_CODE') or r.get('CURRENCY_NAME')
            unit={'人民币':'CNY','港元':'HKD','港币':'HKD','美元':'USD'}.get(currency,currency)
            rates={'CNY':1,**{key:v['rate'] for key,v in fx.items() if v}}
            if book and unit in rates:
                d['pb']=round(d['price']*rates[d['currency']]/(book*rates[unit]),3)
    except Exception as e:
        print('annual',k,str(e)[:80])
    try:
        events={x['ex']:x for x in d['dividends']}
        def add(ex,pay,amount,info):
            if ex in events:
                if pay:
                    events[ex]['pay']=pay
            elif amount and amount>0:
                events[ex]=dict(ex=ex,pay=pay,amount=amount)
            if ex in events:
                if re.search(r'特别|特殊|额外|special|extra',info,re.I):
                    events[ex]['special']=True
                period=re.search(r'年度分配|中期分配|一季度分配|三季度分配|半年报|一季报|三季报|年报',info)
                if period:
                    events[ex]['period']=period[0]
        if market=='US':
            raw=get('https://api.nasdaq.com/api/quote/'+c+'/dividends',assetclass='etf' if c=='SCHD' else 'stocks').json()
            fmt=lambda s:datetime.strptime(s,'%m/%d/%Y').date().isoformat()
            for row in raw['data']['dividends']['rows'] or []:
                if all(re.fullmatch(r'\d{2}/\d{2}/\d{4}',row.get(field) or '') for field in ('exOrEffDate','paymentDate')) and re.fullmatch(r'[$]?[0-9.]+',row.get('amount') or ''):
                    add(fmt(row['exOrEffDate']),fmt(row['paymentDate']),float(row['amount'].strip('$')),str(row.get('type')))
        else:
            for row in report('RPT_F10_DIVIDEND_MAIN' if market=='A' else 'RPT_HKF10_MAIN_DIVBASIC'):
                ex=(row.get('EX_DIVIDEND_DATE') or '')[:10].replace('/','-')
                pay=(row.get('PAY_CASH_DATE') or row.get('DIVIDEND_DATE') or '')[:10].replace('/','-')
                if not re.fullmatch(r'20\d\d-\d\d-\d\d',ex):
                    continue
                if not re.fullmatch(r'20\d\d-\d\d-\d\d',pay):
                    pay=''
                if market=='A':
                    match=re.search(r'派([0-9.]+)元',row.get('IMPL_PLAN_PROFILE') or '')
                    amount=float(match[1])/10 if match else None
                else:
                    match=re.search(r'每股派(?:港币|港元)([0-9.]+)元',row.get('PLAN_EXPLAIN') or '')
                    amount=float(match[1]) if match else None
                add(ex,pay,amount,' '.join(str(row.get(k,'')) for k in ('REPORT_TYPE','REPORT_DATE','PLAN_EXPLAIN','IMPL_PLAN_PROFILE')))
        d['dividends']=[events[x] for x in sorted(events)]
    except Exception as e:
        print('dates',k,str(e)[:80])
