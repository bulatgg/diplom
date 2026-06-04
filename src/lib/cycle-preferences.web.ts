const ACTIVE_CYCLE_KEY = 'diplom_sport_active_cycle_id';

export async function loadActiveCycleId() {
  return globalThis.localStorage?.getItem(ACTIVE_CYCLE_KEY) ?? null;
}

export async function saveActiveCycleId(cycleId: string) {
  globalThis.localStorage?.setItem(ACTIVE_CYCLE_KEY, cycleId);
}
