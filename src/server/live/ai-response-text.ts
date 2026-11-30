import {publicText} from './profile-text';
// JSON.parse accepts escaped NUL and lone surrogates; PostgreSQL jsonb does not.
// Reject these responses as invalid output rather than altering evidence text.
export function validAiText(value:unknown):boolean{
 if(typeof value==='string')return publicText(value,value.length)===value;
 if(Array.isArray(value))return value.every(validAiText);
 if(value&&typeof value==='object')return Object.entries(value).every(([key,item])=>validAiText(key)&&validAiText(item));
 return true;
}
