"use strict";
const APP_V = '1.5.0';
/* =====================================================================
   JW Notas — versión web (funciona sin conexión y sincroniza)
   ===================================================================== */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const isMobile = () => matchMedia('(max-width: 820px)').matches;
const DEVICE = (() => { const u = navigator.userAgent;
  if (/iPhone/.test(u)) return 'iPhone';
  if (/iPad/.test(u) || (/Macintosh/.test(u) && 'ontouchend' in document)) return 'iPad';
  if (/Android/.test(u)) return /Mobile/.test(u) ? 'Android' : 'tableta Android';
  if (/Mac/.test(u)) return 'Mac'; if (/Win/.test(u)) return 'PC'; return 'otro dispositivo'; })();

// Colores de resaltado (se guardan así y la hoja de estilos los adapta al modo claro/oscuro)
const HL = [['Amarillo','#fde68a','--hy'],['Verde','#c6f0a6','--hg'],['Azul','#bfdcfb','--hb'],['Morado','#ddd2fb','--hp'],['Rosa','#fbcde4','--hk'],['Naranja','#fdd5a8','--ho']];

/* =====================================================================
   BIBLIA: abreviaturas y detección de citas
   ===================================================================== */
let B = [];
const hasBible = () => B.length === 66;
const norm = s => { let o = ''; for (const ch of s) { const d = ch.normalize('NFD')[0].toLowerCase(); o += d.length === 1 ? d : ch; } return o; };
const ALIAS = [
 ['genesis','gen','gn'],['exodo','ex','exo','exod'],['levitico','lev','lv'],['numeros','num','nm'],['deuteronomio','deut','dt','deu'],
 ['josue','jos'],['jueces','juec','jue'],['rut','rt'],['1 samuel','1 sam','1 sa','1 s'],['2 samuel','2 sam','2 sa','2 s'],
 ['1 reyes','1 rey','1 re','1 r'],['2 reyes','2 rey','2 re','2 r'],['1 cronicas','1 cron','1 cr'],['2 cronicas','2 cron','2 cr'],
 ['esdras','esd'],['nehemias','neh'],['ester','est'],['job'],['salmos','salmo','sal','sl'],['proverbios','prov','pr'],
 ['eclesiastes','ecl','ec'],['el cantar de los cantares','cantar de los cantares','cantares','cantar','cant'],['isaias','is','isa'],['jeremias','jer'],
 ['lamentaciones','lam'],['ezequiel','ezeq','eze','ez'],['daniel','dan','dn'],['oseas','os'],['joel','jl'],['amos','am'],['abdias','abd'],
 ['jonas','jon'],['miqueas','miq'],['nahum','nah'],['habacuc','hab'],['sofonias','sof'],['ageo','ag'],['zacarias','zac'],['malaquias','mal'],
 ['mateo','mat','mt'],['marcos','mar','mr','mc'],['lucas','luc','lc'],['juan','jn'],['hechos','hech','hch'],['romanos','rom','ro'],
 ['1 corintios','1 cor','1 co'],['2 corintios','2 cor','2 co'],['galatas','gal'],['efesios','efes','ef'],['filipenses','filip','flp','fil'],
 ['colosenses','col'],['1 tesalonicenses','1 tes','1 ts'],['2 tesalonicenses','2 tes','2 ts'],['1 timoteo','1 tim','1 ti'],['2 timoteo','2 tim','2 ti'],
 ['tito','tit'],['filemon','filem','flm'],['hebreos','heb'],['santiago','sant','stg'],['1 pedro','1 ped','1 pe'],['2 pedro','2 ped','2 pe'],
 ['1 juan','1 jn'],['2 juan','2 jn'],['3 juan','3 jn'],['judas','jud'],['apocalipsis','apoc','ap','revelacion','rev']
];
const SINGLE = new Set([30, 56, 62, 63, 64]);
const aliasMap = new Map(); const aliasList = [];
ALIAS.forEach((arr, i) => arr.forEach(a => {
  aliasMap.set(a.replace(/\s+/g, ''), i);
  aliasList.push(a.replace(/^([123]) /, '$1\\s*(?:[ao]\\.?\\s*)?').replace(/ /g, '\\s+'));
}));
aliasList.sort((a, b) => b.length - a.length);
const VLIST = String.raw`\d+(?:\s*[-–]\s*\d+)?(?:\s*,\s*\d+(?:\s*[-–]\s*\d+)?(?!\s*(?:[123]\s*)?[a-z]{1,}\.?\s*\d+\s*:))*`;
const REF_RX = new RegExp(String.raw`(?<![\p{L}\p{N}])(` + aliasList.join('|') + String.raw`)\.?\s*(\d+)(?:\s*:\s*(` + VLIST + String.raw`))?((?:\s*;\s*\d+\s*:\s*` + VLIST + String.raw`)*)(?![\p{L}\d]|\s*:\s*\d)`, 'gu');
function bookIdx(raw) { const k = raw.replace(/\s+/g, '').replace(/^([123])[ao]\.?/, '$1'); return aliasMap.has(k) ? aliasMap.get(k) : -1; }
function parseVerses(spec) { const out = []; spec.split(',').forEach(p => { const m = p.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/); if (!m) return;
  let a = +m[1], b = m[2] ? +m[2] : a; if (b < a) b = a; if (b - a > 200) b = a + 200; for (let v = a; v <= b; v++) out.push(v); }); return out; }
function findRefs(text) {
  if (!hasBible()) return [];
  const n = norm(text); const res = []; REF_RX.lastIndex = 0; let m;
  while ((m = REF_RX.exec(n))) {
    const bi = bookIdx(m[1]); if (bi < 0) continue;
    const segs = [];
    if (m[3] === undefined) { if (!SINGLE.has(bi)) continue; segs.push({ c: 1, v: parseVerses(m[2]) }); }
    else segs.push({ c: +m[2], v: parseVerses(m[3]) });
    if (m[4]) m[4].split(';').forEach(s => { const mm = s.match(/(\d+)\s*:\s*(.+)/); if (mm) segs.push({ c: +mm[1], v: parseVerses(mm[2]) }); });
    const valid = segs.filter(s => B[bi].c[s.c - 1] && s.v.some(v => B[bi].c[s.c - 1][v - 1] !== undefined));
    if (!valid.length) continue;
    res.push({ start: m.index, end: m.index + m[0].length, book: bi, segs: valid });
  }
  return res;
}
const refFromString = s => findRefs(s.trim())[0] || null;
const compact = vs => { const o = []; let i = 0; while (i < vs.length) { let j = i; while (j + 1 < vs.length && vs[j + 1] === vs[j] + 1) j++;
  o.push(j > i + 1 ? vs[i] + '-' + vs[j] : j === i + 1 ? vs[i] + ', ' + vs[j] : '' + vs[i]); i = j + 1; } return o.join(', '); };
const refLabel = r => r.segs.map((s, k) => (k === 0 ? B[r.book].n + ' ' : '') + (SINGLE.has(r.book) && s.c === 1 ? '' : s.c + ':') + compact(s.v)).join('; ');
function versesHTML(r) { let h = ''; r.segs.forEach(s => { if (r.segs.length > 1) h += `<div class="seg">${esc(B[r.book].n)} ${s.c}</div>`;
  s.v.forEach(v => { const t = B[r.book].c[s.c - 1][v - 1]; if (t === undefined) return;
    h += `<sup>${v}</sup>${t ? esc(t) : '<i style="opacity:.6">(este versículo no aparece en esta traducción)</i>'} `; }); }); return h; }
const versesPlain = r => refLabel(r) + '\n' + r.segs.map(s => s.v.map(v => { const t = B[r.book].c[s.c - 1][v - 1]; return t ? `${v} ${t}` : ''; }).filter(Boolean).join(' ')).join('\n');
const verseBlockHTML = r => `<blockquote><p><b>${esc(refLabel(r))}</b> ${r.segs.map(s => s.v.map(v => { const t = B[r.book].c[s.c - 1][v - 1]; return t ? `<sup>${v}</sup>${esc(t)}` : ''; }).filter(Boolean).join(' ')).join(' ')}</p></blockquote><p><br></p>`;

/* =====================================================================
   ALMACENAMIENTO LOCAL (IndexedDB) — permite trabajar sin conexión
   ===================================================================== */
const DB = { db: null,
  open() { return new Promise((ok, ko) => { const r = indexedDB.open('misnotas-web', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => { this.db = r.result; ok(); }; r.onerror = () => ko(r.error); }); },
  get(k) { return new Promise((ok, ko) => { const t = this.db.transaction('kv').objectStore('kv').get(k); t.onsuccess = () => ok(t.result); t.onerror = () => ko(t.error); }); },
  set(k, v) { return new Promise((ok, ko) => { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => ok(); tx.onerror = () => ko(tx.error); }); },
  del(k) { return new Promise(ok => { const tx = this.db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(k); tx.oncomplete = () => ok(); tx.onerror = () => ok(); }); }
};
let AUTH = null;                                  // {token, user}
let S = { folders: [], notes: [], lastRev: 0, uid: null };
let SET = { dark: false, zoom: 1, hl: 0 };
let view = { type: 'all' }, curId = null;
let persistT = null;
function persist() { clearTimeout(persistT); persistT = setTimeout(async () => { try { await DB.set('state', S); } catch (e) { setStatus('⚠️ No se pudo guardar en este dispositivo'); } }, 300); scheduleSync(2500); updateSyncLabel(); }
function persistNow() { clearTimeout(persistT); return DB.set('state', S).catch(() => {}); }
function touchNote(n, content = true) { if (content) n.updated = Date.now(); n.dirty = true; persist(); }
function touchFolder(f) { f.updated = Date.now(); f.dirty = true; persist(); }
const saveSettings = () => DB.set('settings', SET);

/* =====================================================================
   SERVIDOR: llamadas a la API y sincronización
   ===================================================================== */
async function api(action, body, opts = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (AUTH && AUTH.token) headers['X-Auth-Token'] = AUTH.token;
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), opts.timeout || 30000);
  let r;
  try { r = await fetch('api.php?a=' + action, { method: body !== undefined ? 'POST' : 'GET', headers, body: body !== undefined ? JSON.stringify(body) : undefined, cache: 'no-store', signal: ctl.signal }); }
  catch (e) { throw new Error('Sin conexión con el servidor'); }
  finally { clearTimeout(to); }
  let data = null; try { data = await r.json(); } catch (e) {}
  if (r.status === 401 && action !== 'login') { sessionExpired(); throw new Error('La sesión terminó'); }
  if (!r.ok) throw new Error((data && data.error) || 'Error del servidor (' + r.status + ')');
  return data;
}
let syncing = false, syncAgain = false, syncT = null, lastSync = 0, syncErr = '';
function scheduleSync(ms = 2500) { clearTimeout(syncT); syncT = setTimeout(sync, ms); }
async function sync() {
  if (!AUTH) return;
  if (syncing) { syncAgain = true; return; }
  if (!navigator.onLine) { syncErr = 'Sin conexión'; updateSyncLabel(); return; }
  syncing = true; syncEditor(); updateSyncLabel();
  const sentF = new Map(), sentN = new Map();
  const strip = o => { const c = { ...o }; delete c.dirty; return c; };
  const folders = S.folders.filter(f => f.dirty).map(f => { sentF.set(f.id, f.updated); return strip(f); });
  const sentH = new Map();
  const notes = S.notes.filter(n => n.dirty).map(n => { sentN.set(n.id, n.updated); sentH.set(n.id, n.title + '\u0000' + n.html); return strip(n); });
  try {
    const res = await api('sync', { since: S.lastRev, device: DEVICE, changes: { folders, notes } }, { timeout: 60000 });
    const editingId = curId;
    for (const r of res.folders) {
      const i = S.folders.findIndex(f => f.id === r.id), loc = S.folders[i];
      if (loc && loc.dirty && (!sentF.has(r.id) || loc.updated > sentF.get(r.id))) { loc.rev = r.rev; continue; }
      const nf = { ...r, dirty: false }; if (i >= 0) S.folders[i] = nf; else S.folders.push(nf);
    }
    for (const r of res.notes) {
      const i = S.notes.findIndex(n => n.id === r.id), loc = S.notes[i];
      if (loc && loc.dirty && (!sentN.has(r.id) || loc.updated > sentN.get(r.id))) { loc.rev = r.rev; continue; }
      if (r.purged) { if (i >= 0) S.notes.splice(i, 1); continue; }
      // Si el servidor solo confirmó lo que este dispositivo envió, se conserva el texto local tal cual (no se recarga el editor)
      const mine = loc && sentH.get(r.id) === r.title + '\u0000' + r.html;
      const nn = { ...r, html: mine ? loc.html : sanitizeHTML(r.html), title: mine ? loc.title : r.title, dirty: false }; if (i >= 0) S.notes[i] = nn; else S.notes.push(nn);
    }
    S.folders = S.folders.filter(f => !(f.deleted && !f.dirty));
    S.lastRev = Math.max(S.lastRev, res.rev);
    if (res.user) { AUTH.user = res.user; DB.set('auth', AUTH); renderUser(); }
    await persistNow();
    lastSync = Date.now(); syncErr = '';
    if (res.conflicts) toast(`Se editó una nota en dos lugares: se guardó una copia (“conflicto”) para no perder nada`, 5000);
    // Refrescar pantalla sin interrumpir lo que estás escribiendo
    const n = cur();
    if (!n) { renderAll(); if (editingId) openNote(firstInView()); }
    else { renderTree(); renderTags(); renderList(); if (n.id === editingId) { if (!n.dirty && (n.html !== ed.innerHTML || n.title !== $('title').value)) {
        const st = $('scroll').scrollTop, foc = document.activeElement === ed; ed.innerHTML = n.html || '<p><br></p>'; $('title').value = n.title; fitTitle(); scheduleRefs(0); $('scroll').scrollTop = st;
        if (foc) toast('Esta nota se actualizó con cambios de otro dispositivo', 3000); } applyLock(); renderMeta(); } }
  } catch (e) { syncErr = e.message; }
  syncing = false; updateSyncLabel();
  if (syncAgain) { syncAgain = false; scheduleSync(300); }
}
const pendingCount = () => S.folders.filter(f => f.dirty).length + S.notes.filter(n => n.dirty).length;
function updateSyncLabel() {
  const p = pendingCount(); let t;
  if (!AUTH) t = '—';
  else if (syncing) t = '⏳ Sincronizando…';
  else if (!navigator.onLine) t = p ? `📴 Sin conexión · ${p} cambio${p > 1 ? 's' : ''} por subir` : '📴 Sin conexión · todo guardado aquí';
  else if (syncErr) t = '⚠️ ' + syncErr + (p ? ` · ${p} por subir` : '');
  else if (p) t = `⏳ ${p} cambio${p > 1 ? 's' : ''} por subir`;
  else t = lastSync ? '✓ Sincronizado ' + new Date(lastSync).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : '✓ Guardado';
  $('stLeft').textContent = t; $('uSync').textContent = t;
}
function setStatus(t) { $('stLeft').textContent = t; }
window.addEventListener('online', () => { updateSyncLabel(); sync(); loadBible(); });
window.addEventListener('offline', updateSyncLabel);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { sync(); checkVersion(); if (wakeWanted) requestWake(); } else { syncEditor(); persistNow(); } });
setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 60000);
window.addEventListener('pagehide', () => { syncEditor(); persistNow(); });

/* ---------- Biblia: se descarga una vez (con tu sesión) y queda guardada en el dispositivo ---------- */
let bibleLoading = false;
async function loadBible() {
  if (hasBible() || bibleLoading) return;
  const cached = await DB.get('bible').catch(() => null);
  if (cached && cached.length === 66) { B = cached; scheduleRefs(0); return; }
  if (!AUTH || !navigator.onLine) return;
  bibleLoading = true; $('stRight').textContent = '📖 Descargando la Biblia (solo la primera vez)…';
  try { const data = await api('bible', undefined, { timeout: 120000 }); if (Array.isArray(data) && data.length === 66) { B = data; await DB.set('bible', B); scheduleRefs(0); } }
  catch (e) { $('stRight').textContent = '⚠️ No se pudo descargar la Biblia: ' + e.message; }
  bibleLoading = false;
}

/* ---------- Avisar cuando subes una versión nueva al servidor ---------- */
let bootVersion = null;
async function checkVersion() {
  if (!navigator.onLine) return;
  try { const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); const v = (await r.json()).version;
    if (v !== APP_V) showBanner('Hay una versión nueva de JW Notas.', 'Actualizar', async () => { syncEditor(); await persistNow(); location.reload(); });
  } catch (e) {}
}
function showBanner(t, btn, fn) { $('bannerTx').textContent = t; $('bannerBtn').textContent = btn; $('bannerBtn').onclick = fn; $('banner').classList.add('show'); }

/* =====================================================================
   INICIO DE SESIÓN
   ===================================================================== */
