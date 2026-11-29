import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';
import {query,transaction} from './db';

const WINDOW_SECONDS=600;
const LIMITS={ip:30,email:10} as const;
type Decision={allowed:boolean;retryAfter:number};
export function loginClientAddress(headers:Pick<Headers,'get'>){
 // Cloudflare replaces this header at the edge. Never trust client-supplied X-Forwarded-For.
 const raw=process.env.DEPLOY_TARGET==='cloudflare'?(headers.get('cf-connecting-ip')??'').trim():'';
 if(isIP(raw)===4)return raw;
 if(isIP(raw)===6&&!raw.includes('%'))return new URL(`http://[${raw}]`).hostname;
 // Missing trusted metadata shares a restrictive bucket instead of disabling protection.
 return 'unavailable';
}
export function loginLimitKey(kind:keyof typeof LIMITS,value:string,secret:string){
 const normalized=kind==='email'?value.trim().toLowerCase():value;
 return `auth-rate:${kind}:`+createHmac('sha256',secret).update(`${kind}\0${normalized}`).digest('hex');
}
export async function consumeLoginAttempt(headers:Pick<Headers,'get'>,email:string|null):Promise<Decision>{
 // Local demo credentials are not used by shared production deployments.
 if(process.env.NODE_ENV!=='production'&&process.env.DEMO_AUTH==='true')return {allowed:true,retryAfter:0};
 const secret=process.env.SESSION_SECRET;
 if(!secret||secret.length<32)throw Error('LOGIN_THROTTLE_UNAVAILABLE');
 const keys:[keyof typeof LIMITS,string][]=[['ip',loginClientAddress(headers)]];
 if(email)keys.push(['email',email]);
 let decision:Decision={allowed:true,retryAfter:0};
 await transaction(async q=>{
  // Each UPSERT locks its counter; all requests take the IP counter before the email counter.
  for(const[kind,value]of keys){
   const row=(await q(`INSERT INTO settings(id,payload)
    VALUES($1,jsonb_build_object('n',1,'expiresAt',to_char((now()+$3*interval '1 second') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')))
    ON CONFLICT(id) DO UPDATE SET payload=CASE
     WHEN settings.payload->>'expiresAt'<=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') THEN EXCLUDED.payload
     ELSE jsonb_set(settings.payload,'{n}',to_jsonb(LEAST((settings.payload->>'n')::int+1,$2+1))) END
    RETURNING payload,extract(epoch from now())::float8 AS now_seconds`,[loginLimitKey(kind,value,secret),LIMITS[kind],WINDOW_SECONDS]))[0];
   if(!row||!Number.isInteger(row.payload?.n)||row.payload.n<1||!Number.isFinite(Date.parse(row.payload?.expiresAt))||!Number.isFinite(row.now_seconds))throw Error('LOGIN_THROTTLE_UNAVAILABLE');
   if(row.payload.n>LIMITS[kind]){
    decision={allowed:false,retryAfter:Math.max(1,Math.min(WINDOW_SECONDS,Math.ceil(Date.parse(row.payload.expiresAt)/1000-row.now_seconds)))};
    break;
   }
  }
 });
 return decision;
}
export async function cleanupLoginAttempts(){
 // Timestamps are server-generated UTC ISO strings. Text comparison avoids casts of unrelated settings.
 await query(`DELETE FROM settings WHERE id LIKE 'auth-rate:%'
  AND payload->>'expiresAt'<=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);
}
