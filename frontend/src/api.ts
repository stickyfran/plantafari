import type {
  ClimateLog,
  GeoSearchResult,
  PestGuideEntry,
  Plant,
  PlantDetail,
  Product,
  StrainCatalogEntry,
  TodayTask,
  TuyaStatus,
  WeatherSnapshot,
  Zone,
  ZoneElement,
} from './types';

const OFFLINE_QUEUE_KEY = 'plantafari_offline_queue_v1';

interface QueuedOp {
  url: string;
  method: string;
  body?: string;
  queuedAt: number;
}

export function getOfflineQueueCount(): number {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedOp[]).length : 0;
  } catch {
    return 0;
  }
}

function enqueueOffline(url: string, method: string, body?: string) {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const list: QueuedOp[] = raw ? JSON.parse(raw) : [];
    list.push({ url, method, body, queuedAt: Date.now() });
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('plantafari:queue-changed'));
  } catch {
    // ignore storage errors
  }
}

export async function flushOfflineQueue(): Promise<number> {
  let synced = 0;
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return 0;
    const list: QueuedOp[] = JSON.parse(raw);
    if (list.length === 0) return 0;
    const remaining: QueuedOp[] = [];
    for (const op of list) {
      try {
        const res = await fetch(op.url, {
          method: op.method,
          headers: { 'Content-Type': 'application/json' },
          body: op.body,
        });
        if (res.ok || res.status < 500) {
          synced++;
        } else {
          remaining.push(op);
        }
      } catch {
        remaining.push(op);
      }
    }
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    window.dispatchEvent(new CustomEvent('plantafari:queue-changed'));
  } catch {
    // ignore
  }
  return synced;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const method = (options?.method || 'GET').toUpperCase();
  const isMutation = method !== 'GET' && !(options?.body instanceof FormData);

  if (isMutation && typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOffline(url, method, typeof options?.body === 'string' ? options.body : undefined);
    throw new Error('Sin conexión: acción guardada en cola offline para sincronizar al volver.');
  }

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...options?.headers,
      },
      ...options,
    });
  } catch (err) {
    if (isMutation) {
      enqueueOffline(url, method, typeof options?.body === 'string' ? options.body : undefined);
      throw new Error('Sin conexión con el servidor: guardado en cola offline.');
    }
    throw err;
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Error HTTP ${res.status}`);
  }
  return data as T;
}

export const api = {
  // Today & Knowledge
  getToday: () => request<TodayTask[]>('/api/today'),
  getPestGuide: () => request<PestGuideEntry[]>('/api/knowledge/pests'),
  getStrainCatalog: () => request<StrainCatalogEntry[]>('/api/knowledge/strains'),

  // Weather
  getWeather: (refresh = false) =>
    request<WeatherSnapshot>(`/api/weather${refresh ? '?refresh=true' : ''}`),
  searchWeatherCity: (q: string) =>
    request<GeoSearchResult[]>(`/api/weather/search?q=${encodeURIComponent(q)}`),
  updateWeatherSettings: (body: { city_name: string; latitude: number; longitude: number; timezone: string }) =>
    request<unknown>('/api/weather/settings', { method: 'PUT', body: JSON.stringify(body) }),

  // Products
  listProducts: () => request<Product[]>('/api/products'),
  createProduct: (body: Partial<Product> & { brand: string; name: string; category: string }) =>
    request<Product>('/api/products', { method: 'POST', body: JSON.stringify(body) }),

  // Zones & Climate
  listZones: () => request<Zone[]>('/api/zones'),
  createZone: (body: Partial<Zone> & { name: string }) =>
    request<Zone>('/api/zones', { method: 'POST', body: JSON.stringify(body) }),
  updateZone: (id: number, body: Partial<Zone>) =>
    request<Zone>(`/api/zones/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteZone: (id: number) =>
    request<void>(`/api/zones/${id}`, { method: 'DELETE' }),
  listZoneClimate: (zoneId: number) => request<ClimateLog[]>(`/api/zones/${zoneId}/climate`),
  logZoneClimate: (zoneId: number, body: { temp_c: number; rh_pct: number; leaf_offset_c?: number }) =>
    request<ClimateLog>(`/api/zones/${zoneId}/climate`, { method: 'POST', body: JSON.stringify(body) }),
  syncZoneTuyaSensor: (zoneId: number) =>
    request<ClimateLog>(`/api/zones/${zoneId}/climate/sync-tuya`, { method: 'POST' }),

  // Zone elements
  createElement: (zoneId: number, body: Partial<ZoneElement> & { element_type: string; x: number; y: number }) =>
    request<ZoneElement>(`/api/zones/${zoneId}/elements`, { method: 'POST', body: JSON.stringify(body) }),
  updateElement: (zoneId: number, elemId: number, body: Partial<ZoneElement>) =>
    request<ZoneElement>(`/api/zones/${zoneId}/elements/${elemId}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteElement: (zoneId: number, elemId: number) =>
    request<void>(`/api/zones/${zoneId}/elements/${elemId}`, { method: 'DELETE' }),

  // Plants & Bulk
  listPlants: (zoneId?: number, includeArchived = false) => {
    const params = new URLSearchParams();
    if (zoneId) params.set('zone_id', String(zoneId));
    if (includeArchived) params.set('include_archived', 'true');
    const qs = params.toString();
    return request<Plant[]>(`/api/plants${qs ? `?${qs}` : ''}`);
  },
  bulkAction: (body: Record<string, unknown>) =>
    request<{ ok: boolean; updated: number }>('/api/plants/bulk', { method: 'POST', body: JSON.stringify(body) }),
  getPlantDetail: (id: number) => request<PlantDetail>(`/api/plants/${id}`),
  createPlant: (body: Record<string, unknown>) =>
    request<Plant>('/api/plants', { method: 'POST', body: JSON.stringify(body) }),
  updatePlant: (id: number, body: Record<string, unknown>) =>
    request<Plant>(`/api/plants/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  updatePlantPosition: (id: number, body: { x: number; y: number; zone_id?: number; size?: number }) =>
    request<Plant>(`/api/plants/${id}/position`, { method: 'PATCH', body: JSON.stringify(body) }),
  uploadPlantPhoto: (id: number, file: File, caption = '') => {
    const form = new FormData();
    form.append('photo', file);
    if (caption) form.append('caption', caption);
    return request<Plant>(`/api/plants/${id}/photo`, { method: 'POST', body: form });
  },
  deletePlant: (id: number) =>
    request<void>(`/api/plants/${id}`, { method: 'DELETE' }),

  // Plant actions
  waterPlant: (
    id: number,
    body: {
      amount_ml?: number | null;
      ph?: number | null;
      ec?: number | null;
      runoff_ph?: number | null;
      runoff_ec?: number | null;
      notes?: string;
    },
  ) => request<PlantDetail>(`/api/plants/${id}/water`, { method: 'POST', body: JSON.stringify(body) }),
  feedPlant: (
    id: number,
    body: { product_name: string; dose?: string; notes?: string; product_id?: number; used_ml?: number },
  ) => request<PlantDetail>(`/api/plants/${id}/feed`, { method: 'POST', body: JSON.stringify(body) }),
  changeStage: (id: number, body: { stage: string; started_at?: string }) =>
    request<PlantDetail>(`/api/plants/${id}/stage`, { method: 'POST', body: JSON.stringify(body) }),
  logPruning: (id: number, body: { prune_type: string; notes?: string; clear_needs_pruning?: boolean }) =>
    request<PlantDetail>(`/api/plants/${id}/pruning`, { method: 'POST', body: JSON.stringify(body) }),
  setNeedsPruning: (id: number, body: { needs_pruning: boolean; pruning_notes?: string }) =>
    request<Plant>(`/api/plants/${id}/needs-pruning`, { method: 'PATCH', body: JSON.stringify(body) }),
  createPest: (id: number, body: { pest_type: string; severity?: string; treatment?: string; status?: string; notes?: string }) =>
    request<PlantDetail>(`/api/plants/${id}/pests`, { method: 'POST', body: JSON.stringify(body) }),
  updatePest: (id: number, pestId: number, body: { status?: string; treatment?: string; severity?: string; notes?: string }) =>
    request<PlantDetail>(`/api/plants/${id}/pests/${pestId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  logIpm: (id: number, body: { product_name: string; method?: string; repeat_every_days?: number; notes?: string }) =>
    request<PlantDetail>(`/api/plants/${id}/ipm`, { method: 'POST', body: JSON.stringify(body) }),
  logTransplant: (id: number, body: { to_pot_liters: number; pot_type?: string; substrate?: string; notes?: string }) =>
    request<PlantDetail>(`/api/plants/${id}/transplant`, { method: 'POST', body: JSON.stringify(body) }),
  logHarvest: (id: number, body: Record<string, unknown>) =>
    request<PlantDetail>(`/api/plants/${id}/harvest`, { method: 'POST', body: JSON.stringify(body) }),
  createCuringJar: (id: number, body: Record<string, unknown>) =>
    request<PlantDetail>(`/api/plants/${id}/jars`, { method: 'POST', body: JSON.stringify(body) }),
  burpJar: (jarId: number, body: { internal_rh?: number | null; notes?: string }) =>
    request<{ ok: boolean }>(`/api/jars/${jarId}/burp`, { method: 'POST', body: JSON.stringify(body) }),

  // Tuya / Lights
  getTuyaStatus: () => request<TuyaStatus>('/api/tuya/status'),
  updateTuyaConfig: (body: { client_id?: string; client_secret?: string; region_url?: string; uid?: string; home_id?: string }) =>
    request<TuyaStatus>('/api/tuya/config', { method: 'PUT', body: JSON.stringify(body) }),
  getTuyaHomes: (uid?: string) =>
    request<unknown[]>(`/api/tuya/homes${uid ? `?uid=${encodeURIComponent(uid)}` : ''}`),
  getTuyaScenes: (homeId?: string) =>
    request<unknown[]>(`/api/tuya/scenes${homeId ? `?home_id=${encodeURIComponent(homeId)}` : ''}`),
  triggerTuyaScene: (sceneId: string) =>
    request<{ ok: boolean }>(`/api/tuya/scenes/${encodeURIComponent(sceneId)}/trigger`, { method: 'POST' }),
  controlZoneLights: (zoneId: number, action: 'on' | 'off') =>
    request<{ ok: boolean }>(`/api/zones/${zoneId}/lights`, { method: 'POST', body: JSON.stringify({ action }) }),
};

export function formatRelativeDate(iso: string | null | undefined): string {
  if (!iso) return 'Nunca';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffMs = Date.now() - d.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Recién';
  if (mins < 60) return `Hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Hace ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `Hace ${days}d (${d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })})`;
}

export function formatHours(h: number | null | undefined): string {
  if (h === null || h === undefined) return '—';
  const abs = Math.abs(h);
  if (abs < 24) return `${Math.round(abs * 10) / 10}h`;
  const days = Math.floor(abs / 24);
  const rem = Math.round(abs % 24);
  return rem > 0 ? `${days}d ${rem}h` : `${days}d`;
}

export function formatMinutes(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}
