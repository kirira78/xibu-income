const app=getApp(),{ttm}=require('../../utils/core')
Page({
 onLoad(o){this.key=decodeURIComponent(o.key);this.draw()},
 draw(){
  const key=this.key,x=app.q.items[key]||{},cash=ttm(x)
  const levels=(app.db.levels[key]||[5,5.5,6]).map(rate=>({rate,price:x.dividends?(cash*100/rate).toFixed(3):'—'}))
  this.setData({key,name:x.name||key,currency:x.currency||'',cash:cash.toFixed(4),levels,groups:app.db.groups.map(g=>({name:g.name,on:g.keys.includes(key)}))})
 },
 toggle(e){
  app.save(d=>{
   const g=d.groups[e.currentTarget.dataset.i],k=this.key
   g.keys=g.keys.includes(k)?g.keys.filter(x=>x!==k):g.keys.concat(k)
  })
 },
 change(e){
  const i=e.currentTarget.dataset.i
  wx.showModal({title:'目标股息率（%）',editable:true,placeholderText:'例如 5.5',success:r=>{
   if(!r.confirm)return
   const rate=Number(r.content)
   if(!Number.isFinite(rate)||rate<=0)return app.toast('请输入正数')
   this.update(i,rate)
  }})
 },
 remove(e){this.update(e.currentTarget.dataset.i)},
 update(i,v){
  const l=this.data.levels.map(x=>x.rate)
  if(i!=null&&i!=='')l.splice(i,1)
  if(v&&!l.includes(v))l.push(v)
  app.save(d=>d.levels[this.key]=l.sort((a,b)=>a-b))
 }
})
