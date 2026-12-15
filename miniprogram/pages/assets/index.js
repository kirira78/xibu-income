const {quantity}=require('../../utils/periods')
const app=getApp(),c=require('../../utils/core'),{id}=require('../../utils/csv')
const types=Object.keys(c.accounts).slice(0,-1)
Page({
 data:{kinds:c.kinds,labels:types.map(k=>c.accounts[k]),freqs:['每月','每季','每年'],open:-1},
 onShow(){this.draw()},
 draw(){const {events,...overview}=c.calc(app.db,app.q);this.setData({...overview,status:app.status||'同步中',asof:app.q.asof.slice(0,10)})},
 toggle(e){const i=e.currentTarget.dataset.i;this.setData({open:this.data.open===i?-1:i})},
 add(){this.setData({show:true,kind:0,form:{date:c.iso(new Date()),freq:0,account:0},hits:[]})},
 close(){this.setData({show:false})},
 kind(e){this.setData({kind:+e.detail.value,form:{date:c.iso(new Date()),freq:0,account:0},hits:[]})},
 edit(e){
  const k=e.currentTarget.dataset.k,v=e.detail.value
  this.setData({['form.'+k]:v})
  if(!this.data.kind&&k==='name')this.setData({'form.key':'',hits:app.search(v).slice(0,10).map(key=>({key,name:app.q.items[key].name}))})
 },
 pick(e){
  const k=e.currentTarget.dataset.key
  this.setData({'form.key':k,'form.name':app.q.items[k].name,'form.account':({A:0,HK:1,US:4,ETF:5,FUND:5})[k.split(':')[0]],hits:[]})
 },
 submit(){
  const {form:f,kind}=this.data
  const a={id:id(),kind,name:(f.name||'').trim(),cost:f.cost?+f.cost:''}
  if(!kind){
   if(!f.key)return app.toast('请从搜索列表选择证券')
   if(!f.shares||+f.shares<=0)return app.toast('请输入正数持仓数量')
   Object.assign(a,{key:f.key,buy:f.date,shares:+f.shares,account:types[f.account]})
  }else{
   if(!f.annual)return app.toast('请填写年度收入')
   Object.assign(a,{annual:+f.annual,model:f.model||'',date:f.date,freq:[12,4,1][f.freq],value:f.value?+f.value:''})
  }
  if(app.save(d=>d.assets.push(a)))this.setData({show:false,open:kind})
 },
 trade(e){
  const a=app.db.assets.find(x=>x.id===e.currentTarget.dataset.id)
  const today=c.iso(new Date())
  this.setData({lot:a,today,tradeDate:today,mode:0,volume:'',available:quantity(a,today),modes:['加仓','减仓','清仓']})
 },
 changeTrade(e){
  const k=e.currentTarget.dataset.k,v=e.detail.value
  this.setData({[k]:k==='mode'?+v:v})
  this.setData({available:quantity(this.data.lot,this.data.tradeDate)})
 },
 closeTrade(){this.setData({lot:null})},
 record(){
  const {lot,mode,tradeDate,volume,available}=this.data
  const n=mode===2?available:+volume
  if(!(n>0)||!Number.isFinite(n)||Number(n.toFixed(8))!==n)return app.toast('请输入有效数量，最多 8 位小数')
  if(mode&&n>available)return app.toast('不能超过当日持仓')
  if(app.save(d=>{
   const a=d.assets.find(x=>x.id===lot.id)
   a.trades=(a.trades||[]).concat({date:tradeDate,delta:mode?-n:n}).sort((a,b)=>a.date.localeCompare(b.date))
  }))this.closeTrade()
 },
 undoTrade(e){
  const id=this.data.lot.id,i=e.currentTarget.dataset.i
  app.confirm('撤销这笔数量变动？已确认的收款保留。',()=>{
   if(app.save(d=>d.assets.find(a=>a.id===id).trades.splice(i,1)))this.closeTrade()
  })
 },
 remove(e){
  const k=e.currentTarget.dataset.id
  app.confirm('仅用于纠正录入错误。将删除此资产、数量变动及所有收款记录。卖完股票请使用清仓，仍要删除吗？',()=>app.save(d=>{
   d.assets=d.assets.filter(a=>a.id!==k)
   for(const p in d.paid)if(p.startsWith(k+'|'))delete d.paid[p]
  }))
 },
 load(){this.close();app.importFile()}
})
