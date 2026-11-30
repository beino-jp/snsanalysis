import {Buffer} from 'node:buffer';
import {ApifyClient} from 'apify-client';

export function liveApifyClient(token:string){
 return new ApifyClient({token,maxRetries:0,timeoutSecs:30,requestInterceptors:[config=>({
  ...config,
  // The SDK's Node proxy-agent path does not support HTTPS in workerd.
  adapter:'fetch',fetchOptions:{redirect:'manual'},
  // The SDK's Node response parser expects Buffer.length, not ArrayBuffer.byteLength.
  transformResponse:(data:unknown)=>data instanceof ArrayBuffer?Buffer.from(data):data,
 })]});
}
