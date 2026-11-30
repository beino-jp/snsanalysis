import {countTokens} from 'gpt-tokenizer/encoding/o200k_base';
// gpt-4.1-mini uses o200k_base. Include the serialized schema and a generous
// framing margin. Encoding happens locally and never transmits content.
export function promptTokenCeiling(payload:unknown){
 return countTokens(JSON.stringify(payload),{allowedSpecial:new Set(),disallowedSpecial:new Set()})+1000;
}
