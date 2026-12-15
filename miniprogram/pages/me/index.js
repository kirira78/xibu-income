const app=getApp(),c=require('../../utils/core')
Page({
 onShow(){this.draw()},
 draw(){
  const {tax,fx}=app.db
  this.setData({legacy:!!wx.getStorageSync('income.beforeV02'),taxes:Object.keys(tax).filter(k=>k!=='FUND_TAX_FREE').map(k=>({k,name:c.accounts[k],value:tax[k]})),
   rates:['HKD','USD'].map(k=>({k,...app.q.fx[k],manual:fx[k]||''})),status:app.status||'同步中',date:app.q.asof.slice(0,10)})
 },
 save(e){
  const values=e.detail.value
  if(app.save(d=>{
   for(const k in values){
    if(k==='HKD'||k==='USD'){
     if(values[k]==='')delete d.fx[k]
     else d.fx[k]=+values[k]
    }else d.tax[k]=+values[k]
   }
  }))app.toast('已保存并重新计算')
 },
 legacy(){app.exportFile(true)},
 load(){app.importFile()},backup(){app.exportFile()},refresh(){app.refresh()}
})
