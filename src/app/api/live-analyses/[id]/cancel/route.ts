import {NextResponse} from 'next/server';
import {requireMutation} from '@/server/auth';
import {cancelOwnedLive} from '@/server/live/cancel';
import {z} from 'zod';

export async function POST(_:Request, context:{params:Promise<{id:string}>}){
  try{
    const owner = await requireMutation();
    const id = z.string().uuid().parse((await context.params).id);
    await cancelOwnedLive(owner,id);
    return NextResponse.json({ok:true});
  }catch{
    return NextResponse.json({error:'停止を確認できませんでした。「状態を更新」で分析の状態を確認してください。'},{status:409});
  }
}
