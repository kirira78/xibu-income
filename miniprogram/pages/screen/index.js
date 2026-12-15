const app=getApp(),{screen,sorts}=require('../../utils/screen')
const metric=v=>v==null?'—':Number(v).toFixed(2)
Page({
 data:{sorts,order:0,filters:{},fields:[{k:'y',label:'最低股息率 %'},{k:'roe',label:'最低 ROE %'},{k:'pe',label:'最高 PE（正值）'},{k:'pb',label:'最高 PB（正值）'},{k:'n',label:'利润连续增长年数 ≥'}],tab:0,s:'',limit:20},
 onShow(){this.draw()},
 draw(){
  const {tab,s,limit}=this.data,q=app.q,gs=app.db.groups
  const tabs=[gs[0].name,...Object.keys(q.groups),...gs.slice(1).map(g=>g.name)]
  const g=q.groups[tabs[tab]],custom=gs.find(x=>x.name===tabs[tab])
  const keys=s?app.search(s):g?Object.keys(g.names):custom?custom.keys:[]
  const {hits,missing,rejected}=screen(q.items,keys,this.data.filters,this.data.order)
  const rows=hits.slice(0,limit).map(({key,x,y,n,fund})=>({
   key,name:x.name||key,fund,yield:y==null?'—':y.toFixed(2)+'%',roe:metric(x.roe),pe:metric(x.pe),pb:metric(x.pb),profits:x.profits||[],growth:n==null?'—':n,stale:!!x.stale
  }))
  this.setData({tabs,rows,missing,rejected,hits:hits.length,more:hits.length>limit,source:!s&&g?g.source+' '+(g.date||'')+(g.stale?' · 未更新':''):'',custom:tab>4})
 },
 panel(){this.setData({panelOpen:!this.data.panelOpen})},
 sort(e){this.setData({order:+e.detail.value,limit:20});this.draw()},
 apply(e){
  const filters=e.detail.value
  if(Object.values(filters).some(v=>v!==''&&!Number.isFinite(+v))||(+filters.n<0||+filters.n>4||!Number.isInteger(+filters.n)))return app.toast('增长年数请填 0 至 4 的整数')
  this.setData({filters,limit:20,panelOpen:false});this.draw()
 },
 reset(){this.setData({filters:{},order:0,limit:20,panelOpen:false});this.draw()},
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
