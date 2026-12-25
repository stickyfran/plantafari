export type PlantStage =
  | 'germinacion'
  | 'esqueje'
  | 'vegetacion'
  | 'pre_flora'
  | 'floracion'
  | 'lavado'
  | 'secado'
  | 'curado'
  | 'cosechada';

export type ElementType = 'wall' | 'light' | 'fan' | 'door' | 'table' | 'rect' | 'label';
export type MapOverlay = 'riego' | 'etapa' | 'salud' | 'maceta';

export interface PhotoperiodStatus {
  should_be_on: boolean;
  next_change_time: string;
  minutes_until_change: number;
  label: string;
}

export interface ClimateLog {
  id: number;
  zone_id: number;
  recorded_at: string;
  temp_c: number;
  rh_pct: number;
  vpd_kpa: number;
  source: string;
}

export interface ZoneElement {
  id: number;
  zone_id: number;
  element_type: ElementType | string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  label: string;
  style_json: string;
}

export interface Zone {
  id: number;
  name: string;
  width: number;
  height: number;
  is_outdoor: boolean;
  light_hours_per_day: number;
  light_on_time: string;
  light_off_time: string;
  tuya_on_scene_id: string | null;
  tuya_off_scene_id: string | null;
  tuya_device_id: string | null;
  tuya_sensor_device_id: string | null;
  auto_schedule_enabled: boolean;
  ppfd: number | null;
  light_height_cm: number | null;
  dimmer_pct: number | null;
  light_watts: number;
  kwh_price: number;
  created_at: string;
  elements: ZoneElement[];
  photoperiod: PhotoperiodStatus;
  dli: number | null;
  monthly_kwh: number;
  monthly_cost: number;
  latest_climate: ClimateLog | null;
}

export interface CooldownInfo {
  status: 'ok' | 'soon' | 'overdue' | 'never' | string;
  cooldown_hours: number;
  last_at: string | null;
  hours_since: number | null;
  hours_remaining: number | null;
}

export interface WateringLog {
  id: number;
  plant_id: number;
  watered_at: string;
  amount_ml: number | null;
  ph: number | null;
  ec: number | null;
  runoff_ph: number | null;
  runoff_ec: number | null;
  notes: string;
}

export interface FeedingLog {
  id: number;
  plant_id: number;
  fed_at: string;
  product_name: string;
  dose: string;
  notes: string;
}

export interface PruningLog {
  id: number;
  plant_id: number;
  pruned_at: string;
  prune_type: string;
  notes: string;
}

export interface PestLog {
  id: number;
  plant_id: number;
  reported_at: string;
  pest_type: string;
  severity: string;
  treatment: string;
  status: 'activa' | 'controlada' | 'resuelta' | string;
  notes: string;
}

export interface IpmLog {
  id: number;
  plant_id: number;
  applied_at: string;
  product_name: string;
  method: string;
  next_due_at: string | null;
  notes: string;
}

export interface TransplantLog {
  id: number;
  plant_id: number;
  transplanted_at: string;
  from_pot_liters: number;
  to_pot_liters: number;
  pot_type: string;
  substrate: string;
  notes: string;
}

export interface HarvestLog {
  id: number;
  plant_id: number;
  harvested_at: string;
  wet_weight_g: number | null;
  dry_weight_g: number | null;
  trim_weight_g: number | null;
  trichomes_clear_pct: number | null;
  trichomes_cloudy_pct: number | null;
  trichomes_amber_pct: number | null;
  notes: string;
}

export interface CuringJar {
  id: number;
  plant_id: number;
  label: string;
  started_at: string;
  weight_g: number | null;
  internal_rh: number | null;
  last_burped_at: string | null;
  burp_interval_hours: number;
  needs_burp: boolean;
  notes: string;
}

export interface PlantPhoto {
  id: number;
  plant_id: number;
  taken_at: string;
  stage: string;
  stage_week: number;
  photo_path: string;
  caption: string;
}

