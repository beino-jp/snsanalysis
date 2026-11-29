'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Link2,History,PlayCircle,ArrowRight,RefreshCw,Pause,Play,SkipForward,RotateCcw,Film,CheckCircle2,Users,Clock3} from 'lucide-react';
import type {LiveView} from '../server/live/view';
import {recordingDemoResult,recordingDemoUrl} from '../domain/recording-demo';
import LiveResults from './live-results';
import AnalysisShell from './analysis-shell';
import AnalysisProgress,{analysisStages,statusLabel} from './analysis-progress';
type Quote={url:string;ceilingYen:number;scope:string;note:string;canStart?:boolean};
async function request<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const response=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store',signal});
 if(response.status===401){location.href='/login';throw Error('ログインし直してください。');}
 const data=await response.json() as T&{error?:string};
 if(!response.ok)throw Error(data.error??'通信を確認できませんでした。');return data;
}
const activeStatuses=new Set(['queued','acquiring','profiles','analyzing']);
export default function LiveAnalysis({enabled,internal=false,demo=false}:{enabled:boolean;internal?:boolean;demo?:boolean}){
 const [url,setUrl]=useState(demo?recordingDemoUrl:''),[quote,setQuote]=useState<Quote|null>(null),[confirmed,setConfirmed]=useState(false);
 const [rows,setRows]=useState<LiveView[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState('');
 const [loading,setLoading]=useState(!demo),[historyError,setHistoryError]=useState(''),[demoRunning,setDemoRunning]=useState(false),[startUncertain,setStartUncertain]=useState(false);
 const key=useRef<string|null>(null),history=useRef<HTMLElement>(null),quotePanel=useRef<HTMLElement>(null);
 const mounted=useRef(false),loadingHistory=useRef(false),loadSequence=useRef(0),controller=useRef<AbortController|null>(null);
 const load=useCallback(async(force=false)=>{
  if(demo||(loadingHistory.current&&!force))return;
  controller.current?.abort();const abort=new AbortController();controller.current=abort;
  const sequence=++loadSequence.current;loadingHistory.current=true;
  try{
   const data=await request<LiveView[]>('/api/live-analyses',undefined,abort.signal);
   if(mounted.current&&sequence===loadSequence.current){setRows(data);setHistoryError('');}
  }catch(e){
   if(mounted.current&&sequence===loadSequence.current&&!abort.signal.aborted)setHistoryError('最新の履歴を取得できませんでした。通信を確認して「状態を更新」を押してください。表示中の結果は最後に取得できた内容です。');
  }finally{
   if(sequence===loadSequence.current){loadingHistory.current=false;if(mounted.current)setLoading(false);}
  }
 },[demo]);
 useEffect(()=>{
  mounted.current=true;
  if(!demo)void load();
  const timer=demo?undefined:setInterval(()=>void load(),4000);
  return()=>{mounted.current=false;clearInterval(timer);controller.current?.abort();loadingHistory.current=false;loadSequence.current++;};
 },[demo,load]);
 const current=rows.find(row=>row.id===selected)??rows[0];
 function advanceDemo(){
  setRows(previous=>previous.map(row=>{
   const index=analysisStages.findIndex(stage=>stage.status===row.status);
   if(index<0||index===analysisStages.length-1)return row;
   const next=analysisStages[index+1].status;
   return {...row,status:next,report:next==='completed'?recordingDemoResult(row.createdAt).report:null};
  }));
 }
 useEffect(()=>{
  if(!demo||!demoRunning||!current||!activeStatuses.has(current.status))return;
  const timer=setTimeout(advanceDemo,3500);return()=>clearTimeout(timer);
 },[demo,demoRunning,current?.status,current?.id]);
 useEffect(()=>{if(quote)quotePanel.current?.scrollIntoView({behavior:'smooth',block:'nearest'});},[quote]);
 async function estimate(event:React.FormEvent){
  event.preventDefault();if(busy||startUncertain)return;setBusy(true);setError('');setQuote(null);setConfirmed(false);
  try{
   if(demo)setQuote({url:recordingDemoUrl,ceilingYen:300,scope:'投稿1件・コメント最大20件・プロフィール最大20人の表示例',note:'架空データで画面の流れを再現します。取得・AI分析・課金は行いません。',canStart:true});
   else setQuote(await request<Quote>('/api/live-analyses/quote',{url}));
   key.current=crypto.randomUUID();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function start(){
  if(!quote||quote.canStart===false||!confirmed||busy)return;
  setBusy(true);setError('');
  try{
   if(demo){
    const row={...recordingDemoResult(new Date().toISOString()),status:'queued',report:null};
    setRows([row]);setSelected(row.id);setDemoRunning(true);
   }else{
    const result=await request<{id:string}>('/api/live-analyses',{url:quote.url,requestKey:key.current,confirmed:true});
    setSelected(result.id);
    setRows(previous=>previous.some(row=>row.id===result.id)?previous:[{id:result.id,url:quote.url,status:'queued',createdAt:new Date().toISOString(),ceilingYen:quote.ceilingYen,actualYen:null,costUsd:null,error:null,report:null},...previous]);
    await load(true);
   }
   setQuote(null);setConfirmed(false);
   requestAnimationFrame(()=>history.current?.scrollIntoView({behavior:'smooth',block:'start'}));
  }catch{
   // An uncertain paid start must only be reconciled with GET, never invited to submit again.
   setQuote(null);setConfirmed(false);setStartUncertain(true);
   setError('開始の受付を確認できませんでした。新しく分析を始めず、「状態を更新」で履歴を確認してください。履歴に見つからない場合は管理者へお伝えください。');
   await load(true);
  }finally{setBusy(false);}
 }
 function resetDemo(){setDemoRunning(false);setRows([]);setSelected('');setQuote(null);setConfirmed(false);setError('');}
 const completed=rows.filter(row=>row.status==='completed');
 return <AnalysisShell internal={internal} demo={demo}>
  {demo&&<div className="recording-demo-banner"><Film size={22}/><div><strong>録画用デモ · 架空データ</strong><p>外部への取得・AI分析・課金は行いません。実データの履歴には保存されません。</p></div><a href="/analyze">保存済みの実結果へ <ArrowRight size={16}/></a></div>}
  <main className="live-page">
   <div className="analysis-page-heading"><div><span className="analysis-eyebrow">INSTAGRAM ANALYTICS</span><h1>投稿の反応を分析する</h1><p>コメントした人の公開情報から、反応の中身を見える化。</p></div>{internal&&!demo&&<a href="/analyze/demo" className="btn analysis-demo-link"><PlayCircle size={18}/>課金なしで操作を試す</a>}</div>
   <div className="analysis-overview" aria-label={demo?'デモの分析状況':'分析状況'}>
    <div><span><History size={18}/>分析の履歴</span><strong>{loading?'—':rows.length}<small>件</small></strong></div>
    <div><span><CheckCircle2 size={18}/>分析完了</span><strong>{loading?'—':completed.length}<small>件</small></strong></div>
    <div><span><Clock3 size={18}/>処理中</span><strong>{loading?'—':rows.filter(row=>activeStatuses.has(row.status)).length}<small>件</small></strong></div>
   </div>
   {!enabled&&<p className="demo-banner">実データ分析は準備中です。利用設定が完了すると、この画面から開始できます。保存済みの結果は確認できます。</p>}
   <section className="panel live-card analysis-input-card">
    <div className="analysis-section-heading"><span className="analysis-step-number">1</span><div><h2>投稿URLを入力</h2><p>調べたい公開投稿を1つ登録してください。</p></div><span className="analysis-section-tag">Instagram</span></div>
    <form onSubmit={estimate}><label htmlFor="live-url">Instagramの公開投稿URL</label><div className="analysis-url-field"><Link2 size={19}/><input id="live-url" type="url" disabled={busy||startUncertain} readOnly={demo} required maxLength={500} value={url} placeholder="https://www.instagram.com/p/…/" onChange={event=>{setUrl(event.target.value);setQuote(null);setConfirmed(false);setError('');}}/></div><button className="btn primary" disabled={!enabled||busy||startUncertain||!url.trim()}>{busy?'確認しています…':'対象と費用を確認する'}<ArrowRight size={18}/></button></form>
    <p className="form-hint">{demo?'デモ専用の架空URLを使用します。':'プロフィールURLではなく、分析したい投稿のURLを貼り付けてください。'}</p>
   </section>
   {quote&&<section ref={quotePanel} className="panel live-card analysis-quote" aria-label="実行前の確認">
    <div className="analysis-section-heading"><span className="analysis-step-number">2</span><div><h2>対象と費用を確認</h2><p>開始前に、取得する範囲をご確認ください。</p></div></div>
    <p className="live-url">{quote.url}</p><p>{quote.scope}</p><p className="form-hint">{quote.note}</p>
    <div className="analysis-cost-limit"><span>今回の費用上限：{quote.ceilingYen}円</span><small>{demo?'画面の表示例です。デモの利用額は0円です。':'余裕を持った円換算の管理枠です。最終請求額は各サービスの請求画面で確認します。'}</small></div>
    {quote.canStart===false&&<p className="error" role="alert">今月の利用枠が不足しているため、この分析は開始できません。管理者へ利用枠の確認を依頼してください。保存済みの結果は引き続き確認できます。</p>}
    <label className="live-confirm"><input type="checkbox" disabled={quote.canStart===false||busy} checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>対象範囲と費用上限を確認しました</label>
    <button className="btn primary" type="button" disabled={quote.canStart===false||!confirmed||busy} onClick={()=>void start()}>{busy?'開始を確認しています…':'この内容で分析を始める'}<ArrowRight size={18}/></button>
    <p className="form-hint">{demo?'開始後は工程を自動で再現します。一時停止や手動送りもできます。':'開始後に画面を閉じても処理は続きます。'}</p>
   </section>}
   {error&&<p className="error" role="alert">{error}</p>}
   <section ref={history} id="analysis-history" className="panel live-card analysis-history" aria-label="分析の履歴と結果">
    <div className="analysis-section-heading"><span className="analysis-step-number"><History size={20}/></span><div><h2>分析の履歴と結果</h2><p>{demo?'デモの結果です。ページを再読み込みするとリセットされます。':'処理の進み具合や、保存済みの結果を確認できます。'}</p></div>{!demo&&<button className="btn analysis-refresh" onClick={()=>void load(true)} disabled={loading}><RefreshCw size={16}/>状態を更新</button>}</div>
    {historyError&&<p className="error" role="alert">{historyError}</p>}
    {loading?<p className="analysis-empty">分析の履歴を読み込み中…</p>:!rows.length?!historyError&&<div className="analysis-empty"><span><Users size={30}/></span><h3>最初の投稿を分析してみましょう</h3><p>投稿URLを登録すると、分析の進み具合と結果がここに表示されます。</p></div>:<>
     <label htmlFor="live-history">表示する分析</label><select id="live-history" value={current.id} onChange={event=>setSelected(event.target.value)}>{rows.map(row=><option key={row.id} value={row.id}>{new Date(row.createdAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})} · {statusLabel(row.status)}</option>)}</select>
     <p className="live-url analysis-history-url">{current.url}</p>
     {demo&&<div className="recording-demo-controls" aria-label="デモの再生操作">
      <span>録画用の工程操作</span>
      {activeStatuses.has(current.status)&&<><button className="btn" onClick={()=>setDemoRunning(value=>!value)}>{demoRunning?<Pause size={16}/>:<Play size={16}/>} {demoRunning?'一時停止':'自動再生'}</button><button className="btn" onClick={()=>{setDemoRunning(false);advanceDemo();}}><SkipForward size={16}/>次の工程を表示</button><button className="btn" onClick={()=>{setDemoRunning(false);setRows(previous=>previous.map(row=>({...row,status:'manual_check_required',report:null,error:'処理を停止しました。同じ分析を登録し直さず、管理者へ確認してください。'})));}}>停止表示を確認</button></>}
      <button className="btn" onClick={resetDemo}><RotateCcw size={16}/>デモを最初に戻す</button>
     </div>}
     <AnalysisProgress status={current.status} error={current.error} demo={demo}/>
     {current.report&&current.status==='completed'&&<LiveResults report={current.report} actualYen={current.actualYen} demo={demo}/>}
    </>}
   </section>
   <p className="analysis-footer-note">公開されている本人の記述をもとに集計します。非公開の情報や、根拠のない属性は推測しません。</p>
  </main>
 </AnalysisShell>;
}
