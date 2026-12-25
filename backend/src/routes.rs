use axum::{
    extract::{Multipart, Path, Query, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::{get, patch, post, put},
    Json, Router,
};
use serde::Deserialize;
use serde_json::json;
use std::path::PathBuf;
use uuid::Uuid;

use crate::db::Database;
use crate::knowledge::{pest_guide, stage_optimal_params, strain_catalog};
use crate::models::*;
use crate::tuya::TuyaClient;
use crate::weather::{WeatherService, WeatherSettings};

#[derive(Clone)]
pub struct AppState {
    pub db: Database,
    pub tuya: TuyaClient,
    pub weather: WeatherService,
    pub uploads_dir: PathBuf,
}

pub struct ApiError(StatusCode, String);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "error": self.1 }))).into_response()
    }
}

impl From<rusqlite::Error> for ApiError {
    fn from(e: rusqlite::Error) -> Self {
        ApiError(StatusCode::INTERNAL_SERVER_ERROR, format!("DB error: {}", e))
    }
}

pub fn api_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health))
        // Today & Knowledge catalogs
        .route("/today", get(get_today))
        .route("/knowledge/stages", get(get_stage_params))
        .route("/knowledge/pests", get(get_pest_guide))
        .route("/knowledge/strains", get(get_strain_catalog))
        // Weather (Open-Meteo + agronomic alerts)
        .route("/weather", get(get_weather))
        .route("/weather/settings", get(get_weather_settings).put(update_weather_settings))
        .route("/weather/search", get(search_weather_city))
        // Products & stock
        .route("/products", get(list_products).post(create_product))
        // Zones & climate
        .route("/zones", get(list_zones).post(create_zone))
        .route("/zones/{id}", get(get_zone).put(update_zone).delete(delete_zone))
        .route("/zones/{id}/elements", post(create_zone_element))
        .route("/zones/{id}/elements/{elem_id}", put(update_zone_element).delete(delete_zone_element))
        .route("/zones/{id}/lights", post(control_zone_lights))
        .route("/zones/{id}/climate", get(list_zone_climate).post(log_zone_climate))
        .route("/zones/{id}/climate/sync-tuya", post(sync_zone_tuya_sensor))
        // Plants & bulk actions
        .route("/plants", get(list_plants).post(create_plant))
        .route("/plants/bulk", post(bulk_plant_action))
        .route("/plants/{id}", get(get_plant_detail).put(update_plant).delete(delete_plant))
        .route("/plants/{id}/position", patch(update_plant_position))
        .route("/plants/{id}/photo", post(upload_plant_photo))
        .route("/plants/{id}/water", post(water_plant))
        .route("/plants/{id}/feed", post(feed_plant))
        .route("/plants/{id}/stage", post(change_plant_stage))
        .route("/plants/{id}/pruning", post(log_pruning))
        .route("/plants/{id}/needs-pruning", patch(set_needs_pruning))
        .route("/plants/{id}/pests", get(list_pests).post(create_pest))
        .route("/plants/{id}/pests/{pest_id}", patch(update_pest))
        .route("/plants/{id}/ipm", post(log_ipm))
        .route("/plants/{id}/transplant", post(log_transplant))
        .route("/plants/{id}/harvest", post(log_harvest))
        .route("/plants/{id}/jars", post(create_curing_jar))
        .route("/jars/{jar_id}/burp", post(burp_curing_jar))
        // Tuya / SmartLife
        .route("/tuya/status", get(tuya_status))
        .route("/tuya/config", put(tuya_update_config))
        .route("/tuya/homes", get(tuya_homes))
        .route("/tuya/scenes", get(tuya_scenes))
        .route("/tuya/scenes/{id}/trigger", post(tuya_trigger_scene))
        .route("/tuya/devices/{device_id}/status", get(tuya_device_status))
        .with_state(state)
}

async fn health() -> impl IntoResponse {
    Json(json!({ "ok": true, "app": "plantafari" }))
}

// ---------------- TODAY & KNOWLEDGE ----------------

