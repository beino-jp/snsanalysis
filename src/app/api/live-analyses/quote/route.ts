import { NextRequest,NextResponse } from 'next/server';
import { requireMutation } from '@/server/auth';
import { liveLimits,liveUrl,canReserveLive,expandedBudgetReady } from '@/server/live/budget';
import {campaignBrief} from '@/domain/live-campaign';
import {estimateLive,requireEstimateWithinLimit} from '@/server/live/estimate';
import {isSmallSample,SAMPLE_RESERVATION_YEN} from '@/domain/live-sample';
export async function POST(req:NextRequest){
  try{
    await requireMutation();
    const input=await req.json() as {url?:unknown;campaignBrief?:unknown;sampleSize?:unknown};
    if(typeof input.url!=='string'||input.url.length>500)throw Error('URL_REQUIRED');
    const url=liveUrl(input.url);
    liveLimits();
    if(input.campaignBrief!==undefined)campaignBrief.parse(input.campaignBrief);
    if(input.sampleSize!==undefined&&!isSmallSample(input.sampleSize))throw Error('SAMPLE_SIZE_INVALID');
    const small=isSmallSample(input.sampleSize);
    const estimatedYen=small?estimateLive(url,true,!!input.campaignBrief,true,200):estimateLive(url,true,!!input.campaignBrief,true);
    requireEstimateWithinLimit(estimatedYen);
    if(small&&estimatedYen>SAMPLE_RESERVATION_YEN)throw Error('ANALYSIS_ESTIMATE_LIMIT');
    const ready=await expandedBudgetReady();
    return NextResponse.json({url,scopeMode:'available_likes',...small?{sampleSize:200}:{},unavailableReason:ready?null:'preparing',canStart:ready&&await canReserveLive(small?SAMPLE_RESERVATION_YEN:3000),scope:small?'200人上限の検証：投稿1件・いいね最大180人・コメント最大20件。重複と投稿者本人を除くため、200人未満になる場合があります。':'投稿1件・コメント最大20件・取得可能ないいね最大1,000人。重複と投稿者本人を除く最大1,020人を分析します。表示いいね数の全件取得は保証しません。返信は対象外です。',note:'表示いいね数と同じ人数を取得できるとは限りません。取得できた人数と内訳を結果に表示します。性別・年代は本人の明示情報がなければ不明です。'});
  }catch(error){
    if(error instanceof Error&&error.message==='ANALYSIS_ESTIMATE_LIMIT')return NextResponse.json({error:'現在の条件では分析を開始できません。管理者へお問い合わせください。'},{status:400});
    return NextResponse.json({error:'現在は実データ分析の準備中です。投稿URLと利用設定を管理者に確認してください。'},{status:400});
  }
}
