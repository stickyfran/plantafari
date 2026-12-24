import type { Plant, PlantDetail, TuyaStatus, Zone, ZoneElement } from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options?.headers,
    },
    ...options,
  });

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
  // Zones
  listZones: () => request<Zone[]>('/api/zones'),
  createZone: (body: Partial<Zone> & { name: string }) =>
    request<Zone>('/api/zones', { method: 'POST', body: JSON.stringify(body) }),
  updateZone: (id: number, body: Partial<Zone>) =>
    request<Zone>(`/api/zones/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteZone: (id: number) =>
    request<void>(`/api/zones/${id}`, { method: 'DELETE' }),

  // Zone elements
  createElement: (zoneId: number, body: Partial<ZoneElement> & { element_type: string; x: number; y: number }) =>
    request<ZoneElement>(`/api/zones/${zoneId}/elements`, { method: 'POST', body: JSON.stringify(body) }),
  updateElement: (zoneId: number, elemId: number, body: Partial<ZoneElement>) =>
    request<ZoneElement>(`/api/zones/${zoneId}/elements/${elemId}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteElement: (zoneId: number, elemId: number) =>
    request<void>(`/api/zones/${zoneId}/elements/${elemId}`, { method: 'DELETE' }),

  // Plants
  listPlants: (zoneId?: number) =>
    request<Plant[]>(zoneId ? `/api/plants?zone_id=${zoneId}` : '/api/plants'),
  getPlantDetail: (id: number) => request<PlantDetail>(`/api/plants/${id}`),
  createPlant: (body: Record<string, unknown>) =>
    request<Plant>('/api/plants', { method: 'POST', body: JSON.stringify(body) }),
  updatePlant: (id: number, body: Record<string, unknown>) =>
    request<Plant>(`/api/plants/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  updatePlantPosition: (id: number, body: { x: number; y: number; zone_id?: number; size?: number }) =>
    request<Plant>(`/api/plants/${id}/position`, { method: 'PATCH', body: JSON.stringify(body) }),
  uploadPlantPhoto: (id: number, file: File) => {
    const form = new FormData();
    form.append('photo', file);
    return request<Plant>(`/api/plants/${id}/photo`, { method: 'POST', body: form });
  },
  deletePlant: (id: number) =>
    request<void>(`/api/plants/${id}`, { method: 'DELETE' }),

  // Plant actions
  waterPlant: (id: number, body: { amount_ml?: number | null; ph?: number | null; ec?: number | null; notes?: string }) =>
    request<PlantDetail>(`/api/plants/${id}/water`, { method: 'POST', body: JSON.stringify(body) }),
  feedPlant: (id: number, body: { product_name: string; dose?: string; notes?: string }) =>
    request<PlantDetail>(`/api/plants/${id}/feed`, { method: 'POST', body: JSON.stringify(body) }),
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
