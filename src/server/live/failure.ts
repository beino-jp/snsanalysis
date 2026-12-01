import {WorkflowStepFailure,workflowReason} from './workflow-failure';
import {providerFailure,safeProviderFailure} from './provider-failure';
import {profileStage} from './profile-plan';
import {probeFailureCodes,probeFailureReason} from '../../../scripts/lib/probe-failure.mjs';
import {query} from '../db';
const known=new Set<string>([...probeFailureCodes,'DATABASE_TEXT_INVALID','LIKES_RECOVERY_UNAVAILABLE','LIKES_PRIOR_RUN_UNCONFIRMED','PROFILE_READBACK_UNAVAILABLE','CONTINUATION_UNAVAILABLE','ANALYSIS_ESTIMATE_LIMIT','PROFILE_PROTOCOL_INVALID','PROFILE_PHASE_INCOMPLETE','PROFILE_BATCH_BUDGET_LIMIT','AI_INPUT_LIMIT','AI_PROTOCOL_INVALID','AI_TOKEN_LIMIT_EXCEEDED','AI_REQUEST_TIMEOUT','AI_CONNECTION_FAILED','WORKFLOW_CPU_LIMIT','WORKFLOW_STEP_FAILED','WORKFLOW_SUBREQUEST_LIMIT','WORKFLOW_STEP_TIMEOUT','WORKFLOW_RANGE_INVALID','LIKERS_BUILD_REVIEW_REQUIRED','LIKERS_PRICING_CHANGED','LIKERS_BUDGET_EXCEEDED','LIKERS_OUTPUT_INVALID','LIKERS_DUPLICATE_OUTPUT','LIKERS_SOURCE_MISMATCH','ENGAGEMENT_IDENTITY_CONFLICT','COST_UNKNOWN','PAID_OPERATION_UNCONFIRMED','AI_INCOMPLETE','POST_OWNER_MISSING','COMMENT_FORMAT_INVALID','ANALYSIS_INCOMPLETE','DATABASE_BINDING_MISSING','WORKFLOW_REQUIRED','LIVE_DISABLED','PRICING_REVIEW_REQUIRED','RECOVERY_UNAVAILABLE','RECOVERY_ALREADY_REQUESTED','RECOVERY_WORKFLOW_NOT_STOPPED','RECOVERY_DISPATCH_UNCONFIRMED','28P01','42P01','42501','ETIMEDOUT','ECONNRESET']);
export function liveFailureReason(error:unknown){
 if(!error||typeof error!=='object')return 'UNCLASSIFIED';
 const e=error as {code?:unknown;message?:unknown;name?:unknown;statusCode?:unknown;status?:unknown};
 if(e.code==='22P02'||e.code==='22P05')return 'DATABASE_TEXT_INVALID';
 const probeReason=probeFailureReason(error);if(probeReason!=='UNCLASSIFIED')return probeReason;
 if(typeof e.code==='string'&&known.has(e.code))return e.code;
 if(typeof e.message==='string'&&known.has(e.message))return e.message;
 if(e.message==='Protocol "https:" not supported. Expected "http:"')return 'HTTPS_TRANSPORT_UNSUPPORTED';
 const provider=providerFailure(error);
 if(provider?.category==='APIConnectionTimeoutError')return 'AI_REQUEST_TIMEOUT';
 if(provider?.category==='APIConnectionError')return 'AI_CONNECTION_FAILED';
 if(typeof e.status==='number'&&Number.isInteger(e.status)&&e.status>=300&&e.status<=599)return `PROVIDER_HTTP_${e.status}`;
 if(typeof e.statusCode==='number'&&Number.isInteger(e.statusCode)&&e.statusCode>=300&&e.statusCode<=599)return `PROVIDER_HTTP_${e.statusCode}`;
 if(e.name==='TypeError')return 'RUNTIME_TYPE_ERROR';
 return 'UNCLASSIFIED';
}
export function reportLiveFailure(id:string,stage:string,error:unknown){
 const diagnostic=failureSnapshot(stage,liveFailureReason(error),providerFailure(error));
 console.error(JSON.stringify({event:'LIVE_FLOW_FAILED',id:/^[a-f0-9-]{36}$/.test(id)?id:'unknown',...diagnostic}));
}

export function failureSnapshot(stage:unknown,reason:unknown,provider?:unknown){
 const detail=safeProviderFailure(provider);
 return {stage:typeof stage==='string'&&(profileStage(stage)||/^(?:acquire|acquire-likes-retry|profiles|finish|dispatch|recovery|workflow)$/.test(stage)||(/^\d{1,4}$/.test(stage)&&Number(stage)<1020))?stage:'unknown',reason:typeof reason==='string'&&(known.has(reason)||/^(?:PROVIDER_HTTP_[3-5]\d{2}|HTTPS_TRANSPORT_UNSUPPORTED|RUNTIME_TYPE_ERROR)$/.test(reason))?reason:'UNCLASSIFIED',...detail?{provider:detail}:{}};
}
export async function recordLiveFailure(id:string,stage:string,error:unknown){
 await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{failure}',$2::jsonb) WHERE id=$1",[id,JSON.stringify({...failureSnapshot(stage,liveFailureReason(error),providerFailure(error)),recordedAt:new Date().toISOString()})]);
}

export async function recordWorkflowFailure(id:string,error:unknown){
 const reason=error instanceof WorkflowStepFailure?error.reason:workflowReason(error),step=error instanceof WorkflowStepFailure&&/^live-(?:(?:audience|remaining|quota-audience)-\d{1,4}|quota-profile-batch-(?:[0-9]|[1-4][0-9]|50)|quota-profile-finish|quota-finish)$/.test(error.step)?error.step:'workflow';
 const diagnostic={stage:'workflow',reason,step,recordedAt:new Date().toISOString()};
 console.error(JSON.stringify({event:'LIVE_WORKFLOW_FAILED',reason,step}));
 await query("UPDATE live_analyses SET checkpoint=jsonb_set(checkpoint,'{workflowFailure}',$2::jsonb) WHERE id=$1",[id,JSON.stringify(diagnostic)]);
}
