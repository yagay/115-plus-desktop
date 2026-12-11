import { invoke } from '@tauri-apps/api/core';
type DiagnosticEvent='api_error'|'api_rate_limit'|'player_source_error'|'player_network_error';
/** No URLs, filenames, credentials or arbitrary error messages. */
export function recordDiagnostic(event:DiagnosticEvent,code?:number){
  void invoke('diagnostic_record',{event,code:typeof code==='number'&&Number.isFinite(code)?Math.trunc(code):null}).catch(()=>{});
}
