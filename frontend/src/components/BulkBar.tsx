import React, { useState } from 'react';
import {
  Calculator,
  Check,
  Droplets,
  FolderPlus,
  Ruler,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { STRAIN_COLORS } from './PlantIcon';

export interface PlantGroup {
  id: string;
  name: string;
  color: string;
  plantIds: number[];
}

interface BulkBarProps {
  selectedCount: number;
  groups: PlantGroup[];
  busy: boolean;
  onClear: () => void;
  onSetHeight: (heightCm: number) => void;
  onSetNeedsPruning: (needsPruning: boolean) => void;
  onChangeStage: (stage: string) => void;
  onWaterAll: () => void;
  onOpenCalc?: () => void;
  onAssignGroup: (groupId: string) => void;
  onRemoveFromGroups: () => void;
  onCreateGroupWithSelection: (name: string, color: string) => void;
}

export function BulkBar({
  selectedCount,
  groups,
  busy,
  onClear,
  onSetHeight,
  onSetNeedsPruning,
  onChangeStage,
  onWaterAll,
  onOpenCalc,
  onAssignGroup,
  onRemoveFromGroups,
  onCreateGroupWithSelection,
}: BulkBarProps) {
  const [heightInput, setHeightInput] = useState('');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupColor, setGroupColor] = useState(STRAIN_COLORS[0].hex);

  if (selectedCount === 0) return null;

  const handleApplyHeight = () => {
    const val = Number(heightInput);
    if (!Number.isFinite(val) || val <= 0) return;
    onSetHeight(Math.round(val));
    setHeightInput('');
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    onCreateGroupWithSelection(groupName.trim(), groupColor);
    setGroupName('');
    setShowNewGroup(false);
  };

  return (
    <div className="bulk-bar" onPointerDown={(e) => e.stopPropagation()}>
      <div className="bulk-bar-row">
        <span className="bulk-count">
          <b>{selectedCount}</b> {selectedCount === 1 ? 'seleccionada' : 'seleccionadas'}
        </span>

        {/* Height edit */}
        <div className="bulk-inline-group">
          <Ruler size={13} className="muted" />
          <input
            type="number"
            min={1}
            max={500}
            className="input input-sm bulk-height-input"
            placeholder="cm"
            value={heightInput}
            onChange={(e) => setHeightInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleApplyHeight();
            }}
          />
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            disabled={busy || !heightInput}
            onClick={handleApplyHeight}
            title="Aplicar altura en cm a las seleccionadas"
          >
            Altura
          </button>
        </div>

        {/* Pruning state */}
        <button
          type="button"
          className="btn btn-xs btn-ghost"
          disabled={busy}
          onClick={() => onSetNeedsPruning(true)}
          title="Marcar que necesitan corte/poda"
        >
          <Scissors size={12} /> Necesita poda
        </button>
        <button
          type="button"
          className="btn btn-xs btn-ghost"
          disabled={busy}
          onClick={() => onSetNeedsPruning(false)}
          title="Quitar marca de poda"
        >
          <Check size={12} /> Poda OK
        </button>

        {/* Quick water */}
        <button
          type="button"
          className="btn btn-xs btn-ghost"
          disabled={busy}
          onClick={onWaterAll}
          title="Registrar riego para todas las seleccionadas"
        >
          <Droplets size={12} /> Regar
        </button>

        {onOpenCalc && (
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            disabled={busy}
            onClick={onOpenCalc}
            title="Calculadora de bidón / mezcla para las seleccionadas"
          >
            <Calculator size={12} /> Bidón
          </button>
        )}

        {/* Stage change */}
        <select
          className="input input-sm bulk-select"
          value=""
          disabled={busy}
          onChange={(e) => {
            if (e.target.value) onChangeStage(e.target.value);
          }}
        >
          <option value="">Etapa…</option>
          <option value="germinacion">Germinación</option>
          <option value="esqueje">Esqueje</option>
          <option value="vegetacion">Vegetación</option>
          <option value="pre_flora">Pre-flora</option>
          <option value="floracion">Floración</option>
          <option value="lavado">Lavado</option>
          <option value="secado">Secado</option>
          <option value="curado">Curado</option>
          <option value="cosechada">Cosechada</option>
        </select>

        {/* Group assignment */}
        <select
          className="input input-sm bulk-select"
          value=""
          disabled={busy}
          onChange={(e) => {
            if (e.target.value === '__none__') onRemoveFromGroups();
            else if (e.target.value) onAssignGroup(e.target.value);
          }}
        >
          <option value="">Grupo…</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              Mover a: {g.name}
            </option>
          ))}
          {groups.length > 0 && <option value="__none__">Quitar de grupos</option>}
        </select>

        <button
          type="button"
          className="btn btn-xs btn-primary"
          disabled={busy}
          onClick={() => setShowNewGroup((v) => !v)}
          title="Crear grupo con estas plantas"
        >
          <FolderPlus size={12} /> Grupo
        </button>

        <button
          type="button"
          className="btn-icon bulk-close"
          onClick={onClear}
          title="Limpiar selección"
        >
          <X size={14} />
        </button>
      </div>

      {showNewGroup && (
        <form className="bulk-new-group" onSubmit={handleCreateGroup}>
          <input
            type="text"
            className="input input-sm"
            placeholder="Nombre del grupo (ej. Sector Izq, Flora S3)"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            autoFocus
            required
          />
          <div className="color-swatch-row">
            {STRAIN_COLORS.slice(0, 6).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`color-swatch ${groupColor === c.hex ? 'is-active' : ''}`}
                style={{ background: c.hex }}
                onClick={() => setGroupColor(c.hex)}
                title={c.label}
              />
            ))}
          </div>
          <button type="submit" className="btn btn-xs btn-primary">
            Crear
          </button>
          <button
            type="button"
            className="btn btn-xs btn-ghost"
            onClick={() => setShowNewGroup(false)}
          >
            <Trash2 size={12} />
          </button>
        </form>
      )}
    </div>
  );
}