function showLogin(msg) { $('login').classList.add('show'); $('lErr').style.display = msg ? 'block' : 'none'; $('lErr').textContent = msg || ''; setTimeout(() => $('lUser').focus(), 50); }
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('lBtn').disabled = true; $('lBtn').textContent = 'Entrando…'; $('lErr').style.display = 'none';
  try {
    const r = await api('login', { username: $('lUser').value.trim(), password: $('lPass').value, device: DEVICE });
    AUTH = { token: r.token, user: r.user }; await DB.set('auth', AUTH);
    if (S.uid !== r.user.id) { S = { folders: [], notes: [], lastRev: 0, uid: r.user.id }; curId = null; await persistNow(); }
    $('lPass').value = ''; $('login').classList.remove('show');
    renderUser(); renderAll(); await sync(); loadBible(); setTimeout(autoCheckUpdates, 1500);
    if (!S.notes.length && !S.folders.length) addWelcome();
    openNote(firstInView());
  } catch (err) { $('lErr').textContent = err.message; $('lErr').style.display = 'block'; }
  $('lBtn').disabled = false; $('lBtn').textContent = 'Entrar';
};
function sessionExpired() { if (!AUTH) return; AUTH.token = null; DB.set('auth', AUTH); showLogin('Tu sesión terminó. Vuelve a entrar (tus cambios guardados en este dispositivo no se pierden).'); if (AUTH.user) $('lUser').value = AUTH.user.username; AUTH = null; }
async function logout() {
  syncEditor(); await sync();
  const p = pendingCount();
  if (p && !(await askConfirm('Cerrar sesión', `Hay <b>${p}</b> cambio(s) que todavía no se suben al servidor (¿sin conexión?). Si cierras sesión ahora <b>se perderán</b>.`, 'Cerrar de todos modos'))) return;
  try { await api('logout', {}); } catch (e) {}
  AUTH = null; S = { folders: [], notes: [], lastRev: 0, uid: null }; curId = null;
  await DB.del('auth'); await DB.set('state', S); renderAll(); openNote(null); showLogin();
}
function addWelcome() {
  const f = { id: uid(), name: 'Discursos', parent: null, open: true, deleted: false, updated: Date.now(), rev: 0, dirty: true };
  S.folders.push(f);
  S.notes.push({ id: uid(), folder: f.id, title: 'Bienvenido a JW Notas', fav: true, locked: false, deleted: false, delAt: 0, purged: false, created: Date.now(), updated: Date.now(), rev: 0, dirty: true, html:
`<h2>Cómo usar esta app</h2><ol><li><b>Carpetas:</b> crea carpetas con ＋. Pasa el cursor (o mantén presionado) sobre una carpeta para crear subcarpetas, renombrarla o borrarla.</li>
<li><b>Formato:</b> selecciona texto y aparece un globito con colores, negritas, copiar y cortar. También puedes escribir al inicio de una línea:<ol style="list-style-type:lower-alpha"><li><b>#</b> o <b>##</b> + espacio → títulos</li><li><b>-</b> + espacio → viñetas · <b>1.</b> + espacio → numerada · <b>a)</b> + espacio → incisos</li><li><b>[]</b> + espacio → pendientes · <b>&gt;</b> + espacio → cita</li></ol></li>
<li><b>Modo discurso:</b> con el candado 🔓 de arriba la nota se bloquea, la letra se agranda, se esconde todo lo demás y la pantalla no se apaga.</li><li><b>Etiquetas:</b> escribe #ilustración o #pregunta en cualquier nota; aparecen en la barra lateral para encontrarlas rápido.</li><li><b>Cronómetro:</b> menú ⋯ → Mostrar cronómetro.</li></ol>
<h2>Textos bíblicos</h2><p>Escribe una cita como <span style="background-color: rgb(253, 230, 138);">Juan 3:16</span>, Sal. 37:29 o 1 Cor. 13:4-7. Pasa el cursor encima o tócala para leerla.</p>
<h2>Sin conexión</h2><ul class="checklist"><li data-checked="1">Todo se guarda en este dispositivo y se sube a tu servidor cuando hay internet.</li><li>Instala la app: en iPhone/iPad → Compartir → “Agregar a inicio”. En Android/Chrome → menú ⋮ → “Instalar app”.</li></ul>` });
  persist(); renderAll();
}

/* =====================================================================
   CARPETAS
   ===================================================================== */
const liveNotes = () => S.notes.filter(n => !n.deleted && !n.purged);
const liveFolders = () => S.folders.filter(f => !f.deleted);
const childFolders = pid => liveFolders().filter(f => (f.parent || null) === pid).sort((a, b) => a.name.localeCompare(b.name, 'es'));
function descendants(fid) { const out = [fid]; childFolders(fid).forEach(c => out.push(...descendants(c.id))); return out; }
function folderPath(fid) { const p = []; let f = liveFolders().find(x => x.id === fid); let guard = 0; while (f && guard++ < 30) { p.unshift(f.name); f = liveFolders().find(x => x.id === f.parent); } return p.join(' › '); }
const countIn = fid => { const ids = new Set(descendants(fid)); return liveNotes().filter(n => ids.has(n.folder)).length; };
function renderTree() {
  const t = $('tree'); t.innerHTML = '';
  const add = (pid, depth) => childFolders(pid).forEach(f => {
    const kids = childFolders(f.id).length;
    const d = document.createElement('div'); d.className = 'f' + (view.type === 'folder' && view.id === f.id ? ' on' : ''); d.style.paddingLeft = (8 + depth * 16) + 'px';
    d.innerHTML = `<span class="tw">${kids ? (f.open ? '▾' : '▸') : ''}</span><span class="nm">${f.open && kids ? '📂' : '📁'} ${esc(f.name)}</span><small>${countIn(f.id) || ''}</small>
      <span class="acts"><button data-a="sub" title="Nueva subcarpeta">＋</button><button data-a="ren" title="Renombrar">✎</button><button data-a="del" title="Borrar carpeta">🗑</button></span>`;
    d.onclick = e => { const a = e.target.dataset.a;
      if (a === 'sub') { e.stopPropagation(); newFolder(f.id); return; }
      if (a === 'ren') { e.stopPropagation(); renameFolder(f); return; }
      if (a === 'del') { e.stopPropagation(); deleteFolder(f); return; }
      if (e.target.classList.contains('tw') && kids) { f.open = !f.open; touchFolder(f); renderTree(); return; }
      setView({ type: 'folder', id: f.id }); };
    attachLongPress(d, () => folderMenu(f, d));
    d.oncontextmenu = e => { e.preventDefault(); folderMenu(f, d); };
    d.ondragover = e => { e.preventDefault(); d.classList.add('drop'); };
    d.ondragleave = () => d.classList.remove('drop');
    d.ondrop = e => { e.preventDefault(); d.classList.remove('drop'); const n = S.notes.find(x => x.id === e.dataTransfer.getData('text/note'));
      if (n) { n.folder = f.id; n.deleted = false; touchNote(n, false); renderAll(); toast(`Nota movida a “${f.name}”`); } };
    t.appendChild(makeSwipeRow(d, folderSwipeActions(f))); if (f.open) add(f.id, depth + 1);
  });
  add(null, 0);
  if (!liveFolders().length) t.innerHTML = '<div style="font-size:12px;color:var(--sidemute);padding:6px 10px">Sin carpetas. Crea una con ＋</div>';
  document.querySelectorAll('.side .f[data-view]').forEach(el => el.classList.toggle('on', view.type === el.dataset.view));
  $('cAll').textContent = liveNotes().length || ''; $('cFav').textContent = liveNotes().filter(n => n.fav).length || '';
  $('cTrash').textContent = S.notes.filter(n => n.deleted && !n.purged).length || '';
}
function folderMenu(f, el) {
  const r = el.getBoundingClientRect();
  showMenu([['＋ Nueva subcarpeta', () => newFolder(f.id)], ['✎ Renombrar', () => renameFolder(f)], ['🗑 Borrar carpeta', () => deleteFolder(f)]], r.left + 20, r.bottom);
}
async function newFolder(parent) {
  const name = await askText(parent ? `Nueva subcarpeta en “${folderPath(parent)}”` : 'Nueva carpeta', '', 'Nombre de la carpeta'); if (!name) return;
  const f = { id: uid(), name, parent: parent || null, open: true, deleted: false, updated: Date.now(), rev: 0, dirty: true }; S.folders.push(f);
  if (parent) { const p = S.folders.find(x => x.id === parent); if (p && !p.open) { p.open = true; touchFolder(p); } }
  persist(); setView({ type: 'folder', id: f.id });
}
async function renameFolder(f) { const name = await askText('Renombrar carpeta', f.name); if (!name) return; f.name = name; touchFolder(f); renderAll(); }
async function deleteFolder(f) {
  const ids = descendants(f.id), n = liveNotes().filter(x => ids.includes(x.folder)).length;
  if (!(await askConfirm('Borrar carpeta', `¿Borrar “${esc(f.name)}”${ids.length > 1 ? ' y sus subcarpetas' : ''}? ${n ? `Sus ${n} nota(s) se moverán a la Papelera (las puedes recuperar).` : ''}`, 'Borrar'))) return;
  S.notes.forEach(x => { if (ids.includes(x.folder)) { x.folder = null; if (!x.deleted) { x.deleted = true; x.delAt = Date.now(); } touchNote(x, false); } });
  S.folders.forEach(x => { if (ids.includes(x.id)) { x.deleted = true; touchFolder(x); } });
  if (view.type === 'folder' && ids.includes(view.id)) view = { type: 'all' };
  renderAll(); if (!cur() || cur().deleted) openNote(firstInView());
}

/* =====================================================================
   LISTA DE NOTAS
   ===================================================================== */
function textOf(html) { const d = document.createElement('div'); d.innerHTML = (html || '').replace(/<\/(p|li|h1|h2|h3|blockquote)>|<br\s*\/?>/gi, '$& '); return d.textContent.replace(/\s+/g, ' ').trim(); }
function fmtDate(t) { const d = new Date(t), now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Hoy, ' + d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
  if (new Date(now - 864e5).toDateString() === d.toDateString()) return 'Ayer';
  return d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); }
function notesForView() {
  let ns;
  if (view.type === 'trash') ns = S.notes.filter(n => n.deleted && !n.purged);
  else if (view.type === 'fav') ns = liveNotes().filter(n => n.fav);
  else if (view.type === 'recent') ns = liveNotes().sort((a, b) => b.updated - a.updated).slice(0, 25);
  else if (view.type === 'folder') { const ids = new Set(descendants(view.id)); ns = liveNotes().filter(n => ids.has(n.folder)); }
  else if (view.type === 'tag') ns = liveNotes().filter(n => tagsOf(n).some(t => t.k === view.k));
  else if (view.type === 'search') { const q = norm(view.q); ns = liveNotes().filter(n => norm(n.title + ' ' + textOf(n.html)).includes(q)); }
  else ns = liveNotes();
  return ns.sort((a, b) => b.updated - a.updated);
}
const firstInView = () => { const ns = notesForView(); return ns[0] ? ns[0].id : null; };
const viewTitle = () => ({ all: 'Todas las notas', fav: 'Favoritas', recent: 'Recientes', trash: 'Papelera', search: 'Búsqueda', tag: '#' + (view.name || '') }[view.type] || (liveFolders().find(f => f.id === view.id) || {}).name || 'Notas');
function renderList() {
  const ns = notesForView(); $('lTitle').textContent = viewTitle();
  $('lCount').textContent = (ns.length === 1 ? '1 nota' : ns.length + ' notas') + ' · ordenadas por fecha';
  if (view.type === 'trash' && ns.length) $('lCount').innerHTML = ns.length + ' nota(s) · <a href="#" id="emptyTrash" style="color:var(--acc)">Vaciar papelera</a>';
  const box = $('notes'); box.innerHTML = ''; renderChips();
  if (!ns.length) box.innerHTML = `<div class="empty">${view.type === 'trash' ? 'La papelera está vacía.' : view.type === 'search' ? 'No se encontró nada.' : 'No hay notas aquí todavía.<br>Usa “＋ Nueva nota”.'}</div>`;
  const q = view.type === 'search' ? view.q : '';
  const hl = s => { if (!q) return esc(s); const ns2 = norm(s), qq = norm(q); let o = '', i = 0, k; while ((k = ns2.indexOf(qq, i)) >= 0) { o += esc(s.slice(i, k)) + '<mark>' + esc(s.slice(k, k + qq.length)) + '</mark>'; i = k + qq.length; } return o + esc(s.slice(i)); };
  let lastGroup = null; const grouping = isMobile() && !['search', 'trash', 'recent'].includes(view.type);
  ns.forEach(n => {
    if (grouping) { const g = dateGroup(n.updated); if (g !== lastGroup) { lastGroup = g; const h = document.createElement('div'); h.className = 'lgroup'; h.textContent = g; box.appendChild(h); } }
    const d = document.createElement('div'); d.className = 'n' + (n.id === curId ? ' on' : ''); d.draggable = !isTouch();
    const txt = textOf(n.html); let snip = txt.slice(0, 140);
    if (q) { const i = norm(txt).indexOf(norm(q)); if (i > 40) snip = '…' + txt.slice(i - 30, i + 110); }
    const where = (view.type !== 'folder' && n.folder) ? esc(folderPath(n.folder)) : '';
    const tg = tagsOf(n).slice(0, 4).map(t => `<span class="chip">#${esc(t.name)}</span>`).join('');
    d.innerHTML = `<b>${n.locked ? '🎤 ' : ''}${n.fav ? '⭐ ' : ''}${hl(n.title || 'Sin título')}</b><p>${snip ? hl(snip) : 'Sin contenido'}</p>${tg ? '<div class="chips">' + tg + '</div>' : ''}<i><span>${fmtDate(n.updated)}${n.dirty ? ' · ⏳' : ''}</span><span>${where}</span></i>`;
    d.onclick = () => { openNote(n.id); if (isMobile()) goMobile('edit'); };
    d.ondragstart = e => e.dataTransfer.setData('text/note', n.id);
    const row = makeSwipeRow(d, noteSwipeActions(n)); attachLongPress(d, (x, y) => noteMenu(n, x, y));
    box.appendChild(row);
  });
  const et = $('emptyTrash'); if (et) et.onclick = async e => { e.preventDefault();
    if (await askConfirm('Vaciar papelera', 'Se borrarán <b>para siempre</b> todas las notas de la papelera, en todos tus dispositivos. Esto no se puede deshacer.', 'Vaciar')) {
      S.notes.forEach(n => { if (n.deleted && !n.purged) { n.purged = true; n.html = ''; n.title = ''; touchNote(n); } }); curId = null; renderAll(); openNote(null); } };
}
function setView(v) { syncEditor(); view = v; if (v.type !== 'search') $('q').value = ''; renderAll();
  if (!notesForView().find(n => n.id === curId)) openNote(firstInView()); if (isMobile()) goMobile('list'); }
document.querySelectorAll('.side .f[data-view]').forEach(el => el.onclick = () => setView({ type: el.dataset.view }));
let qTimer; $('q').oninput = e => { clearTimeout(qTimer); qTimer = setTimeout(() => { const q = e.target.value.trim(); syncEditor(); view = q ? { type: 'search', q } : { type: 'all' }; renderAll(); }, 180); };
$('q').onkeydown = e => { if (e.key === 'Enter' && isMobile()) goMobile('list'); };
function renderAll() { renderTree(); renderTags(); renderList(); }

/* =====================================================================
   EDITOR
   ===================================================================== */
const ed = $('editor');
document.execCommand('defaultParagraphSeparator', false, 'p');
const cur = () => S.notes.find(n => n.id === curId);
function syncEditor() { const n = cur(); if (!n || n.deleted || n.locked || !n.dirty) return; if (n.html !== ed.innerHTML) n.html = ed.innerHTML; }
function openNote(id) {
  syncEditor(); curId = id; const n = cur(); hidePop(); hideBub();
  if (!n) { $('doc').style.display = 'none'; $('noedit').style.display = 'grid'; $('noedit').innerHTML = 'Selecciona una nota o crea una nueva.'; $('bar').style.visibility = 'hidden'; document.body.classList.remove('locked'); setWake(false); renderList(); return; }
  $('doc').style.display = ''; $('noedit').style.display = 'none'; $('bar').style.visibility = '';
  $('title').value = n.title; ed.innerHTML = n.html || '<p><br></p>';
  $('crumb').textContent = n.deleted ? '🗑 En la papelera — restáurala desde ⋯ para editarla' : (n.folder ? folderPath(n.folder) : 'Sin carpeta');
  applyLock(); renderMeta(); renderList(); scheduleRefs(0); $('scroll').scrollTop = 0; requestAnimationFrame(fitTitle);
}
function applyLock() {
  const n = cur(); if (!n) return; const ro = !!(n.deleted || n.locked);
  const ce = ro ? 'false' : 'true'; if (ed.contentEditable !== ce) ed.contentEditable = ce; if ($('title').readOnly !== ro) $('title').readOnly = ro;
  document.body.classList.toggle('locked', !!n.locked && !n.deleted);
  $('btnLock').textContent = n.locked ? '🔒' : '🔓'; $('btnLock').classList.toggle('on', !!n.locked);
  $('btnLock').title = n.locked ? 'Salir del modo discurso' : 'Modo discurso (bloquea la nota)';
  const speech = !!n.locked && !n.deleted, was = document.body.classList.contains('speech');
  document.body.classList.toggle('speech', speech);
  if (speech && !was && !isMobile()) document.body.classList.add('focus'); else if (!speech && was) document.body.classList.remove('focus');
  applySettings(); requestAnimationFrame(fitTitle);
  updateWake();
}
function renderMeta() { const n = cur(); if (!n) return; const words = (ed.textContent.match(/\S+/g) || []).length;
  $('meta').textContent = `Editado ${fmtDate(n.updated).replace(/^Hoy, /, 'hoy ')} · ${words} palabra${words === 1 ? '' : 's'}`; $('favMark').textContent = n.fav ? '⭐' : ''; }
