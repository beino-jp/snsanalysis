import {beforeAll,afterAll,expect,it} from 'vitest';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
let runtime:Miniflare;
beforeAll(async()=>{
 const source=`
  import handler,{LiveAnalysisWorkflow,AnalysisWorkflow} from './cloudflare/entry.mjs';
  export default {async fetch(request){
   globalThis.trace??={imports:[],stages:[],mock:0,cleanup:0};
   const mode=new URL(request.url).pathname,env={HYPERDRIVE:{connectionString:'fixture-only'}},step={do:async(name,options,fn)=>fn()},id='00000000-0000-4000-8000-000000000001';
   if(mode==='/live')await new LiveAnalysisWorkflow({},env).run({payload:{id}},step);
   if(mode==='/likes')await new LiveAnalysisWorkflow({},env).run({payload:{id,mode:'likes'}},step);
   if(mode==='/mock')await new AnalysisWorkflow({},env).run({payload:{id,kind:'job'}},step);
   if(mode==='/invalid'){
    for(const workflow of [new LiveAnalysisWorkflow({},env),new AnalysisWorkflow({},env)])try{await workflow.run({payload:{id:'invalid',kind:'invalid'}},step);}catch{}
   }
   if(mode==='/cleanup'){let work;handler.scheduled({},env,{waitUntil:promise=>{work=promise;}});await work;}
   await handler.fetch(request,env,{});return Response.json(globalThis.trace);
  }};
 `;
 const bundled=await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'node',target:'es2022',minify:true,keepNames:true,logLevel:'silent',plugins:[{name:'isolated-startup-fixture',setup(plugin){
  plugin.onResolve({filter:/^cloudflare:workers$/},()=>({path:'workers',namespace:'fixture'}));
  plugin.onResolve({filter:/\.open-next\/worker\.js$/},()=>({path:'next',namespace:'fixture'}));
  plugin.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='workers'?'export class WorkflowEntrypoint {constructor(ctx,env){this.env=env;}}':'export default {fetch(){return new Response("fixture");}};',loader:'js'}));
  plugin.onLoad({filter:/(?:\.open-next\/worker\.js|src\/server\/db\.ts|src\/server\/live\/pipeline\.ts|src\/worker\/(?:cloudflare-mock|retention)\.ts)$/},async args=>{
   if(args.path.endsWith('/.open-next/worker.js'))return {contents:'export default {fetch(){return new Response("fixture");}};',loader:'js'};
   if(args.path.endsWith('/server/db.ts'))return {contents:'export const withDatabaseUrl=(url,fn)=>fn();export const query=async()=>[];export const transaction=async fn=>fn(query);',loader:'js'};
   const key=args.path.endsWith('/pipeline.ts')?'live':args.path.endsWith('/retention.ts')?'cleanup':'mock';
   const prefix=`globalThis.trace??={imports:[],stages:[],mock:0,cleanup:0};globalThis.trace.imports.push('${key}');`;
   const body=key==='live'?`export const liveCheckpoint=async()=>({status:'completed',checkpoint:{names:[],executionVersion:2}});export const runLiveStage=async(id,stage)=>{globalThis.trace.stages.push(stage);};export const stopLive=async()=>{throw Error('UNEXPECTED_STOP');};`:key==='cleanup'?`export const cleanupExpired=async()=>{globalThis.trace.cleanup++;};`:`export const runMockStep=async()=>{globalThis.trace.mock++;return 'completed';};`;
   return {contents:prefix+body,loader:'js'};
  });
 }}]});
 runtime=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:'2026-11-27',compatibilityFlags:['nodejs_compat'],script:bundled.outputFiles[0].text,outboundService:async()=>{throw Error('NO_EXTERNAL_CALLS');}}));
},30000);
afterAll(async()=>{await runtime?.dispose();});
it('keeps expensive pipelines cold at startup and on invalid events, then loads only the invoked path',async()=>{
 const read=async(path:string)=>await(await runtime.dispatchFetch('https://fixture.invalid'+path)).json() as any;
 expect((await read('/')).imports).toEqual([]);expect((await read('/invalid')).imports).toEqual([]);
 const live=await read('/live');expect(live.imports).toEqual(['live']);expect(live.stages).toEqual(['acquire','profile-setup','profile-finish','finish']);expect(live.mock).toBe(0);expect(live.cleanup).toBe(0);
 expect((await read('/live')).imports).toEqual(['live']);
 const likes=await read('/likes');expect(likes.imports).toEqual(['live']);expect(likes.stages.slice(-4)).toEqual(['acquire-likes-retry','profile-setup','profile-finish','finish']);
 const mock=await read('/mock');expect(mock.imports).toEqual(['live','mock']);expect(mock.mock).toBe(1);expect(mock.cleanup).toBe(0);
 const cleanup=await read('/cleanup');expect(cleanup.imports).toEqual(['live','mock','cleanup']);expect(cleanup.cleanup).toBe(1);
});
