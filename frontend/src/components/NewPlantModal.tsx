import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../api';
import type { Plant, StrainCatalogEntry, Zone } from '../types';

interface NewPlantModalProps {
  zone: Zone;
  mothers: Plant[];
  onClose: () => void;
  onCreate: (data: Record<string, unknown>) => Promise<void>;
}

export function NewPlantModal({ zone, mothers, onClose, onCreate }: NewPlantModalProps) {
  const [catalog, setCatalog] = useState<StrainCatalogEntry[]>([]);
  const [name, setName] = useState('');
  const [strain, setStrain] = useState('');
  const [breeder, setBreeder] = useState('');
  const [plantType, setPlantType] = useState('hibrida');
  const [stage, setStage] = useState('vegetacion');
  const [flowerWeeks, setFlowerWeeks] = useState('9');
  const [potLiters, setPotLiters] = useState('11');
  const [potType, setPotType] = useState('geotextil');
  const [substrate, setSubstrate] = useState('tierra');
  const [isMother, setIsMother] = useState(false);
  const [motherId, setMotherId] = useState('');
  const [waterHours, setWaterHours] = useState('48');
  const [feedHours, setFeedHours] = useState('168');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.getStrainCatalog().then(setCatalog).catch(() => {});
  }, []);

  const handleStrainPick = (val: string) => {
    setStrain(val);
    const match = catalog.find((c) => c.name.toLowerCase() === val.toLowerCase());
    if (match) {
      setBreeder(match.breeder);
      setPlantType(match.dominance);
      setFlowerWeeks(String(match.flower_weeks));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const jitterX = Math.round((Math.random() - 0.5) * 140);
      const jitterY = Math.round((Math.random() - 0.5) * 140);
      await onCreate({
        zone_id: zone.id,
        name: name.trim(),
        strain: strain.trim(),
        breeder: breeder.trim(),
        plant_type: plantType,
        stage,
        estimated_flower_weeks: Number(flowerWeeks) || 9,
        pot_liters: Number(potLiters) || 11,
        pot_type: potType,
        substrate,
        is_mother: isMother,
        mother_plant_id: motherId ? Number(motherId) : null,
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
                list="strain-catalog-list"
                value={strain}
                onChange={(e) => handleStrainPick(e.target.value)}
                placeholder="Elegí o escribí..."
              />
              <datalist id="strain-catalog-list">
                {catalog.map((c) => (
                  <option key={c.name} value={c.name} />
                ))}
              </datalist>
            </label>
            <label>
              Banco
              <input className="input" value={breeder} onChange={(e) => setBreeder(e.target.value)} placeholder="Ej. BSF / Sweet Seeds" />
            </label>
          </div>
          <div className="form-row-3">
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
                <option value="germinacion">Germinación</option>
                <option value="esqueje">Esqueje / Clon</option>
                <option value="vegetacion">Vegetación</option>
                <option value="pre_flora">Pre-flora</option>
                <option value="floracion">Floración</option>
              </select>
            </label>
            <label>
              Sem. flora est.
              <input type="number" className="input" min={5} max={16} value={flowerWeeks} onChange={(e) => setFlowerWeeks(e.target.value)} />
            </label>
          </div>
          <div className="form-row-3">
            <label>
              Maceta (L)
              <input type="number" step="0.5" className="input" value={potLiters} onChange={(e) => setPotLiters(e.target.value)} />
            </label>
            <label>
              Tipo maceta
              <select className="input" value={potType} onChange={(e) => setPotType(e.target.value)}>
                <option value="geotextil">Geotextil</option>
                <option value="soplada">Soplada</option>
                <option value="airpot">Air-Pot</option>
                <option value="hidro">Hidro</option>
              </select>
            </label>
            <label>
              Sustrato
              <select className="input" value={substrate} onChange={(e) => setSubstrate(e.target.value)}>
                <option value="tierra">Tierra / Mix</option>
                <option value="living_soil">Living Soil</option>
                <option value="coco">Coco</option>
                <option value="hidro">Hidroponia</option>
              </select>
            </label>
          </div>
          <div className="form-row-2">
            <label className="checkbox-row">
              <input type="checkbox" checked={isMother} onChange={(e) => setIsMother(e.target.checked)} />
              <span>Es Planta Madre</span>
            </label>
            {mothers.length > 0 && (
              <label>
                Esqueje de madre
                <select className="input" value={motherId} onChange={(e) => setMotherId(e.target.value)}>
                  <option value="">(Ninguna)</option>
                  {mothers.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.strain})</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <div className="form-row-2">
            <label>
              Cooldown riego (h)
              <input type="number" className="input" min={1} value={waterHours} onChange={(e) => setWaterHours(e.target.value)} />
            </label>
            <label>
              Cooldown comida (h)
              <input type="number" className="input" min={1} value={feedHours} onChange={(e) => setFeedHours(e.target.value)} />
            </label>
          </div>
          <label>
            Notas
            <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Sustrato, germinación, fenotipo..." />
          </label>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>Crear planta</button>
          </div>
        </form>
      </div>
    </div>
  );
}
