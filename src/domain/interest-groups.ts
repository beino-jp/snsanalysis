import {interestLabel} from './interest-label';
import type {AudiencePerson} from './audience';
const categories:Record<string,string>={
 'スキー':'スポーツ・運動','ダイビング':'スポーツ・運動','ダンス':'スポーツ・運動','フットボール':'スポーツ・運動','サッカー':'スポーツ・運動','ゴルフ':'スポーツ・運動',
 '旅行':'旅行・お出かけ','京都旅行':'旅行・お出かけ','温泉':'旅行・お出かけ','季節の祭り・秋の風景':'旅行・お出かけ',
 '料理':'食・料理','ワイン':'食・料理','犬好き':'ペット','写真':'写真・創作',
};
export type InterestGroup={label:string;count:number;interests:{label:string;count:number}[]};
// Count people, not tags. Two travel tags from one person contribute one person to travel.
export function groupInterests(people:Pick<AudiencePerson,'interests'>[]):InterestGroup[]{
 const groups=new Map<string,{people:number;tags:Map<string,number>}>();
 for(const person of people){
  const visited=new Set<string>();
  for(const label of new Set(person.interests.map(f=>interestLabel(f.value)))){
   const category=Object.hasOwn(categories,label)?categories[label]:'その他の関心';
   let group=groups.get(category);if(!group){group={people:0,tags:new Map()};groups.set(category,group);}
   if(!visited.has(category)){group.people++;visited.add(category);}
   group.tags.set(label,(group.tags.get(label)??0)+1);
  }
 }
 return [...groups].map(([label,group])=>({label,count:group.people,interests:[...group.tags].map(([label,count])=>({label,count})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'ja'))})).sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'ja'));
}
