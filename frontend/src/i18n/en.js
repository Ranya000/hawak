const s = (n, one, many) => (n === 1 ? one : many);

export default {
  appName: 'Hawak',
  langSwitch: 'العربية',
  langSwitchLabel: 'التبديل إلى العربية',

  loc: {
    building: 'Building {n}',
    floor: ({ n }) => `Floor ${n}`,
    wing: 'Wing {w}',
    room: 'Room {code}',
    metres: '{n} m',
  },

  count: {
    approx: ({ n }) => (n === 0 ? 'The room is empty' : `About ${n} ${s(n, 'student', 'students')}`),
    nowIn: ({ n }) => (n === 0 ? 'Nobody is there now' : `About ${n} ${s(n, 'student', 'students')} there now`),
    ofCapacity: ({ n, cap }) => (n === 0 ? 'Nobody there now' : `About ${n} of ${cap}`),
  },
  minutes: ({ n }) => `${n} ${s(n, 'minute', 'minutes')}`,

  status: {
    off: 'AC is off',
    offEmpty: 'The room is empty',
    offNoSuggestions: 'The room is empty, and no cooled rooms are nearby',
    on: 'AC is on, the room is ready',
    onCount: ({ n, cap }) => `About ${n} of ${cap} seats taken`,
    lectureSoon: 'Lecture at {time}',
    precool: ({ mins, time }) => `In ${mins} ${s(mins, 'minute', 'minutes')} · cooling starts automatically at ${time}`,
    precoolOn: ({ mins }) => `In ${mins} ${s(mins, 'minute', 'minutes')} · cooling has started for the lecture`,
    lectureNow: 'Lecture in progress until {time}',
    closed: 'The building is closed',
    closedHours: 'Opening hours: {open} to {close}',
  },

  suggest: {
    titleCooled: 'Cooled rooms nearby',
    hintCooled: 'Sitting in one of them saves cooling a whole room',
    titleAny: 'Nearby rooms you can use',
    tagCooled: 'Cooled now',
    tagIdle: 'Empty',
    needsTurnOn: 'Needs AC on',
    listLabel: 'Choose a room',
  },

  actions: {
    goTo: 'Go to room {code}',
    turnOnMine: 'No, turn on my room',
    turnOn: 'Turn on the AC',
    turnOnNow: 'Turn on the AC now',
    turnOnNowNote: 'This room is booked for a lecture at {time}',
    report: 'Report a problem',
    back: 'Back',
    retry: 'Try again',
    confirm: 'Confirm',
    cancel: 'Cancel',
  },

  starting: { title: 'Turning on the AC', hint: 'Waiting for the cooling system to confirm' },
  started: {
    title: 'The AC is on',
    autoOff: 'It turns off automatically once the room has been empty for {mins}',
  },
  failed: { title: 'Could not turn on the AC', hint: 'Maintenance has been notified automatically' },

  timer: {
    title: 'Turn off after a set time (optional)',
    none: 'No',
    m30: '30 min',
    h1: '1 hour',
    h2: '2 hours',
    custom: 'Other',
    customLabel: 'Duration in minutes',
    customHelp: 'From {min} minutes until the building closes ({max} minutes)',
    errMin: 'The minimum is {min} minutes',
    errMax: 'The building closes in {max} minutes',
    errNumber: 'Enter a whole number of minutes',
    cancelledNote: 'The timer is cancelled if someone else comes in',
    set: 'The AC will turn off at {time}',
    remove: 'Remove timer',
    notAlone: 'A timer is not available because others are in the room. The AC turns off automatically once everyone leaves',
  },

  goto: {
    label: 'Head to',
    thanks: 'Thank you, this saves cooling a whole room',
    idleHint: 'To turn on its AC, scan the code on its door',
    routeLater: 'Walking directions inside the building will be added later',
  },

  errors: {
    notFound: 'We could not find this room',
    notFoundHint: 'Please check the room number and try again',
    network: 'Connection failed',
    networkHint: 'Please check your internet connection',
    generic: 'Something went wrong',
    lectureInProgress: 'The AC cannot be turned on during a lecture',
  },

  home: {
    title: 'Cooling when you need it, only then',
    intro: 'Scan the code on the classroom door, or enter the room number here.',
    building: 'Building number',
    room: 'Room number',
    roomHelp: 'For example 2A03',
    submit: 'Show room',
    errRoom: 'A room number is the floor, the wing letter and two digits, like 2A03',
    errBuilding: 'Enter the building number',
  },

  report: {
    title: 'Report a problem',
    question: 'What is the problem?',
    notCooling: 'The AC is not cooling',
    tooCold: 'It is too cold',
    onEmpty: 'The AC is on in an empty room',
    noise: 'Noise or water leak',
    other: 'Something else',
    note: 'More details (optional)',
    submit: 'Send report',
    errType: 'Please choose the type of problem',
    done: 'Your report reached maintenance',
    doneHint: 'Thank you for helping',
  },
};
