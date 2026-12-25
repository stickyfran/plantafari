import React, { useEffect, useRef, useState } from 'react';
import {
  Bug,
  Check,
  Droplets,
  Fan,
  LampCeiling,
  Maximize2,
  Minus,
  Plus,
  RotateCw,
  Scissors,
  Square,
  Tag,
  Trash2,
  DoorOpen,
  LayoutGrid,
} from 'lucide-react';
import type { ElementType, MapOverlay, Plant, Zone, ZoneElement } from '../types';

interface CanvasMapProps {
  zone: Zone;
  plants: Plant[];
  editMode: boolean;
  bulkMode: boolean;
  bulkSelectedIds: number[];
  overlay: MapOverlay;
  selectedPlantId: number | null;
  onChangeOverlay: (overlay: MapOverlay) => void;
  onToggleBulkSelect: (plantId: number) => void;
  onSelectPlant: (plantId: number) => void;
  onMovePlant: (plantId: number, x: number, y: number) => void;
  onAddElement: (el: {
    element_type: ElementType;
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
  }) => void;
  onUpdateElement: (elemId: number, patch: Partial<ZoneElement>) => void;
  onDeleteElement: (elemId: number) => void;
}

const STAGE_META: Record<string, { short: string; color: string; bg: string; label: string }> = {
  germinacion: { short: 'G', color: '#86efac', bg: 'rgba(134, 239, 172, 0.2)', label: 'Germ' },
  esqueje: { short: 'E', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.2)', label: 'Esqueje' },
  vegetacion: { short: 'V', color: '#34d399', bg: 'rgba(16, 185, 129, 0.22)', label: 'Vege' },
  pre_flora: { short: 'PF', color: '#e879f9', bg: 'rgba(232, 121, 249, 0.22)', label: 'Pre-flora' },
  floracion: { short: 'F', color: '#c084fc', bg: 'rgba(168, 85, 247, 0.25)', label: 'Flora' },
  lavado: { short: 'L', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.24)', label: 'Lavado' },
  secado: { short: 'S', color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.24)', label: 'Secado' },
  curado: { short: 'C', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.24)', label: 'Curado' },
  cosechada: { short: '✓', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.22)', label: 'Cosechada' },
};

const ELEMENT_PRESETS: Array<{
  type: ElementType;
  label: string;
  defaultLabel: string;
  w: number;
  h: number;
  icon: React.ReactNode;
}> = [
  { type: 'wall', label: 'Pared', defaultLabel: '', w: 200, h: 16, icon: <Square size={15} /> },
  { type: 'table', label: 'Bancada', defaultLabel: 'Bancada', w: 220, h: 110, icon: <LayoutGrid size={15} /> },
  { type: 'light', label: 'Luz LED', defaultLabel: 'LED', w: 160, h: 34, icon: <LampCeiling size={15} /> },
  { type: 'fan', label: 'Ventilador', defaultLabel: 'Ventilador', w: 64, h: 64, icon: <Fan size={15} /> },
  { type: 'door', label: 'Puerta', defaultLabel: 'Puerta', w: 110, h: 20, icon: <DoorOpen size={15} /> },
  { type: 'label', label: 'Etiqueta', defaultLabel: 'Nota', w: 120, h: 32, icon: <Tag size={15} /> },
];

type DragState =
  | {
      kind: 'plant';
      id: number;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      moved: boolean;
    }
  | {
      kind: 'element-move';
      id: number;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
      moved: boolean;
    }
  | {
      kind: 'element-resize';
      id: number;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origW: number;
      origH: number;
    }
  | {
      kind: 'pan';
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origPanX: number;
      origPanY: number;
    };

