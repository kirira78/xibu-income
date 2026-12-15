const core=require('./utils/core'),csv=require('./utils/csv'),base=require('./config')
const toast=title=>wx.showToast({title,icon:'none'})
App({
 onLaunch(){
  const previous=wx.getStorageSync('income.v1')
  this.db=previous||core.defaults()
  if(!wx.getStorageSync('income.migrated02')){
   try{
    if(previous&&!wx.getStorageSync('income.beforeV02'))wx.setStorageSync('income.beforeV02',previous)
    wx.setStorageSync('income.migrated02',true)
   }catch(e){toast('升级备份失败，请先导出 CSV')}
  }
  const cached=wx.getStorageSync('quotes.v1'),snapshot=require('./snapshot')
  this.q=cached&&cached.asof>snapshot.asof?cached:snapshot
  this.refresh()
 },
 async refresh(){
  if(!base){this.status='内置快照 · 未配置更新地址';return}
  const load=name=>new Promise((resolve,reject)=>wx.request({url:base+'/'+name+'.json',success:r=>r.statusCode===200?resolve(r.data):reject(),fail:reject}))
  try{
   const [m,i]=await Promise.all(['market_data','indices'].map(load))
   if(!m.asof||m.asof!==i.asof||!m.items||!i.groups||!m.fx.HKD||!m.fx.USD)throw Error()
   if(m.asof<this.q.asof){this.status='本机快照较新';this.render();return}
   const q={...m,groups:i.groups}
   wx.setStorageSync('quotes.v1',q);this.q=q;this.status='已同步'
  }catch(e){this.status='更新失败 · 使用本机快照'}
  this.render()
 },
 render(){const p=getCurrentPages().slice(-1)[0];if(p&&p.draw)p.draw()},
 save(change){
  try{
   const d=JSON.parse(JSON.stringify(this.db))
   change(d);csv.validate(d);wx.setStorageSync('income.v1',d);this.db=d
  }catch(e){toast(e.message||'保存失败');return false}
  this.render();return true
 },
 search(s){
  return Object.keys(this.q.items).filter(k=>(k+' '+this.q.items[k].name).toUpperCase().includes(s.trim().toUpperCase()))
 },
 confirm(content,fn){wx.showModal({title:'请确认',content,success:r=>{if(r.confirm)fn()}})},
 importFile(){
  wx.chooseMessageFile({count:1,type:'file',extension:['csv'],success:r=>{
   wx.getFileSystemManager().readFile({filePath:r.tempFiles[0].path,encoding:'utf8',success:f=>{
    try{
     const x=csv.preview(f.data,this.db)
     if(x.restore){
      this.confirm('用备份覆盖全部个人数据？',()=>{if(this.save(d=>Object.assign(d,x.data)))toast('已恢复')})
     }else{
      this.pending=x.lines
      wx.navigateTo({url:'/pages/import/index'})
     }
    }catch(e){toast(e.message)}
   },fail:()=>toast('读取失败')})
  }})
 },
 exportFile(backup=false){
  const filePath=wx.env.USER_DATA_PATH+(backup?'/income-v01.csv':'/income.csv')
  wx.getFileSystemManager().writeFile({filePath,data:csv.encode(backup?wx.getStorageSync("income.beforeV02"):this.db),encoding:'utf8',success:()=>wx.shareFileMessage({filePath,fail:()=>toast('未分享，请在手机微信中操作')}),fail:()=>toast('写入失败')})
 },toast
})
