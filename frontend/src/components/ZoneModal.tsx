import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Zone } from '../types';

interface ZoneModalProps {
  zone?: Zone | null;
  onClose: () => void;
  onSave: (data: Partial<Zone> & { name: string }) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export function ZoneModal({ zone, onClose, onSave, onDelete }: ZoneModalProps) {
  const [name, setName] = useState(zone?.name ?? '');
  const [width, setWidth] = useState(String(zone?.width ?? 900));
  const [height, setHeight] = useState(String(zone?.height ?? 620));
  const [isOutdoor, setIsOutdoor] = useState(zone?.is_outdoor ?? false);
  const [lightHours, setLightHours] = useState(String(zone?.light_hours_per_day ?? 18));
  const [onTime, setOnTime] = useState(zone?.light_on_time ?? '06:00');
  const [offTime, setOffTime] = useState(zone?.light_off_time ?? '00:00');
  const [ppfd, setPpfd] = useState(zone?.ppfd ? String(zone.ppfd) : '');
  const [lightHeight, setLightHeight] = useState(zone?.light_height_cm ? String(zone.light_height_cm) : '');
  const [dimmer, setDimmer] = useState(zone?.dimmer_pct ? String(zone.dimmer_pct) : '');
  const [watts, setWatts] = useState(String(zone?.light_watts ?? 0));
  const [kwhPrice, setKwhPrice] = useState(String(zone?.kwh_price ?? 150));
  const [sensorId, setSensorId] = useState(zone?.tuya_sensor_device_id ?? '');
  const [busy, setBusy] = useState(false);

  const applyPreset = (hours: number, onT: string, offT: string) => {
    setLightHours(String(hours));
    setOnTime(onT);
    setOffTime(offT);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSave({
        name: name.trim(),
        width: Math.max(300, Number(width) || 900),
        height: Math.max(300, Number(height) || 620),
        is_outdoor: isOutdoor,
        light_hours_per_day: Math.max(0, Math.min(24, Number(lightHours) || 0)),
        light_on_time: onTime,
        light_off_time: offTime,
        ppfd: ppfd ? Number(ppfd) : null,
        light_height_cm: lightHeight ? Number(lightHeight) : null,
        dimmer_pct: dimmer ? Number(dimmer) : null,
        light_watts: Number(watts) || 0,
        kwh_price: Number(kwhPrice) || 150,
        tuya_sensor_device_id: sensorId.trim() || null,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{zone ? 'Editar espacio / zona' : 'Nuevo espacio / zona'}</h3>
          <button type="button" className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            Nombre del espacio *
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Carpa Vege, Carpa Flora, Patio, Secado"
              required
              autoFocus
            />
          </label>
          <label className="checkbox-row">
            <input type="checkbox" checked={isOutdoor} onChange={(e) => setIsOutdoor(e.target.checked)} />
            <span>Espacio exterior (Patio / Balcón — activa alertas de lluvia y viento)</span>
          </label>

          <div className="form-row-2">
            <label>
              Ancho del plano (px)
              <input type="number" className="input" min={300} max={3000} value={width} onChange={(e) => setWidth(e.target.value)} />
            </label>
            <label>
              Alto del plano (px)
              <input type="number" className="input" min={300} max={3000} value={height} onChange={(e) => setHeight(e.target.value)} />
            </label>
          </div>

          <div className="preset-row">
            <span className="muted small">Fotoperíodo rápido:</span>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset(18, '06:00', '00:00')}>18/6 Vege</button>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset(12, '18:00', '06:00')}>12/12 Flora</button>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset(0, '00:00', '00:00')}>0/24 Secado</button>
          </div>

          <div className="form-row-3">
            <label>
              Horas luz/día
              <input type="number" className="input" min={0} max={24} value={lightHours} onChange={(e) => setLightHours(e.target.value)} />
            </label>
            <label>
              Encendido
              <input type="time" className="input" value={onTime} onChange={(e) => setOnTime(e.target.value)} />
            </label>
            <label>
              Apagado
              <input type="time" className="input" value={offTime} onChange={(e) => setOffTime(e.target.value)} />
            </label>
          </div>

          <div className="form-row-3">
            <label>
              PPFD (µmol)
              <input type="number" className="input" value={ppfd} onChange={(e) => setPpfd(e.target.value)} placeholder="650" />
            </label>
            <label>
              Altura (cm)
              <input type="number" className="input" value={lightHeight} onChange={(e) => setLightHeight(e.target.value)} placeholder="40" />
            </label>
            <label>
              Dimmer (%)
              <input type="number" className="input" value={dimmer} onChange={(e) => setDimmer(e.target.value)} placeholder="80" />
            </label>
          </div>

          <div className="form-row-2">
            <label>
              Consumo LED/Eq (Watts)
              <input type="number" className="input" value={watts} onChange={(e) => setWatts(e.target.value)} placeholder="300" />
            </label>
            <label>
              Costo kWh ($)
              <input type="number" className="input" value={kwhPrice} onChange={(e) => setKwhPrice(e.target.value)} placeholder="150" />
            </label>
          </div>

          <label>
            Sensor Tuya Temp/HR (Device ID opcional)
            <input
              className="input"
              value={sensorId}
              onChange={(e) => setSensorId(e.target.value)}
              placeholder="Ej. eb987654321..."
            />
          </label>

          <div className="form-actions">
            {zone && onDelete && (
              <button
                type="button"
                className="btn btn-danger"
                style={{ marginRight: 'auto' }}
                onClick={async () => {
                  if (confirm(`¿Eliminar la zona "${zone.name}" y sus plantas?`)) {
                    await onDelete(zone.id);
                    onClose();
                  }
                }}
              >
                <Trash2 size={15} /> Eliminar
              </button>
            )}
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {zone ? 'Guardar' : 'Crear zona'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
