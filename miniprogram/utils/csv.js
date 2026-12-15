const {defaults,accounts,iso}=require('./core')
const header='code,name,market,account_type,shares,buy_date,cost_price'
const id=()=>Date.now().toString(36)+Math.random().toString(36).slice(2)
const ok=(v,msg='数据格式错误')=>{if(!v)throw Error(msg)}
const num=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
const date=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&iso(new Date(v+'T12:00:00'))===v
const key=v=>/^(A|ETF|HK|US|FUND):[A-Z0-9.-]+$/.test(v)
function validate(d){
 const ids=new Set()
 ok(Array.isArray(d.assets)&&Array.isArray(d.groups)&&Array.isArray(d.expenses))
 for(const k of ['tax','levels','paid','fx'])ok(d[k]&&Object.getPrototypeOf(d[k])===Object.prototype)
 for(const a of d.assets){
  ok(a.id&&!ids.has(a.id)&&a.name&&Number.isInteger(a.kind)&&a.kind>=0&&a.kind<6&&(a.cost===''||num(a.cost)),'请检查名称、类别与成本')
  ids.add(a.id)
  if(!a.kind)ok(key(a.key)&&num(a.shares)&&a.shares>0&&date(a.buy)&&Object.keys(accounts).slice(0,-1).includes(a.account),'请检查证券代码、账户、数量及买入日期')
  else ok(num(a.annual)&&date(a.date)&&[1,4,12].includes(a.freq)&&(a.value===''||num(a.value)),'请检查收益、日期和现价值')
 }
 for(const e of d.expenses)ok(e.id&&e.name&&num(e.amount)&&typeof e.monthly==='boolean')
 ok(d.groups[0].name==='自选'&&d.groups.every(g=>g.name&&Array.isArray(g.keys)&&g.keys.every(key)))
 for(const k of Object.keys(accounts))ok(num(d.tax[k])&&d.tax[k]<=100)
 ok(d.tax.FUND_TAX_FREE===0&&Object.keys(d.fx).every(k=>['USD','HKD'].includes(k)&&num(d.fx[k])&&d.fx[k]>0))
 ok(Object.values(d.paid).every(v=>num(v)||(v&&num(v.amount)&&date(v.date)))&&Object.values(d.levels).every(l=>Array.isArray(l)&&l.every(v=>num(v)&&v>0)))
 return d
}
function parse(s){
 const rows=[],row=[]
 let field='',quoted=false
 s=s.replace(/^\uFEFF/,'')+'\n'
 for(let i=0;i<s.length;i++){
  const c=s[i]
  if(c==='"'){
   if(quoted&&s[i+1]==='"'){field+='"';i++}else quoted=!quoted
  }else if(!quoted&&(c===','||c==='\n')){
   row.push(field.replace(/\r$/,''));field=''
   if(c==='\n'){if(row.some(Boolean))rows.push(row.slice());row.length=0}
  }else field+=c
 }
 ok(!quoted&&rows.length>1,'CSV 为空或引号未闭合')
 return rows
}
function encode(d){
 const cell=s=>'"'+s.replace(/"/g,'""')+'"'
 return '\uFEFFsection,json\r\n'+Object.keys(defaults()).map(k=>k+','+cell(JSON.stringify(d[k]))).join('\r\n')
}
function decode(s,db){
 const [h,...rows]=parse(s)
 if(h.join(',')==='section,json'){
  const data={}
  for(const [k,v] of rows){ok(Object.keys(defaults()).includes(k));data[k]=JSON.parse(v)}
  return {restore:true,data:validate(data)}
 }
 ok(h.join(',')===header,'表头应为 '+header)
 const assets=rows.map(row=>{
  const [code,name,m,account,n,buy,c]=row.map(s=>s.trim())
  ok(row.length===7&&code&&n,'持仓列数或内容错误')
  return {id:id(),name,kind:0,key:m+':'+code.toUpperCase().padStart(m==='HK'?5:m==='US'?0:6,'0'),account,shares:+n,buy,cost:c===''?'':+c}
 })
 return {restore:false,data:validate({...db,assets:db.assets.concat(assets)}),count:assets.length}
}
module.exports={id,encode,decode,validate,header}
