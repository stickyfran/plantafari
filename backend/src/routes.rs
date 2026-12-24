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
use crate::models::*;
use crate::tuya::TuyaClient;

#[derive(Clone)]
pub struct AppState {
    pub db: Database,
    pub tuya: TuyaClient,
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
        // Zones
        .route("/zones", get(list_zones).post(create_zone))
        .route("/zones/{id}", get(get_zone).put(update_zone).delete(delete_zone))
        .route("/zones/{id}/elements", post(create_zone_element))
        .route(
            "/zones/{id}/elements/{elem_id}",
            put(update_zone_element).delete(delete_zone_element),
        )
        .route("/zones/{id}/lights", post(control_zone_lights))
        // Plants
        .route("/plants", get(list_plants).post(create_plant))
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

// ---------------- ZONES ----------------

async fn list_zones(State(st): State<AppState>) -> Result<Json<Vec<Zone>>, ApiError> {
    Ok(Json(st.db.list_zones()?))
}

async fn get_zone(State(st): State<AppState>, Path(id): Path<i64>) -> Result<Json<Zone>, ApiError> {
    let zone = st
        .db
        .get_zone(id)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))?;
    Ok(Json(zone))
}

async fn create_zone(
    State(st): State<AppState>,
    Json(req): Json<CreateZoneRequest>,
) -> Result<(StatusCode, Json<Zone>), ApiError> {
    if req.name.trim().is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "El nombre es obligatorio".into()));
    }
    let z = st.db.create_zone(req)?;
    Ok((StatusCode::CREATED, Json(z)))
}

async fn update_zone(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<UpdateZoneRequest>,
) -> Result<Json<Zone>, ApiError> {
    let z = st
        .db
        .update_zone(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))?;
    Ok(Json(z))
}

async fn delete_zone(State(st): State<AppState>, Path(id): Path<i64>) -> Result<StatusCode, ApiError> {
    if st.db.delete_zone(id)? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))
    }
}

