import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Zone } from '../types';

interface ZoneModalProps {
  zone?: Zone | null;
  onClose: () => void;
  onSave: (data: {
    name: string;
    width: number;
    height: number;
    light_hours_per_day: number;
    light_on_time: string;
    light_off_time: string;
  }) => Promise<void>;
  onDelete?: (id: number) => Promise<void>;
}

export function ZoneModal({ zone, onClose, onSave, onDelete }: ZoneModalProps) {
  const [name, setName] = useState(zone?.name ?? '');
  const [width, setWidth] = useState(String(zone?.width ?? 900));
  const [height, setHeight] = useState(String(zone?.height ?? 620));
  const [lightHours, setLightHours] = useState(String(zone?.light_hours_per_day ?? 18));
  const [onTime, setOnTime] = useState(zone?.light_on_time ?? '06:00');
  const [offTime, setOffTime] = useState(zone?.light_off_time ?? '00:00');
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
        light_hours_per_day: Math.max(0, Math.min(24, Number(lightHours) || 18)),
        light_on_time: onTime,
        light_off_time: offTime,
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
          <div className="form-row-2">
            <label>
              Ancho del plano (px)
              <input
                type="number"
                className="input"
                min={300}
                max={3000}
                value={width}
                onChange={(e) => setWidth(e.target.value)}
              />
            </label>
            <label>
              Alto del plano (px)
              <input
                type="number"
                className="input"
                min={300}
                max={3000}
                value={height}
                onChange={(e) => setHeight(e.target.value)}
              />
            </label>
          </div>

          <div className="preset-row">
            <span className="muted small">Fotoperíodo rápido:</span>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset(18, '06:00', '00:00')}>
              18/6 Vege
            </button>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset(12, '18:00', '06:00')}>
              12/12 Flora
            </button>
            <button type="button" className="btn btn-xs btn-ghost" onClick={() => applyPreset(0, '00:00', '00:00')}>
              0/24 Secado
            </button>
          </div>

          <div className="form-row-3">
            <label>
              Horas luz/día
              <input
                type="number"
                className="input"
                min={0}
                max={24}
                value={lightHours}
                onChange={(e) => setLightHours(e.target.value)}
              />
            </label>
            <label>
              Encendido
              <input
                type="time"
                className="input"
                value={onTime}
                onChange={(e) => setOnTime(e.target.value)}
              />
            </label>
            <label>
              Apagado
              <input
                type="time"
                className="input"
                value={offTime}
                onChange={(e) => setOffTime(e.target.value)}
              />
            </label>
          </div>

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
