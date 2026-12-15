const kinds=['股票 · REITs · 基金','债券','存款','固定资产','一级市场股权','版税和产权']
const accounts={A_SHARE:'A 股',HK_CONNECT_H:'港股通-H 股',HK_CONNECT_RED:'港股通-红筹股',HK_OFFSHORE:'离岸港股',US:'美股',FUND_TAX_FREE:'基金 / 免税',OTHER:'租金 / 版税 / 其他'}
const defaults=()=>({assets:[],expenses:[],groups:[{name:'自选',keys:[]}],paid:{},levels:{},fx:{},tax:{A_SHARE:0,HK_CONNECT_H:20,HK_CONNECT_RED:28,HK_OFFSHORE:10,US:10,FUND_TAX_FREE:0,OTHER:0}})
const money=x=>Number(x).toFixed(2).replace(/\B(?=(\d{3})+\.)/g,',')
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
function shift(date,n){
 const [y,m,d]=date.split('-').map(Number)
 return iso(new Date(y,m-1+n,Math.min(d,new Date(y,m+n,0).getDate())))
}
function rates(db,q){
 return {CNY:1,HKD:db.fx.HKD||(q.fx.HKD||{}).rate,USD:db.fx.USD||(q.fx.USD||{}).rate}
}
function ttm(q,t=iso(new Date())){
 return (q.dividends||[]).filter(d=>d.ex>shift(t,-12)&&d.ex<=t).reduce((s,d)=>s+d.amount,0)
}
function calc(db,q,t=iso(new Date())){
 const year=t.slice(0,4),fx=rates(db,q),events=[]
 const cards=kinds.map((name,i)=>({name,i,total:0,income:0,paid:0,all:0,rows:[]}))
 for(const a of db.assets){
  const card=cards[a.kind],stock=a.kind===0,x=q.items[a.key]||{},r=fx[x.currency],factor=1-db.tax[stock?a.account:'OTHER']/100
  const value=stock?(r&&x.price?a.shares*x.price*r:null):Number(a.kind===3&&a.value!=null&&a.value!==''?a.value:a.cost)||0
  let income=0
  const matched=new Set()
  function add(date,type,amount,estimate,ex){
   const key=a.id+'|'+(ex||date),real=db.paid[key],paid=real!=null
   matched.add(key)
   const net=paid?(typeof real==='number'?real:real.amount):amount
   if(paid){
    card.all+=net
    if(real.date)date=real.date
   }
   if(date.startsWith(year)){
    income+=net
    if(paid)card.paid+=net
   }
   const push=(when,label,can)=>events.push({uid:key+label,key,date:when,type:label,can,paid,name:a.name,estimate,amount:money(net)})
   if(ex&&ex.startsWith(year))push(ex,'除权除息',false)
   if(date.startsWith(year)||(!paid&&date<t&&date.slice(0,4)===String(+year-1)))push(date,type,true)
  }
  if(stock&&r){
   const ds=x.dividends||[]
   const projected=ds.some(d=>d.ex.startsWith(year))?[]:ds.filter(d=>+d.ex.slice(0,4)===+year-1).map(d=>({ex:shift(d.ex,12),pay:d.pay?shift(d.pay,12):'',amount:d.amount,projected:true}))
   for(const d of ds.concat(projected)){
    if(d.ex>=a.buy)add(d.pay||d.ex,d.pay?'派息':'派息日待定',a.shares*d.amount*r*factor,!!d.projected||!d.pay,d.ex)
   }
  }else if(!stock){
   const step=12/a.freq
   for(let i=0;;i+=step){
    const date=shift(a.date,i)
    if(date.slice(0,4)>year)break
    add(date,['','付息','付息','租金','股权收益','版税'][a.kind],a.annual*factor/a.freq,false)
   }
  }
  // Keep confirmed receipts when a projection is replaced or market history rolls off.
  for(const key in db.paid){
   if(!key.startsWith(a.id+'|')||matched.has(key))continue
   const saved=db.paid[key],date=saved.date||key.split('|')[1]
   add(date,'已确认收款',0,false,stock?key.split('|')[1]:null)
  }
  card.total+=value||0
  card.income+=income
  card.rows.push({...a,marketValue:value==null?'行情缺失':money(value),net:money(income),quoteDate:x.date||'',stale:x.stale})
 }
 const sum=k=>cards.reduce((s,c)=>s+c[k],0),total=sum('total'),income=sum('income')
 for(const c of cards)for(const k of ['total','income','paid','all'])c[k]=money(c[k])
 return {cards,events:events.sort((a,b)=>a.date.localeCompare(b.date)),total:money(total),income,expected:money(income),yieldRate:(total?income/total*100:0).toFixed(2),missing:cards[0].rows.some(a=>a.marketValue==='行情缺失')}
}
module.exports={kinds,accounts,defaults,calc,ttm,money,iso,shift,rates}
