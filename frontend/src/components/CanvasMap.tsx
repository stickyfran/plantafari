import React, { useEffect, useRef, useState } from 'react';
import {
  Bug,
  Check,
  Copy,
  Droplets,
  Fan,
  FlaskConical,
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
  BoxSelect,
} from 'lucide-react';
import { PlantIcon, STRAIN_COLORS } from './PlantIcon';
import type { ElementType, MapOverlay, Plant, Zone, ZoneElement } from '../types';

interface CanvasMapProps {
  zone: Zone;
  plants: Plant[];
  editMode: boolean;
  selectMode: boolean;
  overlay: MapOverlay;
  selectedPlantId: number | null;
  selectedPlantIds: Set<number>;
  plantColors: Record<number, string>;
  plantHeights: Record<number, number>;
  plantGroupBadge: Record<number, { name: string; color: string }>;
  onChangeOverlay: (overlay: MapOverlay) => void;
  onSetPlantColor: (plant: Plant, color: string | null, applyToStrain: boolean) => void;
  onSelectPlant: (plantId: number) => void;
  onToggleSelectPlant: (plantId: number) => void;
  onSetSelectedPlants: (plantIds: number[], additive: boolean) => void;
  onMovePlant: (plantId: number, x: number, y: number) => void;
  onDuplicatePlant: (plant: Plant) => void;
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
  { type: 'rect', label: 'Rectángulo planta', defaultLabel: 'Sector', w: 200, h: 140, icon: <BoxSelect size={15} /> },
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
      edge: 'n' | 's' | 'e' | 'w' | 'se';
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origX: number;
      origY: number;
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
    }
  | {
      kind: 'marquee';
      pointerId: number;
      startX: number;
      startY: number;
      additive: boolean;
    };