function newNote() {
  syncEditor();
  const n = { id: uid(), folder: view.type === 'folder' ? view.id : null, title: '', html: '<p><br></p>', fav: view.type === 'fav', locked: false, deleted: false, delAt: 0, purged: false, created: Date.now(), updated: Date.now(), rev: 0, dirty: true };
  S.notes.push(n); if (view.type === 'trash' || view.type === 'search') view = { type: 'all' };
  persist(); renderTree(); openNote(n.id); if (isMobile()) goMobile('edit'); $('title').focus();
}
$('btnNew').onclick = newNote; $('mNew').onclick = newNote;

// Título: puede ocupar varios renglones, pero sigue siendo el título
function fitTitle() { const t = $('title'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
$('title').oninput = () => { const t = $('title'); if (/\n/.test(t.value)) t.value = t.value.replace(/\s*\n+\s*/g, ' ');
  fitTitle(); const n = cur(); if (!n) return; n.title = t.value; touchNote(n); renderListSoon(); };
$('title').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(true); sel().removeAllRanges(); sel().addRange(r); } };
window.addEventListener('resize', () => requestAnimationFrame(fitTitle));
window.addEventListener('beforeprint', () => { hidePop(); hideBub(); hideSug(); $('pTitle').textContent = $('title').value; });
let listTimer; function renderListSoon() { clearTimeout(listTimer); listTimer = setTimeout(() => { renderList(); renderTree(); renderTags(); }, 700); }

function tidy() {
  // Evita párrafos con bloques adentro (p>ol, p>p) que a veces deja el navegador
  const bad = [...ed.querySelectorAll('p')].filter(p => p.querySelector(':scope>ol,:scope>ul,:scope>p,:scope>h1,:scope>h2,:scope>h3,:scope>blockquote'));
  if (bad.length) { const s = sel(); const a = s.anchorNode, ao = s.anchorOffset;
    bad.reverse().forEach(p => { const par = p.parentNode; let run = null;
      [...p.childNodes].forEach(c => { if (c.nodeType === 1 && /^(OL|UL|P|H1|H2|H3|BLOCKQUOTE)$/.test(c.nodeName)) { run = null; par.insertBefore(c, p); }
        else { if (c.nodeType === 3 && !c.textContent.trim() && !run) return; if (!run) { run = document.createElement('p'); par.insertBefore(run, p); } run.appendChild(c); } });
      p.remove(); });
    if (a && ed.contains(a)) { try { s.collapse(a, ao); } catch (e) {} } }
  // Siempre debe haber un renglón normal después de una cita al final, para poder salir de ella
  const last = ed.lastElementChild;
  if (last && last.nodeName === 'BLOCKQUOTE') { const p = document.createElement('p'); p.appendChild(document.createElement('br')); ed.appendChild(p); }
}
ed.addEventListener('input', () => { const n = cur(); if (!n || n.locked) return; tidy(); n.html = ed.innerHTML; touchNote(n); renderMeta(); renderListSoon(); scheduleRefs(); });

/* ---------- Barra de herramientas ---------- */
const sel = () => window.getSelection();
function closest(node, tag) { while (node && node !== ed) { if (node.nodeName === tag) return node; node = node.parentNode; } return null; }
function blockOf(node) { while (node && node.parentNode !== ed) node = node.parentNode; return node && node !== ed ? node : null; }
function curBlock() { const s = sel(); if (!s.rangeCount) return null; let b = s.anchorNode; while (b && b !== ed && !/^(P|DIV|H1|H2|H3)$/.test(b.nodeName)) b = b.parentNode; return b && b !== ed ? b : null; }
function makeList(tag, cls, style) {
  const s = sel(); if (!s.rangeCount || closest(s.anchorNode, 'LI')) return false;
  const blk = curBlock(); if (!blk) return false;
  const a = s.anchorNode, ao = s.anchorOffset;
  const list = document.createElement(tag); if (cls) list.className = cls; if (style) list.style.listStyleType = style;
  const li = document.createElement('li'); while (blk.firstChild) li.appendChild(blk.firstChild); if (!li.textContent && !li.querySelector('br')) li.appendChild(document.createElement('br'));
  list.appendChild(li); blk.replaceWith(list);
  try { if (li.contains(a)) s.collapse(a, ao); else s.collapse(li, 0); } catch (e) { s.collapse(li, 0); }
  ed.dispatchEvent(new Event('input')); return true;
}
function exec(cmd, val = null) { if (ed.contentEditable !== 'true') return; ed.focus(); restoreSel(); document.execCommand(cmd, false, val); ed.dispatchEvent(new Event('input')); updateToolbar(); }
document.querySelectorAll('.bar [data-cmd]').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => {
  const c = b.dataset.cmd; if (c === 'insertUnorderedList' || c === 'insertOrderedList') { ed.focus(); restoreSel(); if (sel().isCollapsed && makeList(c === 'insertOrderedList' ? 'OL' : 'UL')) { updateToolbar(); return; } }
  exec(c); }; });
function highlight(i) { // i = índice de color, o -1 para quitar
  if (i < 0) { exec('hiliteColor', 'transparent'); return; }
  SET.hl = i; saveSettings(); $('hlSw').style.background = `var(${HL[i][2]})`;
  exec('styleWithCSS', true); document.execCommand('hiliteColor', false, HL[i][1]); ed.dispatchEvent(new Event('input'));
}
$('btnHl').onmousedown = e => e.preventDefault();
$('btnHl').onclick = () => { const r = $('btnHl').getBoundingClientRect();
  menu.innerHTML = '<div class="hlmenu">' + HL.map((h, i) => `<button class="dot" data-i="${i}" title="${h[0]}" style="background:var(${h[2]})"></button>`).join('') + '<button class="btn" data-i="-1" title="Quitar color">✕</button></div>';
  menu.style.display = 'block'; menu.style.top = (r.bottom + 4) + 'px'; menu.style.left = Math.min(r.left, innerWidth - menu.offsetWidth - 8) + 'px';
  menu.querySelectorAll('[data-i]').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => { hideMenu(); highlight(+b.dataset.i); }; }); };
$('blockSel').onchange = e => { const v = e.target.value; exec('formatBlock', v === 'blockquote' ? '<blockquote>' : '<' + v + '>'); };
$('olType').onchange = e => { const v = e.target.value; e.target.value = ''; if (!v) return; ed.focus(); restoreSel();
  let ol = closest(sel().anchorNode, 'OL'); if (!ol) { if (!makeList('OL', null, v)) document.execCommand('insertOrderedList'); ol = closest(sel().anchorNode, 'OL'); }
  if (ol) { ol.style.listStyleType = v; ed.dispatchEvent(new Event('input')); } };
$('btnCheck').onmousedown = e => e.preventDefault();
$('btnCheck').onclick = () => { ed.focus(); restoreSel(); let ul = closest(sel().anchorNode, 'UL');
  if (ul && ul.classList.contains('checklist')) ul.classList.remove('checklist');
  else if (!ul && sel().isCollapsed && makeList('UL', 'checklist')) return;
  else { if (!ul || closest(sel().anchorNode, 'OL')) document.execCommand('insertUnorderedList'); ul = closest(sel().anchorNode, 'UL'); if (ul) ul.classList.add('checklist'); }
  ed.dispatchEvent(new Event('input')); };
let savedRange = null;
document.addEventListener('selectionchange', () => { const s = sel(); if (s.rangeCount && ed.contains(s.anchorNode)) { savedRange = s.getRangeAt(0).cloneRange(); updateToolbar(); } scheduleBub(); });
function restoreSel() { const s = sel(); if (savedRange && !(s.rangeCount && ed.contains(s.anchorNode))) { s.removeAllRanges(); s.addRange(savedRange); } }
function updateToolbar() {
  ['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].forEach(c => {
    const b = document.querySelector(`.bar [data-cmd="${c}"]`); try { b.classList.toggle('on', document.queryCommandState(c)); } catch (e) {} });
  const s = sel(); if (!s.rangeCount) return; let n = s.anchorNode, tag = 'p';
  while (n && n !== ed) { if (/^(H1|H2|H3|BLOCKQUOTE)$/.test(n.nodeName)) { tag = n.nodeName.toLowerCase(); break; } n = n.parentNode; }
  $('blockSel').value = tag;
  const ul = closest(s.anchorNode, 'UL'); $('btnCheck').classList.toggle('on', !!(ul && ul.classList.contains('checklist')));
}
// Casillas de pendientes
ed.addEventListener('mousedown', e => { const li = e.target.closest && e.target.closest('ul.checklist>li'); if (!li || ed.contentEditable !== 'true') return;
  const r = li.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(li).fontSize);
  if (e.clientX - r.left < fs * 1.4 && e.clientY - r.top < fs * 1.8) { e.preventDefault(); li.dataset.checked = li.dataset.checked === '1' ? '0' : '1'; ed.dispatchEvent(new Event('input')); } });
const firstText = el => document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode();
// Teclado: Tab, atajos al inicio del renglón, salir de una cita
ed.addEventListener('keydown', e => {
  if (ed.contentEditable !== 'true') return;
  if (e.key === 'Tab') { e.preventDefault(); if (closest(sel().anchorNode, 'LI')) exec(e.shiftKey ? 'outdent' : 'indent'); else document.execCommand('insertText', false, '    '); return; }
  if (e.key === 'Enter' && !e.shiftKey) {
    const bq = closest(sel().anchorNode, 'BLOCKQUOTE');
    if (bq && !closest(sel().anchorNode, 'LI')) {
      let line = sel().anchorNode; while (line && line.parentNode !== bq && line !== bq) line = line.parentNode;
      const lineEmpty = line && line !== bq ? !line.textContent.trim() : !bq.textContent.trim();
      const atEnd = (() => { const r = sel().getRangeAt(0).cloneRange(); r.setEndAfter(bq.lastChild || bq); return !r.toString().trim(); })();
      if (lineEmpty || (atEnd && e.key === 'Enter' && lastEnterInBq === bq && Date.now() - lastEnterT < 800)) {
        e.preventDefault();
        if (line && line !== bq && line.nodeType === 1 && bq.children.length > 1) line.remove();
        else if (lineEmpty && line === bq) { const p = document.createElement('p'); p.innerHTML = '<br>'; bq.replaceWith(p); sel().collapse(p, 0); ed.dispatchEvent(new Event('input')); return; }
        // quita un salto vacío al final si quedó
        const lc = bq.lastChild; if (lc && lc.nodeName === 'BR') lc.remove();
        let p = bq.nextElementSibling;
        if (!p || p.nodeName !== 'P' || p.textContent.trim()) { p = document.createElement('p'); p.innerHTML = '<br>'; bq.after(p); }
        sel().collapse(p, 0); lastEnterInBq = null; ed.dispatchEvent(new Event('input')); return;
      }
      lastEnterInBq = bq; lastEnterT = Date.now();
    }
  }
  if (e.key === ' ' && !e.ctrlKey) {
    const s = sel(); if (!s.isCollapsed) return; const node = s.anchorNode; if (node.nodeType !== 3) return;
    let blk = node.parentNode; while (blk && blk !== ed && !/^(P|DIV|H1|H2|H3|BLOCKQUOTE)$/.test(blk.nodeName)) blk = blk.parentNode;
    if (!blk || closest(node, 'LI') || node !== firstText(blk)) return;
    const before = node.textContent.slice(0, s.anchorOffset);
    const map = { '#': ['formatBlock', '<h1>'], '##': ['formatBlock', '<h2>'], '###': ['formatBlock', '<h3>'], '>': ['formatBlock', '<blockquote>'],
      '-': ['ul'], '*': ['ul'], '1.': ['ol'], '1)': ['ol'], 'a)': ['ol', 'lower-alpha'], 'a.': ['ol', 'lower-alpha'], '[]': ['check'] };
    const m = map[before]; if (!m) return; e.preventDefault();
    const r = document.createRange(); r.setStart(node, 0); r.setEnd(node, s.anchorOffset); s.removeAllRanges(); s.addRange(r); document.execCommand('delete');
    if (m[0] === 'check') makeList('UL', 'checklist'); else if (m[0] === 'ul') makeList('UL'); else if (m[0] === 'ol') makeList('OL', null, m[1]);
    else document.execCommand(m[0], false, m[1]);
    ed.dispatchEvent(new Event('input'));
  }
});
let lastEnterInBq = null, lastEnterT = 0;
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); syncEditor(); persistNow(); sync(); toast('Guardado'); }
  if (e.key === 'Escape') { hidePop(); hideBub(); closeModal(); hideMenu(); closeTagFly(); }
});

/* ---------- Limpieza de HTML (al pegar y al recibir notas) ---------- */
const ALLOWED = { P: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, H1: 1, H2: 1, H3: 1, UL: 1, OL: 1, LI: 1, BLOCKQUOTE: 1, SUP: 1, SUB: 1, SPAN: 1 };
const COLOR_OK = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|transparent)$/i;
function clean(node, keepColors) {
  const out = document.createDocumentFragment();
  node.childNodes.forEach(c => {
    if (c.nodeType === 3) { out.appendChild(document.createTextNode(c.textContent)); return; }
    if (c.nodeType !== 1) return;
    const t = c.nodeName; if (/^(IMG|SCRIPT|STYLE|IFRAME|OBJECT|EMBED|SVG|VIDEO|AUDIO|CANVAS|META|LINK|TITLE|HEAD|FORM|INPUT|BUTTON|TEXTAREA|SELECT)$/.test(t)) return;
    const tag = ALLOWED[t] ? t : /^H[4-6]$/.test(t) ? 'H3' : /^(DIV|TR|SECTION|ARTICLE)$/.test(t) ? 'P' : t === 'MARK' ? 'SPAN' : null;
    const kids = clean(c, keepColors);
    if (!tag) { out.appendChild(kids); return; }
    const el = document.createElement(tag);
    if (tag === 'OL' && /^[a-z-]+$/.test(c.style.listStyleType || '')) el.style.listStyleType = c.style.listStyleType;
    if (tag === 'UL' && c.classList.contains('checklist')) el.className = 'checklist';
    if (tag === 'LI' && /^[01]$/.test(c.dataset.checked || '')) el.dataset.checked = c.dataset.checked;
    if (tag === 'SPAN') { const bg = c.style.backgroundColor; if (keepColors && bg && COLOR_OK.test(bg)) el.style.backgroundColor = bg; else if (t === 'MARK') el.style.backgroundColor = HL[0][1]; else { out.appendChild(kids); return; } }
    el.appendChild(kids); out.appendChild(el);
  });
  return out;
}
function sanitizeHTML(html) { const doc = new DOMParser().parseFromString('<body>' + (html || '') + '</body>', 'text/html'); const d = document.createElement('div'); d.appendChild(clean(doc.body, true)); return d.innerHTML; }
ed.addEventListener('paste', e => {
  e.preventDefault(); if (ed.contentEditable !== 'true') return;
  const html = e.clipboardData.getData('text/html'), txt = e.clipboardData.getData('text/plain');
  if (html) { const doc = new DOMParser().parseFromString(html, 'text/html'); const d = document.createElement('div'); d.appendChild(clean(doc.body, false)); document.execCommand('insertHTML', false, d.innerHTML); }
  else if (txt && looksLikeMarkdown(txt)) document.execCommand('insertHTML', false, sanitizeHTML(mdToHTML(txt)));
  else if (txt) document.execCommand('insertText', false, txt);
});
ed.addEventListener('drop', e => { if (e.dataTransfer.files && e.dataTransfer.files.length) { e.preventDefault(); const f = [...e.dataTransfer.files];
  if (f.some(x => /\.(md|markdown|txt|json)$/i.test(x.name))) importFiles(f); else toast('Esta app guarda solo texto (sin imágenes)'); } });
document.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
document.addEventListener('drop', e => { if (e.target.closest && e.target.closest('#editor')) return; if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); importFiles(e.dataTransfer.files); } });

/* ---------- Globito al seleccionar texto ---------- */
const bub = $('bub');
bub.innerHTML = HL.map((h, i) => `<button class="dot" data-hl="${i}" title="${h[0]}" style="background:var(${h[2]})"></button>`).join('') +
  `<button class="t" data-hl="-1" title="Quitar color">✕</button><span class="s"></span><button class="t" data-c="bold"><b>B</b></button><button class="t" data-c="italic"><i>I</i></button><button class="t" data-c="underline"><u>U</u></button><span class="s"></span><button class="t" data-c="copy">Copiar</button><button class="t" data-c="cut">Cortar</button>`;
