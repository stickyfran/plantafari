use chrono::{DateTime, Local, NaiveTime, Utc};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Zone {
    pub id: i64,
    pub name: String,
    pub width: f64,
    pub height: f64,
    pub light_hours_per_day: f64,
    pub light_on_time: String,
    pub light_off_time: String,
    pub tuya_on_scene_id: Option<String>,
    pub tuya_off_scene_id: Option<String>,
    pub tuya_device_id: Option<String>,
    pub auto_schedule_enabled: bool,
    pub created_at: String,
    #[serde(default)]
    pub elements: Vec<ZoneElement>,
    pub photoperiod: PhotoperiodStatus,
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
    pub light_hours_per_day: Option<f64>,
    pub light_on_time: Option<String>,
    pub light_off_time: Option<String>,
    pub tuya_on_scene_id: Option<String>,
    pub tuya_off_scene_id: Option<String>,
    pub tuya_device_id: Option<String>,
    pub auto_schedule_enabled: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateZoneRequest {
    pub name: Option<String>,
    pub width: Option<f64>,
    pub height: Option<f64>,
    pub light_hours_per_day: Option<f64>,
    pub light_on_time: Option<String>,
    pub light_off_time: Option<String>,
    pub tuya_on_scene_id: Option<String>,
    pub tuya_off_scene_id: Option<String>,
    pub tuya_device_id: Option<String>,
    pub auto_schedule_enabled: Option<bool>,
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
pub struct CooldownInfo {
    /// "ok", "soon", "overdue", "never"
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
    pub notes: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CreateWateringRequest {
    pub watered_at: Option<String>,
    pub amount_ml: Option<f64>,
    pub ph: Option<f64>,
    pub ec: Option<f64>,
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
    pub action: String, // "on" | "off"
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

    // Yellow when <= 20% of cooldown left (or <= 6 hours, whichever is larger, capped at 50% of cooldown)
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
        // Wraps across midnight, e.g. 18:00 -> 12:00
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

use chrono::Timelike;
