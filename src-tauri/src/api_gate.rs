//! Shared API admission gate across all webviews. Do not pass credentials here.
use std::time::Duration;
use tokio::{sync::Mutex, time::Instant};

static LAST_REQUEST: Mutex<Option<Instant>> = Mutex::const_new(None);

#[tauri::command]
pub async fn api_acquire(rate: f64) -> Result<(), String> {
    if !rate.is_finite() || rate <= 0.0 { return Ok(()); }
    let interval = Duration::from_secs_f64(1.0 / rate.clamp(0.1, 100.0));
    let mut last = LAST_REQUEST.lock().await;
    if let Some(previous) = *last {
        let next = previous + interval;
        if next > Instant::now() { tokio::time::sleep_until(next).await; }
    }
    *last = Some(Instant::now());
    Ok(())
}
