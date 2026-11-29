import handler from '../../cloudflare/entry.mjs';
// Wrangler's HTTP dev proxy downgrades Origin's scheme. Model HTTPS termination
// only for the isolated fixture, while keeping production's Origin checks intact.
export default {...handler,fetch(request,env,ctx){
 if(env.APP_ORIGIN!=='https://test.example.test'||env.SESSION_SECRET!=='local-smoke-only-32-character-signature-key'||env.APIFY_TOKEN!=='fixture-only'||env.OPENAI_API_KEY!=='fixture-only'||env.LIVE_ANALYSIS_WORKFLOW)throw Error('LOCAL_FIXTURE_ONLY');
 const headers=new Headers(request.headers);
 if(headers.get('origin')==='http://test.example.test')headers.set('origin',env.APP_ORIGIN);
 return handler.fetch(new Request(request,{headers}),env,ctx);
}};