export function CanvasMap({
  zone,
  plants,
  editMode,
  bulkMode,
  bulkSelectedIds,
  overlay,
  selectedPlantId,
  onChangeOverlay,
  onToggleBulkSelect,
  onSelectPlant,
  onMovePlant,
  onAddElement,
  onUpdateElement,
  onDeleteElement,
}: CanvasMapProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [selectedElemId, setSelectedElemId] = useState<number | null>(null);

  const [localPlants, setLocalPlants] = useState<Record<number, { x: number; y: number }>>({});
  const [localElems, setLocalElems] = useState<
    Record<number, { x: number; y: number; width: number; height: number }>
  >({});

  const dragRef = useRef<DragState | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; scale: number; midX: number; midY: number; panX: number; panY: number } | null>(null);

  const fitToView = () => {
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const pad = 28;
    const sx = (rect.width - pad * 2) / zone.width;
    const sy = (rect.height - pad * 2) / zone.height;
    const nextScale = Math.max(0.35, Math.min(1.4, Math.min(sx, sy)));
    const nextPanX = (rect.width - zone.width * nextScale) / 2;
    const nextPanY = (rect.height - zone.height * nextScale) / 2;
    setScale(nextScale);
    setPan({ x: nextPanX, y: nextPanY });
  };

  useEffect(() => {
    fitToView();
    setSelectedElemId(null);
    setLocalPlants({});
    setLocalElems({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zone.id, zone.width, zone.height]);

  useEffect(() => {
    if (!editMode) setSelectedElemId(null);
  }, [editMode]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const vp = viewportRef.current;
    if (!vp) return;
    const rect = vp.getBoundingClientRect();
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextScale = Math.max(0.3, Math.min(2.6, scale * factor));
    const ratio = nextScale / scale;
    setPan({
      x: cursorX - (cursorX - pan.x) * ratio,
      y: cursorY - (cursorY - pan.y) * ratio,
    });
    setScale(nextScale);
  };

  const handleViewportPointerDown = (e: React.PointerEvent) => {
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      dragRef.current = null;
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const vp = viewportRef.current?.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - (vp?.left ?? 0);
      const midY = (pts[0].y + pts[1].y) / 2 - (vp?.top ?? 0);
      pinchStartRef.current = { dist, scale, midX, midY, panX: pan.x, panY: pan.y };
      return;
    }

    if (dragRef.current) return;
    setSelectedElemId(null);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'pan',
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handleViewportPointerMove = (e: React.PointerEvent) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const p0 = pinchStartRef.current;
      const nextScale = Math.max(0.3, Math.min(2.6, p0.scale * (dist / Math.max(10, p0.dist))));
      const ratio = nextScale / p0.scale;
      setScale(nextScale);
      setPan({
        x: p0.midX - (p0.midX - p0.panX) * ratio,
        y: p0.midY - (p0.midY - p0.panY) * ratio,
      });
      return;
    }

    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;

    const dx = e.clientX - d.startClientX;
    const dy = e.clientY - d.startClientY;

    if (d.kind === 'pan') {
      setPan({ x: d.origPanX + dx, y: d.origPanY + dy });
    } else if (d.kind === 'plant') {
      if (Math.hypot(dx, dy) > 5) d.moved = true;
      const nx = Math.max(24, Math.min(zone.width - 24, d.origX + dx / scale));
      const ny = Math.max(24, Math.min(zone.height - 24, d.origY + dy / scale));
      setLocalPlants((prev) => ({ ...prev, [d.id]: { x: nx, y: ny } }));
    } else if (d.kind === 'element-move') {
      if (Math.hypot(dx, dy) > 4) d.moved = true;
      const nx = Math.max(0, Math.min(zone.width - 16, d.origX + dx / scale));
      const ny = Math.max(0, Math.min(zone.height - 16, d.origY + dy / scale));
      const el = zone.elements.find((x) => x.id === d.id);
      if (el) {
        setLocalElems((prev) => ({ ...prev, [d.id]: { x: nx, y: ny, width: el.width, height: el.height } }));
      }
    } else if (d.kind === 'element-resize') {
      const nw = Math.max(24, d.origW + dx / scale);
      const nh = Math.max(14, d.origH + dy / scale);
      const el = zone.elements.find((x) => x.id === d.id);
      if (el) {
        setLocalElems((prev) => ({ ...prev, [d.id]: { x: el.x, y: el.y, width: nw, height: nh } }));
      }
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) pinchStartRef.current = null;

    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (d.kind === 'plant') {
      const pos = localPlants[d.id];
      if (!d.moved) {
        if (bulkMode) onToggleBulkSelect(d.id);
        else onSelectPlant(d.id);
      } else if (pos && !bulkMode) {
        onMovePlant(d.id, Math.round(pos.x), Math.round(pos.y));
      }
      setLocalPlants((prev) => {
        const copy = { ...prev };
        delete copy[d.id];
        return copy;
      });
    } else if (d.kind === 'element-move') {
      const box = localElems[d.id];
      if (d.moved && box) onUpdateElement(d.id, { x: Math.round(box.x), y: Math.round(box.y) });
      setLocalElems((prev) => {
        const copy = { ...prev };
        delete copy[d.id];
        return copy;
      });
    } else if (d.kind === 'element-resize') {
      const box = localElems[d.id];
      if (box) onUpdateElement(d.id, { width: Math.round(box.width), height: Math.round(box.height) });
      setLocalElems((prev) => {
        const copy = { ...prev };
        delete copy[d.id];
        return copy;
      });
    }
  };

  const startPlantDrag = (e: React.PointerEvent, plant: Plant) => {
    if (editMode) return;
    e.stopPropagation();
    if (bulkMode) {
      onToggleBulkSelect(plant.id);
      return;
    }
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointersRef.current.size >= 2) return;
    viewportRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'plant',
      id: plant.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: plant.x,
      origY: plant.y,
      moved: false,
    };
  };

  const startElementDrag = (e: React.PointerEvent, el: ZoneElement) => {
    if (!editMode) return;
    e.stopPropagation();
    setSelectedElemId(el.id);
    viewportRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'element-move',
      id: el.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      moved: false,
    };
  };

  const startElementResize = (e: React.PointerEvent, el: ZoneElement) => {
    if (!editMode) return;
    e.stopPropagation();
    setSelectedElemId(el.id);
    viewportRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'element-resize',
      id: el.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origW: el.width,
      origH: el.height,
    };
  };

  const selectedElem = zone.elements.find((e) => e.id === selectedElemId) ?? null;

  const pinVisual = (plant: Plant) => {
    const stage = STAGE_META[plant.stage] ?? STAGE_META.vegetacion;
    const waterColor =
      plant.watering_cooldown.status === 'overdue'
        ? '#ef4444'
        : plant.watering_cooldown.status === 'soon'
          ? '#eab308'
          : plant.watering_cooldown.status === 'ok'
            ? '#22c55e'
            : '#64748b';
    const healthColor =
      plant.active_pests_count > 0 ? '#ef4444' : plant.needs_pruning ? '#f59e0b' : '#22c55e';

    const borderColor =
      overlay === 'riego' ? waterColor : overlay === 'salud' ? healthColor : stage.color;

    const pinSize =
      overlay === 'maceta'
        ? Math.max(46, Math.min(110, 38 + Math.sqrt(Math.max(1, plant.pot_liters)) * 12))
        : plant.size || 62;

    return { stage, borderColor, pinSize };
  };

  return (
    <div className="canvas-wrapper">
      {editMode && (
        <div className="edit-toolbar">
          <span className="edit-toolbar-title">Agregar al plano:</span>
          <div className="edit-toolbar-buttons">
            {ELEMENT_PRESETS.map((p) => (
              <button
                key={p.type}
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() =>
                  onAddElement({
                    element_type: p.type,
                    x: Math.round(zone.width / 2 - p.w / 2),
                    y: Math.round(zone.height / 2 - p.h / 2),
                    width: p.w,
                    height: p.h,
                    label: p.defaultLabel,
                  })
                }
              >
                {p.icon}
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {editMode && selectedElem && (
        <div className="elem-inspector">
          <input
            type="text"
            className="input input-sm"
            value={selectedElem.label}
            placeholder="Etiqueta..."
            onChange={(e) => onUpdateElement(selectedElem.id, { label: e.target.value })}
          />
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            title="Rotar 45°"
            onClick={() =>
              onUpdateElement(selectedElem.id, { rotation: (selectedElem.rotation + 45) % 360 })
            }
          >
            <RotateCw size={15} />
            <span>{selectedElem.rotation}°</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            title="Eliminar elemento"
            onClick={() => {
              onDeleteElement(selectedElem.id);
              setSelectedElemId(null);
            }}
          >
            <Trash2 size={15} />
          </button>
        </div>
      )}

      <div
        ref={viewportRef}
        className={`canvas-viewport ${editMode ? 'is-edit-mode' : ''}`}
        onWheel={handleWheel}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
      >
        {/* Overlay mode pills */}
        <div className="overlay-switcher" onPointerDown={(e) => e.stopPropagation()}>
          {(
            [
              ['etapa', 'Etapas'],
              ['riego', 'Riego'],
              ['salud', 'Salud'],
              ['maceta', 'Macetas'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`overlay-pill ${overlay === id ? 'is-active' : ''}`}
              onClick={() => onChangeOverlay(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          className="canvas-stage"
          style={{
            width: zone.width,
            height: zone.height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
          }}
        >
          {zone.elements.map((el) => {
            const box = localElems[el.id] ?? el;
            const isSel = editMode && selectedElemId === el.id;
            return (
              <div
                key={el.id}
                className={`zone-elem elem-${el.element_type} ${isSel ? 'is-selected' : ''} ${
                  editMode ? 'is-editable' : ''
                }`}
                style={{
                  left: box.x,
                  top: box.y,
                  width: box.width,
                  height: box.height,
                  transform: `rotate(${el.rotation}deg)`,
                }}
                onPointerDown={(e) => startElementDrag(e, el)}
              >
                {el.element_type === 'fan' && <Fan size={20} className="elem-icon" />}
                {el.element_type === 'light' && <LampCeiling size={16} className="elem-icon" />}
                {el.label && <span className="elem-label">{el.label}</span>}
                {isSel && (
                  <div
                    className="resize-handle"
                    onPointerDown={(e) => startElementResize(e, el)}
                    title="Redimensionar"
                  />
                )}
              </div>
            );
          })}

          {plants.map((plant) => {
            const pos = localPlants[plant.id] ?? { x: plant.x, y: plant.y };
            const { stage, borderColor, pinSize } = pinVisual(plant);
            const waterStatus = plant.watering_cooldown.status;
            const isSelected = selectedPlantId === plant.id;
            const isBulkSelected = bulkSelectedIds.includes(plant.id);

            return (
              <div
                key={plant.id}
                className={`plant-pin ${isSelected || isBulkSelected ? 'is-selected' : ''} ${
                  editMode ? 'is-dimmed' : ''
                }`}
                style={{ left: pos.x, top: pos.y, width: pinSize }}
                onPointerDown={(e) => startPlantDrag(e, plant)}
              >
                <div
                  className="plant-pin-circle"
                  style={{
                    width: pinSize,
                    height: pinSize,
                    borderColor: isBulkSelected ? '#34d399' : borderColor,
                    background: stage.bg,
                  }}
                >
                  {plant.photo_path ? (
                    <img src={plant.photo_path} alt={plant.name} className="plant-pin-photo" draggable={false} />
                  ) : (
                    <span className="plant-pin-stage" style={{ color: borderColor }}>
                      {overlay === 'maceta' ? `${plant.pot_liters}L` : `${stage.short}·S${plant.stage_week}`}
                    </span>
                  )}

                  {bulkMode && (
                    <span className={`bulk-check ${isBulkSelected ? 'checked' : ''}`}>
                      {isBulkSelected && <Check size={12} />}
                    </span>
                  )}

                  {!bulkMode && (
                    <span className={`water-dot water-${waterStatus}`} title={`Riego: ${waterStatus}`}>
                      <Droplets size={10} />
                    </span>
                  )}

                  {plant.needs_pruning && (
                    <span className="pin-alert pin-alert-prune" title="Necesita poda/cortes">
                      <Scissors size={11} />
                    </span>
                  )}

                  {plant.active_pests_count > 0 && (
                    <span className="pin-alert pin-alert-pest" title="Plaga/hormigas activa">
                      <Bug size={11} />
                    </span>
                  )}
                </div>

                <div className="plant-pin-caption">
                  <span className="plant-pin-name">{plant.name}</span>
                  {plant.strain && <span className="plant-pin-strain">{plant.strain}</span>}
                </div>
              </div>
            );
          })}
        </div>

        <div className="zoom-controls" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon" onClick={() => setScale((s) => Math.min(2.6, s * 1.2))} title="Acercar">
            <Plus size={16} />
          </button>
          <button type="button" className="btn-icon" onClick={() => setScale((s) => Math.max(0.3, s * 0.82))} title="Alejar">
            <Minus size={16} />
          </button>
          <button type="button" className="btn-icon" onClick={fitToView} title="Centrar plano">
            <Maximize2 size={15} />
          </button>
        </div>

        <div className="map-legend" onPointerDown={(e) => e.stopPropagation()}>
          <span><i className="dot dot-ok" /> Riego OK</span>
          <span><i className="dot dot-soon" /> Próximo</span>
          <span><i className="dot dot-overdue" /> Toca regar</span>
          <span className="legend-hint">
            {bulkMode
              ? 'Modo lote: tocá las plantas que quieras seleccionar'
              : editMode
                ? 'Modo edición: arrastrá elementos y redimensioná'
                : 'Arrastrá pines o tocá para abrir ficha'}
          </span>
        </div>
      </div>
    </div>
  );
}
