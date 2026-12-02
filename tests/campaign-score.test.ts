import {expect,it} from 'vitest';
import {campaignFitScore} from '../src/domain/campaign-score';
const criterion=(id:string,matched:number,notMatched:number,total=100)=>({id,matched,notMatched,unknown:total-matched-notMatched});
const campaign=(criteria:ReturnType<typeof criterion>[],total=100,unknown=Math.min(total,...criteria.map(c=>c.unknown)))=>({basis:'ai',analyzedPeople:total,unknownPeople:unknown,criteria});
it('excludes unknowns from fit, shows their coverage separately and weights conditions equally',()=>{
 const result=campaignFitScore(campaign([criterion('a',50,0),criterion('b',25,75)]))!;
 expect(result.score).toBe(63); // mean of 100% and 25%, not 75/150
 expect(result.coverage).toBe(75);expect(result.determined).toBe(150);expect(result.possible).toBe(200);
 const moreUnknown=campaignFitScore(campaign([criterion('a',1,0,1000),criterion('b',25,75,1000)],1000,900))!;
 expect(moreUnknown.score).toBeNull();expect(moreUnknown.coverage).toBeCloseTo(5.05);expect(moreUnknown.reference).toBe(true);
});
it('does not silently turn unevaluable conditions into zero or give all-unknown data a score',()=>{
 const partial=campaignFitScore(campaign([criterion('a',8,2),criterion('b',0,0)]))!;
 expect(partial).toMatchObject({score:null,scoredCriteria:1,totalCriteria:2,reference:true});
 expect(partial.criteria[1].score).toBeNull();
 expect(campaignFitScore(campaign([criterion('a',0,0)],100,100))).toMatchObject({score:null,coverage:0,evaluablePeople:0});
 expect(campaignFitScore(campaign([criterion('a',0,100)]))).toMatchObject({score:0,coverage:100,reference:false});
});
it('flags sparse 100-point findings and small cohorts as reference scores without penalizing fit',()=>{
 expect(campaignFitScore(campaign([criterion('a',1,0)],100,99))).toMatchObject({score:null,reference:true});
 expect(campaignFitScore(campaign([criterion('a',10,0,10)],10))).toMatchObject({score:null,coverage:100,reference:true});
 expect(campaignFitScore(campaign([criterion('a',80,20)]))).toMatchObject({score:80,reference:false});
});
it('never scores legacy inferred findings, empty cohorts, or inconsistent aggregates',()=>{
 const good=campaign([criterion('a',50,50)]);
 for(const value of [undefined,{...good,basis:'saved_findings'},campaign([],0),campaign([criterion('a',1,1,1)],1),campaign([criterion('a',0.5,0)]),campaign([criterion('a',1,0),criterion('a',2,0)]),{...good,unknownPeople:101}])expect(campaignFitScore(value)).toBeNull();
});
it('holds back the 190-person trial score when only 18 of 570 items can be judged',()=>{
 const result=campaignFitScore(campaign([criterion('a',1,0,190),criterion('b',17,0,190),criterion('c',0,0,190)],190,172));
 expect(result).toMatchObject({score:null,determined:18,possible:570,scoredCriteria:2,evaluablePeople:18});
 expect(result?.criteria.every(c=>c.score===null)).toBe(true);
 expect(campaignFitScore(campaign([criterion('a',30,0,60)],60,30))?.score).toBe(100);
 expect(campaignFitScore(campaign([criterion('a',30,0,61)],61,31))?.score).toBeNull();
});
