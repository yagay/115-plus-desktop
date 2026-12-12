use std::{collections::{HashSet,VecDeque},fs::{self,File,OpenOptions},io::{BufRead,BufReader,Write},path::{Path,PathBuf},sync::Mutex,time::{SystemTime,UNIX_EPOCH}};
use serde::{Serialize,Deserialize};
use tauri::{AppHandle,Manager};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
const MAX_FILE:u64=2_000_000;
const MAX_FILES:usize=8;
const MAX_MEMORY:usize=2000;
const MAX_EXPORT:usize=12000;
const EVENTS:&[&str]=&["api_error","api_rate_limit","player_source_error","player_network_error","filter_apply","filter_scan_start","filter_page_count","filter_cache_hit","filter_source_count","filter_result_count","filter_cancel","filter_error","directory_load_error","filter_official_start","filter_official_success","filter_official_fallback","app_start","app_ready","app_exit","rust_panic","frontend_start","frontend_ready","frontend_boot_error","frontend_error","frontend_rejection","frontend_vue_error","api_request","api_response","api_http_error","api_transport_error","api_auth_refresh_start","api_auth_refresh_ok","api_auth_refresh_error","download_command","download_error","upload_command","upload_error","player_switch","player_hls_error","player_refresh_error","diagnostic_export","filter_search_start","filter_scan_complete","filter_scan_incomplete"];
#[derive(Clone,Serialize,Deserialize)]
struct Event{timestamp:u64,session:String,sequence:u64,event:String,code:Option<i64>,#[serde(skip_serializing_if="Option::is_none")]operation:Option<String>,#[serde(skip_serializing_if="Option::is_none")]elapsed_ms:Option<u64>}
struct Journal{dir:Option<PathBuf>,session:String,seq:u64,part:u32,bytes:u64,healthy:bool,memory:VecDeque<Event>}
static JOURNAL:Mutex<Option<Journal>>=Mutex::new(None);
fn now()->u64{SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64}
fn state()->std::sync::MutexGuard<'static,Option<Journal>>{JOURNAL.lock().unwrap_or_else(|e|e.into_inner())}
fn valid_operation(op:&str)->bool{matches!(op,"directory"|"search"|"file_detail"|"file_mutation"|"recycle"|"auth"|"account"|"cloud"|"playback"|"upload"|"download"|"other")}
fn new_journal()->Journal{Journal{dir:None,session:format!("{}-{}",now(),uuid::Uuid::new_v4()),seq:0,part:0,bytes:0,healthy:false,memory:VecDeque::new()}}
fn fallback_dir()->PathBuf{std::env::temp_dir().join("115-plus-desktop-diagnostics")}
fn journals(dir:&Path)->Vec<PathBuf>{
 let mut p:Vec<_>=fs::read_dir(dir).into_iter().flatten().filter_map(Result::ok).filter(|e|e.file_type().map(|t|t.is_file()).unwrap_or(false)).filter(|e|{let n=e.file_name();let s=n.to_string_lossy();s.starts_with("diagnostic-")&&s.ends_with(".jsonl")}).map(|e|e.path()).collect();p.sort();p
}
fn trim(dir:&Path){let files=journals(dir);let count=files.len().saturating_sub(MAX_FILES);for p in files.into_iter().take(count){let _=fs::remove_file(p);}}
impl Journal{
 fn append(&mut self,e:&Event)->std::io::Result<()>{
  let dir=self.dir.as_ref().ok_or_else(||std::io::Error::other("no diagnostic directory"))?;
  let mut bytes=serde_json::to_vec(e).map_err(std::io::Error::other)?;bytes.push(b'\n');
  if self.bytes+bytes.len() as u64>MAX_FILE{self.part+=1;self.bytes=0;}
  let path=dir.join(format!("diagnostic-{}-{:04}.jsonl",self.session,self.part));let new=!path.exists();
  let mut f=OpenOptions::new().create(true).append(true).open(path)?;f.write_all(&bytes)?;f.flush()?;
  if matches!(e.event.as_str(),"rust_panic"|"app_exit"|"frontend_boot_error"){f.sync_data()?;}
  self.bytes+=bytes.len() as u64;if new{trim(dir);}Ok(())
 }
 fn push(&mut self,event:&str,code:Option<i64>,operation:Option<String>,elapsed_ms:Option<u64>){
  self.seq+=1;let e=Event{timestamp:now(),session:self.session.clone(),sequence:self.seq,event:event.into(),code,operation,elapsed_ms};
  self.healthy=self.append(&e).is_ok();if self.memory.len()>=MAX_MEMORY{self.memory.pop_front();}self.memory.push_back(e);
 }
}
pub fn init(app:&AppHandle){
 let preferred=app.path().app_log_dir().ok().map(|p|p.join("diagnostics"));
 let dir=preferred.into_iter().chain(std::iter::once(fallback_dir())).find(|p|fs::create_dir_all(p).is_ok()&&OpenOptions::new().create(true).append(true).open(p.join(".write-test")).is_ok());
 let mut g=state();let j=g.get_or_insert_with(new_journal);j.dir=dir;
 if let Some(d)=&j.dir{let _=fs::remove_file(d.join(".write-test"));trim(d);}
 j.push("app_start",None,None,None);
}
pub fn record(event:&str,code:Option<i64>){if EVENTS.contains(&event){state().get_or_insert_with(new_journal).push(event,code,None,None);}}
pub fn install_panic_hook(){
 let old=std::panic::take_hook();
 std::panic::set_hook(Box::new(move |info|{
  if let Ok(mut g)=JOURNAL.try_lock(){let j=g.get_or_insert_with(new_journal);if j.dir.is_none(){let p=fallback_dir();if fs::create_dir_all(&p).is_ok(){j.dir=Some(p);}}j.push("rust_panic",info.location().map(|l|i64::from(l.line())),None,None);}
  old(info);
 }));
}
#[tauri::command]
pub fn diagnostic_record(event:String,code:Option<i64>,operation:Option<String>,elapsed_ms:Option<u64>)->Result<(),String>{
 if !EVENTS.contains(&event.as_str()){return Err("Unknown diagnostic event".into());}
 state().get_or_insert_with(new_journal).push(&event,code,operation.filter(|o|valid_operation(o)),elapsed_ms.map(|v|v.min(3600000)));Ok(())
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct Status{directory:Option<String>,persistent:bool,session_events:usize,retained_files:usize}
#[tauri::command]
pub fn diagnostic_status()->Status{let g=state();let j=g.as_ref();Status{directory:j.and_then(|j|j.dir.as_ref()).map(|p|p.to_string_lossy().into_owned()),persistent:j.is_some_and(|j|j.healthy),session_events:j.map_or(0,|j|j.memory.len()),retained_files:j.and_then(|j|j.dir.as_ref()).map_or(0,|p|journals(p).len())}}
fn report(app:&AppHandle,previous:bool)->Result<String,String>{
 let (dir,current,healthy,memory)={let mut g=state();let j=g.get_or_insert_with(new_journal);(j.dir.clone(),j.session.clone(),j.healthy,j.memory.iter().cloned().collect::<Vec<_>>())};
 let mut files=dir.as_deref().map(journals).unwrap_or_default();let fallback=fallback_dir();if dir.as_ref()!=Some(&fallback){files.extend(journals(&fallback));}files.sort();files.dedup();
 let mut entries=VecDeque::new();let mut seen=HashSet::new();
 for path in files.iter().rev().take(MAX_FILES*2).rev(){if let Ok(f)=File::open(path){for line in BufReader::new(f).lines().map_while(Result::ok){if let Ok(e)=serde_json::from_str::<Event>(&line){if EVENTS.contains(&e.event.as_str())&&e.operation.as_deref().is_none_or(valid_operation)&&(previous||e.session==current)&&seen.insert((e.session.clone(),e.sequence)){if entries.len()>=MAX_EXPORT{entries.pop_front();}entries.push_back(e);}}}}}
 for e in memory{if seen.insert((e.session.clone(),e.sequence)){if entries.len()>=MAX_EXPORT{entries.pop_front();}entries.push_back(e);}}
 let mut entries:Vec<_>=entries.into_iter().collect();entries.sort_by_key(|e|(e.timestamp,e.sequence));
 serde_json::to_string_pretty(&serde_json::json!({"schema":2,"version":app.package_info().version.to_string(),"platform":std::env::consts::OS,"architecture":std::env::consts::ARCH,"exported_at_ms":now(),"includes_previous_sessions":previous,"persistent_logging":healthy,"event_count":entries.len(),"events":entries,"note":"Sanitized event codes and random local session IDs. No account IDs, filenames, URLs, tokens, cookies or raw messages."})).map_err(|e|e.to_string())
}
#[tauri::command]
pub fn diagnostic_export(app:AppHandle,previous:Option<bool>)->Result<String,String>{report(&app,previous.unwrap_or(true))}
#[tauri::command]
pub async fn diagnostic_save(app:AppHandle,previous:bool)->Result<Option<String>,String>{
 tauri::async_runtime::spawn_blocking(move ||{
  let name=format!("115-plus-diagnostic-{}.json",now());
  let Some(selected)=app.dialog().file().set_title("保存115+诊断日志").set_file_name(name).add_filter("JSON",&["json"]).blocking_save_file() else{return Ok(None)};
  let path=selected.into_path().map_err(|_|"无法访问保存位置".to_string())?;
  let data=report(&app,previous)?;fs::write(&path,data).map_err(|e|format!("写入失败：{}",e.kind()))?;record("diagnostic_export",Some(1));Ok(Some(path.to_string_lossy().into_owned()))
 }).await.map_err(|_|"导出任务失败".to_string())?
}
#[tauri::command]
pub fn diagnostic_open_folder(app:AppHandle,raw:bool)->Result<(),String>{
 let path=if raw{app.path().app_log_dir().map_err(|_|"日志目录不可用".to_string())?}else{state().as_ref().and_then(|j|j.dir.clone()).ok_or_else(||"磁盘日志目录不可用".to_string())?};
 fs::create_dir_all(&path).map_err(|_|"日志目录不可用".to_string())?;app.opener().open_path(path.to_string_lossy().into_owned(),None::<&str>).map_err(|_|"打开日志目录失败".to_string())
}
#[cfg(test)]
mod tests{use super::*;#[test]fn persist_rotate(){let dir=std::env::temp_dir().join(format!("diag-test-{}",uuid::Uuid::new_v4()));fs::create_dir_all(&dir).unwrap();let mut j=new_journal();j.dir=Some(dir.clone());j.push("filter_apply",Some(2),None,None);assert!(j.healthy);let files=journals(&dir);assert_eq!(files.len(),1);let line=fs::read_to_string(&files[0]).unwrap();let e:Event=serde_json::from_str(line.trim()).unwrap();assert_eq!(e.event,"filter_apply");j.bytes=MAX_FILE;j.push("api_error",None,Some("directory".into()),Some(42));assert_eq!(journals(&dir).len(),2);fs::remove_dir_all(dir).unwrap();}#[test]fn allowlist(){assert!(valid_operation("directory"));assert!(!valid_operation("https://example.com/token"));}}
