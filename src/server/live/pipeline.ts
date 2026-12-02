import {checkLiveCancellation, cancellationStatuses, LiveCancellation, finishCancellation} from './cancel';
import {saveAnalysisProgress} from './analysis-progress';
import {applySelfDescription} from '../../domain/self-description';
import {personPrompt,formattedPrompt} from './person-prompt';
import {validTimestamp} from './public-sources';
import {qualityReplay} from './quality-review';
import {isSmallSample,SAMPLE_LIKERS,SAMPLE_PROFILE_CAP_USD} from '../../domain/live-sample';
import {profileInputs,publicText,profileCoverage,textCoverage} from './profile-text';
import {readbackProfiles} from './profile-readback';
import {personAi} from './person-ai';
import {activeLikesRecoveryPlan} from './likes-recovery';
import {AI_RETRY_OUTPUT_TOKENS} from './ai-budget';
import {PROFILE_BATCH_SIZE,RECOVERY_AI_INPUT_TOKENS,profileBatchCount,profileBatchCap,profileStage,type LiveStage} from './profile-plan';
import { liveApifyClient } from './apify-client';
import OpenAI from 'openai';
import {z} from 'zod';
import {campaignPlan,campaignFindings,groundCampaign,savedIceAssessment,ICE_CAMPAIGN_BRIEF,campaignBrief,CAMPAIGN_PLAN_SYSTEM,type CampaignSource} from '../../domain/live-campaign';
import {promptTokenCeiling} from './token-budget';
import {AI_MAX_INPUT_TOKENS,AI_MAX_OUTPUT_TOKENS,EXPANDED_AI_INPUT_TOKENS,EXPANDED_AI_OUTPUT_TOKENS} from './estimate';
import { zodResponseFormat } from 'openai/helpers/zod';
import { query } from '../db';
import { liveLimits, settleLive } from './budget';
import { probePlan, executeProbe } from '../../../scripts/lib/instagram-probe.mjs';
import { audiencePerson, groundPerson } from '../../domain/audience';
import { parseValidationReport } from '../../domain/validation-report';
import {parseEngagementReport} from '../../domain/engagement-report';
import {engagementIdentity,mergeEngagements} from '../../domain/engagements';
import {engagementPlan,ENGAGEMENT_SCOPE,MAX_ENGAGEMENT_PEOPLE,AVAILABLE_LIKES_SCOPE,MAX_AVAILABLE_PEOPLE,isEngagementScope} from './engagement-plan';
const namePattern=/^[A-Za-z0-9_.]{1,30}$/;
export async function liveCheckpoint(id:string){
  const row=(await query('SELECT * FROM live_analyses WHERE id=$1',[id]))[0];
  if(!row)throw Error('NOT_FOUND');
  return row;
}
async function save(id:string,state:any){await query('UPDATE live_analyses SET checkpoint=$2 WHERE id=$1',[id,JSON.stringify(state)]);}
// Durable intent precedes every paid unit. Replayed/ambiguous starts cannot call providers twice.
export async function paidOnce(id:string,key:string,fn:()=>Promise<void>){
  const inserted=await query("WITH allowed AS (SELECT id FROM live_analyses WHERE id=$1 AND status NOT IN ('cancelling','cancelled','cancel_check_required') FOR UPDATE) INSERT INTO live_operations(analysis_id,key,state) SELECT id,$2,'started' FROM allowed ON CONFLICT DO NOTHING RETURNING key",[id,key]);
  if(!inserted.length){
    await checkLiveCancellation(id);
    const old=(await query('SELECT state FROM live_operations WHERE analysis_id=$1 AND key=$2',[id,key]))[0];
    if(old?.state==='completed')return;
    throw Error('PAID_OPERATION_UNCONFIRMED');
  }
  try{ await fn(); }catch(error){
    if(error instanceof LiveCancellation){
      error.interruptedKeys.push(key);
      if(!key.startsWith('ai-retry-')) await finishCancellation(id,error.interruptedKeys);
    }
    throw error;
  }
  await query("UPDATE live_operations SET state='completed' WHERE analysis_id=$1 AND key=$2",[id,key]);
}
export async function runLiveStage(id:string,stage:LiveStage){
  liveLimits();
  const row=await liveCheckpoint(id);
  if(cancellationStatuses.includes(row.status))throw new LiveCancellation();
  if(row.status==='completed'||(row.report?.analysisFinished===true&&row.report?.billingPending===true))return;
  if(['manual_check_required','budget_stopped'].includes(row.status))throw Error('MANUAL_CHECK_REQUIRED');
  const state:any=row.checkpoint;
  const persist=()=>typeof stage==='number'?saveAnalysisProgress(id,state):save(id,state);
  const expanded=state.scopeMode===AVAILABLE_LIKES_SCOPE;
  const small=isSmallSample(state.sampleSize),peopleLimit=small?200:expanded?MAX_AVAILABLE_PEOPLE:MAX_ENGAGEMENT_PEOPLE;
  if(state.sampleSize!==undefined&&(!small||!expanded)||(state.names?.length??0)>peopleLimit)throw Error('ANALYSIS_AUDIENCE_INVALID');
  const durableProfiles=expanded&&state.executionVersion===2;
  const profileBatch=typeof stage==='string'&&stage.startsWith('profile-batch-')?Number(stage.slice(14)):null;
  if((typeof stage==='string'&&profileStage(stage)&&!durableProfiles)||(stage==='profiles'&&durableProfiles)||(profileBatch!==null&&(!profileStage(String(stage))||profileBatch>=profileBatchCount(state.names?.length??0))))throw Error('PROFILE_PROTOCOL_INVALID');
  const profileRecovery=state.profileContinuation??state.profileQuotaRecovery??state.acquisitionRecovery;
  const inputTokens=profileRecovery?RECOVERY_AI_INPUT_TOKENS:EXPANDED_AI_INPUT_TOKENS;
  if(stage==='finish'){
    if(durableProfiles&&state.profileJournal?.status!=='completed')throw Error('PROFILE_PHASE_INCOMPLETE');
    const people=state.audience?.people??[];
    if(people.length!==(state.names??[]).length)throw Error('ANALYSIS_INCOMPLETE');
    const report=(isEngagementScope(state.scopeMode)?parseEngagementReport:parseValidationReport)({...state,status:'completed'},row.url);
    const profileCosts=[...(state.profileJournal?.runs??[]),...(state.discardedProfileRuns??[])].reduce((n:number,r:any)=>n+r.costUsd,0);
    const cost=report.costUsd+profileCosts+(state.aiCostUsd??0)+(profileRecovery?.priorKnownCostUsd??0);
    const aiQuality={retried:(state.aiRetries??[]).length,incomplete:(state.aiIssues??[]).length,refused:(state.aiIssues??[]).filter((i:any)=>i.reason==='refused').length};
    const finishedReport={...report,qualityReplay:qualityReplay(state),profileCoverage:profileCoverage(state),textCoverage:textCoverage(state),aiQuality,...state.campaign?.criteria?{campaignAssessment:state.campaign}:{},...state.aiUsage?{aiUsage:state.aiUsage}:{},source:'server-analysis',totalCostUsd:cost};
    if(profileRecovery?.unconfirmedCostCeilingUsd>0){
      const ceiling=profileRecovery.unconfirmedCostCeilingUsd;
      if(!Number.isFinite(ceiling)||ceiling<0||Math.ceil((cost+ceiling)*300)>row.ceiling_yen)throw Error('ANALYSIS_ESTIMATE_LIMIT');
      await query("UPDATE live_analyses SET status='manual_check_required',report=$2,error=$3,checkpoint=$4,completed_at=now() WHERE id=$1 AND status NOT IN ('cancelling','cancelled','cancel_check_required') AND actual_yen IS NULL",[id,JSON.stringify({...finishedReport,totalCostUsd:undefined,knownCostUsd:cost,analysisFinished:true,billingPending:true,unconfirmedCostCeilingUsd:ceiling}), '分析は完了しました。過去の取得費用は管理者が確認中です。',JSON.stringify({status:'completed',scopeMode:state.scopeMode,executionVersion:2,campaign:{brief:state.campaign?.brief},billingPending:true,profileQuotaRecovery:state.profileQuotaRecovery,acquisitionRecovery:state.acquisitionRecovery,...state.acquisitionRecovery?{runs:state.runs}:{},previousProfileRuns:state.previousProfileRuns,profileJournal:state.profileJournal,discardedProfileRuns:state.discardedProfileRuns,aiCostUsd:state.aiCostUsd,aiUsage:state.aiUsage,aiQuality,aiContinuation:state.aiContinuation,analysisContinuation:state.analysisContinuation,completionCounts:{people:people.length,profiles:profileCoverage(state).received}})]);
      return;
    }
    await settleLive(id,cost,finishedReport);
    return;
  }
  if(typeof stage==='number'&&(!Number.isInteger(stage)||stage<0||stage>=peopleLimit))throw Error('INVALID_ANALYSIS_INDEX');
  const restoring=profileBatch!==null&&state.profileRepair?.batch===profileBatch;
  const retrying=profileBatch!==null&&state.profileFormatRecovery?.batch===profileBatch;
  const quotaRetry=profileBatch!==null&&state.profileQuotaRecovery?.batch===profileBatch;
  const resumingAi=typeof stage==='number'&&state.aiContinuation?.index===stage;
  await paidOnce(id,quotaRetry?`profile-quota-${profileBatch}`:resumingAi?`ai-resume-${stage}`:retrying?`profile-retry-${profileBatch}`:restoring?`profile-readback-${profileBatch}`:String(stage),async()=>{
    const checkActive=()=>checkLiveCancellation(id);
    const client=liveApifyClient(process.env.APIFY_TOKEN!);
    const persistProfiles=async(items:any[])=>{
      const previous=state.profileInputs;
      if(small&&previous.length+items.length>200)throw Error('PROFILE_PROTOCOL_INVALID');
      state.profileInputs=[...previous,...profileInputs(items,expanded)];
      try{await persist();}catch(error){state.profileInputs=previous;throw error;}
    };
    const preflightProfileBatch=async(names:string[])=>{
      if(profileRecovery){
        for(const username of names){const prompt=personPrompt(state,username);if(prompt.texts.length&&promptTokenCeiling(prompt.formatted)>inputTokens)throw Error('AI_INPUT_LIMIT');}
        state.profilePreflightPeople+=names.length;
      }
      state.profileJournal.status='ready';await persist();
    };
    async function complete(schema:z.ZodType,name:string,system:string,payload:unknown){
      const {messages,response_format}=formattedPrompt(schema,name,system,payload);
      // Expanded jobs count o200k_base locally; legacy jobs retain their UTF-8 bound. Both reserve framing margin.
      if((expanded?promptTokenCeiling({messages,response_format}):Buffer.byteLength(JSON.stringify({messages,response_format}),'utf8')+1000)>(expanded?inputTokens:AI_MAX_INPUT_TOKENS))throw Error('AI_INPUT_LIMIT');
      const ai=new OpenAI({apiKey:process.env.OPENAI_API_KEY,maxRetries:0,timeout:60000});
      await checkActive();
      const response=await ai.chat.completions.create({model:'gpt-4.1-mini',store:false,max_completion_tokens:expanded?EXPANDED_AI_OUTPUT_TOKENS:state.campaign?AI_MAX_OUTPUT_TOKENS:1600,temperature:0,response_format,messages});
      state.pendingResponse={operation:name,content:response.choices[0]?.message.content??null};
      await persist();
      const usage=response.usage;
      if(!usage||!Number.isFinite(usage.prompt_tokens)||!Number.isFinite(usage.completion_tokens))throw Error('COST_UNKNOWN');
      state.aiCostUsd+=(usage.prompt_tokens*0.4+usage.completion_tokens*1.6)/1e6;
      state.aiUsage??={provider:'openai',model:'gpt-4.1-mini',calls:0};state.aiUsage.calls++;
      await persist();
      if(expanded&&(usage.prompt_tokens>inputTokens||usage.completion_tokens>EXPANDED_AI_OUTPUT_TOKENS))throw Error('AI_TOKEN_LIMIT_EXCEEDED');
      if(response.choices[0]?.finish_reason!=='stop'||response.choices[0]?.message.refusal)throw Error('AI_INCOMPLETE');
      return JSON.parse(state.pendingResponse.content??'{}');
    }
    if(stage==='acquire-likes-retry'){
      const operations=await query('SELECT key,state FROM live_operations WHERE analysis_id=$1 ORDER BY key',[id]);
      activeLikesRecoveryPlan(row,operations);
      const ledger=(await query('SELECT spent_yen,reserved_yen FROM live_budget_months WHERE period=$1',[row.period]))[0];
      if(!ledger||ledger.reserved_yen<3000||ledger.spent_yen+ledger.reserved_yen>liveLimits().monthly)throw Error('LIKES_RECOVERY_UNAVAILABLE');
      await query("UPDATE live_analyses SET status='acquiring' WHERE id=$1 AND status NOT IN ('cancelling','cancelled','cancel_check_required')",[id]);
      const plan=engagementPlan(row.url,true),likes=plan.steps.find(s=>s.key==='likes')!;
      await executeProbe(client,{...plan,steps:[likes],maxChargeUsd:likes.cap},state,persist,async(key:string,items:any[])=>{
        if(key!=='likes')throw Error('ACQUISITION_STEP_INVALID');
        state.likers=items.map(item=>engagementIdentity(item.username,item.userId));
        state.names=mergeEngagements(state.comments,state.likers,state.postOwner,state.postOwnerId,MAX_AVAILABLE_PEOPLE).names;
        await persist();
      },checkActive);
    } else if(stage==='acquire'){
      await query("UPDATE live_analyses SET status='acquiring' WHERE id=$1 AND status NOT IN ('cancelling','cancelled','cancel_check_required')",[id]);
      const engagement=isEngagementScope(state.scopeMode);
      // The sample recovery guard verified the empty Actor journal and any completed planning call.
      const reusePreflight=small&&!!state.recovery;
      if(!reusePreflight)Object.assign(state,{evidenceVersion:2,startedAt:new Date().toISOString(),status:'created',runs:[],comments:[],...(engagement?{likers:[]}:{}),audience:{version:1,source:'public-profile-text',analyzedAt:new Date().toISOString(),people:[]},aiCostUsd:0,aiUsage:{provider:'openai',model:'gpt-4.1-mini',calls:0}});
      await persist();
      if(state.campaign&&!reusePreflight){
        const brief=campaignBrief.parse(state.campaign.brief);
        const plan=brief===ICE_CAMPAIGN_BRIEF?{criteria:savedIceAssessment([]).criteria}:await complete(campaignPlan,'campaign_plan',CAMPAIGN_PLAN_SYSTEM,{brief});
        const parsed=campaignPlan.parse(plan);
        campaignBrief.parse(parsed.criteria.map(c=>c.label+' '+c.requirement).join(' '));
        state.campaign={brief,criteria:parsed.criteria,people:[]};delete state.pendingResponse;await persist();
      }
      await executeProbe(client,engagement?engagementPlan(row.url,expanded,small?200:undefined):probePlan(row.url),state,persist,async(key:string,items:any[])=>{
        if(key==='post'){
          const owner=items[0]?.ownerUsername;
          if(typeof owner!=='string'||!namePattern.test(owner))throw Error('POST_OWNER_MISSING');
          state.postOwner=owner;
          if(engagement&&/^\d{1,40}$/.test(String(items[0]?.ownerId)))state.postOwnerId=String(items[0].ownerId);
        } else if(key==='comments'){
          state.comments=items.map(c=>({...engagementIdentity(c.ownerUsername??c.owner?.username??null,engagement?String(c.ownerId??c.owner?.id??''):undefined),text:publicText(c.text,4000),publishedAt:validTimestamp(c.timestamp)}));
          if(!engagement)state.names=[...new Set<string>(state.comments.map((c:any)=>c.username).filter((n:any):n is string=>typeof n==='string'&&n!==state.postOwner.toLowerCase()))].slice(0,20);
        } else if(key==='likes'&&engagement){
          if(small&&items.length>SAMPLE_LIKERS)throw Error('ENGAGEMENT_LIMIT_EXCEEDED');
          state.likers=items.map(row=>engagementIdentity(row.username,row.userId));
        } else throw Error('ACQUISITION_STEP_INVALID');
        if(engagement){
          const membership=mergeEngagements(state.comments,state.likers,state.postOwner,state.postOwnerId,peopleLimit);
          state.names=membership.names;
        }
        await persist();
      },checkActive);
    } else if(stage==='profile-setup'){
      if(state.profileJournal||state.profileInputs)throw Error('PROFILE_PROTOCOL_INVALID');
      state.profileJournal={status:'created',runs:[]};state.profileInputs=[];state.profilePreflightPeople=0;
      await query("UPDATE live_analyses SET status='profiles' WHERE id=$1 AND status NOT IN ('cancelling','cancelled','cancel_check_required')",[id]);await persist();
    } else if(stage==='profile-finish'){
      if(state.profileJournal?.runs?.length!==profileBatchCount(state.names?.length??0)||state.profileJournal.runs.some((r:any)=>r.status!=='verified'||r.cleanup!=='deleted'||!Number.isFinite(r.costUsd)))throw Error('PROFILE_PHASE_INCOMPLETE');
      if(profileRecovery&&state.profilePreflightPeople!==state.names.length)throw Error('PROFILE_PHASE_INCOMPLETE');
      state.profileJournal.status='completed';await persist();
    } else if(stage==='profiles'||profileBatch!==null){
      await query("UPDATE live_analyses SET status='profiles' WHERE id=$1 AND status NOT IN ('cancelling','cancelled','cancel_check_required')",[id]);
      if(stage==='profiles')state.profileInputs=[];
      if(!state.names?.length){await persist();return;}
      if(stage==='profiles')state.profileJournal={status:'created',runs:[]};
      if(!Array.isArray(state.profileInputs)||!Array.isArray(state.profileJournal?.runs))throw Error('PROFILE_PROTOCOL_INVALID');
      await persist();
      if(restoring){
        const batch=profileBatch!,entry=state.profileJournal.runs[batch],names=state.names.slice(batch*PROFILE_BATCH_SIZE,(batch+1)*PROFILE_BATCH_SIZE);
        if(state.profileJournal.runs.length!==batch+1||entry?.status!=='SUCCEEDED'||entry.phase!=='saving'||!['retained_for_recovery',undefined].includes(entry.cleanup))throw Error('PROFILE_READBACK_UNAVAILABLE');
        await readbackProfiles(client,entry,names,persistProfiles,persist);
        await preflightProfileBatch(names);
        await query("UPDATE live_operations SET state='completed' WHERE analysis_id=$1 AND key=$2 AND state='started'",[id,stage]);
        return;
      }
      const cap=small?SAMPLE_PROFILE_CAP_USD:expanded?2.66:state.scopeMode===ENGAGEMENT_SCOPE?0.12:0.1;
      const batches:string[][]=[];
      if(profileBatch!==null){
        batches.push(state.names.slice(profileBatch*PROFILE_BATCH_SIZE,(profileBatch+1)*PROFILE_BATCH_SIZE));
        const reserved=state.profileJournal.runs.reduce((sum:number,r:any)=>sum+r.capUsd,0);
        if(state.profileJournal.runs.length!==profileBatch||reserved+profileBatchCap(batches[0].length)>cap+0.00000001)throw Error('PROFILE_BATCH_BUDGET_LIMIT');
      }else for(let start=0;start<state.names.length;start+=expanded?500:40)batches.push(state.names.slice(start,start+(expanded?500:40)));
      const steps=batches.map(usernames=>({key:'profiles',actor:'apify/instagram-profile-scraper',limit:usernames.length,cap:expanded?Math.ceil(usernames.length*0.0026*10000)/10000:cap,input:{usernames,includeAboutSection:false}}));
      await executeProbe(client,{maxChargeUsd:profileBatch!==null?profileBatchCap(batches[0].length):cap,conversionCeiling:200,feesMultiplier:1.5,budgetYen:row.ceiling_yen,steps},state.profileJournal,persist,async(_:string,items:any[])=>{
        await persistProfiles(items);
      },checkActive);
      if(profileBatch!==null){
        await preflightProfileBatch(batches[0]);
        if(retrying||quotaRetry)await query("UPDATE live_operations SET state='completed' WHERE analysis_id=$1 AND key=$2 AND state='started'",[id,stage]);
      }
    } else {
      if(durableProfiles&&state.profileJournal?.status!=='completed')throw Error('PROFILE_PHASE_INCOMPLETE');
      await query("UPDATE live_analyses SET status='analyzing' WHERE id=$1 AND status NOT IN ('cancelling','cancelled','cancel_check_required')",[id]);
      const username=state.names[stage];
      if(!username)return;
      if(state.audience.people.some((p:any)=>p.username===username))return;
      const prompt=personPrompt(state,username),{sources,texts}=prompt;
      if(state.evidenceVersion===2)state.qualityInput={username,private:prompt.privateAccount,sources};
      let raw:unknown={},findings:unknown=[],usableTexts=texts;
      if(texts.length){
        if(state.qualityInput)await persist();
        let response:any;
        if(expanded){
          if(resumingAi&&state.aiContinuation.retryCurrent===false){state.aiIssues??=[];state.aiIssues.push({index:stage,reason:'previous_incomplete',attempts:0});response=null;}
          else response=await personAi({index:stage as number,state,prompt,inputLimit:inputTokens,ceilingYen:row.ceiling_yen,firstOutputLimit:resumingAi?AI_RETRY_OUTPUT_TOKENS:undefined,save:persist,checkActive,intent:(key,fn)=>paidOnce(id,key,fn)});
        }else response=await complete(prompt.schema,prompt.name,prompt.system,prompt.payload);
        if(response===null)usableTexts=[];
        else if(state.campaign?.criteria){raw=response.person;findings=response.findings;}else raw=response;
      }
      const person=groundPerson(raw,username,usableTexts,prompt.privateAccount);
      state.audience.people.push(applySelfDescription(person,sources,state.startedAt));
      if(state.campaign?.criteria)state.campaign.people.push({username,findings:groundCampaign(findings,state.campaign,sources,state.startedAt)});
      delete state.pendingResponse;
      await persist();
      if(resumingAi)await query("UPDATE live_operations SET state='completed' WHERE analysis_id=$1 AND key=$2 AND state='started'",[id,String(stage)]);
    }
  });
}
export async function stopLive(id:string){
  // Unknown charges keep the entire reservation. No automatic rerun or cancellation refund.
  const stopped=await query("UPDATE live_analyses SET status='manual_check_required',error=$2 WHERE id=$1 AND status NOT IN ('completed','cancelling','cancelled','cancel_check_required') RETURNING id",[id,'処理を停止しました。費用と保存状況の確認が必要です。再実行せず管理者へお問い合わせください。']);
  if(!stopped.length) await finishCancellation(id);
}
