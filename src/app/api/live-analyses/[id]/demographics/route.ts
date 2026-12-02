import {NextRequest,NextResponse} from 'next/server';
import {requireAuth} from '@/server/auth';
import {query} from '@/server/db';
import {liveView} from '@/server/live/view';
import {reviewDemographics} from '@/server/live/quality-review';

export async function GET(_:NextRequest,context:{params:Promise<{id:string}>}){
 const owner=await requireAuth().catch(()=>null);
 if(!owner)return new NextResponse(null,{status:401});
 const {id}=await context.params;
 if(!/^[a-f0-9-]{36}$/i.test(id))return new NextResponse(null,{status:404});
 // At most one owned, completed report. History polling never loads replay inputs.
 const [row]=await query(`SELECT id,url,status,created_at,report FROM live_analyses
 WHERE owner_email=$1 AND id=$2 AND (status='completed' OR
 (status='manual_check_required' AND report @> '{"source":"server-analysis","analysisFinished":true,"billingPending":true}'::jsonb))`,[owner.toLowerCase(),id]);
 if(!row)return new NextResponse(null,{status:404});
 const review=reviewDemographics(row.report);
 if(!review)return new NextResponse(null,{status:422});
 const report={...row.report,audience:{...row.report.audience,people:review.reviewed}};
 return NextResponse.json(liveView({...row,report}),{headers:{'Cache-Control':'private, no-store'}});
}
