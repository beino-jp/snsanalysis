// Fixed stages/reasons only: SDK errors can contain tokens, response bodies or URLs.
export type QuotaAuditStage='authorization'|'input'|'configuration'|'source'|'workflow'|'account'|'limits'|'runs'|'budget'|'dispatch';
const known=new Set(['PROFILE_QUOTA_UNAVAILABLE','PROFILE_QUOTA_ACCOUNT_LIMIT','PROFILE_QUOTA_RUN_UNCONFIRMED','PROFILE_QUOTA_AUDIT_WAIT','RECOVERY_WORKFLOW_NOT_STOPPED','RECOVERY_DISPATCH_UNCONFIRMED','ANALYSIS_ESTIMATE_LIMIT','WORKFLOW_REQUIRED','LIVE_DISABLED','PRICING_REVIEW_REQUIRED','UNAUTHORIZED','FORBIDDEN','DATABASE_BINDING_MISSING','28P01','42P01','42501','ETIMEDOUT','ECONNRESET','ECONNREFUSED','ENOTFOUND']);
export class QuotaAuditError extends Error{
 constructor(readonly stage:QuotaAuditStage,readonly reason:string){super(reason);}
}
export function quotaAuditReason(error:unknown){
 if(error instanceof QuotaAuditError)return error.reason;
 if(!error||typeof error!=='object')return 'UNCLASSIFIED';
 const e=error as {message?:unknown;code?:unknown;name?:unknown;statusCode?:unknown;status?:unknown};
 for(const value of [e.message,e.code])if(typeof value==='string'&&known.has(value))return value;
 for(const value of [e.statusCode,e.status])if(typeof value==='number'&&Number.isInteger(value)&&value>=300&&value<=599)return `HTTP_${value}`;
 if(e.code==='ECONNABORTED'||['AbortError','TimeoutError'].includes(String(e.name)))return 'TIMEOUT';
 if(e.name==='ZodError')return 'INVALID_INPUT';
 return 'UNCLASSIFIED';
}
export async function quotaAuditStep<T>(stage:QuotaAuditStage,operation:()=>T|PromiseLike<T>):Promise<T>{
 try{return await operation();}catch(error){if(error instanceof QuotaAuditError)throw error;throw new QuotaAuditError(stage,quotaAuditReason(error));}
}
const labels:Record<QuotaAuditStage,string>={authorization:'管理者の認証',input:'送信内容',configuration:'再開の設定',source:'保存済みデータ',workflow:'以前の処理の終了状態',account:'Apifyのアカウント情報',limits:'Apifyの利用枠',runs:'Apifyの実行履歴',budget:'元の予約枠',dispatch:'再開の受付'};
export function quotaAuditFailure(error:unknown){
 const stage=error instanceof QuotaAuditError?error.stage:'dispatch',reason=quotaAuditReason(error);
 const diagnostic=`${stage.toUpperCase()}:${reason}`;
 let message=`${labels[stage]}を確認できませんでした。`;
 if(reason==='UNAUTHORIZED')message='ログインの有効期限が切れています。ログインし直してください。';
 else if(reason==='FORBIDDEN')message='管理者の操作権限または接続元を確認できません。';
 else if(['account','limits','runs'].includes(stage)&&['HTTP_401','HTTP_403'].includes(reason))message=`${labels[stage]}の読み取りをApifyに拒否されました。接続用APIトークンのアカウントと読み取り権限を確認する必要があります。課金の完了だけでは読み取り権限は変わりません。`;
 else if(reason==='PROFILE_QUOTA_ACCOUNT_LIMIT')message='Apifyの有料プランと残りの利用枠を確認できません。課金したアカウントと接続先を確認してください。';
 else if(reason==='PROFILE_QUOTA_RUN_UNCONFIRMED')message='停止した時間帯に実行があるか、実行履歴の件数を確定できません。重複取得を防ぐため再開していません。';
 else if(reason==='PROFILE_QUOTA_AUDIT_WAIT')message='取得先の履歴への反映を待っています。少し時間を置いて確認してください。';
 else if(reason==='RECOVERY_WORKFLOW_NOT_STOPPED')message='以前の処理が終了したと確認できません。再開していません。';
 else if(reason==='ANALYSIS_ESTIMATE_LIMIT')message='発生済み費用を含む見積もりが3,000円枠を超えるため再開できません。';
 else if(reason==='PROFILE_QUOTA_UNAVAILABLE')message='保存状態が再開の条件と一致しません。追加取得せず、確認コードを管理者へお伝えください。';
 else if(reason==='RECOVERY_DISPATCH_UNCONFIRMED')message='再開の受付結果が不明です。二重起動を防ぐため、再開ボタンを押し直さず履歴を確認してください。';
 return {stage,reason,diagnostic,error:`${message} 確認コード：${diagnostic}`};
}