async fn get_today(State(st): State<AppState>) -> Result<Json<Vec<TodayTask>>, ApiError> {
    Ok(Json(st.db.build_today_tasks()?))
}

async fn get_stage_params() -> impl IntoResponse {
    Json(stage_optimal_params())
}

async fn get_pest_guide() -> impl IntoResponse {
    Json(pest_guide())
}

async fn get_strain_catalog() -> impl IntoResponse {
    Json(strain_catalog())
}

// ---------------- WEATHER ----------------

#[derive(Deserialize)]
struct WeatherQuery {
    refresh: Option<bool>,
}

async fn get_weather(
    State(st): State<AppState>,
    Query(q): Query<WeatherQuery>,
) -> Result<Json<crate::weather::WeatherSnapshot>, ApiError> {
    st.weather
        .get_weather(q.refresh.unwrap_or(false))
        .await
        .map(Json)
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

async fn get_weather_settings(State(st): State<AppState>) -> Result<Json<WeatherSettings>, ApiError> {
    Ok(Json(st.db.get_weather_settings()?))
}

async fn update_weather_settings(
    State(st): State<AppState>,
    Json(req): Json<WeatherSettings>,
) -> Result<Json<WeatherSettings>, ApiError> {
    Ok(Json(st.db.update_weather_settings(req)?))
}

#[derive(Deserialize)]
struct SearchQuery {
    q: String,
}

async fn search_weather_city(
    State(st): State<AppState>,
    Query(q): Query<SearchQuery>,
) -> Result<Json<Vec<crate::weather::GeoSearchResult>>, ApiError> {
    st.weather
        .search_city(&q.q)
        .await
        .map(Json)
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

// ---------------- PRODUCTS ----------------

async fn list_products(State(st): State<AppState>) -> Result<Json<Vec<Product>>, ApiError> {
    Ok(Json(st.db.list_products()?))
}

async fn create_product(
    State(st): State<AppState>,
    Json(req): Json<CreateProductRequest>,
) -> Result<(StatusCode, Json<Product>), ApiError> {
    let prod = st.db.create_product(req)?;
    Ok((StatusCode::CREATED, Json(prod)))
}

// ---------------- ZONES & CLIMATE ----------------

async fn list_zones(State(st): State<AppState>) -> Result<Json<Vec<Zone>>, ApiError> {
    Ok(Json(st.db.list_zones()?))
}

async fn get_zone(State(st): State<AppState>, Path(id): Path<i64>) -> Result<Json<Zone>, ApiError> {
    let zone = st.db.get_zone(id)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))?;
    Ok(Json(zone))
}

async fn create_zone(
    State(st): State<AppState>,
    Json(req): Json<CreateZoneRequest>,
) -> Result<(StatusCode, Json<Zone>), ApiError> {
    if req.name.trim().is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "El nombre es obligatorio".into()));
    }
    Ok((StatusCode::CREATED, Json(st.db.create_zone(req)?)))
}

async fn update_zone(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<UpdateZoneRequest>,
) -> Result<Json<Zone>, ApiError> {
    let z = st.db.update_zone(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))?;
    Ok(Json(z))
}

async fn delete_zone(State(st): State<AppState>, Path(id): Path<i64>) -> Result<StatusCode, ApiError> {
    if st.db.delete_zone(id)? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))
    }
}

async fn list_zone_climate(
    State(st): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Json<Vec<ClimateLog>>, ApiError> {
    Ok(Json(st.db.list_climate_logs(id, 48)?))
}

async fn log_zone_climate(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateClimateLogRequest>,
) -> Result<(StatusCode, Json<ClimateLog>), ApiError> {
    let log = st.db.log_climate(id, req)?;
    Ok((StatusCode::CREATED, Json(log)))
}

async fn sync_zone_tuya_sensor(
    State(st): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Json<ClimateLog>, ApiError> {
    let zone = st.db.get_zone(id)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))?;
    let dev_id = zone
        .tuya_sensor_device_id
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .ok_or_else(|| ApiError(StatusCode::BAD_REQUEST, "Esta zona no tiene un sensor Tuya configurado".into()))?;
    let (temp_c, rh_pct) = st
        .tuya
        .read_climate_sensor(dev_id)
        .await
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))?;
    let log = st.db.log_climate(
        id,
        CreateClimateLogRequest {
            temp_c,
            rh_pct,
            leaf_offset_c: Some(-1.5),
            source: Some("tuya".into()),
        },
    )?;
    Ok(Json(log))
}

