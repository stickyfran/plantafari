export type PlantStage = 'vegetacion' | 'floracion' | 'secado' | 'curado' | 'cosechada';

export type ElementType = 'wall' | 'light' | 'fan' | 'door' | 'table' | 'rect' | 'label';

export interface PhotoperiodStatus {
  should_be_on: boolean;
  next_change_time: string;
  minutes_until_change: number;
  label: string;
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
  light_hours_per_day: number;
  light_on_time: string;
  light_off_time: string;
  tuya_on_scene_id: string | null;
  tuya_off_scene_id: string | null;
  tuya_device_id: string | null;
  auto_schedule_enabled: boolean;
  created_at: string;
  elements: ZoneElement[];
  photoperiod: PhotoperiodStatus;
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
