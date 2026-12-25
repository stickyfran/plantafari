use chrono::{DateTime, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

use crate::db::Database;
use crate::knowledge::{calc_vpd_kpa, is_flowering_stage};
use crate::models::{Plant, Zone};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeatherSettings {
    pub city_name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub timezone: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HourlyForecastPoint {
    pub time: String,
    pub temp_c: f64,
    pub rh_pct: f64,
    pub precip_prob: f64,
    pub precip_mm: f64,
    pub wind_kmh: f64,
    pub vpd_kpa: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeatherAlert {
    pub severity: String, // "info" | "warn" | "danger"
    pub category: String, // "hongos" | "calor" | "lluvia" | "viento" | "frio" | "riego"
    pub title: String,
    pub advice: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WeatherSnapshot {
    pub city_name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub fetched_at: String,
    pub current_temp_c: f64,
    pub current_rh_pct: f64,
    pub current_wind_kmh: f64,
    pub current_precip_mm: f64,
    pub current_weather_code: i64,
    pub current_description: String,
    pub current_vpd_kpa: f64,
    pub max_temp_24h: f64,
    pub min_temp_24h: f64,
    pub max_rh_24h: f64,
    pub max_precip_prob_24h: f64,
    pub total_precip_24h_mm: f64,
    pub max_wind_24h_kmh: f64,
    pub next_24h: Vec<HourlyForecastPoint>,
    pub alerts: Vec<WeatherAlert>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeoSearchResult {
    pub name: String,
    pub admin1: String,
    pub country: String,
    pub latitude: f64,
    pub longitude: f64,
    pub timezone: String,
}

#[derive(Clone)]
pub struct WeatherService {
    http: Client,
    db: Database,
}

impl WeatherService {
    pub fn new(db: Database) -> Self {
        let http = Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .expect("Failed to build weather HTTP client");
        Self { http, db }
    }

    pub async fn search_city(&self, query: &str) -> Result<Vec<GeoSearchResult>, String> {
        let q = query.trim();
        if q.len() < 2 {
            return Ok(Vec::new());
        }
        let url = format!(
            "https://geocoding-api.open-meteo.com/v1/search?name={}&count=6&language=es&format=json",
            urlencoding_simple(q)
        );
        let resp = self
            .http
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Error consultando geocoding: {}", e))?;
        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("JSON inválido en geocoding: {}", e))?;

        let mut out = Vec::new();
        if let Some(arr) = json.get("results").and_then(|v| v.as_array()) {
            for item in arr {
                out.push(GeoSearchResult {
                    name: item.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    admin1: item.get("admin1").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    country: item.get("country").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                    latitude: item.get("latitude").and_then(|v| v.as_f64()).unwrap_or(0.0),
                    longitude: item.get("longitude").and_then(|v| v.as_f64()).unwrap_or(0.0),
                    timezone: item
                        .get("timezone")
                        .and_then(|v| v.as_str())
                        .unwrap_or("America/Argentina/Buenos_Aires")
                        .to_string(),
                });
            }
        }
        Ok(out)
    }

    pub async fn get_weather(&self, force_refresh: bool) -> Result<WeatherSnapshot, String> {
        let settings = self.db.get_weather_settings().map_err(|e| e.to_string())?;
        let zones = self.db.list_zones().unwrap_or_default();
        let plants = self.db.list_plants(None, false).unwrap_or_default();

        if !force_refresh {
            if let Ok(Some((cached_json, fetched_at))) = self.db.get_weather_cache() {
                if let Ok(dt) = DateTime::parse_from_rfc3339(&fetched_at) {
                    let age_mins = (Utc::now() - dt.with_timezone(&Utc)).num_minutes();
                    if age_mins < 30 {
                        if let Ok(mut snap) = serde_json::from_str::<WeatherSnapshot>(&cached_json) {
                            // Always recompute alerts dynamically against current plants/zones
                            snap.alerts = build_agronomic_alerts(&snap, &zones, &plants);
                            return Ok(snap);
                        }
                    }
                }
            }
        }

        let url = format!(
            "https://api.open-meteo.com/v1/forecast?latitude={}&longitude={}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m&forecast_days=2&timezone=auto",
            settings.latitude, settings.longitude
        );

        let resp = self
            .http
            .get(&url)
            .send()
            .await
            .map_err(|e| format!("Error consultando Open-Meteo: {}", e))?;

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("Error leyendo respuesta Open-Meteo: {}", e))?;

        let cur = json.get("current").ok_or("Sin datos 'current' en Open-Meteo")?;
        let current_temp_c = cur.get("temperature_2m").and_then(|v| v.as_f64()).unwrap_or(22.0);
        let current_rh_pct = cur.get("relative_humidity_2m").and_then(|v| v.as_f64()).unwrap_or(60.0);
        let current_wind_kmh = cur.get("wind_speed_10m").and_then(|v| v.as_f64()).unwrap_or(10.0);
        let current_precip_mm = cur.get("precipitation").and_then(|v| v.as_f64()).unwrap_or(0.0);
        let current_weather_code = cur.get("weather_code").and_then(|v| v.as_i64()).unwrap_or(0);
        let current_vpd_kpa = calc_vpd_kpa(current_temp_c, current_rh_pct, -1.0);

        let mut next_24h = Vec::new();
        if let Some(hourly) = json.get("hourly") {
            let times = hourly.get("time").and_then(|v| v.as_array());
            let temps = hourly.get("temperature_2m").and_then(|v| v.as_array());
            let rhs = hourly.get("relative_humidity_2m").and_then(|v| v.as_array());
            let pprobs = hourly.get("precipitation_probability").and_then(|v| v.as_array());
            let precips = hourly.get("precipitation").and_then(|v| v.as_array());
            let winds = hourly.get("wind_speed_10m").and_then(|v| v.as_array());

            if let (Some(times), Some(temps), Some(rhs)) = (times, temps, rhs) {
                let len = times.len().min(24);
                for i in 0..len {
                    let t = temps.get(i).and_then(|v| v.as_f64()).unwrap_or(current_temp_c);
                    let h = rhs.get(i).and_then(|v| v.as_f64()).unwrap_or(current_rh_pct);
                    let pp = pprobs.and_then(|a| a.get(i)).and_then(|v| v.as_f64()).unwrap_or(0.0);
                    let pr = precips.and_then(|a| a.get(i)).and_then(|v| v.as_f64()).unwrap_or(0.0);
                    let w = winds.and_then(|a| a.get(i)).and_then(|v| v.as_f64()).unwrap_or(0.0);
                    next_24h.push(HourlyForecastPoint {
                        time: times[i].as_str().unwrap_or("").to_string(),
                        temp_c: t,
                        rh_pct: h,
                        precip_prob: pp,
                        precip_mm: pr,
                        wind_kmh: w,
                        vpd_kpa: calc_vpd_kpa(t, h, -1.0),
                    });
                }
            }
        }

        let max_temp_24h = next_24h.iter().map(|p| p.temp_c).fold(current_temp_c, f64::max);
        let min_temp_24h = next_24h.iter().map(|p| p.temp_c).fold(current_temp_c, f64::min);
        let max_rh_24h = next_24h.iter().map(|p| p.rh_pct).fold(current_rh_pct, f64::max);
        let max_precip_prob_24h = next_24h.iter().map(|p| p.precip_prob).fold(0.0, f64::max);
        let total_precip_24h_mm: f64 = next_24h.iter().map(|p| p.precip_mm).sum();
        let max_wind_24h_kmh = next_24h.iter().map(|p| p.wind_kmh).fold(current_wind_kmh, f64::max);

        let now_str = Utc::now().to_rfc3339();
        let mut snap = WeatherSnapshot {
            city_name: settings.city_name,
            latitude: settings.latitude,
            longitude: settings.longitude,
            fetched_at: now_str.clone(),
            current_temp_c,
            current_rh_pct,
            current_wind_kmh,
            current_precip_mm,
            current_weather_code,
            current_description: wmo_code_es(current_weather_code).to_string(),
            current_vpd_kpa,
            max_temp_24h: (max_temp_24h * 10.0).round() / 10.0,
            min_temp_24h: (min_temp_24h * 10.0).round() / 10.0,
            max_rh_24h: max_rh_24h.round(),
            max_precip_prob_24h: max_precip_prob_24h.round(),
            total_precip_24h_mm: (total_precip_24h_mm * 10.0).round() / 10.0,
            max_wind_24h_kmh: max_wind_24h_kmh.round(),
            next_24h,
            alerts: Vec::new(),
        };

        if let Ok(serialized) = serde_json::to_string(&snap) {
            let _ = self.db.save_weather_cache(&serialized, &now_str);
        }

        snap.alerts = build_agronomic_alerts(&snap, &zones, &plants);
        Ok(snap)
    }
}

pub fn build_agronomic_alerts(
    snap: &WeatherSnapshot,
    zones: &[Zone],
    plants: &[Plant],
) -> Vec<WeatherAlert> {
    let mut alerts = Vec::new();
    let has_flowering = plants.iter().any(|p| is_flowering_stage(&p.stage));
    let has_drying = plants.iter().any(|p| p.stage == "secado");
    let has_outdoor = zones.iter().any(|z| z.is_outdoor);

    // 1. High humidity / mold risk (especially Buenos Aires humidity!)
    if snap.max_rh_24h >= 78.0 || snap.current_rh_pct >= 78.0 {
        let sev = if has_flowering || has_drying { "danger" } else { "warn" };
        alerts.push(WeatherAlert {
            severity: sev.to_string(),
            category: "hongos".to_string(),
            title: format!("Humedad alta ({:.0}% máx en 24h) — Riesgo de hongos", snap.max_rh_24h),
            advice: if has_flowering || has_drying {
                "Tenés plantas en floración o secado: reforzá extracción/ventilación, evitá riegos nocturnos y revisá cogollos densos por botrytis u oídio.".to_string()
            } else {
                "El aire exterior está muy húmedo; el sustrato va a tardar más en secar. Verificá peso de maceta antes de regar.".to_string()
            },
        });
    }

    // 2. Heat stress / high VPD prediction
    if snap.max_temp_24h >= 30.0 {
        let sev = if snap.max_temp_24h >= 33.0 { "danger" } else { "warn" };
        alerts.push(WeatherAlert {
            severity: sev.to_string(),
            category: "calor".to_string(),
            title: format!("Pico de calor previsto ({:.1}°C)", snap.max_temp_24h),
            advice: "En indoor conviene encender las luces de noche o bajar 10-15% el dimmer LED. El sustrato secará más rápido: revisá riego antes de lo habitual.".to_string(),
        });
    }

    // 3. Rain / storm forecast
    if snap.max_precip_prob_24h >= 55.0 || snap.total_precip_24h_mm >= 3.0 {
        alerts.push(WeatherAlert {
            severity: if has_outdoor && has_flowering { "danger" } else { "warn" }.to_string(),
            category: "lluvia".to_string(),
            title: format!(
                "Lluvia probable ({:.0}% · {:.1} mm en 24h)",
                snap.max_precip_prob_24h, snap.total_precip_24h_mm
            ),
            advice: if has_outdoor {
                "Tenés espacios exteriores: resguardá plantas en flora de la lluvia, no apliques foliares hoy y controlá drenaje.".to_string()
            } else {
                "La lluvia sube la humedad ambiente del indoor; monitoreá VPD y ventilación.".to_string()
            },
        });
    }

    // 4. Strong wind
    if snap.max_wind_24h_kmh >= 35.0 {
        alerts.push(WeatherAlert {
            severity: if has_outdoor { "danger" } else { "info" }.to_string(),
            category: "viento".to_string(),
            title: format!("Ráfagas de viento ({:.0} km/h)", snap.max_wind_24h_kmh),
            advice: "Si tenés macetas en patio o balcón, asegurá tutores y ramas pesadas para evitar quiebres.".to_string(),
        });
    }

    // 5. Cold night
    if snap.min_temp_24h <= 11.0 {
        alerts.push(WeatherAlert {
            severity: "warn".to_string(),
            category: "frio".to_string(),
            title: format!("Noche fría prevista ({:.1}°C mín)", snap.min_temp_24h),
            advice: "Temperaturas bajas ralentizan metabolismo y absorción de fósforo. Evitá regar con agua fría al anochecer.".to_string(),
        });
    }

    // 6. Dry / fast evaporation note
    if snap.current_vpd_kpa >= 1.65 && snap.max_temp_24h >= 26.0 {
        alerts.push(WeatherAlert {
            severity: "info".to_string(),
            category: "riego".to_string(),
            title: format!("Ambiente seco (VPD {:.2} kPa)", snap.current_vpd_kpa),
            advice: "Alta demanda evaporativa: las macetas geotextiles/chicas pueden pedir riego antes de que venza el cooldown.".to_string(),
        });
    }

    alerts
}

fn wmo_code_es(code: i64) -> &'static str {
    match code {
        0 => "Despejado",
        1 | 2 => "Parcialmente nublado",
        3 => "Nublado",
        45 | 48 => "Niebla",
        51 | 53 | 55 => "Llovizna",
        61 | 63 | 65 => "Lluvia",
        71 | 73 | 75 => "Nieve",
        80 | 81 | 82 => "Chaparrones",
        95 | 96 | 99 => "Tormenta eléctrica",
        _ => "Variable",
    }
}

fn urlencoding_simple(input: &str) -> String {
    let mut out = String::new();
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}
