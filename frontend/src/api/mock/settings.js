// Settings maintenance can change from the admin Settings page. Saved in this browser for the prototype;
// in the real system they are stored by the backend.
import { ENERGY, RULES } from './config.js';

const KEY = 'hawak.settings';

export const DEFAULTS = { rules: { ...RULES }, energy: { ...ENERGY }, caution: 'balanced' };

// Allowed range for each number, so a typo cannot break the rules.
export const LIMITS = {
  precoolMinutes: [0, 30], emptyOffMinutes: [5, 30], lectureSoonMinutes: [10, 60], idleFreeMinutes: [30, 120],
  maxFill: [0.5, 1], maxSuggestions: [1, 5], minTimerMinutes: [5, 30],
  kwPerCooledRoom: [0.5, 20], sarPerKwh: [0.05, 2],
};

export const CAUTION_LEVELS = ['cautious', 'balanced', 'saving'];

// Test results of each caution level on unseen simulated weeks (model/results.json). Used when the AI service is off.
export const LEVELS_FALLBACK = {
  cautious: { acTimeSaved: 0.322, wrongTurnOffsPerRoomDay: 0.075 },
  balanced: { acTimeSaved: 0.36, wrongTurnOffsPerRoomDay: 0.097 },
  saving: { acTimeSaved: 0.431, wrongTurnOffsPerRoomDay: 0.319 },
};

export const current = { caution: DEFAULTS.caution };

const store = typeof localStorage !== 'undefined' ? localStorage : null;

export function loadSettings() {
  try {
    const saved = JSON.parse(store?.getItem(KEY) || 'null');
    if (saved) apply(saved);
  } catch { /* ignore a broken saved copy */ }
}

export function apply({ rules, energy, caution }) {
  if (rules) Object.assign(RULES, rules);
  if (energy) Object.assign(ENERGY, energy);
  if (caution) current.caution = caution;
}

export function validate({ rules = {}, energy = {}, caution }) {
  for (const [k, v] of Object.entries({ ...rules, ...energy })) {
    const lim = LIMITS[k];
    if (!lim) continue;
    if (typeof v !== 'number' || Number.isNaN(v) || v < lim[0] || v > lim[1]) return k;
  }
  if (energy.baselineFrom !== undefined && !/^\d{2}:\d{2}$/.test(energy.baselineFrom)) return 'baselineFrom';
  if (caution !== undefined && !CAUTION_LEVELS.includes(caution)) return 'caution';
  return null;
}

export function save(next) {
  apply(next);
  store?.setItem(KEY, JSON.stringify({ rules: { ...RULES }, energy: { ...ENERGY }, caution: current.caution }));
}

export function reset() {
  store?.removeItem(KEY);
  apply({ rules: { ...DEFAULTS.rules }, energy: { ...DEFAULTS.energy }, caution: DEFAULTS.caution });
}
