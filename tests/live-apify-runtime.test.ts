import {afterAll,beforeAll,expect,it} from 'vitest';
import {build} from 'esbuild';
import {Miniflare,Response as MockResponse,convertV4MiniflareOptions} from 'miniflare';
let runtime:Miniflare;
let responseStatus=200;
let slowResponse=false,polls=0;
let requests:{method:string;host:string;path:string;query:string;body:string}[]=[];
beforeAll(async()=>{
 const bundled=await build({stdin:{resolveDir:process.cwd(),contents:`
  import {liveApifyClient} from './src/server/live/apify-client';
  export default {async fetch(request){try{
   const client=liveApifyClient('fixture-only-token');
   const mode=new URL(request.url).pathname;
   if(mode==='/start'){const run=await client.actor('apify/fixture').start({fixture:true},{build:'0.0.1',maxTotalChargeUsd:0.01,timeout:120,memory:512});return Response.json({id:run.id});}
   if(mode==='/wait'){const run=await client.run('fixture-run').waitForFinish({waitSecs:2});return Response.json({status:run.status});}
   if(mode==='/items'){const page=await client.dataset('fixture-dataset').listItems({limit:2,clean:true});return Response.json({total:page.total,items:page.items});}
   if(mode==='/cleanup'){await client.dataset('fixture-dataset').delete();await client.run('fixture-run').delete();return Response.json({deleted:true});}
   if(mode==='/quota-read'){const user=await client.user().get(),limits=await client.user().limits(),page=await client.runs().list({limit:1,desc:true,startedAfter:'2026-12-01T00:00:00.000Z',startedBefore:'2026-12-01T00:05:00.000Z'});return Response.json({paying:user.isPaying,limit:limits.limits.maxMonthlyUsageUsd,total:page.total});}
   const actor=await client.actor('apify/fixture').get();return Response.json({id:actor.id});
  }catch(error){return Response.json({failed:true,status:error.statusCode??null});}}};
 `},bundle:true,write:false,format:'esm',platform:'node',target:'es2022',logLevel:'silent',banner:{js:`import {createRequire as fixtureCreateRequire} from 'node:module';const require=fixtureCreateRequire(import.meta.url);`}});
 runtime=new Miniflare(convertV4MiniflareOptions({modules:true,compatibilityDate:'2026-11-27',compatibilityFlags:['nodejs_compat'],script:bundled.outputFiles[0].text,outboundService:async request=>{
  const url=new URL(request.url);
  requests.push({method:request.method,host:url.host,path:url.pathname,query:url.search,body:await request.text()});
  if(url.host!=='api.apify.com')throw Error('UNEXPECTED_OUTBOUND_REQUEST');
  if(slowResponse)await new Promise(resolve=>setTimeout(resolve,31000));
  if(url.pathname==='/v2/actor-runs/fixture-run'&&url.searchParams.has('waitForFinish'))return new MockResponse(JSON.stringify({data:{id:'fixture-run',status:++polls===1?'RUNNING':'SUCCEEDED'}}),{headers:{'Content-Type':'application/json'}});
  if(responseStatus!==200)return new MockResponse(JSON.stringify({error:{message:'fixture-only-error',type:'fixture-error'}}),{status:responseStatus,headers:{'Content-Type':'application/json',Location:'https://redirect-fixture.invalid/'}});
  if(request.method==='DELETE')return new MockResponse(null,{status:204});
  if(url.pathname==='/v2/users/me')return new MockResponse(JSON.stringify({data:{id:'fixture-account',isPaying:true}}),{headers:{'Content-Type':'application/json'}});
  if(url.pathname==='/v2/users/me/limits')return new MockResponse(JSON.stringify({data:{limits:{maxMonthlyUsageUsd:19}}}),{headers:{'Content-Type':'application/json'}});
  if(request.method==='GET'&&url.pathname==='/v2/actor-runs')return new MockResponse(JSON.stringify({data:{items:[],offset:0,count:0,total:0,limit:1}}),{headers:{'Content-Type':'application/json'}});
  if(url.pathname.endsWith('/items'))return new MockResponse(JSON.stringify([{fixture:true}]),{headers:{'Content-Type':'application/json','X-Apify-Pagination-Total':'1','X-Apify-Pagination-Count':'1','X-Apify-Pagination-Offset':'0','X-Apify-Pagination-Limit':'2'}});
  return new MockResponse(JSON.stringify({data:{id:request.method==='POST'?'fixture-run':'fixture-actor',status:'SUCCEEDED'}}),{headers:{'Content-Type':'application/json'}});
 }}));
});
afterAll(async()=>{await runtime?.dispose();});
it('reads SDK metadata over HTTPS and parses its binary response in workerd',async()=>{
 responseStatus=200;requests=[];
 expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/metadata')).json()).toEqual({id:'fixture-actor'});
 expect(requests).toHaveLength(1);expect(requests[0].method).toBe('GET');
});
it('reads paid-account status, limits and a time-bounded actor run list using GET only in workerd',async()=>{
 responseStatus=200;requests=[];
 expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/quota-read')).json()).toEqual({paying:true,limit:19,total:0});expect(requests).toHaveLength(3);expect(requests.every(r=>r.method==='GET')).toBe(true);
 const params=new URLSearchParams(requests[2].query);expect(params.get('limit')).toBe('1');expect(params.get('startedAfter')).toBe('2026-12-01T00:00:00.000Z');expect(params.get('startedBefore')).toBe('2026-12-01T00:05:00.000Z');
});
it('sends one start with the reviewed build and charge cap and reads dataset pagination',async()=>{
 responseStatus=200;requests=[];
 expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/start')).json()).toEqual({id:'fixture-run'});
 expect(requests).toHaveLength(1);expect(requests[0].method).toBe('POST');expect(JSON.parse(requests[0].body)).toEqual({fixture:true});
 const params=new URLSearchParams(requests[0].query);expect(params.get('maxTotalChargeUsd')).toBe('0.01');expect(params.get('build')).toBe('0.0.1');
 expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/items')).json()).toEqual({total:1,items:[{fixture:true}]});
 expect(new URLSearchParams(requests[1].query).get('limit')).toBe('2');
});
it.each([302,401,429,503])('refuses status %s without a redirect or retry',async status=>{
 responseStatus=status;requests=[];
 expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/metadata')).json()).toEqual({failed:true,status});
 expect(requests).toHaveLength(1);expect(requests[0].host).toBe('api.apify.com');
});
it('supports external storage and run deletion through the SDK',async()=>{
 responseStatus=200;requests=[];
 expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/cleanup')).json()).toEqual({deleted:true});
 expect(requests.map(r=>r.method)).toEqual(['DELETE','DELETE']);
});

it('waits for a running actor using read-only polls in workerd without another paid start',async()=>{
 responseStatus=200;requests=[];polls=0;
 expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/wait')).json()).toEqual({status:'SUCCEEDED'});
 expect(requests).toHaveLength(2);expect(requests.every(r=>r.method==='GET')).toBe(true);
});
it('bounds a stalled HTTPS request at 30 seconds without a redirect or retry in workerd',async()=>{
 responseStatus=200;requests=[];slowResponse=true;
 try{
  const start=Date.now();
  expect(await(await runtime.dispatchFetch('https://local-fixture.invalid/metadata')).json()).toEqual({failed:true,status:null});
  expect(Date.now()-start).toBeLessThan(35000);expect(requests).toHaveLength(1);
 }finally{slowResponse=false;}
},40000);