bub.addEventListener('mousedown', e => e.preventDefault());
bub.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.hl !== undefined) { highlight(+b.dataset.hl); collapseSel(); return; }
  const c = b.dataset.c;
  if (c === 'copy' || c === 'cut') {
    const text = sel().toString(); let ok = false;
    try { ok = document.execCommand(c); } catch (err) {}
    if (!ok && navigator.clipboard) { try { await navigator.clipboard.writeText(text); ok = true; if (c === 'cut') document.execCommand('delete'); } catch (err) {} }
    if (c === 'cut') ed.dispatchEvent(new Event('input'));
    toast(ok ? (c === 'copy' ? 'Copiado' : 'Cortado') : 'No se pudo usar el portapapeles'); hideBub(); return;
  }
  exec(c); placeBub();
});
function collapseSel() { const s = sel(); if (s.rangeCount) s.collapseToEnd(); hideBub(); }
let bubT; function scheduleBub() { clearTimeout(bubT); bubT = setTimeout(placeBub, 180); }
function placeBub() {
  const s = sel();
  if (!s.rangeCount || s.isCollapsed || !ed.contains(s.anchorNode) || ed.contentEditable !== 'true' || !s.toString().trim()) { hideBub(); return; }
  const r = s.getRangeAt(0).getBoundingClientRect(); if (!r.width && !r.height) { hideBub(); return; }
  bub.classList.add('show'); const bw = bub.offsetWidth, bh = bub.offsetHeight;
  const touch = matchMedia('(pointer: coarse)').matches; // en celular va abajo para no tapar el menú del sistema
  let top = touch ? r.bottom + 14 : r.top - bh - 10; if (top < 8) top = r.bottom + 10; if (top + bh > innerHeight - 8) top = Math.max(8, r.top - bh - 10);
  bub.style.top = top + 'px'; bub.style.left = Math.max(8, Math.min(r.left + r.width / 2 - bw / 2, innerWidth - bw - 8)) + 'px';
}
function hideBub() { bub.classList.remove('show'); }

/* ---------- Ajustes de vista ---------- */
function applySettings() { document.body.classList.toggle('dark', !!SET.dark); paintTopBar(); $('doc').style.setProperty('--z', document.body.classList.contains('speech') ? (SET.dz || 1.35) : (SET.zoom || 1)); $('hlSw').style.background = `var(${HL[SET.hl || 0][2]})`; }
function zoomBy(d) { const k = document.body.classList.contains('speech') ? 'dz' : 'zoom', def = k === 'dz' ? 1.35 : 1;
  SET[k] = Math.max(0.8, Math.min(2.6, +((SET[k] || def) + d).toFixed(2))); applySettings(); saveSettings(); }
$('zIn').onclick = () => zoomBy(0.1); $('zOut').onclick = () => zoomBy(-0.1);
$('btnPanels').onclick = () => document.body.classList.toggle('focus');
$('btnTheme').onclick = () => { SET.dark = !SET.dark; applySettings(); saveSettings(); };
$('btnFocus').onclick = () => document.body.classList.toggle('focus');

/* ---------- Bloquear nota ---------- */
function toggleLock() { const n = cur(); if (!n || n.deleted) return; syncEditor(); n.locked = !n.locked; touchNote(n, false); applyLock(); hideBub(); renderList();
  toast(n.locked ? '🎤 Modo discurso: nota bloqueada' : 'Saliste del modo discurso'); }
$('btnLock').onclick = toggleLock; $('btnUnlock').onclick = toggleLock;
// Mantener la pantalla encendida con la nota bloqueada (útil al dar un discurso)
let wakeLock = null, wakeWanted = false;
async function requestWake() { try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) {} }
function setWake(on) { wakeWanted = on; if (on) requestWake(); else if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } }

/* ---------- Etiquetas (#ilustración, #pregunta…) ---------- */
const TAG_RX = /(^|[^\p{L}\p{N}_&#/])#(\p{L}[\p{L}\p{N}_-]{0,40})/gu;
const tagKey = t => norm(t);
const tagCache = new Map();
function tagsOf(n) { const src = (n.title || '') + ' ' + (n.html || ''); const c = tagCache.get(n.id);
  if (c && c.src === src) return c.tags;
  const txt = (n.title || '') + ' ' + textOf(n.html); const m = new Map(); let r; TAG_RX.lastIndex = 0;
  while ((r = TAG_RX.exec(txt))) { const k = tagKey(r[2]); if (!m.has(k)) m.set(k, r[2]); }
  const tags = [...m.entries()].map(([k, name]) => ({ k, name })); tagCache.set(n.id, { src, tags }); return tags; }
function tagIndex() { const idx = new Map();
  liveNotes().forEach(n => tagsOf(n).forEach(t => { const e = idx.get(t.k); if (e) e.count++; else idx.set(t.k, { k: t.k, name: t.name, count: 1 }); }));
  return [...idx.values()].sort((a, b) => a.name.localeCompare(b.name, 'es')); }
function renderTags() {
  const list = tagIndex(), row = $('tagRow');
  row.style.display = list.length ? '' : 'none';
  row.classList.toggle('on', view.type === 'tag');
  $('tagRowName').textContent = view.type === 'tag' ? 'Etiquetas · #' + view.name : 'Etiquetas';
  $('cTags').textContent = list.length || '';
  if (tagFly.classList.contains('show')) fillTagFly();
  const tc = $('tagChips'); $('tagChipsSec').classList.toggle('none', !list.length);
  tc.innerHTML = list.map(t => `<button class="tag${view.type === 'tag' && view.k === t.k ? ' on' : ''}" data-k="${esc(t.k)}">#${esc(t.name)} <small>${t.count}</small></button>`).join('');
  tc.querySelectorAll('.tag').forEach(b => b.onclick = () => { const t = list.find(x => x.k === b.dataset.k); setView({ type: 'tag', k: t.k, name: t.name }); });
}
// Panel flotante de etiquetas (a la derecha del menú; en celular, encima)
const tagFly = $('tagFly'); let tagFlyT = null, tagFlyQ = '';
function fillTagFly() {
  const list = tagIndex(), q = norm(tagFlyQ);
  const shown = q ? list.filter(t => t.k.includes(q)) : list;
  $('tagFlyList').innerHTML = shown.length ? shown.map(t => `<button class="tf-i${view.type === 'tag' && view.k === t.k ? ' on' : ''}" data-k="${esc(t.k)}"><span>#${esc(t.name)}</span><small>${t.count}</small></button>`).join('')
    : '<div class="tf-empty">No hay etiquetas con ese nombre</div>';
  $('tagFlyList').querySelectorAll('.tf-i').forEach(b => b.onclick = () => { const t = list.find(x => x.k === b.dataset.k); closeTagFly(); setView({ type: 'tag', k: t.k, name: t.name }); });
  $('tagFlyClear').style.display = view.type === 'tag' ? '' : 'none';
}
function openTagFly() {
  clearTimeout(tagFlyT); if (tagFly.classList.contains('show')) return;
  tagFlyQ = ''; $('tagFlyQ').value = ''; $('tagFlyQ').style.display = tagIndex().length > 8 ? '' : 'none';
  fillTagFly(); tagFly.classList.add('show');
  if (isMobile()) { tagFly.style.left = ''; tagFly.style.top = ''; return; }
  const r = $('tagRow').getBoundingClientRect(), side = document.querySelector('.side').getBoundingClientRect();
  tagFly.style.left = (side.right + 6) + 'px';
  const h = tagFly.offsetHeight; tagFly.style.top = Math.max(8, Math.min(r.top - 8, innerHeight - h - 8)) + 'px';
}
function closeTagFly() { clearTimeout(tagFlyT); tagFly.classList.remove('show'); }
function closeTagFlySoon() { clearTimeout(tagFlyT); tagFlyT = setTimeout(() => { if (document.activeElement !== $('tagFlyQ')) closeTagFly(); }, 350); }
$('tagRow').addEventListener('mouseenter', () => { if (!isMobile() && matchMedia('(hover: hover)').matches) openTagFly(); });
$('tagRow').addEventListener('mouseleave', () => { if (!isMobile()) closeTagFlySoon(); });
$('tagRow').addEventListener('click', () => { if (tagFly.classList.contains('show') && isMobile()) closeTagFly(); else openTagFly(); });
tagFly.addEventListener('mouseenter', () => clearTimeout(tagFlyT));
tagFly.addEventListener('mouseleave', () => { if (!isMobile()) closeTagFlySoon(); });
$('tagFlyQ').addEventListener('input', e => { tagFlyQ = e.target.value; fillTagFly(); });
$('tagFlyQ').addEventListener('blur', () => { if (!isMobile()) closeTagFlySoon(); });
$('tagFlyClose').onclick = closeTagFly;
$('tagFlyClear').onclick = () => { closeTagFly(); setView({ type: 'all' }); };
document.addEventListener('mousedown', e => { if (tagFly.classList.contains('show') && !tagFly.contains(e.target) && !$('tagRow').contains(e.target)) closeTagFly(); });
document.addEventListener('touchstart', e => { if (tagFly.classList.contains('show') && !tagFly.contains(e.target) && !$('tagRow').contains(e.target)) closeTagFly(); }, { passive: true });

// Sugerencias al escribir #
const sug = $('tagSug'); let sugItems = [], sugI = 0, sugCtx = null, sugMoved = false;
function tagTyping() {
  const s = sel(); if (!s.rangeCount || !s.isCollapsed || ed.contentEditable !== 'true') return hideSug();
  const node = s.anchorNode; if (!node || node.nodeType !== 3) return hideSug();
  const before = node.textContent.slice(0, s.anchorOffset); const m = before.match(/(^|[^\p{L}\p{N}_&#/])#([\p{L}\p{N}_-]{0,40})$/u);
  if (!m) return hideSug();
  const q = tagKey(m[2]);
  sugItems = tagIndex().filter(t => t.k.startsWith(q) && t.k !== q).slice(0, 7);
  if (!sugItems.length) return hideSug();
  if (!sugCtx) sugMoved = false; sugCtx = { node, end: s.anchorOffset, start: s.anchorOffset - m[2].length }; sugI = sugMoved ? Math.min(sugI, sugItems.length - 1) : 0;
  sug.innerHTML = sugItems.map((t, i) => `<button data-i="${i}" class="${i === sugI ? 'on' : ''}">#${esc(t.name)} <small>${t.count}</small></button>`).join('');
  const r = s.getRangeAt(0).getBoundingClientRect(); sug.style.display = 'block';
  sug.style.left = Math.max(8, Math.min(r.left, innerWidth - sug.offsetWidth - 8)) + 'px';
  sug.style.top = (r.bottom + sug.offsetHeight + 8 > innerHeight ? r.top - sug.offsetHeight - 6 : r.bottom + 6) + 'px';
}
function hideSug() { sug.style.display = 'none'; sugCtx = null; }
function pickSug(i) { const t = sugItems[i]; if (!t || !sugCtx) return; const s = sel(), r = document.createRange();
  r.setStart(sugCtx.node, sugCtx.start); r.setEnd(sugCtx.node, sugCtx.end); s.removeAllRanges(); s.addRange(r);
  document.execCommand('insertText', false, t.name + ' '); hideSug(); }
sug.addEventListener('mousedown', e => { e.preventDefault(); const b = e.target.closest('button'); if (b) pickSug(+b.dataset.i); });
ed.addEventListener('keydown', e => { if (sug.style.display !== 'block') return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugMoved = true; sugI = (sugI + (e.key === 'ArrowDown' ? 1 : -1) + sugItems.length) % sugItems.length;
    sug.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === sugI)); }
  else if (e.key === 'Tab' || (e.key === 'Enter' && sugMoved)) { e.preventDefault(); e.stopImmediatePropagation(); pickSug(sugI); }
  else if (e.key === 'Enter') hideSug();
  else if (e.key === 'Escape') hideSug(); }, true);
ed.addEventListener('input', () => setTimeout(tagTyping, 0));
ed.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== ed) hideSug(); }, 150));
$('btnTag').onmousedown = e => e.preventDefault();
$('btnTag').onclick = () => { if (ed.contentEditable !== 'true') return; ed.focus(); restoreSel(); const s = sel();
  const prev = s.rangeCount && s.anchorNode.nodeType === 3 ? s.anchorNode.textContent.slice(0, s.anchorOffset) : '';
  document.execCommand('insertText', false, (prev && !/\s$/.test(prev) ? ' ' : '') + '#'); ed.dispatchEvent(new Event('input')); };
// Tocar una etiqueta en la nota: ver las demás notas con esa etiqueta
let tagHits = [];
function tagAt(x, y) { for (const h of tagHits) for (const rc of h.range.getClientRects()) if (x >= rc.left - 1 && x <= rc.right + 1 && y >= rc.top - 2 && y <= rc.bottom + 2) return h; return null; }
function tagMenu(h, x, y) { const ns = liveNotes().filter(n => n.id !== curId && tagsOf(n).some(t => t.k === h.k)).sort((a, b) => b.updated - a.updated);
  const items = [[`# Ver todas las notas con #${esc(h.name)} (${ns.length + 1})`, () => setView({ type: 'tag', k: h.k, name: h.name })]];
  if (ns.length) items.push('-', ...ns.slice(0, 8).map(n => ['📄 ' + esc(n.title || 'Sin título'), () => { openNote(n.id); if (isMobile()) goMobile('edit'); }]));
  showMenu(items, x, y); }
ed.addEventListener('click', e => { if (!sel().isCollapsed) return; const h = tagAt(e.clientX, e.clientY);
  if (h) { const r = h.range.getBoundingClientRect(); tagMenu(h, r.left, r.bottom); } });
ed.addEventListener('mousemove', e => { if (tagAt(e.clientX, e.clientY)) ed.style.cursor = 'pointer'; });