export function CanvasMap({
  zone,
  plants,
  editMode,
  selectMode,
  overlay,
  selectedPlantId,
  selectedPlantIds,
  plantColors,
  plantHeights,
  plantGroupBadge,
  onChangeOverlay,
  onSetPlantColor,
  onSelectPlant,
  onToggleSelectPlant,
  onSetSelectedPlants,
  onMovePlant,
  onDuplicatePlant,
  onAddElement,
  onUpdateElement,
  onDeleteElement,
}: CanvasMapProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 24, y: 24 });
  const [selectedElemId, setSelectedElemId] = useState<number | null>(null);
  const [contextMenu, setContextMenu] = useState<{ plant: Plant; x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);

  // Optimistic local positions while dragging for 60fps smoothness
  const [localPlants, setLocalPlants] = useState<Record<number, { x: number; y: number }>>({});
  const [localElems, setLocalElems] = useState<
    Record<number, { x: number; y: number; width: number; height: number }>
  >({});

  const dragRef = useRef<DragState | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; scale: number; midX: number; midY: number; panX: number; panY: number } | null>(
    null,
  );

  // Fit zone to viewport on zone change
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
    if (!editMode) {
      setSelectedElemId(null);
    }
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

    // Two-finger pinch zoom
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
    setContextMenu(null);
    setSelectedElemId(null);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    // Marquee multi-selection when selectMode is ON or Shift is held
    if (!editMode && (selectMode || e.shiftKey)) {
      const vp = viewportRef.current?.getBoundingClientRect();
      const sx = e.clientX - (vp?.left ?? 0);
      const sy = e.clientY - (vp?.top ?? 0);
      setMarquee({ x1: sx, y1: sy, x2: sx, y2: sy });
      dragRef.current = {
        kind: 'marquee',
        pointerId: e.pointerId,
        startX: sx,
        startY: sy,
        additive: e.shiftKey,
      };
      return;
    }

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

    if (d.kind === 'marquee') {
      const vp = viewportRef.current?.getBoundingClientRect();
      const cx = e.clientX - (vp?.left ?? 0);
      const cy = e.clientY - (vp?.top ?? 0);
      setMarquee({ x1: d.startX, y1: d.startY, x2: cx, y2: cy });
      return;
    }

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
        setLocalElems((prev) => ({
          ...prev,
          [d.id]: { x: nx, y: ny, width: el.width, height: el.height },
        }));
      }
    } else if (d.kind === 'element-resize') {
      const sdx = dx / scale;
      const sdy = dy / scale;
      let nx = d.origX;
      let ny = d.origY;
      let nw = d.origW;
      let nh = d.origH;
      if (d.edge === 'e' || d.edge === 'se') {
        nw = Math.max(24, d.origW + sdx);
      }
      if (d.edge === 's' || d.edge === 'se') {
        nh = Math.max(14, d.origH + sdy);
      }
      if (d.edge === 'w') {
        const nextW = Math.max(24, d.origW - sdx);
        nx = d.origX + (d.origW - nextW);
        nw = nextW;
      }
      if (d.edge === 'n') {
        const nextH = Math.max(14, d.origH - sdy);
        ny = d.origY + (d.origH - nextH);
        nh = nextH;
      }
      setLocalElems((prev) => ({
        ...prev,
        [d.id]: { x: nx, y: ny, width: nw, height: nh },
      }));
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }

    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (d.kind === 'marquee') {
      const m = marquee;
      setMarquee(null);
      if (m) {
        const minX = Math.min(m.x1, m.x2);
        const maxX = Math.max(m.x1, m.x2);
        const minY = Math.min(m.y1, m.y2);
        const maxY = Math.max(m.y1, m.y2);
        if (Math.hypot(maxX - minX, maxY - minY) > 6) {
          const hitIds = plants
            .filter((p) => {
              const px = pan.x + p.x * scale;
              const py = pan.y + p.y * scale;
              return px >= minX && px <= maxX && py >= minY && py <= maxY;
            })
            .map((p) => p.id);
          onSetSelectedPlants(hitIds, d.additive);
        } else if (!d.additive) {
          onSetSelectedPlants([], false);
        }
      }
    } else if (d.kind === 'plant') {
      const pos = localPlants[d.id];
      if (!d.moved) {
        onSelectPlant(d.id);
      } else if (pos) {
        onMovePlant(d.id, Math.round(pos.x), Math.round(pos.y));
      }
      setLocalPlants((prev) => {
        const copy = { ...prev };
        delete copy[d.id];
        return copy;
      });
    } else if (d.kind === 'element-move') {
      const box = localElems[d.id];
      if (d.moved && box) {
        onUpdateElement(d.id, { x: Math.round(box.x), y: Math.round(box.y) });
      }
      setLocalElems((prev) => {
        const copy = { ...prev };
        delete copy[d.id];
        return copy;
      });
    } else if (d.kind === 'element-resize') {
      const box = localElems[d.id];
      if (box) {
        onUpdateElement(d.id, {
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
        });
      }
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

  const startElementResize = (
    e: React.PointerEvent,
    el: ZoneElement,
    edge: 'n' | 's' | 'e' | 'w' | 'se',
  ) => {
    if (!editMode) return;
    e.stopPropagation();
    setSelectedElemId(el.id);
    viewportRef.current?.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: 'element-resize',
      id: el.id,
      edge,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    };
  };

  const selectedElem = zone.elements.find((e) => e.id === selectedElemId) ?? null;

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
        className={`canvas-viewport ${editMode ? 'is-edit-mode' : ''} ${selectMode ? 'is-select-mode' : ''}`}
        onWheel={handleWheel}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
      >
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
          {/* Zone architectural elements */}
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
                  <>
                    <div
                      className="resize-edge resize-edge-e"
                      onPointerDown={(e) => startElementResize(e, el, 'e')}
                      title="Redimensionar borde derecho"
                    />
                    <div
                      className="resize-edge resize-edge-w"
                      onPointerDown={(e) => startElementResize(e, el, 'w')}
                      title="Redimensionar borde izquierdo"
                    />
                    <div
                      className="resize-edge resize-edge-s"
                      onPointerDown={(e) => startElementResize(e, el, 's')}
                      title="Redimensionar borde inferior"
                    />
                    <div
                      className="resize-edge resize-edge-n"
                      onPointerDown={(e) => startElementResize(e, el, 'n')}
                      title="Redimensionar borde superior"
                    />
                    <div
                      className="resize-handle"
                      onPointerDown={(e) => startElementResize(e, el, 'se')}
                      title="Redimensionar"
                    />
                  </>
                )}
              </div>
            );
          })}

          {/* Plant pins */}
          {plants.map((plant) => {
            const pos = localPlants[plant.id] ?? { x: plant.x, y: plant.y };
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
            const pinColor =
              overlay === 'riego'
                ? waterColor
                : overlay === 'salud'
                  ? healthColor
                  : plantColors[plant.id] ?? stage.color;
            const waterStatus = plant.watering_cooldown.status;
            const feedStatus = plant.feeding_cooldown.status;
            const isSelected = selectedPlantId === plant.id;
            const isMultiSelected = selectedPlantIds.has(plant.id);
            const plantHeight = plantHeights[plant.id];
            const groupBadge = plantGroupBadge[plant.id];
            const pinSize =
              overlay === 'maceta'
                ? Math.max(48, Math.min(110, 40 + Math.sqrt(Math.max(1, plant.pot_liters)) * 12))
                : plant.size || 64;

            return (
              <div
                key={plant.id}
                className={`plant-pin ${isSelected ? 'is-selected' : ''} ${
                  isMultiSelected ? 'is-multi-selected' : ''
                } ${editMode ? 'is-dimmed' : ''}`}
                style={{
                  left: pos.x,
                  top: pos.y,
                  width: Math.max(pinSize, 76),
                }}
                onPointerDown={(e) => {
                  if (e.button === 2) {
                    e.stopPropagation();
                    return;
                  }
                  setContextMenu(null);
                  if (!editMode && (selectMode || e.shiftKey)) {
                    e.stopPropagation();
                    onToggleSelectPlant(plant.id);
                    return;
                  }
                  startPlantDrag(e, plant);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const vp = viewportRef.current?.getBoundingClientRect();
                  setContextMenu({
                    plant,
                    x: e.clientX - (vp?.left ?? 0),
                    y: e.clientY - (vp?.top ?? 0),
                  });
                }}
              >
                <div
                  className="plant-pin-shape"
                  style={{
                    width: pinSize,
                    height: pinSize,
                    borderColor: pinColor,
                    background: 'var(--surface)',
                  }}
                >
                  {plant.photo_path ? (
                    <img src={plant.photo_path} alt={plant.name} className="plant-pin-photo" draggable={false} />
                  ) : (
                    <PlantIcon stage={plant.stage} color={pinColor} size={Math.round(pinSize * 0.68)} />
                  )}

                  {/* Watering cooldown indicator dot */}
                  <span
                    className={`water-dot water-${waterStatus}`}
                    title={`Riego: ${waterStatus}`}
                  >
                    <Droplets size={10} />
                  </span>

                  {/* Feeding cooldown alert */}
                  {(feedStatus === 'overdue' || feedStatus === 'soon') && (
                    <span
                      className={`pin-alert pin-alert-feed feed-${feedStatus}`}
                      title={`Fertilizar: ${feedStatus === 'overdue' ? 'atrasado' : 'próximo'}`}
                    >
                      <FlaskConical size={10} />
                    </span>
                  )}

                  {/* Pruning alert */}
                  {plant.needs_pruning && (
                    <span className="pin-alert pin-alert-prune" title="Necesita poda/cortes">
                      <Scissors size={10} />
                    </span>
                  )}

                  {/* Active pest alert */}
                  {plant.active_pests_count > 0 && (
                    <span className="pin-alert pin-alert-pest" title="Plaga/hormigas activa">
                      <Bug size={10} />
                    </span>
                  )}

                  {isMultiSelected && (
                    <span className="pin-select-check" title="Seleccionada">
                      <Check size={11} />
                    </span>
                  )}
                </div>

                <div className="plant-pin-caption" style={{ borderColor: plantColors[plant.id] ? `${pinColor}88` : undefined }}>
                  <div className="plant-pin-meta">
                    {groupBadge && (
                      <span
                        className="pin-group-dot"
                        style={{ background: groupBadge.color }}
                        title={`Grupo: ${groupBadge.name}`}
                      />
                    )}
                    <span className="plant-pin-stage-tag" style={{ color: pinColor }}>
                      {stage.short}·S{plant.stage_week}
                    </span>
                    <span className="plant-pin-name">{plant.name}</span>
                  </div>
                  {(plant.strain || plantHeight) && (
                    <span className="plant-pin-strain">
                      {plant.strain}
                      {plant.strain && plantHeight ? ' · ' : ''}
                      {plantHeight ? `${plantHeight}cm` : ''}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Marquee selection box */}
        {marquee && (
          <div
            className="selection-box"
            style={{
              left: Math.min(marquee.x1, marquee.x2),
              top: Math.min(marquee.y1, marquee.y2),
              width: Math.abs(marquee.x2 - marquee.x1),
              height: Math.abs(marquee.y2 - marquee.y1),
            }}
          />
        )}

        {/* Context menu on right-click */}
        {contextMenu && (
          <div
            className="context-menu"
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="context-menu-title">{contextMenu.plant.name}</div>
            <button
              type="button"
              onClick={() => {
                onDuplicatePlant(contextMenu.plant);
                setContextMenu(null);
              }}
            >
              <Copy size={14} /> Duplicar planta
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectPlant(contextMenu.plant.id);
                setContextMenu(null);
              }}
            >
              Abrir ficha
            </button>
            <div className="context-colors">
              <div className="context-colors-label">Color (genética)</div>
              <div className="color-swatch-row">
                {STRAIN_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`color-swatch ${plantColors[contextMenu.plant.id] === c.hex ? 'is-active' : ''}`}
                    style={{ background: c.hex }}
                    title={`Color ${c.label}`}
                    onClick={() => {
                      onSetPlantColor(contextMenu.plant, c.hex, false);
                      setContextMenu(null);
                    }}
                  />
                ))}
              </div>
              {contextMenu.plant.strain && (
                <button
                  type="button"
                  className="context-strain-btn"
                  onClick={() => {
                    const color = plantColors[contextMenu.plant.id] ?? STRAIN_COLORS[0].hex;
                    onSetPlantColor(contextMenu.plant, color, true);
                    setContextMenu(null);
                  }}
                >
                  Aplicar color a toda la cepa
                </button>
              )}
              {plantColors[contextMenu.plant.id] && (
                <button
                  type="button"
                  className="context-strain-btn"
                  onClick={() => {
                    onSetPlantColor(contextMenu.plant, null, false);
                    setContextMenu(null);
                  }}
                >
                  Restablecer color
                </button>
              )}
            </div>
          </div>
        )}

        {/* Floating zoom controls */}
        <div className="zoom-controls" onPointerDown={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setScale((s) => Math.min(2.6, s * 1.2))}
            title="Acercar"
          >
            <Plus size={16} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => setScale((s) => Math.max(0.3, s * 0.82))}
            title="Alejar"
          >
            <Minus size={16} />
          </button>
          <button type="button" className="btn-icon" onClick={fitToView} title="Centrar plano">
            <Maximize2 size={15} />
          </button>
        </div>

        {/* Legend bar */}
        <div className="map-legend" onPointerDown={(e) => e.stopPropagation()}>
          <span><i className="dot dot-ok" /> Riego OK</span>
          <span><i className="dot dot-soon" /> Próximo</span>
          <span><i className="dot dot-overdue" /> Toca regar</span>
          <span className="legend-hint">
            {editMode ? 'Modo edición: arrastrá elementos y redimensioná' : 'Arrastrá pines o tocá para abrir ficha'}
          </span>
        </div>
      </div>
    </div>
  );
}
