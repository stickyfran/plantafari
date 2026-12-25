use std::env;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use hmac::{Hmac, Mac};
use reqwest::Client;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::db::Database;
use crate::models::{TuyaStatusResponse, Zone};

type HmacSha256 = Hmac<Sha256>;

const SAFETY_MARGIN_MS: i64 = 900_000; // 15 minutes

#[derive(Debug, Clone)]
pub struct ResolvedTuyaConfig {
    pub client_id: String,
    pub client_secret: String,
    pub region_url: String,
    pub uid: String,
    pub home_id: String,
    pub cached_access_token: Option<String>,
    pub token_expires_at: Option<i64>,
    pub source: String,
}

impl ResolvedTuyaConfig {
    pub fn is_configured(&self) -> bool {
        !self.client_id.trim().is_empty() && !self.client_secret.trim().is_empty()
    }
}

#[derive(Clone)]
pub struct TuyaClient {
    http: Client,
    db: Database,
}

impl TuyaClient {
    pub fn new(db: Database) -> Self {
        let http = Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .expect("Failed to build HTTP client");
        Self { http, db }
    }

    pub fn resolve_config(&self) -> ResolvedTuyaConfig {
        let env_client_id = env::var("TUYA_CLIENT_ID").unwrap_or_default();
        let env_client_secret = env::var("TUYA_CLIENT_SECRET").unwrap_or_default();
        let env_region = env::var("TUYA_REGION_URL")
            .ok()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| "https://openapi.tuyaus.com".to_string());
        let env_uid = env::var("TUYA_UID").unwrap_or_default();
        let env_home_id = env::var("TUYA_HOME_ID").unwrap_or_default();

        if let Ok(Some(db_cfg)) = self.db.get_tuya_config() {
            if !db_cfg.client_id.trim().is_empty() && !db_cfg.client_secret.trim().is_empty() {
                return ResolvedTuyaConfig {
                    client_id: db_cfg.client_id,
                    client_secret: db_cfg.client_secret,
                    region_url: if db_cfg.region_url.trim().is_empty() {
                        env_region
                    } else {
                        db_cfg.region_url.trim_end_matches('/').to_string()
                    },
                    uid: if db_cfg.uid.trim().is_empty() {
                        env_uid
                    } else {
                        db_cfg.uid
                    },
                    home_id: if db_cfg.home_id.trim().is_empty() {
                        env_home_id
                    } else {
                        db_cfg.home_id
                    },
                    cached_access_token: db_cfg.cached_access_token,
                    token_expires_at: db_cfg.token_expires_at,
                    source: "database".to_string(),
                };
            }
        }

        let source = if !env_client_id.trim().is_empty() && !env_client_secret.trim().is_empty() {
            "env".to_string()
        } else {
            "none".to_string()
        };

