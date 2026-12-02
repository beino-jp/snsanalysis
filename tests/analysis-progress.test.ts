import {expect,it} from 'vitest';
import {personPrompt} from '../src/server/live/person-prompt';
import {savedIceAssessment} from '../src/domain/live-campaign';
import {analysisProgress} from '../src/server/live/analysis-progress';
import {stoppedBoundaryFixture} from './fixtures/analysis-boundary';
it('reuses only the invariant schema for 1020 people while keeping each source payload separate',()=>{
 const profiles=Array.from({length:1020},(_,i)=>({username:'fixture_'+i,private:false,biography:'本人の公開記述 '+i,latestPosts:[]})),state={scopeMode:'available_likes',profileInputs:profiles,campaign:savedIceAssessment([]),startedAt:'2026-11-30T00:00:00Z'},formats=new Set();
 for(const profile of profiles){const prompt=personPrompt(state,profile.username);formats.add(prompt.formatted.response_format);expect(JSON.parse(prompt.formatted.messages[1].content).sources[0].text).toBe(profile.biography);}
 expect(formats.size).toBe(1);
});
it('encodes only changed analysis fields and preserves all static retained source data in the database',()=>{
 const {row}=stoppedBoundaryFixture(),cp=row.checkpoint;
 for(const p of cp.profileInputs){p.biography='架空の公開本文'.repeat(250).slice(0,1500);}
 (cp as any).qualityInputs={fixture:{sources:[{text:'IMMUTABLE_INPUT'}]}};(cp as any).qualityInput={username:'fixture',sources:[]};
 const before=JSON.stringify(cp),patch=analysisProgress(cp),serialized=JSON.stringify(patch);
 expect(serialized.length).toBeLessThan(before.length/2);for(const key of ['profileInputs','names','runs','comments','likers','profileJournal','profileContinuation','qualityInputs','qualityInput'])expect(patch).not.toHaveProperty(key);
 expect(patch.audience.people).toHaveLength(523);expect(patch.campaign.people).toHaveLength(523);expect(JSON.stringify(cp)).toBe(before);
});
