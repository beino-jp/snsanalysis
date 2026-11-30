import {APIError,APIConnectionTimeoutError,APIConnectionError} from 'openai/core/error';
// Strict allowlists: request bodies, error messages, headers and credentials must
// never become part of saved diagnostics or browser-visible data.
const categories=new Set(['APIError','BadRequestError','AuthenticationError','PermissionDeniedError','NotFoundError','ConflictError','UnprocessableEntityError','RateLimitError','InternalServerError','APIConnectionError','APIConnectionTimeoutError']);
const codes=new Set(['invalid_json_schema','context_length_exceeded','insufficient_quota','rate_limit_exceeded','model_not_found','invalid_api_key','unsupported_parameter','unsupported_value','account_deactivated','organization_deactivated','billing_hard_limit_reached']);
const params=new Set(['response_format','max_completion_tokens','max_tokens','messages','model','temperature']);
export type ProviderFailure={service:'openai';category:string;status?:number;code?:string;param?:string;requestId?:string};
export function safeProviderFailure(value:any):ProviderFailure|undefined{
 if(!value||value.service!=='openai'||!categories.has(value.category))return;
 return {service:'openai',category:value.category,...Number.isInteger(value.status)&&value.status>=300&&value.status<=599?{status:value.status}:{},...codes.has(value.code)?{code:value.code}:{},...params.has(value.param)?{param:value.param}:{},...typeof value.requestId==='string'&&/^req_[A-Za-z0-9]{1,80}$/.test(value.requestId)?{requestId:value.requestId}:{}};
}
export function providerFailure(error:unknown){
 if(!error||typeof error!=='object')return;
 if(!(error instanceof APIError))return;
 // instanceof remains reliable when production minification changes class names.
 const category=error instanceof APIConnectionTimeoutError?'APIConnectionTimeoutError':error instanceof APIConnectionError?'APIConnectionError':({400:'BadRequestError',401:'AuthenticationError',403:'PermissionDeniedError',404:'NotFoundError',409:'ConflictError',422:'UnprocessableEntityError',429:'RateLimitError'} as Record<number,string>)[error.status??0]??(typeof error.status==='number'&&error.status>=500?'InternalServerError':'APIError');
 return safeProviderFailure({service:'openai',category,status:error.status,code:error.code,param:error.param,requestId:error.requestID});
}
