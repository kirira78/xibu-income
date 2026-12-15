const app=getApp(),{calc,iso,money}=require('../../utils/core')
const rounded=x=>Number(x.toFixed(8))
Page({
 data:{filter:0,tabs:['全部','待收','已收']},
 onShow(){this.draw()},
 draw(){
  const f=this.data.filter
  this.setData({events:calc(app.db,app.q).events.filter(e=>!f||e.paid===(f===2))})
 },
 filter(e){this.setData({filter:e.currentTarget.dataset.i});this.draw()},
 skip(e){
  const x=this.data.events[e.currentTarget.dataset.i]
  app.save(d=>{
   const a=d.assets.find(a=>a.id===x.id)
   a.skip=x.excluded?a.skip.filter(v=>v!==x.ex):(a.skip||[]).concat(x.ex)
  })
 },
 mark(e){
  const x=this.data.events[e.currentTarget.dataset.i]
  const today=iso(new Date())
  const form=x.receipt&&x.receipt.gross!=null?x.receipt:{
   date:x.paid?x.date:x.date>today?today:x.date,gross:rounded(x.gross||0),tax:rounded(x.tax||0),
   fee:0,rate:x.rate||1,currency:x.currency||'CNY',amount:+x.amount.replace(/,/g,'')
  }
  this.setData({x,today,form,manual:x.paid,expanded:x.paid})
  this.recalc()
 },
 expand(){this.setData({expanded:!this.data.expanded})},
 close(){this.setData({x:null})},
 edit(e){
  const k=e.currentTarget.dataset.k
  this.setData({['form.'+k]:e.detail.value})
  if(k==='amount')this.setData({manual:e.detail.value!==''})
  this.recalc()
 },
 recalc(){
  const f=this.data.form
  const calculated=(+f.gross-f.tax-f.fee)*f.rate
  this.setData({calculated:money(calculated),result:this.data.manual?+f.amount:+calculated.toFixed(2)})
 },
 confirm(){
  const {x,form,result}=this.data
  const record={date:form.date,amount:result,currency:form.currency}
  for(const k of ['gross','tax','fee','rate']){
   if(form[k]===''||!Number.isFinite(+form[k])||+form[k]<0)return app.toast('请检查原币金额和汇率')
   record[k]=+form[k]
  }
  if(!record.rate||record.tax+record.fee>record.gross||!Number.isFinite(result)||result<0)return app.toast('请检查汇率与净额')
  if(app.save(d=>d.paid[x.key]=record))this.close()
 },
 undo(){
  const key=this.data.x.key
  app.confirm('撤销这笔收款确认？',()=>{if(app.save(d=>delete d.paid[key]))this.close()})
 }
})