/* ---------- Cronómetro / cuenta regresiva ---------- */
const TM = () => (SET.timer = SET.timer || { on: false, mode: 'up', dur: 600, acc: 0, start: null });
const tElapsed = () => { const t = TM(); return t.acc + (t.start ? Date.now() - t.start : 0); };
function tFmt(ms) { const s = Math.floor(Math.abs(ms) / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(ss).padStart(2, '0'); }
let tTick = null, tBuzzed = false;
function renderTimer() {
  const t = TM(), el = $('timer');
  el.style.display = t.on ? '' : 'none';
  if (!t.on) { clearInterval(tTick); tTick = null; return; }
  const e = tElapsed(); let txt, cls = '';
  if (t.mode === 'down') { const rem = t.dur * 1000 - e;
    if (rem >= 0) { txt = tFmt(rem + 999); if (rem <= 60000) cls = 'warn'; tBuzzed = false; }
    else { txt = '+' + tFmt(-rem); cls = 'over'; if (!tBuzzed && t.start) { tBuzzed = true; try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (x) {} toast('⏰ Se terminó el tiempo', 3000); } } }
  else txt = tFmt(e);
  $('tTime').textContent = txt; $('tPlay').innerHTML = t.start ? '<svg width="12" height="12" viewBox="0 0 12 12"><rect x="2" y="1.5" width="3" height="9" rx="1" fill="currentColor"/><rect x="7" y="1.5" width="3" height="9" rx="1" fill="currentColor"/></svg>' : '<svg width="12" height="12" viewBox="0 0 12 12"><path d="M3 1.5v9l7.5-4.5z" fill="currentColor"/></svg>';
  el.className = 'timer ' + cls + (t.start ? ' run' : '') + (t.mode === 'down' ? ' down' : '');
  el.title = t.mode === 'down' ? `Cuenta regresiva de ${Math.round(t.dur / 60)} min` : 'Cronómetro';
  if (t.start && !tTick) tTick = setInterval(renderTimer, 250);
  if (!t.start && tTick) { clearInterval(tTick); tTick = null; }
}
function tToggle() { const t = TM(); if (t.start) { t.acc += Date.now() - t.start; t.start = null; } else t.start = Date.now(); saveSettings(); renderTimer(); updateWake(); }
function tReset() { const t = TM(); t.acc = 0; t.start = null; tBuzzed = false; saveSettings(); renderTimer(); updateWake(); }
function tShow(on) { const t = TM(); t.on = on; if (!on) { t.start = null; t.acc = 0; } saveSettings(); renderTimer(); updateWake(); if (on) toast('Toca ▶ para iniciar. Toca el tiempo para ver las opciones.', 3200); }
async function tCountdown() { const t = TM();
  const v = await askText('Cuenta regresiva: ¿cuántos minutos?', String(Math.round(t.dur / 60) || 10), 'Por ejemplo 10', 'number'); if (!v) return;
  const min = parseFloat(String(v).replace(',', '.')); if (!(min > 0) || min > 600) { toast('Escribe un número de minutos válido'); return; }
  t.mode = 'down'; t.dur = Math.round(min * 60); t.acc = 0; t.start = null; tBuzzed = false; saveSettings(); renderTimer(); }
$('tPlay').onmousedown = e => e.preventDefault(); $('tTime').onmousedown = e => e.preventDefault();
$('tPlay').onclick = tToggle;
$('tTime').onclick = () => { const t = TM(), r = $('timer').getBoundingClientRect();
  showMenu([[t.start ? '⏸ Pausar' : '▶ Iniciar', tToggle], ['↺ Reiniciar', tReset], '-',
    [(t.mode === 'up' ? '✓ ' : '') + '⏱ Cronómetro (cuenta hacia arriba)', () => { t.mode = 'up'; tReset(); }],
    [(t.mode === 'down' ? '✓ ' : '') + `⏳ Cuenta regresiva${t.mode === 'down' ? ' (' + Math.round(t.dur / 60) + ' min)' : ''}…`, tCountdown], '-',
    ['Ocultar cronómetro', () => tShow(false)]], r.left, r.bottom); };
function updateWake() { const n = cur(); setWake(!!(n && n.locked && !n.deleted) || !!(TM().on && TM().start)); }

/* =====================================================================
   CITAS BÍBLICAS en el editor (resaltado + ventanita)
   ===================================================================== */
let refHits = [], refTimer = null;
function scheduleRefs(ms = 350) { clearTimeout(refTimer); refTimer = setTimeout(scanRefs, ms); }
function scanRefs() {
  refHits = []; const w = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let node; const ranges = [];
  while ((node = w.nextNode())) { const t = node.textContent; if (!/\d/.test(t)) continue;
    findRefs(t).forEach(r => { const rg = document.createRange(); rg.setStart(node, r.start); rg.setEnd(node, r.end); refHits.push({ range: rg, ref: r }); ranges.push(rg); }); }
  tagHits = []; const tr = []; const w2 = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT); let tn;
  while ((tn = w2.nextNode())) { const t = tn.textContent; if (t.indexOf('#') < 0) continue; let m; TAG_RX.lastIndex = 0;
    while ((m = TAG_RX.exec(t))) { const st = m.index + m[1].length, rg = document.createRange(); rg.setStart(tn, st); rg.setEnd(tn, st + 1 + m[2].length); tagHits.push({ range: rg, k: tagKey(m[2]), name: m[2] }); tr.push(rg); } }
  if (window.CSS && CSS.highlights && window.Highlight) { CSS.highlights.set('bibref', new Highlight(...ranges)); CSS.highlights.set('tag', new Highlight(...tr)); }
  if (!bibleLoading) $('stRight').textContent = !hasBible() ? '📖 La Biblia se descargará al conectarte' : refHits.length ? `📖 ${refHits.length} cita${refHits.length > 1 ? 's' : ''} bíblica${refHits.length > 1 ? 's' : ''} · pasa el cursor o toca para leer` : 'Escribe una cita (ej. Juan 3:16) para ver el texto';
}
function hitAt(x, y) { for (const h of refHits) { for (const rc of h.range.getClientRects()) { if (x >= rc.left - 1 && x <= rc.right + 1 && y >= rc.top - 2 && y <= rc.bottom + 2) return h; } } return null; }
const pop = $('pop');
let popHit = null, popIn = false, hideT = null, showT = null;
const popOpen = () => pop.style.display === 'block';
function schedHide(ms = 500) { clearTimeout(hideT); hideT = setTimeout(() => { if (!popIn) hidePop(); }, ms); }
// Se sigue al cursor en todo el documento: si estás sobre la cita o sobre la ventanita, no se cierra
document.addEventListener('mousemove', e => {
  if (popOpen() && pop.contains(e.target)) { popIn = true; clearTimeout(hideT); return; }
  popIn = false;
  const h = ed.contains(e.target) || e.target === ed ? hitAt(e.clientX, e.clientY) : null;
  if (h) { ed.style.cursor = 'pointer'; clearTimeout(hideT); if (popHit !== h) { clearTimeout(showT); showT = setTimeout(() => showPop(h), 250); } }
  else { ed.style.cursor = ''; clearTimeout(showT); if (popOpen()) schedHide(); }
});
ed.addEventListener('click', e => { const h = hitAt(e.clientX, e.clientY); if (h && sel().isCollapsed) { clearTimeout(showT); showPop(h); } });
document.addEventListener('mousedown', e => { if (popOpen() && !pop.contains(e.target) && !hitAt(e.clientX, e.clientY)) hidePop(); });
document.addEventListener('touchstart', e => { if (popOpen() && !pop.contains(e.target)) { const t = e.touches[0]; if (!hitAt(t.clientX, t.clientY)) hidePop(); } }, { passive: true });
$('scroll').addEventListener('scroll', () => { if (popOpen() && popHit) placePop(); if (bub.classList.contains('show')) placeBub(); }, { passive: true });
function showPop(h) {
  popHit = h; const r = h.ref; $('popRef').textContent = refLabel(r); $('popTx').innerHTML = versesHTML(r);
  $('popIns').style.display = ed.contentEditable === 'true' ? '' : 'none';
  pop.style.display = 'block'; placePop();
}
function placePop() {
  const rc = popHit.range.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  if (rc.bottom < 0 || rc.top > innerHeight) { hidePop(); return; }
  let top = rc.bottom + 6; if (top + ph > innerHeight - 8) top = Math.max(8, rc.top - ph - 6);
  pop.style.left = Math.min(Math.max(8, rc.left), innerWidth - pw - 8) + 'px'; pop.style.top = top + 'px';
}
function hidePop() { pop.style.display = 'none'; popHit = null; popIn = false; }
$('popIns').onclick = () => { if (!popHit) return; const blk = blockOf(popHit.range.startContainer);
  const tmp = document.createElement('div'); tmp.innerHTML = verseBlockHTML(popHit.ref); const bq = tmp.firstChild, after = tmp.lastChild;
  if (blk) { blk.after(bq); bq.after(after); } else { ed.appendChild(bq); ed.appendChild(after); }
  sel().collapse(after, 0); hidePop(); ed.dispatchEvent(new Event('input')); toast('Texto insertado'); };
$('popCopy').onclick = () => { if (!popHit) return; copyText(versesPlain(popHit.ref)); toast('Texto copiado'); };
$('popChap').onclick = () => { if (!popHit) return; const r = popHit.ref; hidePop(); openReader(r.book, r.segs[0].c, r.segs[0].v); };
function copyText(t) { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).catch(() => fallbackCopy(t)); else fallbackCopy(t); }
function fallbackCopy(t) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }

/* =====================================================================
   VENTANAS
   ===================================================================== */
const ov = $('ov'), modal = $('modal');
let modalResolve = null;
function openModal(html, wide) { modal.innerHTML = html; modal.style.width = wide ? 'min(760px,96vw)' : ''; ov.classList.add('show'); }
function closeModal() { ov.classList.remove('show'); modal.style.width = ''; if (modalResolve) { const r = modalResolve; modalResolve = null; r(null); } }
ov.addEventListener('mousedown', e => { if (e.target === ov) closeModal(); });
function askText(title, val = '', ph = '', type = 'text') { return new Promise(res => { modalResolve = res;
  openModal(`<div class="mh">${esc(title)}</div><div class="mb"><input class="inp" id="mIn" type="${type}" ${type === 'number' ? 'inputmode="decimal" step="any" min="0"' : ''} placeholder="${esc(ph)}" value="${esc(val)}"></div>
  <div class="mf"><button class="btn" id="mNo">Cancelar</button><button class="btn p" id="mOk">Aceptar</button></div>`);
  const i = $('mIn'); i.focus(); i.select();
  const ok = () => { const v = i.value.trim(); modalResolve = null; ov.classList.remove('show'); res(v || null); };
  $('mOk').onclick = ok; i.onkeydown = e => { if (e.key === 'Enter') ok(); }; $('mNo').onclick = closeModal; }); }
function askConfirm(title, html, okTx = 'Aceptar') { return new Promise(res => { modalResolve = () => res(false);
  openModal(`<div class="mh">${esc(title)}</div><div class="mb" style="line-height:1.6">${html}</div>
  <div class="mf"><button class="btn" id="mNo">Cancelar</button><button class="btn p" id="mOk">${esc(okTx)}</button></div>`);
  $('mOk').onclick = () => { modalResolve = null; ov.classList.remove('show'); res(true); }; $('mNo').onclick = closeModal; $('mOk').focus(); }); }

// Insertar versículo
$('btnInsertVerse').onmousedown = e => e.preventDefault();
$('btnInsertVerse').onclick = () => {
  if (!hasBible()) { toast('La Biblia aún no se descarga (necesitas conexión la primera vez)'); return; }
  openModal(`<div class="mh">📖 Insertar texto bíblico</div><div class="mb">
    <input class="inp" id="vIn" placeholder="Ej.: Juan 3:16 · Sal. 37:29 · Rom. 8:20, 21">
    <div class="hint">Puedes usar abreviaturas (Gén., Mat., 1 Cor., Apoc.) y varios versículos (1 Cor. 13:4-7 · Mat. 24:3, 14).</div>
    <div class="prev" id="vPrev"></div></div>
    <div class="mf"><button class="btn" id="vRef">Solo la referencia</button><button class="btn" id="vCh">Ver capítulo</button><button class="btn p" id="vOk">Insertar texto completo</button></div>`);
  const i = $('vIn'); i.focus(); let r = null;
  i.oninput = () => { r = refFromString(i.value); $('vPrev').innerHTML = r ? `<b style="color:var(--acctx)">${esc(refLabel(r))}</b><br>${versesHTML(r)}` : (i.value.trim() ? '<span style="color:var(--mute2)">No reconozco esa cita todavía…</span>' : ''); };
  const ins = full => { if (!r) return; closeModal(); ed.focus(); restoreSel();
    if (full) document.execCommand('insertHTML', false, verseBlockHTML(r)); else document.execCommand('insertText', false, refLabel(r) + ' ');
    ed.dispatchEvent(new Event('input')); };
  $('vOk').onclick = () => ins(true); $('vRef').onclick = () => ins(false); $('vCh').onclick = () => { if (r) openReader(r.book, r.segs[0].c, r.segs[0].v); };
  i.onkeydown = e => { if (e.key === 'Enter') ins(true); };
};
// Lector de la Biblia
function openReader(bi = 42, ch = 1, hl = []) {
  if (!hasBible()) { toast('La Biblia aún no se descarga (necesitas conexión la primera vez)'); return; }
  openModal(`<div class="mh">📖 <span class="grow" id="rTitle"></span><button class="btn" id="rPrev">‹</button><button class="btn" id="rNext">›</button><button class="btn" id="rClose">✕</button></div>
   <div class="mb"><div class="sel"><select id="rBook">${B.map((b, i) => `<option value="${i}">${esc(b.n)}</option>`).join('')}</select><select id="rCh"></select></div><div class="reader" id="rText"></div></div>`, true);
  const draw = scrollTo => { $('rBook').value = bi; $('rCh').innerHTML = B[bi].c.map((_, k) => `<option value="${k + 1}">${k + 1}</option>`).join(''); $('rCh').value = ch;
    $('rTitle').textContent = `${B[bi].n} ${ch}`;
    $('rText').innerHTML = B[bi].c[ch - 1].map((t, k) => t ? `<p id="rv${k + 1}" class="${hl.includes(k + 1) ? 'hl' : ''}"><sup>${k + 1}</sup>${esc(t)}</p>` : '').join('');
    const first = hl.length && $('rv' + hl[0]); if (first && scrollTo) first.scrollIntoView({ block: 'center' }); else modal.querySelector('.mb').scrollTop = 0; };
  $('rBook').onchange = e => { bi = +e.target.value; ch = 1; hl = []; draw(); };
  $('rCh').onchange = e => { ch = +e.target.value; hl = []; draw(); };
  $('rPrev').onclick = () => { hl = []; if (ch > 1) ch--; else if (bi > 0) { bi--; ch = B[bi].c.length; } draw(); };
  $('rNext').onclick = () => { hl = []; if (ch < B[bi].c.length) ch++; else if (bi < 65) { bi++; ch = 1; } draw(); };
  $('rClose').onclick = closeModal; draw(true);
}
$('btnBible').onclick = () => openReader();

/* ---------- Markdown: importar y exportar ---------- */
// Markdown → HTML de la app (títulos, negritas, listas, incisos, pendientes, citas, resaltado ==así==)
function mdInline(t) {
  t = esc(t);
  const codes = []; t = t.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
  t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')                    // imágenes: solo su texto
       .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')                      // vínculos: solo el texto
       .replace(/\*\*\*(.+?)\*\*\*/g, '<b><i>$1</i></b>')
       .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^\w])__(.+?)__(?!\w)/g, '$1<b>$2</b>')
       .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>').replace(/(^|[^\w])_(?!\s)(.+?)_(?!\w)/g, '$1<i>$2</i>')
       .replace(/~~(.+?)~~/g, '<s>$1</s>')
       .replace(/==(.+?)==/g, '<span style="background-color: rgb(253, 230, 138);">$1</span>')
       .replace(/&lt;u&gt;(.+?)&lt;\/u&gt;/g, '<u>$1</u>');
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[+i]);
}
function mdToHTML(md) {
  const lines = String(md || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  let out = '', para = [], quote = [], fence = false;
  const stack = []; // listas abiertas: {tag, indent}
  const flushPara = () => { if (para.length) { out += '<p>' + para.map(mdInline).join(' ') + '</p>'; para = []; } };
  const flushQuote = () => { if (quote.length) { out += '<blockquote>' + mdToHTML(quote.join('\n')) + '</blockquote>'; quote = []; } };
  const closeLists = (toIndent = -1) => { while (stack.length && stack[stack.length - 1].indent > toIndent) { out += '</li></' + stack.pop().tag + '>'; } };
  for (let raw of lines) {
    if (/^\s*(```|~~~)/.test(raw)) { flushPara(); flushQuote(); closeLists(); fence = !fence; continue; }
    if (fence) { out += '<p>' + (esc(raw) || '<br>') + '</p>'; continue; }
    if (/^\s*>/.test(raw)) { flushPara(); closeLists(); quote.push(raw.replace(/^\s*>\s?/, '')); continue; } else flushQuote();
    if (!raw.trim()) { flushPara(); if (stack.length) stack.forEach(l => l.loose = true); continue; }
    let m;
    if ((m = raw.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/))) { flushPara(); closeLists(); const lv = Math.min(3, m[1].length); out += `<h${lv}>${mdInline(m[2])}</h${lv}>`; continue; }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(raw)) { flushPara(); closeLists(); out += '<p><br></p>'; continue; }
    if (/^\s*\|.*\|\s*$/.test(raw)) { flushPara(); closeLists(); if (/^\s*\|[\s:|-]+\|\s*$/.test(raw)) continue;
      out += '<p>' + raw.trim().replace(/^\||\|$/g, '').split('|').map(c => mdInline(c.trim())).join(' · ') + '</p>'; continue; }
    if ((m = raw.match(/^(\s*)([-*+]|\d+[.)]|[a-zA-Z][.)])\s+(.*)$/)) && !(/^[a-zA-Z][.)]$/.test(m[2]) && !stack.length && !/^[aAiI][.)]$/.test(m[2]))) {
      flushPara();
      const indent = m[1].length; let marker = m[2], text = m[3];
      const ordered = !/^[-*+]$/.test(marker);
      let style = '';
      if (/^[a-z][.)]$/.test(marker)) style = 'lower-alpha'; else if (/^[A-Z][.)]$/.test(marker)) style = 'upper-alpha';
      let task = null; const tm = text.match(/^\[([ xX])\]\s+(.*)$/); if (tm && !ordered) { task = tm[1] !== ' '; text = tm[2]; }
      const tag = ordered ? 'ol' : 'ul';
      const top = stack[stack.length - 1];
      if (!top || indent > top.indent) {
        out += `<${tag}${task !== null ? ' class="checklist"' : ''}${style ? ` style="list-style-type: ${style};"` : ''}>`; stack.push({ tag, indent, task: task !== null });
      } else {
        closeLists(indent);
        const t2 = stack[stack.length - 1];
        if (t2 && t2.indent === indent && (t2.tag !== tag || t2.task !== (task !== null))) { out += '</li></' + stack.pop().tag + '>'; }
        if (!stack.length || stack[stack.length - 1].indent < indent) { out += `<${tag}${task !== null ? ' class="checklist"' : ''}${style ? ` style="list-style-type: ${style};"` : ''}>`; stack.push({ tag, indent, task: task !== null }); }
        else out += '</li>';
      }
      out += `<li${task !== null ? ` data-checked="${task ? 1 : 0}"` : ''}>` + mdInline(text);
      continue;
    }
    if (stack.length && /^\s+/.test(raw)) { out += ' ' + mdInline(raw.trim()); continue; } // continuación de un inciso
    closeLists(); para.push(raw.trim());
  }
  flushPara(); flushQuote(); closeLists();
  return out || '<p><br></p>';
}
// HTML de la app → Markdown
function htmlToMd(html) {
  const d = document.createElement('div'); d.innerHTML = html || '';
  const inline = node => { let o = ''; node.childNodes.forEach(c => {
      if (c.nodeType === 3) { o += c.textContent.replace(/\u00a0/g, ' '); return; } if (c.nodeType !== 1) return;
      const t = c.nodeName, inner = inline(c);
      if (/^(UL|OL)$/.test(t)) return;
      if (!inner.trim() && t !== 'BR') { o += inner; return; }
      if (t === 'B' || t === 'STRONG') o += '**' + inner + '**';
      else if (t === 'I' || t === 'EM') o += '*' + inner + '*';
      else if (t === 'S' || t === 'STRIKE') o += '~~' + inner + '~~';
      else if (t === 'U') o += '<u>' + inner + '</u>';
      else if (t === 'BR') o += '  \n';
      else if (t === 'SPAN' && c.style.backgroundColor && !/transparent|rgba\(0, 0, 0, 0\)/.test(c.style.backgroundColor)) o += '==' + inner + '==';
      else o += inner; });
    return o; };
  const list = (el, depth) => { let o = ''; let i = 1; const ol = el.nodeName === 'OL', st = el.style.listStyleType, chk = el.classList.contains('checklist');
    [...el.children].forEach(li => { if (li.nodeName !== 'LI') return;
      const mark = ol ? (st === 'lower-alpha' ? String.fromCharCode(96 + i) + ')' : st === 'upper-alpha' ? String.fromCharCode(64 + i) + ')' : i + '.') : (chk ? '- [' + (li.dataset.checked === '1' ? 'x' : ' ') + ']' : '-');
      o += '   '.repeat(depth) + mark + ' ' + inline(li).trim() + '\n';
      [...li.children].filter(c => /^(UL|OL)$/.test(c.nodeName)).forEach(sub => { o += list(sub, depth + 1); }); i++; });
    return o; };
  const blocks = el => { let o = ''; el.childNodes.forEach(c => {
      if (c.nodeType === 3) { if (c.textContent.trim()) o += c.textContent.trim() + '\n\n'; return; } if (c.nodeType !== 1) return;
      const t = c.nodeName;
      if (/^H[1-3]$/.test(t)) o += '#'.repeat(+t[1]) + ' ' + inline(c).trim() + '\n\n';
      else if (t === 'UL' || t === 'OL') o += list(c, 0) + '\n';
      else if (t === 'BLOCKQUOTE') { const inner = c.querySelector('p,ul,ol,h1,h2,h3') ? blocks(c) : inline(c) + '\n'; o += inner.trim().split('\n').map(l => '> ' + l).join('\n') + '\n\n'; }
      else { const t2 = inline(c).trim(); if (t2) o += t2 + '\n\n'; }
    }); return o; };
  return blocks(d).replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
function looksLikeMarkdown(t) {
  const lines = t.split(/\r?\n/); let score = 0;
  lines.forEach(l => { if (/^\s{0,3}#{1,6}\s/.test(l)) score += 2; else if (/^\s*([-*+]|\d+[.)])\s+\S/.test(l)) score++; else if (/^\s*>\s/.test(l)) score++; else if (/\*\*[^*]+\*\*/.test(l)) score++; });
  return score >= 2 && lines.length > 1;
}
// Crear notas a partir de archivos .md / .txt
async function importMarkdownFiles(files) {
  let last = null, n = 0;
  for (const f of files) {
    let text = await f.text(); text = text.replace(/^\uFEFF/, '');
    let title = f.name.replace(/\.(md|markdown|txt)$/i, '');
    text = text.replace(/^---\n[\s\S]*?\n---\n/, ''); // quita encabezado YAML si lo hay
    const m = text.match(/^\s*#\s+(.+?)\s*#*\s*(\n|$)/); if (m) { title = m[1].replace(/[*_~=`]/g, '').trim(); text = text.slice(m.index + m[0].length); }
    const note = { id: uid(), folder: view.type === 'folder' ? view.id : null, title: title.slice(0, 300), html: sanitizeHTML(mdToHTML(text)), fav: false, locked: false, deleted: false, delAt: 0, purged: false, created: Date.now(), updated: Date.now(), rev: 0, dirty: true };
    S.notes.push(note); last = note; n++;
  }
  if (!n) return; persist(); closeModal(); renderAll(); openNote(last.id); if (isMobile()) goMobile('edit');
  toast(n === 1 ? 'Nota importada desde Markdown' : `${n} notas importadas desde Markdown`);
}
async function importFiles(files) {
  const md = [...files].filter(f => /\.(md|markdown|txt)$/i.test(f.name) || /^text\/(markdown|plain)/.test(f.type));
  const js = [...files].filter(f => /\.json$/i.test(f.name) || f.type === 'application/json');
  try { if (md.length) await importMarkdownFiles(md); for (const f of js) await importData(JSON.parse(await f.text())); if (!md.length && !js.length) toast('Usa archivos .md, .txt o .json'); }
  catch (err) { toast('⚠️ ' + (err.message || 'Archivo no válido'), 4000); }
}

