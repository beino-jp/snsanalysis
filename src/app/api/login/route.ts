import { NextRequest, NextResponse } from "next/server";
import { authenticate, cookieOptions, createSession, requireOrigin } from "@/server/auth";
import { z } from "zod";
import {authStep,reportAuthFailure,AuthFlowError} from '@/server/auth-diagnostics';
import {consumeLoginAttempt} from '@/server/login-rate-limit';
const inputSchema=z.object({email:z.string().trim().toLowerCase().email().max(200),password:z.string().min(1).max(200)});
const noStore={'Cache-Control':'no-store'};
export async function POST(req: NextRequest) {
  try {
    await authStep('origin',requireOrigin);
    const origin = req.headers.get("origin");
    if (!origin || new URL(origin).host !== req.headers.get("host"))
      return NextResponse.json(
        { error: "アクセスが許可されていません" },
        { status: 403,headers:noStore },
      );
    const text=await req.text();
    let input:z.infer<typeof inputSchema>|null=null;
    if(Buffer.byteLength(text)<=8192){
      try{const parsed=inputSchema.safeParse(JSON.parse(text));if(parsed.success)input=parsed.data;}catch{}
    }
    const limit=await authStep('rate_limit',()=>consumeLoginAttempt(req.headers,input?.email??null));
    if (!limit.allowed)
      return NextResponse.json(
        { error: "ログインの試行が続いたため、一時的に制限しています。時間をおいてお試しください。" },
        { status: 429,headers:{...noStore,'Retry-After':String(limit.retryAfter)} },
      );
    if(!input)throw Error('INVALID_INPUT');
    const email = await authenticate(input.email, input.password);
    const res = NextResponse.json({ ok: true },{headers:noStore});
    const session=await authStep('database_session',()=>createSession(email));
    await authStep('session_cookie',()=>res.cookies.set("reach-session",session,cookieOptions()));
    return res;
  } catch(error) {
    reportAuthFailure('login',error);
    if(error instanceof AuthFlowError&&error.stage==='rate_limit')return NextResponse.json({error:'現在ログインを確認できません。時間をおいてお試しください。'},{status:503,headers:{...noStore,'Retry-After':'60'}});
    return NextResponse.json(
      {
        error:
          "ログインできませんでした。認証情報と社内アカウント設定を確認してください。",
      },
      { status: 401,headers:noStore },
    );
  }
}
