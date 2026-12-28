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