async fn create_zone_element(
    State(st): State<AppState>,
    Path(zone_id): Path<i64>,
    Json(req): Json<CreateZoneElementRequest>,
) -> Result<(StatusCode, Json<ZoneElement>), ApiError> {
    Ok((StatusCode::CREATED, Json(st.db.create_zone_element(zone_id, req)?)))
}

async fn update_zone_element(
    State(st): State<AppState>,
    Path((zone_id, elem_id)): Path<(i64, i64)>,
    Json(req): Json<UpdateZoneElementRequest>,
) -> Result<Json<ZoneElement>, ApiError> {
    let el = st
        .db
        .update_zone_element(zone_id, elem_id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Elemento no encontrado".into()))?;
    Ok(Json(el))
}

async fn delete_zone_element(
    State(st): State<AppState>,
    Path((zone_id, elem_id)): Path<(i64, i64)>,
) -> Result<StatusCode, ApiError> {
    if st.db.delete_zone_element(zone_id, elem_id)? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError(StatusCode::NOT_FOUND, "Elemento no encontrado".into()))
    }
}

// ---------------- PLANTS & BULK ----------------

#[derive(Deserialize)]
struct PlantQuery {
    zone_id: Option<i64>,
    include_archived: Option<bool>,
}

async fn list_plants(
    State(st): State<AppState>,
    Query(q): Query<PlantQuery>,
) -> Result<Json<Vec<Plant>>, ApiError> {
    Ok(Json(st.db.list_plants(q.zone_id, q.include_archived.unwrap_or(false))?))
}

async fn bulk_plant_action(
    State(st): State<AppState>,
    Json(req): Json<BulkActionRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    if req.plant_ids.is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "Seleccioná al menos una planta".into()));
    }
    let mut updated = 0usize;
    for &pid in &req.plant_ids {
        match req.action.as_str() {
            "water" => {
                if st.db.log_watering(pid, CreateWateringRequest {
                    watered_at: None,
                    amount_ml: req.amount_ml,
                    ph: req.ph,
                    ec: req.ec,
                    runoff_ph: None,
                    runoff_ec: None,
                    notes: req.notes.clone(),
                })?.is_some() { updated += 1; }
            }
            "feed" => {
                let prod = req.product_name.clone().unwrap_or_else(|| "Mix".into());
                if st.db.log_feeding(pid, CreateFeedingRequest {
                    fed_at: None,
                    product_name: prod,
                    dose: req.dose.clone(),
                    notes: req.notes.clone(),
                    product_id: None,
                    used_ml: None,
                })?.is_some() { updated += 1; }
            }
            "stage" => {
                let stg = req.stage.clone().unwrap_or_else(|| "floracion".into());
                if st.db.change_stage(pid, ChangeStageRequest { stage: stg, started_at: None })?.is_some() {
                    updated += 1;
                }
            }
            "needs_pruning" => {
                if st.db.set_needs_pruning(pid, NeedsPruningRequest {
                    needs_pruning: req.needs_pruning.unwrap_or(true),
                    pruning_notes: req.notes.clone(),
                })?.is_some() { updated += 1; }
            }
            "ipm" => {
                let prod = req.product_name.clone().unwrap_or_else(|| "Preventivo".into());
                if st.db.log_ipm(pid, CreateIpmRequest {
                    product_name: prod,
                    method: req.method.clone(),
                    repeat_every_days: req.repeat_every_days,
                    notes: req.notes.clone(),
                })?.is_some() { updated += 1; }
            }
            "archive" => {
                if st.db.update_plant(pid, UpdatePlantRequest {
                    zone_id: None, name: None, strain: None, breeder: None, plant_type: None,
                    x: None, y: None, size: None, estimated_flower_weeks: None, pot_liters: None,
                    pot_type: None, substrate: None, is_mother: None, mother_plant_id: None,
                    archived: Some(true), cycle_name: req.cycle_name.clone(),
                    watering_cooldown_hours: None, feeding_cooldown_hours: None,
                    needs_pruning: None, pruning_notes: None, notes: None,
                })?.is_some() { updated += 1; }
            }
            _ => return Err(ApiError(StatusCode::BAD_REQUEST, "Acción en lote no soportada".into())),
        }
    }
    Ok(Json(json!({ "ok": true, "updated": updated })))
}

