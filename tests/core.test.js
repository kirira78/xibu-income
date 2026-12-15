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
 assert.equal(run().expected,'518.40')
 assert.equal(run().events.filter(e=>e.can&&e.date.startsWith('2026')).length,1)
 d.fx.HKD=1;d.tax.HK_CONNECT_RED=0
 assert.equal(run().income,800)
 const e=run().events.at(-1)
 d.paid[e.key]=780
 assert.equal(run().cards[0].paid,'780.00')
 assert.equal(run().cards[0].all,'780.00')
 assert.equal(run().income,780)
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
 global.wx={getStorageSync:k=>storage[k],setStorageSync:(k,v)=>storage[k]=v,showToast:()=>{}}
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