async fn create_zone_element(
    State(st): State<AppState>,
    Path(zone_id): Path<i64>,
    Json(req): Json<CreateZoneElementRequest>,
) -> Result<(StatusCode, Json<ZoneElement>), ApiError> {
    let el = st.db.create_zone_element(zone_id, req)?;
    Ok((StatusCode::CREATED, Json(el)))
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

// ---------------- PLANTS ----------------

#[derive(Deserialize)]
struct PlantQuery {
    zone_id: Option<i64>,
}

async fn list_plants(
    State(st): State<AppState>,
    Query(q): Query<PlantQuery>,
) -> Result<Json<Vec<Plant>>, ApiError> {
    Ok(Json(st.db.list_plants(q.zone_id)?))
}

async fn get_plant_detail(
    State(st): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st
        .db
        .get_plant_detail(id)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn create_plant(
    State(st): State<AppState>,
    Json(req): Json<CreatePlantRequest>,
) -> Result<(StatusCode, Json<Plant>), ApiError> {
    if req.name.trim().is_empty() {
        return Err(ApiError(StatusCode::BAD_REQUEST, "El nombre es obligatorio".into()));
    }
    let p = st.db.create_plant(req)?;
    Ok((StatusCode::CREATED, Json(p)))
}

async fn update_plant(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<UpdatePlantRequest>,
) -> Result<Json<Plant>, ApiError> {
    let p = st
        .db
        .update_plant(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(p))
}

async fn update_plant_position(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<UpdatePositionRequest>,
) -> Result<Json<Plant>, ApiError> {
    let p = st
        .db
        .update_plant_position(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(p))
}

async fn upload_plant_photo(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    mut multipart: Multipart,
) -> Result<Json<Plant>, ApiError> {
    let _ = tokio::fs::create_dir_all(&st.uploads_dir).await;
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| ApiError(StatusCode::BAD_REQUEST, format!("Multipart error: {}", e)))?
    {
        let file_name = field.file_name().unwrap_or("photo.jpg").to_string();
        let ext = file_name
            .rsplit('.')
            .next()
            .filter(|e| e.len() <= 5 && e.chars().all(|c| c.is_ascii_alphanumeric()))
            .unwrap_or("jpg");
        let data = field
            .bytes()
            .await
            .map_err(|e| ApiError(StatusCode::BAD_REQUEST, format!("Read error: {}", e)))?;
        if data.is_empty() {
            continue;
        }
        let saved_name = format!("plant_{}_{}.{}", id, Uuid::new_v4(), ext);
        let full_path = st.uploads_dir.join(&saved_name);
        tokio::fs::write(&full_path, &data)
            .await
            .map_err(|e| ApiError(StatusCode::INTERNAL_SERVER_ERROR, format!("Write error: {}", e)))?;
        let public_url = format!("/api/uploads/{}", saved_name);
        let updated = st
            .db
            .set_plant_photo(id, &public_url)?
            .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
        return Ok(Json(updated));
    }
    Err(ApiError(StatusCode::BAD_REQUEST, "No se recibió ninguna imagen".into()))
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
    let detail = st
        .db
        .log_watering(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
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
    let detail = st
        .db
        .log_feeding(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn change_plant_stage(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<ChangeStageRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st
        .db
        .change_stage(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn log_pruning(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreatePruningRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st
        .db
        .log_pruning(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(detail))
}

async fn set_needs_pruning(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<NeedsPruningRequest>,
) -> Result<Json<Plant>, ApiError> {
    let plant = st
        .db
        .set_needs_pruning(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok(Json(plant))
}

async fn list_pests(
    State(st): State<AppState>,
    Path(id): Path<i64>,
) -> Result<Json<Vec<PestLog>>, ApiError> {
    Ok(Json(st.db.list_pests(id)?))
}

async fn create_pest(
    State(st): State<AppState>,
    Path(id): Path<i64>,
    Json(req): Json<CreatePestRequest>,
) -> Result<(StatusCode, Json<PlantDetail>), ApiError> {
    let detail = st
        .db
        .create_pest(id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Planta no encontrada".into()))?;
    Ok((StatusCode::CREATED, Json(detail)))
}

async fn update_pest(
    State(st): State<AppState>,
    Path((id, pest_id)): Path<(i64, i64)>,
    Json(req): Json<UpdatePestRequest>,
) -> Result<Json<PlantDetail>, ApiError> {
    let detail = st
        .db
        .update_pest(id, pest_id, req)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Registro de plaga no encontrado".into()))?;
    Ok(Json(detail))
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

async fn tuya_homes(
    State(st): State<AppState>,
    Query(q): Query<TuyaQuery>,
) -> Result<Json<serde_json::Value>, ApiError> {
    st.tuya
        .get_homes(q.uid.as_deref())
        .await
        .map(Json)
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

async fn tuya_scenes(
    State(st): State<AppState>,
    Query(q): Query<TuyaQuery>,
) -> Result<Json<serde_json::Value>, ApiError> {
    st.tuya
        .get_scenes(q.home_id.as_deref())
        .await
        .map(Json)
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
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
    st.tuya
        .get_device_status(&device_id)
        .await
        .map(Json)
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))
}

async fn control_zone_lights(
    State(st): State<AppState>,
    Path(zone_id): Path<i64>,
    Json(req): Json<ZoneLightsRequest>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let zone = st
        .db
        .get_zone(zone_id)?
        .ok_or_else(|| ApiError(StatusCode::NOT_FOUND, "Zona no encontrada".into()))?;
    let turn_on = req.action.eq_ignore_ascii_case("on");
    let res = st
        .tuya
        .control_zone_light(&zone, turn_on)
        .await
        .map_err(|e| ApiError(StatusCode::BAD_GATEWAY, e))?;
    Ok(Json(json!({ "ok": true, "action": if turn_on { "on" } else { "off" }, "result": res })))
}
