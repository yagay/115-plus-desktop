use std::{collections::VecDeque,sync::Mutex,time::{SystemTime,UNIX_EPOCH}};
use serde::Serialize;
use tauri::AppHandle;
#[derive(Clone,Serialize)]
struct Event { timestamp:u64, event:String, code:Option<i64> }
static EVENTS:Mutex<VecDeque<Event>>=Mutex::new(VecDeque::new());
#[tauri::command]
pub fn diagnostic_record(event:String,code:Option<i64>)->Result<(),String>{
    if !["api_error","api_rate_limit","player_source_error","player_network_error","filter_apply","filter_scan_start","filter_page_count","filter_cache_hit","filter_source_count","filter_result_count","filter_cancel","filter_error","directory_load_error","filter_official_start","filter_official_success","filter_official_fallback"].contains(&event.as_str()){return Err("Unknown diagnostic event".into());}
    let timestamp=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e|e.to_string())?.as_secs();
    let mut events=EVENTS.lock().map_err(|e|e.to_string())?;
    if events.len()>=1000{events.pop_front();}
    events.push_back(Event{timestamp,event,code});
    Ok(())
}
#[tauri::command]
pub fn diagnostic_export(app:AppHandle)->Result<String,String>{
    let events=EVENTS.lock().map_err(|e|e.to_string())?;
    serde_json::to_string_pretty(&serde_json::json!({
        "version": app.package_info().version.to_string(),
        "platform":std::env::consts::OS,
        "architecture":std::env::consts::ARCH,
        "events": events.iter().cloned().collect::<Vec<_>>(),
        "note":"Session-only event codes. No account identifiers, filenames, URLs, tokens or cookies."
    })).map_err(|e|e.to_string())
}
