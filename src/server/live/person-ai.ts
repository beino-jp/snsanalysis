import {validAiText} from './ai-response-text';
import OpenAI from 'openai';
import {aiRemainingEstimate,AI_RETRY_OUTPUT_TOKENS} from './ai-budget';
import {EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
import {promptTokenCeiling} from './token-budget';
type Options={index:number;state:any;prompt:any;inputLimit:number;ceilingYen:number;firstOutputLimit?:number;checkActive?:()=>Promise<void>;save:()=>Promise<void>;intent:(key:string,fn:()=>Promise<void>)=>Promise<void>};
// Retry only a response whose usage is already known. Transport failures and
// missing usage remain ambiguous paid operations and are never retried here.
export async function personAi(options:Options){
 const {index,state,prompt,inputLimit,ceilingYen,save,intent}=options;
 if(promptTokenCeiling(prompt.formatted)>inputLimit)throw Error('AI_INPUT_LIMIT');
 const issue=async(reason:string,attempts:number)=>{
  state.aiIssues??=[];state.aiIssues=state.aiIssues.filter((i:any)=>i.index!==index);state.aiIssues.push({index,reason,attempts});await save();return null;
 };
 const first=options.firstOutputLimit??EXPANDED_AI_OUTPUT_TOKENS;
 if(![EXPANDED_AI_OUTPUT_TOKENS,AI_RETRY_OUTPUT_TOKENS].includes(first))throw Error('AI_PROTOCOL_INVALID');
 for(let attempt=0;attempt<2;attempt++){
  const limit=attempt===0?first:AI_RETRY_OUTPUT_TOKENS;
  if(limit>EXPANDED_AI_OUTPUT_TOKENS&&aiRemainingEstimate(state,index,limit,inputLimit)>ceilingYen){
   if(attempt===0)throw Error('ANALYSIS_ESTIMATE_LIMIT');
   return issue('retry_budget',attempt);
  }
  let response:any;
  const call=async()=>{
   const ai=new OpenAI({apiKey:process.env.OPENAI_API_KEY,maxRetries:0,timeout:60000});
   await options.checkActive?.();
   response=await ai.chat.completions.create({model:'gpt-4.1-mini',store:false,max_completion_tokens:limit,temperature:0,...prompt.formatted});
   const choice=response.choices?.[0];
   const content=choice?.message.content??null,contentValid=validAiText(content);
   state.pendingResponse={operation:prompt.name,index,attempt,outputLimit:limit,content:contentValid?content:null,contentInvalid:!contentValid,finishReason:choice?.finish_reason??null,refused:!!choice?.message.refusal,costAccounted:false};
   await save();
   const usage=response.usage;
   if(!usage||![usage.prompt_tokens,usage.completion_tokens].every(n=>Number.isInteger(n)&&n>=0))throw Error('COST_UNKNOWN');
   state.aiCostUsd+=(usage.prompt_tokens*0.4+usage.completion_tokens*1.6)/1e6;
   state.aiUsage??={provider:'openai',model:'gpt-4.1-mini',calls:0};state.aiUsage.calls++;
   Object.assign(state.pendingResponse,{inputTokens:usage.prompt_tokens,outputTokens:usage.completion_tokens,costAccounted:true});
   if(limit>EXPANDED_AI_OUTPUT_TOKENS){state.aiRetries??=[];if(!state.aiRetries.includes(index))state.aiRetries.push(index);}
   await save();
   if(usage.prompt_tokens>inputLimit||usage.completion_tokens>limit)throw Error('AI_TOKEN_LIMIT_EXCEEDED');
  };
  if(attempt===0)await call();else await intent(`ai-retry-${index}`,call);
  const pending=state.pendingResponse;
  if(pending.refused||pending.finishReason==='content_filter')return issue('refused',attempt+1);
  if(pending.finishReason==='stop'){
   try{const raw=JSON.parse(pending.content??'');if(pending.contentInvalid||!validAiText(raw))throw Error('AI_RESPONSE_TEXT_INVALID');return prompt.decode(raw);}
   catch{/* A known-cost invalid structured response may use one larger retry. */}
  }else if(pending.finishReason!=='length')return issue('incomplete',attempt+1);
  if(attempt===1||first===AI_RETRY_OUTPUT_TOKENS)return issue('incomplete',attempt+1);
 }
 return issue('incomplete',2);
}
