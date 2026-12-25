import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  CloudRain,
  Droplets,
  FlaskConical,
  Package,
  RefreshCw,
  Scissors,
  ShieldAlert,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import { api } from '../api';
import type { TodayTask, WeatherSnapshot } from '../types';

interface TodayPanelProps {
  weather: WeatherSnapshot | null;
  onClose: () => void;
  onOpenPlant: (plantId: number) => void;
  onOpenWeather: () => void;
}

export function TodayPanel({ weather, onClose, onOpenPlant, onOpenWeather }: TodayPanelProps) {
  const [tasks, setTasks] = useState<TodayTask[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setTasks(await api.getToday());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const iconFor = (kind: string) => {
    switch (kind) {
      case 'water': return <Droplets size={16} />;
      case 'feed': return <FlaskConical size={16} />;
      case 'prune': return <Scissors size={16} />;
      case 'pest': return <Bug size={16} />;
      case 'ipm': return <ShieldAlert size={16} />;
      case 'burp': return <Wind size={16} />;
      case 'stock': return <Package size={16} />;
      default: return <Sparkles size={16} />;
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="drawer-title-row">
            <div className="plant-avatar"><CheckCircle2 size={22} /></div>
            <div>
              <h2>Hoy toca</h2>
              <p className="muted">Checklist unificada de todas tus zonas</p>
            </div>
          </div>
          <div className="drawer-header-actions">
            <button type="button" className="btn-icon" onClick={load} title="Actualizar">
              <RefreshCw size={16} />
            </button>
            <button type="button" className="btn-icon" onClick={onClose} title="Cerrar">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          {/* Weather predictive alerts summary */}
          {weather && (
            <div className="card">
              <div className="card-header-row">
                <h3><CloudRain size={15} /> Clima en {weather.city_name}</h3>
                <button type="button" className="btn btn-xs btn-ghost" onClick={onOpenWeather}>
                  Ver detalle
                </button>
              </div>
              <div className="muted small">
                Ahora: <b>{weather.current_temp_c}°C</b> · HR <b>{weather.current_rh_pct}%</b> · VPD{' '}
                <b>{weather.current_vpd_kpa} kPa</b> ({weather.current_description})
              </div>
              {weather.alerts.length > 0 ? (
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
              ) : (
                <div className="alert alert-ok mt-12">
                  Sin alertas climáticas críticas para las próximas 24h.
                </div>
              )}
            </div>
          )}

          {loading ? (
            <div className="drawer-loading">Analizando tus plantas...</div>
          ) : tasks.length === 0 ? (
            <div className="card">
              <div className="alert alert-ok">
                <CheckCircle2 size={18} />
                <div>
                  <b>¡Todo al día!</b> No tenés riegos vencidos, plagas activas ni frascos pendientes por ventilar.
                </div>
              </div>
            </div>
          ) : (
            <div className="log-list">
              {tasks.map((t, i) => (
                <div
                  key={i}
                  className={`card task-card task-${t.priority}`}
                  onClick={() => {
                    if (t.plant_id) {
                      onOpenPlant(t.plant_id);
                      onClose();
                    }
                  }}
                  style={{ cursor: t.plant_id ? 'pointer' : 'default' }}
                >
                  <div className="card-header-row">
                    <span className="task-title">
                      {iconFor(t.kind)} {t.title}
                    </span>
                    {t.zone_name && <span className="badge">{t.zone_name}</span>}
                  </div>
                  <div className="muted small">{t.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