export interface StageHistory {
  id: number;
  plant_id: number;
  stage: PlantStage | string;
  started_at: string;
  ended_at: string | null;
}

export interface Plant {
  id: number;
  zone_id: number;
  name: string;
  strain: string;
  breeder: string;
  plant_type: string;
  x: number;
  y: number;
  size: number;
  stage: PlantStage | string;
  stage_started_at: string;
  stage_days: number;
  stage_week: number;
  estimated_flower_weeks: number;
  flower_progress_pct: number | null;
  estimated_harvest_date: string | null;
  pot_liters: number;
  pot_type: string;
  substrate: string;
  suggested_water_ml: number;
  optimal_ph: [number, number];
  is_mother: boolean;
  mother_plant_id: number | null;
  archived: boolean;
  cycle_name: string;
  watering_cooldown_hours: number;
  feeding_cooldown_hours: number;
  needs_pruning: boolean;
  pruning_notes: string;
  notes: string;
  photo_path: string | null;
  created_at: string;
  watering_cooldown: CooldownInfo;
  feeding_cooldown: CooldownInfo;
  last_watering: WateringLog | null;
  last_feeding: FeedingLog | null;
  last_pruning: PruningLog | null;
  active_pests_count: number;
}

export interface PlantDetail extends Plant {
  stage_history: StageHistory[];
  watering_logs: WateringLog[];
  feeding_logs: FeedingLog[];
  pruning_logs: PruningLog[];
  pest_logs: PestLog[];
  ipm_logs: IpmLog[];
  transplant_logs: TransplantLog[];
  harvest_logs: HarvestLog[];
  curing_jars: CuringJar[];
  photos: PlantPhoto[];
  clones: Plant[];
}

export interface Product {
  id: number;
  brand: string;
  name: string;
  category: string;
  origin: string;
  method: string;
  allowed_in_flower: boolean;
  dose_vege_ml_l: number;
  dose_flora_ml_l: number;
  stock_ml: number;
  low_stock_ml: number;
  notes: string;
}

export interface TodayTask {
  kind: string;
  priority: 'high' | 'medium' | 'low' | string;
  plant_id: number | null;
  plant_name: string | null;
  zone_name: string | null;
  title: string;
  detail: string;
}

export interface WeatherAlert {
  severity: 'info' | 'warn' | 'danger' | string;
  category: string;
  title: string;
  advice: string;
}

export interface HourlyForecastPoint {
  time: string;
  temp_c: number;
  rh_pct: number;
  precip_prob: number;
  precip_mm: number;
  wind_kmh: number;
  vpd_kpa: number;
}

export interface WeatherSnapshot {
  city_name: string;
  latitude: number;
  longitude: number;
  fetched_at: string;
  current_temp_c: number;
  current_rh_pct: number;
  current_wind_kmh: number;
  current_precip_mm: number;
  current_weather_code: number;
  current_description: string;
  current_vpd_kpa: number;
  max_temp_24h: number;
  min_temp_24h: number;
  max_rh_24h: number;
  max_precip_prob_24h: number;
  total_precip_24h_mm: number;
  max_wind_24h_kmh: number;
  next_24h: HourlyForecastPoint[];
  alerts: WeatherAlert[];
}

export interface GeoSearchResult {
  name: string;
  admin1: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface PestGuideEntry {
  id: string;
  name: string;
  category: string;
  symptoms: string;
  treatments: string;
  allowed_in_flower: boolean;
  apply_every_days: number;
  cycles: number;
}

export interface StrainCatalogEntry {
  name: string;
  breeder: string;
  plant_type: string;
  dominance: string;
  flower_weeks: number;
}

export interface TuyaStatus {
  configured: boolean;
  source: string;
  client_id_masked: string | null;
  has_secret: boolean;
  region_url: string;
  uid: string;
  home_id: string;
  token_cached: boolean;
}
