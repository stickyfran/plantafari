import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  BoxSelect,
  Bug,
  Calculator,
  Check,
  ClipboardCheck,
  CloudSun,
  Droplets,
  FlaskConical,
  Moon,
  PencilRuler,
  Plus,
  QrCode,
  Scissors,
  Settings2,
  Sprout,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { api, flushOfflineQueue, getOfflineQueueCount } from './api';
import { buildUpcomingTasks } from './utils/tasks';
import type { ElementType, MapOverlay, Plant, WeatherSnapshot, Zone, ZoneElement } from './types';
import { CanvasMap } from './components/CanvasMap';
import { PlantDrawer } from './components/PlantDrawer';
import { LightsPanel } from './components/LightsPanel';
import { ZoneModal } from './components/ZoneModal';
import { NewPlantModal } from './components/NewPlantModal';
import { BulkBar, type PlantGroup } from './components/BulkBar';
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
  const [overlay, setOverlay] = useState<MapOverlay>('etapa');
  const [editMode, setEditMode] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedPlantIds, setSelectedPlantIds] = useState<Set<number>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [selectedPlantId, setSelectedPlantId] = useState<number | null>(null);
  const [showLights, setShowLights] = useState(false);
  const [showToday, setShowToday] = useState(false);
  const [showWeather, setShowWeather] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showNewPlant, setShowNewPlant] = useState(false);
  const [offlineCount, setOfflineCount] = useState(getOfflineQueueCount());
  const [zoneModalState, setZoneModalState] = useState<{ open: boolean; zone?: Zone | null }>({
    open: false,
  });
  const [error, setError] = useState<string | null>(null);
  const [plantColors, setPlantColors] = useState<Record<number, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('plantafari_plant_colors') || '{}');
    } catch {
      return {};
    }
  });
  const [plantHeights, setPlantHeights] = useState<Record<number, number>>(() => {
    try {
      return JSON.parse(localStorage.getItem('plantafari_plant_heights') || '{}');
    } catch {
      return {};
    }
  });
  const [plantGroups, setPlantGroups] = useState<PlantGroup[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('plantafari_plant_groups') || '[]');
    } catch {
      return [];
    }
  });
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const notifiedTasksRef = useRef<Set<string>>(new Set());

  const handleSetPlantColor = (plant: Plant, color: string | null, applyToStrain: boolean) => {
    setPlantColors((prev) => {
      const next = { ...prev };
      const targets =
        applyToStrain && plant.strain
          ? plants.filter((p) => p.strain.toLowerCase() === plant.strain.toLowerCase())
          : [plant];
      for (const t of targets) {
        if (color) next[t.id] = color;
        else delete next[t.id];
      }
      localStorage.setItem('plantafari_plant_colors', JSON.stringify(next));
      return next;
    });
  };

  const sendPwaNotification = async (title: string, body: string) => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(title, {
          body,
          icon: '/icon.svg',
          badge: '/icon.svg',
        });
      } else {
        new Notification(title, { body, icon: '/icon.svg' });
      }
    } catch {
      // Ignore notification errors in restricted contexts
    }
  };

  const handleEnableNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      await sendPwaNotification(
        'Plantafari activo',
        'Vas a recibir avisos de riego, fertilización, poda y plagas.',
      );
    }
  };

  const loadZones = async () => {
    const list = await api.listZones();
    setZones(list);
    setActiveZoneId((prev) => {
      if (prev && list.some((z) => z.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
  };

  const loadPlants = async (zoneId: number | null) => {
    const [zList, allList, todayList] = await Promise.all([
      zoneId ? api.listPlants(zoneId) : Promise.resolve([]),
      api.listPlants(),
      api.getToday().catch(() => []),
    ]);
    setPlants(zList);
    setAllPlants(allList);
    setTodayCount(todayList.length);
  };

  useEffect(() => {
    loadZones().catch((e) => setError((e as Error).message));
    api.getWeather(false).then(setWeather).catch(() => {});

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
  }, [activeZoneId]);

  const savePlantHeights = (next: Record<number, number>) => {
    setPlantHeights(next);
    localStorage.setItem('plantafari_plant_heights', JSON.stringify(next));
  };

  const savePlantGroups = (next: PlantGroup[]) => {
    setPlantGroups(next);
    localStorage.setItem('plantafari_plant_groups', JSON.stringify(next));
  };

  const handleToggleSelectPlant = (plantId: number) => {
    setSelectedPlantIds((prev) => {
      const next = new Set(prev);
      if (next.has(plantId)) next.delete(plantId);
      else next.add(plantId);
      return next;
    });
  };

  const handleSetSelectedPlants = (ids: number[], additive: boolean) => {
    setSelectedPlantIds((prev) => {
      const next = additive ? new Set(prev) : new Set<number>();
      for (const id of ids) next.add(id);
      return next;
    });
  };

  const handleBulkSetHeight = (heightCm: number) => {
    const next = { ...plantHeights };
    for (const id of selectedPlantIds) next[id] = heightCm;
    savePlantHeights(next);
  };

  const handleBulkSetNeedsPruning = async (needsPruning: boolean) => {
    if (selectedPlantIds.size === 0) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        Array.from(selectedPlantIds).map((id) =>
          api.setNeedsPruning(id, { needs_pruning: needsPruning }),
        ),
      );
      await loadPlants(activeZoneId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkChangeStage = async (stage: string) => {
    if (selectedPlantIds.size === 0) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        Array.from(selectedPlantIds).map((id) => api.changeStage(id, { stage })),
      );
      await loadPlants(activeZoneId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkWater = async () => {
    if (selectedPlantIds.size === 0) return;
    setBulkBusy(true);
    try {
      await Promise.all(
        Array.from(selectedPlantIds).map((id) => api.waterPlant(id, { amount_ml: 500 })),
      );
      await loadPlants(activeZoneId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleAssignGroup = (groupId: string) => {
    const sel = Array.from(selectedPlantIds);
    const next = plantGroups.map((g) => {
      if (g.id !== groupId) return g;
      return { ...g, plantIds: Array.from(new Set([...g.plantIds, ...sel])) };
    });
    savePlantGroups(next);
  };

  const handleRemoveFromGroups = () => {
    const next = plantGroups.map((g) => ({
      ...g,
      plantIds: g.plantIds.filter((id) => !selectedPlantIds.has(id)),
    }));
    savePlantGroups(next);
  };

  const handleCreateGroupWithSelection = (name: string, color: string) => {
    const newGroup: PlantGroup = {
      id: `grp-${Date.now()}`,
      name,
      color,
      plantIds: Array.from(selectedPlantIds),
    };
    savePlantGroups([...plantGroups, newGroup]);
  };

  const handleDeleteGroup = (groupId: string) => {
    savePlantGroups(plantGroups.filter((g) => g.id !== groupId));
  };

  const handleSelectGroup = (group: PlantGroup) => {
    const visibleIds = new Set(plants.map((p) => p.id));
    const ids = group.plantIds.filter((id) => visibleIds.has(id));
    setSelectedPlantIds(new Set(ids));
  };

  const plantGroupBadge = useMemo(() => {
    const map: Record<number, { name: string; color: string }> = {};
    for (const g of plantGroups) {
      for (const id of g.plantIds) {
        if (!map[id]) map[id] = { name: g.name, color: g.color };
      }
    }
    return map;
  }, [plantGroups]);

  const activeZone = zones.find((z) => z.id === activeZoneId) ?? null;

  const upcomingTasks = useMemo(
    () => buildUpcomingTasks(plants, activeZone),
    [plants, activeZone],
  );

  // Trigger PWA notifications for newly overdue tasks once permission is granted
  useEffect(() => {
    if (notifPermission !== 'granted') return;
    for (const task of upcomingTasks) {
      if (task.urgency === 'overdue' && !notifiedTasksRef.current.has(task.id)) {
        notifiedTasksRef.current.add(task.id);
        sendPwaNotification(`Plantafari: ${task.title}`, `${task.subtitle} · ${task.timeLabel}`);
      }
    }
  }, [upcomingTasks, notifPermission]);

  const handleMovePlant = async (plantId: number, x: number, y: number) => {
    setPlants((prev) => prev.map((p) => (p.id === plantId ? { ...p, x, y } : p)));
    try {
      await api.updatePlantPosition(plantId, { x, y });
    } catch (e) {
      setError((e as Error).message);
      await loadPlants(activeZoneId);
    }
  };

  const handleDuplicatePlant = async (plant: Plant) => {
    if (!activeZone) return;
    try {
      const baseName = plant.name.replace(/\s*\(copia(?:\s+\d+)?\)$/i, '');
      const nextX = Math.min(activeZone.width - 28, Math.round(plant.x + 56));
      const nextY = Math.min(activeZone.height - 28, Math.round(plant.y + 24));
      await api.createPlant({
        zone_id: plant.zone_id,
        name: `${baseName} (copia)`,
        strain: plant.strain,
        breeder: plant.breeder,
        plant_type: plant.plant_type,
        stage: plant.stage,
        x: nextX,
        y: nextY,
        watering_cooldown_hours: plant.watering_cooldown_hours,
        feeding_cooldown_hours: plant.feeding_cooldown_hours,
        notes: plant.notes,
      });
      await loadPlants(activeZoneId);
    } catch (e) {
      setError((e as Error).message);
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

          <button type="button" className="btn btn-sm btn-ghost hide-xs" onClick={() => setShowCalc(true)} title="Calculadora de bidón">
            <Calculator size={15} />
          </button>

          {activeZone && (
            <button type="button" className="btn btn-sm btn-ghost hide-xs" onClick={() => setShowQr(true)} title="Etiquetas QR">
              <QrCode size={15} />
            </button>
          )}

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
            className={`btn btn-sm ${selectMode ? 'btn-accent' : 'btn-ghost'}`}
            onClick={() => {
              setEditMode(false);
              setSelectMode((v) => !v);
            }}
            title="Modo selección múltiple (mouse o dedo)"
          >
            <BoxSelect size={15} />
            <span className="hide-sm">{selectMode ? 'Seleccionando' : 'Seleccionar'}</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${editMode ? 'btn-warning' : 'btn-ghost'}`}
            onClick={() => {
              setSelectMode(false);
              setEditMode((v) => !v);
            }}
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
          <span>
            <b>{plants.length}</b> {plants.length === 1 ? 'planta' : 'plantas'} en {activeZone.name}
          </span>
          {overdueCount > 0 && (
            <span className="pill pill-overdue">{overdueCount} para regar</span>
          )}
          {weather && weather.alerts.length > 0 && (
            <button type="button" className="pill pill-soon" style={{ border: 'none', cursor: 'pointer' }} onClick={() => setShowWeather(true)}>
              <AlertTriangle size={12} /> {weather.alerts[0].title}
            </button>
          )}
          {plantGroups.length > 0 && (
            <div className="subbar-groups">
              {plantGroups.map((g) => {
                const count = g.plantIds.filter((id) => plants.some((p) => p.id === id)).length;
                return (
                  <span key={g.id} className="group-chip">
                    <button
                      type="button"
                      className="group-chip-main"
                      onClick={() => handleSelectGroup(g)}
                      title={`Seleccionar grupo ${g.name}`}
                    >
                      <i className="dot" style={{ background: g.color, marginRight: 2 }} />
                      {g.name} ({count})
                    </button>
                    <button
                      type="button"
                      className="group-chip-del"
                      onClick={() => handleDeleteGroup(g.id)}
                      title={`Eliminar grupo ${g.name}`}
                    >
                      <X size={10} />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
          <span className="subbar-right">
            Luz {activeZone.photoperiod.label}:{' '}
            <b>{activeZone.photoperiod.should_be_on ? 'Encendida' : 'Apagada'}</b>
          </span>
        </div>
      )}

      {activeZone && (
        <div className="tasks-bar">
          <div className="tasks-bar-list">
            <span className="tasks-bar-label">Siguientes</span>
            {upcomingTasks.slice(0, 6).map((t) => (
              <button
                key={t.id}
                type="button"
                className={`task-chip task-${t.urgency}`}
                onClick={() => {
                  if (t.plantId !== null) setSelectedPlantId(t.plantId);
                  else if (t.kind === 'light') setShowLights(true);
                }}
                title={`${t.title}: ${t.subtitle} (${t.timeLabel})`}
              >
                {t.kind === 'water' && <Droplets size={12} />}
                {t.kind === 'feed' && <FlaskConical size={12} />}
                {t.kind === 'prune' && <Scissors size={12} />}
                {t.kind === 'pest' && <Bug size={12} />}
                {t.kind === 'light' && (activeZone.photoperiod.should_be_on ? <Moon size={12} /> : <Sun size={12} />)}
                <span className="task-chip-title">{t.title}</span>
                <span className="task-chip-sub">{t.subtitle}</span>
                <span className="task-chip-time">{t.timeLabel}</span>
              </button>
            ))}
          </div>
          {notifPermission !== 'unsupported' && (
            <button
              type="button"
              className={`btn btn-xs ${notifPermission === 'granted' ? 'btn-ghost' : 'btn-primary'}`}
              onClick={handleEnableNotifications}
              title="Notificaciones PWA en el teléfono"
            >
              {notifPermission === 'granted' ? <BellRing size={13} /> : <Bell size={13} />}
              <span className="hide-sm">{notifPermission === 'granted' ? 'Avisos ON' : 'Activar avisos'}</span>
            </button>
          )}
        </div>
      )}

      <main className="main-area">
        {activeZone ? (
          <CanvasMap
            zone={activeZone}
            plants={plants}
            editMode={editMode}
            selectMode={selectMode}
            overlay={overlay}
            selectedPlantId={selectedPlantId}
            selectedPlantIds={selectedPlantIds}
            plantColors={plantColors}
            plantHeights={plantHeights}
            plantGroupBadge={plantGroupBadge}
            onChangeOverlay={setOverlay}
            onSetPlantColor={handleSetPlantColor}
            onSelectPlant={(id) => setSelectedPlantId(id)}
            onToggleSelectPlant={handleToggleSelectPlant}
            onSetSelectedPlants={handleSetSelectedPlants}
            onMovePlant={handleMovePlant}
            onDuplicatePlant={handleDuplicatePlant}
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

      <BulkBar
        selectedCount={selectedPlantIds.size}
        groups={plantGroups}
        busy={bulkBusy}
        onClear={() => setSelectedPlantIds(new Set())}
        onSetHeight={handleBulkSetHeight}
        onSetNeedsPruning={handleBulkSetNeedsPruning}
        onChangeStage={handleBulkChangeStage}
        onWaterAll={handleBulkWater}
        onOpenCalc={() => setShowCalc(true)}
        onAssignGroup={handleAssignGroup}
        onRemoveFromGroups={handleRemoveFromGroups}
        onCreateGroupWithSelection={handleCreateGroupWithSelection}
      />

      {selectedPlantId !== null && (
        <PlantDrawer
          plantId={selectedPlantId}
          zones={zones}
          heightCm={plantHeights[selectedPlantId]}
          onSetHeight={(h) => {
            const next = { ...plantHeights };
            if (h === null) delete next[selectedPlantId];
            else next[selectedPlantId] = h;
            savePlantHeights(next);
          }}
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

      {showCalc && (
        <MixCalculatorModal
          selectedPlants={
            selectedPlantIds.size > 0
              ? plants.filter((p) => selectedPlantIds.has(p.id))
              : plants
          }
          onClose={() => setShowCalc(false)}
          onApplied={() => { setSelectedPlantIds(new Set()); loadPlants(activeZoneId); }}
        />
      )}

      {showQr && activeZone && (
        <QrPrintModal zone={activeZone} plants={plants} onClose={() => setShowQr(false)} />
      )}

      {showNewPlant && activeZone && (
        <NewPlantModal
          zone={activeZone}
          mothers={allPlants.filter((p) => p.is_mother)}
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
