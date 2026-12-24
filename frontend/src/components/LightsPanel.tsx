import React, { useEffect, useState } from 'react';
import { AlertTriangle, Clock, Power, RefreshCw, Settings, Sun, Moon, X } from 'lucide-react';
import { api, formatMinutes } from '../api';
import type { TuyaStatus, Zone } from '../types';

interface LightsPanelProps {
  zones: Zone[];
  onClose: () => void;
  onZonesChanged: () => void;
}

interface TuyaScene {
  scene_id?: string;
  id?: string;
  name?: string;
}

export function LightsPanel({ zones, onClose, onZonesChanged }: LightsPanelProps) {
  const [status, setStatus] = useState<TuyaStatus | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [scenes, setScenes] = useState<TuyaScene[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [cfgForm, setCfgForm] = useState({
    client_id: '',
    client_secret: '',
    region_url: 'https://openapi.tuyaus.com',
    uid: '',
    home_id: '',
  });

  const loadStatus = async () => {
    const s = await api.getTuyaStatus();
    setStatus(s);
    setCfgForm((prev) => ({
      ...prev,
      region_url: s.region_url || 'https://openapi.tuyaus.com',
      uid: s.uid || '',
      home_id: s.home_id || '',
    }));
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const updated = await api.updateTuyaConfig(cfgForm);
      setStatus(updated);
      setCfgForm((p) => ({ ...p, client_secret: '' }));
      setMsg('Credenciales guardadas en SQLite.');
      setShowConfig(false);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleFetchScenes = async () => {
    setBusy(true);
    setErr(null);
    try {
      const list = (await api.getTuyaScenes()) as TuyaScene[];
      setScenes(Array.isArray(list) ? list : []);
      setMsg(`Se cargaron ${Array.isArray(list) ? list.length : 0} escenas de SmartLife.`);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleZoneLight = async (zoneId: number, action: 'on' | 'off') => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await api.controlZoneLights(zoneId, action);
      setMsg(`Comando "${action.toUpperCase()}" enviado correctamente.`);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateZoneTuya = async (zone: Zone, patch: Partial<Zone>) => {
    setBusy(true);
    setErr(null);
    try {
      await api.updateZone(zone.id, patch);
      onZonesChanged();
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="drawer-title-row">
            <div className="plant-avatar"><Sun size={22} /></div>
            <div>
              <h2>Luces y Fotoperíodo</h2>
              <p className="muted">Horarios por zona + SmartLife / Tuya</p>
            </div>
          </div>
          <div className="drawer-header-actions">
            <button
              type="button"
              className="btn-icon"
              title="Ajustes Tuya/SmartLife"
              onClick={() => setShowConfig((v) => !v)}
            >
              <Settings size={17} />
            </button>
            <button type="button" className="btn-icon" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {msg && <div className="alert alert-ok">{msg}</div>}
          {err && <div className="alert alert-err">{err}</div>}

          {status && !status.configured && (
            <div className="alert alert-warn">
              <AlertTriangle size={16} />
              <div>
                <b>SmartLife / Tuya no configurado.</b> El resto de Plantafari funciona 100% normal.
                Podés cargar tus credenciales acá en Ajustes o en el archivo <code>.env</code>.
              </div>
              <button type="button" className="btn btn-xs btn-primary" onClick={() => setShowConfig(true)}>
                Configurar
              </button>
            </div>
          )}

          {showConfig && (
            <form className="card form-grid" onSubmit={handleSaveConfig}>
              <h3>Ajustes SmartLife / Tuya Cloud OpenAPI</h3>
              {status?.configured && (
                <p className="muted small">
                  Activo ({status.source}) · Client ID: <code>{status.client_id_masked}</code>
                </p>
              )}
              <label>
                Client ID (Access ID)
                <input
                  className="input"
                  value={cfgForm.client_id}
                  onChange={(e) => setCfgForm({ ...cfgForm, client_id: e.target.value })}
                  placeholder={status?.client_id_masked || 'Tu Tuya Client ID'}
                />
              </label>
              <label>
                Client Secret (Access Secret)
                <input
                  type="password"
                  className="input"
                  value={cfgForm.client_secret}
                  onChange={(e) => setCfgForm({ ...cfgForm, client_secret: e.target.value })}
                  placeholder={status?.has_secret ? '•••••••• (dejar vacío para mantener)' : 'Tu Tuya Client Secret'}
                />
              </label>
              <label>
                Region URL
                <select
                  className="input"
                  value={cfgForm.region_url}
                  onChange={(e) => setCfgForm({ ...cfgForm, region_url: e.target.value })}
                >
                  <option value="https://openapi.tuyaus.com">América (openapi.tuyaus.com)</option>
                  <option value="https://openapi.tuyaeu.com">Europa (openapi.tuyaeu.com)</option>
                  <option value="https://openapi.tuyacn.com">China (openapi.tuyacn.com)</option>
                  <option value="https://openapi.tuyain.com">India (openapi.tuyain.com)</option>
                </select>
              </label>
              <div className="form-row-2">
                <label>
                  UID (opcional)
                  <input
                    className="input"
                    value={cfgForm.uid}
                    onChange={(e) => setCfgForm({ ...cfgForm, uid: e.target.value })}
                  />
                </label>
                <label>
                  Home ID
                  <input
                    className="input"
                    value={cfgForm.home_id}
                    onChange={(e) => setCfgForm({ ...cfgForm, home_id: e.target.value })}
                  />
                </label>
              </div>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setShowConfig(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Guardar
                </button>
              </div>
            </form>
          )}

          {status?.configured && (
            <div className="card">
              <div className="card-header-row">
                <span>SmartLife conectado ({status.home_id || 'sin home_id'})</span>
                <button type="button" className="btn btn-xs btn-ghost" onClick={handleFetchScenes} disabled={busy}>
                  <RefreshCw size={13} /> Cargar escenas
                </button>
              </div>
              {scenes.length > 0 && (
                <div className="scenes-list mt-12">
                  {scenes.map((sc) => {
                    const sid = sc.scene_id || sc.id || '';
                    return (
                      <div key={sid} className="scene-chip">
                        <span>{sc.name || sid}</span>
                        <button
                          type="button"
                          className="btn btn-xs btn-primary"
                          disabled={busy}
                          onClick={() => api.triggerTuyaScene(sid).then(() => setMsg(`Escena "${sc.name}" ejecutada`)).catch((e) => setErr(e.message))}
                        >
                          Ejecutar
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Zones photoperiod & light controls */}
          {zones.map((z) => (
            <div key={z.id} className="card zone-light-card">
              <div className="card-header-row">
                <div>
                  <h3>{z.name}</h3>
                  <div className="muted small">
                    Fotoperíodo {z.photoperiod.label} ({z.light_on_time} → {z.light_off_time})
                  </div>
                </div>
                <span className={`pill ${z.photoperiod.should_be_on ? 'pill-light-on' : 'pill-light-off'}`}>
                  {z.photoperiod.should_be_on ? <Sun size={13} /> : <Moon size={13} />}
                  {z.photoperiod.should_be_on ? 'Luz ON' : 'Luz OFF'}
                </span>
              </div>

              <div className="photoperiod-countdown">
                <Clock size={14} />
                <span>
                  Próximo cambio a las <b>{z.photoperiod.next_change_time}</b> (en{' '}
                  {formatMinutes(z.photoperiod.minutes_until_change)})
                </span>
              </div>

              <div className="light-btn-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy || !status?.configured}
                  onClick={() => handleZoneLight(z.id, 'on')}
                >
                  <Power size={15} /> Prender luz
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={busy || !status?.configured}
                  onClick={() => handleZoneLight(z.id, 'off')}
                >
                  <Power size={15} /> Apagar luz
                </button>
              </div>

              <details className="zone-tuya-details">
                <summary>Vincular escena / enchufe SmartLife y auto-horario</summary>
                <div className="form-grid mt-12">
                  <div className="form-row-2">
                    <label>
                      Escena ON (ID)
                      <input
                        className="input input-sm"
                        defaultValue={z.tuya_on_scene_id || ''}
                        placeholder="scene_id encender"
                        onBlur={(e) => handleUpdateZoneTuya(z, { tuya_on_scene_id: e.target.value || null })}
                      />
                    </label>
                    <label>
                      Escena OFF (ID)
                      <input
                        className="input input-sm"
                        defaultValue={z.tuya_off_scene_id || ''}
                        placeholder="scene_id apagar"
                        onBlur={(e) => handleUpdateZoneTuya(z, { tuya_off_scene_id: e.target.value || null })}
                      />
                    </label>
                  </div>
                  <label>
                    Device ID (enchufe directo, opcional)
                    <input
                      className="input input-sm"
                      defaultValue={z.tuya_device_id || ''}
                      placeholder="Ej. eb12345..."
                      onBlur={(e) => handleUpdateZoneTuya(z, { tuya_device_id: e.target.value || null })}
                    />
                  </label>
                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={z.auto_schedule_enabled}
                      onChange={(e) =>
                        handleUpdateZoneTuya(z, { auto_schedule_enabled: e.target.checked })
                      }
                    />
                    <span>Encendido/apagado automático según fotoperíodo</span>
                  </label>
                </div>
              </details>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
}
