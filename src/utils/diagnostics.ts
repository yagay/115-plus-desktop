import { invoke } from '@tauri-apps/api/core';
type DiagnosticEvent='api_error'|'api_rate_limit'|'player_source_error'|'player_network_error'|'filter_apply'|'filter_scan_start'|'filter_page_count'|'filter_cache_hit'|'filter_source_count'|'filter_result_count'|'filter_cancel'|'filter_error'|'directory_load_error'|'filter_official_start'|'filter_official_success'|'filter_official_fallback';
/** No URLs, filenames, credentials or arbitrary error messages. */
export function recordDiagnostic(event:DiagnosticEvent,code?:number){
  void invoke('diagnostic_record',{event,code:typeof code==='number'&&Number.isFinite(code)?Math.trunc(code):null}).catch(()=>{});
}
