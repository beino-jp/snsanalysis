import {expect,it} from 'vitest';
import {engagementIdentity,mergeEngagements} from '../src/domain/engagements';
import {groupInterests} from '../src/domain/interest-groups';
import {liveView} from '../src/server/live/view';
const f=(value:string)=>({value,confidence:0.8,reason:'fixture-only',evidence:['fixture-only']});
it('groups interests by person without adding several tags as several people',()=>{
 const groups=groupInterests([{interests:[f('travel'),f('京都旅行'),f('旅行'),f('cooking')]},{interests:[f('onsen'),f('skiing')]}]);
 expect(groups.find(group=>group.label==='旅行・お出かけ')).toMatchObject({count:2,interests:[{label:'温泉',count:1},{label:'京都旅行',count:1},{label:'旅行',count:1}]});
 expect(groups.find(group=>group.label==='スポーツ・運動')?.count).toBe(1);
 expect(groupInterests([{interests:[f('__proto__')]}])[0].label).toBe('その他の関心');
});
it('merges case aliases and renamed accounts by stable IDs while excluding the owner from both cohorts',()=>{
 const comments=[engagementIdentity('OWNER','1'),engagementIdentity('OldName','2'),engagementIdentity('oldname'),engagementIdentity('Commenter','3')];
 const likes=[engagementIdentity('Owner','1'),engagementIdentity('NewName','2'),engagementIdentity('Liker','4'),engagementIdentity(null,'5')];
 expect(mergeEngagements(comments,likes,'owner','1')).toEqual({names:['newname','commenter','liker'],comments:['newname','commenter'],likes:['newname','liker'],both:['newname'],unidentifiedLikers:1});
 expect(()=>mergeEngagements([engagementIdentity('same','1')],[engagementIdentity('same','2')],'owner')).toThrow('ENGAGEMENT_IDENTITY_CONFLICT');
});
it('exposes per-source aggregates and categories without identities or quotes, and leaves old reports marked as comments-only',()=>{
 const unknown={value:'不明',confidence:0,reason:'private-reason',evidence:[]};
 const person=(username:string,interests:string[])=>({username,status:'analyzed',gender:unknown,age:unknown,description:'private-description',interests:interests.map(f)});
 const row={actual_yen:20,report:{scopeMode:'comments_and_likes',likerRecords:2,unidentifiedLikers:0,likersStatus:'received',engagements:{comments:['both','comment'],likes:['both','like']},audience:{people:[person('both',['travel','京都旅行']),person('comment',['skiing']),person('like',['cooking'])]}}};
 const view=liveView(row),r=view.report!;
 expect(r.engagement).toMatchObject({identifiedLikers:2,commentPeople:2,bothPeople:1});expect(r.analyzedPeople).toBe(3);
 expect(r.interestGroups?.find(group=>group.label==='旅行・お出かけ')?.count).toBe(1);
 expect(r.cohorts?.likes.analyzedPeople).toBe(2);expect(r.cohorts?.comments.interests).not.toContainEqual({label:'料理',count:1});
 for(const value of ['private-reason','private-description','fixture-only','"username"','"engagements"'])expect(JSON.stringify(view)).not.toContain(value);
 expect(liveView({report:{audience:row.report.audience}}).report?.engagement).toBeUndefined();
});
