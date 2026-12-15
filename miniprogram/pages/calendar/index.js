const app=getApp(),{calc}=require('../../utils/core')
Page({
 data:{filter:0,tabs:['全部','待收','已收']},
 onShow(){this.draw()},
 draw(){
  const f=this.data.filter
  this.setData({events:calc(app.db,app.q).events.filter(e=>!f||e.paid===(f===2))})
 },
 filter(e){this.setData({filter:e.currentTarget.dataset.i});this.draw()},
 mark(e){
  const x=this.data.events[e.currentTarget.dataset.i]
  if(x.paid)return app.confirm('撤销到账确认？',()=>app.save(d=>delete d.paid[x.key]))
  wx.showModal({title:'确认实收人民币',editable:true,placeholderText:'留空按预计金额',success:r=>{
   if(r.confirm)app.save(d=>d.paid[x.key]={date:x.date,amount:Number((r.content||x.amount).replace(/,/g,''))})
  }})
 }
})
