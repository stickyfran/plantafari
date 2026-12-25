import { useEffect, useState } from 'react';
import { AlertTriangle, Calculator, FlaskConical, X } from 'lucide-react';
import { api } from '../api';
import type { Plant, Product } from '../types';

interface MixCalculatorModalProps {
  selectedPlants: Plant[];
  onClose: () => void;
  onApplied: () => void;
}

export function MixCalculatorModal({ selectedPlants, onClose, onApplied }: MixCalculatorModalProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [liters, setLiters] = useState('10');
  const [phase, setPhase] = useState<'vege' | 'flora'>('flora');
  const [intensity, setIntensity] = useState(100); // 50 | 75 | 100
  const [pickedIds, setPickedIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listProducts().then(setProducts).catch(() => {});
  }, []);

  const toggleProduct = (id: number) => {
    setPickedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const numLiters = Math.max(0.5, Number(liters) || 1);
  const chosen = products.filter((p) => pickedIds.includes(p.id));
  const hasFlowerUnsafe =
    phase === 'flora' && chosen.some((p) => !p.allowed_in_flower);

  const calcMl = (p: Product) => {
    const base = phase === 'vege' ? p.dose_vege_ml_l : p.dose_flora_ml_l;
    return Math.round(base * (intensity / 100) * numLiters * 10) / 10;
  };

  const mixSummary = chosen
    .map((p) => `${p.brand} ${p.name} (${calcMl(p)} ml)`)
    .join(' + ');

  const handleApplyToPlants = async () => {
    if (selectedPlants.length === 0 || chosen.length === 0) return;
    setBusy(true);
    try {
      const mlPerPlant = Math.round((numLiters * 1000) / selectedPlants.length);
      await api.bulkAction({
        plant_ids: selectedPlants.map((p) => p.id),
        action: 'feed',
        product_name: mixSummary,
        dose: `${numLiters}L al ${intensity}% (~${mlPerPlant}ml/planta)`,
        notes: `Calculado en bidón de ${numLiters}L (${phase})`,
      });
      await api.bulkAction({
        plant_ids: selectedPlants.map((p) => p.id),
        action: 'water',
        amount_ml: mlPerPlant,
        notes: `Riego con mix: ${mixSummary}`,
      });
      onApplied();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width: 'min(540px, 100%)' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3><Calculator size={17} /> Calculadora de Bidón / Mezcla</h3>
          <button type="button" className="btn-icon" onClick={onClose}><X size={18} /></button>
        </div>

        <div className="form-grid">
          <div className="form-row-3">
            <label>
              Litros de agua
              <input
                type="number"
                step="0.5"
                min="0.5"
                className="input"
                value={liters}
                onChange={(e) => setLiters(e.target.value)}
              />
            </label>
            <label>
              Etapa
              <select className="input" value={phase} onChange={(e) => setPhase(e.target.value as 'vege' | 'flora')}>
                <option value="vege">Vegetación</option>
                <option value="flora">Floración</option>
              </select>
            </label>
            <label>
              Intensidad
              <select className="input" value={intensity} onChange={(e) => setIntensity(Number(e.target.value))}>
                <option value={50}>50% (Suave)</option>
                <option value={75}>75% (Media)</option>
                <option value={100}>100% (Tabla)</option>
              </select>
            </label>
          </div>

          {hasFlowerUnsafe && (
            <div className="alert alert-err">
              <AlertTriangle size={16} />
              <span><b>¡Ojo!</b> Seleccionaste un producto NO recomendado en floración (ej. Neem o base vege alta en N).</span>
            </div>
          )}

          <div className="muted small">Elegí los productos de tu catálogo precargado:</div>
          <div className="product-picker">
            {products.map((p) => {
              const active = pickedIds.includes(p.id);
              const ml = calcMl(p);
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`product-chip ${active ? 'is-active' : ''}`}
                  onClick={() => toggleProduct(p.id)}
                >
                  <div>
                    <b>{p.brand}</b> {p.name}
                    {!p.allowed_in_flower && <span className="badge">Solo Vege</span>}
                  </div>
                  <div className="muted small">
                    {active ? `${ml} ml total` : `Stock: ${Math.round(p.stock_ml)} ml`}
                  </div>
                </button>
              );
            })}
          </div>

          {chosen.length > 0 && (
            <div className="card highlight-feed">
              <div className="card-kicker"><FlaskConical size={14} /> Receta para {numLiters} L ({intensity}%)</div>
              <div className="log-list mt-12">
                {chosen.map((p) => (
                  <div key={p.id} className="history-row">
                    <span>{p.brand} {p.name}</span>
                    <b>{calcMl(p)} ml</b>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cerrar</button>
            {selectedPlants.length > 0 && chosen.length > 0 && (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={handleApplyToPlants}>
                Aplicar a {selectedPlants.length} planta(s)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
