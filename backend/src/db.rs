use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use std::path::Path;
use std::sync::{Arc, Mutex};

use crate::models::*;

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

    fn migrate(&self) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS zones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                width REAL NOT NULL DEFAULT 1000,
                height REAL NOT NULL DEFAULT 700,
                light_hours_per_day REAL NOT NULL DEFAULT 18,
                light_on_time TEXT NOT NULL DEFAULT '06:00',
                light_off_time TEXT NOT NULL DEFAULT '00:00',
                tuya_on_scene_id TEXT,
                tuya_off_scene_id TEXT,
                tuya_device_id TEXT,
                auto_schedule_enabled INTEGER NOT NULL DEFAULT 0,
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

            CREATE TABLE IF NOT EXISTS plants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                zone_id INTEGER NOT NULL REFERENCES zones(id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                strain TEXT NOT NULL DEFAULT '',
                breeder TEXT NOT NULL DEFAULT '',
                plant_type TEXT NOT NULL DEFAULT 'hibrida',
                x REAL NOT NULL DEFAULT 200,
                y REAL NOT NULL DEFAULT 200,
                size REAL NOT NULL DEFAULT 56,
                stage TEXT NOT NULL DEFAULT 'vegetacion',
                stage_started_at TEXT NOT NULL,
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
            ",
        )?;
        Ok(())
    }

    fn seed_if_empty(&self) -> rusqlite::Result<()> {
        let conn = self.conn.lock().unwrap();
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM zones", [], |r| r.get(0))?;
        if count == 0 {
            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO zones (name, width, height, light_hours_per_day, light_on_time, light_off_time, auto_schedule_enabled, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7)",
                params!["Carpa Flora", 900.0, 620.0, 12.0, "18:00", "06:00", now],
            )?;
            let zone_id = conn.last_insert_rowid();
            // Add basic starter walls & light for visual orientation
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
        Ok(())
    }

    // ---------------- ZONES ----------------

    pub fn list_zones(&self) -> rusqlite::Result<Vec<Zone>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, name, width, height, light_hours_per_day, light_on_time, light_off_time,
                    tuya_on_scene_id, tuya_off_scene_id, tuya_device_id, auto_schedule_enabled, created_at
             FROM zones ORDER BY id ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            let light_hours: f64 = r.get(4)?;
            let on_time: String = r.get(5)?;
            let off_time: String = r.get(6)?;
            let photoperiod = compute_photoperiod(light_hours, &on_time, &off_time);
            Ok(Zone {
                id: r.get(0)?,
                name: r.get(1)?,
                width: r.get(2)?,
                height: r.get(3)?,
                light_hours_per_day: light_hours,
                light_on_time: on_time,
                light_off_time: off_time,
                tuya_on_scene_id: r.get(7)?,
                tuya_off_scene_id: r.get(8)?,
                tuya_device_id: r.get(9)?,
                auto_schedule_enabled: r.get::<_, i64>(10)? != 0,
                created_at: r.get(11)?,
                elements: Vec::new(),
                photoperiod,
            })
        })?;

        let mut zones: Vec<Zone> = rows.collect::<Result<_, _>>()?;
        for z in &mut zones {
            z.elements = Self::get_zone_elements_inner(&conn, z.id)?;
        }
        Ok(zones)
    }

    pub fn get_zone(&self, id: i64) -> rusqlite::Result<Option<Zone>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, name, width, height, light_hours_per_day, light_on_time, light_off_time,
                    tuya_on_scene_id, tuya_off_scene_id, tuya_device_id, auto_schedule_enabled, created_at
             FROM zones WHERE id = ?1",
        )?;
        let zone = stmt
            .query_row(params![id], |r| {
                let light_hours: f64 = r.get(4)?;
                let on_time: String = r.get(5)?;
                let off_time: String = r.get(6)?;
                let photoperiod = compute_photoperiod(light_hours, &on_time, &off_time);
                Ok(Zone {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    width: r.get(2)?,
                    height: r.get(3)?,
                    light_hours_per_day: light_hours,
                    light_on_time: on_time,
                    light_off_time: off_time,
                    tuya_on_scene_id: r.get(7)?,
                    tuya_off_scene_id: r.get(8)?,
                    tuya_device_id: r.get(9)?,
                    auto_schedule_enabled: r.get::<_, i64>(10)? != 0,
                    created_at: r.get(11)?,
                    elements: Vec::new(),
                    photoperiod,
                })
            })
            .optional()?;
        if let Some(mut z) = zone {
            z.elements = Self::get_zone_elements_inner(&conn, z.id)?;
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
                "INSERT INTO zones (name, width, height, light_hours_per_day, light_on_time, light_off_time,
                                    tuya_on_scene_id, tuya_off_scene_id, tuya_device_id, auto_schedule_enabled, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    req.name,
                    req.width.unwrap_or(900.0),
                    req.height.unwrap_or(620.0),
                    req.light_hours_per_day.unwrap_or(18.0),
                    req.light_on_time.unwrap_or_else(|| "06:00".to_string()),
                    req.light_off_time.unwrap_or_else(|| "00:00".to_string()),
                    req.tuya_on_scene_id,
                    req.tuya_off_scene_id,
                    req.tuya_device_id,
                    if req.auto_schedule_enabled.unwrap_or(false) { 1 } else { 0 },
                    now
                ],
            )?;
            conn.last_insert_rowid()
        };
        Ok(self.get_zone(id)?.unwrap())
    }

    pub fn update_zone(&self, id: i64, req: UpdateZoneRequest) -> rusqlite::Result<Option<Zone>> {
        let Some(existing) = self.get_zone(id)? else {
            return Ok(None);
        };
        {
            let conn = self.conn.lock().unwrap();
            conn.execute(
                "UPDATE zones SET
                    name = ?1, width = ?2, height = ?3, light_hours_per_day = ?4,
                    light_on_time = ?5, light_off_time = ?6,
                    tuya_on_scene_id = ?7, tuya_off_scene_id = ?8, tuya_device_id = ?9,
                    auto_schedule_enabled = ?10
                 WHERE id = ?11",
                params![
                    req.name.unwrap_or(existing.name),
                    req.width.unwrap_or(existing.width),
                    req.height.unwrap_or(existing.height),
                    req.light_hours_per_day.unwrap_or(existing.light_hours_per_day),
                    req.light_on_time.unwrap_or(existing.light_on_time),
                    req.light_off_time.unwrap_or(existing.light_off_time),
                    req.tuya_on_scene_id.or(existing.tuya_on_scene_id),
                    req.tuya_off_scene_id.or(existing.tuya_off_scene_id),
                    req.tuya_device_id.or(existing.tuya_device_id),
                    if req.auto_schedule_enabled.unwrap_or(existing.auto_schedule_enabled) { 1 } else { 0 },
                    id
                ],
            )?;
        }
        self.get_zone(id)
    }

    pub fn delete_zone(&self, id: i64) -> rusqlite::Result<bool> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute("DELETE FROM zones WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    // ---------------- ZONE ELEMENTS ----------------

    pub fn create_zone_element(
        &self,
        zone_id: i64,
        req: CreateZoneElementRequest,
    ) -> rusqlite::Result<ZoneElement> {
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
                updated.element_type,
                updated.x,
                updated.y,
                updated.width,
                updated.height,
                updated.rotation,
                updated.label,
                updated.style_json,
                elem_id,
                zone_id
            ],
        )?;
        Ok(Some(updated))
    }

    pub fn delete_zone_element(&self, zone_id: i64, elem_id: i64) -> rusqlite::Result<bool> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "DELETE FROM zone_elements WHERE id = ?1 AND zone_id = ?2",
            params![elem_id, zone_id],
        )?;
        Ok(affected > 0)
    }

    // ---------------- PLANTS ----------------

    fn hydrate_plant(conn: &Connection, mut p: Plant) -> rusqlite::Result<Plant> {
        let last_watering: Option<WateringLog> = conn
            .query_row(
                "SELECT id, plant_id, watered_at, amount_ml, ph, ec, notes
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
                        notes: r.get(6)?,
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
        Ok(p)
    }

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
            watering_cooldown_hours: r.get(11)?,
            feeding_cooldown_hours: r.get(12)?,
            needs_pruning: r.get::<_, i64>(13)? != 0,
            pruning_notes: r.get(14)?,
            notes: r.get(15)?,
            photo_path: r.get(16)?,
            created_at: r.get(17)?,
            watering_cooldown: placeholder_cd.clone(),
            feeding_cooldown: placeholder_cd,
            last_watering: None,
            last_feeding: None,
            last_pruning: None,
            active_pests_count: 0,
        })
    }

    pub fn list_plants(&self, zone_id: Option<i64>) -> rusqlite::Result<Vec<Plant>> {
        let conn = self.conn.lock().unwrap();
        let mut plants = Vec::new();
        if let Some(zid) = zone_id {
            let mut stmt = conn.prepare(
                "SELECT id, zone_id, name, strain, breeder, plant_type, x, y, size, stage, stage_started_at,
                        watering_cooldown_hours, feeding_cooldown_hours, needs_pruning, pruning_notes, notes, photo_path, created_at
                 FROM plants WHERE zone_id = ?1 ORDER BY id ASC",
            )?;
            let rows = stmt.query_map(params![zid], Self::map_plant_row)?;
            for row in rows {
                plants.push(Self::hydrate_plant(&conn, row?)?);
            }
        } else {
            let mut stmt = conn.prepare(
                "SELECT id, zone_id, name, strain, breeder, plant_type, x, y, size, stage, stage_started_at,
                        watering_cooldown_hours, feeding_cooldown_hours, needs_pruning, pruning_notes, notes, photo_path, created_at
                 FROM plants ORDER BY id ASC",
            )?;
            let rows = stmt.query_map([], Self::map_plant_row)?;
            for row in rows {
                plants.push(Self::hydrate_plant(&conn, row?)?);
            }
        }
        Ok(plants)
    }

    pub fn get_plant(&self, id: i64) -> rusqlite::Result<Option<Plant>> {
        let conn = self.conn.lock().unwrap();
        let plant = conn
            .query_row(
                "SELECT id, zone_id, name, strain, breeder, plant_type, x, y, size, stage, stage_started_at,
                        watering_cooldown_hours, feeding_cooldown_hours, needs_pruning, pruning_notes, notes, photo_path, created_at
                 FROM plants WHERE id = ?1",
                params![id],
                Self::map_plant_row,
            )
            .optional()?;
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
                Ok(StageHistory {
                    id: r.get(0)?,
                    plant_id: r.get(1)?,
                    stage: r.get(2)?,
                    started_at: r.get(3)?,
                    ended_at: r.get(4)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let watering_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, watered_at, amount_ml, ph, ec, notes FROM watering_logs WHERE plant_id = ?1 ORDER BY watered_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(WateringLog {
                    id: r.get(0)?,
                    plant_id: r.get(1)?,
                    watered_at: r.get(2)?,
                    amount_ml: r.get(3)?,
                    ph: r.get(4)?,
                    ec: r.get(5)?,
                    notes: r.get(6)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let feeding_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, fed_at, product_name, dose, notes FROM feeding_logs WHERE plant_id = ?1 ORDER BY fed_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(FeedingLog {
                    id: r.get(0)?,
                    plant_id: r.get(1)?,
                    fed_at: r.get(2)?,
                    product_name: r.get(3)?,
                    dose: r.get(4)?,
                    notes: r.get(5)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let pruning_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, pruned_at, prune_type, notes FROM pruning_logs WHERE plant_id = ?1 ORDER BY pruned_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(PruningLog {
                    id: r.get(0)?,
                    plant_id: r.get(1)?,
                    pruned_at: r.get(2)?,
                    prune_type: r.get(3)?,
                    notes: r.get(4)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        let pest_logs = {
            let mut stmt = conn.prepare(
                "SELECT id, plant_id, reported_at, pest_type, severity, treatment, status, notes FROM pest_logs WHERE plant_id = ?1 ORDER BY reported_at DESC, id DESC LIMIT 50",
            )?;
            let rows = stmt.query_map(params![id], |r| {
                Ok(PestLog {
                    id: r.get(0)?,
                    plant_id: r.get(1)?,
                    reported_at: r.get(2)?,
                    pest_type: r.get(3)?,
                    severity: r.get(4)?,
                    treatment: r.get(5)?,
                    status: r.get(6)?,
                    notes: r.get(7)?,
                })
            })?;
            rows.collect::<Result<Vec<_>, _>>()?
        };

        Ok(Some(PlantDetail {
            plant,
            stage_history,
            watering_logs,
            feeding_logs,
            pruning_logs,
            pest_logs,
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
                                     watering_cooldown_hours, feeding_cooldown_hours, needs_pruning, pruning_notes, notes, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)",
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
                    x=?6, y=?7, size=?8, watering_cooldown_hours=?9, feeding_cooldown_hours=?10,
                    needs_pruning=?11, pruning_notes=?12, notes=?13
                 WHERE id=?14",
                params![
                    req.zone_id.unwrap_or(ex.zone_id),
                    req.name.unwrap_or(ex.name),
                    req.strain.unwrap_or(ex.strain),
                    req.breeder.unwrap_or(ex.breeder),
                    req.plant_type.unwrap_or(ex.plant_type),
                    req.x.unwrap_or(ex.x),
                    req.y.unwrap_or(ex.y),
                    req.size.unwrap_or(ex.size),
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

    pub fn update_plant_position(
        &self,
        id: i64,
        req: UpdatePositionRequest,
    ) -> rusqlite::Result<Option<Plant>> {
        {
            let conn = self.conn.lock().unwrap();
            let affected = if let Some(zid) = req.zone_id {
                if let Some(sz) = req.size {
                    conn.execute(
                        "UPDATE plants SET x = ?1, y = ?2, zone_id = ?3, size = ?4 WHERE id = ?5",
                        params![req.x, req.y, zid, sz, id],
                    )?
                } else {
                    conn.execute(
                        "UPDATE plants SET x = ?1, y = ?2, zone_id = ?3 WHERE id = ?4",
                        params![req.x, req.y, zid, id],
                    )?
                }
            } else if let Some(sz) = req.size {
                conn.execute(
                    "UPDATE plants SET x = ?1, y = ?2, size = ?3 WHERE id = ?4",
                    params![req.x, req.y, sz, id],
                )?
            } else {
                conn.execute(
                    "UPDATE plants SET x = ?1, y = ?2 WHERE id = ?3",
                    params![req.x, req.y, id],
                )?
            };
            if affected == 0 {
                return Ok(None);
            }
        }
        self.get_plant(id)
    }

    pub fn set_plant_photo(&self, id: i64, photo_path: &str) -> rusqlite::Result<Option<Plant>> {
        {
            let conn = self.conn.lock().unwrap();
            let affected = conn.execute(
                "UPDATE plants SET photo_path = ?1 WHERE id = ?2",
                params![photo_path, id],
            )?;
            if affected == 0 {
                return Ok(None);
            }
        }
        self.get_plant(id)
    }

    pub fn delete_plant(&self, id: i64) -> rusqlite::Result<bool> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute("DELETE FROM plants WHERE id = ?1", params![id])?;
        Ok(affected > 0)
    }

    pub fn change_stage(&self, id: i64, req: ChangeStageRequest) -> rusqlite::Result<Option<PlantDetail>> {
        let now = req.started_at.unwrap_or_else(|| Utc::now().to_rfc3339());
        {
            let conn = self.conn.lock().unwrap();
            let exists: i64 = conn.query_row(
                "SELECT COUNT(*) FROM plants WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )?;
            if exists == 0 {
                return Ok(None);
            }
            // Close active stage history record
            conn.execute(
                "UPDATE stage_history SET ended_at = ?1 WHERE plant_id = ?2 AND ended_at IS NULL",
                params![now, id],
            )?;
            // Insert new stage history record
            conn.execute(
                "INSERT INTO stage_history (plant_id, stage, started_at, ended_at) VALUES (?1, ?2, ?3, NULL)",
                params![id, req.stage, now],
            )?;
            // Update plant current stage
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
                "INSERT INTO watering_logs (plant_id, watered_at, amount_ml, ph, ec, notes)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![id, ts, req.amount_ml, req.ph, req.ec, req.notes.unwrap_or_default()],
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
                params![
                    id,
                    ts,
                    req.product_name,
                    req.dose.unwrap_or_default(),
                    req.notes.unwrap_or_default()
                ],
            )?;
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
                "INSERT INTO pruning_logs (plant_id, pruned_at, prune_type, notes)
                 VALUES (?1, ?2, ?3, ?4)",
                params![id, ts, req.prune_type, req.notes.unwrap_or_default()],
            )?;
            if req.clear_needs_pruning.unwrap_or(true) {
                conn.execute(
                    "UPDATE plants SET needs_pruning = 0 WHERE id = ?1",
                    params![id],
                )?;
            }
        }
        self.get_plant_detail(id)
    }

    pub fn set_needs_pruning(&self, id: i64, req: NeedsPruningRequest) -> rusqlite::Result<Option<Plant>> {
        {
            let conn = self.conn.lock().unwrap();
            let affected = if let Some(notes) = req.pruning_notes {
                conn.execute(
                    "UPDATE plants SET needs_pruning = ?1, pruning_notes = ?2 WHERE id = ?3",
                    params![if req.needs_pruning { 1 } else { 0 }, notes, id],
                )?
            } else {
                conn.execute(
                    "UPDATE plants SET needs_pruning = ?1 WHERE id = ?2",
                    params![if req.needs_pruning { 1 } else { 0 }, id],
                )?
            };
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
                id: r.get(0)?,
                plant_id: r.get(1)?,
                reported_at: r.get(2)?,
                pest_type: r.get(3)?,
                severity: r.get(4)?,
                treatment: r.get(5)?,
                status: r.get(6)?,
                notes: r.get(7)?,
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
                    plant_id,
                    ts,
                    req.pest_type,
                    req.severity.unwrap_or_else(|| "media".to_string()),
                    req.treatment.unwrap_or_default(),
                    req.status.unwrap_or_else(|| "activa".to_string()),
                    req.notes.unwrap_or_default()
                ],
            )?;
        }
        self.get_plant_detail(plant_id)
    }

    pub fn update_pest(
        &self,
        plant_id: i64,
        pest_id: i64,
        req: UpdatePestRequest,
    ) -> rusqlite::Result<Option<PlantDetail>> {
        {
            let conn = self.conn.lock().unwrap();
            let existing: Option<PestLog> = conn
                .query_row(
                    "SELECT id, plant_id, reported_at, pest_type, severity, treatment, status, notes
                     FROM pest_logs WHERE id = ?1 AND plant_id = ?2",
                    params![pest_id, plant_id],
                    |r| {
                        Ok(PestLog {
                            id: r.get(0)?,
                            plant_id: r.get(1)?,
                            reported_at: r.get(2)?,
                            pest_type: r.get(3)?,
                            severity: r.get(4)?,
                            treatment: r.get(5)?,
                            status: r.get(6)?,
                            notes: r.get(7)?,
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
                    pest_id,
                    plant_id
                ],
            )?;
        }
        self.get_plant_detail(plant_id)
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
                    id: r.get(0)?,
                    client_id: r.get(1)?,
                    client_secret: r.get(2)?,
                    region_url: r.get(3)?,
                    uid: r.get(4)?,
                    home_id: r.get(5)?,
                    cached_access_token: r.get(6)?,
                    token_expires_at: r.get(7)?,
                })
            },
        )
        .optional()
    }

    pub fn upsert_tuya_config(&self, req: UpdateTuyaConfigRequest) -> rusqlite::Result<TuyaConfigRecord> {
        let existing = self.get_tuya_config()?;
        let client_id = req
            .client_id
            .filter(|s| !s.trim().is_empty())
            .or_else(|| existing.as_ref().map(|e| e.client_id.clone()))
            .unwrap_or_default();
        let client_secret = req
            .client_secret
            .filter(|s| !s.trim().is_empty())
            .or_else(|| existing.as_ref().map(|e| e.client_secret.clone()))
            .unwrap_or_default();
        let region_url = req
            .region_url
            .filter(|s| !s.trim().is_empty())
            .or_else(|| existing.as_ref().map(|e| e.region_url.clone()))
            .unwrap_or_else(|| "https://openapi.tuyaus.com".to_string());
        let uid = req
            .uid
            .or_else(|| existing.as_ref().map(|e| e.uid.clone()))
            .unwrap_or_default();
        let home_id = req
            .home_id
            .or_else(|| existing.as_ref().map(|e| e.home_id.clone()))
            .unwrap_or_default();

        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO tuya_config (id, client_id, client_secret, region_url, uid, home_id, cached_access_token, token_expires_at)
             VALUES (1, ?1, ?2, ?3, ?4, ?5, NULL, NULL)
             ON CONFLICT(id) DO UPDATE SET
                client_id = excluded.client_id,
                client_secret = excluded.client_secret,
                region_url = excluded.region_url,
                uid = excluded.uid,
                home_id = excluded.home_id,
                cached_access_token = NULL,
                token_expires_at = NULL",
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
