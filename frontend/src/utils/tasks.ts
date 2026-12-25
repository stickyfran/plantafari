import type { Plant, Zone } from '../types';

export interface UpcomingTask {
  id: string;
  plantId: number | null;
  kind: 'water' | 'feed' | 'prune' | 'pest' | 'light';
  title: string;
  subtitle: string;
  urgency: 'overdue' | 'soon' | 'scheduled';
  /** Hours until due (negative means overdue). Used for sorting. */
  dueInHours: number;
  timeLabel: string;
}

function formatDueClock(hoursFromNow: number): string {
  const target = new Date(Date.now() + hoursFromNow * 3600 * 1000);
  const hh = String(target.getHours()).padStart(2, '0');
  const mm = String(target.getMinutes()).padStart(2, '0');
  const abs = Math.abs(hoursFromNow);
  if (hoursFromNow < -0.1) {
    return abs >= 24 ? `Atrasada ${Math.floor(abs / 24)}d` : `Atrasada ${Math.round(abs)}h`;
  }
  if (abs < 24) return `Hoy ${hh}:${mm}`;
  const dd = String(target.getDate()).padStart(2, '0');
  const mo = String(target.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}`;
}

export function buildUpcomingTasks(plants: Plant[], zone: Zone | null): UpcomingTask[] {
  const tasks: UpcomingTask[] = [];

  for (const p of plants) {
    // Active pests (highest priority)
    if (p.active_pests_count > 0) {
      tasks.push({
        id: `pest-${p.id}`,
        plantId: p.id,
        kind: 'pest',
        title: `Revisar plagas`,
        subtitle: `${p.name} (${p.active_pests_count})`,
        urgency: 'overdue',
        dueInHours: -1000,
        timeLabel: 'Ahora',
      });
    }

    // Watering cooldown
    const w = p.watering_cooldown;
    if (w.status === 'overdue' || w.status === 'soon' || w.status === 'never') {
      const due = w.hours_remaining ?? -1;
      tasks.push({
        id: `water-${p.id}`,
        plantId: p.id,
        kind: 'water',
        title: `Regar`,
        subtitle: p.name,
        urgency: w.status === 'overdue' ? 'overdue' : w.status === 'soon' ? 'soon' : 'scheduled',
        dueInHours: w.status === 'never' ? 0 : due,
        timeLabel: w.status === 'never' ? 'Sin registro' : formatDueClock(due),
      });
    }

    // Feeding cooldown
    const f = p.feeding_cooldown;
    if (f.status === 'overdue' || f.status === 'soon') {
      const due = f.hours_remaining ?? 0;
      tasks.push({
        id: `feed-${p.id}`,
        plantId: p.id,
        kind: 'feed',
        title: `Fertilizar`,
        subtitle: p.name,
        urgency: f.status === 'overdue' ? 'overdue' : 'soon',
        dueInHours: due,
        timeLabel: formatDueClock(due),
      });
    }

    // Pruning alert
    if (p.needs_pruning) {
      tasks.push({
        id: `prune-${p.id}`,
        plantId: p.id,
        kind: 'prune',
        title: `Podar / cortar`,
        subtitle: p.name,
        urgency: 'soon',
        dueInHours: 1,
        timeLabel: 'Pendiente',
      });
    }
  }

  // Next light transition
  if (zone) {
    const mins = zone.photoperiod.minutes_until_change;
    const action = zone.photoperiod.should_be_on ? 'Apaga luz' : 'Prende luz';
    tasks.push({
      id: `light-${zone.id}`,
      plantId: null,
      kind: 'light',
      title: action,
      subtitle: zone.name,
      urgency: 'scheduled',
      dueInHours: mins / 60,
      timeLabel: `Hoy ${zone.photoperiod.next_change_time}`,
    });
  }

  return tasks.sort((a, b) => a.dueInHours - b.dueInHours);
}