/* ---------- Respaldo, exportar e importar ---------- */
function download(name, content, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
const safeName = s => (s || 'Nota').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 80) || 'Nota';
$('btnBackup').onclick = () => {
  openModal(`<div class="mh">💾 Respaldo y archivos</div><div class="mb" style="line-height:1.6;font-size:14px">
    <p style="margin-top:0">✅ Tus notas ya se guardan en tu servidor cada vez que hay conexión. Aun así, puedes descargar una copia para guardarla donde quieras.</p>
    <p><b>Respaldo completo</b><br><span style="color:var(--mute)">Todas tus carpetas y notas en un archivo.</span></p>
    <p><b>Importar</b><br><span style="color:var(--mute)">Acepta notas en <b>Markdown (.md)</b> o texto (.txt), una nota exportada de JW Notas o un respaldo completo. Puedes elegir varios archivos a la vez. Lo importado se agrega sin borrar nada.</span></p></div>
    <div class="mf"><button class="btn" id="bImport">Importar archivo…</button><button class="btn p" id="bExport">Descargar respaldo</button></div>
    <input type="file" id="bFile" multiple accept=".md,.markdown,.txt,.json,text/markdown,text/plain,application/json" style="display:none">`);
  $('bExport').onclick = () => { syncEditor(); const clean = o => { const c = { ...o }; delete c.dirty; delete c.rev; return c; };
    download(`JW Notas respaldo ${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'JW Notas', type: 'respaldo', version: 2, exported: new Date().toISOString(),
      folders: liveFolders().map(clean), notes: S.notes.filter(n => !n.purged).map(clean) }, null, 1), 'application/json'); toast('Respaldo descargado'); };
  $('bImport').onclick = () => $('bFile').click();
  $('bFile').onchange = e => { if (e.target.files.length) importFiles(e.target.files); };
};
async function importData(d) {
  if (d && d.type === 'nota' && d.note) {
    const n = { id: uid(), folder: view.type === 'folder' ? view.id : null, title: String(d.note.title || 'Nota importada').slice(0, 300), html: sanitizeHTML(d.note.html), fav: false, locked: false, deleted: false, delAt: 0, purged: false, created: Date.now(), updated: Date.now(), rev: 0, dirty: true };
    S.notes.push(n); persist(); closeModal(); renderAll(); openNote(n.id); if (isMobile()) goMobile('edit'); toast('Nota importada'); return;
  }
  if (!d || !Array.isArray(d.notes) || !Array.isArray(d.folders)) throw new Error('El archivo no es de JW Notas');
  if (!(await askConfirm('Importar respaldo', `El archivo tiene <b>${d.notes.length}</b> notas y <b>${d.folders.length}</b> carpetas. Se <b>agregarán</b> a las tuyas (las notas que ya tienes se actualizan solo si la del archivo es más reciente).`, 'Importar'))) return;
  d.folders.forEach(f => { if (typeof f.id !== 'string') return; const ex = S.folders.find(x => x.id === f.id);
    if (!ex) S.folders.push({ id: f.id, name: String(f.name || 'Carpeta'), parent: f.parent || null, open: f.open !== false, deleted: false, updated: Date.now(), rev: 0, dirty: true }); });
  d.notes.forEach(n => { if (typeof n.id !== 'string') return; const ex = S.notes.find(x => x.id === n.id);
    const data = { folder: n.folder || null, title: String(n.title || ''), html: sanitizeHTML(n.html), fav: !!n.fav, locked: !!n.locked, deleted: !!n.deleted, delAt: n.delAt || 0, created: n.created || Date.now(), updated: n.updated || Date.now() };
    if (!ex) S.notes.push({ id: n.id, ...data, purged: false, rev: 0, dirty: true });
    else if ((n.updated || 0) > (ex.updated || 0)) { Object.assign(ex, data); ex.dirty = true; } });
  persist(); renderAll(); openNote(curId || firstInView()); toast('Respaldo importado'); sync();
}

/* ---------- Menú ⋯ de la nota ---------- */
const menu = $('menu');
function hideMenu() { menu.style.display = 'none'; }
function showMenu(items, x, y) {
  menu.innerHTML = items.map((o, i) => o === '-' ? '<hr>' : `<button data-i="${i}">${o[0]}</button>`).join('');
  menu.style.display = 'block'; menu.style.top = Math.min(y + 4, innerHeight - menu.offsetHeight - 8) + 'px'; menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.querySelectorAll('button[data-i]').forEach(b => b.onclick = () => { hideMenu(); items[+b.dataset.i][1](); });
}
document.addEventListener('mousedown', e => { if (!menu.contains(e.target) && e.target !== $('btnMore') && e.target !== $('userBox') && !$('btnHl').contains(e.target)) hideMenu(); });
$('btnMore').onclick = () => { const n = cur(); if (!n) return; const r = $('btnMore').getBoundingClientRect();
  const items = n.deleted ? [['♻️ Restaurar nota', () => noteAction('restore')], ['❌ Borrar para siempre', () => noteAction('purge')]] :
    [[n.locked ? '🔓 Salir del modo discurso' : '🎤 Modo discurso (bloquear nota)', toggleLock], [TM().on ? '⏱ Ocultar cronómetro' : '⏱ Mostrar cronómetro', () => tShow(!TM().on)], [n.fav ? '☆ Quitar de favoritas' : '⭐ Marcar como favorita', () => noteAction('fav')], ['📁 Mover a carpeta…', () => noteAction('move')], ['⧉ Duplicar', () => noteAction('dup')], '-',
     ['📝 Descargar como Markdown (.md)', () => noteAction('md')], ['💾 Exportar nota (para importarla en JW Notas)', () => noteAction('json')], ['📄 Descargar como texto (.txt)', () => noteAction('txt')], ['🖨 Imprimir', () => noteAction('print')], '-',
     ['🗑 Mover a la papelera', () => noteAction('del')]];
  showMenu(items, r.right - 280, r.bottom); };
async function noteAction(a, nn) { const n = nn || cur(); if (!n) return; syncEditor(); const isCur = n.id === curId;
  if (a === 'fav') { n.fav = !n.fav; touchNote(n, false); renderAll(); renderMeta(); }
  if (a === 'move') { openModal(`<div class="mh">Mover “${esc(n.title || 'Sin título')}”</div><div class="mb"><select class="inp" id="mvSel"><option value="">(Sin carpeta)</option>${
      (function opts(pid, d) { return childFolders(pid).map(f => `<option value="${f.id}" ${f.id === n.folder ? 'selected' : ''}>${'   '.repeat(d)}📁 ${esc(f.name)}</option>` + opts(f.id, d + 1)).join(''); })(null, 0)}</select></div>
      <div class="mf"><button class="btn" id="mNo">Cancelar</button><button class="btn p" id="mOk">Mover</button></div>`);
    $('mNo').onclick = closeModal; $('mOk').onclick = () => { n.folder = $('mvSel').value || null; closeModal(); touchNote(n, false); renderAll(); if (isCur) openNote(n.id); toast('Nota movida'); }; }
  if (a === 'dup') { const c = { ...n, id: uid(), title: (n.title || 'Sin título') + ' (copia)', created: Date.now(), updated: Date.now(), fav: false, locked: false, rev: 0, dirty: true }; S.notes.push(c); persist(); renderAll(); if (isCur) openNote(c.id); else toast('Nota duplicada'); }
  if (a === 'md') download(safeName(n.title) + '.md', (n.title ? '# ' + n.title + '\n\n' : '') + htmlToMd(n.html), 'text/markdown');
  if (a === 'json') download(safeName(n.title) + '.json', JSON.stringify({ app: 'JW Notas', type: 'nota', note: { title: n.title, html: n.html } }, null, 1), 'application/json');
  if (a === 'txt') { const d = document.createElement('div'); d.innerHTML = n.html; d.querySelectorAll('li').forEach(li => li.prepend('• ')); d.querySelectorAll('p,li,h1,h2,h3,blockquote').forEach(x => x.append('\n'));
    download(safeName(n.title) + '.txt', (n.title ? n.title + '\n\n' : '') + d.textContent.replace(/\n{3,}/g, '\n\n'), 'text/plain'); }
  if (a === 'print') window.print();
  if (a === 'del') { n.deleted = true; n.delAt = Date.now(); n.locked = false; touchNote(n, false); renderAll(); if (isCur) openNote(firstInView());
    toast('Nota enviada a la papelera', 5000, ['Deshacer', () => { n.deleted = false; touchNote(n, false); renderAll(); }]); }
  if (a === 'restore') { n.deleted = false; if (n.folder && !liveFolders().find(f => f.id === n.folder)) n.folder = null; touchNote(n, false); renderAll(); if (isCur) openNote(n.id); toast('Nota restaurada'); }
  if (a === 'purge') { if (await askConfirm('Borrar para siempre', `¿Borrar “${esc(n.title || 'Sin título')}” definitivamente, en todos tus dispositivos? No se puede deshacer.`, 'Borrar')) {
    n.purged = true; n.html = ''; n.title = ''; touchNote(n); if (isCur) curId = null; renderAll(); if (isCur) openNote(firstInView()); } }
}

/* ---------- Usuario: menú, contraseña y administración ---------- */
function renderUser() { if (!AUTH || !AUTH.user) return; $('uName').textContent = AUTH.user.name || AUTH.user.username; $('uAv').textContent = (AUTH.user.name || AUTH.user.username || '?').trim()[0].toUpperCase(); updateSyncLabel(); }
$('userBox').onclick = () => { if (!AUTH) return; const r = $('userBox').getBoundingClientRect();
  const items = [['🔄 Sincronizar ahora', () => { sync(); toast('Sincronizando…'); }], ['🔑 Cambiar mi contraseña', changePassword]];
  if (AUTH.user && AUTH.user.is_admin) items.push(['👥 Administrar usuarios', adminPanel], ['🔄 Actualizaciones', updatesPanel]);
  items.push('-', ['🚪 Cerrar sesión', logout]);
  showMenu(items, r.left, r.top - 10 - items.length * 38); };
function changePassword() {
  openModal(`<div class="mh">🔑 Cambiar mi contraseña</div><div class="mb">
    <input class="inp" id="pOld" type="password" placeholder="Contraseña actual" autocomplete="current-password"><div style="height:8px"></div>
    <input class="inp" id="pNew" type="password" placeholder="Nueva contraseña (mínimo 8)" autocomplete="new-password"><div style="height:8px"></div>
    <input class="inp" id="pNew2" type="password" placeholder="Repite la nueva contraseña" autocomplete="new-password">
    <div class="hint">Al cambiarla, se cerrará la sesión en tus otros dispositivos.</div></div>
    <div class="mf"><button class="btn" id="mNo">Cancelar</button><button class="btn p" id="mOk">Cambiar</button></div>`);
  $('mNo').onclick = closeModal;
  $('mOk').onclick = async () => { if ($('pNew').value !== $('pNew2').value) { toast('Las contraseñas nuevas no coinciden'); return; }
    try { await api('password', { old: $('pOld').value, new: $('pNew').value }); closeModal(); toast('Contraseña cambiada'); } catch (e) { toast('⚠️ ' + e.message, 4000); } };
}
async function adminPanel() {
  if (!navigator.onLine) { toast('Necesitas conexión para administrar usuarios'); return; }
  let data; try { data = await api('admin_list'); } catch (e) { toast('⚠️ ' + e.message); return; }
  const last = t => t ? fmtDate(t) : 'nunca';
  openModal(`<div class="mh">👥 Usuarios<span class="grow"></span><button class="btn" id="aClose">✕</button></div><div class="mb">
    <table class="users-t"><tr><th>Nombre</th><th class="hideM">Notas</th><th class="hideM">Último uso</th><th></th></tr>
    ${data.users.map(u => `<tr><td><b>${esc(u.name)}</b><br><span style="color:var(--mute);font-size:12px">${esc(u.username)}</span> ${u.is_admin ? '<span class="tag">admin</span>' : ''} ${u.active ? '' : '<span class="tag off">desactivado</span>'}</td>
      <td class="hideM">${u.notes}</td><td class="hideM">${last(u.last_used)}</td>
      <td style="text-align:right">${u.id === data.me ? '<span style="color:var(--mute2);font-size:12px">(tú)</span>' : `
        <button class="btn" data-a="pass" data-id="${u.id}">Contraseña</button>
        <button class="btn" data-a="active" data-id="${u.id}" data-v="${u.active ? 0 : 1}">${u.active ? 'Desactivar' : 'Activar'}</button>
        <button class="btn" data-a="admin" data-id="${u.id}" data-v="${u.is_admin ? 0 : 1}">${u.is_admin ? 'Quitar admin' : 'Hacer admin'}</button>
        <button class="btn" data-a="del" data-id="${u.id}" data-n="${esc(u.name)}">Borrar</button>`}</td></tr>`).join('')}
    </table>
    <h4 style="margin:18px 0 0">Nuevo usuario</h4>
    <div class="frm"><input class="inp" id="nuUser" placeholder="Usuario (ej. maria)" autocapitalize="none"><input class="inp" id="nuName" placeholder="Nombre (ej. María)">
      <input class="inp" id="nuPass" type="text" placeholder="Contraseña temporal (mín. 8)"><label class="chk"><input type="checkbox" id="nuAdmin"> Puede administrar usuarios</label></div>
    <div class="hint">Comparte el usuario y la contraseña con la persona; después ella puede cambiar su contraseña desde su menú.</div></div>
    <div class="mf"><button class="btn p" id="nuOk">Crear usuario</button></div>`, true);
  $('aClose').onclick = closeModal;
  $('nuOk').onclick = async () => { try { await api('admin_create', { username: $('nuUser').value, name: $('nuName').value, password: $('nuPass').value, is_admin: $('nuAdmin').checked }); toast('Usuario creado'); adminPanel(); } catch (e) { toast('⚠️ ' + e.message, 4000); } };
  modal.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => { const id = +b.dataset.id, a = b.dataset.a;
    try {
      if (a === 'pass') { const p = await askText('Nueva contraseña para este usuario (mín. 8)', '', '', 'text'); if (!p) { adminPanel(); return; } await api('admin_update', { id, password: p }); toast('Contraseña cambiada'); }
      if (a === 'active') await api('admin_update', { id, active: +b.dataset.v });
      if (a === 'admin') await api('admin_update', { id, is_admin: +b.dataset.v });
      if (a === 'del') { if (!(await askConfirm('Borrar usuario', `¿Borrar a <b>${esc(b.dataset.n)}</b> y <b>todas sus notas</b>? No se puede deshacer.`, 'Borrar'))) { adminPanel(); return; } await api('admin_delete', { id }); toast('Usuario borrado'); }
      adminPanel();
    } catch (e) { toast('⚠️ ' + e.message, 4000); } });
}

/* ---------- Actualizaciones desde GitHub (administrador) ---------- */
const UPD_MODES = { auto: 'Automática: se instala sola al abrir la app', ask: 'Preguntar antes de instalar', notify: 'Solo avisarme que hay una nueva', manual: 'Manual: solo cuando yo revise' };
function changelogSince(md, current) {
  // Toma del CHANGELOG solo las versiones más nuevas que la instalada
  const parts = String(md || '').split(/^##\s+/m).slice(1); const out = [];
  for (const p of parts) { const m = p.match(/^\[?v?(\d+\.\d+\.\d+)\]?/); if (!m) continue;
    if (cmpVer(m[1], current) > 0) out.push('## ' + p.trim()); }
  return out.join('\n\n');
}
function cmpVer(a, b) { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); } return 0; }
async function installUpdate(info) {
  showBanner('⏳ Instalando JW Notas ' + (info.latest || '') + '… no cierres la app.', 'Espera', () => {});
  try { const r = await api('update_install', {}, { timeout: 180000 });
    syncEditor(); await persistNow();
    showBanner(`✅ Se instaló la versión ${r.version}. Recargando…`, 'Recargar', () => location.reload());
    setTimeout(() => location.reload(), 1800);
  } catch (e) { showBanner('⚠️ No se pudo actualizar: ' + e.message, 'Cerrar', () => $('banner').classList.remove('show')); }
}
function offerUpdate(info) {
  const notes = changelogSince(info.changelog, info.current);
  openModal(`<div class="mh">🔄 Hay una actualización</div><div class="mb">
    <p style="margin-top:0">Versión instalada: <b>${esc(info.current)}</b> → nueva: <b>${esc(info.latest)}</b></p>
    ${notes ? `<div class="upd-notes">${sanitizeHTML(mdToHTML(notes))}</div>` : '<p class="hint">El repositorio no tiene notas de esta versión (CHANGELOG.md).</p>'}
    <p class="hint">Antes de instalar se guarda un respaldo de los archivos actuales. Tus notas no se tocan.</p></div>
    <div class="mf"><button class="btn" id="uLater">Más tarde</button><button class="btn p" id="uNow">Instalar ahora</button></div>`, true);
  $('uLater').onclick = closeModal; $('uNow').onclick = () => { closeModal(); installUpdate(info); };
}
let updChecked = false;
async function autoCheckUpdates() {
  if (updChecked || !AUTH || !AUTH.user || !AUTH.user.is_admin || !navigator.onLine) return; updChecked = true;
  let info; try { info = await api('update_check', {}); } catch (e) { return; }
  if (!info.available || info.mode === 'manual') return;
  if (info.mode === 'auto') { installUpdate(info); return; }
  if (info.mode === 'ask') { offerUpdate(info); return; }
  showBanner(`Hay una nueva versión de JW Notas en GitHub (${info.latest}).`, 'Ver', () => { $('banner').classList.remove('show'); offerUpdate(info); });
}
async function updatesPanel() {
  if (!navigator.onLine) { toast('Necesitas conexión para revisar actualizaciones'); return; }
  let g; try { g = await api('update_get'); } catch (e) { toast('⚠️ ' + e.message); return; }
  const warn = [!g.cap.zip && 'tu PHP no tiene la extensión ZIP (instala php-zip)', !g.cap.http && 'tu PHP no puede conectarse a internet (curl)', !g.cap.write && 'PHP no puede escribir en la carpeta de la app'].filter(Boolean);
  openModal(`<div class="mh">🔄 Actualizaciones<span class="grow"></span><button class="btn" id="uClose">✕</button></div><div class="mb" style="font-size:14px;line-height:1.55">
    <p style="margin-top:0">Versión instalada en el servidor: <b>${esc(g.current)}</b></p>
    ${warn.length ? `<p class="upd-warn">⚠️ No se podrán instalar actualizaciones: ${warn.join('; ')}.</p>` : ''}
    <label class="upd-l">Modo</label>
    <select class="inp" id="uMode">${Object.entries(UPD_MODES).map(([k, t]) => `<option value="${k}" ${g.mode === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <p class="hint" style="margin-top:10px">Se descarga de <b>github.com/${esc(g.repo)}</b> (rama ${esc(g.branch)}).</p>
    <details class="upd-adv" ${g.has_token ? 'open' : ''}><summary>Opciones avanzadas</summary>
    <div class="frm"><div><label class="upd-l">Repositorio de GitHub</label><input class="inp" id="uRepo" value="${esc(g.repo)}" placeholder="usuario/repositorio" autocapitalize="none"></div>
      <div><label class="upd-l">Rama</label><input class="inp" id="uBranch" value="${esc(g.branch)}" placeholder="main" autocapitalize="none"></div></div>
    <label class="upd-l">Clave de GitHub (token) — solo si el repositorio fuera privado ${g.has_token ? '<span class="tag">guardada ✓</span>' : ''}</label>
    <input class="inp" id="uToken" type="password" placeholder="${g.has_token ? 'Déjalo vacío para conservar la guardada' : 'No hace falta: el repositorio es público'}" autocomplete="off">
    ${g.has_token ? '<div class="hint"><a href="#" id="uDelTok">Borrar la clave guardada</a> (ya no se necesita si el repositorio es público)</div>' : ''}
    </details>
    <div id="uRes" class="upd-res"></div></div>
    <div class="mf">${g.has_backup ? '<button class="btn" id="uBack">Regresar a la versión anterior</button>' : ''}<button class="btn" id="uSave">Guardar</button><button class="btn p" id="uCheck">Buscar actualizaciones</button></div>`, true);
  $('uClose').onclick = closeModal;
  const save = async () => { const body = { mode: $('uMode').value, repo: $('uRepo').value.trim(), branch: $('uBranch').value.trim() || 'main' };
    if ($('uToken').value.trim()) body.token = $('uToken').value.trim(); await api('update_save', body); };
  $('uSave').onclick = async () => { try { await save(); toast('Guardado'); updatesPanel(); } catch (e) { toast('⚠️ ' + e.message, 4000); } };
  if ($('uDelTok')) $('uDelTok').onclick = async e => { e.preventDefault(); try { await api('update_save', { token: '' }); toast('Clave borrada'); updatesPanel(); } catch (er) { toast('⚠️ ' + er.message); } };
  $('uCheck').onclick = async () => { $('uRes').innerHTML = '⏳ Revisando GitHub…';
    try { await save(); const info = await api('update_check', { force: true });
      if (info.available) { $('uRes').innerHTML = `✅ Hay una versión nueva: <b>${esc(info.latest)}</b>`; offerUpdate(info); }
      else $('uRes').innerHTML = `✓ Tienes la versión más reciente (${esc(info.current)}). En GitHub está la ${esc(info.latest)}.`;
    } catch (e) { $('uRes').innerHTML = '⚠️ ' + esc(e.message); } };
  if ($('uBack')) $('uBack').onclick = async () => {
    if (!(await askConfirm('Regresar a la versión anterior', 'Se restaurarán los archivos de la app como estaban antes de la última actualización. Tus notas no se tocan.', 'Regresar'))) { updatesPanel(); return; }
    try { const r = await api('update_rollback', {}); toast('Se restauró la versión ' + r.version); setTimeout(() => location.reload(), 1200); } catch (e) { toast('⚠️ ' + e.message, 4000); } };
}

/* ---------- Créditos ---------- */
function showCredits() {
  openModal(`<div class="credits">
    <div class="cr-logo">✎</div>
    <h2>JW Notas</h2>
    <div class="cr-ver">Versión ${esc(APP_V)}</div>
    <p class="cr-by">Diseñado con <span class="cr-heart">♥</span> por<br><b>Axel Emmanuel Gutiérrez Gómez</b></p>
    <p class="cr-co">AXTI Sistemas</p>
    <blockquote class="cr-q">“Hay más felicidad en dar que en recibir”.<cite>Hechos 20:35, TNM</cite></blockquote>
    <div class="cr-yr">© ${new Date().getFullYear()} AXTI Sistemas</div>
  </div>
  <div class="mf"><button class="btn" id="crUpd">Buscar actualizaciones</button><button class="btn p" id="crOk">Cerrar</button></div>`);
  $('crOk').onclick = closeModal;
  $('crUpd').onclick = async () => {
    if (!navigator.onLine) { toast('Sin conexión'); return; }
    try { const v = (await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json()).version;
      if (v !== APP_V) { closeModal(); showBanner('Hay una versión nueva de JW Notas (' + v + ').', 'Actualizar', async () => { syncEditor(); await persistNow(); location.reload(); }); }
      else toast('Tienes la versión más reciente (' + APP_V + ')'); } catch (e) { toast('No se pudo revisar'); } };
}

/* ---------- Celular: una pantalla a la vez ---------- */
// Color de la barra del sistema (donde está el reloj) según la pantalla visible
function paintTopBar() { const dark = document.body.classList.contains('dark'); const side = isMobile() && document.body.classList.contains('mv-side');
  $('themeColor').setAttribute('content', side ? (dark ? '#11161c' : '#1e2a38') : (dark ? '#1b2129' : (isMobile() && document.body.classList.contains('mv-list') ? '#f8f9fb' : '#ffffff'))); }
let backTo = 'list';
function goMobile(v) {
  const was = ['side', 'list', 'pane'].find(x => document.body.classList.contains('mv-' + x));
  if (v === 'edit' && was) backTo = was;
  document.body.classList.remove('mv-side', 'mv-list', 'mv-edit', 'mv-pane'); document.body.classList.add('mv-' + v); paintTopBar();
  if (v === 'list') markTab('notas'); else if (v === 'side') markTab('carpetas');
  if (v === 'edit') { history.pushState({ mv: 'edit' }, ''); requestAnimationFrame(fitTitle); }
}
function leaveEditor() { syncEditor(); hideBub(); hidePop(); hideMfmt(); ed.blur(); goMobile(backTo === 'edit' ? 'list' : backTo); if (backTo === 'pane') markTab(curPane); renderList(); if (curPane === 'buscar' && backTo === 'pane') renderSearch(); }
$('mBack').onclick = () => { if (history.state && history.state.mv === 'edit') history.back(); else leaveEditor(); };
window.addEventListener('popstate', () => { if (isMobile() && document.body.classList.contains('mv-edit')) leaveEditor(); });
$('mMenu').onclick = () => goMobile('side'); $('mCloseSide').onclick = () => goMobile('list');

let toastT; function toast(t, ms = 1900, action) { const el = $('toast'); el.textContent = t; el.classList.toggle('act', !!action);
  if (action) { const b = document.createElement('button'); b.textContent = action[0]; b.onclick = () => { el.classList.remove('show'); action[1](); }; el.appendChild(b); }
  el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms); }
$('btnNewFolder').onclick = () => newFolder(null);

/* =====================================================================
   PESTAÑAS (celular y iPad), DESLIZAR, MENÚ AL MANTENER PRESIONADO
   ===================================================================== */
const isTouch = () => document.body.classList.contains('touch');
const isTablet = () => isTouch() && !isMobile();
let curTab = 'notas', curPane = null;
function markTab(t) { curTab = t; document.querySelectorAll('#tabbar .tab').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); }
function setTab(t) {
  hidePop(); hideBub(); closeTagFly(); hideMenu();
  if (t === 'buscar' || t === 'biblia' || t === 'yo') {
    curPane = t; ['buscar', 'biblia', 'yo'].forEach(x => $('pane' + x[0].toUpperCase() + x.slice(1)).classList.toggle('show', x === t));
    if (t === 'buscar') { renderSearch(); setTimeout(() => $('sq').focus(), 50); }
    if (t === 'biblia') renderBiblePane();
    if (t === 'yo') renderYo();
  } else { curPane = null; document.querySelectorAll('.xpane').forEach(x => x.classList.remove('show')); }
  document.body.classList.toggle('pane-open', !!curPane);
  if (isMobile()) { if (t === 'notas') goMobile('list'); else if (t === 'carpetas') goMobile('side'); else goMobile('pane'); }
  else document.body.classList.toggle('hide-side', t === 'notas');
  markTab(t);
}
document.querySelectorAll('#tabbar .tab').forEach(b => b.onclick = () => setTab(b.dataset.tab));
$('fab').onclick = newNote;

// Filtros rápidos arriba de la lista (celular)
function renderChips() {
  const box = $('lChips'); if (!box) return;
  const chips = [['all', 'Todas'], ['fav', '⭐ Favoritas'], ['recent', '🕘 Recientes']];
  let h = chips.map(([k, t]) => `<button class="lchip${view.type === k ? ' on' : ''}" data-v="${k}">${t}</button>`).join('');
  if (view.type === 'folder' || view.type === 'tag' || view.type === 'trash') h = `<button class="lchip on" data-v="all">${view.type === 'folder' ? '📁 ' : view.type === 'tag' ? '' : '🗑 '}${esc(viewTitle())} ✕</button>` + h.replace(' on"', '"');
  box.innerHTML = h;
  box.querySelectorAll('.lchip').forEach(b => b.onclick = () => setView({ type: b.dataset.v }));
}
function dateGroup(t) { const d = new Date(t), now = new Date(), day = 864e5, start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (t >= start) return 'HOY'; if (t >= start - day) return 'AYER'; if (t >= start - 6 * day) return 'ESTA SEMANA';
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) return 'ESTE MES'; return 'ANTERIORES'; }

