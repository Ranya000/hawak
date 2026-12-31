// The ESP32 demo model: a fan that stands for a room's AC. The server sends ON or OFF over MQTT
// (a free public broker for the demo) whenever that room's AC changes, as a retained message so the
// ESP32 gets the current state when it connects. The ESP32 answers on .../state.
import mqtt from 'mqtt';

export function startDevices({ url, prefix, roomIds, rooms, log = console.log }) {
  const status = { connected: false, sent: {}, reported: {} };
  if (!url || roomIds.length === 0) return { status, sync: () => {} };
  const client = mqtt.connect(url, { reconnectPeriod: 5000, connectTimeout: 10_000 });
  const topic = (id, leaf) => `${prefix}/${id}/${leaf}`;
  client.on('connect', () => {
    status.connected = true;
    for (const id of roomIds) client.subscribe(topic(id, 'state'));
    sync(true);
  });
  client.on('close', () => { status.connected = false; });
  client.on('error', (e) => log('mqtt', e.message));
  client.on('message', (t, msg) => {
    const id = roomIds.find((r) => t === topic(r, 'state'));
    if (id) status.reported[id] = { state: String(msg).trim().toUpperCase(), at: new Date().toISOString() };
  });
  function sync(force = false) {
    if (!status.connected) return;
    for (const id of roomIds) {
      const room = rooms.find((r) => r.id === id);
      if (!room) continue;
      const want = room.ac === 'on' ? 'ON' : 'OFF';
      if (!force && status.sent[id] === want) continue;
      client.publish(topic(id, 'ac'), want, { retain: true, qos: 1 });
      status.sent[id] = want;
    }
  }
  return { status, sync };
}
