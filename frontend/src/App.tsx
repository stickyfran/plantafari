import { useEffect, useState } from 'react';
import {
  PencilRuler,
  Plus,
  Settings2,
  Sprout,
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import { api } from './api';
import type { ElementType, Plant, Zone, ZoneElement } from './types';
import { CanvasMap } from './components/CanvasMap';
import { PlantDrawer } from './components/PlantDrawer';
import { LightsPanel } from './components/LightsPanel';
import { ZoneModal } from './components/ZoneModal';
import { NewPlantModal } from './components/NewPlantModal';

export function App() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [activeZoneId, setActiveZoneId] = useState<number | null>(null);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [editMode, setEditMode] = useState(false);
  const [selectedPlantId, setSelectedPlantId] = useState<number | null>(null);
  const [showLights, setShowLights] = useState(false);
  const [showNewPlant, setShowNewPlant] = useState(false);
  const [zoneModalState, setZoneModalState] = useState<{ open: boolean; zone?: Zone | null }>({
    open: false,
  });
  const [error, setError] = useState<string | null>(null);

  const loadZones = async () => {
    const list = await api.listZones();
    setZones(list);
    setActiveZoneId((prev) => {
      if (prev && list.some((z) => z.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
  };

  const loadPlants = async (zoneId: number | null) => {
    if (!zoneId) {
      setPlants([]);
      return;
    }
    const list = await api.listPlants(zoneId);
    setPlants(list);
  };

  useEffect(() => {
    loadZones().catch((e) => setError((e as Error).message));
  }, []);

  useEffect(() => {
    loadPlants(activeZoneId).catch((e) => setError((e as Error).message));
  }, [activeZoneId]);

  const activeZone = zones.find((z) => z.id === activeZoneId) ?? null;

  const handleMovePlant = async (plantId: number, x: number, y: number) => {
    setPlants((prev) => prev.map((p) => (p.id === plantId ? { ...p, x, y } : p)));
    try {
      await api.updatePlantPosition(plantId, { x, y });
    } catch (e) {
      setError((e as Error).message);
      await loadPlants(activeZoneId);
    }
  };

  const handleAddElement = async (el: {
    element_type: ElementType;
    x: number;
    y: number;
    width: number;
    height: number;
    label: string;
  }) => {
    if (!activeZone) return;
    await api.createElement(activeZone.id, el);
    await loadZones();
  };

  const handleUpdateElement = async (elemId: number, patch: Partial<ZoneElement>) => {
    if (!activeZone) return;
    setZones((prev) =>
      prev.map((z) =>
        z.id === activeZone.id
          ? {
              ...z,
              elements: z.elements.map((e) => (e.id === elemId ? { ...e, ...patch } : e)),
            }
          : z,
      ),
    );
    await api.updateElement(activeZone.id, elemId, patch);
  };

  const handleDeleteElement = async (elemId: number) => {
    if (!activeZone) return;
    await api.deleteElement(activeZone.id, elemId);
    await loadZones();
  };

  const overdueCount = plants.filter((p) => p.watering_cooldown.status === 'overdue').length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-logo"><Sprout size={19} /></span>
          <span className="brand-name">Plantafari</span>
        </div>

        <div className="zone-tabs">
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              className={`zone-tab ${z.id === activeZoneId ? 'is-active' : ''}`}
              onClick={() => setActiveZoneId(z.id)}
            >
              <span>{z.name}</span>
              <span
                className={`zone-light-dot ${z.photoperiod.should_be_on ? 'on' : 'off'}`}
                title={`Fotoperíodo ${z.photoperiod.label}`}
              />
            </button>
          ))}
          <button
            type="button"
            className="zone-tab zone-tab-add"
            title="Crear nueva zona"
            onClick={() => setZoneModalState({ open: true, zone: null })}
          >
            <Plus size={15} />
          </button>
        </div>

        <div className="topbar-actions">
          {activeZone && (
            <button
              type="button"
              className="btn btn-sm btn-ghost hide-xs"
              title="Configurar zona"
              onClick={() => setZoneModalState({ open: true, zone: activeZone })}
            >
              <Settings2 size={15} />
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${editMode ? 'btn-warning' : 'btn-ghost'}`}
            onClick={() => setEditMode((v) => !v)}
          >
            {editMode ? <Check size={15} /> : <PencilRuler size={15} />}
            <span className="hide-sm">{editMode ? 'Listo' : 'Editar plano'}</span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setShowLights(true)}
            title="Luces y Fotoperíodo"
          >
            {activeZone?.photoperiod.should_be_on ? <Sun size={15} /> : <Moon size={15} />}
            <span className="hide-sm">
              {activeZone ? activeZone.photoperiod.label : 'Luces'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-primary"
            disabled={!activeZone}
            onClick={() => setShowNewPlant(true)}
          >
            <Plus size={16} />
            <span>Planta</span>
          </button>
        </div>
      </header>

      {error && (
        <div className="global-error">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {activeZone && (
        <div className="subbar">
          <span>
            <b>{plants.length}</b> {plants.length === 1 ? 'planta' : 'plantas'} en {activeZone.name}
          </span>
          {overdueCount > 0 && (
            <span className="pill pill-overdue">{overdueCount} para regar</span>
          )}
          <span className="subbar-right">
            Luz {activeZone.photoperiod.label}:{' '}
            <b>{activeZone.photoperiod.should_be_on ? 'Encendida' : 'Apagada'}</b>
          </span>
        </div>
      )}

      <main className="main-area">
        {activeZone ? (
          <CanvasMap
            zone={activeZone}
            plants={plants}
            editMode={editMode}
            selectedPlantId={selectedPlantId}
            onSelectPlant={(id) => setSelectedPlantId(id)}
            onMovePlant={handleMovePlant}
            onAddElement={handleAddElement}
            onUpdateElement={handleUpdateElement}
            onDeleteElement={handleDeleteElement}
          />
        ) : (
          <div className="empty-state">
            <Sprout size={42} />
            <h2>Creá tu primer espacio de cultivo</h2>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setZoneModalState({ open: true, zone: null })}
            >
              <Plus size={16} /> Crear espacio
            </button>
          </div>
        )}
      </main>

      {selectedPlantId !== null && (
        <PlantDrawer
          plantId={selectedPlantId}
          zones={zones}
          onClose={() => setSelectedPlantId(null)}
          onUpdated={() => loadPlants(activeZoneId)}
          onDeleted={() => {
            setSelectedPlantId(null);
            loadPlants(activeZoneId);
          }}
        />
      )}

      {showLights && (
        <LightsPanel
          zones={zones}
          onClose={() => setShowLights(false)}
          onZonesChanged={loadZones}
        />
      )}

      {showNewPlant && activeZone && (
        <NewPlantModal
          zone={activeZone}
          onClose={() => setShowNewPlant(false)}
          onCreate={async (data) => {
            const created = await api.createPlant(data);
            await loadPlants(activeZoneId);
            setSelectedPlantId(created.id);
          }}
        />
      )}

      {zoneModalState.open && (
        <ZoneModal
          zone={zoneModalState.zone}
          onClose={() => setZoneModalState({ open: false })}
          onSave={async (data) => {
            if (zoneModalState.zone) {
              await api.updateZone(zoneModalState.zone.id, data);
              await loadZones();
            } else {
              const created = await api.createZone(data);
              await loadZones();
              setActiveZoneId(created.id);
            }
          }}
          onDelete={async (id) => {
            await api.deleteZone(id);
            await loadZones();
          }}
        />
      )}
    </div>
  );
}
export default App;
