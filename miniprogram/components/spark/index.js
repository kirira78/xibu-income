Component({
 properties:{points:{type:Array,value:[],observer(){this.paint()}}},
 lifetimes:{ready(){this.paint()}},
 methods:{
  paint(){
   const a=this.data.points||[]
   if(a.length<2)return
   this.createSelectorQuery().select('.spark').fields({node:true,size:true}).exec(res=>{
    if(!res[0]||!res[0].node)return
    const {node,width:w,height:h}=res[0],ctx=node.getContext('2d'),ratio=2
    node.width=w*ratio;node.height=h*ratio;ctx.scale(ratio,ratio)
    const min=Math.min(...a),max=Math.max(...a)
    ctx.strokeStyle='#00765b';ctx.lineWidth=1.8;ctx.beginPath()
    a.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](2+(w-4)*i/(a.length-1),max===min?h/2:h-4-(p-min)*(h-8)/(max-min)))
    ctx.stroke()
   })
  }
 }
})
