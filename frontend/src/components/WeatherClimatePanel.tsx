import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CloudSun,
  Droplets,
  MapPin,
  RefreshCw,
  Search,
  Thermometer,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import type { ClimateLog, GeoSearchResult, WeatherSnapshot, Zone } from '../types';

interface WeatherClimatePanelProps {
  weather: WeatherSnapshot | null;
  zones: Zone[];
  activeZoneId: number | null;
  onClose: () => void;
  onWeatherUpdated: (snap: WeatherSnapshot) => void;
  onZonesChanged: () => void;
}

export function WeatherClimatePanel({
  weather,
  zones,
  activeZoneId,
  onClose,
  onWeatherUpdated,
  onZonesChanged,
}: WeatherClimatePanelProps) {
  const [cityQuery, setCityQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoSearchResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [selectedZoneId, setSelectedZoneId] = useState<number>(activeZoneId ?? zones[0]?.id ?? 0);
  const [climateLogs, setClimateLogs] = useState<ClimateLog[]>([]);
  const [tempInput, setTempInput] = useState('24.5');
  const [rhInput, setRhInput] = useState('55');

  const selectedZone = zones.find((z) => z.id === selectedZoneId) ?? zones[0] ?? null;

  useEffect(() => {
    if (!selectedZone) return;
    api.listZoneClimate(selectedZone.id).then(setClimateLogs).catch(() => {});
  }, [selectedZone?.id]);

  const handleRefreshWeather = async () => {
    setBusy(true);
    setErr(null);
    try {
      const snap = await api.getWeather(true);
      onWeatherUpdated(snap);
      setMsg('Clima actualizado desde Open-Meteo.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSearchCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cityQuery.trim().length < 2) return;
    setBusy(true);
    setErr(null);
    try {
      setSearchResults(await api.searchWeatherCity(cityQuery));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePickCity = async (c: GeoSearchResult) => {
    setBusy(true);
    setErr(null);
    try {
      const label = [c.name, c.admin1, c.country].filter(Boolean).join(', ');
      await api.updateWeatherSettings({
        city_name: label,
        latitude: c.latitude,
        longitude: c.longitude,
        timezone: c.timezone,
      });
      const snap = await api.getWeather(true);
      onWeatherUpdated(snap);
      setSearchResults([]);
      setCityQuery('');
      setMsg(`Ubicación actualizada a ${label}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUseBrowserGeo = () => {
    if (!navigator.geolocation) {
      setErr('Tu navegador no soporta geolocalización.');
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api.updateWeatherSettings({
            city_name: `Mi ubicación (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Argentina/Buenos_Aires',
          });
          const snap = await api.getWeather(true);
          onWeatherUpdated(snap);
          setMsg('Ubicación GPS actualizada.');
        } catch (e) {
          setErr((e as Error).message);
        } finally {
          setBusy(false);
        }
      },
      () => {
        setBusy(false);
        setErr('No se pudo obtener tu ubicación GPS.');
      },
    );
  };

  const handleLogClimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedZone) return;
    setBusy(true);
    setErr(null);
    try {
      await api.logZoneClimate(selectedZone.id, {
        temp_c: Number(tempInput),
        rh_pct: Number(rhInput),
        leaf_offset_c: -1.5,
      });
      setClimateLogs(await api.listZoneClimate(selectedZone.id));
      onZonesChanged();
      setMsg('Lectura guardada y VPD calculado.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSyncTuyaSensor = async () => {
    if (!selectedZone) return;
    setBusy(true);
    setErr(null);
    try {
      await api.syncZoneTuyaSensor(selectedZone.id);
      setClimateLogs(await api.listZoneClimate(selectedZone.id));
      onZonesChanged();
      setMsg('Sensor Tuya leído correctamente.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const vpdBadgeClass = (vpd: number) => {
    if (vpd < 0.45 || vpd > 1.75) return 'pill-overdue';
    if (vpd < 0.8 || vpd > 1.55) return 'pill-soon';
    return 'pill-ok';
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="drawer-title-row">
            <div className="plant-avatar"><CloudSun size={22} /></div>
            <div>
              <h2>Clima, VPD y Ambiente</h2>
              <p className="muted">Pronóstico automático + sensores de tus zonas</p>
            </div>
          </div>
          <div className="drawer-header-actions">
            <button type="button" className="btn-icon" onClick={handleRefreshWeather} disabled={busy} title="Refrescar clima">
              <RefreshCw size={16} />
            </button>
            <button type="button" className="btn-icon" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        <div className="drawer-body">
          {msg && <div className="alert alert-ok">{msg}</div>}
          {err && <div className="alert alert-err">{err}</div>}

          {/* External weather card */}
          {weather && (
            <div className="card">
              <div className="card-header-row">
                <h3><MapPin size={15} /> {weather.city_name}</h3>
                <span className={`pill ${vpdBadgeClass(weather.current_vpd_kpa)}`}>
                  VPD ext {weather.current_vpd_kpa} kPa
                </span>
              </div>

              <div className="weather-hero">
                <div>
                  <div className="weather-temp">{weather.current_temp_c.toFixed(1)}°C</div>
                  <div className="muted small">{weather.current_description}</div>
                </div>
                <div className="weather-stats">
                  <span><Droplets size={13} /> HR {weather.current_rh_pct}%</span>
                  <span><Wind size={13} /> {weather.current_wind_kmh} km/h</span>
                  <span>Máx/Mín 24h: {weather.max_temp_24h}° / {weather.min_temp_24h}°</span>
                  <span>Lluvia 24h: {weather.max_precip_prob_24h}% ({weather.total_precip_24h_mm} mm)</span>
                </div>
              </div>

              {weather.alerts.length > 0 && (
                <div className="log-list mt-12">
                  {weather.alerts.map((a, idx) => (
                    <div key={idx} className={`alert alert-${a.severity === 'danger' ? 'err' : a.severity === 'warn' ? 'warn' : 'ok'}`}>
                      <AlertTriangle size={15} style={{ flexShrink: 0 }} />
                      <div>
                        <b>{a.title}</b>
                        <div className="small">{a.advice}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Change city */}
              <form className="city-search mt-12" onSubmit={handleSearchCity}>
                <input
                  className="input input-sm"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Cambiar ciudad (ej. Córdoba, Rosario, Madrid)..."
                />
                <button type="submit" className="btn btn-sm btn-ghost" disabled={busy}>
                  <Search size={14} />
                </button>
                <button type="button" className="btn btn-sm btn-ghost" onClick={handleUseBrowserGeo} title="Usar GPS actual">
                  <MapPin size={14} />
                </button>
              </form>

              {searchResults.length > 0 && (
                <div className="log-list mt-12">
                  {searchResults.map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="log-item"
                      style={{ cursor: 'pointer', border: '1px solid var(--border)', color: 'inherit', width: '100%' }}
                      onClick={() => handlePickCity(c)}
                    >
                      <span>{c.name}, {c.admin1} ({c.country})</span>
                      <span className="muted small">Elegir</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Indoor zone climate & VPD + DLI + energy */}
          {selectedZone && (
            <div className="card">
              <div className="card-header-row">
                <h3><Thermometer size={15} /> Clima y Luz de Zona</h3>
                <select
                  className="input input-sm"
                  style={{ width: 'auto' }}
                  value={selectedZone.id}
                  onChange={(e) => setSelectedZoneId(Number(e.target.value))}
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.name}</option>
                  ))}
                </select>
              </div>

              {selectedZone.latest_climate && (
                <div className="kpi-grid" style={{ marginBottom: 10 }}>
                  <div className="card kpi-card">
                    <div className="kpi-label">Última lectura ({selectedZone.latest_climate.source})</div>
                    <div className="kpi-value">
                      {selectedZone.latest_climate.temp_c}°C · {selectedZone.latest_climate.rh_pct}%
                    </div>
                    <div className="kpi-sub">VPD: <b>{selectedZone.latest_climate.vpd_kpa} kPa</b></div>
                  </div>
                  <div className="card kpi-card">
                    <div className="kpi-label"><Zap size={13} /> Luz / Energía</div>
                    <div className="kpi-value">
                      {selectedZone.dli ? `DLI ${selectedZone.dli}` : 'Sin PPFD'}
                    </div>
                    <div className="kpi-sub">
                      {selectedZone.monthly_kwh} kWh/mes (~${selectedZone.monthly_cost})
                    </div>
                  </div>
                </div>
              )}

              <form className="form-grid" onSubmit={handleLogClimate}>
                <div className="form-row-2">
                  <label>
                    Temp (°C)
                    <input
                      type="number"
                      step="0.1"
                      className="input input-sm"
                      value={tempInput}
                      onChange={(e) => setTempInput(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Humedad (%)
                    <input
                      type="number"
                      step="1"
                      className="input input-sm"
                      value={rhInput}
                      onChange={(e) => setRhInput(e.target.value)}
                      required
                    />
                  </label>
                </div>
                <div className="form-row-2">
                  <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>
                    Registrar medición
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    disabled={busy || !selectedZone.tuya_sensor_device_id}
                    onClick={handleSyncTuyaSensor}
                    title={selectedZone.tuya_sensor_device_id ? 'Leer sensor Tuya' : 'Configurá el Device ID del sensor en la zona'}
                  >
                    Leer sensor Tuya
                  </button>
                </div>
              </form>

              {climateLogs.length > 0 && (
                <div className="log-list mt-12">
                  {climateLogs.slice(0, 8).map((c) => (
                    <div key={c.id} className="log-item">
                      <span>
                        <b>{c.temp_c}°C</b> · {c.rh_pct}% · <span className={`pill ${vpdBadgeClass(c.vpd_kpa)}`}>VPD {c.vpd_kpa}</span>
                      </span>
                      <span className="muted small">
                        {new Date(c.recorded_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
