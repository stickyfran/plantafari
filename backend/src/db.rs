use chrono::{DateTime, Duration, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use std::path::Path;
use std::sync::{Arc, Mutex};

use crate::knowledge::calc_vpd_kpa;
use crate::models::*;
use crate::weather::WeatherSettings;

#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

impl Database {
    pub fn open(db_path: &str) -> rusqlite::Result<Self> {
        if let Some(parent) = Path::new(db_path).parent() {
            if !parent.as_os_str().is_empty() {
                let _ = std::fs::create_dir_all(parent);
            }
        }
        let conn = Connection::open(db_path)?;
        conn.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
        let db = Self {
            conn: Arc::new(Mutex::new(conn)),
        };
        db.migrate()?;
        db.seed_if_empty()?;
        Ok(db)
    }

    fn try_alter(conn: &Connection, sql: &str) {
        let _ = conn.execute(sql, []);
    }

    fn migrate(&self) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS zones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                width REAL NOT NULL DEFAULT 1000,
                height REAL NOT NULL DEFAULT 700,
                is_outdoor INTEGER NOT NULL DEFAULT 0,
                light_hours_per_day REAL NOT NULL DEFAULT 18,
                light_on_time TEXT NOT NULL DEFAULT '06:00',
                light_off_time TEXT NOT NULL DEFAULT '00:00',
                tuya_on_scene_id TEXT,
                tuya_off_scene_id TEXT,
                tuya_device_id TEXT,
                tuya_sensor_device_id TEXT,
                auto_schedule_enabled INTEGER NOT NULL DEFAULT 0,
                ppfd REAL,
                light_height_cm REAL,
                dimmer_pct REAL,
                light_watts REAL NOT NULL DEFAULT 0,
                kwh_price REAL NOT NULL DEFAULT 150.0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS zone_elements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                zone_id INTEGER NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
                element_type TEXT NOT NULL,
                x REAL NOT NULL,
                y REAL NOT NULL,
                width REAL NOT NULL DEFAULT 120,
                height REAL NOT NULL DEFAULT 40,
                rotation REAL NOT NULL DEFAULT 0,
                label TEXT NOT NULL DEFAULT '',
                style_json TEXT NOT NULL DEFAULT '{}'
            );

            CREATE TABLE IF NOT EXISTS climate_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                zone_id INTEGER NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
                recorded_at TEXT NOT NULL,
                temp_c REAL NOT NULL,
                rh_pct REAL NOT NULL,
                vpd_kpa REAL NOT NULL,
                source TEXT NOT NULL DEFAULT 'manual'
            );

            CREATE TABLE IF NOT EXISTS plants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                zone_id INTEGER NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                strain TEXT NOT NULL DEFAULT '',
                breeder TEXT NOT NULL DEFAULT '',
                plant_type TEXT NOT NULL DEFAULT 'hibrida',
                x REAL NOT NULL DEFAULT 200,
                y REAL NOT NULL DEFAULT 200,
                size REAL NOT NULL DEFAULT 62,
                stage TEXT NOT NULL DEFAULT 'vegetacion',
                stage_started_at TEXT NOT NULL,
                estimated_flower_weeks INTEGER NOT NULL DEFAULT 9,
                pot_liters REAL NOT NULL DEFAULT 11.0,
                pot_type TEXT NOT NULL DEFAULT 'geotextil',
                substrate TEXT NOT NULL DEFAULT 'tierra',
                is_mother INTEGER NOT NULL DEFAULT 0,
                mother_plant_id INTEGER,
                archived INTEGER NOT NULL DEFAULT 0,
                cycle_name TEXT NOT NULL DEFAULT '',
                watering_cooldown_hours REAL NOT NULL DEFAULT 48,
                feeding_cooldown_hours REAL NOT NULL DEFAULT 168,
                needs_pruning INTEGER NOT NULL DEFAULT 0,
                pruning_notes TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                photo_path TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS stage_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                stage TEXT NOT NULL,
                started_at TEXT NOT NULL,
                ended_at TEXT
            );

            CREATE TABLE IF NOT EXISTS watering_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                watered_at TEXT NOT NULL,
                amount_ml REAL,
                ph REAL,
                ec REAL,
                runoff_ph REAL,
                runoff_ec REAL,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS feeding_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                fed_at TEXT NOT NULL,
                product_name TEXT NOT NULL,
                dose TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS pruning_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                pruned_at TEXT NOT NULL,
                prune_type TEXT NOT NULL,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS pest_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                reported_at TEXT NOT NULL,
                pest_type TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'media',
                treatment TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'activa',
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS ipm_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                applied_at TEXT NOT NULL,
                product_name TEXT NOT NULL,
                method TEXT NOT NULL DEFAULT 'foliar',
                next_due_at TEXT,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS transplant_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                transplanted_at TEXT NOT NULL,
                from_pot_liters REAL NOT NULL,
                to_pot_liters REAL NOT NULL,
                pot_type TEXT NOT NULL DEFAULT 'geotextil',
                substrate TEXT NOT NULL DEFAULT 'tierra',
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS harvest_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                harvested_at TEXT NOT NULL,
                wet_weight_g REAL,
                dry_weight_g REAL,
                trim_weight_g REAL,
                trichomes_clear_pct REAL,
                trichomes_cloudy_pct REAL,
                trichomes_amber_pct REAL,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS curing_jars (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                label TEXT NOT NULL,
                started_at TEXT NOT NULL,
                weight_g REAL,
                internal_rh REAL,
                last_burped_at TEXT,
                burp_interval_hours REAL NOT NULL DEFAULT 24,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS plant_photos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
                taken_at TEXT NOT NULL,
                stage TEXT NOT NULL,
                stage_week INTEGER NOT NULL DEFAULT 1,
                photo_path TEXT NOT NULL,
                caption TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS products (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                brand TEXT NOT NULL,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                origin TEXT NOT NULL DEFAULT 'organico',
                method TEXT NOT NULL DEFAULT 'riego',
                allowed_in_flower INTEGER NOT NULL DEFAULT 1,
                dose_vege_ml_l REAL NOT NULL DEFAULT 0,
                dose_flora_ml_l REAL NOT NULL DEFAULT 0,
                stock_ml REAL NOT NULL DEFAULT 250,
                low_stock_ml REAL NOT NULL DEFAULT 50,
                notes TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS tuya_config (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                client_id TEXT NOT NULL DEFAULT '',
                client_secret TEXT NOT NULL DEFAULT '',
                region_url TEXT NOT NULL DEFAULT 'https://openapi.tuyaus.com',
                uid TEXT NOT NULL DEFAULT '',
                home_id TEXT NOT NULL DEFAULT '',
                cached_access_token TEXT,
                token_expires_at INTEGER
            );

            CREATE TABLE IF NOT EXISTS weather_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                city_name TEXT NOT NULL DEFAULT 'Buenos Aires, AR',
                latitude REAL NOT NULL DEFAULT -34.6037,
                longitude REAL NOT NULL DEFAULT -58.3816,
                timezone TEXT NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
                cached_json TEXT,
                cached_at TEXT
            );
            ",
        )?;

        // Safe additive migrations for existing DBs
        Self::try_alter(&conn, "ALTER TABLE zones ADD COLUMN is_outdoor INTEGER NOT NULL DEFAULT 0");
        Self::try_alter(&conn, "ALTER TABLE zones ADD COLUMN tuya_sensor_device_id TEXT");
        Self::try_alter(&conn, "ALTER TABLE zones ADD COLUMN ppfd REAL");
        Self::try_alter(&conn, "ALTER TABLE zones ADD COLUMN light_height_cm REAL");
        Self::try_alter(&conn, "ALTER TABLE zones ADD COLUMN dimmer_pct REAL");
        Self::try_alter(&conn, "ALTER TABLE zones ADD COLUMN light_watts REAL NOT NULL DEFAULT 0");
        Self::try_alter(&conn, "ALTER TABLE zones ADD COLUMN kwh_price REAL NOT NULL DEFAULT 150.0");

        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN estimated_flower_weeks INTEGER NOT NULL DEFAULT 9");
        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN pot_liters REAL NOT NULL DEFAULT 11.0");
        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN pot_type TEXT NOT NULL DEFAULT 'geotextil'");
        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN substrate TEXT NOT NULL DEFAULT 'tierra'");
        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN is_mother INTEGER NOT NULL DEFAULT 0");
        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN mother_plant_id INTEGER");
        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN archived INTEGER NOT NULL DEFAULT 0");
        Self::try_alter(&conn, "ALTER TABLE plants ADD COLUMN cycle_name TEXT NOT NULL DEFAULT ''");

        Self::try_alter(&conn, "ALTER TABLE watering_logs ADD COLUMN runoff_ph REAL");
        Self::try_alter(&conn, "ALTER TABLE watering_logs ADD COLUMN runoff_ec REAL");

        Ok(())
    }

    fn seed_if_empty(&self) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap();

        // Seed default Buenos Aires weather location
        conn.execute(
            "INSERT OR IGNORE INTO weather_settings (id, city_name, latitude, longitude, timezone)
             VALUES (1, 'Buenos Aires, AR', -34.6037, -58.3816, 'America/Argentina/Buenos_Aires')",
            [],
        )?;

        // Seed default zone if empty
        let zcount: i64 = conn.query_row("SELECT COUNT(*) FROM zones", [], |r| r.get(0))?;
        if zcount == 0 {
            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO zones (name, width, height, is_outdoor, light_hours_per_day, light_on_time, light_off_time, light_watts, kwh_price, created_at)
                 VALUES (?1, ?2, ?3, 0, ?4, ?5, ?6, 300.0, 150.0, ?7)",
                params!["Carpa Flora", 900.0, 620.0, 12.0, "18:00", "06:00", now],
            )?;
            let zone_id = conn.last_insert_rowid();
            conn.execute(
                "INSERT INTO zone_elements (zone_id, element_type, x, y, width, height, rotation, label, style_json)
                 VALUES (?1, 'light', 360, 26, 180, 34, 0, 'LED 300W', '{}')",
                params![zone_id],
            )?;
            conn.execute(
                "INSERT INTO zone_elements (zone_id, element_type, x, y, width, height, rotation, label, style_json)
                 VALUES (?1, 'fan', 780, 40, 64, 64, 0, 'Extractor', '{}')",
                params![zone_id],
            )?;
            conn.execute(
                "INSERT INTO zone_elements (zone_id, element_type, x, y, width, height, rotation, label, style_json)
                 VALUES (?1, 'door', 390, 586, 120, 22, 0, 'Cierre Carpa', '{}')",
                params![zone_id],
            )?;
        }

        // Seed fertilizer & IPM catalog if empty
        let pcount: i64 = conn.query_row("SELECT COUNT(*) FROM products", [], |r| r.get(0))?;
        if pcount == 0 {
            let seeds: &[(&str, &str, &str, &str, &str, i64, f64, f64, &str)] = &[
                ("Top Crop", "Deeper Underground", "enraizante", "organico", "riego", 1, 1.5, 0.0, "Estimulador radicular para primeras semanas y trasplantes"),
                ("Top Crop", "Top Veg", "base_vege", "organico", "riego", 0, 2.5, 0.0, "Fertilizante líquido base para crecimiento vegetativo"),
                ("Top Crop", "Top Bloom", "base_flora", "organico", "riego", 1, 0.0, 3.0, "Base de floración rica en fósforo y potasio"),
                ("Top Crop", "Top Candy", "bioestimulante", "organico", "riego", 1, 0.0, 2.0, "Azúcares naturales para resina y aroma"),
                ("Top Crop", "Big One", "bioestimulante", "organico", "riego", 1, 0.0, 2.0, "Estimulador de floración (pre-flora y semanas 2-4)"),
                ("Namaste", "Oro Negro", "base_vege", "organico", "riego", 0, 2.0, 0.0, "Base vegetativa con alto nitrógeno"),
                ("Namaste", "Flora Booster", "base_flora", "mineral", "riego", 1, 0.0, 2.0, "PK para engorde y floración"),
                ("Namaste", "Trico+", "bioestimulante", "organico", "riego", 1, 0.0, 2.5, "Melaza de caña deshidratada"),
                ("Biobizz", "Bio-Grow", "base_vege", "organico", "riego", 1, 2.0, 1.0, "Base orgánica de remolacha"),
                ("Biobizz", "Bio-Bloom", "base_flora", "organico", "riego", 1, 0.0, 3.0, "Base orgánica de floración"),
                ("Biobizz", "Top-Max", "bioestimulante", "organico", "riego", 1, 0.0, 2.0, "Estimulador orgánico de floración"),
                ("Biobizz", "CalMag", "suplemento", "organico", "riego", 1, 1.0, 1.5, "Calcio y Magnesio (ideal para LED / coco)"),
                ("Kawsay", "Base A + B", "base_vege", "mineral", "riego", 1, 2.0, 2.5, "Nutrición mineral completa"),
                ("Kawsay", "Vege", "base_vege", "mineral", "riego", 0, 2.0, 0.0, "Complemento crecimiento"),
                ("Kawsay", "Flora", "base_flora", "mineral", "riego", 1, 0.0, 2.5, "Complemento floración"),
                ("Grotek", "Monster Bloom", "pk_engorde", "mineral", "riego", 1, 0.0, 0.3, "PK 0-50-30 en polvo (0.3g/L), suspender últimas 2 semanas"),
                ("Azteka", "Black Magic", "bioestimulante", "organico", "riego", 1, 0.0, 2.0, "Melaza y carbohidratos"),
                ("Preventivo", "Jabón Potásico + Aceite de Neem", "preventivo", "organico", "foliar", 0, 5.0, 0.0, "NO usar en floración: altera sabor/aroma de cogollos"),
                ("Preventivo", "Tierra de Diatomeas", "preventivo", "organico", "sustrato", 1, 5.0, 5.0, "Barrera seca contra hormigas y mosca de sustrato"),
                ("Preventivo", "Trichoderma", "micorrizas", "organico", "riego", 1, 1.0, 1.0, "Hongo benéfico preventivo de raíces"),
                ("Preventivo", "Beauveria Bassiana", "preventivo", "organico", "foliar", 0, 2.0, 0.0, "Control biológico contra trips y mosca blanca (evitar flora avanzada)"),
            ];
            for s in seeds {
                conn.execute(
                    "INSERT INTO products (brand, name, category, origin, method, allowed_in_flower, dose_vege_ml_l, dose_flora_ml_l, stock_ml, low_stock_ml, notes)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 250.0, 50.0, ?9)",
                    params![s.0, s.1, s.2, s.3, s.4, s.5, s.6, s.7, s.8],
                )?;
            }
        }
        Ok(())
    }

    // ---------------- WEATHER ----------------

    pub fn get_weather_settings(&self) -> rusqlite::Result<WeatherSettings> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT city_name, latitude, longitude, timezone FROM weather_settings WHERE id = 1",
            [],
            |r| {
                Ok(WeatherSettings {
                    city_name: r.get(0)?,
                    latitude: r.get(1)?,
                    longitude: r.get(2)?,
                    timezone: r.get(3)?,
                })
            },
        )
    }

    pub fn update_weather_settings(&self, s: WeatherSettings) -> rusqlite::Result<WeatherSettings> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE weather_settings SET city_name=?1, latitude=?2, longitude=?3, timezone=?4, cached_json=NULL, cached_at=NULL WHERE id=1",
            params![s.city_name, s.latitude, s.longitude, s.timezone],
        )?;
        Ok(s)
    }

    pub fn get_weather_cache(&self) -> rusqlite::Result<Option<(String, String)>> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT cached_json, cached_at FROM weather_settings WHERE id = 1",
            [],
            |r| {
                let j: Option<String> = r.get(0)?;
                let t: Option<String> = r.get(1)?;
                Ok(j.zip(t))
            },
        )
    }

    pub fn save_weather_cache(&self, json: &str, fetched_at: &str) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE weather_settings SET cached_json=?1, cached_at=?2 WHERE id=1",
            params![json, fetched_at],
        )?;
        Ok(())
    }

    // ---------------- ZONES & CLIMATE ----------------

    fn map_zone_row(r: &rusqlite::Row) -> rusqlite::Result<Zone> {
        let light_hours: f64 = r.get(5)?;
        let on_time: String = r.get(6)?;
        let off_time: String = r.get(7)?;
        let ppfd: Option<f64> = r.get(13)?;
        let light_watts: f64 = r.get(16)?;
        let kwh_price: f64 = r.get(17)?;
        let photoperiod = compute_photoperiod(light_hours, &on_time, &off_time);
        let dli = compute_zone_dli(ppfd, light_hours);
        let (monthly_kwh, monthly_cost) = compute_zone_energy(light_watts, light_hours, kwh_price);

        Ok(Zone {
            id: r.get(0)?,
            name: r.get(1)?,
            width: r.get(2)?,
            height: r.get(3)?,
            is_outdoor: r.get::<_, i64>(4)? != 0,
            light_hours_per_day: light_hours,
            light_on_time: on_time,
            light_off_time: off_time,
            tuya_on_scene_id: r.get(8)?,
            tuya_off_scene_id: r.get(9)?,
            tuya_device_id: r.get(10)?,
            tuya_sensor_device_id: r.get(11)?,
            auto_schedule_enabled: r.get::<_, i64>(12)? != 0,
            ppfd,
            light_height_cm: r.get(14)?,
            dimmer_pct: r.get(15)?,
            light_watts,
            kwh_price,
            created_at: r.get(18)?,
            elements: Vec::new(),
            photoperiod,
            dli,
            monthly_kwh,
            monthly_cost,
            latest_climate: None,
        })
    }

    fn latest_climate_inner(conn: &Connection, zone_id: i64) -> rusqlite::Result<Option<ClimateLog>> {
        conn.query_row(
            "SELECT id, zone_id, recorded_at, temp_c, rh_pct, vpd_kpa, source
             FROM climate_logs WHERE zone_id = ?1 ORDER BY recorded_at DESC, id DESC LIMIT 1",
            params![zone_id],
            |r| {
                Ok(ClimateLog {
                    id: r.get(0)?,
                    zone_id: r.get(1)?,
                    recorded_at: r.get(2)?,
                    temp_c: r.get(3)?,
                    rh_pct: r.get(4)?,
                    vpd_kpa: r.get(5)?,
                    source: r.get(6)?,
                })
            },
        )
        .optional()
    }

    pub fn list_zones(&self) -> rusqlite::Result<Vec<Zone>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, name, width, height, is_outdoor, light_hours_per_day, light_on_time, light_off_time,
                    tuya_on_scene_id, tuya_off_scene_id, tuya_device_id, tuya_sensor_device_id,
                    auto_schedule_enabled, ppfd, light_height_cm, dimmer_pct, light_watts, kwh_price, created_at
             FROM zones ORDER BY id ASC",
        )?;
        let rows = stmt.query_map([], Self::map_zone_row)?;
        let mut zones: Vec<Zone> = rows.collect::<Result<_, _>>()?;
        for z in &mut zones {
            z.elements = Self::get_zone_elements_inner(&conn, z.id)?;
            z.latest_climate = Self::latest_climate_inner(&conn, z.id)?;
        }
        Ok(zones)
    }

    pub fn get_zone(&self, id: i64) -> rusqlite::Result<Option<Zone>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, name, width, height, is_outdoor, light_hours_per_day, light_on_time, light_off_time,
                    tuya_on_scene_id, tuya_off_scene_id, tuya_device_id, tuya_sensor_device_id,
                    auto_schedule_enabled, ppfd, light_height_cm, dimmer_pct, light_watts, kwh_price, created_at
             FROM zones WHERE id = ?1",
        )?;
        let zone = stmt.query_row(params![id], Self::map_zone_row).optional()?;
        if let Some(mut z) = zone {
            z.elements = Self::get_zone_elements_inner(&conn, z.id)?;
            z.latest_climate = Self::latest_climate_inner(&conn, z.id)?;
            Ok(Some(z))
        } else {
            Ok(None)
        }
    }

    fn get_zone_elements_inner(conn: &Connection, zone_id: i64) -> rusqlite::Result<Vec<ZoneElement>> {
        let mut stmt = conn.prepare(
            "SELECT id, zone_id, element_type, x, y, width, height, rotation, label, style_json
             FROM zone_elements WHERE zone_id = ?1 ORDER BY id ASC",
        )?;
        let rows = stmt.query_map(params![zone_id], |r| {
            Ok(ZoneElement {
                id: r.get(0)?,
                zone_id: r.get(1)?,
                element_type: r.get(2)?,
                x: r.get(3)?,
                y: r.get(4)?,
                width: r.get(5)?,
                height: r.get(6)?,
                rotation: r.get(7)?,
                label: r.get(8)?,
                style_json: r.get(9)?,
            })
        })?;
        rows.collect()
    }

    pub fn create_zone(&self, req: CreateZoneRequest) -> rusqlite::Result<Zone> {
        let now = Utc::now().to_rfc3339();
        let id = {
            let conn = self.conn.lock().unwrap();
            conn.execute(
                "INSERT INTO zones (name, width, height, is_outdoor, light_hours_per_day, light_on_time, light_off_time,
                                    tuya_on_scene_id, tuya_off_scene_id, tuya_device_id, tuya_sensor_device_id,
                                    auto_schedule_enabled, ppfd, light_height_cm, dimmer_pct, light_watts, kwh_price, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)",
                params![
                    req.name,
                    req.width.unwrap_or(900.0),
                    req.height.unwrap_or(620.0),
                    if req.is_outdoor.unwrap_or(false) { 1 } else { 0 },
                    req.light_hours_per_day.unwrap_or(18.0),
                    req.light_on_time.unwrap_or_else(|| "06:00".to_string()),
                    req.light_off_time.unwrap_or_else(|| "00:00".to_string()),
                    req.tuya_on_scene_id,
                    req.tuya_off_scene_id,
                    req.tuya_device_id,
                    req.tuya_sensor_device_id,
                    if req.auto_schedule_enabled.unwrap_or(false) { 1 } else { 0 },
                    req.ppfd,
                    req.light_height_cm,
                    req.dimmer_pct,
                    req.light_watts.unwrap_or(0.0),
                    req.kwh_price.unwrap_or(150.0),
                    now
                ],
            )?;
            conn.last_insert_rowid()
        };
        Ok(self.get_zone(id)?.unwrap())
    }

    pub fn update_zone(&self, id: i64, req: UpdateZoneRequest) -> rusqlite::Result<Option<Zone>> {
        let Some(ex) = self.get_zone(id)? else {
            return Ok(None);
        };
        {
            let conn = self.conn.lock().unwrap();
            conn.execute(
                "UPDATE zones SET
                    name=?1, width=?2, height=?3, is_outdoor=?4, light_hours_per_day=?5,
                    light_on_time=?6, light_off_time=?7,
                    tuya_on_scene_id=?8, tuya_off_scene_id=?9, tuya_device_id=?10, tuya_sensor_device_id=?11,
                    auto_schedule_enabled=?12, ppfd=?13, light_height_cm=?14, dimmer_pct=?15,
                    light_watts=?16, kwh_price=?17
                 WHERE id=?18",
                params![
                    req.name.unwrap_or(ex.name),
                    req.width.unwrap_or(ex.width),
                    req.height.unwrap_or(ex.height),
                    if req.is_outdoor.unwrap_or(ex.is_outdoor) { 1 } else { 0 },
                    req.light_hours_per_day.unwrap_or(ex.light_hours_per_day),
                    req.light_on_time.unwrap_or(ex.light_on_time),
                    req.light_off_time.unwrap_or(ex.light_off_time),
                    req.tuya_on_scene_id.or(ex.tuya_on_scene_id),
                    req.tuya_off_scene_id.or(ex.tuya_off_scene_id),
                    req.tuya_device_id.or(ex.tuya_device_id),
                    req.tuya_sensor_device_id.or(ex.tuya_sensor_device_id),
                    if req.auto_schedule_enabled.unwrap_or(ex.auto_schedule_enabled) { 1 } else { 0 },
                    req.ppfd.or(ex.ppfd),
                    req.light_height_cm.or(ex.light_height_cm),
                    req.dimmer_pct.or(ex.dimmer_pct),
                    req.light_watts.unwrap_or(ex.light_watts),
                    req.kwh_price.unwrap_or(ex.kwh_price),
                    id
                ],
            )?;
        }
        self.get_zone(id)
    }

    pub fn delete_zone(&self, id: i64) -> rusqlite::Result<bool> {
        let conn = self.conn.lock().unwrap();
        Ok(conn.execute("DELETE FROM zones WHERE id = ?1", params![id])? > 0)
    }

    pub fn log_climate(&self, zone_id: i64, req: CreateClimateLogRequest) -> rusqlite::Result<ClimateLog> {
        let now = Utc::now().to_rfc3339();
        let vpd = calc_vpd_kpa(req.temp_c, req.rh_pct, req.leaf_offset_c.unwrap_or(-1.5));
        let source = req.source.unwrap_or_else(|| "manual".to_string());
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO climate_logs (zone_id, recorded_at, temp_c, rh_pct, vpd_kpa, source)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![zone_id, now, req.temp_c, req.rh_pct, vpd, source],
        )?;
        let id = conn.last_insert_rowid();
        Ok(ClimateLog {
            id,
            zone_id,
            recorded_at: now,
            temp_c: req.temp_c,
            rh_pct: req.rh_pct,
            vpd_kpa: vpd,
            source,
        })
    }

    pub fn list_climate_logs(&self, zone_id: i64, limit: i64) -> rusqlite::Result<Vec<ClimateLog>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, zone_id, recorded_at, temp_c, rh_pct, vpd_kpa, source
             FROM climate_logs WHERE zone_id = ?1 ORDER BY recorded_at DESC, id DESC LIMIT ?2",
        )?;
        let rows = stmt.query_map(params![zone_id, limit], |r| {
            Ok(ClimateLog {
                id: r.get(0)?,
                zone_id: r.get(1)?,
                recorded_at: r.get(2)?,
                temp_c: r.get(3)?,
                rh_pct: r.get(4)?,
                vpd_kpa: r.get(5)?,
                source: r.get(6)?,
            })
        })?;
        rows.collect()
    }

    // ---------------- ZONE ELEMENTS ----------------

    pub fn create_zone_element(&self, zone_id: i64, req: CreateZoneElementRequest) -> rusqlite::Result<ZoneElement> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO zone_elements (zone_id, element_type, x, y, width, height, rotation, label, style_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![
                zone_id,
                req.element_type,
                req.x,
                req.y,
                req.width.unwrap_or(120.0),
                req.height.unwrap_or(40.0),
                req.rotation.unwrap_or(0.0),
                req.label.unwrap_or_default(),
                req.style_json.unwrap_or_else(|| "{}".to_string()),
            ],
        )?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, zone_id, element_type, x, y, width, height, rotation, label, style_json
             FROM zone_elements WHERE id = ?1",
            params![id],
            |r| {
                Ok(ZoneElement {
                    id: r.get(0)?,
                    zone_id: r.get(1)?,
                    element_type: r.get(2)?,
                    x: r.get(3)?,
                    y: r.get(4)?,
                    width: r.get(5)?,
                    height: r.get(6)?,
                    rotation: r.get(7)?,
                    label: r.get(8)?,
                    style_json: r.get(9)?,
                })
            },
        )
    }

    pub fn update_zone_element(
        &self,
        zone_id: i64,
        elem_id: i64,
        req: UpdateZoneElementRequest,
    ) -> rusqlite::Result<Option<ZoneElement>> {
        let conn = self.conn.lock().unwrap();
        let existing: Option<ZoneElement> = conn
            .query_row(
                "SELECT id, zone_id, element_type, x, y, width, height, rotation, label, style_json
                 FROM zone_elements WHERE id = ?1 AND zone_id = ?2",
                params![elem_id, zone_id],
                |r| {
                    Ok(ZoneElement {
                        id: r.get(0)?,
                        zone_id: r.get(1)?,
                        element_type: r.get(2)?,
                        x: r.get(3)?,
                        y: r.get(4)?,
                        width: r.get(5)?,
                        height: r.get(6)?,
                        rotation: r.get(7)?,
                        label: r.get(8)?,
                        style_json: r.get(9)?,
                    })
                },
            )
            .optional()?;
        let Some(ex) = existing else {
            return Ok(None);
        };
        let updated = ZoneElement {
            id: ex.id,
            zone_id: ex.zone_id,
            element_type: req.element_type.unwrap_or(ex.element_type),
            x: req.x.unwrap_or(ex.x),
            y: req.y.unwrap_or(ex.y),
            width: req.width.unwrap_or(ex.width),
            height: req.height.unwrap_or(ex.height),
            rotation: req.rotation.unwrap_or(ex.rotation),
            label: req.label.unwrap_or(ex.label),
            style_json: req.style_json.unwrap_or(ex.style_json),
        };
        conn.execute(
            "UPDATE zone_elements SET element_type=?1, x=?2, y=?3, width=?4, height=?5, rotation=?6, label=?7, style_json=?8
             WHERE id=?9 AND zone_id=?10",
            params![
                updated.element_type, updated.x, updated.y, updated.width, updated.height,
                updated.rotation, updated.label, updated.style_json, elem_id, zone_id
            ],
        )?;
        Ok(Some(updated))
    }

    pub fn delete_zone_element(&self, zone_id: i64, elem_id: i64) -> rusqlite::Result<bool> {
        let conn = self.conn.lock().unwrap();
        Ok(conn.execute("DELETE FROM zone_elements WHERE id = ?1 AND zone_id = ?2", params![elem_id, zone_id])? > 0)
    }

    // ---------------- PLANTS ----------------

    const PLANT_SELECT: &'static str = "SELECT id, zone_id, name, strain, breeder, plant_type, x, y, size, stage, stage_started_at,
        estimated_flower_weeks, pot_liters, pot_type, substrate, is_mother, mother_plant_id, archived, cycle_name,
        watering_cooldown_hours, feeding_cooldown_hours, needs_pruning, pruning_notes, notes, photo_path, created_at
        FROM plants";

    fn map_plant_row(r: &rusqlite::Row) -> rusqlite::Result<Plant> {
        let placeholder_cd = CooldownInfo {
            status: "never".to_string(),
            cooldown_hours: 48.0,
            last_at: None,
            hours_since: None,
            hours_remaining: None,
        };
        Ok(Plant {
            id: r.get(0)?,
            zone_id: r.get(1)?,
            name: r.get(2)?,
            strain: r.get(3)?,
            breeder: r.get(4)?,
            plant_type: r.get(5)?,
            x: r.get(6)?,
            y: r.get(7)?,
            size: r.get(8)?,
            stage: r.get(9)?,
            stage_started_at: r.get(10)?,
            stage_days: 0,
            stage_week: 1,
            estimated_flower_weeks: r.get(11)?,
            flower_progress_pct: None,
            estimated_harvest_date: None,
            pot_liters: r.get(12)?,
            pot_type: r.get(13)?,
            substrate: r.get(14)?,
            suggested_water_ml: 500,
            optimal_ph: (6.0, 6.8),
            is_mother: r.get::<_, i64>(15)? != 0,
            mother_plant_id: r.get(16)?,
            archived: r.get::<_, i64>(17)? != 0,
            cycle_name: r.get(18)?,
            watering_cooldown_hours: r.get(19)?,
            feeding_cooldown_hours: r.get(20)?,
            needs_pruning: r.get::<_, i64>(21)? != 0,
            pruning_notes: r.get(22)?,
            notes: r.get(23)?,
            photo_path: r.get(24)?,
            created_at: r.get(25)?,
            watering_cooldown: placeholder_cd.clone(),
            feeding_cooldown: placeholder_cd,
            last_watering: None,
            last_feeding: None,
            last_pruning: None,
            active_pests_count: 0,
        })
    }

    fn hydrate_plant(conn: &Connection, mut p: Plant) -> rusqlite::Result<Plant> {
        let last_watering: Option<WateringLog> = conn
            .query_row(
                "SELECT id, plant_id, watered_at, amount_ml, ph, ec, runoff_ph, runoff_ec, notes
                 FROM watering_logs WHERE plant_id = ?1 ORDER BY watered_at DESC, id DESC LIMIT 1",
                params![p.id],
                |r| {
                    Ok(WateringLog {
                        id: r.get(0)?,
                        plant_id: r.get(1)?,
                        watered_at: r.get(2)?,
                        amount_ml: r.get(3)?,
                        ph: r.get(4)?,
                        ec: r.get(5)?,
                        runoff_ph: r.get(6)?,
                        runoff_ec: r.get(7)?,
                        notes: r.get(8)?,
                    })
                },
            )
            .optional()?;

        let last_feeding: Option<FeedingLog> = conn
            .query_row(
                "SELECT id, plant_id, fed_at, product_name, dose, notes
                 FROM feeding_logs WHERE plant_id = ?1 ORDER BY fed_at DESC, id DESC LIMIT 1",
                params![p.id],
                |r| {
                    Ok(FeedingLog {
                        id: r.get(0)?,
                        plant_id: r.get(1)?,
                        fed_at: r.get(2)?,
                        product_name: r.get(3)?,
                        dose: r.get(4)?,
                        notes: r.get(5)?,
                    })
                },
            )
            .optional()?;

        let last_pruning: Option<PruningLog> = conn
            .query_row(
                "SELECT id, plant_id, pruned_at, prune_type, notes
                 FROM pruning_logs WHERE plant_id = ?1 ORDER BY pruned_at DESC, id DESC LIMIT 1",
                params![p.id],
                |r| {
                    Ok(PruningLog {
                        id: r.get(0)?,
                        plant_id: r.get(1)?,
                        pruned_at: r.get(2)?,
                        prune_type: r.get(3)?,
                        notes: r.get(4)?,
                    })
                },
            )
            .optional()?;

        let active_pests_count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM pest_logs WHERE plant_id = ?1 AND status = 'activa'",
            params![p.id],
            |r| r.get(0),
        )?;

        let (stage_days, stage_week) = compute_stage_age(&p.stage_started_at);
        p.stage_days = stage_days;
        p.stage_week = stage_week;
        p.watering_cooldown = compute_cooldown(
            last_watering.as_ref().map(|w| w.watered_at.as_str()),
            p.watering_cooldown_hours,
        );
        p.feeding_cooldown = compute_cooldown(
            last_feeding.as_ref().map(|f| f.fed_at.as_str()),
            p.feeding_cooldown_hours,
        );
        p.last_watering = last_watering;
        p.last_feeding = last_feeding;
        p.last_pruning = last_pruning;
        p.active_pests_count = active_pests_count;
        compute_plant_helpers(&mut p);
        Ok(p)
    }

    pub fn list_plants(&self, zone_id: Option<i64>, include_archived: bool) -> rusqlite::Result<Vec<Plant>> {
        let conn = self.conn.lock().unwrap();
        let mut plants = Vec::new();
        let arch_clause = if include_archived { "" } else { " AND archived = 0" };
        if let Some(zid) = zone_id {
            let sql = format!("{} WHERE zone_id = ?1{} ORDER BY id ASC", Self::PLANT_SELECT, arch_clause);
            let mut stmt = conn.prepare(&sql)?;
            let rows = stmt.query_map(params![zid], Self::map_plant_row)?;
            for row in rows {
                plants.push(Self::hydrate_plant(&conn, row?)?);
            }
        } else {
            let sql = if include_archived {
                format!("{} ORDER BY id ASC", Self::PLANT_SELECT)
            } else {
                format!("{} WHERE archived = 0 ORDER BY id ASC", Self::PLANT_SELECT)
            };
            let mut stmt = conn.prepare(&sql)?;
            let rows = stmt.query_map([], Self::map_plant_row)?;
            for row in rows {
                plants.push(Self::hydrate_plant(&conn, row?)?);
            }
        }
        Ok(plants)
    }

    pub fn get_plant(&self, id: i64) -> rusqlite::Result<Option<Plant>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("{} WHERE id = ?1", Self::PLANT_SELECT);
        let plant = conn.query_row(&sql, params![id], Self::map_plant_row).optional()?;
        match plant {
            Some(p) => Ok(Some(Self::hydrate_plant(&conn, p)?)),
            None => Ok(None),
        }
    }

    pub fn get_plant_detail(&self, id: i64) -> rusqlite::Result<Option<PlantDetail>> {
        let Some(plant) = self.get_plant(id)? else {
            return Ok(None);
        };
        let conn = self.conn.lock().unwrap();

        let stage_history = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, stage, started_at, ended_at FROM stage_history WHERE plant_id = ?1 ORDER BY started_at DESC, id DESC",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(StageHistory { id: r.get(0)?, plant_id: r.get(1)?, stage: r.get(2)?, started_at: r.get(3)?, ended_at: r.get(4)? })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let watering_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, watered_at, amount_ml, ph, ec, runoff_ph, runoff_ec, notes
                 FROM watering_logs WHERE plant_id = ?1 ORDER BY watered_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(WateringLog {
                    id: r.get(0)?, plant_id: r.get(1)?, watered_at: r.get(2)?, amount_ml: r.get(3)?,
                    ph: r.get(4)?, ec: r.get(5)?, runoff_ph: r.get(6)?, runoff_ec: r.get(7)?, notes: r.get(8)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let feeding_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, fed_at, product_name, dose, notes FROM feeding_logs WHERE plant_id = ?1 ORDER BY fed_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(FeedingLog { id: r.get(0)?, plant_id: r.get(1)?, fed_at: r.get(2)?, product_name: r.get(3)?, dose: r.get(4)?, notes: r.get(5)? })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let pruning_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, pruned_at, prune_type, notes FROM pruning_logs WHERE plant_id = ?1 ORDER BY pruned_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(PruningLog { id: r.get(0)?, plant_id: r.get(1)?, pruned_at: r.get(2)?, prune_type: r.get(3)?, notes: r.get(4)? })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let pest_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, reported_at, pest_type, severity, treatment, status, notes FROM pest_logs WHERE plant_id = ?1 ORDER BY reported_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(PestLog {
                    id: r.get(0)?, plant_id: r.get(1)?, reported_at: r.get(2)?, pest_type: r.get(3)?,
                    severity: r.get(4)?, treatment: r.get(5)?, status: r.get(6)?, notes: r.get(7)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let ipm_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, applied_at, product_name, method, next_due_at, notes FROM ipm_logs WHERE plant_id = ?1 ORDER BY applied_at DESC, id DESC LIMIT 30",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(IpmLog {
                    id: r.get(0)?, plant_id: r.get(1)?, applied_at: r.get(2)?, product_name: r.get(3)?,
                    method: r.get(4)?, next_due_at: r.get(5)?, notes: r.get(6)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let transplant_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, transplanted_at, from_pot_liters, to_pot_liters, pot_type, substrate, notes
                 FROM transplant_logs WHERE plant_id = ?1 ORDER BY transplanted_at DESC, id DESC",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(TransplantLog {
                    id: r.get(0)?, plant_id: r.get(1)?, transplanted_at: r.get(2)?,
                    from_pot_liters: r.get(3)?, to_pot_liters: r.get(4)?, pot_type: r.get(5)?,
                    substrate: r.get(6)?, notes: r.get(7)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let harvest_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, harvested_at, wet_weight_g, dry_weight_g, trim_weight_g,
                        trichomes_clear_pct, trichomes_cloudy_pct, trichomes_amber_pct, notes
                 FROM harvest_logs WHERE plant_id = ?1 ORDER BY harvested_at DESC, id DESC",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(HarvestLog {
                    id: r.get(0)?, plant_id: r.get(1)?, harvested_at: r.get(2)?,
                    wet_weight_g: r.get(3)?, dry_weight_g: r.get(4)?, trim_weight_g: r.get(5)?,
                    trichomes_clear_pct: r.get(6)?, trichomes_cloudy_pct: r.get(7)?,
                    trichomes_amber_pct: r.get(8)?, notes: r.get(9)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let curing_jars = Self::list_curing_jars_inner(&conn, Some(id))?;

        let photos = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, taken_at, stage, stage_week, photo_path, caption
                 FROM plant_photos WHERE plant_id = ?1 ORDER BY taken_at ASC, id ASC",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(PlantPhoto {
                    id: r.get(0)?, plant_id: r.get(1)?, taken_at: r.get(2)?,
                    stage: r.get(3)?, stage_week: r.get(4)?, photo_path: r.get(5)?, caption: r.get(6)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let clones = {
            let sql = format!("{} WHERE mother_plant_id = ?1 ORDER BY id ASC", Self::PLANT_SELECT);
            let mut stmt = conn.prepare(&sql)?;
            let rows = stmt.query_map(params![id], Self::map_plant_row)?;
            let mut list = Vec::new();
            for r in rows {
                list.push(Self::hydrate_plant(&conn, r?)?);
            }
            list
        };

        Ok(Some(PlantDetail {
            plant,
            stage_history,
            watering_logs,
            feeding_logs,
            pruning_logs,
            pest_logs,
            ipm_logs,
            transplant_logs,
            harvest_logs,
            curing_jars,
            photos,
            clones,
        }))
    }

    pub fn create_plant(&self, req: CreatePlantRequest) -> rusqlite::Result<Plant> {
        let now = Utc::now().to_rfc3339();
        let stage = req.stage.unwrap_or_else(|| "vegetacion".to_string());
        let stage_started = req.stage_started_at.unwrap_or_else(|| now.clone());
        let id = {
            let conn = self.conn.lock().unwrap();
            conn.execute(
                "INSERT INTO plants (zone_id, name, strain, breeder, plant_type, x, y, size, stage, stage_started_at,
                                     estimated_flower_weeks, pot_liters, pot_type, substrate, is_mother, mother_plant_id,
                                     watering_cooldown_hours, feeding_cooldown_hours, needs_pruning, pruning_notes, notes, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21, ?22)",
                params![
                    req.zone_id,
                    req.name,
                    req.strain.unwrap_or_default(),
                    req.breeder.unwrap_or_default(),
                    req.plant_type.unwrap_or_else(|| "hibrida".to_string()),
                    req.x.unwrap_or(200.0),
                    req.y.unwrap_or(200.0),
                    req.size.unwrap_or(62.0),
                    stage,
                    stage_started,
                    req.estimated_flower_weeks.unwrap_or(9),
                    req.pot_liters.unwrap_or(11.0),
                    req.pot_type.unwrap_or_else(|| "geotextil".to_string()),
                    req.substrate.unwrap_or_else(|| "tierra".to_string()),
                    if req.is_mother.unwrap_or(false) { 1 } else { 0 },
                    req.mother_plant_id,
                    req.watering_cooldown_hours.unwrap_or(48.0),
                    req.feeding_cooldown_hours.unwrap_or(168.0),
                    if req.needs_pruning.unwrap_or(false) { 1 } else { 0 },
                    req.pruning_notes.unwrap_or_default(),
                    req.notes.unwrap_or_default(),
                    now
                ],
            )?;
            let pid = conn.last_insert_rowid();
            conn.execute(
                "INSERT INTO stage_history (plant_id, stage, started_at, ended_at) VALUES (?1, ?2, ?3, NULL)",
                params![pid, stage, stage_started],
            )?;
            pid
        };
        Ok(self.get_plant(id)?.unwrap())
    }

    pub fn update_plant(&self, id: i64, req: UpdatePlantRequest) -> rusqlite::Result<Option<Plant>> {
        let Some(ex) = self.get_plant(id)? else {
            return Ok(None);
        };
        {
            let conn = self.conn.lock().unwrap();
            conn.execute(
                "UPDATE plants SET
                    zone_id=?1, name=?2, strain=?3, breeder=?4, plant_type=?5,
                    x=?6, y=?7, size=?8, estimated_flower_weeks=?9, pot_liters=?10,
                    pot_type=?11, substrate=?12, is_mother=?13, mother_plant_id=?14,
                    archived=?15, cycle_name=?16,
                    watering_cooldown_hours=?17, feeding_cooldown_hours=?18,
                    needs_pruning=?19, pruning_notes=?20, notes=?21
                 WHERE id=?22",
                params![
                    req.zone_id.unwrap_or(ex.zone_id),
                    req.name.unwrap_or(ex.name),
                    req.strain.unwrap_or(ex.strain),
                    req.breeder.unwrap_or(ex.breeder),
                    req.plant_type.unwrap_or(ex.plant_type),
                    req.x.unwrap_or(ex.x),
                    req.y.unwrap_or(ex.y),
                    req.size.unwrap_or(ex.size),
                    req.estimated_flower_weeks.unwrap_or(ex.estimated_flower_weeks),
                    req.pot_liters.unwrap_or(ex.pot_liters),
                    req.pot_type.unwrap_or(ex.pot_type),
                    req.substrate.unwrap_or(ex.substrate),
                    if req.is_mother.unwrap_or(ex.is_mother) { 1 } else { 0 },
                    req.mother_plant_id.or(ex.mother_plant_id),
                    if req.archived.unwrap_or(ex.archived) { 1 } else { 0 },
                    req.cycle_name.unwrap_or(ex.cycle_name),
                    req.watering_cooldown_hours.unwrap_or(ex.watering_cooldown_hours),
                    req.feeding_cooldown_hours.unwrap_or(ex.feeding_cooldown_hours),
                    if req.needs_pruning.unwrap_or(ex.needs_pruning) { 1 } else { 0 },
                    req.pruning_notes.unwrap_or(ex.pruning_notes),
                    req.notes.unwrap_or(ex.notes),
                    id
                ],
            )?;
        }
        self.get_plant(id)
    }

    pub fn update_plant_position(&self, id: i64, req: UpdatePositionRequest) -> rusqlite::Result<Option<Plant>> {
        {
            let conn = self.conn.lock().unwrap();
            let affected = if let Some(zid) = req.zone_id {
                conn.execute(
                    "UPDATE plants SET x = ?1, y = ?2, zone_id = ?3, size = COALESCE(?4, size) WHERE id = ?5",
                    params![req.x, req.y, zid, req.size, id],
                )?
            } else {
                conn.execute(
                    "UPDATE plants SET x = ?1, y = ?2, size = COALESCE(?3, size) WHERE id = ?4",
                    params![req.x, req.y, req.size, id],
                )?
            };
            if affected == 0 {
                return Ok(None);
            }
        }
        self.get_plant(id)
    }

    pub fn add_plant_photo(&self, id: i64, photo_path: &str, caption: &str) -> rusqlite::Result<Option<Plant>> {
        let Some(p) = self.get_plant(id)? else {
            return Ok(None);
        };
        {
            let conn = self.conn.lock().unwrap();
            let now = Utc::now().to_rfc3339();
            conn.execute("UPDATE plants SET photo_path = ?1 WHERE id = ?2", params![photo_path, id])?;
            conn.execute(
                "INSERT INTO plant_photos (plant_id, taken_at, stage, stage_week, photo_path, caption)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, now, p.stage, p.stage_week, photo_path, caption],
            )?;
        }
        self.get_plant(id)
    }

    pub fn delete_plant(&self, id: i64) -> rusqlite::Result<bool> {
        let conn = self.conn.lock().unwrap();
        Ok(conn.execute("DELETE FROM plants WHERE id = ?1", params![id])? > 0)
    }

    pub fn change_stage(&self, id: i64, req: ChangeStageRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let now = req.started_at.unwrap_or_else(|| Utc::now().to_rfc3339());
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "UPDATE stage_history SET ended_at = ?1 WHERE plant_id = ?2 AND ended_at IS NULL",
                params![now, id],
            )?;
            conn.execute(
                "INSERT INTO stage_history (plant_id, stage, started_at, ended_at) VALUES (?1, ?2, ?3, NULL)",
                params![id, req.stage, now],
            )?;
            conn.execute(
                "UPDATE plants SET stage = ?1, stage_started_at = ?2 WHERE id = ?3",
                params![req.stage, now, id],
            )?;
        }
        self.get_plant_detail(id)
    }

    pub fn log_watering(&self, id: i64, req: CreateWateringRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let ts = req.watered_at.unwrap_or_else(|| Utc::now().to_rfc3339());
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "INSERT INTO watering_logs (plant_id, watered_at, amount_ml, ph, ec, runoff_ph, runoff_ec, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![id, ts, req.amount_ml, req.ph, req.ec, req.runoff_ph, req.runoff_ec, req.notes.unwrap_or_default()],
            )?;
        }
        self.get_plant_detail(id)
    }

    pub fn log_feeding(&self, id: i64, req: CreateFeedingRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let ts = req.fed_at.unwrap_or_else(|| Utc::now().to_rfc3339());
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "INSERT INTO feeding_logs (plant_id, fed_at, product_name, dose, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![id, ts, req.product_name, req.dose.unwrap_or_default(), req.notes.unwrap_or_default()],
            )?;
            if let (Some(pid), Some(ml)) = (req.product_id, req.used_ml) {
                conn.execute(
                    "UPDATE products SET stock_ml = MAX(0, stock_ml - ?1) WHERE id = ?2",
                    params![ml.max(0.0), pid],
                )?;
            }
        }
        self.get_plant_detail(id)
    }

    pub fn log_pruning(&self, id: i64, req: CreatePruningRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let ts = req.pruned_at.unwrap_or_else(|| Utc::now().to_rfc3339());
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "INSERT INTO pruning_logs (plant_id, pruned_at, prune_type, notes) VALUES (?1, ?2, ?3, ?4)",
                params![id, ts, req.prune_type, req.notes.unwrap_or_default()],
            )?;
            if req.clear_needs_pruning.unwrap_or(true) {
                conn.execute("UPDATE plants SET needs_pruning = 0 WHERE id = ?1", params![id])?;
            }
        }
        self.get_plant_detail(id)
    }

    pub fn set_needs_pruning(&self, id: i64, req: NeedsPruningRequest) -> rusqlite::Result<Option<Plant>> {
        {
            let conn = self.conn.lock().unwrap();
            let affected = conn.execute(
                "UPDATE plants SET needs_pruning = ?1, pruning_notes = COALESCE(?2, pruning_notes) WHERE id = ?3",
                params![if req.needs_pruning { 1 } else { 0 }, req.pruning_notes, id],
            )?;
            if affected == 0 {
                return Ok(None);
            }
        }
        self.get_plant(id)
    }

    pub fn list_pests(&self, plant_id: i64) -> rusqlite::Result<Vec<PestLog>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, plant_id, reported_at, pest_type, severity, treatment, status, notes
             FROM pest_logs WHERE plant_id = ?1 ORDER BY reported_at DESC, id DESC",
        )?;
        let rows = stmt.query_map(params![plant_id], |r| {
            Ok(PestLog {
                id: r.get(0)?, plant_id: r.get(1)?, reported_at: r.get(2)?, pest_type: r.get(3)?,
                severity: r.get(4)?, treatment: r.get(5)?, status: r.get(6)?, notes: r.get(7)?,
            })
        })?;
        rows.collect()
    }

    pub fn create_pest(&self, plant_id: i64, req: CreatePestRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let ts = req.reported_at.unwrap_or_else(|| Utc::now().to_rfc3339());
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![plant_id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "INSERT INTO pest_logs (plant_id, reported_at, pest_type, severity, treatment, status, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![
                    plant_id, ts, req.pest_type,
                    req.severity.unwrap_or_else(|| "media".to_string()),
                    req.treatment.unwrap_or_default(),
                    req.status.unwrap_or_else(|| "activa".to_string()),
                    req.notes.unwrap_or_default()
                ],
            )?;
        }
        self.get_plant_detail(plant_id)
    }

    pub fn update_pest(&self, plant_id: i64, pest_id: i64, req: UpdatePestRequest) -> rusqlite::Result<Option<PlantDetail>> {
        {
            let conn = self.conn.lock().unwrap();
            let existing: Option<PestLog> = conn
                .query_row(
                    "SELECT id, plant_id, reported_at, pest_type, severity, treatment, status, notes
                     FROM pest_logs WHERE id = ?1 AND plant_id = ?2",
                    params![pest_id, plant_id],
                    |r| {
                        Ok(PestLog {
                            id: r.get(0)?, plant_id: r.get(1)?, reported_at: r.get(2)?, pest_type: r.get(3)?,
                            severity: r.get(4)?, treatment: r.get(5)?, status: r.get(6)?, notes: r.get(7)?,
                        })
                    },
                )
                .optional()?;
            let Some(ex) = existing else {
                return Ok(None);
            };
            conn.execute(
                "UPDATE pest_logs SET pest_type=?1, severity=?2, treatment=?3, status=?4, notes=?5
                 WHERE id=?6 AND plant_id=?7",
                params![
                    req.pest_type.unwrap_or(ex.pest_type),
                    req.severity.unwrap_or(ex.severity),
                    req.treatment.unwrap_or(ex.treatment),
                    req.status.unwrap_or(ex.status),
                    req.notes.unwrap_or(ex.notes),
                    pest_id, plant_id
                ],
            )?;
        }
        self.get_plant_detail(plant_id)
    }

    // ---------------- IPM / TRANSPLANTS / HARVEST / CURING ----------------

    pub fn log_ipm(&self, plant_id: i64, req: CreateIpmRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let now = Utc::now();
        let next_due = req
            .repeat_every_days
            .filter(|&d| d > 0)
            .map(|d| (now + Duration::days(d)).to_rfc3339());
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![plant_id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "INSERT INTO ipm_logs (plant_id, applied_at, product_name, method, next_due_at, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![
                    plant_id,
                    now.to_rfc3339(),
                    req.product_name,
                    req.method.unwrap_or_else(|| "foliar".to_string()),
                    next_due,
                    req.notes.unwrap_or_default()
                ],
            )?;
        }
        self.get_plant_detail(plant_id)
    }

    pub fn log_transplant(&self, plant_id: i64, req: CreateTransplantRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let Some(p) = self.get_plant(plant_id)? else {
            return Ok(None);
        };
        let pot_type = req.pot_type.unwrap_or(p.pot_type);
        let substrate = req.substrate.unwrap_or(p.substrate);
        {
            let conn = self.conn.lock().unwrap();
            conn.execute(
                "INSERT INTO transplant_logs (plant_id, transplanted_at, from_pot_liters, to_pot_liters, pot_type, substrate, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![plant_id, Utc::now().to_rfc3339(), p.pot_liters, req.to_pot_liters, pot_type, substrate, req.notes.unwrap_or_default()],
            )?;
            conn.execute(
                "UPDATE plants SET pot_liters=?1, pot_type=?2, substrate=?3 WHERE id=?4",
                params![req.to_pot_liters, pot_type, substrate, plant_id],
            )?;
        }
        self.get_plant_detail(plant_id)
    }

    pub fn log_harvest(&self, plant_id: i64, req: CreateHarvestRequest) -> rusqlite::Result<Option<PlantDetail>> {
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![plant_id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "INSERT INTO harvest_logs (plant_id, harvested_at, wet_weight_g, dry_weight_g, trim_weight_g,
                                           trichomes_clear_pct, trichomes_cloudy_pct, trichomes_amber_pct, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                params![
                    plant_id, Utc::now().to_rfc3339(),
                    req.wet_weight_g, req.dry_weight_g, req.trim_weight_g,
                    req.trichomes_clear_pct, req.trichomes_cloudy_pct, req.trichomes_amber_pct,
                    req.notes.unwrap_or_default()
                ],
            )?;
        }
        self.get_plant_detail(plant_id)
    }

    fn list_curing_jars_inner(conn: &Connection, plant_id: Option<i64>) -> rusqlite::Result<Vec<CuringJar>> {
        let now = Utc::now();
        let map_jar = |r: &rusqlite::Row| -> rusqlite::Result<CuringJar> {
            let started_at: String = r.get(3)?;
            let last_burped_at: Option<String> = r.get(6)?;
            let interval_h: f64 = r.get(7)?;
            let ref_ts = last_burped_at.as_deref().unwrap_or(&started_at);
            let needs_burp = DateTime::parse_from_rfc3339(ref_ts)
                .map(|dt| (now - dt.with_timezone(&Utc)).num_minutes() as f64 >= interval_h * 60.0)
                .unwrap_or(false);
            Ok(CuringJar {
                id: r.get(0)?,
                plant_id: r.get(1)?,
                label: r.get(2)?,
                started_at,
                weight_g: r.get(4)?,
                internal_rh: r.get(5)?,
                last_burped_at,
                burp_interval_hours: interval_h,
                needs_burp,
                notes: r.get(8)?,
            })
        };

        if let Some(pid) = plant_id {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, label, started_at, weight_g, internal_rh, last_burped_at, burp_interval_hours, notes
                 FROM curing_jars WHERE plant_id = ?1 ORDER BY id DESC",
            )?;
            let rows = stmt.query_map(params![pid], map_jar)?;
            rows.collect()
        } else {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, label, started_at, weight_g, internal_rh, last_burped_at, burp_interval_hours, notes
                 FROM curing_jars ORDER BY id DESC",
            )?;
            let rows = stmt.query_map([], map_jar)?;
            rows.collect()
        }
    }

    pub fn create_curing_jar(&self, plant_id: i64, req: CreateCuringJarRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let now = Utc::now().to_rfc3339();
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row("SELECT COUNT(*) FROM plants WHERE id = ?1", params![plant_id], |r| r.get(0))?;
            if exists == 0 {
                return Ok(None);
            }
            conn.execute(
                "INSERT INTO curing_jars (plant_id, label, started_at, weight_g, internal_rh, last_burped_at, burp_interval_hours, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?3, ?6, ?7)",
                params![plant_id, req.label, now, req.weight_g, req.internal_rh, req.burp_interval_hours.unwrap_or(24.0), req.notes.unwrap_or_default()],
            )?;
        }
        self.get_plant_detail(plant_id)
    }

    pub fn burp_curing_jar(&self, jar_id: i64, req: BurpJarRequest) -> rusqlite::Result<bool> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "UPDATE curing_jars SET last_burped_at = ?1, internal_rh = COALESCE(?2, internal_rh), notes = COALESCE(?3, notes) WHERE id = ?4",
            params![Utc::now().to_rfc3339(), req.internal_rh, req.notes, jar_id],
        )?;
        Ok(affected > 0)
    }

    // ---------------- PRODUCTS & STOCK ----------------

    pub fn list_products(&self) -> rusqlite::Result<Vec<Product>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, brand, name, category, origin, method, allowed_in_flower, dose_vege_ml_l, dose_flora_ml_l, stock_ml, low_stock_ml, notes
             FROM products ORDER BY brand ASC, name ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Product {
                id: r.get(0)?, brand: r.get(1)?, name: r.get(2)?, category: r.get(3)?,
                origin: r.get(4)?, method: r.get(5)?, allowed_in_flower: r.get::<_, i64>(6)? != 0,
                dose_vege_ml_l: r.get(7)?, dose_flora_ml_l: r.get(8)?,
                stock_ml: r.get(9)?, low_stock_ml: r.get(10)?, notes: r.get(11)?,
            })
        })?;
        rows.collect()
    }

    pub fn create_product(&self, req: CreateProductRequest) -> rusqlite::Result<Product> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO products (brand, name, category, origin, method, allowed_in_flower, dose_vege_ml_l, dose_flora_ml_l, stock_ml, low_stock_ml, notes)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                req.brand, req.name, req.category,
                req.origin.unwrap_or_else(|| "organico".to_string()),
                req.method.unwrap_or_else(|| "riego".to_string()),
                if req.allowed_in_flower.unwrap_or(true) { 1 } else { 0 },
                req.dose_vege_ml_l.unwrap_or(0.0),
                req.dose_flora_ml_l.unwrap_or(0.0),
                req.stock_ml.unwrap_or(250.0),
                req.low_stock_ml.unwrap_or(50.0),
                req.notes.unwrap_or_default()
            ],
        )?;
        let id = conn.last_insert_rowid();
        conn.query_row(
            "SELECT id, brand, name, category, origin, method, allowed_in_flower, dose_vege_ml_l, dose_flora_ml_l, stock_ml, low_stock_ml, notes
             FROM products WHERE id = ?1",
            params![id],
            |r| {
                Ok(Product {
                    id: r.get(0)?, brand: r.get(1)?, name: r.get(2)?, category: r.get(3)?,
                    origin: r.get(4)?, method: r.get(5)?, allowed_in_flower: r.get::<_, i64>(6)? != 0,
                    dose_vege_ml_l: r.get(7)?, dose_flora_ml_l: r.get(8)?,
                    stock_ml: r.get(9)?, low_stock_ml: r.get(10)?, notes: r.get(11)?,
                })
            },
        )
    }

    // ---------------- TODAY CHECKLIST ----------------

    pub fn build_today_tasks(&self) -> rusqlite::Result<Vec<TodayTask>> {
        let zones = self.list_zones()?;
        let plants = self.list_plants(None, false)?;
        let products = self.list_products()?;
        let mut tasks = Vec::new();
        let now = Utc::now();

        let zone_name = |zid: i64| -> String {
            zones.iter().find(|z| z.id == zid).map(|z| z.name.clone()).unwrap_or_else(|| "Zona".into())
        };

        for p in &plants {
            let zn = zone_name(p.zone_id);
            if p.watering_cooldown.status == "overdue" {
                tasks.push(TodayTask {
                    kind: "water".into(),
                    priority: "high".into(),
                    plant_id: Some(p.id),
                    plant_name: Some(p.name.clone()),
                    zone_name: Some(zn.clone()),
                    title: format!("Regar {}", p.name),
                    detail: format!("Cooldown vencido · Sugerido ~{} ml ({}L {})", p.suggested_water_ml, p.pot_liters, p.pot_type),
                });
            } else if p.watering_cooldown.status == "soon" {
                tasks.push(TodayTask {
                    kind: "water".into(),
                    priority: "medium".into(),
                    plant_id: Some(p.id),
                    plant_name: Some(p.name.clone()),
                    zone_name: Some(zn.clone()),
                    title: format!("Próximo riego: {}", p.name),
                    detail: format!("Faltan {:.1}h · Sugerido ~{} ml", p.watering_cooldown.hours_remaining.unwrap_or(0.0), p.suggested_water_ml),
                });
            }

            if p.feeding_cooldown.status == "overdue" && !matches!(p.stage.as_str(), "lavado" | "secado" | "curado" | "cosechada") {
                tasks.push(TodayTask {
                    kind: "feed".into(),
                    priority: "medium".into(),
                    plant_id: Some(p.id),
                    plant_name: Some(p.name.clone()),
                    zone_name: Some(zn.clone()),
                    title: format!("Toca fertilizar {}", p.name),
                    detail: p.last_feeding.as_ref()
                        .map(|f| format!("Última comida: {} ({})", f.product_name, f.dose))
                        .unwrap_or_else(|| "Cooldown de comida cumplido".into()),
                });
            }

            if p.needs_pruning {
                tasks.push(TodayTask {
                    kind: "prune".into(),
                    priority: "medium".into(),
                    plant_id: Some(p.id),
                    plant_name: Some(p.name.clone()),
                    zone_name: Some(zn.clone()),
                    title: format!("Poda pendiente en {}", p.name),
                    detail: if p.pruning_notes.is_empty() { "Marcada para cortes/poda".into() } else { p.pruning_notes.clone() },
                });
            }

            if p.active_pests_count > 0 {
                tasks.push(TodayTask {
                    kind: "pest".into(),
                    priority: "high".into(),
                    plant_id: Some(p.id),
                    plant_name: Some(p.name.clone()),
                    zone_name: Some(zn.clone()),
                    title: format!("Revisar plaga activa en {}", p.name),
                    detail: format!("{} alerta(s) activa(s)", p.active_pests_count),
                });
            }

            // Key flowering milestone: Day 21 defoliation / lollipopping
            if p.stage == "floracion" && (20..=22).contains(&p.stage_days) {
                tasks.push(TodayTask {
                    kind: "milestone".into(),
                    priority: "low".into(),
                    plant_id: Some(p.id),
                    plant_name: Some(p.name.clone()),
                    zone_name: Some(zn.clone()),
                    title: format!("Día {} de flora en {} (hito día 21)", p.stage_days + 1, p.name),
                    detail: "Momento clásico para evaluar defoliación suave / limpieza de bajos.".into(),
                });
            }
        }

        // Due IPM preventives & Curing jars needing burp
        let conn = self.conn.lock().unwrap();
        {
            let mut stmt = conn.prepare(
                "SELECT i.plant_id, p.name, i.product_name, i.next_due_at
                 FROM ipm_logs i JOIN plants p ON p.id = i.plant_id
                 WHERE p.archived = 0 AND i.next_due_at IS NOT NULL",
            )?;
            let rows = stmt.query_map([], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, String>(2)?, r.get::<_, String>(3)?))
            })?;
            for row in rows.flatten() {
                if let Ok(dt) = DateTime::parse_from_rfc3339(&row.3) {
                    if dt.with_timezone(&Utc) <= now {
                        tasks.push(TodayTask {
                            kind: "ipm".into(),
                            priority: "medium".into(),
                            plant_id: Some(row.0),
                            plant_name: Some(row.1.clone()),
                            zone_name: None,
                            title: format!("Preventivo MIP en {}: {}", row.1, row.2),
                            detail: "Aplicación preventiva programada vencida.".into(),
                        });
                    }
                }
            }
        }

        let jars = Self::list_curing_jars_inner(&conn, None)?;
        for j in jars {
            if j.needs_burp {
                tasks.push(TodayTask {
                    kind: "burp".into(),
                    priority: "medium".into(),
                    plant_id: Some(j.plant_id),
                    plant_name: None,
                    zone_name: None,
                    title: format!("Ventilar frasco de curado: {}", j.label),
                    detail: format!("Abrir 10-15 min (burping) · HR interna: {}", j.internal_rh.map(|v| format!("{}%", v)).unwrap_or_else(|| "—".into())),
                });
            }
        }

        for prod in products {
            if prod.stock_ml <= prod.low_stock_ml {
                tasks.push(TodayTask {
                    kind: "stock".into(),
                    priority: "low".into(),
                    plant_id: None,
                    plant_name: None,
                    zone_name: None,
                    title: format!("Poco stock: {} {}", prod.brand, prod.name),
                    detail: format!("Quedan {:.0} ml", prod.stock_ml),
                });
            }
        }

        Ok(tasks)
    }

    // ---------------- TUYA CONFIG ----------------

    pub fn get_tuya_config(&self) -> rusqlite::Result<Option<TuyaConfigRecord>> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT id, client_id, client_secret, region_url, uid, home_id, cached_access_token, token_expires_at
             FROM tuya_config WHERE id = 1",
            [],
            |r| {
                Ok(TuyaConfigRecord {
                    id: r.get(0)?, client_id: r.get(1)?, client_secret: r.get(2)?,
                    region_url: r.get(3)?, uid: r.get(4)?, home_id: r.get(5)?,
                    cached_access_token: r.get(6)?, token_expires_at: r.get(7)?,
                })
            },
        )
        .optional()
    }

    pub fn upsert_tuya_config(&self, req: UpdateTuyaConfigRequest) -> rusqlite::Result<TuyaConfigRecord> {
        let existing = self.get_tuya_config()?;
        let client_id = req.client_id.filter(|s| !s.trim().is_empty()).or_else(|| existing.as_ref().map(|e| e.client_id.clone())).unwrap_or_default();
        let client_secret = req.client_secret.filter(|s| !s.trim().is_empty()).or_else(|| existing.as_ref().map(|e| e.client_secret.clone())).unwrap_or_default();
        let region_url = req.region_url.filter(|s| !s.trim().is_empty()).or_else(|| existing.as_ref().map(|e| e.region_url.clone())).unwrap_or_else(|| "https://openapi.tuyaus.com".to_string());
        let uid = req.uid.or_else(|| existing.as_ref().map(|e| e.uid.clone())).unwrap_or_default();
        let home_id = req.home_id.or_else(|| existing.as_ref().map(|e| e.home_id.clone())).unwrap_or_default();

        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO tuya_config (id, client_id, client_secret, region_url, uid, home_id, cached_access_token, token_expires_at)
             VALUES (1, ?1, ?2, ?3, ?4, ?5, NULL, NULL)
             ON CONFLICT(id) DO UPDATE SET
                client_id = excluded.client_id, client_secret = excluded.client_secret,
                region_url = excluded.region_url, uid = excluded.uid, home_id = excluded.home_id,
                cached_access_token = NULL, token_expires_at = NULL",
            params![client_id, client_secret, region_url, uid, home_id],
        )?;
        drop(conn);
        Ok(self.get_tuya_config()?.unwrap())
    }

    pub fn save_tuya_token(&self, token: Option<&str>, expires_at_ms: Option<i64>) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE tuya_config SET cached_access_token = ?1, token_expires_at = ?2 WHERE id = 1",
            params![token, expires_at_ms],
        )?;
        Ok(())
    }
}
