const {ttm}=require('./core')
const sorts=['默认顺序','股息率从高到低','ROE 从高到低','PE 从低到高','PB 从低到高','利润连续增长年数从高到低']
function completeYears(x,n){
 const dates=(x.years||[]).slice(-n-1).map(d=>+d.slice(0,4))
 return dates.length===n+1&&dates.every((v,i)=>!i||v===dates[i-1]+1)&&(x.profits||[]).slice(-n-1).every(Number.isFinite)
}
function growth(x){
 const a=x.profits||[],years=(x.years||[]).map(y=>Number(y.slice(0,4)))
 if(a.length<2||years.length!==a.length)return null
 let n=0
 for(let i=a.length-1;i>0;i--){
  if(years[i]-years[i-1]!==1||!Number.isFinite(a[i])||!Number.isFinite(a[i-1]))break
  if(a[i]<=a[i-1])break
  n++
 }
 return n
}
function screen(items,keys,f={},order=0,today){
 let missing=0,rejected=0
 const hits=[]
 for(const key of keys){
  const x=items[key]||{},fund=key.startsWith('FUND:')
  const y=x.price&&Array.isArray(x.dividends)?100*ttm(x,today)/x.price:null
  const n=growth(x)
  const values={y,roe:x.roe,pe:x.pe,pb:x.pb,n}
  const checks=Object.keys(values).filter(k=>f[k]!=null&&f[k]!==''&&(!fund||k==='y'))
  if(checks.some(k=>!Number.isFinite(values[k])||(k==='n'&&!completeYears(x,+f.n)))){
   missing++;continue
  }
  if(checks.some(k=>['pe','pb'].includes(k)?values[k]<=0||values[k]>+f[k]:values[k]<+f[k])){
   rejected++;continue
  }
  hits.push({key,x,fund,...values})
 }
 const field=['','y','roe','pe','pb','n'][order]
 if(field)hits.sort((a,b)=>{
  if(a[field]==null||b[field]==null)return Number(a[field]==null)-Number(b[field]==null)
  return (a[field]-b[field])*(['pe','pb'].includes(field)?1:-1)
 })
 return {hits,missing,rejected}
}
module.exports={screen,sorts,growth}
