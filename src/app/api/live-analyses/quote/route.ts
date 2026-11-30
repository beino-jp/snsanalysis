import { NextRequest,NextResponse } from 'next/server';
import { requireMutation } from '@/server/auth';
import { liveLimits,liveUrl,LIVE_CEILING_YEN,canReserveLive } from '@/server/live/budget';
export async function POST(req:NextRequest){
  try{
    await requireMutation();
    const input=await req.json() as {url?:unknown};
    if(typeof input.url!=='string'||input.url.length>500)throw Error('URL_REQUIRED');
    const url=liveUrl(input.url);
    const {monthly}=liveLimits();
    return NextResponse.json({url,scopeMode:'comments_and_likes',ceilingYen:LIVE_CEILING_YEN,monthlyApiBudgetYen:monthly,canStart:await canReserveLive(),scope:'投稿1件・コメント最大20件・いいね最大20人。両方の重複と投稿者本人を除いた、最大40人の公開プロフィールを分析します。返信は対象外です。',note:'表示いいね数と同じ人数を取得できるとは限りません。取得できた人数と内訳を結果に表示します。性別・年代は本人の明示情報がなければ不明です。'});
  }catch{
    return NextResponse.json({error:'現在は実データ分析の準備中です。投稿URLと利用設定を管理者に確認してください。'},{status:400});
  }
}
