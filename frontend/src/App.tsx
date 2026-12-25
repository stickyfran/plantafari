import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  CheckSquare,
  ClipboardCheck,
  CloudSun,
  Droplets,
  Flower2,
  Moon,
  PencilRuler,
  Plus,
  QrCode,
  Settings2,
  Sprout,
  Sun,
  WifiOff,
} from 'lucide-react';
import { api, flushOfflineQueue, getOfflineQueueCount } from './api';
import type { ElementType, MapOverlay, Plant, WeatherSnapshot, Zone, ZoneElement } from './types';
import { CanvasMap } from './components/CanvasMap';
import { PlantDrawer } from './components/PlantDrawer';
import { LightsPanel } from './components/LightsPanel';
import { ZoneModal } from './components/ZoneModal';
import { NewPlantModal } from './components/NewPlantModal';
import { TodayPanel } from './components/TodayPanel';
import { WeatherClimatePanel } from './components/WeatherClimatePanel';
import { MixCalculatorModal } from './components/MixCalculatorModal';
import { QrPrintModal } from './components/QrPrintModal';

export function App() {
  const [zones, setZones] = useState<Zone[]>([]);
  const [activeZoneId, setActiveZoneId] = useState<number | null>(null);
  const [plants, setPlants] = useState<Plant[]>([]);
  const [allPlants, setAllPlants] = useState<Plant[]>([]);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [todayCount, setTodayCount] = useState(0);

  const [editMode, setEditMode] = useState(false);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkIds, setBulkIds] = useState<number[]>([]);
  const [overlay, setOverlay] = useState<MapOverlay>('etapa');

  const [selectedPlantId, setSelectedPlantId] = useState<number | null>(null);
  const [showLights, setShowLights] = useState(false);
  const [showToday, setShowToday] = useState(false);
  const [showWeather, setShowWeather] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showNewPlant, setShowNewPlant] = useState(false);
  const [zoneModalState, setZoneModalState] = useState<{ open: boolean; zone?: Zone | null }>({ open: false });

  const [offlineCount, setOfflineCount] = useState(getOfflineQueueCount());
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
    const [zPlants, all, today] = await Promise.all([
      zoneId ? api.listPlants(zoneId) : Promise.resolve([]),
      api.listPlants(),
      api.getToday().catch(() => []),
    ]);
    setPlants(zPlants);
    setAllPlants(all);
    setTodayCount(today.length);
  };

  useEffect(() => {
    loadZones().catch((e) => setError((e as Error).message));
    api.getWeather(false).then(setWeather).catch(() => {});

    // Deep-link from pot QR code: /?plant=12
    const params = new URLSearchParams(window.location.search);
    const pid = Number(params.get('plant'));
    if (pid > 0) setSelectedPlantId(pid);

    const onQueue = () => setOfflineCount(getOfflineQueueCount());
    const onOnline = async () => {
      const synced = await flushOfflineQueue();
      setOfflineCount(getOfflineQueueCount());
      if (synced > 0) {
        loadZones().catch(() => {});
        loadPlants(activeZoneId).catch(() => {});
      }
    };
    window.addEventListener('plantafari:queue-changed', onQueue);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('plantafari:queue-changed', onQueue);
      window.removeEventListener('online', onOnline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadPlants(activeZoneId).catch((e) => setError((e as Error).message));
    setBulkIds([]);
  }, [activeZoneId]);

  const activeZone = zones.find((z) => z.id === activeZoneId) ?? null;
  const mothers = allPlants.filter((p) => p.is_mother);
  const selectedBulkPlants = plants.filter((p) => bulkIds.includes(p.id));

  const handleMovePlant = async (plantId: number, x: number, y: number) => {
    setPlants((prev) => prev.map((p) => (p.id === plantId ? { ...p, x, y } : p)));
    try {
      await api.updatePlantPosition(plantId, { x, y });
    } catch (e) {
      setError((e as Error).message);
      await loadPlants(activeZoneId);
    }
  };

  const handleBulkQuickWater = async () => {
    if (bulkIds.length === 0) return;
    const mlStr = prompt(`¿Cuántos ml por planta para estas ${bulkIds.length} plantas?`, '500');
    if (mlStr === null) return;
    await api.bulkAction({ plant_ids: bulkIds, action: 'water', amount_ml: Number(mlStr) || 500 });
    setBulkIds([]);
    setBulkMode(false);
    await loadPlants(activeZoneId);
  };

  const handleBulkFlora = async () => {
    if (bulkIds.length === 0) return;
    if (!confirm(`¿Pasar ${bulkIds.length} planta(s) a Floración ahora?`)) return;
    await api.bulkAction({ plant_ids: bulkIds, action: 'stage', stage: 'floracion' });
    setBulkIds([]);
    setBulkMode(false);
    await loadPlants(activeZoneId);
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
              <span className={`zone-light-dot ${z.photoperiod.should_be_on ? 'on' : 'off'}`} />
            </button>
          ))}
          <button type="button" className="zone-tab zone-tab-add" title="Nueva zona" onClick={() => setZoneModalState({ open: true, zone: null })}>
            <Plus size={15} />
          </button>
        </div>

        <div className="topbar-actions">
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowToday(true)} title="Hoy toca">
            <ClipboardCheck size={15} />
            <span className="hide-sm">Hoy</span>
            {todayCount > 0 && <span className="count-pill">{todayCount}</span>}
          </button>

          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowWeather(true)} title="Clima y VPD">
            <CloudSun size={15} />
            <span className="hide-sm">
              {weather ? `${Math.round(weather.current_temp_c)}° · ${weather.current_rh_pct}%` : 'Clima'}
            </span>
            {weather && weather.alerts.length > 0 && <span className="count-pill count-warn">{weather.alerts.length}</span>}
          </button>

          <button
            type="button"
            className={`btn btn-sm ${bulkMode ? 'btn-accent' : 'btn-ghost'}`}
            onClick={() => { setBulkMode((v) => !v); setEditMode(false); setBulkIds([]); }}
            title="Acciones en lote"
          >
            <CheckSquare size={15} />
            <span className="hide-sm">Lote</span>
          </button>

          <button type="button" className="btn btn-sm btn-ghost hide-xs" onClick={() => setShowCalc(true)} title="Calculadora de bidón">
            <Calculator size={15} />
          </button>

          {activeZone && (
            <button type="button" className="btn btn-sm btn-ghost hide-xs" onClick={() => setShowQr(true)} title="Etiquetas QR">
              <QrCode size={15} />
            </button>
          )}

          {activeZone && (
            <button type="button" className="btn btn-sm btn-ghost hide-xs" onClick={() => setZoneModalState({ open: true, zone: activeZone })} title="Configurar zona">
              <Settings2 size={15} />
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm ${editMode ? 'btn-warning' : 'btn-ghost'}`}
            onClick={() => { setEditMode((v) => !v); setBulkMode(false); }}
          >
            {editMode ? <Check size={15} /> : <PencilRuler size={15} />}
            <span className="hide-sm">{editMode ? 'Listo' : 'Plano'}</span>
          </button>

          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setShowLights(true)} title="Luces SmartLife/Tuya">
            {activeZone?.photoperiod.should_be_on ? <Sun size={15} /> : <Moon size={15} />}
            <span className="hide-sm">{activeZone ? activeZone.photoperiod.label : 'Luces'}</span>
          </button>

          <button type="button" className="btn btn-sm btn-primary" disabled={!activeZone} onClick={() => setShowNewPlant(true)}>
            <Plus size={16} /><span>Planta</span>
          </button>
        </div>
      </header>

      {offlineCount > 0 && (
        <div className="global-warn">
          <span><WifiOff size={14} /> {offlineCount} acción(es) en cola offline — se sincronizarán al volver la conexión.</span>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => flushOfflineQueue().then(() => setOfflineCount(getOfflineQueueCount()))}>
            Reintentar
          </button>
        </div>
      )}

      {error && (
        <div className="global-error">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>✕</button>
        </div>
      )}

      {activeZone && (
        <div className="subbar">
          <span><b>{plants.length}</b> plantas en {activeZone.name}</span>
          {overdueCount > 0 && <span className="pill pill-overdue">{overdueCount} para regar</span>}
          {activeZone.latest_climate && (
            <span className="pill pill-ok">
              {activeZone.latest_climate.temp_c}°C · {activeZone.latest_climate.rh_pct}% · VPD {activeZone.latest_climate.vpd_kpa}
            </span>
          )}
          {weather && weather.alerts.length > 0 && (
            <button type="button" className="pill pill-soon" style={{ border: 'none', cursor: 'pointer' }} onClick={() => setShowWeather(true)}>
              <AlertTriangle size={12} /> {weather.alerts[0].title}
            </button>
          )}
          <span className="subbar-right hide-sm">
            {activeZone.dli ? `DLI ${activeZone.dli} · ` : ''}
            Luz {activeZone.photoperiod.label}: <b>{activeZone.photoperiod.should_be_on ? 'ON' : 'OFF'}</b>
          </span>
        </div>
      )}

      {bulkMode && (
        <div className="bulk-bar">
          <span><b>{bulkIds.length}</b> seleccionadas</span>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => setBulkIds(plants.map((p) => p.id))}>
            Todas ({plants.length})
          </button>
          <button type="button" className="btn btn-xs btn-primary" disabled={bulkIds.length === 0} onClick={handleBulkQuickWater}>
            <Droplets size={13} /> Regar lote
          </button>
          <button type="button" className="btn btn-xs btn-accent" disabled={bulkIds.length === 0} onClick={() => setShowCalc(true)}>
            <Calculator size={13} /> Bidón / Comida
          </button>
          <button type="button" className="btn btn-xs btn-flora" disabled={bulkIds.length === 0} onClick={handleBulkFlora}>
            <Flower2 size={13} /> A Flora
          </button>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => { setBulkMode(false); setBulkIds([]); }}>
            Salir
          </button>
        </div>
      )}

      <main className="main-area">
        {activeZone ? (
          <CanvasMap
            zone={activeZone}
            plants={plants}
            editMode={editMode}
            bulkMode={bulkMode}
            bulkSelectedIds={bulkIds}
            overlay={overlay}
            selectedPlantId={selectedPlantId}
            onChangeOverlay={setOverlay}
            onToggleBulkSelect={(id) =>
              setBulkIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
            }
            onSelectPlant={(id) => setSelectedPlantId(id)}
            onMovePlant={handleMovePlant}
            onAddElement={async (el: { element_type: ElementType; x: number; y: number; width: number; height: number; label: string }) => {
              await api.createElement(activeZone.id, el);
              await loadZones();
            }}
            onUpdateElement={async (elemId: number, patch: Partial<ZoneElement>) => {
              setZones((prev) =>
                prev.map((z) =>
                  z.id === activeZone.id
                    ? { ...z, elements: z.elements.map((e) => (e.id === elemId ? { ...e, ...patch } : e)) }
                    : z,
                ),
              );
              await api.updateElement(activeZone.id, elemId, patch);
            }}
            onDeleteElement={async (elemId: number) => {
              await api.deleteElement(activeZone.id, elemId);
              await loadZones();
            }}
          />
        ) : (
          <div className="empty-state">
            <Sprout size={42} />
            <h2>Creá tu primer espacio de cultivo</h2>
            <button type="button" className="btn btn-primary" onClick={() => setZoneModalState({ open: true, zone: null })}>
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
          onDeleted={() => { setSelectedPlantId(null); loadPlants(activeZoneId); }}
        />
      )}

      {showToday && (
        <TodayPanel
          weather={weather}
          onClose={() => setShowToday(false)}
          onOpenPlant={(id) => setSelectedPlantId(id)}
          onOpenWeather={() => { setShowToday(false); setShowWeather(true); }}
        />
      )}

      {showWeather && (
        <WeatherClimatePanel
          weather={weather}
          zones={zones}
          activeZoneId={activeZoneId}
          onClose={() => setShowWeather(false)}
          onWeatherUpdated={setWeather}
          onZonesChanged={loadZones}
        />
      )}

      {showLights && (
        <LightsPanel zones={zones} onClose={() => setShowLights(false)} onZonesChanged={loadZones} />
      )}

      {showCalc && (
        <MixCalculatorModal
          selectedPlants={selectedBulkPlants.length > 0 ? selectedBulkPlants : plants}
          onClose={() => setShowCalc(false)}
          onApplied={() => { setBulkIds([]); setBulkMode(false); loadPlants(activeZoneId); }}
        />
      )}

      {showQr && activeZone && (
        <QrPrintModal zone={activeZone} plants={plants} onClose={() => setShowQr(false)} />
      )}

      {showNewPlant && activeZone && (
        <NewPlantModal
          zone={activeZone}
          mothers={mothers}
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
