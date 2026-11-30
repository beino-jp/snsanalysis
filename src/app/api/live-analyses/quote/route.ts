import { NextRequest,NextResponse } from 'next/server';
import { requireMutation } from '@/server/auth';
import { liveLimits,liveUrl,canReserveLive,expandedBudgetReady } from '@/server/live/budget';
import {campaignBrief} from '@/domain/live-campaign';
import {estimateLive,requireEstimateWithinLimit,ANALYSIS_ESTIMATE_LIMIT_YEN} from '@/server/live/estimate';
export async function POST(req:NextRequest){
  try{
    await requireMutation();
    const input=await req.json() as {url?:unknown;campaignBrief?:unknown};
    if(typeof input.url!=='string'||input.url.length>500)throw Error('URL_REQUIRED');
    const url=liveUrl(input.url);
    const {monthly}=liveLimits();
    if(input.campaignBrief!==undefined)campaignBrief.parse(input.campaignBrief);
    const estimatedYen=estimateLive(url,true,!!input.campaignBrief,true);
    requireEstimateWithinLimit(estimatedYen);
    const ready=await expandedBudgetReady();
    return NextResponse.json({url,estimatedYen,estimateLimitYen:ANALYSIS_ESTIMATE_LIMIT_YEN,scopeMode:'available_likes',ceilingYen:3000,monthlyApiBudgetYen:monthly,unavailableReason:ready?null:'preparing',canStart:ready&&await canReserveLive(3000),scope:'投稿1件・コメント最大20件・取得可能ないいね最大1,000人。重複と投稿者本人を除く最大1,020人を分析します。表示いいね数の全件取得は保証しません。返信は対象外です。',note:'表示いいね数と同じ人数を取得できるとは限りません。取得できた人数と内訳を結果に表示します。性別・年代は本人の明示情報がなければ不明です。'});
  }catch(error){
    if(error instanceof Error&&error.message==='ANALYSIS_ESTIMATE_LIMIT')return NextResponse.json({error:'推定費用が3,000円を超えるため、この分析は開始できません。'},{status:400});
    return NextResponse.json({error:'現在は実データ分析の準備中です。投稿URLと利用設定を管理者に確認してください。'},{status:400});
  }
}