        ResolvedTuyaConfig {
            client_id: env_client_id,
            client_secret: env_client_secret,
            region_url: env_region.trim_end_matches('/').to_string(),
            uid: env_uid,
            home_id: env_home_id,
            cached_access_token: None,
            token_expires_at: None,
            source,
        }
    }

    pub fn status(&self) -> TuyaStatusResponse {
        let cfg = self.resolve_config();
        let masked = if cfg.client_id.len() >= 6 {
            Some(format!(
                "{}***{}",
                &cfg.client_id[..3],
                &cfg.client_id[cfg.client_id.len() - 3..]
            ))
        } else if !cfg.client_id.is_empty() {
            Some("***".to_string())
        } else {
            None
        };

        TuyaStatusResponse {
            configured: cfg.is_configured(),
            source: cfg.source,
            client_id_masked: masked,
            has_secret: !cfg.client_secret.trim().is_empty(),
            region_url: cfg.region_url,
            uid: cfg.uid,
            home_id: cfg.home_id,
            token_cached: cfg
                .cached_access_token
                .as_deref()
                .map(|t| !t.is_empty())
                .unwrap_or(false),
        }
    }

    fn now_ms() -> i64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64
    }

    fn sha256_lower(data: &str) -> String {
        let mut hasher = Sha256::new();
        hasher.update(data.as_bytes());
        hex::encode(hasher.finalize())
    }

    fn hmac_sha256_upper(message: &str, secret: &str) -> String {
        let mut mac =
            HmacSha256::new_from_slice(secret.as_bytes()).expect("HMAC can take key of any size");
        mac.update(message.as_bytes());
        hex::encode(mac.finalize().into_bytes()).to_uppercase()
    }

    pub fn sign_request(
        client_id: &str,
        client_secret: &str,
        timestamp_ms: &str,
        method: &str,
        path: &str,
        body: &str,
        token: &str,
    ) -> String {
        let content_hash = Self::sha256_lower(body);
        let string_to_sign = format!("{}\n{}\n\n{}", method, content_hash, path);
        let str_to_hash = format!("{}{}{}{}", client_id, token, timestamp_ms, string_to_sign);
        Self::hmac_sha256_upper(&str_to_hash, client_secret)
    }

    async fn get_valid_token(&self, force_refresh: bool) -> Result<(ResolvedTuyaConfig, String), String> {
        let cfg = self.resolve_config();
        if !cfg.is_configured() {
            return Err("SmartLife/Tuya no está configurado".to_string());
        }

        let now = Self::now_ms();
        if !force_refresh {
            if let (Some(tok), Some(exp)) = (&cfg.cached_access_token, cfg.token_expires_at) {
                if !tok.is_empty() && now < exp - SAFETY_MARGIN_MS {
                    return Ok((cfg.clone(), tok.clone()));
                }
            }
        }

        let ts = now.to_string();
        let path = "/v1.0/token?grant_type=1";
        let sign = Self::sign_request(&cfg.client_id, &cfg.client_secret, &ts, "GET", path, "", "");
        let url = format!("{}{}", cfg.region_url, path);

        let resp = self
            .http
            .get(&url)
            .header("client_id", &cfg.client_id)
            .header("sign", sign)
            .header("t", &ts)
            .header("sign_method", "HMAC-SHA256")
            .send()
            .await
            .map_err(|e| format!("Error de red al pedir token Tuya: {}", e))?;

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("Respuesta inválida de Tuya token: {}", e))?;

        if json.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
            let result = json.get("result").ok_or("Sin campo result en token Tuya")?;
            let new_token = result
                .get("access_token")
                .and_then(|v| v.as_str())
                .ok_or("Sin access_token en respuesta Tuya")?
                .to_string();
            let expire_secs = result
                .get("expire_time")
                .and_then(|v| v.as_i64())
                .unwrap_or(7200);
            let expires_at = Self::now_ms() + (expire_secs * 1000);
            let _ = self.db.save_tuya_token(Some(&new_token), Some(expires_at));
            Ok((cfg, new_token))
        } else {
            let code = json.get("code").and_then(|v| v.as_i64()).unwrap_or(0);
            let msg = json
                .get("msg")
                .and_then(|v| v.as_str())
                .unwrap_or("Error de token Tuya");
            Err(format!("Tuya error {}: {}", code, msg))
        }
    }

    async fn signed_request(
        &self,
        method: &str,
        path: &str,
        body: &str,
        retry_on_auth_fail: bool,
    ) -> Result<Value, String> {
        let (cfg, token) = self.get_valid_token(false).await?;
        let ts = Self::now_ms().to_string();
        let sign = Self::sign_request(
            &cfg.client_id,
            &cfg.client_secret,
            &ts,
            method,
            path,
            body,
            &token,
        );
        let url = format!("{}{}", cfg.region_url, path);

        let builder = match method {
            "POST" => self
                .http
                .post(&url)
                .header("Content-Type", "application/json")
                .body(body.to_string()),
            _ => self.http.get(&url),
        };

        let resp = builder
            .header("client_id", &cfg.client_id)
            .header("access_token", &token)
            .header("sign", sign)
            .header("t", &ts)
            .header("sign_method", "HMAC-SHA256")
            .send()
            .await
            .map_err(|e| format!("Error de red Tuya: {}", e))?;

        let json: Value = resp
            .json()
            .await
            .map_err(|e| format!("Respuesta JSON inválida de Tuya: {}", e))?;

        if json.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
            return Ok(json.get("result").cloned().unwrap_or(Value::Null));
        }

        let code = json.get("code").and_then(|v| v.as_i64()).unwrap_or(0);
        let msg = json
            .get("msg")
            .and_then(|v| v.as_str())
            .unwrap_or("Error en API Tuya");

        if retry_on_auth_fail
            && (code == 1010 || code == 1107 || msg.to_lowercase().contains("token"))
        {
            let _ = self.db.save_tuya_token(None, None);
            let _ = self.get_valid_token(true).await?;
            return Box::pin(self.signed_request(method, path, body, false)).await;
        }

        Err(format!("Tuya error {}: {}", code, msg))
    }

    pub async fn get_homes(&self, uid_override: Option<&str>) -> Result<Value, String> {
        let cfg = self.resolve_config();
        let uid = uid_override
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(&cfg.uid);
        if uid.trim().is_empty() {
            return Err("Falta configurar el UID de Tuya".to_string());
        }
        let path = format!("/v1.0/users/{}/homes", uid);
        self.signed_request("GET", &path, "", true).await
    }

    pub async fn get_scenes(&self, home_id_override: Option<&str>) -> Result<Value, String> {
        let cfg = self.resolve_config();
        let home_id = home_id_override
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(&cfg.home_id);
        if home_id.trim().is_empty() {
            return Err("Falta configurar el Home ID de Tuya".to_string());
        }
        let path = format!("/v1.0/homes/{}/scenes", home_id);
        self.signed_request("GET", &path, "", true).await
    }

    pub async fn trigger_scene(&self, scene_id: &str, home_id_override: Option<&str>) -> Result<Value, String> {
        let cfg = self.resolve_config();
        let home_id = home_id_override
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(&cfg.home_id);
        if home_id.trim().is_empty() {
            return Err("Falta configurar el Home ID de Tuya".to_string());
        }
        let path = format!("/v1.0/homes/{}/scenes/{}/trigger", home_id, scene_id);
        self.signed_request("POST", &path, "{}", true).await
    }

    pub async fn get_device_status(&self, device_id: &str) -> Result<Value, String> {
        let path = format!("/v1.0/devices/{}/status", device_id);
        self.signed_request("GET", &path, "", true).await
    }

    /// Reads temperature (°C) and humidity (%) from a Tuya Zigbee/Wi-Fi climate sensor
    pub async fn read_climate_sensor(&self, device_id: &str) -> Result<(f64, f64), String> {
        let status = self.get_device_status(device_id).await?;
        let arr = status
            .as_array()
            .ok_or("Respuesta inesperada del sensor Tuya")?;

        let mut temp: Option<f64> = None;
        let mut rh: Option<f64> = None;

        for item in arr {
            let code = item.get("code").and_then(|v| v.as_str()).unwrap_or("");
            let val = item.get("value").and_then(|v| v.as_f64());
            if let Some(v) = val {
                match code {
                    "va_temperature" | "temp_current" | "temperature" => {
                        temp = Some(if v > 80.0 || v < -40.0 { v / 10.0 } else { v });
                    }
                    "va_humidity" | "humidity_value" | "humidity" => {
                        rh = Some(if v > 100.0 { v / 10.0 } else { v });
                    }
                    _ => {}
                }
            }
        }

        match (temp, rh) {
            (Some(t), Some(h)) => Ok((t, h)),
            _ => Err("No se encontraron lecturas de temperatura/humedad en este dispositivo Tuya".to_string()),
        }
    }

    pub async fn set_device_switch(&self, device_id: &str, on: bool) -> Result<Value, String> {
        let path = format!("/v1.0/devices/{}/commands", device_id);
        let body_switch1 = json!({ "commands": [{ "code": "switch_1", "value": on }] }).to_string();
        match self.signed_request("POST", &path, &body_switch1, true).await {
            Ok(v) => Ok(v),
            Err(_) => {
                let body_switch = json!({ "commands": [{ "code": "switch", "value": on }] }).to_string();
                self.signed_request("POST", &path, &body_switch, true).await
            }
        }
    }

    pub async fn control_zone_light(&self, zone: &Zone, turn_on: bool) -> Result<Value, String> {
        if let Some(dev_id) = zone.tuya_device_id.as_deref().filter(|s| !s.trim().is_empty()) {
            return self.set_device_switch(dev_id, turn_on).await;
        }
        let scene_id = if turn_on {
            zone.tuya_on_scene_id.as_deref()
        } else {
            zone.tuya_off_scene_id.as_deref()
        };
        if let Some(sid) = scene_id.filter(|s| !s.trim().is_empty()) {
            return self.trigger_scene(sid, None).await;
        }
        Err("Esta zona no tiene escena ni dispositivo Tuya asignado".to_string())
    }
}
