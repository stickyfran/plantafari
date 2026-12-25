use chrono::{DateTime, Duration, Local, NaiveTime, Timelike, Utc};
use serde::{Deserialize, Serialize};

use crate::knowledge::{calc_dli, estimate_watering_ml, is_flowering_stage, substrate_ph_range};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Zone {
    pub id: i64,
    pub name: String,
    pub width: f64,
    pub height: f64,
    pub is_outdoor: bool,
    pub light_hours_per_day: f64,
    pub light_on_time: String,
    pub light_off_time: String,
    pub tuya_on_scene_id: Option<String>,
    pub tuya_off_scene_id: Option<String>,
    pub tuya_device_id: Option<String>,
    pub tuya_sensor_device_id: Option<String>,
    pub auto_schedule_enabled: bool,
    pub ppfd: Option<f64>,
    pub light_height_cm: Option<f64>,
    pub dimmer_pct: Option<f64>,
    pub light_watts: f64,
    pub kwh_price: f64,
    pub created_at: String,
    #[serde(default)]
    pub elements: Vec<ZoneElement>,
    pub photoperiod: PhotoperiodStatus,
    pub dli: Option<f64>,
    pub monthly_kwh: f64,
    pub monthly_cost: f64,
    pub latest_climate: Option<ClimateLog>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhotoperiodStatus {
    pub should_be_on: bool,
    pub next_change_time: String,
    pub minutes_until_change: i64,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ZoneElement {
    pub id: i64,
    pub zone_id: i64,
    pub element_type: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub rotation: f64,
    pub label: String,
    pub style_json: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateZoneRequest {
    pub name: String,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub is_outdoor: Option<bool>,
    pub light_hours_per_day: Option<f64>,
    pub light_on_time: Option<String>,
    pub light_off_time: Option<String>,
    pub tuya_on_scene_id: Option<String>,
    pub tuya_off_scene_id: Option<String>,
    pub tuya_device_id: Option<String>,
    pub tuya_sensor_device_id: Option<String>,
    pub auto_schedule_enabled: Option<bool>,
    pub ppfd: Option<f64>,
    pub light_height_cm: Option<f64>,
    pub dimmer_pct: Option<f64>,
    pub light_watts: Option<f64>,
    pub kwh_price: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateZoneRequest {
    pub name: Option<String>,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub is_outdoor: Option<bool>,
    pub light_hours_per_day: Option<f64>,
    pub light_on_time: Option<String>,
    pub light_off_time: Option<String>,
    pub tuya_on_scene_id: Option<String>,
    pub tuya_off_scene_id: Option<String>,
    pub tuya_device_id: Option<String>,
    pub tuya_sensor_device_id: Option<String>,
    pub auto_schedule_enabled: Option<bool>,
    pub ppfd: Option<f64>,
    pub light_height_cm: Option<f64>,
    pub dimmer_pct: Option<f64>,
    pub light_watts: Option<f64>,
    pub kwh_price: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateZoneElementRequest {
    pub element_type: String,
    pub x: f64,
    pub y: f64,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub rotation: Option<f64>,
    pub label: Option<String>,
    pub style_json: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateZoneElementRequest {
    pub element_type: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub rotation: Option<f64>,
    pub label: Option<String>,
    pub style_json: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ClimateLog {
    pub id: i64,
    pub zone_id: i64,
    pub recorded_at: String,
    pub temp_c: f64,
    pub rh_pct: f64,
    pub vpd_kpa: f64,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateClimateLogRequest {
    pub temp_c: f64,
    pub rh_pct: f64,
    pub leaf_offset_c: Option<f64>,
    pub source: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CooldownInfo {
    pub status: String,
    pub cooldown_hours: f64,
    pub last_at: Option<String>,
    pub hours_since: Option<f64>,
    pub hours_remaining: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Plant {
    pub id: i64,
    pub zone_id: i64,
    pub name: String,
    pub strain: String,
    pub breeder: String,
    pub plant_type: String,
    pub x: f64,
    pub y: f64,
    pub size: f64,
    pub stage: String,
    pub stage_started_at: String,
    pub stage_days: i64,
    pub stage_week: i64,
    pub estimated_flower_weeks: i64,
    pub flower_progress_pct: Option<f64>,
    pub estimated_harvest_date: Option<String>,
    pub pot_liters: f64,
    pub pot_type: String,
    pub substrate: String,
    pub suggested_water_ml: i64,
    pub optimal_ph: (f64, f64),
    pub is_mother: bool,
    pub mother_plant_id: Option<i64>,
    pub archived: bool,
    pub cycle_name: String,
    pub watering_cooldown_hours: f64,
    pub feeding_cooldown_hours: f64,
    pub needs_pruning: bool,
    pub pruning_notes: String,
    pub notes: String,
    pub photo_path: Option<String>,
    pub created_at: String,
    pub watering_cooldown: CooldownInfo,
    pub feeding_cooldown: CooldownInfo,
    pub last_watering: Option<WateringLog>,
    pub last_feeding: Option<FeedingLog>,
    pub last_pruning: Option<PruningLog>,
    pub active_pests_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlantDetail {
    #[serde(flatten)]
    pub plant: Plant,
    pub stage_history: Vec<StageHistory>,
    pub watering_logs: Vec<WateringLog>,
    pub feeding_logs: Vec<FeedingLog>,
    pub pruning_logs: Vec<PruningLog>,
    pub pest_logs: Vec<PestLog>,
    pub ipm_logs: Vec<IpmLog>,
    pub transplant_logs: Vec<TransplantLog>,
    pub harvest_logs: Vec<HarvestLog>,
    pub curing_jars: Vec<CuringJar>,
    pub photos: Vec<PlantPhoto>,
    pub clones: Vec<Plant>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePlantRequest {
    pub zone_id: i64,
    pub name: String,
    pub strain: Option<String>,
    pub breeder: Option<String>,
    pub plant_type: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub size: Option<f64>,
    pub stage: Option<String>,
    pub stage_started_at: Option<String>,
    pub estimated_flower_weeks: Option<i64>,
    pub pot_liters: Option<f64>,
    pub pot_type: Option<String>,
    pub substrate: Option<String>,
    pub is_mother: Option<bool>,
    pub mother_plant_id: Option<i64>,
    pub watering_cooldown_hours: Option<f64>,
    pub feeding_cooldown_hours: Option<f64>,
    pub needs_pruning: Option<bool>,
    pub pruning_notes: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdatePlantRequest {
    pub zone_id: Option<i64>,
    pub name: Option<String>,
    pub strain: Option<String>,
    pub breeder: Option<String>,
    pub plant_type: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub size: Option<f64>,
    pub estimated_flower_weeks: Option<i64>,
    pub pot_liters: Option<f64>,
    pub pot_type: Option<String>,
    pub substrate: Option<String>,
    pub is_mother: Option<bool>,
    pub mother_plant_id: Option<i64>,
    pub archived: Option<bool>,
    pub cycle_name: Option<String>,
    pub watering_cooldown_hours: Option<f64>,
    pub feeding_cooldown_hours: Option<f64>,
    pub needs_pruning: Option<bool>,
    pub pruning_notes: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdatePositionRequest {
    pub x: f64,
    pub y: f64,
    pub zone_id: Option<i64>,
    pub size: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StageHistory {
    pub id: i64,
    pub plant_id: i64,
    pub stage: String,
    pub started_at: String,
    pub ended_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChangeStageRequest {
    pub stage: String,
    pub started_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WateringLog {
    pub id: i64,
    pub plant_id: i64,
    pub watered_at: String,
    pub amount_ml: Option<f64>,
    pub ph: Option<f64>,
    pub ec: Option<f64>,
    pub runoff_ph: Option<f64>,
    pub runoff_ec: Option<f64>,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateWateringRequest {
    pub watered_at: Option<String>,
    pub amount_ml: Option<f64>,
    pub ph: Option<f64>,
    pub ec: Option<f64>,
    pub runoff_ph: Option<f64>,
    pub runoff_ec: Option<f64>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedingLog {
    pub id: i64,
    pub plant_id: i64,
    pub fed_at: String,
    pub product_name: String,
    pub dose: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateFeedingRequest {
    pub fed_at: Option<String>,
    pub product_name: String,
    pub dose: Option<String>,
    pub notes: Option<String>,
    pub product_id: Option<i64>,
    pub used_ml: Option<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PruningLog {
    pub id: i64,
    pub plant_id: i64,
    pub pruned_at: String,
    pub prune_type: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePruningRequest {
    pub pruned_at: Option<String>,
    pub prune_type: String,
    pub notes: Option<String>,
    pub clear_needs_pruning: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NeedsPruningRequest {
    pub needs_pruning: bool,
    pub pruning_notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PestLog {
    pub id: i64,
    pub plant_id: i64,
    pub reported_at: String,
    pub pest_type: String,
    pub severity: String,
    pub treatment: String,
    pub status: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreatePestRequest {
    pub reported_at: Option<String>,
    pub pest_type: String,
    pub severity: Option<String>,
    pub treatment: Option<String>,
    pub status: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdatePestRequest {
    pub pest_type: Option<String>,
    pub severity: Option<String>,
    pub treatment: Option<String>,
    pub status: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IpmLog {
    pub id: i64,
    pub plant_id: i64,
    pub applied_at: String,
    pub product_name: String,
    pub method: String,
    pub next_due_at: Option<String>,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateIpmRequest {
    pub product_name: String,
    pub method: Option<String>,
    pub repeat_every_days: Option<i64>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TransplantLog {
    pub id: i64,
    pub plant_id: i64,
    pub transplanted_at: String,
    pub from_pot_liters: f64,
    pub to_pot_liters: f64,
    pub pot_type: String,
    pub substrate: String,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateTransplantRequest {
    pub to_pot_liters: f64,
    pub pot_type: Option<String>,
    pub substrate: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HarvestLog {
    pub id: i64,
    pub plant_id: i64,
    pub harvested_at: String,
    pub wet_weight_g: Option<f64>,
    pub dry_weight_g: Option<f64>,
    pub trim_weight_g: Option<f64>,
    pub trichomes_clear_pct: Option<f64>,
    pub trichomes_cloudy_pct: Option<f64>,
    pub trichomes_amber_pct: Option<f64>,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateHarvestRequest {
    pub wet_weight_g: Option<f64>,
    pub dry_weight_g: Option<f64>,
    pub trim_weight_g: Option<f64>,
    pub trichomes_clear_pct: Option<f64>,
    pub trichomes_cloudy_pct: Option<f64>,
    pub trichomes_amber_pct: Option<f64>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CuringJar {
    pub id: i64,
    pub plant_id: i64,
    pub label: String,
    pub started_at: String,
    pub weight_g: Option<f64>,
    pub internal_rh: Option<f64>,
    pub last_burped_at: Option<String>,
    pub burp_interval_hours: f64,
    pub needs_burp: bool,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateCuringJarRequest {
    pub label: String,
    pub weight_g: Option<f64>,
    pub internal_rh: Option<f64>,
    pub burp_interval_hours: Option<f64>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BurpJarRequest {
    pub internal_rh: Option<f64>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlantPhoto {
    pub id: i64,
    pub plant_id: i64,
    pub taken_at: String,
    pub stage: String,
    pub stage_week: i64,
    pub photo_path: String,
    pub caption: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Product {
    pub id: i64,
    pub brand: String,
    pub name: String,
    pub category: String,
    pub origin: String,
    pub method: String,
    pub allowed_in_flower: bool,
    pub dose_vege_ml_l: f64,
    pub dose_flora_ml_l: f64,
    pub stock_ml: f64,
    pub low_stock_ml: f64,
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateProductRequest {
    pub brand: String,
    pub name: String,
    pub category: String,
    pub origin: Option<String>,
    pub method: Option<String>,
    pub allowed_in_flower: Option<bool>,
    pub dose_vege_ml_l: Option<f64>,
    pub dose_flora_ml_l: Option<f64>,
    pub stock_ml: Option<f64>,
    pub low_stock_ml: Option<f64>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BulkActionRequest {
    pub plant_ids: Vec<i64>,
    pub action: String, // "water" | "feed" | "stage" | "needs_pruning" | "ipm" | "archive"
    pub amount_ml: Option<f64>,
    pub ph: Option<f64>,
    pub ec: Option<f64>,
    pub product_name: Option<String>,
    pub dose: Option<String>,
    pub stage: Option<String>,
    pub needs_pruning: Option<bool>,
    pub method: Option<String>,
    pub repeat_every_days: Option<i64>,
    pub cycle_name: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TodayTask {
    pub kind: String, // "water" | "feed" | "prune" | "pest" | "ipm" | "burp" | "milestone" | "stock"
    pub priority: String, // "high" | "medium" | "low"
    pub plant_id: Option<i64>,
    pub plant_name: Option<String>,
    pub zone_name: Option<String>,
    pub title: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TuyaConfigRecord {
    pub id: i64,
    pub client_id: String,
    pub client_secret: String,
    pub region_url: String,
    pub uid: String,
    pub home_id: String,
    pub cached_access_token: Option<String>,
    pub token_expires_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TuyaStatusResponse {
    pub configured: bool,
    pub source: String,
    pub client_id_masked: Option<String>,
    pub has_secret: bool,
    pub region_url: String,
    pub uid: String,
    pub home_id: String,
    pub token_cached: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateTuyaConfigRequest {
    pub client_id: Option<String>,
    pub client_secret: Option<String>,
    pub region_url: Option<String>,
    pub uid: Option<String>,
    pub home_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ZoneLightsRequest {
    pub action: String,
}

pub fn compute_stage_age(stage_started_at: &str) -> (i64, i64) {
    let now = Utc::now();
    let parsed = DateTime::parse_from_rfc3339(stage_started_at)
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or(now);
    let days = (now - parsed).num_days().max(0);
    let week = (days / 7) + 1;
    (days, week)
}

pub fn compute_flower_progress(
    stage: &str,
    stage_started_at: &str,
    estimated_flower_weeks: i64,
) -> (Option<f64>, Option<String>) {
    if !is_flowering_stage(stage) || estimated_flower_weeks <= 0 {
        return (None, None);
    }
    let now = Utc::now();
    let parsed = DateTime::parse_from_rfc3339(stage_started_at)
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or(now);
    let total_days = (estimated_flower_weeks * 7) as f64;
    let elapsed_days = (now - parsed).num_days().max(0) as f64;
    let pct = ((elapsed_days / total_days) * 100.0).clamp(0.0, 100.0);
    let harvest_dt = parsed + Duration::days(estimated_flower_weeks * 7);
    (Some((pct * 10.0).round() / 10.0), Some(harvest_dt.format("%Y-%m-%d").to_string()))
}

pub fn compute_zone_energy(light_watts: f64, light_hours_per_day: f64, kwh_price: f64) -> (f64, f64) {
    let monthly_kwh = (light_watts.max(0.0) / 1000.0) * light_hours_per_day.max(0.0) * 30.0;
    let monthly_cost = monthly_kwh * kwh_price.max(0.0);
    ((monthly_kwh * 10.0).round() / 10.0, monthly_cost.round())
}

pub fn compute_zone_dli(ppfd: Option<f64>, light_hours_per_day: f64) -> Option<f64> {
    ppfd.map(|p| calc_dli(p, light_hours_per_day))
}

pub fn compute_plant_helpers(p: &mut Plant) {
    p.suggested_water_ml = estimate_watering_ml(p.pot_liters, &p.pot_type, &p.stage);
    p.optimal_ph = substrate_ph_range(&p.substrate);
    let (pct, date) = compute_flower_progress(&p.stage, &p.stage_started_at, p.estimated_flower_weeks);
    p.flower_progress_pct = pct;
    p.estimated_harvest_date = date;
}

pub fn compute_cooldown(last_at: Option<&str>, cooldown_hours: f64) -> CooldownInfo {
    let cooldown = cooldown_hours.max(1.0);
    let Some(ts) = last_at else {
        return CooldownInfo {
            status: "never".to_string(),
            cooldown_hours: cooldown,
            last_at: None,
            hours_since: None,
            hours_remaining: None,
        };
    };

    let now = Utc::now();
    let parsed = DateTime::parse_from_rfc3339(ts)
        .map(|dt| dt.with_timezone(&Utc))
        .unwrap_or(now);
    let mins = (now - parsed).num_minutes() as f64;
    let hours_since = (mins / 60.0).max(0.0);
    let hours_remaining = cooldown - hours_since;

    let soon_threshold = (cooldown * 0.2).max(4.0).min(cooldown * 0.5);
    let status = if hours_remaining <= 0.0 {
        "overdue"
    } else if hours_remaining <= soon_threshold {
        "soon"
    } else {
        "ok"
    };

    CooldownInfo {
        status: status.to_string(),
        cooldown_hours: cooldown,
        last_at: Some(ts.to_string()),
        hours_since: Some((hours_since * 10.0).round() / 10.0),
        hours_remaining: Some((hours_remaining * 10.0).round() / 10.0),
    }
}

pub fn compute_photoperiod(
    light_hours_per_day: f64,
    on_time_str: &str,
    off_time_str: &str,
) -> PhotoperiodStatus {
    let on_t = NaiveTime::parse_from_str(on_time_str, "%H:%M")
        .unwrap_or_else(|_| NaiveTime::from_hms_opt(6, 0, 0).unwrap());
    let off_t = NaiveTime::parse_from_str(off_time_str, "%H:%M")
        .unwrap_or_else(|_| NaiveTime::from_hms_opt(0, 0, 0).unwrap());

    let now = Local::now().time();
    let now_mins = (now.hour() as i64) * 60 + (now.minute() as i64);
    let on_mins = (on_t.hour() as i64) * 60 + (on_t.minute() as i64);
    let off_mins = (off_t.hour() as i64) * 60 + (off_t.minute() as i64);

    if light_hours_per_day >= 24.0 {
        return PhotoperiodStatus {
            should_be_on: true,
            next_change_time: "24/0".to_string(),
            minutes_until_change: 0,
            label: "24/0".to_string(),
        };
    }
    if light_hours_per_day <= 0.0 {
        return PhotoperiodStatus {
            should_be_on: false,
            next_change_time: "0/24".to_string(),
            minutes_until_change: 0,
            label: "0/24".to_string(),
        };
    }

    let should_be_on = if on_mins < off_mins {
        now_mins >= on_mins && now_mins < off_mins
    } else {
        now_mins >= on_mins || now_mins < off_mins
    };

    let (next_mins, next_str) = if should_be_on {
        (off_mins, off_time_str.to_string())
    } else {
        (on_mins, on_time_str.to_string())
    };

    let mut diff = next_mins - now_mins;
    if diff <= 0 {
        diff += 24 * 60;
    }

    let on_h = light_hours_per_day.round() as i64;
    let off_h = (24 - on_h).max(0);

    PhotoperiodStatus {
        should_be_on,
        next_change_time: next_str,
        minutes_until_change: diff,
        label: format!("{}/{}", on_h, off_h),
    }
}
