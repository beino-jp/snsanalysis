// Display aliases only: do not translate unfamiliar categories by guessing.
const aliases:Record<string,string>={
 'dog lover':'犬好き','dog lovers':'犬好き','犬好き':'犬好き',
 'travel':'旅行','traveling':'旅行','travelling':'旅行','旅行好き':'旅行',
 'traveling in kyoto':'京都旅行','travelling in kyoto':'京都旅行',
 'cooking':'料理','photography':'写真','dancing':'ダンス','dance':'ダンス',
 'diving':'ダイビング','scuba diving':'ダイビング','skiing':'スキー','ski':'スキー',
 'hot springs':'温泉','onsen':'温泉','wine tasting':'ワイン','ワインを味わうこと':'ワイン',
 'golf':'ゴルフ','ゴルフ好き':'ゴルフ','soccer':'サッカー','football':'フットボール',
 'seasonal festivals and autumn scenery':'季節の祭り・秋の風景',
};
export function interestLabel(value:string){
 const clean=value.normalize('NFKC').trim().replace(/\s+/g,' ');
 const key=clean.toLowerCase();
 return Object.hasOwn(aliases,key)?aliases[key]:clean;
}
