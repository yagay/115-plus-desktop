import { invoke } from '@tauri-apps/api/core';
export type DiagnosticEvent="api_error"|"api_rate_limit"|"player_source_error"|"player_network_error"|"filter_apply"|"filter_scan_start"|"filter_page_count"|"filter_cache_hit"|"filter_source_count"|"filter_result_count"|"filter_cancel"|"filter_error"|"directory_load_error"|"filter_official_start"|"filter_official_success"|"filter_official_fallback"|"app_start"|"app_ready"|"app_exit"|"rust_panic"|"frontend_start"|"frontend_ready"|"frontend_boot_error"|"frontend_error"|"frontend_rejection"|"frontend_vue_error"|"api_request"|"api_response"|"api_http_error"|"api_transport_error"|"api_auth_refresh_start"|"api_auth_refresh_ok"|"api_auth_refresh_error"|"download_command"|"download_error"|"upload_command"|"upload_error"|"player_switch"|"player_hls_error"|"player_refresh_error"|"diagnostic_export"|"filter_search_start"|"filter_scan_complete"|"filter_scan_incomplete";
export type DiagnosticOperation='directory'|'search'|'file_detail'|'file_mutation'|'recycle'|'auth'|'account'|'cloud'|'playback'|'upload'|'download'|'other';
type Pending={event:DiagnosticEvent;code:number|null;operation:DiagnosticOperation|null;elapsedMs:number|null};
const pending:Pending[]=[];let active:Promise<void>|null=null;
export function recordDiagnostic(event:DiagnosticEvent,code?:number,operation?:DiagnosticOperation,elapsedMs?:number){
 const item={event,code:typeof code==='number'&&Number.isSafeInteger(Math.trunc(code))?Math.trunc(code):null,operation:operation??null,elapsedMs:typeof elapsedMs==='number'&&Number.isFinite(elapsedMs)?Math.max(0,Math.min(3600000,Math.round(elapsedMs))):null};
 if(pending.length>=256)pending.shift();pending.push(item);void flushDiagnostics();
}
export function flushDiagnostics():Promise<void>{
 if(active)return active;
 active=(async()=>{try{while(pending.length){const item=pending[0]!;await invoke('diagnostic_record',item);if(pending[0]===item)pending.shift();}}catch{/* Retry next time; never log raw errors. */}})().finally(()=>{active=null;});
 return active;
}
export function pendingDiagnosticCount(){return pending.length;}
export function diagnosticOperation(url:unknown):DiagnosticOperation{
 if(typeof url!=='string')return 'other';let p:string;try{p=new URL(url,'https://invalid.local').pathname.toLowerCase();}catch{return 'other';}
 if(p.includes('/ufile/files'))return 'directory';if(p.includes('/ufile/search'))return 'search';if(p.includes('/folder/get_info'))return 'file_detail';
 if(/\/(?:auth|device|token|qrcode)(?:\/|$)/.test(p)||p.includes('/get/status'))return 'auth';
 if(/\/(?:lixian|offline|cloud)(?:\/|$)/.test(p))return 'cloud';
 if(/\/(?:video|movie|history|subtitle)(?:\/|$)/.test(p))return 'playback';
 if(p.includes('/upload'))return 'upload';if(p.includes('/downurl')||p.includes('/download'))return 'download';if(p.includes('/rb/'))return 'recycle';if(p.includes('/user/info'))return 'account';if(p.includes('/ufile/')||p.includes('/folder/'))return 'file_mutation';return 'other';
}
export function installFrontendDiagnostics(){window.addEventListener('error',()=>recordDiagnostic('frontend_error'));window.addEventListener('unhandledrejection',()=>recordDiagnostic('frontend_rejection'));window.addEventListener('focus',()=>{void flushDiagnostics();});window.setInterval(()=>{void flushDiagnostics();},15000);}
