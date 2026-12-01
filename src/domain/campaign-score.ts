type Criterion={id:string;matched:number;notMatched:number;unknown:number};
type Campaign={basis:string;analyzedPeople:number;unknownPeople:number;criteria:Criterion[]};
// This is a descriptive index of the available findings, not a conversion or
// population estimate. Missing information must never count as a negative.
export function campaignFitScore(campaign:Campaign|undefined){
 const total=campaign?.analyzedPeople??0;
 const valid=!!campaign&&campaign.basis==='ai'&&Number.isSafeInteger(total)&&total>0&&campaign.criteria.length>0
  &&Number.isSafeInteger(campaign.unknownPeople)&&campaign.unknownPeople>=0&&campaign.unknownPeople<=total
  &&new Set(campaign.criteria.map(c=>c.id)).size===campaign.criteria.length
  &&campaign.criteria.every(c=>[c.matched,c.notMatched,c.unknown].every(n=>Number.isSafeInteger(n)&&n>=0)&&c.matched+c.notMatched+c.unknown===total&&campaign.unknownPeople<=c.unknown)
  &&campaign.unknownPeople>=Math.max(0,total-campaign.criteria.reduce((sum,c)=>sum+c.matched+c.notMatched,0));
 if(!valid)return null;
 const criteria=campaign.criteria.map(c=>{
  const determined=c.matched+c.notMatched;
  return {id:c.id,determined,score:determined?Math.round(c.matched/determined*100):null};
 });
 const scored=campaign.criteria.filter(c=>c.matched+c.notMatched>0);
 const determined=criteria.reduce((sum,c)=>sum+c.determined,0),possible=total*criteria.length;
 const coverage=determined/possible*100,evaluablePeople=total-campaign.unknownPeople;
 const score=scored.length?Math.round(scored.reduce((sum,c)=>sum+c.matched/(c.matched+c.notMatched)*100,0)/scored.length):null;
 return {score,coverage,determined,possible,evaluablePeople,scoredCriteria:scored.length,totalCriteria:criteria.length,criteria,
  reference:coverage<50||scored.length<criteria.length||evaluablePeople<30};
}
