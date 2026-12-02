'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Link2,History,ArrowRight,RefreshCw,CheckCircle2,Users,Clock3} from 'lucide-react';
import {ICE_CAMPAIGN_BRIEF} from '../domain/live-campaign';
import type {LiveView} from '../server/live/view';
import LiveResults from './live-results';
import AnalysisShell from './analysis-shell';
import AnalysisProgress,{statusLabel} from './analysis-progress';
type Quote={unavailableReason?:'preparing'|null;scopeMode?:'comments'|'comments_and_likes'|'available_likes';sampleSize?:200;url:string;scope:string;note:string;canStart:boolean};
async function request<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const abort=new AbortController(),cancel=()=>abort.abort();signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted)cancel();
 const timer=setTimeout(cancel,30000);
 try{
  const response=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:abort.signal}:{cache:'no-store',signal:abort.signal});
  if(response.status===401){location.href='/login';throw Error('ログインし直してください。');}
  const data=await response.json() as T&{error?:string};
  if(!response.ok)throw Error(data.error??'通信を確認できませんでした。');return data;
 }catch(e){if(abort.signal.aborted&&!signal?.aborted)throw Error('通信の応答を確認できませんでした。「状態を更新」で履歴を確認してください。');throw e;}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}
const activeStatuses=new Set(['queued','acquiring','profiles','analyzing']);
export default function LiveAnalysis({enabled,historyOnly=false,initialSampleSize=1000,initialUrl='',initialBrief=''}:{enabled:boolean;historyOnly?:boolean;initialSampleSize?:200|1000;initialUrl?:string;initialBrief?:string}){
 const [url,setUrl]=useState(initialUrl),[brief,setBrief]=useState(initialBrief),[sampleSize,setSampleSize]=useState<200|1000>(initialSampleSize);
 const [rows,setRows]=useState<LiveView[]>([]),[busy,setBusy]=useState(false),[error,setError]=useState(''),[selected,setSelected]=useState('');
 const [loading,setLoading]=useState(true),[historyError,setHistoryError]=useState(''),[startUncertain,setStartUncertain]=useState(false);
 const [startNotice,setStartNotice]=useState(''),[awaitingHistory,setAwaitingHistory]=useState(false);
 const key=useRef<string|null>(null),history=useRef<HTMLElement>(null),starting=useRef(false);
 const pendingStart=useRef<LiveView|null>(null);
 const mounted=useRef(false),loadingHistory=useRef(false),loadSequence=useRef(0),controller=useRef<AbortController|null>(null);
 const load=useCallback(async(force=false)=>{
  if(loadingHistory.current&&!force)return;
  controller.current?.abort();const abort=new AbortController();controller.current=abort;
  const sequence=++loadSequence.current;loadingHistory.current=true;
  try{
   const data=await request<LiveView[]>('/api/live-analyses',undefined,abort.signal);
   if(mounted.current&&sequence===loadSequence.current){
    const pending=pendingStart.current;
    if(pending&&data.some(row=>row.id===pending.id)){pendingStart.current=null;setAwaitingHistory(false);}
    setRows(pendingStart.current?[pendingStart.current,...data]:data);setHistoryError('');
   }
  }catch(e){
   if(mounted.current&&sequence===loadSequence.current&&!abort.signal.aborted)setHistoryError('最新の履歴を取得できませんでした。通信を確認して「状態を更新」を押してください。表示中の結果は最後に取得できた内容です。');
  }finally{
   if(sequence===loadSequence.current){loadingHistory.current=false;if(mounted.current)setLoading(false);}
  }
 },[]);
 useEffect(()=>{
  mounted.current=true;
  void load();
  const timer=setInterval(()=>void load(),4000);
  return()=>{mounted.current=false;clearInterval(timer);controller.current?.abort();loadingHistory.current=false;loadSequence.current++;};
 },[load]);
 const current=rows.find(row=>row.id===selected)??rows[0];
 const reviewId=current?.status==='completed'&&current.hasDemographicReview?current.id:null;
 const [review,setReview]=useState<{id:string;report:LiveView['report'];failed?:boolean}|null>(null);
 useEffect(()=>{
  if(!reviewId)return;
  const abort=new AbortController();
  request<LiveView>(`/api/live-analyses/${encodeURIComponent(reviewId)}/demographics`,undefined,abort.signal)
   .then(data=>{if(!abort.signal.aborted&&data.id===reviewId)setReview({id:reviewId,report:data.report});})
   .catch(()=>{if(!abort.signal.aborted)setReview({id:reviewId,report:null,failed:true});});
  return ()=>abort.abort();
 },[reviewId]);
 const reviewed=reviewId&&review?.id===reviewId?review:null;
 async function start(event:React.FormEvent){
  event.preventDefault();if(starting.current||startUncertain||pendingStart.current)return;
  starting.current=true;setBusy(true);setError('');setStartNotice('利用枠と分析の受付状況を確認しています…');let submitted=false;
  try{
   const quote=await request<Quote>('/api/live-analyses/quote',{url,campaignBrief:brief,...sampleSize===200?{sampleSize:200}:{}});
   if((quote.sampleSize===200)!==(sampleSize===200))throw Error('分析する人数を確認できませんでした。画面を再読み込みしてください。分析は開始していません。');
   if(quote.canStart!==true)throw Error(quote.unavailableReason==='preparing'?'取得範囲の拡張を準備しています。保存済みの結果は分析履歴から確認できます。':'現在は新しい分析を受け付けられません。進行中の分析の完了を待つか、管理者へお問い合わせください。');
   setUrl(quote.url);
   key.current=crypto.randomUUID();submitted=true;
   setStartNotice('分析の開始を登録しています…');
   const result=await request<{id:string}>('/api/live-analyses',{url:quote.url,requestKey:key.current,scopeMode:quote.scopeMode,campaignBrief:brief,...sampleSize===200?{sampleSize:200}:{}});
   if(typeof result?.id!=='string'||!result.id.trim())throw Error('START_RESPONSE_INVALID');
   setSelected(result.id);
   const existing=rows.find(row=>row.id===result.id);
   const acknowledged=existing??{id:result.id,url:quote.url,status:'queued' as const,createdAt:new Date().toISOString(),error:null,report:null};
   pendingStart.current=acknowledged;setAwaitingHistory(true);setRows(previous=>previous.some(row=>row.id===result.id)?previous:[acknowledged,...previous]);
   setStartNotice(existing?'登録済みの分析を下に表示しました。進み具合を確認できます。':'分析を受け付けました。下の履歴に新しい分析を表示しています。');
   requestAnimationFrame(()=>history.current?.scrollIntoView({behavior:'smooth',block:'start'}));
   await load(true);
  }catch(e){
   setStartNotice('');
   if(submitted){
    setStartUncertain(true);
    setError('開始の受付を確認できませんでした。新しく分析を始めず、「状態を更新」で履歴を確認してください。履歴に見つからない場合は管理者へお伝えください。');
    await load(true);
   }else setError((e as Error).message);
  }finally{setBusy(false);starting.current=false;}
 }
 const completed=rows.filter(row=>row.status==='completed');
 return <AnalysisShell historyOnly={historyOnly}>
  <main className={`live-page ${historyOnly?'analysis-report-page':''}`}>
   <div className="analysis-page-heading"><div><span className="analysis-eyebrow">INSTAGRAM ANALYTICS</span><h1>{historyOnly?'分析履歴':'投稿に反応した人を分析する'}</h1><p>{historyOnly?'これまでの分析と、公開情報から分かったことを振り返る。':'いいね・コメントをした人の公開情報から、反応の中身を見える化。'}</p></div>{historyOnly&&<a href="/analyze" className="btn primary"><Link2 size={18}/>新しい投稿を分析</a>}</div>
   <div className={`analysis-overview ${historyOnly?'is-compact':''}`} aria-label="分析状況">
    <div><span><History size={18}/>分析の履歴</span><strong>{loading?'—':rows.length}<small>件</small></strong></div>
    <div><span><CheckCircle2 size={18}/>分析完了</span><strong>{loading?'—':completed.length}<small>件</small></strong></div>
    <div><span><Clock3 size={18}/>処理中</span><strong>{loading?'—':rows.filter(row=>activeStatuses.has(row.status)).length}<small>件</small></strong></div>
   </div>
   {!historyOnly&&!enabled&&<p className="demo-banner">実データ分析は準備中です。利用設定が完了すると、この画面から開始できます。保存済みの結果は確認できます。</p>}
   {!historyOnly&&<section className="panel live-card analysis-input-card">
    <div className="analysis-section-heading"><span className="analysis-step-number"><Link2 size={20}/></span><div><h2>投稿と案件を登録</h2><p>投稿URLと広告案件の要件から、反応した人との接点を調べます。</p></div><span className="analysis-section-tag">Instagram</span></div>
    <form onSubmit={start}>
     <label htmlFor="live-url">Instagramの公開投稿URL</label><div className="analysis-url-field"><Link2 size={19}/><input id="live-url" type="url" disabled={busy||startUncertain} required maxLength={500} value={url} placeholder="https://www.instagram.com/p/…/" onChange={event=>{setUrl(event.target.value);setError('');}}/></div>
     <p className="form-hint">Instagramのシェアからコピーした投稿URLを、そのまま貼り付けられます。末尾のパラメータは自動で除きます。プロフィールURLは対象外です。</p>
     <label htmlFor="campaign-brief">広告案件の要件</label><textarea id="campaign-brief" rows={5} minLength={5} maxLength={1500} required aria-describedby="campaign-help" disabled={busy||startUncertain} value={brief} onChange={event=>setBrief(event.target.value)} placeholder="例：親子向けアイススケートイベントのPR。子育て中の人に届いたか確認したい。"/>
     <p className="form-hint" id="campaign-help">商品・イベント名と、確認したいことだけでも分析できます。例：「旅行のPR」。届けたい人・期間・含めたい条件・除きたい条件が具体的なほど、照合する観点や基準も具体的になります。公開情報に根拠がない項目は不明として扱います。</p>
     <details className="analysis-brief-example"><summary>条件を詳しく書く記入例を見る</summary><p>{ICE_CAMPAIGN_BRIEF}</p></details>
     <label htmlFor="analysis-size">分析する人数</label><select id="analysis-size" value={sampleSize} disabled={busy||startUncertain||awaitingHistory} onChange={event=>setSampleSize(event.target.value==='200'?200:1000)}><option value="200">200人上限で小さく検証</option><option value="1000">いいね最大1,000人で分析</option></select>
     <p className="analysis-scope-note">{sampleSize===200?'200人上限の検証です。いいね最大180人とコメント最大20件を取得します。重複・投稿者本人の除外や取得状況により、200人未満になる場合があります。':'取得可能ないいねを最大1,000人まで、コメントを最大20件取得します。表示いいね数の全件取得は保証できません。'}公開情報のある範囲で性別・年代・関心と案件との接点を分析します。</p>
     <button className="btn primary" disabled={!enabled||busy||startUncertain||awaitingHistory||!url.trim()||brief.trim().length<5}>{busy?'分析を受け付けています…':awaitingHistory?'受付済み・履歴を確認中':sampleSize===200?'200人上限で検証する':'この案件で分析する'}<ArrowRight size={18}/></button>
    </form>
    <p className="form-hint">開始後に画面を閉じても処理は続きます。</p>
   </section>}
   {startNotice&&<p className="analysis-start-notice" aria-live="polite">{startNotice}</p>}
   {error&&<p className="error" role="alert">{error}</p>}
   <section ref={history} id="analysis-history" className="panel live-card analysis-history" aria-label="分析の履歴と結果">
    <div className="analysis-section-heading">{!historyOnly&&<span className="analysis-step-number"><History size={20}/></span>}<div><h2>{historyOnly?'結果レポート':'分析の履歴と結果'}</h2>{!historyOnly&&<p>処理の進み具合や、保存済みの結果を確認できます。</p>}</div><button className="btn analysis-refresh" onClick={()=>void load(true)} disabled={loading}><RefreshCw size={16}/>状態を更新</button></div>
    {awaitingHistory&&<p className="analysis-start-notice">開始の受付は完了しています。最新の履歴を確認中です。開始ボタンをもう一度押す必要はありません。</p>}
    {historyError&&<p className="error" role="alert">{historyError}</p>}
    {loading?<p className="analysis-empty">分析の履歴を読み込み中…</p>:!rows.length?!historyError&&<div className="analysis-empty"><span><Users size={30}/></span><h3>最初の投稿を分析してみましょう</h3><p>投稿URLを登録すると、分析の進み具合と結果がここに表示されます。</p>{historyOnly&&<a href="/analyze" className="btn primary">投稿を分析する<ArrowRight size={16}/></a>}</div>:<>
     <label htmlFor="live-history">表示する分析</label><select id="live-history" value={current.id} onChange={event=>setSelected(event.target.value)}>{rows.map(row=><option key={row.id} value={row.id}>{new Date(row.createdAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})} · {statusLabel(row.status)}</option>)}</select>
     <p className="live-url analysis-history-url"><a href={current.url} target="_blank" rel="noopener noreferrer">分析した投稿を開く ↗</a></p>
     <AnalysisProgress status={current.status} error={current.error} progress={current.progress} profileProgress={current.profileProgress}/>
     {reviewId&&(!reviewed||reviewed.failed)&&<p className="form-hint" role="status">{reviewed?.failed?'保存時の集計を表示しています。最新の性別・年代の集計を読み込めませんでした。':'保存された公開記述から性別・年代の集計を確認しています。'}</p>}
     {current.report&&current.status==='completed'&&<LiveResults key={current.id} report={reviewed?.report??current.report} url={current.url} createdAt={current.createdAt}/>}
    </>}
   </section>
   <p className="analysis-footer-note">公開されている本人の記述をもとに集計します。非公開の情報や、根拠のない属性は推測しません。</p>
  </main>
 </AnalysisShell>;
}
