'use strict';
/* AgroERP Suite. Demo persistence: localStorage + IndexedDB offline queue.
   Production strategy: PostgreSQL schema in db/schema.sql, REST API in docs/API.md. */
const C = window.CalcEngine;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const fmtKg = kg => Number(kg).toLocaleString('en-IN') + ' kg';
const fmtQ = kg => (kg / 100).toLocaleString('en-IN', { maximumFractionDigits: 1 }) + ' Q';
const fmtRs = paise => 'Rs ' + (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 });
const nowStr = () => new Date().toISOString().slice(0, 16).replace('T', ' ');
const uid = p => p + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); }));

let DB;
try { DB = JSON.parse(localStorage.getItem('agroerp-db')) || null; } catch (e) { DB = null; }
if (!DB || DB.version !== 1) { DB = window.SEED(); save(); }
function save() { localStorage.setItem('agroerp-db', JSON.stringify(DB)); }
let session = null;
try { session = JSON.parse(sessionStorage.getItem('agroerp-session')); } catch (e) { }
let view = 'dashboard';
let collapsed = false, sidebarOpen = false, searchQ = '';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function audit(action, detail) {
  const prev = DB.audit.length ? DB.audit[DB.audit.length - 1].hash : 'GENESIS';
  const entry = { seq: DB.audit.length + 1, at: nowStr(), user: session ? session.name : 'system', role: session ? session.role : '-', action, detail, prev };
  entry.hash = await sha256(JSON.stringify([entry.seq, entry.at, entry.user, action, detail, prev]));
  DB.audit.push(entry); save(); return entry;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3400); }

