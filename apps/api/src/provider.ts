export class ProviderError extends Error {}
export function explain(error:unknown){
  return error instanceof ProviderError ? error.message : 'The AI service could not be reached. Please retry.'
}
export async function generate(messages:{role:string,content:string}[]){
  const groq=process.env.GROQ_API_KEY?.trim()
  const key=groq||process.env.OLLAMA_API_KEY?.trim()
  const base=(process.env.OLLAMA_URL?.trim()||'http://127.0.0.1:11434').replace(/\/+$/,'').replace(/\/api(?:\/chat)?$/,'')
  const model=process.env.OLLAMA_MODEL?.trim()||'qwen2.5:3b'
  const body=groq?{model:'openai/gpt-oss-20b',reasoning_effort:'low',max_completion_tokens:2048}
    :{model,...(model.startsWith('gpt-oss:')?{think:'low'}:{}),options:{num_predict:2048}}
  const response=await fetch(groq?'https://api.groq.com/openai/v1/chat/completions':base+'/api/chat',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
    headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
    body:JSON.stringify({...body,stream:false,messages})
  })
  if(!response.ok)throw new ProviderError(({401:'AI key rejected.',402:'AI provider requires credits.',403:'AI access denied.',429:'AI usage limit reached. Try again later.'} as Record<number,string>)[response.status]||'AI provider returned HTTP '+response.status+'.')
  const data=await response.json() as {choices?:{message?:{content:string}}[],message?:{content:string}}
  const answer=groq?data.choices?.[0]?.message?.content:data.message?.content
  if(typeof answer!=='string'||!answer.trim())throw new ProviderError('The model returned no readable answer.')
  return answer.trim()
}
