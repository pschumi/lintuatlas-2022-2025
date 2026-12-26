'use strict';
const A = window.ATLAS, $ = id => document.getElementById(id);
const HAKKI = 'BirdLife Lohja-Siuntio ry';
const CAT = { D: 'Varma pesintä', C: 'Todennäköinen pesintä', B: 'Mahdollinen pesintä', A: 'Epätodennäköinen pesintä' };
const GRADE = ['ei havaintoja', 'satunnaishavaintoja', 'välttävä', 'tyydyttävä', 'hyvä', 'erinomainen'];
const INDEX = {
  10: 'havaittu, ei viittaa pesintään', 20: 'yksittäinen lintu sopivassa ympäristössä', 30: 'pari sopivassa ympäristössä',
  40: 'koiras pysyvällä reviirillä', 50: 'naaras tai pari samalla paikalla eri päivinä', 60: 'pesintään vahvasti viittaava havainto',
  61: 'käy usein todennäköisellä pesäpaikalla', 62: 'rakentaa pesää', 63: 'varoittelee', 64: 'houkuttelee pois pesältä',
  65: 'hyökkäilee', 66: 'pesä, jossa tuoretta materiaalia', 70: 'epäsuora todiste varmasta pesinnästä', 71: 'käytetty pesä tai munankuoria',
  72: 'menee pesään tai poistuu pesästä', 73: 'lentopoikue tai untuvikkoja', 74: 'kantaa ruokaa poikasille', 75: 'hautova emo',
  80: 'suora todiste varmasta pesinnästä', 81: 'pesä, jossa poikasten ääntä', 82: 'pesä, jossa munia tai poikasia'
};
const BINS = [[1, 39], [40, 69], [70, 89], [90, 109], [110, 999]];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = n => n.toLocaleString('fi-FI');
const pct = (n, of) => (100 * n / of).toLocaleString('fi-FI', { maximumFractionDigits: 1 }) + ' %';

const hakkiNo = A.societies.indexOf(HAKKI);
const squares = A.squares.map(([n, e, name, muni, soc, sum, grade], i) =>
  ({ i, id: n + ':' + e, n, e, name, muni, soc, sum, grade, x: e * 10 - 3000, y: 7770 - n * 10, hakki: soc === hakkiNo, species: 0 }));
const hakki = squares.filter(s => s.hakki);

const indexAt = (t, i) => { const c = t.d.charCodeAt(i); return c === 46 ? 0 : A.indices[c - 97]; };
const catOf = ix => !ix ? '' : ix < 20 ? 'A' : ix < 40 ? 'B' : ix < 70 ? 'C' : 'D';
const taxa = A.taxa;
for (const t of taxa) {
  t.all = { A: 0, B: 0, C: 0, D: 0 }; t.hk = { A: 0, B: 0, C: 0, D: 0 };
  for (const s of squares) {
    const c = catOf(indexAt(t, s.i));
    if (!c) continue;
    t.all[c]++; if (s.hakki) t.hk[c]++;
    if (c !== 'A' && t.species) s.species++;
  }
  t.nAll = t.all.B + t.all.C + t.all.D; t.nHk = t.hk.B + t.hk.C + t.hk.D;
  t.key = [t.fi, t.sci, t.sv, t.en].join('|').toLowerCase();
}

const state = { taxon: null, hakki: false, square: null };

