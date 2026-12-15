const {quantity}=require('./periods')
const same=(a,b)=>a.key===b.key&&a.account===b.account
function snapshot(lines,assets,date){
 return lines.map(l=>{
  if(l.error)return l
  const a=l.asset,matches=assets.filter(b=>same(a,b))
  const blocked=reason=>({...l,error:reason,selected:false})
  if(lines.some(r=>r!==l&&r.asset&&same(a,r.asset)))return blocked('表内同类持仓多行，请先合并数量')
  if(matches.length>1)return blocked('已有多个批次，请在资产页逐笔调整')
  if(!matches.length)return a.buy>date?blocked('买入日期晚于快照'): {...l,selected:true,duplicate:false}
  const existing=matches[0]
  if(existing.buy>date||(existing.trades||[]).some(t=>t.date>date))return blocked('已有更晚记录，不能回填快照')
  const delta=Number((a.shares-quantity(existing,date)).toFixed(8))
  return {...l,target:existing.id,delta,date,duplicate:!delta,selected:!!delta}
 })
}
function apply(assets,lines){
 const result=assets.slice()
 for(const l of lines){
  if(!l.selected||l.error)continue
  if(!l.target)result.push(l.asset)
  else if(l.delta){
   const i=result.findIndex(x=>x.id===l.target),a=result[i]
   if(!a||Number((quantity(a,l.date)+l.delta).toFixed(8))!==l.asset.shares)throw Error('持仓已变化，请重新导入')
   result[i]={...a,trades:(a.trades||[]).concat({date:l.date,delta:l.delta})}
  }
 }
 return result
}
module.exports={snapshot,apply}
