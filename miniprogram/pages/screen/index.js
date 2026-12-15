const app=getApp(),{ttm}=require('../../utils/core')
const metric=v=>v==null?'—':Number(v).toFixed(2)
Page({
 data:{tab:0,s:'',limit:20},
 onShow(){this.draw()},
 draw(){
  const {tab,s,limit}=this.data,q=app.q,gs=app.db.groups
  const tabs=[gs[0].name,...Object.keys(q.groups),...gs.slice(1).map(g=>g.name)]
  const g=q.groups[tabs[tab]],custom=gs.find(x=>x.name===tabs[tab])
  const keys=s?app.search(s):g?Object.keys(g.names):custom?custom.keys:[]
  const rows=keys.slice(0,limit).map(key=>{
   const x=q.items[key]||{}
   return {key,name:x.name||key,fund:key.startsWith('FUND:'),yield:x.price?(100*ttm(x)/x.price).toFixed(2)+'%':'—',roe:metric(x.roe),pe:metric(x.pe),pb:metric(x.pb),profits:x.profits||[],stale:x.stale}
  })
  this.setData({tabs,rows,more:keys.length>limit,source:!s&&g?g.source+' '+(g.date||'')+(g.stale?' · 未更新':''):'',custom:tab>4})
 },
 onReachBottom(){if(this.data.more){this.setData({limit:this.data.limit+20});this.draw()}},
 search(e){this.setData({s:e.detail.value.trim(),limit:20});this.draw()},
 select(e){this.setData({tab:e.currentTarget.dataset.i,s:'',limit:20});this.draw()},
 group(e){
  const rename=e.currentTarget.dataset.rename,old=this.data.tabs[this.data.tab]
  wx.showModal({title:rename?'重命名分组':'新建分组',editable:true,placeholderText:'分组名称',success:r=>{
   if(!r.confirm)return
   const name=(r.content||'').trim()
   if(!name||this.data.tabs.includes(name)||name in Object.prototype)return app.toast('名称为空或已存在')
   if(app.save(d=>{
    if(rename)d.groups.find(g=>g.name===old).name=name
    else d.groups.push({name,keys:[]})
   })){this.setData({s:'',tab:this.data.tabs.indexOf(name)});this.draw()}
  }})
 },
 remove(){
  const name=this.data.tabs[this.data.tab]
  app.confirm('删除分组「'+name+'」？',()=>{this.setData({tab:0});app.save(d=>d.groups=d.groups.filter(g=>g.name!==name))})
 },
 go(e){wx.navigateTo({url:'/pages/detail/index?key='+encodeURIComponent(e.currentTarget.dataset.key)})}
})
