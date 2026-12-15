// Match a regular announcement to at most one previous-year instalment.
function periods(history,year,shift){
 const current=history.filter(d=>d.ex.startsWith(year)).map(d=>({...d}))
 const slots=history.filter(d=>+d.ex.slice(0,4)===+year-1&&!d.special)
  .map(d=>({...d,ex:shift(d.ex,12),pay:d.pay?shift(d.pay,12):'',projected:true}))
 const pairs=[]
 for(const d of current){
  if(d.special)continue
  for(const s of slots){
   const days=Math.abs(Date.parse(s.ex)-Date.parse(d.ex))/86400000
   const exact=s.period&&d.period&&s.period===d.period
   if((s.period&&d.period&&!exact)||(!exact&&days>45))continue
   pairs.push({d,s,score:days+(exact?0:500)})
  }
 }
 for(const {d,s} of pairs.sort((a,b)=>a.score-b.score)){
  if(d.slot||s.used)continue
  d.slot=s.ex;s.used=true
 }
 return history.filter(d=>!d.ex.startsWith(year)).concat(current,slots.filter(s=>!s.used&&!current.some(d=>d.ex===s.ex)))
}
function quantity(a,when){
 if(when<a.buy)return 0
 return Number((a.trades||[]).reduce((n,t)=>t.date<=when?n+t.delta:n,a.shares).toFixed(8))
}
module.exports={periods,quantity}
