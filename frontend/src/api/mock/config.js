// Rules agreed with the team. Maintenance can change them later from the settings page.
export const RULES = {
  precoolMinutes: 10,        // AC starts this long before a lecture
  emptyOffMinutes: 10,       // AC turns off after the room is empty this long
  lectureSoonMinutes: 30,    // a lecture this close counts as "soon"
  idleFreeMinutes: 60,       // an empty room is suggested only if free for at least this long
  maxFill: 0.8,              // a cooled room is suggested only below this occupancy
  maxSuggestions: 3,
  minTimerMinutes: 10,
};

// A student with a timer is reminded this long before the AC turns off, and can add time.
export const TIMER_WARN_MINUTES = 5;

// Assumptions for the savings estimate shown to admins. Replace with metered data when available.
export const ENERGY = {
  kwPerCooledRoom: 3.0,     // average cooling load of one classroom
  sarPerKwh: 0.35,          // tariff used for the estimate
  baselineFrom: '07:00',    // without Hawak, rooms are cooled from opening time
};