// ---------- Motor de deslizar ----------
let openRow = null;
function swipeClose(row) { if (!row) return; row._off = 0; row._open = false; const c = row.querySelector('.swc'); if (c) c.style.transform = ''; row.classList.remove('show-l', 'show-r'); if (openRow === row) openRow = null; }
function makeSwipeRow(card, acts) {
  const row = document.createElement('div'); row.className = 'swrow';
  const L = acts.left || [], R = acts.right || [];
  const mk = (list, side) => { const w = document.createElement('div'); w.className = 'sacts ' + side;
    list.forEach(a => { const b = document.createElement('button'); b.className = 'sa'; b.style.background = a.color; b.innerHTML = `<span class="si">${a.icon}</span>${a.label}`;
      b.onclick = e => { e.stopPropagation(); swipeClose(row); a.run(); }; w.appendChild(b); }); return w; };
  if (L.length) row.appendChild(mk(L, 'left')); if (R.length) row.appendChild(mk(R, 'right'));
  card.classList.add('swc'); row.appendChild(card);
  if (!isTouch() || (!L.length && !R.length)) return row;
  const AW = 74, lw = L.length * AW, rw = R.length * AW;
  let sx = 0, sy = 0, dx = 0, drag = null, base = 0;
  const set = (x, anim) => { card.style.transition = anim ? 'transform .2s ease' : 'none'; card.style.transform = x ? `translateX(${x}px)` : ''; row.classList.toggle('show-l', x > 0); row.classList.toggle('show-r', x < 0); };
  card.addEventListener('touchstart', e => { if (openRow && openRow !== row) swipeClose(openRow); const t = e.touches[0]; sx = t.clientX; sy = t.clientY; drag = null; base = row._off || 0; dx = base; }, { passive: true });
  card.addEventListener('touchmove', e => { const t = e.touches[0], mx = t.clientX - sx, my = t.clientY - sy;
    if (drag === null) { if (Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(my) * 1.2) drag = true; else if (Math.abs(my) > 10) drag = false; }
    if (!drag) return; e.preventDefault();
    dx = base + mx; if (!lw && dx > 0) dx = 0; if (!rw && dx < 0) dx = 0;
    dx = Math.max(-row.offsetWidth, Math.min(dx, lw ? lw + 30 : 0)); set(dx, false); }, { passive: false });
  card.addEventListener('touchend', () => { if (!drag) return;
    row._sup = true; setTimeout(() => row._sup = false, 350);
    if (dx < -row.offsetWidth * 0.62 && acts.full) { set(-row.offsetWidth, true); setTimeout(() => { swipeClose(row); acts.full(); }, 180); return; }
    const target = dx < -rw / 2 ? -rw : dx > lw / 2 ? lw : 0;
    set(target, true); row._off = target; row._open = !!target; openRow = target ? row : null; });
  card.addEventListener('click', e => { if (row._open || row._sup) { e.stopImmediatePropagation(); e.preventDefault(); if (row._open) { set(0, true); row._off = 0; row._open = false; openRow = null; } } }, true);
  return row;
}
document.addEventListener('touchstart', e => { if (openRow && !openRow.contains(e.target)) { const r = openRow; r.querySelector('.swc').style.transition = 'transform .2s ease'; swipeClose(r); } }, { passive: true });

