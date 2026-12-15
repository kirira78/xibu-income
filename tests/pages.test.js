const test=require('node:test'),assert=require('node:assert/strict')
const csv=require('../miniprogram/utils/csv'),c=require('../miniprogram/utils/core')
const stock=csv.header+'\n00700,腾讯控股,HK,HK_CONNECT_RED,200,2025-01-15,380'
const legacy=csv.decode(stock,c.defaults()).data
let app,current,store={'income.v1':legacy}
global.App=v=>app=v
global.Page=p=>{
 current=p
 p.data=p.data||{}
 p.setData=function(fields){
  for(const [path,v] of Object.entries(fields)){
   const keys=path.split('.'),last=keys.pop()
   const dest=keys.reduce((d,k)=>d[k],p.data)
   dest[last]=JSON.parse(JSON.stringify(v))
  }
 }
}
global.wx={request(){},getStorageSync:k=>store[k],setStorageSync:(k,v)=>store[k]=v,showToast(){},navigateBack(){}}
global.getCurrentPages=()=>[current]
global.getApp=()=>app
require('../miniprogram/app')
function load(name){
 require('../miniprogram/pages/'+name+'/index')
 current.onLoad?.();current.onShow?.()
 return current
}
const event=(data,value)=>({currentTarget:{dataset:data},detail:{value}})
test('从旧版升级，手动选择疑似重复行，保留首次备份',()=>{
 app.onLaunch()
 assert.deepEqual(store['income.beforeV02'],legacy)
 app.pending=csv.preview(stock,app.db).lines
 const page=load('import')
 assert.equal(page.data.count,0)
 page.toggle(event({i:0}))
 assert.equal(page.data.count,1)
 page.submit()
 assert.equal(app.db.assets.length,2)
 app.onLaunch()
 assert.equal(store['income.beforeV02'].assets.length,1)
})
test('页面记录清仓，进入收款页填写实扣税费并锁定净额',()=>{
 const a=load('assets'),today=c.iso(new Date())
 const year=+today.slice(0,4)
 app.q={asof:today,fx:{HKD:{rate:0.9}},items:{'HK:00700':{currency:'HKD',price:400,dividends:[{ex:(year-1)+'-01-01',pay:(year-1)+'-01-04',amount:2}]}}}
 app.db=JSON.parse(JSON.stringify(legacy))
 app.db.assets[0].buy=(year-2)+'-01-01'
 a.trade(event({id:app.db.assets[0].id}))
 a.changeTrade(event({k:'mode'},2));a.record()
 assert.equal(a.data.total,'0.00')
 const page=load('calendar')
 const i=page.data.events.findIndex(e=>e.can&&!e.estimate)
 assert.ok(i>=0)
 page.mark(event({i}))
 page.edit(event({k:'tax'},'100'))
 page.edit(event({k:'fee'},'10'))
 page.edit(event({k:'rate'},'0.8'))
 assert.equal(page.data.result,232)
 page.confirm()
 const receipt=Object.values(app.db.paid)[0]
 assert.equal(receipt.amount,232)
 app.save(d=>d.fx.HKD=1)
 assert.equal(c.calc(app.db,app.q).cards[0].all,'232.00')
})
