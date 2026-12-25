import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Bug,
  Camera,
  Check,
  Droplets,
  FlaskConical,
  Flower2,
  Package,
  Pencil,
  Scale,
  Scissors,
  ShieldAlert,
  Sprout,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { api, formatHours, formatRelativeDate } from '../api';
import type { PestGuideEntry, PlantDetail, Product, Zone } from '../types';

interface PlantDrawerProps {
  plantId: number;
  zones: Zone[];
  heightCm?: number;
  onSetHeight?: (h: number | null) => void;
  onClose: () => void;
  onUpdated: () => void;
  onDeleted: () => void;
}

const STAGES = [
  { id: 'germinacion', label: 'Germinación' },
  { id: 'esqueje', label: 'Esqueje' },
  { id: 'vegetacion', label: 'Vegetación' },
  { id: 'pre_flora', label: 'Pre-flora' },
  { id: 'floracion', label: 'Floración' },
  { id: 'lavado', label: 'Lavado' },
  { id: 'secado', label: 'Secado' },
  { id: 'curado', label: 'Curado' },
  { id: 'cosechada', label: 'Cosechada' },
];

const PEST_TYPES = [
  { id: 'hormigas', label: 'Hormigas' },
  { id: 'trips', label: 'Trips' },
  { id: 'aranuela', label: 'Arañuela roja' },
  { id: 'mosca_blanca', label: 'Mosca blanca' },
  { id: 'mosca_sustrato', label: 'Mosca sustrato' },
  { id: 'pulgones', label: 'Pulgones' },
  { id: 'oidio', label: 'Oídio' },
  { id: 'botrytis', label: 'Botrytis' },
  { id: 'carencia_n', label: 'Carencia N' },
  { id: 'carencia_calmag', label: 'Carencia CalMag' },
  { id: 'bloqueo_ph', label: 'Bloqueo pH' },
];