function noteSwipeActions(n) {
  if (n.deleted) return { right: [
    { icon: '♻️', label: 'Restaurar', color: '#16a34a', run: () => noteAction('restore', n) },
    { icon: '❌', label: 'Borrar', color: '#dc2626', run: () => noteAction('purge', n) }] };
  return {
    left: [
      { icon: n.fav ? '☆' : '⭐', label: n.fav ? 'Quitar' : 'Favorita', color: '#ca8a04', run: () => { n.fav = !n.fav; touchNote(n, false); renderAll(); if (n.id === curId) renderMeta(); toast(n.fav ? 'Agregada a favoritas' : 'Quitada de favoritas'); } },
      { icon: '🎤', label: n.locked ? 'Quitar' : 'Discurso', color: '#d97706', run: () => { n.locked = !n.locked; touchNote(n, false); renderAll(); if (n.id === curId) applyLock(); toast(n.locked ? '🎤 Lista para discurso (bloqueada)' : 'Se quitó el modo discurso'); } }],
    right: [
      { icon: '📁', label: 'Mover', color: '#64748b', run: () => noteAction('move', n) },
      { icon: '⧉', label: 'Duplicar', color: '#0ea5e9', run: () => noteAction('dup', n) },
      { icon: '🗑', label: 'Borrar', color: '#ef4444', run: () => noteAction('del', n) }],
    full: () => noteAction('del', n) };
}
function folderSwipeActions(f) { return { right: [
  { icon: '✎', label: 'Renombrar', color: '#3b82f6', run: () => renameFolder(f) },
  { icon: '＋', label: 'Subcarpeta', color: '#64748b', run: () => newFolder(f.id) },
  { icon: '🗑', label: 'Borrar', color: '#ef4444', run: () => deleteFolder(f) }] }; }

// Mantener presionado (o clic derecho) abre el menú completo
function attachLongPress(el, fn) {
  let t = null, sx = 0, sy = 0;
  el.addEventListener('touchstart', e => { const p = e.touches[0]; sx = p.clientX; sy = p.clientY; clearTimeout(t); t = setTimeout(() => { t = null; if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) {} fn(sx, sy); el.dataset.lp = '1'; setTimeout(() => delete el.dataset.lp, 500); }, 520); }, { passive: true });
  el.addEventListener('touchmove', e => { const p = e.touches[0]; if (Math.abs(p.clientX - sx) > 8 || Math.abs(p.clientY - sy) > 8) clearTimeout(t); }, { passive: true });
  el.addEventListener('touchend', () => clearTimeout(t));
  el.addEventListener('contextmenu', e => { e.preventDefault(); fn(e.clientX, e.clientY); });
  el.addEventListener('click', e => { if (el.dataset.lp) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
}
function noteMenu(n, x, y) {
  const items = n.deleted ? [['♻️ Restaurar', () => noteAction('restore', n)], ['❌ Borrar para siempre', () => noteAction('purge', n)]] : [
    [n.fav ? '☆ Quitar de favoritas' : '⭐ Favorita', () => { n.fav = !n.fav; touchNote(n, false); renderAll(); }],
    [n.locked ? '🔓 Quitar modo discurso' : '🎤 Modo discurso', () => { n.locked = !n.locked; touchNote(n, false); renderAll(); if (n.id === curId) applyLock(); }],
    ['📁 Mover a carpeta…', () => noteAction('move', n)], ['⧉ Duplicar', () => noteAction('dup', n)],
    ['📝 Exportar (.md)', () => noteAction('md', n)], '-', ['🗑 Mover a la papelera', () => noteAction('del', n)]];
  showMenu(items, x, y);
}

// ---------- Pestaña Buscar: notas + Biblia ----------
let bibleNorm = null, sqT = null;
$('sq').addEventListener('input', () => { clearTimeout(sqT); sqT = setTimeout(renderSearch, 200); });
function renderSearch() {
  const q = $('sq').value.trim(), box = $('sRes');
  if (!q) { box.innerHTML = '<div class="xhint">Escribe para buscar en tus notas y en la Biblia.<br>También puedes escribir una cita, por ejemplo <b>Juan 3:16</b>.</div>'; return; }
  let h = ''; const r = refFromString(q);
  if (r) h += `<div class="xsec">TEXTO BÍBLICO</div><div class="xverse"><b>${esc(refLabel(r))}</b><div>${versesHTML(r)}</div><div class="xbtns"><button class="btn" data-a="copy">Copiar</button><button class="btn p" data-a="chap">Ver capítulo</button></div></div>`;
  const nq = norm(q), notes = liveNotes().filter(n => norm(n.title + ' ' + textOf(n.html)).includes(nq)).sort((a, b) => b.updated - a.updated).slice(0, 40);
  h += `<div class="xsec">NOTAS (${notes.length})</div>` + (notes.length ? notes.map(n => { const t = textOf(n.html), i = norm(t).indexOf(nq);
      return `<div class="n xn" data-id="${n.id}"><b>${esc(n.title || 'Sin título')}</b><p>${esc(i > 30 ? '…' + t.slice(i - 25, i + 110) : t.slice(0, 130)) || 'Sin contenido'}</p><i><span>${fmtDate(n.updated)}</span><span>${n.folder ? esc(folderPath(n.folder)) : ''}</span></i></div>`; }).join('') : '<div class="xhint">Ninguna nota tiene ese texto.</div>');
  if (hasBible() && nq.length >= 3 && !r) {
    if (!bibleNorm) { bibleNorm = []; B.forEach((b, bi) => b.c.forEach((c, ci) => c.forEach((v, vi) => { if (v) bibleNorm.push([bi, ci + 1, vi + 1, norm(v)]); }))); }
    const hits = []; for (const e of bibleNorm) { if (e[3].includes(nq)) { hits.push(e); if (hits.length >= 30) break; } }
    h += `<div class="xsec">EN LA BIBLIA${hits.length >= 30 ? ' (primeros 30)' : ` (${hits.length})`}</div>` + (hits.length ? hits.map(([bi, c, v]) =>
      `<button class="xbib" data-b="${bi}" data-c="${c}" data-v="${v}"><b>${esc(B[bi].n)} ${c}:${v}</b> ${esc(B[bi].c[c - 1][v - 1]).slice(0, 160)}</button>`).join('') : '<div class="xhint">No aparece en la Biblia.</div>');
  }
  box.innerHTML = h;
  box.querySelectorAll('.xn').forEach(el => el.onclick = () => { openNote(el.dataset.id); if (isMobile()) goMobile('edit'); });
  box.querySelectorAll('.xbib').forEach(el => el.onclick = () => openReader(+el.dataset.b, +el.dataset.c, [+el.dataset.v]));
  const cp = box.querySelector('[data-a="copy"]'); if (cp) cp.onclick = () => { copyText(versesPlain(r)); toast('Texto copiado'); };
  const ch = box.querySelector('[data-a="chap"]'); if (ch) ch.onclick = () => openReader(r.book, r.segs[0].c, r.segs[0].v);
}

// ---------- Pestaña Biblia ----------
function renderBiblePane() {
  if (!hasBible()) { $('pbText').innerHTML = '<div class="xhint">La Biblia se descarga al conectarte por primera vez.</div>'; return; }
  const pos = SET.bpos || [42, 1]; let [bi, ch] = pos;
  const draw = () => { SET.bpos = [bi, ch]; saveSettings();
    $('pbBook').innerHTML = B.map((b, i) => `<option value="${i}" ${i === bi ? 'selected' : ''}>${esc(b.n)}</option>`).join('');
    $('pbCh').innerHTML = B[bi].c.map((_, k) => `<option value="${k + 1}" ${k + 1 === ch ? 'selected' : ''}>${k + 1}</option>`).join('');
    $('pbText').innerHTML = `<h3 class="pbh">${esc(B[bi].n)} ${ch}</h3>` + B[bi].c[ch - 1].map((t, k) => t ? `<p><sup>${k + 1}</sup>${esc(t)}</p>` : '').join('');
    $('paneBiblia').querySelector('.xbody').scrollTop = 0; };
  $('pbBook').onchange = e => { bi = +e.target.value; ch = 1; draw(); };
  $('pbCh').onchange = e => { ch = +e.target.value; draw(); };
  $('pbPrev').onclick = () => { if (ch > 1) ch--; else if (bi > 0) { bi--; ch = B[bi].c.length; } draw(); };
  $('pbNext').onclick = () => { if (ch < B[bi].c.length) ch++; else if (bi < 65) { bi++; ch = 1; } draw(); };
  draw();
}

// ---------- Pestaña Yo (ajustes) ----------
function renderYo() {
  const u = (AUTH && AUTH.user) || {}, admin = !!u.is_admin;
  const row = (c, i, t, v, a) => `<button class="gr" data-a="${a}"><span class="gi" style="background:${c}">${i}</span><span class="gt">${t}</span><span class="gv">${v}</span></button>`;
  $('yoBody').innerHTML = `
    <div class="me"><span class="av">${esc((u.name || u.username || '?').trim()[0] || '?').toUpperCase()}</span><div><b>${esc(u.name || u.username || '')}</b><small>${esc($('stLeft').textContent)}</small></div></div>
    <div class="xsec">APARIENCIA</div><div class="grp">${row('#334155', '◐', 'Tema', SET.dark ? 'Oscuro' : 'Claro', 'theme')}${row('#334155', 'Aa', 'Tamaño de letra', `<span class="zb" data-z="-1">A−</span> ${Math.round((SET.zoom || 1) * 100)}% <span class="zb" data-z="1">A+</span>`, 'none')}</div>
    <div class="xsec">MIS NOTAS</div><div class="grp">${row('#0ea5e9', '💾', 'Respaldo, exportar e importar', '›', 'backup')}${row('#64748b', '🔄', 'Sincronizar ahora', '›', 'sync')}</div>
    ${admin ? `<div class="xsec">ADMINISTRACIÓN</div><div class="grp">${row('#8b5cf6', '👥', 'Usuarios', '›', 'users')}${row('#3b82f6', '⬆︎', 'Actualizaciones', APP_V + ' ›', 'updates')}</div>` : ''}
    <div class="xsec">CUENTA</div><div class="grp">${row('#475569', '🔑', 'Cambiar contraseña', '›', 'pass')}${row('#ef4444', '⎋', 'Cerrar sesión', '', 'logout')}</div>
    <button class="credit" data-a="credits">JW Notas ${esc(APP_V)} · Diseñado con <span style="color:#e0245e">♥</span> por AXTI Sistemas</button>`;
  $('yoBody').querySelectorAll('[data-a]').forEach(b => b.onclick = e => {
    const z = e.target.closest('.zb'); if (z) { zoomBy(+z.dataset.z * 0.1); renderYo(); return; }
    const a = b.dataset.a;
    if (a === 'theme') { SET.dark = !SET.dark; applySettings(); saveSettings(); renderYo(); }
    if (a === 'backup') $('btnBackup').click();
    if (a === 'sync') { sync(); toast('Sincronizando…'); setTimeout(renderYo, 1500); }
    if (a === 'users') adminPanel(); if (a === 'updates') updatesPanel(); if (a === 'pass') changePassword(); if (a === 'logout') logout(); if (a === 'credits') showCredits();
  });
}

// ---------- Barra de formato sobre el teclado (celular) ----------
const mfmt = $('mfmt'); let mfmtT = null;
function placeMfmt() { const vv = window.visualViewport; const off = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0; mfmt.style.bottom = off + 'px'; }
function showMfmt() { if (!isMobile() || ed.contentEditable !== 'true') return; clearTimeout(mfmtT); placeMfmt(); mfmt.classList.add('show'); document.body.classList.add('kb'); }
function hideMfmt() { mfmt.classList.remove('show'); document.body.classList.remove('kb'); }
ed.addEventListener('focus', showMfmt); ed.addEventListener('blur', () => { mfmtT = setTimeout(hideMfmt, 250); });
if (window.visualViewport) { visualViewport.addEventListener('resize', () => mfmt.classList.contains('show') && placeMfmt()); visualViewport.addEventListener('scroll', () => mfmt.classList.contains('show') && placeMfmt()); }
mfmt.addEventListener('pointerdown', e => e.preventDefault());
mfmt.addEventListener('mousedown', e => e.preventDefault());
mfmt.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; clearTimeout(mfmtT); const m = b.dataset.m, r = b.getBoundingClientRect();
  if (m === 'aa') { showMenu([['Texto normal', () => exec('formatBlock', '<p>')], ['Título 1', () => exec('formatBlock', '<h1>')], ['Título 2', () => exec('formatBlock', '<h2>')], ['Título 3', () => exec('formatBlock', '<h3>')],
      ['❝ Cita', () => exec('formatBlock', '<blockquote>')], '-', ['Tachado', () => exec('strikeThrough')], ['Incisos a, b, c', () => { $('olType').value = 'lower-alpha'; $('olType').onchange({ target: $('olType') }); }],
      ['Incisos i, ii, iii', () => { $('olType').value = 'lower-roman'; $('olType').onchange({ target: $('olType') }); }], ['⇥ Sangría (sub-inciso)', () => exec('indent')], ['⇤ Quitar sangría', () => exec('outdent')], '-', ['⌫ Quitar formato', () => exec('removeFormat')]], r.left, r.top - 330); return; }
  if (m === 'hl') { $('btnHl').click(); const mr = menu.getBoundingClientRect(); menu.style.top = Math.max(8, r.top - mr.height - 8) + 'px'; menu.style.left = Math.max(8, Math.min(r.left - 40, innerWidth - mr.width - 8)) + 'px'; return; }
  if (m === 'check') { $('btnCheck').click(); return; } if (m === 'tag') { $('btnTag').click(); return; } if (m === 'verse') { $('btnInsertVerse').click(); return; }
  if (m === 'insertUnorderedList' || m === 'insertOrderedList') { document.querySelector(`.bar [data-cmd="${m}"]`).click(); return; }
  exec(m);
});

/* =====================================================================
   ARRANQUE
   ===================================================================== */
(async function init() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js?v=' + APP_V).catch(() => {});
  }
  try { await DB.open(); } catch (e) { document.body.innerHTML = '<p style="padding:30px;font-family:sans-serif">Este navegador no permite guardar datos (¿modo privado?). Abre JW Notas en una ventana normal.</p>'; return; }
  SET = Object.assign(SET, await DB.get('settings').catch(() => null) || {});
  S = await DB.get('state').catch(() => null) || S;
  AUTH = await DB.get('auth').catch(() => null);
  applySettings(); renderAll(); openNote(firstInView()); renderTimer();
  $('verNum').textContent = APP_V;
  $('verBox').onclick = showCredits;
  // iPad / app instalada: dejar espacio arriba para el reloj y los botones de ventana de iPadOS
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  document.body.classList.toggle('pwa', standalone); document.body.classList.toggle('ipad', DEVICE === 'iPad');
  document.body.classList.toggle('touch', DEVICE === 'iPad' || matchMedia('(pointer: coarse)').matches);
  markTab('notas'); renderAll();
    if (isMobile()) goMobile('list');
  if (!AUTH || !AUTH.token) { showLogin(); if (AUTH && AUTH.user) $('lUser').value = AUTH.user.username; AUTH = null; return; }
  renderUser(); updateSyncLabel();
  loadBible(); checkVersion();
  await sync();
  setTimeout(autoCheckUpdates, 1500);
  if (!curId) openNote(firstInView());
})();
