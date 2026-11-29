import type {LiveView} from '../server/live/view';
// All values are fictional. This module never imports provider clients or starts an analysis.
export const recordingDemoUrl='https://www.instagram.com/p/DEMO_ONLY/';
export function recordingDemoResult(createdAt:string):LiveView{
 return {id:'recording-demo',url:recordingDemoUrl,status:'completed',ceilingYen:300,actualYen:0,costUsd:0,error:null,createdAt,report:{
  displayedLikes:240,displayedComments:24,commentRecords:12,uniqueCommenters:12,analyzedPeople:12,
  gender:{'不明':9,'女性':2,'男性':1},age:{'不明':10,'20代':1,'30代':1},
  interestPeople:4,interests:[{label:'旅行',count:3},{label:'料理',count:2},{label:'写真',count:1}],privatePeople:3,insufficientPeople:2,
 }};
}
