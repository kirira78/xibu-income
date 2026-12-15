const test=require('node:test'),assert=require('node:assert/strict')
const c=require('../miniprogram/utils/core'),csv=require('../miniprogram/utils/csv')
function setup(){
 const d=csv.decode(csv.header+'\r\n00700,"腾讯,控股",HK,HK_CONNECT_RED,200,2025-01-15,380.00',c.defaults()).data
 const x={price:400,currency:'HKD',dividends:[{ex:'2025-01-14',pay:'2025-01-20',amount:1},{ex:'2025-01-15',pay:'2025-01-23',amount:2}]}
 const q={items:{'HK:00700':x},fx:{HKD:{rate:0.9}}}
 return {d,q,x,run:()=>c.calc(d,q,'2026-02-01')}
}
test('买入日包含，之前排除，按上年推算，公告覆盖',()=>{
 const {x,run,d}=setup()
 assert.equal(run().cards[0].rows[0].marketValue,'72,000.00')
 assert.equal(run().events.filter(e=>e.date.startsWith('2025')).length,1)
 assert.equal(run().expected,'388.80')
 x.dividends.push({ex:'2026-02-25',pay:'2026-03-05',amount:4})
 assert.equal(run().expected,'648.00') // first instalment remains projected
 assert.equal(run().events.filter(e=>e.can&&e.date.startsWith('2026')).length,2)
 d.fx.HKD=1;d.tax.HK_CONNECT_RED=0
 assert.equal(run().income,1000)
 const e=run().events.at(-1)
 d.paid[e.key]=780
 assert.equal(run().cards[0].paid,'780.00')
 assert.equal(run().cards[0].all,'780.00')
 assert.equal(run().income,980)
})
test('六类资产，现价值优先及零分母',()=>{
 const {d,run,q}=setup()
 for(let kind=1;kind<6;kind++)d.assets.push({kind,id:String(kind),name:'测试',cost:100,value:kind===3?500:'',annual:120,date:'2026-01-31',freq:12})
 assert.equal(run().total,'72,900.00')
 assert.equal(run().expected,'988.80')
 assert.equal(run().yieldRate,'1.36')
 d.assets[3].value=''
 assert.equal(run().total,'72,500.00')
 d.assets[3].value=0
 assert.equal(run().total,'72,400.00')
 assert.equal(c.calc(c.defaults(),q).yieldRate,'0.00')
 assert.equal(c.shift('2024-02-29',12),'2025-02-28')
 assert.equal(c.shift('2026-01-31',2),'2026-03-31')
})
test('备份、引号、换行、无效 CSV',()=>{
 const {d}=setup()
 d.groups.push({name:'"甲",\n乙',keys:['HK:00700']})
 d.expenses.push({id:'1',monthly:true,amount:1500,name:'交通'})
 d.levels['HK:00700']=[6]
 d.fx.USD=7
 assert.deepEqual(csv.decode(csv.encode(d),c.defaults()).data,d)
 assert.throws(()=>csv.decode(csv.header+'\n00700,腾讯,HK,US,-1,2026-02-30,',d))
})
test('TTM 左开右闭',()=>{
 const {x}=setup()
 assert.equal(c.ttm(x,'2026-01-14'),2)
 assert.equal(c.ttm(x,'2026-01-15'),0)
})
test('页面加载、数据渲染和持久化',()=>{
 let app,page,storage={}
 global.App=x=>app=x
 global.Page=x=>page=x
 global.getApp=()=>app
 global.getCurrentPages=()=>[page]
 global.wx={request:()=>{},getStorageSync:k=>storage[k],setStorageSync:(k,v)=>storage[k]=v,showToast:()=>{}}
 require('../miniprogram/app')
 app.onLaunch()
 for(const route of require('../miniprogram/app.json').pages){
  require('../miniprogram/'+route)
  page.setData=function(v){this.data={...this.data,...v}}
  if(page.onShow)page.onShow()
  else page.onLoad({key:'HK:00700'})
  if(route.includes('screen')){
   page.select({currentTarget:{dataset:{i:1}}})
   assert.equal(page.data.rows.length,20)
  }
  if(route.includes('progress')){
   page.setData({name:'餐饮',amount:'500'})
   page.add()
   assert.equal(page.data.total,'6,000.00')
  }
 }
 assert.equal(storage['income.v1'].expenses.length,1)
})
test('实收在行情历史滚出后仍然保留，备份还原不变',()=>{
 const {d,x,run}=setup()
 const event=run().events.find(e=>e.date==='2026-01-23')
 d.paid[event.key]={date:event.date,amount:300}
 x.dividends=[]
 assert.equal(run().income,300)
 assert.equal(run().cards[0].all,'300.00')
 assert.deepEqual(csv.decode(csv.encode(d),c.defaults()).data,d)
})
test('真实快照中 ETF 每十份转每份、汇率及五年财报',()=>{
 const q=require('../miniprogram/snapshot')
 assert.equal(q.items['ETF:510880'].dividends.find(d=>d.ex==='2026-01-21').amount,0.143)
 assert.equal(q.items['HK:00700'].profits.length,5)
 assert.ok(q.fx.USD.rate>0&&q.fx.HKD.rate>0)
})
test('四期派息按期替换，特别股息不续推，排除推算后公告恢复',()=>{
 const {x,run,d}=setup()
 x.dividends=['01','04','07','10'].map(m=>({ex:'2025-'+m+'-20',pay:'2025-'+m+'-25',amount:1}))
 x.dividends.push({ex:'2025-12-01',amount:100,special:true})
 assert.equal(run().expected,'518.40')
 x.dividends.push({ex:'2026-01-22',pay:'2026-01-28',amount:1})
 assert.equal(run().announced,'129.60')
 assert.equal(run().projected,'388.80')
 assert.equal(run().expected,'518.40')
 d.assets[0].skip=['2026-04-20']
 assert.equal(run().expected,'388.80')
 x.dividends.push({ex:'2026-04-24',amount:2})
 assert.equal(run().expected,'648.00')
})
test('实收优先并且公告日期变动不重复计钱',()=>{
 const {x,run,d}=setup()
 x.dividends=[{ex:'2025-02-04',amount:3,period:'中期'}]
 const e=run().events.find(e=>e.can&&e.estimate)
 d.paid[e.key]={date:'2026-02-08',amount:330,rate:0.82,gross:600,tax:168,fee:2,currency:'HKD'}
 x.dividends.push({ex:'2026-04-25',amount:3,period:'中期'})
 assert.equal(run().income,330)
 assert.deepEqual(csv.decode(csv.encode(d),c.defaults()).data,d)
 d.paid[e.key].date='2025-12-31'
 assert.equal(run().income,0)
 assert.equal(run().cards[0].all,'330.00')
})
test('加仓、减仓与清仓保留历史分红，拒绝超卖',()=>{
 const {x,run,d}=setup(),a=d.assets[0]
 x.dividends=['02','11','17','21'].map(i=>({ex:'2026-01-'+i,amount:1}))
 a.trades=[{date:'2026-01-10',delta:100},{date:'2026-01-16',delta:-200},{date:'2026-01-21',delta:-100}]
 assert.equal(run().total,'0.00')
 assert.deepEqual(run().events.filter(e=>e.can).map(e=>e.count),[200,300,100])
 assert.equal(run().expected,'388.80')
 assert.deepEqual(csv.decode(csv.encode(d),d).data,d)
 a.trades[2].delta=-101
 assert.throws(()=>csv.validate(d))
})
test('CSV 库内重复、文件内重复、异常隔离及旧备份',()=>{
 const {d}=setup()
 const row='700,腾讯,HK,HK_CONNECT_RED,200.0,2025-01-15,380'
 const s=csv.header+'\n'+row
 assert.equal(csv.decode(s,d).count,0)
 const list=csv.preview(s+'\n'+row+'\nbad',c.defaults()).lines
 assert.deepEqual(list.map(x=>x.selected),[true,false,false])
 assert.ok(list[1].duplicate&&list[2].error)
 assert.equal(d.assets.length,1)
})
test('条件筛选、基金豁免和财报缺失',()=>{
 const {screen}=require('../miniprogram/utils/screen')
 const a={price:10,pe:5,pb:1,roe:10,profits:[1,2,3],years:['2023','2024','2025'],dividends:[{ex:'2026-01-01',amount:1}]}
 const items={a,b:{...a,pe:15},c:{...a,pb:null},'FUND:000001':{price:5,dividends:a.dividends}}
 const v=screen(items,Object.keys(items),{pe:8,pb:1,n:2,y:5,roe:8},1,'2026-02-01')
 assert.deepEqual(v.hits.map(x=>x.key),['FUND:000001','a'])
 assert.equal(v.missing,1)
 assert.equal(v.rejected,1)
})
test('快照只补数量差且幂等，不清除表外持仓，阻止多批次歧义',()=>{
 const {d}=setup(),{snapshot,apply}=require('../miniprogram/utils/reconcile')
 const s=csv.header+'\n00700,腾讯,HK,HK_CONNECT_RED,150,2026-01-15,400'
 const lines=csv.preview(s,d).lines,date='2026-01-20'
 const a=d.assets[0],old=[a,{id:'b',kind:2}]
 const plan=snapshot(lines,old,date)
 assert.equal(plan[0].delta,-50)
 const assets=apply(old,plan)
 assert.equal(assets.length,2)
 assert.equal(assets[0].buy,a.buy)
 assert.equal(snapshot(lines,assets,date)[0].selected,false)
 assert.ok(snapshot(lines,[a,a],date)[0].error)
 assert.equal(a.trades,undefined)
})
