export const PROFILE_BATCH_SIZE=20;
export const RECOVERY_AI_INPUT_TOKENS=5000;
export type LiveStage='acquire'|'acquire-likes-retry'|'profiles'|'profile-setup'|'profile-finish'|'finish'|`profile-batch-${number}`|number;
export function profileBatchCount(people:number){if(!Number.isInteger(people)||people<0||people>1020)throw Error('PROFILE_PROTOCOL_INVALID');return Math.ceil(people/PROFILE_BATCH_SIZE);}
export function profileBatchCap(people:number){profileBatchCount(people);return Math.ceil(people*0.0026*10000)/10000;}
export const profileStage=(stage:string)=>/^profile-batch-(?:[0-9]|[1-4][0-9]|50)$/.test(stage)||stage==='profile-setup'||stage==='profile-finish';