/* ---------- map ---------- */
const svg = $('map'), cells = $('cells');
$('land').setAttribute('d', A.border); $('border').setAttribute('d', A.border);
for (const s of squares) {
  const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  r.setAttribute('x', s.x); r.setAttribute('y', s.y); r.setAttribute('width', 10); r.setAttribute('height', 10);
  r.dataset.i = s.i; s.el = r; cells.append(r);
}
{ // outline only the outer edges of the Hakki area
  const has = new Set(hakki.map(s => s.id));
  const outline = hakki.map(({ n, e, x, y }) =>
    (has.has((n + 1) + ':' + e) ? '' : `M${x} ${y}h10`) + (has.has((n - 1) + ':' + e) ? '' : `M${x} ${y + 10}h10`) +
    (has.has(n + ':' + (e - 1)) ? '' : `M${x} ${y}v10`) + (has.has(n + ':' + (e + 1)) ? '' : `M${x + 10} ${y}v10`)).join('');
  $('hakkihalo').setAttribute('d', outline); $('hakkiline').setAttribute('d', outline);
}
function boundsOf(list, pad) {
  const x = Math.min(...list.map(s => s.x)) - pad, y = Math.min(...list.map(s => s.y)) - pad;
  return { x, y, w: Math.max(...list.map(s => s.x)) + 10 + pad - x, h: Math.max(...list.map(s => s.y)) + 10 + pad - y };
}
const FULL = boundsOf(squares, 15);
let view = { ...FULL };
const setView = v => { view = v; svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`); };
function zoomBy(f, px, py) {
  const w = Math.min(FULL.w * 1.5, Math.max(40, view.w * f)); f = w / view.w;
  px ??= view.x + view.w / 2; py ??= view.y + view.h / 2;
  setView({ x: px - (px - view.x) * f, y: py - (py - view.y) * f, w, h: view.h * f });
}
const toMap = ev => new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
svg.addEventListener('wheel', ev => { ev.preventDefault(); const p = toMap(ev); zoomBy(ev.deltaY > 0 ? 1.2 : 1 / 1.2, p.x, p.y); }, { passive: false });

const pointers = new Map(); let moved = false;
svg.addEventListener('pointerdown', ev => { if (!pointers.size) moved = false; pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY }); });
svg.addEventListener('pointermove', ev => {
  const p = pointers.get(ev.pointerId);
  if (!p) return showTip(ev);
  if (!moved && Math.hypot(ev.clientX - p.x0, ev.clientY - p.y0) < 5) return;
  if (!moved) { moved = true; svg.classList.add('drag'); $('tip').hidden = true; }
  svg.setPointerCapture(ev.pointerId);
  const k = 1 / svg.getScreenCTM().a, other = [...pointers].find(([id]) => id !== ev.pointerId)?.[1];
  if (other) { // pinch
    const before = Math.hypot(p.x - other.x, p.y - other.y), after = Math.hypot(ev.clientX - other.x, ev.clientY - other.y);
    const c = toMap({ clientX: other.x, clientY: other.y }); if (after > 10) zoomBy(before / after, c.x, c.y);
  } else setView({ ...view, x: view.x - (ev.clientX - p.x) * k, y: view.y - (ev.clientY - p.y) * k });
  p.x = ev.clientX; p.y = ev.clientY;
});
const drop = ev => { pointers.delete(ev.pointerId); svg.classList.remove('drag'); };
svg.addEventListener('pointercancel', drop);
svg.addEventListener('pointerup', ev => {
  const wasDown = pointers.has(ev.pointerId); drop(ev);
  if (wasDown && !moved && ev.target.dataset.i) selectSquare(squares[ev.target.dataset.i]);
});
svg.addEventListener('pointerleave', ev => { if (!moved) pointers.delete(ev.pointerId); $('tip').hidden = true; });

function resultText(s) {
  if (!state.taxon) return `${s.species} pesivää lajia`;
  const ix = indexAt(state.taxon, s.i);
  return ix ? `${CAT[catOf(ix)]} (${ix}: ${INDEX[ix]})` : 'Ei havaintoa';
}
function showTip(ev) {
  const tip = $('tip'), i = ev.target.dataset.i;
  if (i === undefined) { tip.hidden = true; return; }
  const s = squares[i], box = $('mapwrap').getBoundingClientRect();
  tip.innerHTML = `<b>${s.id} ${esc(s.name)}</b><br>${esc(s.muni)}<br>${esc(resultText(s))}<br><span class="muted">Selvitysaste: ${GRADE[s.grade]}</span>`;
  tip.hidden = false;
  const x = ev.clientX - box.left, y = ev.clientY - box.top;
  tip.style.left = (x + 14 + tip.offsetWidth > box.width ? Math.max(0, x - 14 - tip.offsetWidth) : x + 14) + 'px';
  tip.style.top = Math.max(0, Math.min(y + 14, box.height - tip.offsetHeight - 4)) + 'px';
}
function paintMap() {
  const t = state.taxon;
  for (const s of squares) {
    const c = t ? catOf(indexAt(t, s.i)) : s.species ? 'n' + (BINS.findIndex(b => s.species <= b[1]) + 1) : '';
    s.el.setAttribute('class', c);
  }
  $('hakkihalo').style.display = $('hakkiline').style.display = state.hakki ? '' : 'none';
  const q = state.square; $('selected').style.display = q ? '' : 'none';
  if (q) { $('selected').setAttribute('x', q.x); $('selected').setAttribute('y', q.y); }
  const item = (cls, text) => `<div><span class="sw ${cls}"></span>${text}</div>`;
  $('legend').innerHTML = (t ? `<b>${esc(t.fi)}, pesintä</b>` + Object.entries(CAT).map(([c, n]) => item(c, n.split(' ')[0])).join('') + item('none', 'Ei havaintoa')
    : '<b>Pesiviä lajeja ruudussa</b>' + BINS.map((b, i) => item('n' + (i + 1), b[1] > 900 ? b[0] + ' tai yli' : b[0] + '–' + b[1])).reverse().join('') + item('none', 'Ei pesimähavaintoja'))
    + (state.hakki ? item('hk', 'Hakin alue') : '');
}

/* ---------- species list ---------- */
function paintList() {
  const q = $('search').value.trim().toLowerCase(), only = $('onlyHakki').checked, sort = $('sort').value;
  const byHakki = state.hakki || only || sort === 'hakki';
  let rows = taxa.filter(t => t.key.includes(q) && (!only || t.nHk));
  if (sort === 'abc') rows.sort((a, b) => a.fi.localeCompare(b.fi, 'fi'));
  if (sort === 'many') rows.sort((a, b) => b.nAll - a.nAll);
  if (sort === 'hakki') rows.sort((a, b) => b.nHk - a.nHk || b.nAll - a.nAll);
  $('listunit').textContent = byHakki ? `Hakin ruutuja / ${hakki.length}` : 'Pesimäruutuja';
  const secret = q.length > 1 ? A.sensitive.filter(s => s.join('|').toLowerCase().includes(q)) : [];
  $('list').innerHTML = rows.map(t => `<button data-id="${t.id}" aria-pressed="${t === state.taxon}"><span><b>${esc(t.fi)}</b><i>${esc(t.sci)}</i></span><span class="num">${fmt(byHakki ? t.nHk : t.nAll)}</span></button>`).join('')
    + secret.map(s => `<p class="muted"><b>${esc(s[0])}</b> on sensitiivinen laji. Sen tietoja ei ole julkisessa aineistossa.</p>`).join('')
    + (rows.length || secret.length ? '' : '<p class="muted">Ei hakua vastaavia lajeja.</p>');
}

/* ---------- details ---------- */
const sqButton = s => `<button data-sq="${s.i}">${s.id} ${esc(s.name)}</button>`;
function squareHtml(s) {
  const found = taxa.map(t => ({ t, ix: indexAt(t, s.i) })).filter(r => r.ix).sort((a, b) => catOf(b.ix).localeCompare(catOf(a.ix)) || a.t.fi.localeCompare(b.t.fi, 'fi'));
  return `<div class="top"><h2>${s.id} ${esc(s.name)}</h2><button class="link" data-act="closeSquare">Sulje ruutu</button></div>
    <p>${esc(s.muni)} · ${esc(A.societies[s.soc])}</p>
    <p>${s.species} pesivää lajia. Selvitysaste: ${GRADE[s.grade]} (pesimävarmuussumma ${fmt(s.sum)}).</p>
    ${state.taxon ? `<p><b>${esc(state.taxon.fi)}:</b> ${esc(resultText(s))}</p>` : ''}
    <table><tr><th>Laji</th><th>Pesimävarmuus</th></tr>${found.map(({ t, ix }) =>
      `<tr><td><button data-id="${t.id}">${esc(t.fi)}</button></td><td><span class="sw ${catOf(ix)}"></span>${ix} ${INDEX[ix]}</td></tr>`).join('')}</table>`;
}
function taxonHtml(t) {
  const row = (c, name) => `<tr><td><span class="sw ${c}"></span>${name}</td><td class="num">${fmt(t.all[c])}</td><td class="num">${t.hk[c]}</td></tr>`;
  const noneAll = squares.length - t.nAll - t.all.A, noneHk = hakki.length - t.nHk - t.hk.A;
  return `<div class="top"><h2>${esc(t.fi)}</h2><button class="link" data-act="closeTaxon">Poista valinta</button></div>
    <p class="muted"><i>${esc(t.sci)}</i> · ${esc(t.sv)} · ${esc(t.en)}</p>
    <p>Pesintään viittaavia havaintoja <b>${fmt(t.nAll)}</b> ruudussa (${pct(t.nAll, squares.length)} Suomen atlasruuduista) ja Hakin alueella <b>${t.nHk}/${hakki.length}</b> ruudussa.</p>
    <table><tr><th>Ruutuja</th><th class="num">Suomi</th><th class="num">Hakki</th></tr>
    ${Object.entries(CAT).map(([c, n]) => row(c, n)).join('')}
    <tr><td><span class="sw none"></span>Ei havaintoa</td><td class="num">${fmt(noneAll)}</td><td class="num">${noneHk}</td></tr></table>
    <h3>Tulos Hakin ruuduissa</h3>
    <table><tr><th>Ruutu</th><th>Pesimävarmuus</th></tr>${hakki.map(s => {
      const ix = indexAt(t, s.i);
      return `<tr><td>${sqButton(s)}</td><td>${ix ? `<span class="sw ${catOf(ix)}"></span>${ix} ${INDEX[ix]}` : '<span class="muted">ei havaintoa</span>'}</td></tr>`;
    }).join('')}</table>
    <p class="muted">Puuttuva havainto ei todista lajin puuttumista: ruutujen selvitysaste vaihtelee.</p>`;
}
function overviewHtml() {
  const n = taxa.filter(t => t.species && t.nAll).length, nh = taxa.filter(t => t.species && t.nHk).length;
  return `<h2>Yleiskuva</h2>
    <p>Valitse laji listasta tai napsauta ruutua kartalla.</p>
    <p>Aineistossa on <b>${n}</b> lajia, joista on pesintään viittaava havainto. Hakin alueella niitä on <b>${nh}</b>.</p>
    <h3>Hakin ruudut (${HAKKI})</h3>
    <table><tr><th>Ruutu</th><th class="num">Lajeja</th><th>Selvitysaste</th></tr>${hakki.map(s =>
      `<tr><td>${sqButton(s)}</td><td class="num">${s.species}</td><td>${GRADE[s.grade]}</td></tr>`).join('')}</table>
    <p class="muted">Lajimäärissä ovat mukana mahdolliset, todennäköiset ja varmat pesinnät. Sensitiiviset lajit (${A.sensitive.length}) puuttuvat julkisesta aineistosta.</p>`;
}
function paintDetails() {
  $('details').innerHTML = state.square ? squareHtml(state.square) : state.taxon ? taxonHtml(state.taxon) : overviewHtml();
  $('details').scrollTop = 0;
}

/* ---------- actions ---------- */
function markList() { for (const b of $('list').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.id === state.taxon?.id); }
function selectTaxon(t) {
  state.taxon = t; state.square = null;
  history.replaceState(null, '', t ? '#' + t.id : location.pathname + location.search);
  markList(); paintMap(); paintDetails();
}
function selectSquare(s) { state.square = s; paintMap(); paintDetails(); }

$('list').addEventListener('click', ev => {
  const id = ev.target.closest('button')?.dataset.id;
  if (id) selectTaxon(state.taxon?.id === id ? null : taxa.find(t => t.id === id));
});
$('details').addEventListener('click', ev => {
  const d = ev.target.closest('button')?.dataset; if (!d) return;
  if (d.sq) selectSquare(squares[d.sq]);
  else if (d.id) selectTaxon(taxa.find(t => t.id === d.id));
  else if (d.act === 'closeSquare') selectSquare(null);
  else if (d.act === 'closeTaxon') selectTaxon(null);
});
$('hakki').addEventListener('change', ev => { state.hakki = ev.target.checked; paintMap(); paintList(); });
$('search').addEventListener('input', paintList);
$('sort').addEventListener('change', paintList);
$('onlyHakki').addEventListener('change', paintList);
$('in').onclick = () => zoomBy(1 / 1.5); $('out').onclick = () => zoomBy(1.5);
$('full').onclick = () => setView({ ...FULL });
$('toHakki').onclick = () => { setView(boundsOf(hakki, 15)); if (!state.hakki) $('hakki').click(); };

state.hakki = $('hakki').checked; // browsers may restore the checkbox on reload
state.taxon = taxa.find(t => '#' + t.id === location.hash) || null;
setView({ ...FULL }); paintMap(); paintList(); paintDetails();