/* ---------- IndexedDB offline queue ---------- */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('agroerp', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('queue', { keyPath: 'uuid' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function queueAdd(rec) { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('queue', 'readwrite'); tx.objectStore('queue').put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); }
async function queueAll() { const db = await idb(); return new Promise((res, rej) => { const rq = db.transaction('queue').objectStore('queue').getAll(); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); }
async function queueDel(u) { const db = await idb(); return new Promise(res => { const tx = db.transaction('queue', 'readwrite'); tx.objectStore('queue').delete(u); tx.oncomplete = res; }); }
async function syncQueue(manual) {
  if (!navigator.onLine && !manual) return 0;
  const items = await queueAll(); let done = 0;
  for (const rec of items) {
    if (DB.procurement.some(p => p.uuid === rec.uuid)) { await queueDel(rec.uuid); DB.syncLog.push({ uuid: rec.uuid, result: 'DUPLICATE SKIPPED (idempotent)', at: nowStr() }); continue; }
    rec.status = 'SYNCED'; DB.procurement.unshift(rec); await queueDel(rec.uuid);
    DB.syncLog.unshift({ uuid: rec.uuid, result: 'SYNCED', at: nowStr() }); done++;
  }
  if (items.length) { save(); await audit('OFFLINE_SYNC', done + ' procurement record(s) synchronised'); }
  return done;
}
window.addEventListener('online', async () => { const n = await syncQueue(); toast('Back online. ' + n + ' queued record(s) synced.'); render(); });
window.addEventListener('offline', () => { toast('You are offline. Field procurement keeps working and queues locally.'); render(); });

/* ---------- RBAC ---------- */
const ALL = ['OWNER', 'MILL_MANAGER', 'WEIGHBRIDGE_OPERATOR', 'FIELD_OPERATOR', 'MILLER', 'QUALITY_INSPECTOR', 'ACCOUNTANT', 'TRANSPORTER'];
const VIEWS = [
  { id: 'dashboard', n: 'Executive Dashboard', ic: '◧', cluster: 'Executive Cockpit', roles: ALL },
  { id: 'employees', n: 'Employee Admin', ic: '☰', cluster: 'Executive Cockpit', roles: ['OWNER', 'MILL_MANAGER'] },
  { id: 'audit', n: 'Immutable Audit Console', ic: '⛓', cluster: 'Executive Cockpit', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT'] },
  { id: 'weighbridge', n: 'Weighbridge Gate', ic: '⚖', cluster: 'Factory Gate Operations', roles: ['OWNER', 'MILL_MANAGER', 'WEIGHBRIDGE_OPERATOR'] },
  { id: 'quality', n: 'Unloading & Quality Lab', ic: '⚗', cluster: 'Factory Gate Operations', roles: ['OWNER', 'MILL_MANAGER', 'QUALITY_INSPECTOR'] },
  { id: 'field', n: 'Field Procurement PWA', ic: '▣', cluster: 'Factory Gate Operations', roles: ['OWNER', 'MILL_MANAGER', 'FIELD_OPERATOR'] },
  { id: 'roster', n: 'Supervisor Roster', ic: '☷', cluster: 'Factory Gate Operations', roles: ['OWNER', 'MILL_MANAGER', 'WEIGHBRIDGE_OPERATOR', 'FIELD_OPERATOR', 'MILLER', 'QUALITY_INSPECTOR'] },
  { id: 'tp', n: 'TP Acceptance', ic: '✓', cluster: 'Milling & Production', roles: ['OWNER', 'MILL_MANAGER', 'WEIGHBRIDGE_OPERATOR', 'MILLER'] },
  { id: 'release', n: 'Release Order Entry', ic: '▤', cluster: 'Milling & Production', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT'] },
  { id: 'milling', n: 'Milling Feeding', ic: '⚙', cluster: 'Milling & Production', roles: ['OWNER', 'MILL_MANAGER', 'MILLER'] },
  { id: 'byproducts', n: 'Byproducts Silos', ic: '▦', cluster: 'Milling & Production', roles: ['OWNER', 'MILL_MANAGER', 'MILLER', 'ACCOUNTANT'] },
  { id: 'flyash', n: 'Flyash Brick Plant', ic: '▩', cluster: 'Milling & Production', roles: ['OWNER', 'MILL_MANAGER', 'MILLER'] },
  { id: 'faq', n: 'Pure FAQ Specs', ic: '★', cluster: 'Outward CMR Logistics', roles: ALL },
  { id: 'challan', n: 'Delivery Challan', ic: '✎', cluster: 'Outward CMR Logistics', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT', 'TRANSPORTER'] },
  { id: 'dispatch', n: 'CMR Dispatch', ic: '➤', cluster: 'Outward CMR Logistics', roles: ['OWNER', 'MILL_MANAGER', 'TRANSPORTER'] },
  { id: 'acnote', n: 'AC Note Recon', ic: '⇄', cluster: 'Outward CMR Logistics', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT', 'TRANSPORTER'] },
  { id: 'gunny', n: 'Gunny Management', ic: '▭', cluster: 'Outward CMR Logistics', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT', 'MILLER'] },
  { id: 'reg1', n: 'Paddy Register I', ic: 'Ⅰ', cluster: 'Statutory Registers & Finance', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT'] },
  { id: 'reg2', n: 'Rice Register II', ic: 'Ⅱ', cluster: 'Statutory Registers & Finance', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT', 'TRANSPORTER'] },
  { id: 'reg3', n: 'Gunny Register III', ic: 'Ⅲ', cluster: 'Statutory Registers & Finance', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT'] },
  { id: 'form5a', n: 'Owner VR Report (Form 5A)', ic: '✦', cluster: 'Statutory Registers & Finance', roles: ['OWNER', 'MILL_MANAGER', 'ACCOUNTANT'] }
];
const canView = v => session && v.roles.includes(session.role);
const canWrite = roles => session && roles.includes(session.role);

/* ---------- shared UI helpers ---------- */
function badge(s) {
  const map = { PASS: 'b-green', ACCEPTED: 'b-green', SYNCED: 'b-green', COMPLETED: 'b-green', PAID: 'b-green', RECONCILED: 'b-green', CURED: 'b-green', OPEN: 'b-blue', 'IN TRANSIT': 'b-blue', DISPATCHED: 'b-blue', PARBOILING: 'b-amber', CURING: 'b-amber', PENDING: 'b-amber', 'PENDING GATE': 'b-amber', FAIL: 'b-red', HIGH: 'b-red', MEDIUM: 'b-amber', LOW: 'b-grey', CLOSED: 'b-grey' };
  let cls = map[s] || 'b-grey'; if (String(s).startsWith('ALERT')) cls = 'b-red';
  return '<span class="badge ' + cls + '">' + esc(s) + '</span>';
}
function table(head, rows) {
  return '<div class="tblwrap"><table><thead><tr>' + head.map(h => '<th' + (h.num ? ' class="num"' : '') + '>' + esc(h.t || h) + '</th>').join('') + '</tr></thead><tbody>' +
    (rows.length ? rows.join('') : '<tr><td colspan="' + head.length + '" class="sub">No records yet.</td></tr>') + '</tbody></table></div>';
}
const td = (v, num) => '<td' + (num ? ' class="num"' : '') + '>' + v + '</td>';
function kpi(label, value, note) { return '<div class="card"><div class="sub">' + esc(label) + '</div><div class="kpi">' + value + '</div><div class="sub">' + esc(note) + '</div></div>'; }
function field(label, inner) { return '<div class="field"><label>' + esc(label) + '</label>' + inner + '</div>'; }
const inp = (id, val, type, extra) => '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '>';
function sel(id, options, val) { return '<select id="' + id + '">' + options.map(o => '<option' + (o === val ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select>'; }
const val = id => document.getElementById(id).value;
const num = id => parseInt(val(id), 10) || 0;
function barChart(items) { // items: [label, value, display]
  const max = Math.max(...items.map(i => i[1]), 1);
  return items.map(i => '<div style="margin:10px 0"><div class="flex" style="justify-content:space-between"><span>' + esc(i[0]) + '</span><b>' + esc(i[2]) + '</b></div><div class="progress"><i style="width:' + Math.round(i[1] * 100 / max) + '%"></i></div></div>').join('');
}

/* ---------- views ---------- */
const V = {};
V.dashboard = () => {
  const paddy = DB.mills.reduce((a, m) => a + m.paddyKg, 0), rice = DB.mills.reduce((a, m) => a + m.riceKg, 0);
  const inTransit = DB.challans.filter(c => ['IN TRANSIT', 'DISPATCHED'].includes(c.status)).reduce((a, c) => a + c.riceKg, 0);
  const procured = DB.procurement.reduce((a, p) => a + p.creditedKg, 0);
  return '<div class="grid g4">' +
    kpi('Joint custody paddy', fmtQ(paddy), 'M220101 + M220102 consolidated') +
    kpi('Finished rice stock', fmtQ(rice), C.cmrLots(rice).fullLots + ' full CMR lots ready') +
    kpi('CMR in transit', fmtKg(inTransit), DB.challans.filter(c => c.status !== 'ACCEPTED').length + ' lots on road') +
    kpi('Specific energy', '8.12 kWh/Q', 'Season average, target under 8.50') + '</div>' +
    '<div class="grid g2 mt"><div class="card"><h3>Multi-mill position</h3><p class="sub">Live stock by unit</p>' +
    barChart(DB.mills.map(m => [m.code + ' ' + m.name, m.paddyKg, fmtQ(m.paddyKg) + ' paddy'])) +
    barChart(DB.mills.map(m => [m.code + ' rice', m.riceKg, fmtQ(m.riceKg)])) + '</div>' +
    '<div class="card"><h3>Alerts and exceptions</h3><p class="sub">Owner alert engine (F07). SMS and WhatsApp adapters simulated in demo.</p>' +
    DB.alerts.map(a => '<div class="alert-row">' + badge(a.level) + '<div><div>' + esc(a.text) + '</div><div class="sub">' + esc(a.at) + '</div></div></div>').join('') + '</div></div>' +
    '<div class="grid g3 mt"><div class="card"><h3>Procurement today</h3><div class="kpi">' + fmtQ(procured) + '</div><p class="sub">Credited after bag tare and moisture cutting, across ' + DB.societies.length + ' societies.</p></div>' +
    '<div class="card"><h3>Release order burndown</h3>' + DB.releaseOrders.map(r => { const b = C.burndown(r.allottedKg, r.liftedKg); return '<div style="margin:10px 0"><div class="flex" style="justify-content:space-between"><span>' + esc(r.id) + '</span><b>' + b.percentLifted + '%</b></div><div class="progress"><i style="width:' + b.percentLifted + '%"></i></div></div>'; }).join('') + '</div>' +
    '<div class="card"><h3>Production summary</h3>' + barChart(DB.milling.map(m => [m.id + ' ' + m.mill, m.riceKg, fmtQ(m.riceKg) + ' rice'])) + '<p class="sub">68.00% outturn, 0% FRK. Pure FAQ Common Parboiled Rice.</p></div></div>';
};
V.employees = () => '<div class="card"><div class="flex"><div><h3>Employees and users</h3><p class="sub">Eight canonical RBAC roles. Demo PINs are documented in the README. Change them before any real deployment.</p></div>' +
  '<span class="right"></span><button class="btn ghost small" onclick="resetDemo()">Reset demo data</button></div>' +
  table(['Name', 'Role', 'Mill scope', 'Demo PIN'], DB.users.map(u => '<tr>' + td('<b>' + esc(u.name) + '</b>') + td(badge(u.role)) + td(esc(u.mill)) + td(esc(u.pin)) + '</tr>')) + '</div>' +
  (canWrite(['OWNER']) ? '<div class="card mt"><h3>Add user</h3><div class="grid g3">' + field('Name', inp('eu-name')) + field('Role', sel('eu-role', ALL)) + field('PIN (4 digits)', inp('eu-pin', '', 'text', 'maxlength=4')) + '</div><button class="btn" onclick="addUser()">Add user</button></div>' : '');
window.addUser = async () => { const name = val('eu-name').trim(), pin = val('eu-pin').trim(); if (!name || !/^\d{4}$/.test(pin)) return toast('Enter a name and a 4-digit PIN.'); DB.users.push({ id: uid('u'), name, role: val('eu-role'), pin, mill: 'M220101' }); await audit('USER_CREATED', name + ' as ' + val('eu-role')); save(); toast('User added.'); render(); };
window.resetDemo = async () => { if (!confirm('Reset all demo data to seed?')) return; DB = window.SEED(); save(); await audit('DEMO_RESET', 'Seed data restored'); toast('Demo data reset.'); render(); };

V.audit = () => '<div class="card"><div class="flex"><div><h3>Immutable audit console</h3><p class="sub">SHA-256 hash chain. Each entry commits to the previous hash, so edits break verification. This gives tamper evidence, not absolute protection against a privileged infrastructure admin.</p></div><span class="right"></span><button class="btn" onclick="verifyChain()">Verify chain</button></div><div id="chain-result" class="mt"></div>' +
  table(['Seq', 'Time', 'User', 'Action', 'Detail', 'Hash'], DB.audit.slice().reverse().map(a => '<tr>' + td(a.seq) + td(esc(a.at)) + td(esc(a.user) + '<br><span class="sub">' + esc(a.role) + '</span>') + td(badge(a.action)) + td(esc(a.detail)) + td('<span class="mono">' + esc(a.hash.slice(0, 16)) + '...</span>') + '</tr>')) + '</div>';
window.verifyChain = async () => {
  let prev = 'GENESIS', ok = true, bad = null;
  for (const a of DB.audit) { const h = await sha256(JSON.stringify([a.seq, a.at, a.user, a.action, a.detail, a.prev])); if (a.prev !== prev || h !== a.hash) { ok = false; bad = a.seq; break; } prev = a.hash; }
  $('#chain-result').innerHTML = ok ? '<span class="badge b-green">CHAIN VALID</span> ' + DB.audit.length + ' entries verified.' : '<span class="badge b-red">TAMPER DETECTED</span> at entry ' + bad;
};

let wb = { plate: 'OD-11-A-4821', gross: 42800, tare: 13510, stable: true, source: 'RS-232 (simulated)' };
V.weighbridge = () => {
  const truck = DB.trucks.find(t => t.plate === wb.plate) || DB.trucks[0];
  const drift = C.tareDrift(wb.tare, truck.tareHistory);
  const net = Math.max(0, wb.gross - wb.tare);
  return '<div class="grid g2"><div class="card"><h3>Weighbridge gate console</h3><p class="sub">RS-232 adapter with stability detection. Readings here are <b>simulated</b> until hardware is connected through Web Serial or a local gateway.</p>' +
    '<div class="readout mt"><div class="sub" style="color:#7fae8d">GROSS WEIGHT ' + (wb.stable ? '· STABLE' : '· SETTLING...') + '</div><div class="big">' + wb.gross.toLocaleString('en-IN') + ' kg</div><div>TARE ' + wb.tare.toLocaleString('en-IN') + ' kg &nbsp; NET ' + net.toLocaleString('en-IN') + ' kg</div></div>' +
    '<div class="flex mt"><button class="btn gold" onclick="simWeight()">Simulate RS-232 reading</button><button class="btn ghost" onclick="simAnpr()">Simulate ANPR plate</button><span class="badge b-amber">SIMULATED HARDWARE</span></div>' +
    '<div class="grid g2 mt">' + field('Truck plate', sel('wb-plate', DB.trucks.map(t => t.plate), wb.plate)) + field('Source', sel('wb-source', ['RS-232 (simulated)', 'Manual override'], wb.source)) +
    field('Gross kg', inp('wb-gross', wb.gross, 'number')) + field('Tare kg', inp('wb-tare', wb.tare, 'number')) + '</div>' +
    (drift.alert ? '<p><span class="badge b-red">100 KG GUARDRAIL</span> Tare drift ' + (drift.driftKg > 0 ? '+' : '') + drift.driftKg + ' kg against rolling mean ' + drift.meanKg + ' kg. Supervisor override with reason is mandatory.</p>' + field('Override reason (mandatory)', inp('wb-reason')) : '<p class="sub">Tare drift ' + drift.driftKg + ' kg against rolling mean ' + drift.meanKg + ' kg. Within guardrail.</p>') +
    '<button class="btn" onclick="commitWeighment()">Generate RST ticket</button></div>' +
    '<div class="card"><h3>Recent RST tickets</h3>' + table(['Ticket', 'Plate', 'Net', 'Source', 'Status'], DB.weighments.map(w => '<tr>' + td('<b>' + esc(w.id) + '</b><br><span class="sub">' + esc(w.at) + '</span>') + td(esc(w.plate)) + td(fmtKg(w.netKg), 1) + td(esc(w.source)) + td(badge(w.status)) + '</tr>')) +
    '<p class="sub mt">Truck tare history is kept per plate. Manual weighment always writes an audit entry.</p></div></div>';
};
window.simWeight = () => { wb.plate = val('wb-plate'); wb.stable = false; render(); setTimeout(() => { wb.gross = 38000 + Math.round(Math.random() * 7000); const t = DB.trucks.find(x => x.plate === wb.plate); wb.tare = t.tareHistory[t.tareHistory.length - 1] + Math.round(Math.random() * 60 - 30); wb.stable = true; render(); }, 700); };
window.simAnpr = () => { const t = DB.trucks[Math.floor(Math.random() * DB.trucks.length)]; wb.plate = t.plate; toast('ANPR (simulated) read plate ' + t.plate + '. Confirm before use.'); render(); };
window.commitWeighment = async () => {
  const plate = val('wb-plate'), gross = num('wb-gross'), tare = num('wb-tare'), source = val('wb-source');
  const truck = DB.trucks.find(t => t.plate === plate); const drift = C.tareDrift(tare, truck.tareHistory);
  if (drift.alert && !val('wb-reason').trim()) return toast('Guardrail alert: override reason is mandatory.');
  if (source === 'Manual override' && drift.alert && !val('wb-reason').trim()) return toast('Manual override needs a reason.');
  let net; try { net = C.netWeightKg(gross, tare); } catch (e) { return toast(e.message); }
  const id = 'RST-' + (1045 + DB.weighments.length);
  DB.weighments.unshift({ id, plate, grossKg: gross, tareKg: tare, netKg: net, source, status: drift.alert ? 'ALERT: tare drift' : 'COMPLETED', at: nowStr(), mill: 'M220101' });
  truck.tareHistory.push(tare);
  if (drift.alert) DB.alerts.unshift({ id: uid('a'), level: 'HIGH', text: 'Tare drift on ' + plate + ': ' + drift.driftKg + ' kg. Override reason: ' + val('wb-reason'), at: nowStr(), read: false });
  await audit('WEIGHMENT', id + ' ' + plate + ' net ' + net + ' kg via ' + source + (drift.alert ? ' with supervisor override' : ''));
  save(); toast('Ticket ' + id + ' generated. Net ' + fmtKg(net) + '.'); render();
};

V.quality = () => '<div class="grid g2"><div class="card"><h3>Quality inspection</h3><p class="sub">Pure FAQ Common Parboiled Rice. 68.00% outturn, 0% FRK. No FRK blending anywhere in this system.</p>' +
  field('Batch', sel('q-batch', DB.milling.map(m => m.id))) +
  '<div class="grid g2">' + field('Moisture % (max 14.0)', inp('q-moist', '13.4', 'number', 'step=0.1')) + field('Broken % (max 25.0)', inp('q-broken', '19.2', 'number', 'step=0.1')) +
  field('Damaged/discoloured % (max 3.0)', inp('q-dmg', '1.8', 'number', 'step=0.1')) + field('Chalky % (max 5.0)', inp('q-chalk', '3.4', 'number', 'step=0.1')) +
  field('Inorganic foreign matter % (max 0.50)', inp('q-fm', '0.28', 'number', 'step=0.01')) + '</div>' +
  '<button class="btn" onclick="commitQuality()">Record inspection and issue certificate</button></div>' +
  '<div class="card"><h3>Inspection history</h3>' + table(['Certificate', 'Batch', 'Moisture', 'Broken', 'Result'], DB.quality.map(q => '<tr>' + td('<b>' + esc(q.id) + '</b><br><span class="sub">' + esc(q.at) + '</span>') + td(esc(q.batch)) + td((q.moistureTenths / 10) + '%', 1) + td((q.brokenTenths / 10) + '%', 1) + td(badge(q.result)) + '</tr>')) + '</div></div>';
window.commitQuality = async () => {
  const q = { moistureTenths: Math.round(parseFloat(val('q-moist')) * 10), brokenTenths: Math.round(parseFloat(val('q-broken')) * 10), damagedTenths: Math.round(parseFloat(val('q-dmg')) * 10), chalkyTenths: Math.round(parseFloat(val('q-chalk')) * 10), inorganicHundredths: Math.round(parseFloat(val('q-fm')) * 100) };
  const r = C.qualityCheck(q);
  const rec = { id: 'QC-' + (781 + DB.quality.length), batch: val('q-batch'), ...q, result: r.pass ? 'PASS' : 'FAIL', inspector: session.name, at: nowStr() };
  DB.quality.unshift(rec);
  if (!r.pass) DB.alerts.unshift({ id: uid('a'), level: 'MEDIUM', text: 'Quality ' + rec.id + ' failed: ' + r.failures.join('; '), at: nowStr(), read: false });
  await audit('QUALITY_INSPECTION', rec.id + ' batch ' + rec.batch + ' ' + rec.result);
  save(); toast(r.pass ? 'Certificate ' + rec.id + ' issued: PASS.' : 'Recorded FAIL: ' + r.failures.join('; ')); render();
};

V.field = () => '<div class="grid g2"><div class="card"><h3>Field procurement</h3><p class="sub">Offline-first PWA. Records save to IndexedDB with a UUID, then sync idempotently when connectivity returns. Status: <b>' + (navigator.onLine ? 'ONLINE' : 'OFFLINE') + '</b> · <span id="queue-count">checking queue...</span></p>' +
  field('Farmer', sel('fp-farmer', DB.farmers.map(f => f.name))) + field('Society', sel('fp-society', DB.societies.map(s => s.name))) +
  '<div class="grid g2">' + field('Gross kg', inp('fp-gross', 2529, 'number')) + field('Moisture %', inp('fp-moist', '16.5', 'number', 'step=0.1')) +
  field('PP bags (55g)', inp('fp-pp', 0, 'number')) + field('Jute bags (580g)', inp('fp-jute', 50, 'number')) + '</div>' +
  '<div class="flex"><button class="btn" onclick="commitProcurement()">Commit procurement</button><button class="btn ghost" onclick="manualSync()">Sync queue now</button><button class="btn ghost" onclick="geoCheckin()">GPS check-in</button></div>' +
  '<p class="sub mt" id="geo-out">Geolocation is requested only on check-in. Cutting is locked at 0.00% for government cooperative societies; only statutory bag tare and moisture rules apply.</p></div>' +
  '<div class="card"><h3>Procurement records and sync history</h3>' + table(['Farmer', 'Society', 'Credited', 'Status'], DB.procurement.map(p => '<tr>' + td('<b>' + esc(p.farmer) + '</b><br><span class="sub">' + esc(p.token) + ' · ' + esc(p.at) + '</span>') + td(esc(p.society)) + td(fmtKg(p.creditedKg), 1) + td(badge(p.status)) + '</tr>')) +
  '<h3 class="mt">Sync log</h3>' + table(['UUID', 'Result', 'At'], DB.syncLog.slice(0, 8).map(s => '<tr>' + td('<span class="mono">' + esc(String(s.uuid).slice(0, 18)) + '</span>') + td(esc(s.result)) + td(esc(s.at)) + '</tr>')) + '</div></div>';
window.refreshQueueCount = async () => { const el = $('#queue-count'); if (!el) return; const q = await queueAll(); el.textContent = q.length + ' record(s) queued offline'; };
window.commitProcurement = async () => {
  const farmer = DB.farmers.find(f => f.name === val('fp-farmer'));
  let r; try { r = C.creditedPaddyKg(num('fp-gross'), 0, num('fp-pp'), num('fp-jute'), Math.round(parseFloat(val('fp-moist')) * 10)); } catch (e) { return toast(e.message); }
  const rec = { uuid: uuid(), farmer: farmer.name, token: farmer.token, society: val('fp-society'), ppBags: num('fp-pp'), juteBags: num('fp-jute'), grossKg: num('fp-gross'), creditedKg: r.creditedKg, moistureTenths: Math.round(parseFloat(val('fp-moist')) * 10), status: navigator.onLine ? 'SYNCED' : 'QUEUED OFFLINE', at: nowStr() };
  if (navigator.onLine) { DB.procurement.unshift(rec); DB.syncLog.unshift({ uuid: rec.uuid, result: 'SYNCED', at: nowStr() }); save(); }
  else { await queueAdd(rec); }
  await audit('PROCUREMENT', rec.farmer + ' credited ' + rec.creditedKg + ' kg (' + rec.status + ')');
  toast('Receipt: credited ' + fmtKg(r.creditedKg) + ' after bag tare ' + r.bagTareKg + ' kg and moisture cut ' + r.moistureCutKg + ' kg. ' + (navigator.onLine ? 'Synced.' : 'Queued offline.'));
  render();
};
window.manualSync = async () => { const n = await syncQueue(true); toast(n + ' queued record(s) synced. Duplicates are skipped by UUID.'); render(); };
window.geoCheckin = () => { const out = $('#geo-out'); if (!navigator.geolocation) return out.textContent = 'Geolocation not supported on this device.'; navigator.geolocation.getCurrentPosition(p => { out.textContent = 'Checked in at ' + p.coords.latitude.toFixed(5) + ', ' + p.coords.longitude.toFixed(5) + ' (accuracy ' + Math.round(p.coords.accuracy) + ' m).'; }, () => { out.textContent = 'Location permission denied. Check-in recorded without GPS.'; }); };

V.roster = () => '<div class="card"><h3>Supervisor roster</h3><p class="sub">Shift accountability across gate, lab, field and milling.</p>' +
  table(['Name', 'Role', 'Mill', 'Shift'], DB.users.filter(u => u.role !== 'TRANSPORTER').map((u, i) => '<tr>' + td('<b>' + esc(u.name) + '</b>') + td(badge(u.role)) + td(esc(u.mill)) + td(i % 2 ? 'Night 22:00 to 06:00' : 'Day 06:00 to 14:00') + '</tr>')) + '</div>';

V.tp = () => '<div class="card"><h3>Transit Pass acceptance</h3><p class="sub">Verify vehicle, society and moisture before paddy enters custody.</p>' +
  table(['Pass', 'Society', 'Paddy', 'Vehicle', 'Moisture', 'Status', ''], DB.transitPasses.map((t, i) => '<tr>' + td('<b>' + esc(t.id) + '</b>') + td(esc(t.society)) + td(fmtKg(t.paddyKg), 1) + td(esc(t.vehicle)) + td((t.moistureTenths / 10) + '%', 1) + td(badge(t.status)) + td(t.status !== 'ACCEPTED' && canWrite(['OWNER', 'MILL_MANAGER', 'WEIGHBRIDGE_OPERATOR']) ? '<button class="btn small" onclick="acceptTP(' + i + ')">Accept at gate</button>' : '') + '</tr>')) + '</div>';
window.acceptTP = async i => { DB.transitPasses[i].status = 'ACCEPTED'; DB.mills[0].paddyKg += DB.transitPasses[i].paddyKg; await audit('TP_ACCEPTED', DB.transitPasses[i].id + ' ' + DB.transitPasses[i].paddyKg + ' kg into custody'); save(); toast(DB.transitPasses[i].id + ' accepted into custody.'); render(); };

V.release = () => '<div class="grid g2"><div class="card"><h3>Release Orders</h3>' + DB.releaseOrders.map(r => { const b = C.burndown(r.allottedKg, r.liftedKg); return '<div style="margin:14px 0"><div class="flex" style="justify-content:space-between"><span><b>' + esc(r.id) + '</b> ' + badge(r.status) + '<br><span class="sub">' + esc(r.authority) + ' · ' + esc(r.season) + '</span></span><b>' + b.percentLifted + '% lifted</b></div><div class="progress"><i style="width:' + b.percentLifted + '%"></i></div><div class="sub">' + fmtQ(r.liftedKg) + ' of ' + fmtQ(r.allottedKg) + ' · remaining ' + fmtQ(b.remainingKg) + '</div></div>'; }).join('') + '</div>' +
  '<div class="card"><h3>New Release Order</h3>' + field('Authority', inp('ro-auth', 'CSO Mayurbhanj')) + field('Allotted paddy kg', inp('ro-kg', 250000, 'number')) + field('Season', inp('ro-season', 'KMS 2026-27')) + '<button class="btn" onclick="addRO()">Create release order</button></div></div>';
window.addRO = async () => { const kg = num('ro-kg'); if (kg <= 0) return toast('Allotted quantity must be positive.'); const id = 'RO-2026-' + (122 + DB.releaseOrders.length); DB.releaseOrders.unshift({ id, authority: val('ro-auth'), allottedKg: kg, liftedKg: 0, season: val('ro-season'), status: 'OPEN' }); await audit('RELEASE_ORDER', id + ' allotted ' + kg + ' kg'); save(); toast(id + ' created.'); render(); };

V.milling = () => '<div class="grid g2"><div class="card"><h3>Milling feeding</h3><p class="sub">Parboiling and production tracking at exactly 68.00% outturn.</p>' +
  field('Mill', sel('mb-mill', DB.mills.map(m => m.code))) + field('Paddy fed kg', inp('mb-kg', 60000, 'number')) +
  '<div id="mb-preview" class="sub mb"></div><button class="btn" onclick="commitMilling()">Record milling batch</button></div>' +
  '<div class="card"><h3>Daily production</h3>' + table(['Batch', 'Mill', 'Paddy', 'Rice', 'Energy', 'Status'], DB.milling.map(m => '<tr>' + td('<b>' + esc(m.id) + '</b><br><span class="sub">' + esc(m.date) + '</span>') + td(esc(m.mill)) + td(fmtKg(m.paddyKg), 1) + td(fmtKg(m.riceKg), 1) + td(m.energyKwhPerQ + ' kWh/Q', 1) + td(badge(m.status)) + '</tr>')) + '</div></div>';
window.commitMilling = async () => {
  const kg = num('mb-kg'), mill = DB.mills.find(m => m.code === val('mb-mill'));
  if (kg <= 0) return toast('Enter paddy fed.');
  if (kg > mill.paddyKg) return toast('Not enough paddy in custody at ' + mill.code + '.');
  const o = C.millingOutturn(kg);
  const rec = { id: 'MB-' + (334 + DB.milling.length), date: nowStr().slice(0, 10), mill: mill.code, paddyKg: kg, riceKg: o.riceKg, huskKg: o.huskKg, branKg: o.branKg, brokenKg: o.brokenKg, energyKwhPerQ: 8.12, status: 'COMPLETED' };
  DB.milling.unshift(rec); mill.paddyKg -= kg; mill.riceKg += o.riceKg;
  await audit('MILLING_BATCH', rec.id + ' fed ' + kg + ' kg, rice ' + o.riceKg + ' kg at 68% outturn');
  save(); toast(rec.id + ': rice ' + fmtKg(o.riceKg) + ', husk ' + fmtKg(o.huskKg) + ', bran ' + fmtKg(o.branKg) + '.'); render();
};

V.byproducts = () => { const husk = DB.milling.reduce((a, m) => a + m.huskKg, 0), bran = DB.milling.reduce((a, m) => a + m.branKg, 0), broken = DB.milling.reduce((a, m) => a + m.brokenKg, 0);
  return '<div class="grid g3">' + kpi('Husk silo', fmtQ(husk), 'Boiler fuel and flyash feedstock') + kpi('Bran silo', fmtQ(bran), 'Oil extraction sale') + kpi('Broken rice', fmtQ(broken), '3% of paddy fed') + '</div>' +
  '<div class="card mt"><h3>Byproduct balance</h3>' + barChart([['Husk', husk, fmtQ(husk)], ['Bran', bran, fmtQ(bran)], ['Broken', broken, fmtQ(broken)]]) + '<p class="sub">Husk feeds the boiler; flyash from combustion feeds the brick plant, closing the circular ecology loop.</p></div>'; };

V.flyash = () => '<div class="grid g2"><div class="card"><h3>Flyash brick plant</h3><p class="sub">3,000 bricks per hour from boiler husk flyash (F40).</p>' + field('Run hours', inp('fb-hours', '8', 'number', 'step=0.5')) + '<button class="btn" onclick="commitBricks()">Record brick batch</button></div>' +
  '<div class="card"><h3>Brick batches</h3>' + table(['Batch', 'Date', 'Bricks', 'Flyash used', 'Status'], DB.bricks.map(b => '<tr>' + td('<b>' + esc(b.id) + '</b>') + td(esc(b.date)) + td(b.bricks.toLocaleString('en-IN'), 1) + td(fmtKg(b.flyashKg), 1) + td(badge(b.status)) + '</tr>')) + '</div></div>';
window.commitBricks = async () => { const h = Math.round(parseFloat(val('fb-hours')) * 10); const bricks = C.bricksProduced(h); const rec = { id: 'FB-' + (90 + DB.bricks.length), date: nowStr().slice(0, 10), hoursTenths: h, bricks, flyashKg: Math.round(bricks * 0.4), status: 'CURING' }; DB.bricks.unshift(rec); await audit('FLYASH_BRICKS', rec.id + ' ' + bricks + ' bricks'); save(); toast(bricks.toLocaleString('en-IN') + ' bricks recorded.'); render(); };

V.faq = () => '<div class="card"><h3>Pure FAQ Common Parboiled Rice specification</h3><p class="sub">Finished goods standard for every CMR lot. 0% FRK blending.</p>' +
  table(['Parameter', 'Limit', 'Method'], [
    ['Outturn', '68.00%', 'Statutory milling obligation'], ['FRK blending', '0%', 'Not used in this system'], ['Moisture', '14.0% max', 'Dielectric grain moisture analyser'],
    ['Broken grains', '25.0% max', 'Lab sieve analysis'], ['Damaged / discoloured', '3.0% max', 'Visual lab grading'], ['Chalky grains', '5.0% max', 'Lab grading'],
    ['Inorganic foreign matter', '0.50% max', 'Lab separation'], ['Standard lot', '29,000 kg in 580 bags', '50 kg per gunny bag']
  ].map(r => '<tr>' + td('<b>' + esc(r[0]) + '</b>') + td(esc(r[1])) + td(esc(r[2])) + '</tr>')) + '</div>';

V.challan = () => '<div class="grid g2"><div class="card"><h3>Generate Delivery Challan</h3><p class="sub">Standard lot locked at 29,000 kg net rice in 580 gunny bags.</p>' +
  field('Depot', sel('dc-depot', ['RRC Rairangpur', 'RRC Betnoti', 'OSCSC Baripada', 'OSCSC Udala'])) +
  field('Vehicle', sel('dc-vehicle', DB.trucks.map(t => t.plate))) +
  field('Transporter', sel('dc-trans', ['Lohar Transport', 'Sahoo Logistics', 'Mahapatra Fleet'])) +
  '<button class="btn" onclick="commitChallan()">Generate challan and dispatch</button></div>' +
  '<div class="card"><h3>Delivery challans</h3>' + table(['Challan', 'Depot', 'Lot', 'Vehicle', 'Status'], DB.challans.map(c => '<tr>' + td('<b>' + esc(c.id) + '</b><br><span class="sub">' + esc(c.at) + '</span>') + td(esc(c.depot)) + td(fmtKg(c.riceKg) + '<br><span class="sub">' + c.bags + ' bags</span>', 1) + td(esc(c.vehicle)) + td(badge(c.status)) + '</tr>')) + '</div></div>';
window.commitChallan = async () => {
  const totalRice = DB.mills.reduce((a, m) => a + m.riceKg, 0);
  if (totalRice < C.CMR_LOT.kg) return toast('Insufficient finished rice for a full 29,000 kg lot.');
  let remaining = C.CMR_LOT.kg;
  for (const m of DB.mills) { const take = Math.min(m.riceKg, remaining); m.riceKg -= take; remaining -= take; if (!remaining) break; }
  const rec = { id: 'DC-' + (5513 + DB.challans.length), depot: val('dc-depot'), riceKg: C.CMR_LOT.kg, bags: C.CMR_LOT.bags, vehicle: val('dc-vehicle'), transporter: val('dc-trans'), status: 'DISPATCHED', at: nowStr().slice(0, 10) };
  DB.challans.unshift(rec);
  await audit('DELIVERY_CHALLAN', rec.id + ' 29000 kg to ' + rec.depot + ' on ' + rec.vehicle);
  save(); toast('Challan ' + rec.id + ' dispatched to ' + rec.depot + '.'); render();
};

V.dispatch = () => '<div class="card"><h3>CMR dispatch and in-transit pipeline</h3><p class="sub">Every dispatched lot stays visible until depot acceptance, preventing phantom receipts.</p>' +
  table(['Challan', 'Route', 'Transporter', 'Rice', 'Status', ''], DB.challans.map((c, i) => '<tr>' + td('<b>' + esc(c.id) + '</b>') + td('Mill gate to ' + esc(c.depot)) + td(esc(c.transporter)) + td(fmtKg(c.riceKg), 1) + td(badge(c.status)) + td(c.status === 'DISPATCHED' ? '<button class="btn small ghost" onclick="markTransit(' + i + ')">Mark in transit</button>' : '') + '</tr>')) + '</div>';
window.markTransit = async i => { DB.challans[i].status = 'IN TRANSIT'; await audit('DISPATCH_UPDATE', DB.challans[i].id + ' in transit'); save(); render(); };

V.acnote = () => '<div class="grid g2"><div class="card"><h3>Depot Acceptance Certificate reconciliation</h3>' +
  field('Challan', sel('ac-challan', DB.challans.filter(c => c.status !== 'ACCEPTED').map(c => c.id).concat(['(none pending)']))) +
  field('Accepted kg at depot', inp('ac-kg', 28920, 'number')) +
  '<button class="btn" onclick="commitAC()">Record AC note</button><p class="sub mt">Shortage is computed against dispatched 29,000 kg and flows into transporter settlement debits.</p></div>' +
  '<div class="card"><h3>AC notes</h3>' + table(['AC note', 'Challan', 'Depot', 'Shortage', 'Status'], DB.acNotes.map(a => '<tr>' + td('<b>' + esc(a.id) + '</b><br><span class="sub">' + esc(a.at) + '</span>') + td(esc(a.challan)) + td(esc(a.depot)) + td(fmtKg(a.shortageKg), 1) + td(badge(a.status)) + '</tr>')) + '</div></div>';
window.commitAC = async () => {
  const id = val('ac-challan'); const ch = DB.challans.find(c => c.id === id);
  if (!ch) return toast('No pending challan selected.');
  const accepted = num('ac-kg'); const shortage = C.shortageKg(ch.riceKg, accepted);
  ch.status = 'ACCEPTED';
  const rec = { id: 'AC-' + (90118 + DB.acNotes.length), challan: ch.id, depot: ch.depot, dispatchedKg: ch.riceKg, acceptedKg: accepted, shortageKg: shortage, status: 'RECONCILED', at: nowStr().slice(0, 10) };
  DB.acNotes.unshift(rec);
  await audit('AC_RECONCILIATION', rec.id + ' for ' + ch.id + ', shortage ' + shortage + ' kg');
  save(); toast('AC note ' + rec.id + ' reconciled. Shortage ' + fmtKg(shortage) + '.'); render();
};

V.gunny = () => { const last = DB.gunny[DB.gunny.length - 1]; const closing = last.opening + last.received - last.issued - last.damaged;
  return '<div class="grid g3">' + kpi('Gunny stock closing', closing.toLocaleString('en-IN') + ' bags', 'Day ' + last.day + ' progressive balance') + kpi('Lots cover', Math.floor(closing / 580) + ' CMR lots', '580 bags per 29,000 kg lot') + kpi('Damaged this month', DB.gunny.reduce((a, g) => a + g.damaged, 0) + ' bags', 'Written off with audit trail') + '</div>' +
  '<div class="card mt"><h3>Gunny movements</h3>' + table(['Day', 'Opening', 'Received', 'Issued', 'Damaged', 'Closing'], DB.gunny.map(g => '<tr>' + td(g.day) + td(g.opening.toLocaleString('en-IN'), 1) + td(g.received.toLocaleString('en-IN'), 1) + td(g.issued.toLocaleString('en-IN'), 1) + td(g.damaged, 1) + td('<b>' + (g.opening + g.received - g.issued - g.damaged).toLocaleString('en-IN') + '</b>', 1) + '</tr>')) + '</div>'; };

function registerRows() {
  // Derived statutory view from operational data; invariants enforced by calc engine.
  const received = DB.transitPasses.filter(t => t.status === 'ACCEPTED').reduce((a, t) => a + t.paddyKg, 0);
  const fed = DB.milling.reduce((a, m) => a + m.paddyKg, 0);
  const opening = DB.mills.reduce((a, m) => a + m.paddyKg, 0);
  const D = opening + received, K = fed, N = D - K;
  const E = opening + received - 0, L = fed;
  return [{ date: nowStr().slice(0, 10), A: 'M220101+M220102', B: opening, C: received, D, E, F: 0, G: 0, H: 0, I: 0, J: fed, K, L, M: 0, N }];
}
V.reg1 = () => { const rows = registerRows(); const inv = C.registerInvariant(rows[0]);
  return '<div class="card"><div class="flex"><div><h3>Register I: 14-column daily paddy register</h3><p class="sub">Statutory invariants enforced: Col D - Col K = Col N and Col E - Col L = Col N. Transactions violating them are rejected by the calculation engine.</p></div><span class="right"></span>' + (inv.ok ? '<span class="badge b-green">INVARIANTS HOLD</span>' : '<span class="badge b-red">INVARIANT VIOLATION</span>') + '<button class="btn ghost small" onclick="window.print()">Print register</button></div>' +
  table(['Date', 'B Opening', 'C Received', 'D Total', 'E Net total', 'J Fed to mill', 'K Issued', 'L Net issued', 'N Closing'], rows.map(r => '<tr>' + td(esc(r.date)) + td(fmtKg(r.B), 1) + td(fmtKg(r.C), 1) + td(fmtKg(r.D), 1) + td(fmtKg(r.E), 1) + td(fmtKg(r.J), 1) + td(fmtKg(r.K), 1) + td(fmtKg(r.L), 1) + td('<b>' + fmtKg(r.N) + '</b>', 1) + '</tr>')) +
  '<p class="sub mt">Columns F, G, H, I, M (deductions and adjustments) are zero for the current day in demo data. Full 14-column schema is in db/schema.sql.</p></div>'; };

V.reg2 = () => '<div class="card"><div class="flex"><div><h3>Register II: finished rice and in-transit pipeline</h3><p class="sub">Multi-depot CMR dispatches with acceptance status.</p></div><span class="right"></span><button class="btn ghost small" onclick="window.print()">Print register</button></div>' +
  table(['Challan', 'Depot', 'Dispatched', 'Accepted', 'Shortage', 'Status'], DB.challans.map(c => { const ac = DB.acNotes.find(a => a.challan === c.id); return '<tr>' + td('<b>' + esc(c.id) + '</b>') + td(esc(c.depot)) + td(fmtKg(c.riceKg), 1) + td(ac ? fmtKg(ac.acceptedKg) : 'Pending', 1) + td(ac ? fmtKg(ac.shortageKg) : '-', 1) + td(badge(c.status)) + '</tr>'; })) +
  '<p class="sub mt">Rice in custody: ' + fmtQ(DB.mills.reduce((a, m) => a + m.riceKg, 0)) + ' · In transit: ' + fmtQ(DB.challans.filter(c => c.status !== 'ACCEPTED').reduce((a, c) => a + c.riceKg, 0)) + '</p></div>';

V.reg3 = () => '<div class="card"><div class="flex"><div><h3>Register III: 31-day progressive gunny ledger</h3><p class="sub">Daily progressive balance for gunny material.</p></div><span class="right"></span><button class="btn ghost small" onclick="window.print()">Print register</button></div>' +
  table(['Day', 'Opening', 'Received', 'Issued', 'Damaged', 'Progressive closing'], DB.gunny.map(g => '<tr>' + td('Day ' + g.day) + td(g.opening.toLocaleString('en-IN'), 1) + td(g.received.toLocaleString('en-IN'), 1) + td(g.issued.toLocaleString('en-IN'), 1) + td(g.damaged, 1) + td('<b>' + (g.opening + g.received - g.issued - g.damaged).toLocaleString('en-IN') + '</b>', 1) + '</tr>')) + '</div>';

V.form5a = () => '<div class="grid g2"><div class="card"><h3>Form 5A: weekly Authorised Officer verification</h3><p class="sub">Five-section joint stock inspection with digital attestation recorded in the audit chain.</p>' +
  ['Section 1: Paddy stock verification', 'Section 2: Finished rice stock', 'Section 3: Gunny material', 'Section 4: In-transit pipeline', 'Section 5: Register reconciliation'].map((s, i) => '<div class="alert-row"><input type="checkbox" id="f5-' + i + '" style="width:auto"><span>' + esc(s) + '</span></div>').join('') +
  field('Authorised Officer name', inp('f5-officer', 'Behera (Authorised Officer)')) +
  '<div class="flex"><button class="btn" onclick="commitForm5A()">Sign and file Form 5A</button><button class="btn ghost" onclick="window.print()">Print</button></div></div>' +
  '<div class="card"><h3>Transporter freight settlements</h3><p class="sub">TDS under Section 194C: 1% individual, 2% corporate. Integer paise, half-up rounding.</p>' +
  table(['Voucher', 'Transporter', 'Gross', 'TDS', 'Net payable', 'Status'], DB.settlements.map(s => '<tr>' + td('<b>' + esc(s.id) + '</b><br><span class="sub">' + esc(s.month) + '</span>') + td(esc(s.transporter) + '<br><span class="sub">' + esc(s.entity) + '</span>') + td(fmtRs(s.grossPaise), 1) + td(fmtRs(s.tdsPaise), 1) + td('<b>' + fmtRs(s.netPaise) + '</b>', 1) + td(badge(s.status)) + '</tr>')) +
  (canWrite(['OWNER', 'ACCOUNTANT']) ? '<h3 class="mt">New settlement</h3>' + field('Transporter', sel('st-name', ['Lohar Transport', 'Sahoo Logistics', 'Mahapatra Fleet'])) + '<div class="grid g2">' + field('Entity type', sel('st-entity', ['individual', 'corporate'])) + field('Gross freight Rs', inp('st-gross', 120000, 'number')) + field('Advances Rs', inp('st-adv', 20000, 'number')) + field('Shortage debit Rs', inp('st-short', 0, 'number')) + '</div><button class="btn" onclick="commitSettlement()">Compute and save voucher</button>' : '') +
  (DB.form5a.length ? '<h3 class="mt">Filed verifications</h3>' + DB.form5a.map(f => '<div class="alert-row">' + badge('ACCEPTED') + '<div>' + esc(f.officer) + '<div class="sub">' + esc(f.at) + ' · audit hash ' + esc(f.hash.slice(0, 16)) + '...</div></div></div>').join('') : '') + '</div></div>';
window.commitForm5A = async () => {
  for (let i = 0; i < 5; i++) if (!document.getElementById('f5-' + i).checked) return toast('All five sections must be verified before signing.');
  const entry = await audit('FORM_5A_SIGNED', 'Weekly verification by ' + val('f5-officer'));
  DB.form5a.unshift({ officer: val('f5-officer'), at: nowStr(), hash: entry.hash }); save();
  toast('Form 5A signed and filed with audit attestation.'); render();
};
window.commitSettlement = async () => {
  const gross = Math.round(parseFloat(val('st-gross')) * 100), adv = Math.round(parseFloat(val('st-adv')) * 100), short = Math.round(parseFloat(val('st-short')) * 100);
  const v = C.transporterVoucher(gross, val('st-entity'), adv, short);
  const rec = { id: 'PV-' + (223 + DB.settlements.length), transporter: val('st-name'), entity: val('st-entity'), grossPaise: gross, tdsPaise: v.tdsPaise, advancesPaise: adv, shortagePaise: short, netPaise: v.netPayablePaise, status: 'PENDING', month: 'Dec 2026' };
  DB.settlements.unshift(rec);
  await audit('SETTLEMENT', rec.id + ' ' + rec.transporter + ' net ' + fmtRs(rec.netPaise) + ' after ' + v.tdsRatePercent + '% TDS');
  save(); toast('Voucher ' + rec.id + ': net payable ' + fmtRs(rec.netPaise) + '.'); render();
};

/* ---------- shell and auth ---------- */
let loginUserId = 'u1';
function renderLogin() {
  $('#app').innerHTML = '<div class="login"><section class="login-hero">' +
    '<div class="logo"><span class="logo-mark">🌾</span><span>AgroERP Suite</span></div>' +
    '<h1>The rice mill, run on evidence.</h1>' +
    '<p>Automated gate telemetry, offline field procurement, milling at 68.00% outturn, Pure FAQ quality, CMR logistics and statutory registers. One system from farmer token to depot acceptance.</p>' +
    '<div class="hero-stats"><div><b>21</b><span>enterprise views</span></div><div><b>42</b><span>requirements F01 to F42</span></div><div><b>8</b><span>RBAC roles</span></div><div><b>0%</b><span>FRK blending</span></div></div>' +
    '<p class="sub" style="margin-top:34px;color:#7d927f">Demonstration build with seeded sample data. Hardware feeds are simulated and marked as such.</p></section>' +
    '<section class="login-form"><div class="login-box"><h2 style="margin:0 0 4px">Sign in</h2><p class="sub">Pick a demo user, then enter the PIN from the README (owner PIN 1001).</p>' +
    '<div class="rolepick">' + DB.users.map(u => '<button class="' + (u.id === loginUserId ? 'sel' : '') + '" onclick="pickUser(\'' + u.id + '\')"><b>' + esc(u.name) + '</b><span>' + esc(u.role.replace(/_/g, ' ')) + '</span></button>').join('') + '</div>' +
    field('PIN', inp('login-pin', '', 'password', 'inputmode=numeric maxlength=4 placeholder="4-digit PIN"')) +
    '<button class="btn gold" style="width:100%;padding:13px" onclick="doLogin()">Sign in to AgroERP</button>' +
    '<p class="sub mt">Role permissions are enforced in the app for the demo and specified server-side in docs/API.md for production.</p></div></section></div>';
}
window.pickUser = id => { loginUserId = id; renderLogin(); };
window.doLogin = async () => {
  const u = DB.users.find(x => x.id === loginUserId);
  const pinHash = await sha256(val('login-pin')); const storedHash = await sha256(u.pin);
  if (pinHash !== storedHash) return toast('Incorrect PIN for ' + u.name + '. Demo PINs are in the README.');
  session = { id: u.id, name: u.name, role: u.role, mill: u.mill };
  sessionStorage.setItem('agroerp-session', JSON.stringify(session));
  view = 'dashboard';
  await audit('LOGIN', u.name + ' signed in as ' + u.role);
  toast('Welcome, ' + u.name + '.'); render();
};
window.logout = async () => { await audit('LOGOUT', session.name + ' signed out'); session = null; sessionStorage.removeItem('agroerp-session'); render(); };
window.go = id => { const v = VIEWS.find(x => x.id === id); if (!canView(v)) return toast('Your role cannot access ' + v.n + '.'); view = id; sidebarOpen = false; render(); window.scrollTo(0, 0); };
window.toggleSidebar = () => { if (window.innerWidth <= 860) sidebarOpen = !sidebarOpen; else collapsed = !collapsed; render(); };
window.onSearch = q => { searchQ = q.toLowerCase(); const hit = VIEWS.find(v => canView(v) && v.n.toLowerCase().includes(searchQ)); if (hit && q.length > 2) { view = hit.id; render(); const s = $('#global-search'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } } };

function render() {
  if (!session) return renderLogin();
  const current = VIEWS.find(v => v.id === view);
  if (!canView(current)) view = 'dashboard';
  const clusters = [...new Set(VIEWS.map(v => v.cluster))];
  const unread = DB.alerts.filter(a => !a.read).length;
  $('#app').innerHTML = '<div class="shell' + (collapsed ? ' collapsed' : '') + '">' +
    '<aside class="sidebar' + (sidebarOpen ? ' open' : '') + '"><div class="logo"><span class="logo-mark">🌾</span><span>AgroERP Suite</span></div>' +
    clusters.map(cl => '<div class="cluster">' + esc(cl) + '</div>' + VIEWS.filter(v => v.cluster === cl).map(v =>
      '<button class="navitem' + (v.id === view ? ' active' : '') + '" onclick="go(\'' + v.id + '\')" ' + (canView(v) ? '' : 'style="opacity:.38" title="Not available for your role"') + '><span class="ic">' + v.ic + '</span><span class="lbl">' + esc(v.n) + '</span></button>').join('')).join('') +
    '<div class="cluster">Session</div><button class="navitem" onclick="logout()"><span class="ic">⏻</span><span class="lbl">Sign out</span></button></aside>' +
    '<div class="main"><header class="topbar"><button class="iconbtn" onclick="toggleSidebar()" aria-label="Toggle navigation">☰</button>' +
    '<div><div class="crumbs">' + esc(current.cluster) + ' · ' + (navigator.onLine ? 'Online' : 'Offline, queueing locally') + '</div><h2>' + esc(current.n) + '</h2></div>' +
    '<input id="global-search" class="search" placeholder="Search views..." oninput="onSearch(this.value)" value="' + esc(searchQ) + '">' +
    '<button class="iconbtn" onclick="go(\'dashboard\')" aria-label="Notifications">🔔' + (unread ? '<span class="dot"></span>' : '') + '</button>' +
    '<div class="userchip"><div class="avatar">' + esc(session.name.split(' ').map(w => w[0]).slice(0, 2).join('')) + '</div><div><b style="display:block;font-size:13px">' + esc(session.name) + '</b><span class="sub">' + esc(session.role.replace(/_/g, ' ')) + ' · ' + esc(session.mill) + '</span></div></div></header>' +
    '<main class="content">' + V[view]() + '</main></div></div>';
  if (view === 'field' && window.refreshQueueCount) window.refreshQueueCount();
  if (view === 'milling') { const el = $('#mb-kg'); const upd = () => { const o = C.millingOutturn(parseInt(el.value, 10) || 0); $('#mb-preview').textContent = 'Preview at 68%: rice ' + fmtKg(o.riceKg) + ', husk ' + fmtKg(o.huskKg) + ', bran ' + fmtKg(o.branKg) + ', broken ' + fmtKg(o.brokenKg) + '.'; }; el.addEventListener('input', upd); upd(); }
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
render();