async fn get_plant_detail(State(st): State<AppState>, Path(id): Path<i64>) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st.db.get_plant_detail(id)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn create_plant(
    State(st): State<AppState>,
    Json(req): Json<CreatePlantRequest>,
) -> Result<(StatusCode, Json<Plant>), ApiError> {
    if req.name.trim().is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "El nombre es obligatorio".into()));
    }
    Ok((StatusCode::CREATED, Json(st.db.create_plant(req)?)))
}

async fn update_plant(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<UpdatePlantRequest>,
) -> Result<Json<Plant>, ApiError> {
    let p = st.db.update_plant(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(p))
}

async fn update_plant_position(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<UpdatePositionRequest>,
) -> Result<Json<Plant>, ApiError> {
    let p = st.db.update_plant_position(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(p))
}

async fn upload_plant_photo(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    mut multipart: Multipart,
) -> Result<Json<Plant>, ApiError> {
    let _ = tokio::fs::create_dir_all(&st.uploads_dir).await;
    let mut caption = String::new();
    let mut saved_url: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError(StatusCode::BAD_REQUEST, format!("Multipart error: {}", e)))?
    {
        if field.name() == Some("caption") {
            caption = field.text().await.unwrap_or_default();
            continue;
        }
        let file_name = field.file_name().unwrap_or("photo.jpg").to_string();
        let ext = file_name
            .rsplit('.')
            .next()
            .filter(|e| e.len() <= 5 && e.chars().all(|c| c.is_ascii_alphanumeric()))
            .unwrap_or("jpg");
        let data = field.bytes().await.map_err(|e| ApiError(StatusCode::BAD_REQUEST, format!("Read error: {}", e)))?;
        if data.is_empty() {
            continue;
        }
        let saved_name = format!("plant_{}_{}.{}", id, Uuid::new_v4(), ext);
        let full_path = st.uploads_dir.join(&saved_name);
        tokio::fs::write(&full_path, &data)
            .await
            .map_err(|e| ApiError(StatusCode::INTERNAL_SERVER_ERROR, format!("Write error: {}", e)))?;
        saved_url = Some(format!("/api/uploads/{}", saved_name));
    }

    let Some(public_url) = saved_url else {
        return Err(ApiError(StatusCode::BAD_REQUEST, "No se recibió ninguna imagen".into()));
    };
    let updated = st
        .db
        .add_plant_photo(id, &public_url, &caption)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(updated))
}

async fn delete_plant(State(st): State<AppState>, Path(id): Path<i64>) -> Result<StatusCode, ApiError> {
    if st.db.delete_plant(id)? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))
    }
}

