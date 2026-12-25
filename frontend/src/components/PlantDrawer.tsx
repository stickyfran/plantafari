import React, { useEffect, useState } from 'react';
import {
  Bug,
  Camera,
  Check,
  Droplets,
  FlaskConical,
  Flower2,
  Pencil,
  Scissors,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import { api, formatHours, formatRelativeDate } from '../api';
import { POPULAR_STRAINS } from '../data/strains';
import type { PlantDetail, Zone } from '../types';

interface PlantDrawerProps {
  plantId: number;
  zones: Zone[];
  heightCm?: number;
  onSetHeight: (heightCm: number | null) => void;
  onClose: () => void;
  onUpdated: () => void;
  onDeleted: () => void;
}

const STAGES = [
  { id: 'vegetacion', label: 'Vegetación' },
  { id: 'floracion', label: 'Floración' },
  { id: 'secado', label: 'Secado' },
  { id: 'curado', label: 'Curado' },
  { id: 'cosechada', label: 'Cosechada' },
];

const PEST_TYPES = [
  { id: 'hormigas', label: 'Hormigas' },
  { id: 'aranuela', label: 'Arañuela roja' },
  { id: 'trips', label: 'Trips' },
  { id: 'mosca_blanca', label: 'Mosca blanca' },
  { id: 'pulgones', label: 'Pulgones' },
  { id: 'hongos', label: 'Hongos / Oídio' },
  { id: 'otra', label: 'Otra plaga' },
];

export function PlantDrawer({
  plantId,
  zones,
  heightCm,
  onSetHeight,
  onClose,
  onUpdated,
  onDeleted,
}: PlantDrawerProps) {
  const [detail, setDetail] = useState<PlantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'resumen' | 'riego' | 'cuidados'>('resumen');
  const [busy, setBusy] = useState(false);
  const [editingInfo, setEditingInfo] = useState(false);

  // Quick forms
  const [waterMl, setWaterMl] = useState('500');
  const [waterPh, setWaterPh] = useState('');
  const [waterEc, setWaterEc] = useState('');
  const [waterNotes, setWaterNotes] = useState('');

  const [feedProduct, setFeedProduct] = useState('');
  const [feedDose, setFeedDose] = useState('');
  const [feedNotes, setFeedNotes] = useState('');

  const [pruneType, setPruneType] = useState('Defoliación');
  const [pruneNotes, setPruneNotes] = useState('');

  const [pestType, setPestType] = useState('hormigas');
  const [pestSeverity, setPestSeverity] = useState('media');
  const [pestTreatment, setPestTreatment] = useState('');
  const [pestNotes, setPestNotes] = useState('');

  // Edit plant info form
  const [editForm, setEditForm] = useState({
    name: '',
    strain: '',
    breeder: '',
    plant_type: 'hibrida',
    zone_id: 1,
    watering_cooldown_hours: 48,
    feeding_cooldown_hours: 168,
    notes: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const d = await api.getPlantDetail(plantId);
      setDetail(d);
      setEditForm({
        name: d.name,
        strain: d.strain,
        breeder: d.breeder,
        plant_type: d.plant_type,
        zone_id: d.zone_id,
        watering_cooldown_hours: d.watering_cooldown_hours,
        feeding_cooldown_hours: d.feeding_cooldown_hours,
        notes: d.notes,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plantId]);

  const handleWater = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const updated = await api.waterPlant(plantId, {
        amount_ml: waterMl ? Number(waterMl) : null,
        ph: waterPh ? Number(waterPh) : null,
        ec: waterEc ? Number(waterEc) : null,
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
      const updated = await api.changeStage(plantId, { stage });
      setDetail(updated);
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNeedsPruning = async () => {
    if (!detail) return;
    setBusy(true);
    try {
      await api.setNeedsPruning(plantId, {
        needs_pruning: !detail.needs_pruning,
        pruning_notes: detail.pruning_notes,
      });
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
      const updated = await api.logPruning(plantId, {
        prune_type: pruneType,
        notes: pruneNotes,
        clear_needs_pruning: true,
      });
      setDetail(updated);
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
      const updated = await api.createPest(plantId, {
        pest_type: pestType,
        severity: pestSeverity,
        treatment: pestTreatment,
        status: 'activa',
        notes: pestNotes,
      });
      setDetail(updated);
      setPestTreatment('');
      setPestNotes('');
      onUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePestStatus = async (pestId: number, status: string) => {
    setBusy(true);
    try {
      const updated = await api.updatePest(plantId, pestId, { status });
      setDetail(updated);
      onUpdated();
    } finally {
      setBusy(false);
    }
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
  const zoneName = zones.find((z) => z.id === detail.zone_id)?.name ?? 'Zona';

  const renderCooldownText = (cd: PlantDetail['watering_cooldown']) => {
    if (cd.status === 'never') return `Sin registros (cada ${formatHours(cd.cooldown_hours)})`;
    if (cd.hours_remaining !== null && cd.hours_remaining <= 0) {
      return `Atrasada ${formatHours(Math.abs(cd.hours_remaining))}`;
    }
    return `Faltan ${formatHours(cd.hours_remaining)}`;
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div className="drawer-title-row">
            <label className="plant-avatar" title="Subir foto">
              {detail.photo_path ? (
                <img src={detail.photo_path} alt={detail.name} />
              ) : (
                <Sprout size={24} />
              )}
              <span className="avatar-cam"><Camera size={12} /></span>
              <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} />
            </label>
            <div>
              <h2>{detail.name}</h2>
              <p className="muted">
                {detail.strain || 'Sin cepa'} {detail.breeder ? `· ${detail.breeder}` : ''} ·{' '}
                <span className="capitalize">{detail.plant_type}</span> · {zoneName}
              </p>
            </div>
          </div>
          <div className="drawer-header-actions">
            <button
              type="button"
              className="btn-icon"
              title="Editar datos"
              onClick={() => setEditingInfo((v) => !v)}
            >
              <Pencil size={16} />
            </button>
            <button type="button" className="btn-icon btn-icon-danger" title="Eliminar" onClick={handleDelete}>
              <Trash2 size={16} />
            </button>
            <button type="button" className="btn-icon" onClick={onClose} title="Cerrar">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Stage highlight banner */}
        <div className={`stage-banner stage-${detail.stage}`}>
          <div>
            <div className="stage-banner-title">
              Semana {detail.stage_week} de {stageLabel}
            </div>
            <div className="stage-banner-sub">
              Día {detail.stage_days + 1} en etapa · Desde{' '}
              {new Date(detail.stage_started_at).toLocaleDateString('es-AR')}
            </div>
          </div>
          {detail.stage === 'vegetacion' && (
            <button
              type="button"
              className="btn btn-sm btn-flora"
              disabled={busy}
              onClick={() => handleChangeStage('floracion')}
            >
              <Flower2 size={15} />
              Pasar a Flora
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="drawer-tabs">
          <button
            type="button"
            className={tab === 'resumen' ? 'active' : ''}
            onClick={() => setTab('resumen')}
          >
            Resumen
          </button>
          <button
            type="button"
            className={tab === 'riego' ? 'active' : ''}
            onClick={() => setTab('riego')}
          >
            Riego y Comida
          </button>
          <button
            type="button"
            className={tab === 'cuidados' ? 'active' : ''}
            onClick={() => setTab('cuidados')}
          >
            Poda y Plagas
            {(detail.needs_pruning || detail.active_pests_count > 0) && (
              <span className="tab-dot" />
            )}
          </button>
        </div>

        <div className="drawer-body">
          {editingInfo && (
            <form className="card form-grid" onSubmit={handleSaveInfo}>
              <h3>Editar datos de la planta</h3>
              <label>
                Nombre / ID
                <input
                  className="input"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                />
              </label>
              <div className="form-row-2">
                <label>
                  Cepa / Genética
                  <input
                    className="input"
                    list="edit-plant-strains"
                    value={editForm.strain}
                    onChange={(e) => {
                      const val = e.target.value;
                      const preset = POPULAR_STRAINS.find(
                        (s) => s.name.toLowerCase() === val.toLowerCase(),
                      );
                      setEditForm({
                        ...editForm,
                        strain: val,
                        ...(preset ? { breeder: preset.breeder, plant_type: preset.plant_type } : {}),
                      });
                    }}
                    placeholder="Elegí o escribí una cepa"
                  />
                  <datalist id="edit-plant-strains">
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
                    value={editForm.breeder}
                    onChange={(e) => setEditForm({ ...editForm, breeder: e.target.value })}
                  />
                </label>
              </div>
              <div className="form-row-2">
                <label>
                  Tipo
                  <select
                    className="input"
                    value={editForm.plant_type}
                    onChange={(e) => setEditForm({ ...editForm, plant_type: e.target.value })}
                  >
                    <option value="hibrida">Híbrida</option>
                    <option value="indica">Índica</option>
                    <option value="sativa">Sativa</option>
                    <option value="automatica">Automática</option>
                  </select>
                </label>
                <label>
                  Zona
                  <select
                    className="input"
                    value={editForm.zone_id}
                    onChange={(e) => setEditForm({ ...editForm, zone_id: Number(e.target.value) })}
                  >
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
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
                    value={editForm.watering_cooldown_hours}
                    onChange={(e) =>
                      setEditForm({ ...editForm, watering_cooldown_hours: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Cooldown comida (horas)
                  <input
                    type="number"
                    className="input"
                    min={1}
                    value={editForm.feeding_cooldown_hours}
                    onChange={(e) =>
                      setEditForm({ ...editForm, feeding_cooldown_hours: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              <label>
                Notas generales
                <textarea
                  className="input"
                  rows={2}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                />
              </label>
              <div className="form-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setEditingInfo(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  Guardar cambios
                </button>
              </div>
            </form>
          )}

          {tab === 'resumen' && (
            <>
              {/* Prominent Last Feeding Card */}
              <div className="card highlight-feed">
                <div className="card-header-row">
                  <span className="card-kicker">
                    <FlaskConical size={15} /> Lo último que le di de comer
                  </span>
                  <span className={`pill pill-${detail.feeding_cooldown.status}`}>
                    {renderCooldownText(detail.feeding_cooldown)}
                  </span>
                </div>
                {detail.last_feeding ? (
                  <div className="last-feed-box">
                    <div className="last-feed-product">{detail.last_feeding.product_name}</div>
                    <div className="last-feed-meta">
                      {detail.last_feeding.dose && <span>Dosis: <b>{detail.last_feeding.dose}</b></span>}
                      <span>{formatRelativeDate(detail.last_feeding.fed_at)}</span>
                    </div>
                    {detail.last_feeding.notes && (
                      <div className="muted small">{detail.last_feeding.notes}</div>
                    )}
                  </div>
                ) : (
                  <p className="muted">Todavía no registraste ninguna fertilización.</p>
                )}
              </div>

              {/* Cooldowns summary */}
              <div className="kpi-grid">
                <div className={`card kpi-card kpi-${detail.watering_cooldown.status}`}>
                  <div className="kpi-label"><Droplets size={15} /> Riego</div>
                  <div className="kpi-value">{renderCooldownText(detail.watering_cooldown)}</div>
                  <div className="kpi-sub">
                    Último: {formatRelativeDate(detail.last_watering?.watered_at)}
                  </div>
                </div>
                <div className="card kpi-card">
                  <div className="kpi-label"><Scissors size={15} /> Poda / Plagas</div>
                  <div className="kpi-value">
                    {detail.needs_pruning ? 'Necesita poda' : 'Poda OK'}
                  </div>
                  <div className="kpi-sub">
                    {detail.active_pests_count > 0
                      ? `⚠ ${detail.active_pests_count} plaga(s) activa(s)`
                      : 'Sin plagas activas'}
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-header-row">
                  <h3>Altura de planta (cm)</h3>
                  <div className="height-inline-edit">
                    <input
                      type="number"
                      min={1}
                      max={500}
                      className="input input-sm bulk-height-input"
                      placeholder="cm"
                      value={heightCm ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        onSetHeight(val === '' ? null : Math.max(1, Math.round(Number(val))));
                      }}
                    />
                    <span className="muted small">cm</span>
                  </div>
                </div>
              </div>

              {/* Change stage selector */}
              <div className="card">
                <h3>Cambiar etapa</h3>
                <div className="stage-pills">
                  {STAGES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      disabled={busy}
                      className={`stage-chip ${detail.stage === s.id ? 'is-current' : ''}`}
                      onClick={() => handleChangeStage(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                {detail.stage_history.length > 0 && (
                  <div className="mini-history">
                    <div className="mini-history-title">Historial de etapas</div>
                    {detail.stage_history.map((h) => (
                      <div key={h.id} className="history-row">
                        <span className="capitalize">{h.stage}</span>
                        <span className="muted">
                          {new Date(h.started_at).toLocaleDateString('es-AR')}
                          {h.ended_at ? ` → ${new Date(h.ended_at).toLocaleDateString('es-AR')}` : ' → Actual'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detail.notes && (
                <div className="card">
                  <h3>Notas</h3>
                  <p>{detail.notes}</p>
                </div>
              )}
            </>
          )}

          {tab === 'riego' && (
            <>
              <form className="card form-grid" onSubmit={handleWater}>
                <div className="card-header-row">
                  <h3><Droplets size={16} /> Registrar riego</h3>
                  <span className={`pill pill-${detail.watering_cooldown.status}`}>
                    {renderCooldownText(detail.watering_cooldown)}
                  </span>
                </div>
                <div className="form-row-3">
                  <label>
                    Cantidad (ml)
                    <input
                      type="number"
                      className="input"
                      value={waterMl}
                      onChange={(e) => setWaterMl(e.target.value)}
                      placeholder="500"
                    />
                  </label>
                  <label>
                    pH
                    <input
                      type="number"
                      step="0.1"
                      className="input"
                      value={waterPh}
                      onChange={(e) => setWaterPh(e.target.value)}
                      placeholder="6.2"
                    />
                  </label>
                  <label>
                    EC
                    <input
                      type="number"
                      step="0.1"
                      className="input"
                      value={waterEc}
                      onChange={(e) => setWaterEc(e.target.value)}
                      placeholder="1.4"
                    />
                  </label>
                </div>
                <input
                  className="input"
                  value={waterNotes}
                  onChange={(e) => setWaterNotes(e.target.value)}
                  placeholder="Notas de riego (opcional)..."
                />
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <Droplets size={15} /> Regar ahora (resetea cooldown)
                </button>
              </form>

              <form className="card form-grid" onSubmit={handleFeed}>
                <div className="card-header-row">
                  <h3><FlaskConical size={16} /> Dar de comer / Fertilizar</h3>
                  <span className={`pill pill-${detail.feeding_cooldown.status}`}>
                    {renderCooldownText(detail.feeding_cooldown)}
                  </span>
                </div>
                <div className="form-row-2">
                  <label>
                    Producto / Mix *
                    <input
                      className="input"
                      value={feedProduct}
                      onChange={(e) => setFeedProduct(e.target.value)}
                      placeholder="Ej. Top Bloom + CalMag"
                      required
                    />
                  </label>
                  <label>
                    Dosis
                    <input
                      className="input"
                      value={feedDose}
                      onChange={(e) => setFeedDose(e.target.value)}
                      placeholder="Ej. 2ml/L"
                    />
                  </label>
                </div>
                <input
                  className="input"
                  value={feedNotes}
                  onChange={(e) => setFeedNotes(e.target.value)}
                  placeholder="Observaciones..."
                />
                <button type="submit" className="btn btn-accent" disabled={busy}>
                  <FlaskConical size={15} /> Guardar alimentación
                </button>
              </form>

              <div className="card">
                <h3>Historial de comida ({detail.feeding_logs.length})</h3>
                {detail.feeding_logs.length === 0 ? (
                  <p className="muted">Sin registros aún.</p>
                ) : (
                  <div className="log-list">
                    {detail.feeding_logs.map((f) => (
                      <div key={f.id} className="log-item">
                        <div>
                          <b>{f.product_name}</b> {f.dose && <span className="badge">{f.dose}</span>}
                          {f.notes && <div className="muted small">{f.notes}</div>}
                        </div>
                        <span className="muted small">{formatRelativeDate(f.fed_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card">
                <h3>Historial de riegos ({detail.watering_logs.length})</h3>
                {detail.watering_logs.length === 0 ? (
                  <p className="muted">Sin registros aún.</p>
                ) : (
                  <div className="log-list">
                    {detail.watering_logs.map((w) => (
                      <div key={w.id} className="log-item">
                        <div>
                          <b>{w.amount_ml ? `${w.amount_ml} ml` : 'Riego'}</b>
                          {w.ph !== null && <span className="badge">pH {w.ph}</span>}
                          {w.ec !== null && <span className="badge">EC {w.ec}</span>}
                          {w.notes && <div className="muted small">{w.notes}</div>}
                        </div>
                        <span className="muted small">{formatRelativeDate(w.watered_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'cuidados' && (
            <>
              <div className="card">
                <div className="card-header-row">
                  <h3><Scissors size={16} /> Cortes y poda</h3>
                  <button
                    type="button"
                    className={`btn btn-sm ${detail.needs_pruning ? 'btn-warning' : 'btn-ghost'}`}
                    disabled={busy}
                    onClick={handleToggleNeedsPruning}
                  >
                    {detail.needs_pruning ? '⚠ Necesita poda' : 'Marcar necesita poda'}
                  </button>
                </div>

                <form className="form-grid" onSubmit={handleLogPruning}>
                  <div className="form-row-2">
                    <label>
                      Tipo de poda
                      <select
                        className="input"
                        value={pruneType}
                        onChange={(e) => setPruneType(e.target.value)}
                      >
                        <option value="Apical">Apical</option>
                        <option value="FIM">FIM</option>
                        <option value="Defoliación">Defoliación</option>
                        <option value="LST">LST / Atado</option>
                        <option value="Lollipopping">Lollipopping</option>
                        <option value="Otra">Otra</option>
                      </select>
                    </label>
                    <label>
                      Notas
                      <input
                        className="input"
                        value={pruneNotes}
                        onChange={(e) => setPruneNotes(e.target.value)}
                        placeholder="Detalle del corte..."
                      />
                    </label>
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <Check size={15} /> Registrar poda realizada
                  </button>
                </form>

                {detail.pruning_logs.length > 0 && (
                  <div className="log-list mt-12">
                    {detail.pruning_logs.map((p) => (
                      <div key={p.id} className="log-item">
                        <div>
                          <b>{p.prune_type}</b>
                          {p.notes && <div className="muted small">{p.notes}</div>}
                        </div>
                        <span className="muted small">{formatRelativeDate(p.pruned_at)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card">
                <h3><Bug size={16} /> Plagas y hormigas</h3>
                <form className="form-grid" onSubmit={handleLogPest}>
                  <div className="form-row-2">
                    <label>
                      Plaga
                      <select
                        className="input"
                        value={pestType}
                        onChange={(e) => setPestType(e.target.value)}
                      >
                        {PEST_TYPES.map((p) => (
                          <option key={p.id} value={p.id}>{p.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Gravedad
                      <select
                        className="input"
                        value={pestSeverity}
                        onChange={(e) => setPestSeverity(e.target.value)}
                      >
                        <option value="baja">Baja</option>
                        <option value="media">Media</option>
                        <option value="alta">Alta</option>
                      </select>
                    </label>
                  </div>
                  <input
                    className="input"
                    value={pestTreatment}
                    onChange={(e) => setPestTreatment(e.target.value)}
                    placeholder="Tratamiento aplicado (ej. Jabón potásico + Neem, tierra de diatomeas)..."
                  />
                  <input
                    className="input"
                    value={pestNotes}
                    onChange={(e) => setPestNotes(e.target.value)}
                    placeholder="Notas adicionales..."
                  />
                  <button type="submit" className="btn btn-danger" disabled={busy}>
                    <Bug size={15} /> Reportar plaga / hormigas
                  </button>
                </form>

                {detail.pest_logs.length > 0 && (
                  <div className="log-list mt-12">
                    {detail.pest_logs.map((p) => (
                      <div key={p.id} className="pest-item">
                        <div className="pest-item-top">
                          <div>
                            <b className="capitalize">{p.pest_type.replace('_', ' ')}</b>{' '}
                            <span className={`pill pill-pest-${p.status}`}>{p.status}</span>
                            <span className="badge">Gravedad: {p.severity}</span>
                          </div>
                          <span className="muted small">{formatRelativeDate(p.reported_at)}</span>
                        </div>
                        {p.treatment && <div className="small">Tratamiento: {p.treatment}</div>}
                        {p.notes && <div className="muted small">{p.notes}</div>}
                        <div className="pest-status-actions">
                          {(['activa', 'controlada', 'resuelta'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              disabled={busy || p.status === st}
                              className={`btn btn-xs ${p.status === st ? 'btn-primary' : 'btn-ghost'}`}
                              onClick={() => handleUpdatePestStatus(p.id, st)}
                            >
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
        </div>
      </aside>
    </div>
  );
}
