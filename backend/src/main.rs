mod db;
mod knowledge;
mod models;
mod routes;
mod tuya;
mod weather;

use std::collections::HashMap;
use std::env;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::time::Duration;

use axum::Router;
use tower_http::cors::{Any, CorsLayer};
use tower_http::services::ServeDir;
use tower_http::trace::TraceLayer;
use tracing::{info, warn};

use crate::db::Database;
use crate::routes::{api_router, AppState};
use crate::tuya::TuyaClient;
use crate::weather::WeatherService;

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();

    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "plantafari_backend=info,tower_http=info".into()),
        )
        .init();

    let bind_addr = env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string());
    let db_path = env::var("DATABASE_PATH").unwrap_or_else(|_| "./data/plantafari.db".to_string());
    let uploads_dir = PathBuf::from(env::var("UPLOADS_DIR").unwrap_or_else(|_| "./data/uploads".to_string()));
    let _ = std::fs::create_dir_all(&uploads_dir);

    let db = Database::open(&db_path).expect("Failed to open SQLite database");
    let tuya = TuyaClient::new(db.clone());
    let weather = WeatherService::new(db.clone());

    // Lightweight background scheduler for zones with auto_schedule_enabled = true
    let sched_db = db.clone();
    let sched_tuya = tuya.clone();
    tokio::spawn(async move {
        let mut last_state: HashMap<i64, bool> = HashMap::new();
        let mut interval = tokio::time::interval(Duration::from_secs(60));
        loop {
            interval.tick().await;
            if !sched_tuya.resolve_config().is_configured() {
                continue;
            }
            if let Ok(zones) = sched_db.list_zones() {
                for zone in zones {
                    if !zone.auto_schedule_enabled {
                        last_state.remove(&zone.id);
                        continue;
                    }
                    let should_on = zone.photoperiod.should_be_on;
                    let prev = last_state.get(&zone.id).copied();
                    if prev != Some(should_on) {
                        if prev.is_some() {
                            info!(
                                "Auto-schedule: cambiando luz de zona '{}' a {}",
                                zone.name,
                                if should_on { "ON" } else { "OFF" }
                            );
                            if let Err(err) = sched_tuya.control_zone_light(&zone, should_on).await {
                                warn!("Auto-schedule error en zona '{}': {}", zone.name, err);
                            }
                        }
                        last_state.insert(zone.id, should_on);
                    }
                }
            }
        }
    });

    let state = AppState {
        db,
        tuya,
        weather,
        uploads_dir: uploads_dir.clone(),
    };

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = Router::new()
        .nest("/api", api_router(state))
        .nest_service("/api/uploads", ServeDir::new(uploads_dir))
        .layer(cors)
        .layer(TraceLayer::new_for_http());

    let addr: SocketAddr = bind_addr.parse().expect("Invalid BIND_ADDR");
    info!("Plantafari backend escuchando en http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind address");
    axum::serve(listener, app).await.expect("Server error");
}