export function PlantDrawer({ plantId, zones, heightCm, onSetHeight, onClose, onUpdated, onDeleted }: PlantDrawerProps) {
  const [detail, setDetail] = useState<PlantDetail | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [pestGuide, setPestGuide] = useState<PestGuideEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'resumen' | 'riego' | 'cuidados' | 'cosecha'>('resumen');
  const [busy, setBusy] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);

  // Water & Feed forms
  const [waterMl, setWaterMl] = useState('');
  const [waterPh, setWaterPh] = useState('');
  const [waterEc, setWaterEc] = useState('');
  const [runoffPh, setRunoffPh] = useState('');
  const [runoffEc, setRunoffEc] = useState('');
  const [waterNotes, setWaterNotes] = useState('');

  const [feedProduct, setFeedProduct] = useState('');
  const [feedDose, setFeedDose] = useState('');
  const [feedNotes, setFeedNotes] = useState('');

  // Pruning, Pest, IPM, Transplant
  const [pruneType, setPruneType] = useState('Defoliación');
  const [pruneNotes, setPruneNotes] = useState('');

  const [pestType, setPestType] = useState('hormigas');
  const [pestSeverity, setPestSeverity] = useState('media');
  const [pestTreatment, setPestTreatment] = useState('');
  const [pestNotes, setPestNotes] = useState('');

  const [ipmProduct, setIpmProduct] = useState('Jabón Potásico + Aceite de Neem');
  const [ipmMethod, setIpmMethod] = useState('foliar');
  const [ipmDays, setIpmDays] = useState('7');

  const [transplantLiters, setTransplantLiters] = useState('15');
  const [transplantType, setTransplantType] = useState('geotextil');
  const [transplantSub, setTransplantSub] = useState('tierra');

  // Harvest & Curing
  const [wetG, setWetG] = useState('');
  const [dryG, setDryG] = useState('');
  const [trimG, setTrimG] = useState('');
  const [triClear, setTriClear] = useState('10');
  const [triCloudy, setTriCloudy] = useState('75');
  const [triAmber, setTriAmber] = useState('15');
  const [harvestNotes, setHarvestNotes] = useState('');

  const [jarLabel, setJarLabel] = useState('Frasco #1');
  const [jarWeight, setJarWeight] = useState('');
  const [jarRh, setJarRh] = useState('62');

  const [editForm, setEditForm] = useState({
    name: '', strain: '', breeder: '', plant_type: 'hibrida',
    zone_id: 1, estimated_flower_weeks: 9, pot_liters: 11, pot_type: 'geotextil',
    substrate: 'tierra', is_mother: false, watering_cooldown_hours: 48,
    feeding_cooldown_hours: 168, notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const [d, prods, guide] = await Promise.all([
        api.getPlantDetail(plantId),
        api.listProducts().catch(() => [] as Product[]),
        api.getPestGuide().catch(() => [] as PestGuideEntry[]),
      ]);
      setDetail(d);
      setProducts(prods);
      setPestGuide(guide);
      setWaterMl(String(d.suggested_water_ml));
      setEditForm({
        name: d.name, strain: d.strain, breeder: d.breeder, plant_type: d.plant_type,
        zone_id: d.zone_id, estimated_flower_weeks: d.estimated_flower_weeks,
        pot_liters: d.pot_liters, pot_type: d.pot_type, substrate: d.substrate,
        is_mother: d.is_mother, watering_cooldown_hours: d.watering_cooldown_hours,
        feeding_cooldown_hours: d.feeding_cooldown_hours, notes: d.notes,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plantId]);

  const isFlowering = detail ? ['pre_flora', 'floracion', 'lavado'].includes(detail.stage) : false;
  const matchedFeedProd = products.find(
    (p) => `${p.brand} ${p.name}`.toLowerCase() === feedProduct.toLowerCase(),
  );
  const ipmIsNeemInFlower =
    isFlowering &&
    (ipmProduct.toLowerCase().includes('neem') || ipmProduct.toLowerCase().includes('beauveria'));

  const selectedGuide = pestGuide.find((g) => g.id === pestType);

  const handleWater = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await api.waterPlant(plantId, {
        amount_ml: waterMl ? Number(waterMl) : null,
        ph: waterPh ? Number(waterPh) : null,
        ec: waterEc ? Number(waterEc) : null,
        runoff_ph: runoffPh ? Number(runoffPh) : null,
        runoff_ec: runoffEc ? Number(runoffEc) : null,
        notes: waterNotes,
      });
      setDetail(updated);
      setWaterNotes('');
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedProduct.trim()) return;
    setBusy(true);
    try {
      const updated = await api.feedPlant(plantId, {
        product_name: feedProduct.trim(),
        dose: feedDose.trim(),
        notes: feedNotes.trim(),
        product_id: matchedFeedProd?.id,
        used_ml: matchedFeedProd ? (isFlowering ? matchedFeedProd.dose_flora_ml_l : matchedFeedProd.dose_vege_ml_l) : undefined,
      });
      setDetail(updated);
      setFeedProduct('');
      setFeedDose('');
      setFeedNotes('');
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleChangeStage = async (stage: string) => {
    if (!detail || detail.stage === stage) return;
    setBusy(true);
    try {
      setDetail(await api.changeStage(plantId, { stage }));
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNeedsPruning = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await api.setNeedsPruning(plantId, { needs_pruning: !detail.needs_pruning, pruning_notes: detail.pruning_notes });
      await load();
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleLogPruning = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setDetail(await api.logPruning(plantId, { prune_type: pruneType, notes: pruneNotes, clear_needs_pruning: true }));
      setPruneNotes('');
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleLogPest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setDetail(await api.createPest(plantId, {
        pest_type: pestType, severity: pestSeverity, treatment: pestTreatment, status: 'activa', notes: pestNotes,
      }));
      setPestTreatment('');
      setPestNotes('');
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleLogIpm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setDetail(await api.logIpm(plantId, {
        product_name: ipmProduct,
        method: ipmMethod,
        repeat_every_days: Number(ipmDays) || 7,
      }));
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleTransplant = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setDetail(await api.logTransplant(plantId, {
        to_pot_liters: Number(transplantLiters) || 11,
        pot_type: transplantType,
        substrate: transplantSub,
      }));
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleHarvest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setDetail(await api.logHarvest(plantId, {
        wet_weight_g: wetG ? Number(wetG) : null,
        dry_weight_g: dryG ? Number(dryG) : null,
        trim_weight_g: trimG ? Number(trimG) : null,
        trichomes_clear_pct: triClear ? Number(triClear) : null,
        trichomes_cloudy_pct: triCloudy ? Number(triCloudy) : null,
        trichomes_amber_pct: triAmber ? Number(triAmber) : null,
        notes: harvestNotes,
      }));
      setHarvestNotes('');
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleAddJar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jarLabel.trim()) return;
    setBusy(true);
    try {
      setDetail(await api.createCuringJar(plantId, {
        label: jarLabel.trim(),
        weight_g: jarWeight ? Number(jarWeight) : null,
        internal_rh: jarRh ? Number(jarRh) : null,
        burp_interval_hours: 24,
      }));
      setJarLabel(`Frasco #${(detail?.curing_jars.length ?? 0) + 2}`);
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleArchive = async () => {
    const cycle = prompt('Nombre del ciclo para archivar (ej. Invierno 2026):', 'Ciclo 2026');
    if (cycle === null) return;
    await api.updatePlant(plantId, { archived: true, cycle_name: cycle });
    onDeleted();
  };

  const handleSaveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updatePlant(plantId, editForm);
      setEditingInfo(false);
      await load();
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      await api.uploadPlantPhoto(plantId, file);
      await load();
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`¿Eliminar la planta "${detail?.name}" y todo su historial?`)) return;
    await api.deletePlant(plantId);
    onDeleted();
  };

  if (loading || !detail) {
    return (
      <div className="drawer-backdrop" onClick={onClose}>
        <div className="drawer" onClick={(e) => e.stopPropagation()}>
          <div className="drawer-loading">Cargando ficha...</div>
        </div>
      </div>
    );
  }

  const stageLabel = STAGES.find((s) => s.id === detail.stage)?.label ?? detail.stage;
  const zone = zones.find((z) => z.id === detail.zone_id);
  const zoneName = zone?.name ?? 'Zona';

  const renderCooldownText = (cd: PlantDetail['watering_cooldown']) => {
    if (cd.status === 'never') return `Sin registros (cada ${formatHours(cd.cooldown_hours)})`;
    if (cd.hours_remaining !== null && cd.hours_remaining <= 0) return `Atrasada ${formatHours(Math.abs(cd.hours_remaining))}`;
    return `Faltan ${formatHours(cd.hours_remaining)}`;
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="drawer-title-row">
            <label className="plant-avatar" title="Subir foto al Time-Lapse">
              {detail.photo_path ? <img src={detail.photo_path} alt={detail.name} /> : <Sprout size={24} />}
              <span className="avatar-cam"><Camera size={12} /></span>
              <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} />
            </label>
            <div>
              <h2>
                {detail.name} {detail.is_mother && <span className="badge">Madre</span>}
              </h2>
              <p className="muted">
                {detail.strain || 'Sin cepa'} · {detail.pot_liters}L ({detail.pot_type}){heightCm ? ` · ${heightCm} cm` : ''} · {zoneName}
              </p>
            </div>
          </div>
          <div className="drawer-header-actions">
            <button type="button" className="btn-icon" title="Archivar ciclo" onClick={handleArchive}><Archive size={15} /></button>
            <button type="button" className="btn-icon" title="Editar datos" onClick={() => setEditingInfo((v) => !v)}><Pencil size={15} /></button>
            <button type="button" className="btn-icon btn-icon-danger" title="Eliminar" onClick={handleDelete}><Trash2 size={15} /></button>
            <button type="button" className="btn-icon" onClick={onClose} title="Cerrar"><X size={18} /></button>
          </div>
        </div>

        <div className={`stage-banner stage-${detail.stage}`}>
          <div style={{ flex: 1 }}>
            <div className="stage-banner-title">Semana {detail.stage_week} de {stageLabel}</div>
            <div className="stage-banner-sub">
              Día {detail.stage_days + 1} · pH ideal ({detail.substrate}): <b>{detail.optimal_ph[0]}–{detail.optimal_ph[1]}</b>
              {detail.estimated_harvest_date && ` · Cosecha est.: ${detail.estimated_harvest_date}`}
            </div>
            {detail.flower_progress_pct !== null && (
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${detail.flower_progress_pct}%` }} />
              </div>
            )}
          </div>
          {detail.stage === 'vegetacion' && (
            <button type="button" className="btn btn-sm btn-flora" disabled={busy} onClick={() => handleChangeStage('floracion')}>
              <Flower2 size={15} /> A Flora
            </button>
          )}
        </div>

        <div className="drawer-tabs drawer-tabs-4">
          <button type="button" className={tab === 'resumen' ? 'active' : ''} onClick={() => setTab('resumen')}>Resumen</button>
          <button type="button" className={tab === 'riego' ? 'active' : ''} onClick={() => setTab('riego')}>Riego/Mix</button>
          <button type="button" className={tab === 'cuidados' ? 'active' : ''} onClick={() => setTab('cuidados')}>
            Poda/MIP {(detail.needs_pruning || detail.active_pests_count > 0) && <span className="tab-dot" />}
          </button>
          <button type="button" className={tab === 'cosecha' ? 'active' : ''} onClick={() => setTab('cosecha')}>Cosecha</button>
        </div>

        <div className="drawer-body">
          {editingInfo && (
            <form className="card form-grid" onSubmit={handleSaveInfo}>
              <h3>Editar datos</h3>
              <label>Nombre<input className="input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} required /></label>
              <div className="form-row-2">
                <label>Cepa<input className="input" value={editForm.strain} onChange={(e) => setEditForm({ ...editForm, strain: e.target.value })} /></label>
                <label>Banco<input className="input" value={editForm.breeder} onChange={(e) => setEditForm({ ...editForm, breeder: e.target.value })} /></label>
              </div>
              <div className="form-row-3">
                <label>Maceta (L)<input type="number" step="0.5" className="input" value={editForm.pot_liters} onChange={(e) => setEditForm({ ...editForm, pot_liters: Number(e.target.value) })} /></label>
                <label>Sustrato
                  <select className="input" value={editForm.substrate} onChange={(e) => setEditForm({ ...editForm, substrate: e.target.value })}>
                    <option value="tierra">Tierra</option><option value="living_soil">Living Soil</option><option value="coco">Coco</option><option value="hidro">Hidro</option>
                  </select>
                </label>
                <label>Sem. flora<input type="number" className="input" value={editForm.estimated_flower_weeks} onChange={(e) => setEditForm({ ...editForm, estimated_flower_weeks: Number(e.target.value) })} /></label>
              </div>
              <div className="form-row-2">
                <label>Cooldown riego (h)<input type="number" className="input" value={editForm.watering_cooldown_hours} onChange={(e) => setEditForm({ ...editForm, watering_cooldown_hours: Number(e.target.value) })} /></label>
                <label>Cooldown comida (h)<input type="number" className="input" value={editForm.feeding_cooldown_hours} onChange={(e) => setEditForm({ ...editForm, feeding_cooldown_hours: Number(e.target.value) })} /></label>
              </div>
              <label className="checkbox-row">
                <input type="checkbox" checked={editForm.is_mother} onChange={(e) => setEditForm({ ...editForm, is_mother: e.target.checked })} />
                <span>Planta Madre</span>
              </label>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setEditingInfo(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>Guardar</button>
              </div>
            </form>
          )}

          {tab === 'resumen' && (
            <>
              <div className="card highlight-feed">
                <div className="card-header-row">
                  <span className="card-kicker"><FlaskConical size={15} /> Lo último que le di de comer</span>
                  <span className={`pill pill-${detail.feeding_cooldown.status}`}>{renderCooldownText(detail.feeding_cooldown)}</span>
                </div>
                {detail.last_feeding ? (
                  <div className="last-feed-box">
                    <div className="last-feed-product">{detail.last_feeding.product_name}</div>
                    <div className="last-feed-meta">
                      {detail.last_feeding.dose && <span>Dosis: <b>{detail.last_feeding.dose}</b></span>}
                      <span>{formatRelativeDate(detail.last_feeding.fed_at)}</span>
                    </div>
                  </div>
                ) : (
                  <p className="muted">Todavía no registraste fertilización.</p>
                )}
              </div>

              <div className="kpi-grid">
                <div className={`card kpi-card kpi-${detail.watering_cooldown.status}`}>
                  <div className="kpi-label"><Droplets size={14} /> Riego (~{detail.suggested_water_ml} ml)</div>
                  <div className="kpi-value">{renderCooldownText(detail.watering_cooldown)}</div>
                  <div className="kpi-sub">Último: {formatRelativeDate(detail.last_watering?.watered_at)}</div>
                </div>
                <div className="card kpi-card">
                  <div className="kpi-label"><Package size={14} /> Maceta y Altura</div>
                  <div className="kpi-value">{detail.pot_liters}L {detail.pot_type}</div>
                  <div className="kpi-sub">
                    {detail.substrate.replace('_', ' ')}
                    {onSetHeight && (
                      <span style={{ marginLeft: 6 }}>
                        · <input
                          type="number"
                          min={1}
                          max={500}
                          placeholder="cm"
                          defaultValue={heightCm ?? ''}
                          style={{ width: 48, background: 'transparent', border: '1px solid var(--border)', color: 'inherit', borderRadius: 4, padding: '1px 4px', fontSize: 11 }}
                          onBlur={(e) => onSetHeight(e.target.value ? Number(e.target.value) : null)}
                        /> cm
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="card">
                <h3>Cambiar etapa</h3>
                <div className="stage-pills">
                  {STAGES.map((s) => (
                    <button key={s.id} type="button" disabled={busy} className={`stage-chip ${detail.stage === s.id ? 'is-current' : ''}`} onClick={() => handleChangeStage(s.id)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <form className="card form-grid" onSubmit={handleTransplant}>
                <h3>Registrar trasplante</h3>
                <div className="form-row-3">
                  <label>Nueva maceta (L)<input type="number" step="0.5" className="input input-sm" value={transplantLiters} onChange={(e) => setTransplantLiters(e.target.value)} /></label>
                  <label>Tipo
                    <select className="input input-sm" value={transplantType} onChange={(e) => setTransplantType(e.target.value)}>
                      <option value="geotextil">Geotextil</option><option value="soplada">Soplada</option><option value="airpot">Air-Pot</option>
                    </select>
                  </label>
                  <label>Sustrato
                    <select className="input input-sm" value={transplantSub} onChange={(e) => setTransplantSub(e.target.value)}>
                      <option value="tierra">Tierra</option><option value="living_soil">Living Soil</option><option value="coco">Coco</option>
                    </select>
                  </label>
                </div>
                <button type="submit" className="btn btn-sm btn-ghost" disabled={busy}>Guardar trasplante</button>
                {detail.transplant_logs.length > 0 && (
                  <div className="mini-history">
                    {detail.transplant_logs.map((t) => (
                      <div key={t.id} className="history-row">
                        <span>{t.from_pot_liters}L → <b>{t.to_pot_liters}L</b> ({t.pot_type})</span>
                        <span className="muted">{formatRelativeDate(t.transplanted_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {detail.clones.length > 0 && (
                <div className="card">
                  <h3>Esquejes de esta madre ({detail.clones.length})</h3>
                  <div className="log-list">
                    {detail.clones.map((c) => (
                      <div key={c.id} className="log-item">
                        <b>{c.name}</b>
                        <span className="muted small">{c.stage} · S{c.stage_week}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'riego' && (
            <>
              <form className="card form-grid" onSubmit={handleWater}>
                <div className="card-header-row">
                  <h3><Droplets size={16} /> Riego + pH/EC (entrada y drenaje)</h3>
                  <span className="badge">Sugerido {detail.suggested_water_ml} ml</span>
                </div>
                <div className="form-row-3">
                  <label>ml<input type="number" className="input input-sm" value={waterMl} onChange={(e) => setWaterMl(e.target.value)} /></label>
                  <label>pH entrada<input type="number" step="0.1" className="input input-sm" value={waterPh} onChange={(e) => setWaterPh(e.target.value)} placeholder={String(detail.optimal_ph[0])} /></label>
                  <label>EC entrada<input type="number" step="0.1" className="input input-sm" value={waterEc} onChange={(e) => setWaterEc(e.target.value)} placeholder="1.4" /></label>
                </div>
                <div className="form-row-2">
                  <label>pH drenaje (runoff)<input type="number" step="0.1" className="input input-sm" value={runoffPh} onChange={(e) => setRunoffPh(e.target.value)} placeholder="6.3" /></label>
                  <label>EC drenaje (runoff)<input type="number" step="0.1" className="input input-sm" value={runoffEc} onChange={(e) => setRunoffEc(e.target.value)} placeholder="1.6" /></label>
                </div>
                <input className="input input-sm" value={waterNotes} onChange={(e) => setWaterNotes(e.target.value)} placeholder="Notas de riego..." />
                <button type="submit" className="btn btn-primary" disabled={busy}><Droplets size={15} /> Regar ahora</button>
              </form>

              <form className="card form-grid" onSubmit={handleFeed}>
                <h3><FlaskConical size={16} /> Dar de comer (Catálogo precargado)</h3>
                <div className="form-row-2">
                  <label>Producto / Mix *
                    <input
                      className="input input-sm"
                      list="products-catalog-list"
                      value={feedProduct}
                      onChange={(e) => {
                        setFeedProduct(e.target.value);
                        const m = products.find((p) => `${p.brand} ${p.name}`.toLowerCase() === e.target.value.toLowerCase());
                        if (m) {
                          const d = isFlowering ? m.dose_flora_ml_l : m.dose_vege_ml_l;
                          if (d > 0) setFeedDose(`${d} ml/L`);
                        }
                      }}
                      placeholder="Top Crop Top Bloom..."
                      required
                    />
                    <datalist id="products-catalog-list">
                      {products.map((p) => <option key={p.id} value={`${p.brand} ${p.name}`} />)}
                    </datalist>
                  </label>
                  <label>Dosis<input className="input input-sm" value={feedDose} onChange={(e) => setFeedDose(e.target.value)} placeholder="2 ml/L" /></label>
                </div>
                {matchedFeedProd && isFlowering && !matchedFeedProd.allowed_in_flower && (
                  <div className="alert alert-err">
                    <AlertTriangle size={15} /> <span><b>Ojo:</b> {matchedFeedProd.name} no está recomendado en floración.</span>
                  </div>
                )}
                <input className="input input-sm" value={feedNotes} onChange={(e) => setFeedNotes(e.target.value)} placeholder="Observaciones..." />
                <button type="submit" className="btn btn-accent" disabled={busy}><FlaskConical size={15} /> Guardar comida</button>
              </form>

              <div className="card">
                <h3>Historial de riegos ({detail.watering_logs.length})</h3>
                <div className="log-list">
                  {detail.watering_logs.map((w) => (
                    <div key={w.id} className="log-item">
                      <div>
                        <b>{w.amount_ml ? `${w.amount_ml} ml` : 'Riego'}</b>
                        {w.ph !== null && <span className="badge">pH {w.ph}</span>}
                        {w.ec !== null && <span className="badge">EC {w.ec}</span>}
                        {w.runoff_ph !== null && <span className="badge">Runoff pH {w.runoff_ph}</span>}
                        {w.runoff_ec !== null && <span className="badge">Runoff EC {w.runoff_ec}</span>}
                      </div>
                      <span className="muted small">{formatRelativeDate(w.watered_at)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'cuidados' && (
            <>
              <div className="card">
                <div className="card-header-row">
                  <h3><Scissors size={16} /> Cortes y poda</h3>
                  <button type="button" className={`btn btn-sm ${detail.needs_pruning ? 'btn-warning' : 'btn-ghost'}`} disabled={busy} onClick={handleToggleNeedsPruning}>
                    {detail.needs_pruning ? '⚠ Necesita poda' : 'Marcar poda'}
                  </button>
                </div>
                <form className="form-grid" onSubmit={handleLogPruning}>
                  <div className="form-row-2">
                    <select className="input input-sm" value={pruneType} onChange={(e) => setPruneType(e.target.value)}>
                      <option value="Apical">Apical</option><option value="FIM">FIM</option>
                      <option value="Defoliación">Defoliación</option><option value="LST">LST</option>
                      <option value="Lollipopping">Lollipopping</option>
                    </select>
                    <input className="input input-sm" value={pruneNotes} onChange={(e) => setPruneNotes(e.target.value)} placeholder="Detalle..." />
                  </div>
                  <button type="submit" className="btn btn-sm btn-primary" disabled={busy}><Check size={14} /> Registrar poda</button>
                </form>
              </div>

              <form className="card form-grid" onSubmit={handleLogIpm}>
                <h3><ShieldAlert size={16} /> Preventivo MIP</h3>
                {ipmIsNeemInFlower && (
                  <div className="alert alert-err">
                    <AlertTriangle size={15} />
                    <span><b>¡Ojo! Esta planta ya está en floración:</b> NO aplicar aceite de neem ni foliares que afecten los cogollos.</span>
                  </div>
                )}
                <div className="form-row-3">
                  <input className="input input-sm" value={ipmProduct} onChange={(e) => setIpmProduct(e.target.value)} placeholder="Producto MIP" />
                  <select className="input input-sm" value={ipmMethod} onChange={(e) => setIpmMethod(e.target.value)}>
                    <option value="foliar">Foliar</option><option value="riego">Riego</option><option value="sustrato">Sustrato</option>
                  </select>
                  <input type="number" className="input input-sm" value={ipmDays} onChange={(e) => setIpmDays(e.target.value)} placeholder="Cada N días" />
                </div>
                <button type="submit" className="btn btn-sm btn-ghost" disabled={busy}>Registrar preventivo</button>
                {detail.ipm_logs.length > 0 && (
                  <div className="log-list">
                    {detail.ipm_logs.slice(0, 5).map((i) => (
                      <div key={i.id} className="log-item">
                        <span><b>{i.product_name}</b> ({i.method})</span>
                        <span className="muted small">{formatRelativeDate(i.applied_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              <div className="card">
                <h3><Bug size={16} /> Plagas, hongos y guía de diagnóstico</h3>
                <form className="form-grid" onSubmit={handleLogPest}>
                  <div className="form-row-2">
                    <select className="input input-sm" value={pestType} onChange={(e) => setPestType(e.target.value)}>
                      {PEST_TYPES.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                    </select>
                    <select className="input input-sm" value={pestSeverity} onChange={(e) => setPestSeverity(e.target.value)}>
                      <option value="baja">Baja</option><option value="media">Media</option><option value="alta">Alta</option>
                    </select>
                  </div>
                  {selectedGuide && (
                    <div className="alert alert-warn">
                      <div>
                        <b>Guía ({selectedGuide.name}):</b> {selectedGuide.symptoms}<br />
                        <b>Tratamiento:</b> {selectedGuide.treatments}
                        {!selectedGuide.allowed_in_flower && isFlowering && <div><b>⚠ Evitar aplicaciones foliares en flora.</b></div>}
                      </div>
                    </div>
                  )}
                  <input className="input input-sm" value={pestTreatment} onChange={(e) => setPestTreatment(e.target.value)} placeholder="Tratamiento aplicado..." />
                  <input className="input input-sm" value={pestNotes} onChange={(e) => setPestNotes(e.target.value)} placeholder="Notas..." />
                  <button type="submit" className="btn btn-sm btn-danger" disabled={busy}><Bug size={14} /> Reportar problema</button>
                </form>

                {detail.pest_logs.length > 0 && (
                  <div className="log-list mt-12">
                    {detail.pest_logs.map((p) => (
                      <div key={p.id} className="pest-item">
                        <div className="pest-item-top">
                          <span><b className="capitalize">{p.pest_type.replace('_', ' ')}</b> <span className={`pill pill-pest-${p.status}`}>{p.status}</span></span>
                          <span className="muted small">{formatRelativeDate(p.reported_at)}</span>
                        </div>
                        {p.treatment && <div className="small">Tratamiento: {p.treatment}</div>}
                        <div className="pest-status-actions">
                          {(['activa', 'controlada', 'resuelta'] as const).map((st) => (
                            <button key={st} type="button" disabled={busy || p.status === st} className={`btn btn-xs ${p.status === st ? 'btn-primary' : 'btn-ghost'}`} onClick={() => api.updatePest(plantId, p.id, { status: st }).then((d) => { setDetail(d); onUpdated(); })}>
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'cosecha' && (
            <>
              <form className="card form-grid" onSubmit={handleHarvest}>
                <h3><Scale size={16} /> Cosecha y Tricomas</h3>
                <div className="form-row-3">
                  <label>Húmedo (g)<input type="number" step="0.1" className="input input-sm" value={wetG} onChange={(e) => setWetG(e.target.value)} /></label>
                  <label>Seco (g)<input type="number" step="0.1" className="input input-sm" value={dryG} onChange={(e) => setDryG(e.target.value)} /></label>
                  <label>Trim (g)<input type="number" step="0.1" className="input input-sm" value={trimG} onChange={(e) => setTrimG(e.target.value)} /></label>
                </div>
                <div className="form-row-3">
                  <label>Transp. %<input type="number" className="input input-sm" value={triClear} onChange={(e) => setTriClear(e.target.value)} /></label>
                  <label>Lechosos %<input type="number" className="input input-sm" value={triCloudy} onChange={(e) => setTriCloudy(e.target.value)} /></label>
                  <label>Ámbar %<input type="number" className="input input-sm" value={triAmber} onChange={(e) => setTriAmber(e.target.value)} /></label>
                </div>
                <input className="input input-sm" value={harvestNotes} onChange={(e) => setHarvestNotes(e.target.value)} placeholder="Aroma, resina, notas de corte..." />
                <button type="submit" className="btn btn-sm btn-primary" disabled={busy}>Guardar cosecha</button>

                {detail.harvest_logs.length > 0 && (
                  <div className="log-list mt-12">
                    {detail.harvest_logs.map((h) => (
                      <div key={h.id} className="log-item">
                        <div>
                          <b>Seco: {h.dry_weight_g ?? '—'}g</b> · Húmedo: {h.wet_weight_g ?? '—'}g
                          {zone && zone.light_watts > 0 && h.dry_weight_g && (
                            <span className="badge">{(h.dry_weight_g / zone.light_watts).toFixed(2)} g/W</span>
                          )}
                          <div className="muted small">
                            Tricomas: {h.trichomes_clear_pct ?? 0}% T / {h.trichomes_cloudy_pct ?? 0}% L / {h.trichomes_amber_pct ?? 0}% A
                          </div>
                        </div>
                        <span className="muted small">{formatRelativeDate(h.harvested_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              <form className="card form-grid" onSubmit={handleAddJar}>
                <h3><Wind size={16} /> Frascos de curado (Burping)</h3>
                <div className="form-row-3">
                  <input className="input input-sm" value={jarLabel} onChange={(e) => setJarLabel(e.target.value)} placeholder="Frasco #1" />
                  <input type="number" className="input input-sm" value={jarWeight} onChange={(e) => setJarWeight(e.target.value)} placeholder="Peso (g)" />
                  <input type="number" className="input input-sm" value={jarRh} onChange={(e) => setJarRh(e.target.value)} placeholder="HR %" />
                </div>
                <button type="submit" className="btn btn-sm btn-ghost" disabled={busy}>Agregar frasco</button>

                {detail.curing_jars.length > 0 && (
                  <div className="log-list mt-12">
                    {detail.curing_jars.map((j) => (
                      <div key={j.id} className="log-item">
                        <div>
                          <b>{j.label}</b> {j.weight_g && <span className="badge">{j.weight_g}g</span>}
                          {j.internal_rh && <span className="badge">{j.internal_rh}% HR</span>}
                          <div className="muted small">Último burp: {formatRelativeDate(j.last_burped_at)}</div>
                        </div>
                        <button
                          type="button"
                          className={`btn btn-xs ${j.needs_burp ? 'btn-warning' : 'btn-ghost'}`}
                          onClick={() => api.burpJar(j.id, {}).then(() => load())}
                        >
                          Ventilar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {/* Time-Lapse Photo Gallery */}
              <div className="card">
                <div className="card-header-row">
                  <h3><Camera size={16} /> Galería Time-Lapse ({detail.photos.length})</h3>
                  <label className="btn btn-xs btn-primary" style={{ cursor: 'pointer' }}>
                    + Foto
                    <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} />
                  </label>
                </div>
                {detail.photos.length === 0 ? (
                  <p className="muted small">Subí fotos periódicas para ver la evolución de la planta con etapa y semana.</p>
                ) : (
                  <div className="timelapse-grid">
                    {detail.photos.map((ph) => (
                      <div key={ph.id} className="timelapse-item">
                        <img src={ph.photo_path} alt={ph.caption || detail.name} />
                        <span className="timelapse-tag">{ph.stage} · S{ph.stage_week}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
