const {llm}=require('../core/llm.cjs')
module.exports=async(s,mode)=>{
 const {message,metrics}=await llm(s,'agent',[{role:'system',content:'Reply with JSON only.'},{role:'user',content:'Return {"ok":true}'}])
 console.log(metrics,JSON.parse(message.content).ok)
}
