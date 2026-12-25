import React, { useState } from 'react';
import { X } from 'lucide-react';
import { POPULAR_STRAINS } from '../data/strains';
import type { Zone } from '../types';

interface NewPlantModalProps {
  zone: Zone;
  onClose: () => void;
  onCreate: (data: Record<string, unknown>) => Promise<void>;
}

export function NewPlantModal({ zone, onClose, onCreate }: NewPlantModalProps) {
  const [name, setName] = useState('');
  const [strain, setStrain] = useState('');
  const [breeder, setBreeder] = useState('');
  const [plantType, setPlantType] = useState('hibrida');
  const [stage, setStage] = useState('vegetacion');
  const [waterHours, setWaterHours] = useState('48');
  const [feedHours, setFeedHours] = useState('168');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      // Spread slightly around center so newly created pins don't stack identically
      const jitterX = Math.round((Math.random() - 0.5) * 140);
      const jitterY = Math.round((Math.random() - 0.5) * 140);
      await onCreate({
        zone_id: zone.id,
        name: name.trim(),
        strain: strain.trim(),
        breeder: breeder.trim(),
        plant_type: plantType,
        stage,
        x: Math.round(zone.width / 2 + jitterX),
        y: Math.round(zone.height / 2 + jitterY),
        watering_cooldown_hours: Number(waterHours) || 48,
        feeding_cooldown_hours: Number(feedHours) || 168,
        notes: notes.trim(),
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
          <h3>Nueva planta en {zone.name}</h3>
          <button type="button" className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>
        <form className="form-grid" onSubmit={handleSubmit}>
          <label>
            Nombre / ID *
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Gorilla #1, P-04"
              required
              autoFocus
            />
          </label>
          <div className="form-row-2">
            <label>
              Cepa / Genética
              <input
                className="input"
                list="new-plant-strains"
                value={strain}
                onChange={(e) => {
                  const val = e.target.value;
                  setStrain(val);
                  const preset = POPULAR_STRAINS.find(
                    (s) => s.name.toLowerCase() === val.toLowerCase(),
                  );
                  if (preset) {
                    setBreeder(preset.breeder);
                    setPlantType(preset.plant_type);
                  }
                }}
                placeholder="Elegí o escribí una cepa"
              />
              <datalist id="new-plant-strains">
                {POPULAR_STRAINS.map((s) => (
                  <option key={s.name} value={s.name}>
                    {s.breeder} · {s.plant_type}
                  </option>
                ))}
              </datalist>
            </label>
            <label>
              Banco
              <input
                className="input"
                value={breeder}
                onChange={(e) => setBreeder(e.target.value)}
                placeholder="Ej. BSF / Sweet Seeds"
              />
            </label>
          </div>
          <label>
            Selección rápida de genética
            <select
              className="input"
              value=""
              onChange={(e) => {
                const preset = POPULAR_STRAINS.find((s) => s.name === e.target.value);
                if (!preset) return;
                setStrain(preset.name);
                setBreeder(preset.breeder);
                setPlantType(preset.plant_type);
                if (!name.trim()) setName(preset.name.split(' ')[0] + ' #1');
              }}
            >
              <option value="">— Elegir genética —</option>
              {POPULAR_STRAINS.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name} ({s.breeder} · {s.plant_type})
                </option>
              ))}
            </select>
          </label>
          <div className="form-row-2">
            <label>
              Tipo
              <select className="input" value={plantType} onChange={(e) => setPlantType(e.target.value)}>
                <option value="hibrida">Híbrida</option>
                <option value="indica">Índica</option>
                <option value="sativa">Sativa</option>
                <option value="automatica">Automática</option>
              </select>
            </label>
            <label>
              Etapa inicial
              <select className="input" value={stage} onChange={(e) => setStage(e.target.value)}>
                <option value="vegetacion">Vegetación</option>
                <option value="floracion">Floración</option>
                <option value="secado">Secado</option>
                <option value="curado">Curado</option>
              </select>
            </label>
          </div>
          <div className="form-row-2">
            <label>
              Cooldown riego (horas)
              <input
                type="number"
                className="input"
                min={1}
                value={waterHours}
                onChange={(e) => setWaterHours(e.target.value)}
              />
            </label>
            <label>
              Cooldown comida (horas)
              <input
                type="number"
                className="input"
                min={1}
                value={feedHours}
                onChange={(e) => setFeedHours(e.target.value)}
              />
            </label>
          </div>
          <label>
            Notas
            <textarea
              className="input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Sustrato, maceta, fecha de germinación..."
            />
          </label>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              Crear planta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