async fn water_plant(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateWateringRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st.db.log_watering(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn feed_plant(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateFeedingRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    if req.product_name.trim().is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "El producto/mix es obligatorio".into()));
    }
    let detail = st.db.log_feeding(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn change_plant_stage(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<ChangeStageRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st.db.change_stage(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn log_pruning(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreatePruningRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st.db.log_pruning(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn set_needs_pruning(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<NeedsPruningRequest>,
) -> Result<Json<Plant>, ApiError> {
    let plant = st.db.set_needs_pruning(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(plant))
}

async fn list_pests(State(st): State<AppState>, Path(id): Path<i64>) -> Result<Json<Vec<PestLog>>, ApiError> {
    Ok(Json(st.db.list_pests(id)?))
}

async fn create_pest(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreatePestRequest>,
) -> Result<(StatusCode, Json<PlantDetail>), ApiError> {
    let detail = st.db.create_pest(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok((StatusCode::CREATED, Json(detail)))
}

async fn update_pest(
    State(st): State<AppState>,
    Path((id, pest_id)): Path<(i64, i64)>,
    Json(req): Json<UpdatePestRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st.db.update_pest(id, pest_id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Registro de plaga no encontrado".into()))?;
    Ok(Json(detail))
}

async fn log_ipm(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateIpmRequest>,
) -> Result<(StatusCode, Json<PlantDetail>), ApiError> {
    let detail = st.db.log_ipm(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok((StatusCode::CREATED, Json(detail)))
}

async fn log_transplant(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateTransplantRequest>,
) -> Result<(StatusCode, Json<PlantDetail>), ApiError> {
    let detail = st.db.log_transplant(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok((StatusCode::CREATED, Json(detail)))
}

async fn log_harvest(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateHarvestRequest>,
) -> Result<(StatusCode, Json<PlantDetail>), ApiError> {
    let detail = st.db.log_harvest(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok((StatusCode::CREATED, Json(detail)))
}

async fn create_curing_jar(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreateCuringJarRequest>,
) -> Result<(StatusCode, Json<PlantDetail>), ApiError> {
    let detail = st.db.create_curing_jar(id, req)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok((StatusCode::CREATED, Json(detail)))
}

async fn burp_curing_jar(
    State(st): State<AppState>,
    Path(jar_id): Path<i64>,
    Json(req): Json<BurpJarRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    if st.db.burp_curing_jar(jar_id, req)? {
        Ok(Json(json!({ "ok": true })))
    } else {
        Err(ApiError(StatusCode::NOT_FOUND, "Frasco no encontrado".into()))
    }
}

// ---------------- TUYA / SMARTLIFE ----------------

async fn tuya_status(State(st): State<AppState>) -> Json<TuyaStatusResponse> {
    Json(st.tuya.status())
}

async fn tuya_update_config(
    State(st): State<AppState>,
    Json(req): Json<UpdateTuyaConfigRequest>,
) -> Result<Json<TuyaStatusResponse>, ApiError> {
    st.db.upsert_tuya_config(req)?;
    Ok(Json(st.tuya.status()))
}

#[derive(Deserialize)]
struct TuyaQuery {
    uid: Option<String>,
    home_id: Option<String>,
}

async fn tuya_homes(State(st): State<AppState>, Query(q): Query<TuyaQuery>) -> Result<Json<serde_json::Value>, ApiError> {
    st.tuya.get_homes(q.uid.as_deref()).await.map(Json).map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

async fn tuya_scenes(State(st): State<AppState>, Query(q): Query<TuyaQuery>) -> Result<Json<serde_json::Value>, ApiError> {
    st.tuya.get_scenes(q.home_id.as_deref()).await.map(Json).map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

async fn tuya_trigger_scene(
    State(st): State<AppState>,
    Path(scene_id): Path<String>,
    Query(q): Query<TuyaQuery>,
) -> Result<Json<serde_json::Value>, ApiError> {
    st.tuya
        .trigger_scene(&scene_id, q.home_id.as_deref())
        .await
        .map(|v| Json(json!({ "ok": true, "result": v })))
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

async fn tuya_device_status(
    State(st): State<AppState>,
    Path(device_id): Path<String>,
) -> Result<Json<serde_json::Value>, ApiError> {
    st.tuya.get_device_status(&device_id).await.map(Json).map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

async fn control_zone_lights(
    State(st): State<AppState>,
    Path(zone_id): Path<i64>,
    Json(req): Json<ZoneLightsRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let zone = st.db.get_zone(zone_id)?.ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))?;
    let turn_on = req.action.eq_ignore_ascii_case("on");
    let res = st.tuya.control_zone_light(&zone, turn_on).await.map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))?;
    Ok(Json(json!({ "ok": true, "action": if turn_on { "on" } else { "off" }, "result": res })))
}
