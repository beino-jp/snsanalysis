// Only fixed codes leave the server; never retain provider response bodies.
const messages=new Map([
 ['料金方式または課金上限の最低設定額が変わったため停止','ACTOR_PRICING_CHANGED'],
 ['プロフィールの課金項目が既知の仕様と一致しません','PROFILE_PRICING_CHANGED'],
 ['追加課金項目があるため停止','ACTOR_PRICING_CHANGED'],
 ['取得予定件数の費用が予約枠に収まりません','ACTOR_CAP_TOO_SMALL'],
 ['Actor入力仕様が変わったため停止','ACTOR_INPUT_CHANGED'],
 ['プロフィール出力形式が不正です','PROFILE_OUTPUT_INVALID'],
 ['投稿情報を正常取得できませんでした','POST_OUTPUT_INVALID'],
 ['コメント出力が正常な形式ではありません','COMMENT_FORMAT_INVALID'],
 ['実行状態を確認できません','ACTOR_STATE_UNKNOWN'],
 ['Actorが成功しませんでした','ACTOR_NOT_SUCCEEDED'],
 ['課金方式・実績が予約枠と一致しません','ACTOR_CHARGE_INVALID'],
 ['取得件数が上限を超えたため停止','ACTOR_RECORD_LIMIT'],
 ['停止または外部保存先の削除を確認できません。Apify Consoleで確認してください','ACTOR_CLEANUP_UNCONFIRMED'],
]);
export const probeFailureCodes=new Set([...messages.values(),'PROFILE_PAGINATION_INVALID','PROVIDER_REQUEST_TIMEOUT']);
export function probeFailureReason(error){
 if(!error||typeof error!=='object')return 'UNCLASSIFIED';
 if(messages.has(error.message))return messages.get(error.message);
 if(probeFailureCodes.has(error.message))return error.message;
 if([502,503,504].includes(error.statusCode))return `PROVIDER_HTTP_${error.statusCode}`;
 if(['ECONNABORTED','ETIMEDOUT','ERR_CANCELED'].includes(error.code)||error.name==='TimeoutError')return 'PROVIDER_REQUEST_TIMEOUT';
 return 'UNCLASSIFIED';
}
