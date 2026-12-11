//! Opt-in, account-scoped metadata index. No access tokens or download URLs are saved.
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use std::{path::PathBuf, time::{Duration, SystemTime, UNIX_EPOCH}};
use tauri::{AppHandle, Manager};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexItem {
    id: String,
    parent: String,
    name: String,
    folder: bool,
    size: u64,
    sha1: String,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IndexReport {
    files: i64,
    folders: i64,
    bytes: i64,
    duplicate_groups: i64,
    empty_folders: Option<i64>,
    updated_at: i64,
}
fn database_path(app: &AppHandle) -> Result<PathBuf,String> {
    let dir=app.path().app_data_dir().map_err(|e|e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e|e.to_string())?;
    Ok(dir.join("directory-index.sqlite3"))
}
fn connect(path: PathBuf) -> Result<Connection,String> {
    let db=Connection::open(path).map_err(|e|e.to_string())?;
    db.busy_timeout(Duration::from_secs(5)).map_err(|e|e.to_string())?;
    db.execute_batch("PRAGMA journal_mode=WAL;
        CREATE TABLE IF NOT EXISTS directory_snapshot(account TEXT NOT NULL, root TEXT NOT NULL, recursive INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(account,root,recursive));
        CREATE TABLE IF NOT EXISTS directory_item(account TEXT NOT NULL, root TEXT NOT NULL, recursive INTEGER NOT NULL, id TEXT NOT NULL, parent TEXT NOT NULL, name TEXT NOT NULL, folder INTEGER NOT NULL, size INTEGER NOT NULL, sha1 TEXT NOT NULL, PRIMARY KEY(account,root,recursive,id));
        CREATE INDEX IF NOT EXISTS directory_item_sha1 ON directory_item(account,root,recursive,sha1);
        CREATE INDEX IF NOT EXISTS directory_item_parent ON directory_item(account,root,recursive,parent);").map_err(|e|e.to_string())?;
    Ok(db)
}
fn report(db:&Connection,account:&str,root:&str,recursive:bool)->Result<Option<IndexReport>,String>{
    let updated=db.query_row("SELECT updated FROM directory_snapshot WHERE account=?1 AND root=?2 AND recursive=?3",params![account,root,recursive],|r|r.get::<_,i64>(0));
    let updated_at=match updated {Ok(n)=>n,Err(rusqlite::Error::QueryReturnedNoRows)=>return Ok(None),Err(e)=>return Err(e.to_string())};
    let (files,folders,bytes)=db.query_row("SELECT COALESCE(SUM(CASE WHEN folder=0 THEN 1 ELSE 0 END),0),COALESCE(SUM(CASE WHEN folder=1 THEN 1 ELSE 0 END),0),COALESCE(SUM(CASE WHEN folder=0 THEN size ELSE 0 END),0) FROM directory_item WHERE account=?1 AND root=?2 AND recursive=?3",params![account,root,recursive],|r|Ok((r.get::<_,i64>(0)?,r.get::<_,i64>(1)?,r.get::<_,i64>(2)?))).map_err(|e|e.to_string())?;
    let duplicate_groups=db.query_row("SELECT COUNT(*) FROM (SELECT sha1 FROM directory_item WHERE account=?1 AND root=?2 AND recursive=?3 AND folder=0 AND sha1<>'' GROUP BY sha1 HAVING COUNT(*)>1)",params![account,root,recursive],|r|r.get::<_,i64>(0)).map_err(|e|e.to_string())?;
    let empty_folders=if recursive {Some(db.query_row("SELECT COUNT(*) FROM directory_item d WHERE d.account=?1 AND d.root=?2 AND d.recursive=?3 AND d.folder=1 AND NOT EXISTS (SELECT 1 FROM directory_item c WHERE c.account=d.account AND c.root=d.root AND c.recursive=d.recursive AND c.parent=d.id)",params![account,root,recursive],|r|r.get::<_,i64>(0)).map_err(|e|e.to_string())?)} else {None};
    Ok(Some(IndexReport{files,folders,bytes,duplicate_groups,empty_folders,updated_at}))
}
#[tauri::command]
pub async fn directory_index_replace(app:AppHandle,account:String,root:String,recursive:bool,items:Vec<IndexItem>)->Result<IndexReport,String>{
    if account.is_empty() || root.is_empty() || items.len()>250_000 {return Err("索引参数无效或目录过大".into());}
    let path=database_path(&app)?;
    tokio::task::spawn_blocking(move||{
        let mut db=connect(path)?;
        let tx=db.transaction().map_err(|e|e.to_string())?;
        tx.execute("DELETE FROM directory_item WHERE account=?1 AND root=?2 AND recursive=?3",params![account,root,recursive]).map_err(|e|e.to_string())?;
        {
            let mut stmt=tx.prepare("INSERT OR REPLACE INTO directory_item(account,root,recursive,id,parent,name,folder,size,sha1) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)").map_err(|e|e.to_string())?;
            for i in items { stmt.execute(params![account,root,recursive,i.id,i.parent,i.name,i.folder,i.size.min(i64::MAX as u64) as i64,i.sha1.to_lowercase()]).map_err(|e|e.to_string())?; }
        }
        let now=SystemTime::now().duration_since(UNIX_EPOCH).map_err(|e|e.to_string())?.as_secs() as i64;
        tx.execute("INSERT OR REPLACE INTO directory_snapshot(account,root,recursive,updated) VALUES (?1,?2,?3,?4)",params![account,root,recursive,now]).map_err(|e|e.to_string())?;
        tx.commit().map_err(|e|e.to_string())?;
        report(&db,&account,&root,recursive)?.ok_or_else(||"索引报告不可用".to_string())
    }).await.map_err(|e|e.to_string())?
}
#[tauri::command]
pub async fn directory_index_report(app:AppHandle,account:String,root:String,recursive:bool)->Result<Option<IndexReport>,String>{
    let path=database_path(&app)?;
    tokio::task::spawn_blocking(move||report(&connect(path)?,&account,&root,recursive)).await.map_err(|e|e.to_string())?
}
#[tauri::command]
pub async fn directory_index_clear(app:AppHandle,account:String)->Result<(),String>{
    let path=database_path(&app)?;
    tokio::task::spawn_blocking(move||{
        let mut db=connect(path)?;
        let tx=db.transaction().map_err(|e|e.to_string())?;
        tx.execute("DELETE FROM directory_item WHERE account=?1",params![account]).map_err(|e|e.to_string())?;
        tx.execute("DELETE FROM directory_snapshot WHERE account=?1",params![account]).map_err(|e|e.to_string())?;
        tx.commit().map_err(|e|e.to_string())
    }).await.map_err(|e|e.to_string())?
}
