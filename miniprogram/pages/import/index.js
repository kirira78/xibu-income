const {snapshot,apply}=require('../../utils/reconcile')
const app=getApp(),{calc,iso}=require('../../utils/core')
Page({
 data:{mode:0,modes:['追加买入批次','核对持仓快照'],today:iso(new Date()),date:iso(new Date())},
 onLoad(){this.original=app.pending||[];this.reset()},
 reset(){
  this.lines=this.data.mode?snapshot(this.original,app.db.assets,this.data.date):this.original.map(l=>({...l}))
  this.draw()
 },
 change(e){
  const k=e.currentTarget.dataset.k,v=e.detail.value
  this.setData({[k]:k==='mode'?+v:v});this.reset()
 },
 onUnload(){app.pending=null},
 draw(){
  if(!this.lines)return
  const assets=this.lines.filter(l=>l.selected).map(l=>l.asset)
  const before=calc(app.db,app.q),after=calc({...app.db,assets:apply(app.db.assets,this.lines)},app.q)
  const lines=this.lines.map(l=>({...l,missing:l.asset&&!(app.q.items[l.asset.key]||{}).price}))
  this.setData({lines,count:assets.length,invalid:lines.filter(l=>l.error).length,duplicates:lines.filter(l=>l.duplicate).length,
    old:before.total,next:after.total,income:before.expected,expected:after.expected})
 },
 toggle(e){
  const l=this.lines[e.currentTarget.dataset.i]
  if(l.error||l.target&&!l.delta)return
  l.selected=!l.selected;this.draw()
 },
 submit(){
  const chosen=this.lines.filter(l=>l.selected)
  if(!chosen.length||this.busy)return
  this.busy=true
  if(app.save(d=>d.assets=apply(d.assets,this.lines)))wx.navigateBack()
  else this.busy=false
 }
})
