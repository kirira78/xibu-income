const core=require('./utils/core'),csv=require('./utils/csv'),base=require('./config')
const toast=title=>wx.showToast({title,icon:'none'})
App({
 onLaunch(){
  this.db=wx.getStorageSync('income.v1')||core.defaults()
  this.q=wx.getStorageSync('quotes.v1')||require('./snapshot')
  this.refresh()
 },
 async refresh(){
  if(!base){this.status='内置快照 · 未配置更新地址';return}
  const load=name=>new Promise((resolve,reject)=>wx.request({url:base+'/'+name+'.json',success:r=>r.statusCode===200?resolve(r.data):reject(),fail:reject}))
  try{
   const [m,i]=await Promise.all(['market_data','indices'].map(load))
   if(!m.asof||m.asof!==i.asof||!m.items||!i.groups||!m.fx.HKD||!m.fx.USD)throw Error()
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
     const x=csv.decode(f.data,this.db)
     this.confirm(x.restore?'用备份覆盖全部个人数据？':'追加 '+x.count+' 条持仓？重复导入会重复计入。',()=>{if(this.save(d=>Object.assign(d,x.data)))toast('已导入')})
    }catch(e){toast(e.message)}
   },fail:()=>toast('读取失败')})
  }})
 },
 exportFile(){
  const filePath=wx.env.USER_DATA_PATH+'/income.csv'
  wx.getFileSystemManager().writeFile({filePath,data:csv.encode(this.db),encoding:'utf8',success:()=>wx.shareFileMessage({filePath,fail:()=>toast('未分享，请在手机微信中操作')}),fail:()=>toast('写入失败')})
 },toast
})
