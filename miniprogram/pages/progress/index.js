const app=getApp(),{money,calc}=require('../../utils/core'),{id}=require('../../utils/csv')
Page({
 data:{period:0,options:['每月','每年'],name:'',amount:''},
 onShow(){this.draw()},
 draw(){
  let total=0
  const income=calc(app.db,app.q).income
  const rows=app.db.expenses.map(x=>{
   const n=x.amount*(x.monthly?12:1),left=income-total
   total+=n
   return {...x,annual:money(n),status:left>=n?'已覆盖':left>0?'已覆盖 ¥ '+money(left):'未覆盖'}
  })
  const pct=total?income/total*100:0
  this.setData({rows,total:money(total),income:money(income),pct:pct.toFixed(2),width:Math.min(100,pct)})
 },
 edit(e){this.setData({[e.currentTarget.dataset.k]:e.detail.value})},
 add(){
  const {name,amount,period}=this.data
  if(!name.trim()||!(+amount>0))return app.toast('请输入项目和正数金额')
  if(app.save(d=>d.expenses.push({id:id(),name:name.trim(),amount:+amount,monthly:+period===0})))this.setData({name:'',amount:''})
 },
 remove(e){app.confirm('删除这笔支出？',()=>app.save(d=>d.expenses.splice(e.currentTarget.dataset.i,1)))}
})
