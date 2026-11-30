const known=new Set(['AI_INPUT_LIMIT','AI_TOKEN_LIMIT_EXCEEDED','LIKERS_BUILD_REVIEW_REQUIRED','LIKERS_PRICING_CHANGED','LIKERS_BUDGET_EXCEEDED','LIKERS_OUTPUT_INVALID','LIKERS_DUPLICATE_OUTPUT','LIKERS_SOURCE_MISMATCH','ENGAGEMENT_IDENTITY_CONFLICT','COST_UNKNOWN','PAID_OPERATION_UNCONFIRMED','AI_INCOMPLETE','POST_OWNER_MISSING','COMMENT_FORMAT_INVALID','ANALYSIS_INCOMPLETE','DATABASE_BINDING_MISSING','WORKFLOW_REQUIRED','LIVE_DISABLED','PRICING_REVIEW_REQUIRED','RECOVERY_UNAVAILABLE','RECOVERY_ALREADY_REQUESTED','RECOVERY_WORKFLOW_NOT_STOPPED','RECOVERY_DISPATCH_UNCONFIRMED','28P01','42P01','42501','ETIMEDOUT','ECONNRESET']);
export function liveFailureReason(error:unknown){
 if(!error||typeof error!=='object')return 'UNCLASSIFIED';
 const e=error as {code?:unknown;message?:unknown;name?:unknown;statusCode?:unknown};
 if(typeof e.code==='string'&&known.has(e.code))return e.code;
 if(typeof e.message==='string'&&known.has(e.message))return e.message;
 if(e.message==='Protocol "https:" not supported. Expected "http:"')return 'HTTPS_TRANSPORT_UNSUPPORTED';
 if(typeof e.statusCode==='number'&&Number.isInteger(e.statusCode)&&e.statusCode>=300&&e.statusCode<=599)return `PROVIDER_HTTP_${e.statusCode}`;
 if(e.name==='TypeError')return 'RUNTIME_TYPE_ERROR';
 return 'UNCLASSIFIED';
}
export function reportLiveFailure(id:string,stage:string,error:unknown){
 console.error(JSON.stringify({event:'LIVE_FLOW_FAILED',id:/^[a-f0-9-]{36}$/.test(id)?id:'unknown',stage:(/^(?:acquire|profiles|finish|dispatch|recovery)$/.test(stage)||(/^\d{1,4}$/.test(stage)&&Number(stage)<1020))?stage:'unknown',reason:liveFailureReason(error)}));
}
