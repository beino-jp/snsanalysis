export function workflowReason(error:unknown){
 const message=error&&typeof error==='object'&&typeof (error as any).message==='string'?(error as any).message:'';
 if(/Worker exceeded CPU time limit/i.test(message))return 'WORKFLOW_CPU_LIMIT';
 if(/Too many subrequests/i.test(message))return 'WORKFLOW_SUBREQUEST_LIMIT';
 if(/(?:step|workflow).*(?:timed out|timeout)/i.test(message))return 'WORKFLOW_STEP_TIMEOUT';
 return 'WORKFLOW_STEP_FAILED';
}
export class WorkflowStepFailure extends Error{
 readonly reason:string;
 constructor(readonly step:string,error:unknown){const reason=workflowReason(error);super(reason);this.reason=reason;}
}
export async function durableStep<T>(step:{do<T>(name:string,options:any,fn:()=>Promise<T>):Promise<T>},name:string,options:any,fn:()=>Promise<T>){
 try{return await step.do(name,options,fn);}catch(error){throw new WorkflowStepFailure(name,error);}
}
