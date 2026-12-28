'use strict';

function ensureFeatures(s) {
  if (!s.setDetails || typeof s.setDetails !== 'object' || Array.isArray(s.setDetails)) s.setDetails = {};
  if (!s.restTimes || typeof s.restTimes !== 'object' || Array.isArray(s.restTimes)) s.restTimes = {};
  if (!Array.isArray(s.history)) s.history = [];
  if (!Array.isArray(s.favorites)) s.favorites = [];
  if (!Array.isArray(s.recent)) s.recent = [];
  if (!Array.isArray(s.measurements)) s.measurements = [];
  if (!s.videos || typeof s.videos !== 'object' || Array.isArray(s.videos)) s.videos = {};
  if (!s.checks || typeof s.checks !== 'object' || Array.isArray(s.checks)) s.checks = {};
}
ensureFeatures(state);

const featureStyle = document.createElement('style');
featureStyle.textContent = `
.tabs{grid-template-columns:repeat(5,1fr)}
.tabs button{font-size:10px}
.library-card-main{flex-direction:row;min-width:0}
.library-card-main .exercise-name{min-width:0;flex:1;text-align:left;overflow-wrap:anywhere}
.library-card-main .library-thumbnail{order:1}
.library-thumbnail img{width:calc((100% - 3px)/2);object-fit:contain}
.library-thumbnail.single img{width:100%}
.library-card-actions{flex-shrink:0}
.library-card[hidden]{display:none}
.library-card .favorite{padding:5px;color:#facc15}
.set-details{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-top:6px}
.set-details label{font-size:11px;color:var(--muted);min-width:0}
.set-details input{padding:5px;margin:2px 0;width:100%;font-size:13px}
.rest-setting{display:flex;align-items:center;gap:7px;margin-top:6px}
.rest-setting input{width:64px;padding:5px;margin:0}
.feature-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.history-entry{margin-top:8px}
.history-entry ul{padding-left:20px;margin-bottom:0}
.calendar-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;margin-top:8px}
.calendar-grid button{padding:7px 0;background:var(--surface2);border-radius:8px}
.calendar-grid button.has-workout{outline:2px solid var(--green)}
.calendar-grid button.selected{background:var(--blue)}
.feature-note{font-size:12px;color:var(--muted)}
.measurement-pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.measurement-pair label{display:block}
.measurement-pair input{margin-top:3px}
.progress-hero{background:linear-gradient(135deg,#172b46,#142033 58%,#172b46);border:1px solid #31527a;border-radius:16px;padding:14px;margin-bottom:10px}
.progress-hero .eyebrow{color:#93c5fd;font-size:10px;font-weight:800;letter-spacing:1.2px}
.progress-hero h2{font-size:18px;margin:3px 0}
.progress-summary{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:9px}
.progress-summary>div{background:#0b122066;border:1px solid #ffffff16;border-radius:10px;padding:9px}
.progress-summary b,.progress-summary span{display:block}
.progress-summary b{font-size:15px}
.progress-summary span{font-size:10px;color:#bdc9dc}
.measurement-entry>summary{list-style:none;cursor:pointer;font-weight:700}
.measurement-entry>summary::-webkit-details-marker,.measurement-record>summary::-webkit-details-marker{display:none}
.measurement-entry[open]>summary{margin-bottom:10px}
.measurement-record>summary{list-style:none;cursor:pointer}
.measurement-record-summary{display:flex;flex-direction:column;gap:3px}
.measurement-record-summary span{font-size:11px;color:var(--muted)}
.measurement-record .feature-note{margin-bottom:8px}
.measurement-chart{padding:13px;margin-bottom:11px}
.measurement-chart select{margin:8px 0 2px}
.measurement-chart svg{display:block;width:100%;height:auto;overflow:visible}
.measurement-chart .chart-grid{stroke:#334155;stroke-width:1}
.measurement-chart .chart-line{fill:none;stroke:#60a5fa;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.measurement-chart .chart-point{fill:#bfdbfe;stroke:#2563eb;stroke-width:2}
.measurement-chart .chart-label{fill:#9aa7bd;font:10px system-ui,Roboto,Arial,sans-serif}
.measurement-change{font-size:12px;color:var(--muted);margin:7px 0 0}
.measurement-change strong{color:var(--text)}
.measurement-empty{font-size:12px;color:var(--muted);margin:10px 0 2px}
.program-tab-wrap,.day-chip-wrap{display:inline-flex;align-items:center;gap:3px;flex:0 0 auto}
.delete-chip{padding:5px 8px;color:#fca5a5;border:1px solid var(--border);border-radius:9px;background:var(--surface2)}
.program-add-workout{width:100%;margin:4px 0 10px}
.history-entry .row{align-items:flex-start;gap:10px}
.history-entry .row>b{flex:1}
.history-cancel{min-width:28px;padding:1px 8px;color:#ef4444;font-size:18px;line-height:1}
`;
document.head.append(featureStyle);

function detailKey(d, name, index, setNumber) {
  const occurrence = d.exercises.slice(0, index).filter(x => x === name).length;
  return JSON.stringify([activeProgramId, d.id, name, occurrence, setNumber]);
}
function detailPrefix(d) {
  return JSON.stringify([activeProgramId, d.id]).slice(0, -1) + ',';
}
function clearExerciseDetails(d) {
  const prefix = detailPrefix(d);
  Object.keys(state.setDetails).forEach(k => { if (k.indexOf(prefix) === 0) delete state.setDetails[k]; });
}
function snapshotDetails(d) {
  return d.exercises.map((name, i) => Array.from({length: 4}, (_, j) => state.setDetails[detailKey(d, name, i, j + 1)]));
}
function restoreDetails(d, rows) {
  clearExerciseDetails(d);
  d.exercises.forEach((name, i) => rows[i].forEach((value, j) => {
    if (value) state.setDetails[detailKey(d, name, i, j + 1)] = value;
  }));
}
const baseMoveExerciseState = moveExerciseState;
moveExerciseState = function (d, from, to) {
  const rows = snapshotDetails(d);
  if (!baseMoveExerciseState(d, from, to)) return false;
  rows.splice(to, 0, rows.splice(from, 1)[0]);
  restoreDetails(d, rows);
  return true;
};
function removeExerciseAt(d, index) {
  const rows = snapshotDetails(d);
  const checked = d.exercises.map((_, i) => Array.from({length: 4}, (_, j) => !!state.checks[d.id + '|' + i + '|' + (j + 1)]));
  d.exercises.splice(index, 1); rows.splice(index, 1); checked.splice(index, 1);
  Object.keys(state.checks).forEach(k => { if (k.indexOf(d.id + '|') === 0) delete state.checks[k]; });
  checked.forEach((sets, i) => sets.forEach((done, j) => { if (done) state.checks[d.id + '|' + i + '|' + (j + 1)] = true; }));
  restoreDetails(d, rows);
}
function startRest(duration) {
  clearInterval(interval);
  seconds = duration;
  clock();
  document.getElementById('pause').textContent = 'Durdur';
  let end = Date.now() + seconds * 1000;
  interval = setInterval(() => {
    seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
    clock();
    if (seconds === 0) {
      clearInterval(interval);
      interval = null;
      toast('Dinlenme süresi doldu');
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
  }, 250);
}
document.querySelectorAll('[data-time]').forEach(button => {
  button.onclick = () => startRest(Number(button.dataset.time));
});
document.getElementById('pause').onclick = () => {
  if (interval) {
    clearInterval(interval);
    interval = null;
    document.getElementById('pause').textContent = 'Devam';
  } else if (seconds > 0) {
    startRest(seconds);
  }
};

const baseRenderProgram = renderProgram;
let addToActiveDay = false;
renderProgram = function () {
  baseRenderProgram();
  const programTabs = document.getElementById('programTabs');
  Array.from(programTabs.querySelectorAll('.program-tab:not(.program-add)')).forEach((tab, index) => {
    const program = state.programs[index];
    if (!program || !program.id.startsWith('custom-program-')) return;
    const remove = document.createElement('button');
    remove.className = 'delete-chip';
    remove.textContent = '×';
    remove.setAttribute('aria-label', program.name + ' programını sil');
    remove.onclick = () => deleteProgram(program.id);
    const wrapper = document.createElement('span');
    wrapper.className = 'program-tab-wrap';
    tab.before(wrapper); wrapper.append(tab, remove);
  });
  const dayStrip = document.getElementById('days');
  Array.from(dayStrip.querySelectorAll('.chip')).forEach((chip, index) => {
    const target = activeProgram().days[index];
    if (!target || !target.id.startsWith('custom-')) return;
    const remove = document.createElement('button');
    remove.className = 'delete-chip';
    remove.textContent = '×';
    remove.setAttribute('aria-label', target.name + ' gününü sil');
    remove.onclick = () => deleteDay(target.id);
    const wrapper = document.createElement('span');
    wrapper.className = 'day-chip-wrap';
    chip.before(wrapper); wrapper.append(chip, remove);
  });
  const d = day();
  if (!d) { addProgramExerciseButton(); return; }
  const workout = document.getElementById('workout');
  addProgramExerciseButton(workout);
  const complete = document.createElement('button');
  complete.className = 'primary';
  complete.textContent = 'Antrenmanı tamamla';
  complete.onclick = () => finishWorkout(d);
  workout.append(complete);
  workout.querySelectorAll('.exercise-card').forEach(card => {
    const i = Number(card.dataset.dragIndex);
    const name = d.exercises[i];
    const ex = names.find(item => item.name === name);
    if (!ex) return;
    const setButtons = card.querySelectorAll('.set');
    const grid = document.createElement('div');
    grid.className = 'set-details';
    for (let n = 1; n <= 4; n++) {
      const k = detailKey(d, name, i, n);
      const value = state.setDetails[k] || {};
      const label = document.createElement('label');
      label.textContent = n + '. set';
      for (const spec of [['weight', 'kg', 'decimal'], ['reps', 'tekrar', 'numeric']]) {
        const input = document.createElement('input');
        input.type = 'number';
        input.min = '0';
        input.step = spec[0] === 'weight' ? '0.5' : '1';
        input.inputMode = spec[2];
        input.placeholder = spec[1];
        input.setAttribute('aria-label', name + ' ' + n + '. set ' + spec[1]);
        input.value = value[spec[0]] == null ? '' : value[spec[0]];
        input.onchange = () => {
          if (input.value !== '' && (!Number.isFinite(Number(input.value)) || Number(input.value) < 0)) {
            toast('Geçerli bir değer girin');
            return;
          }
          const current = state.setDetails[k] || {};
          current[spec[0]] = input.value === '' ? null : Number(input.value);
          state.setDetails[k] = current;
          save();
        };
        label.append(input);
      }
      grid.append(label);
      const button = setButtons[n - 1];
      const originalClick = button.onclick;
      button.onclick = () => {
        const wasChecked = !!state.checks[d.id + '|' + i + '|' + n];
        originalClick();
        if (!wasChecked) startRest(Number(state.restTimes[ex.id] || 90));
      };
    }
    card.querySelector('.setrow').after(grid);
    const previous = [...state.history].reverse().flatMap(session => session.exercises || []).find(item => item.name === name);
    if (previous && previous.sets && previous.sets.length) {
      const note = document.createElement('div');
      note.className = 'feature-note';
      note.textContent = 'Önceki: ' + previous.sets.map(s => (s.weight == null ? '—' : s.weight + ' kg') + ' × ' + (s.reps == null ? '—' : s.reps)).join(' · ');
      grid.before(note);
    }
  });
};
function addProgramExerciseButton(parent) {
  const button = document.createElement('button');
  button.className = 'primary program-add-workout';
  button.textContent = '＋ Kütüphaneden hareket ekle';
  button.onclick = () => {
    if (!day()) { toast('Önce bu programa bir gün ekleyin'); openProgramTools('dayName'); return; }
    addToActiveDay = true;
    document.querySelector('[data-view="library"]').click();
    document.getElementById('search').focus();
  };
  (parent || document.getElementById('workout')).prepend(button);
}
function deleteDay(dayId) {
  const program = activeProgram();
  const index = program.days.findIndex(item => item.id === dayId);
  if (index < 0 || !dayId.startsWith('custom-')) return;
  const target = program.days[index];
  if (!confirm('“' + target.name + '” gününü ve bu güne ait set işaretlerini silmek istiyor musunuz?')) return;
  const previous = JSON.parse(JSON.stringify(state));
  const previousActiveDay = active;
  const deletingActiveDay = active === dayId;
  program.days.splice(index, 1);
  Object.keys(state.checks).forEach(k => { if (k.startsWith(dayId + '|')) delete state.checks[k]; });
  const detailPrefix = JSON.stringify([program.id, dayId]).slice(0, -1) + ',';
  Object.keys(state.setDetails).forEach(k => { if (k.startsWith(detailPrefix)) delete state.setDetails[k]; });
  if (deletingActiveDay || !program.days.some(item => item.id === active)) active = program.days[0]?.id || '';
  if (!save()) { state = previous; active = previousActiveDay; }
  renderProgram(); populate(document.getElementById('daySelect'));
}
function deleteProgram(programId) {
  if (!programId.startsWith('custom-program-')) return;
  const index = state.programs.findIndex(item => item.id === programId);
  if (index < 0) return;
  const target = state.programs[index];
  if (!confirm('“' + target.name + '” programı ve günleri silinsin mi? Antrenman geçmişi korunur.')) return;
  const previous = JSON.parse(JSON.stringify(state));
  const previousActiveProgramId = activeProgramId;
  const previousDay = active;
  target.days.forEach(d => {
    Object.keys(state.checks).forEach(k => { if (k.startsWith(d.id + '|')) delete state.checks[k]; });
    const prefix = JSON.stringify([programId, d.id]).slice(0, -1) + ',';
    Object.keys(state.setDetails).forEach(k => { if (k.startsWith(prefix)) delete state.setDetails[k]; });
  });
  state.programs.splice(index, 1);
  if (activeProgramId === programId) {
    activeProgramId = state.programs[0].id;
    active = state.programs[0].days[0]?.id || '';
  }
  if (!save()) { state = previous; activeProgramId = previousActiveProgramId; active = previousDay; }
  renderProgram(); populate(document.getElementById('daySelect'));
}

function finishWorkout(d) {
  const exercises = d.exercises.map((name, i) => ({
    name,
    sets: Array.from({length: 4}, (_, j) => {
      const n = j + 1;
      if (!state.checks[d.id + '|' + i + '|' + n]) return null;
      return state.setDetails[detailKey(d, name, i, n)] || {weight: null, reps: null};
    }).filter(Boolean)
  })).filter(item => item.sets.length);
  if (!exercises.length) { toast('Önce tamamladığınız setleri işaretleyin'); return; }
  if (!confirm('Antrenman geçmişe kaydedilsin ve bu günün setleri sıfırlansın mı?')) return;
  const before = JSON.parse(JSON.stringify(state));
  const checkPrefix = d.id + '|';
  const prefix = detailPrefix(d);
  state.history.push({
    date: new Date().toISOString(),
    program: activeProgram().name,
    day: d.name,
    exercises,
    programId: activeProgramId,
    dayId: d.id,
    checkSnapshot: Object.fromEntries(Object.entries(state.checks).filter(([key]) => key.startsWith(checkPrefix))),
    setDetailsSnapshot: Object.fromEntries(Object.entries(state.setDetails).filter(([key]) => key.startsWith(prefix)))
  });
  Object.keys(state.checks).forEach(k => { if (k.indexOf(d.id + '|') === 0) delete state.checks[k]; });
  Object.keys(state.setDetails).forEach(k => { if (k.indexOf(prefix) === 0) delete state.setDetails[k]; });
  if (!save()) { state = before; renderProgram(); return; }
  renderProgram(); renderHistory(); toast('Antrenman kaydedildi');
  if (window.fitRehberRefreshSharedData) window.fitRehberRefreshSharedData().catch(() => toast('Koçla eşitleme başarısız'));
}
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedHistoryDate = '';
function localDateKey(date) {
  return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
}
function renderHistory() {
  const list = document.getElementById('historyList');
  list.replaceChildren();
  const calendar = document.createElement('div'); calendar.className = 'card';
  const header = document.createElement('div'); header.className = 'row';
  const previous = document.createElement('button'); previous.className = 'smallbtn'; previous.textContent = '‹';
  previous.setAttribute('aria-label', 'Önceki ay');
  previous.onclick = () => { calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1); selectedHistoryDate = ''; renderHistory(); };
  const heading = document.createElement('b'); heading.textContent = calendarMonth.toLocaleDateString('tr-TR', {month:'long', year:'numeric'});
  const next = document.createElement('button'); next.className = 'smallbtn'; next.textContent = '›'; next.setAttribute('aria-label', 'Sonraki ay');
  next.onclick = () => { calendarMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1); selectedHistoryDate = ''; renderHistory(); };
  header.append(previous, heading, next); calendar.append(header);
  const grid = document.createElement('div'); grid.className = 'calendar-grid';
  ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'].forEach(day => { const span = document.createElement('span'); span.className = 'feature-note'; span.textContent = day; grid.append(span); });
  const offset = (calendarMonth.getDay() + 6) % 7;
  for (let i = 0; i < offset; i++) grid.append(document.createElement('span'));
  const dates = new Set(state.history.map(session => new Date(session.date)).filter(date => !Number.isNaN(date.getTime())).map(localDateKey));
  const lastDay = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
  for (let dayNumber = 1; dayNumber <= lastDay; dayNumber++) {
    const date = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), dayNumber), dateKey = localDateKey(date);
    const button = document.createElement('button'); button.textContent = dayNumber;
    if (dates.has(dateKey)) button.classList.add('has-workout');
    if (selectedHistoryDate === dateKey) button.classList.add('selected');
    button.setAttribute('aria-label', date.toLocaleDateString('tr-TR') + (dates.has(dateKey) ? ', antrenman var' : ''));
    button.onclick = () => { selectedHistoryDate = selectedHistoryDate === dateKey ? '' : dateKey; renderHistory(); };
    grid.append(button);
  }
  calendar.append(grid); list.append(calendar);
  const entries = [...state.history].reverse().filter(session => !selectedHistoryDate || localDateKey(new Date(session.date)) === selectedHistoryDate);
  if (!entries.length) { const empty = document.createElement('p'); empty.textContent = 'Bu seçimde tamamlanmış antrenman yok.'; list.append(empty); return; }
  entries.forEach(session => {
    const card = document.createElement('div'); card.className = 'card history-entry';
    const top = document.createElement('div'); top.className = 'row';
    const title = document.createElement('b');
    const date = new Date(session.date);
    title.textContent = (Number.isNaN(date.getTime()) ? session.date : date.toLocaleDateString('tr-TR')) + ' · ' + session.program + ' / ' + session.day;
    const cancel = document.createElement('button'); cancel.className = 'smallbtn danger history-cancel'; cancel.textContent = '×';
    cancel.setAttribute('aria-label', session.day + ' antrenman kaydını iptal et');
    cancel.title = 'Antrenmanı iptal et';
    cancel.onclick = () => cancelWorkout(session);
    const items = document.createElement('ul');
    (session.exercises || []).forEach(ex => {
      const li = document.createElement('li');
      li.textContent = ex.name + ': ' + (ex.sets || []).map(s => (s.weight == null ? '—' : s.weight + ' kg') + ' × ' + (s.reps == null ? '—' : s.reps)).join(', ');
      items.append(li);
    });
    top.append(title, cancel); card.append(top, items); list.append(card);
  });
}
function cancelWorkout(session) {
  const index = state.history.indexOf(session);
  if (index < 0) return;
  const program = state.programs.find(item => item.id === session.programId);
  const workoutDay = program?.days.find(item => item.id === session.dayId);
  const canRestore = !!(workoutDay && session.checkSnapshot && session.setDetailsSnapshot);
  if (!confirm(canRestore
    ? 'Bu antrenmanı iptal etmek istiyor musunuz? Kayıt silinir ve set işaretleri geri yüklenir.'
    : 'Bu antrenmanı iptal etmek istiyor musunuz?')) return;
  const previous = JSON.parse(JSON.stringify(state));
  state.history.splice(index, 1);
  if (canRestore) {
    const checkPrefix = session.dayId + '|';
    Object.entries(session.checkSnapshot).forEach(([key, value]) => {
      if (key.startsWith(checkPrefix) && !Object.prototype.hasOwnProperty.call(state.checks, key)) state.checks[key] = value;
    });
    const detailPrefix = JSON.stringify([session.programId, session.dayId]).slice(0, -1) + ',';
    Object.entries(session.setDetailsSnapshot).forEach(([key, value]) => {
      if (key.startsWith(detailPrefix) && !Object.prototype.hasOwnProperty.call(state.setDetails, key)) state.setDetails[key] = value;
    });
  }
  if (!save()) { state = previous; return; }
  renderHistory();
  if (canRestore) renderProgram();
  toast(canRestore ? 'Antrenman iptal edildi ve setler geri yüklendi' : 'Antrenman kaydı silindi');
}

let libraryMode = 'all', equipment = 'all';
function equipmentOf(name) {
  if (/dumbbell|goblet|hammer curl|arnold|lateral raise|front raise|shrug|zottman/i.test(name)) return 'Dambıl';
  if (/cable|pulldown|pushdown|face pull|crossover|pallof|wood chop|kickback/i.test(name)) return 'Kablo';
  if (/barbell|ez-bar|pendlay|rack pull|front squat|deadlift|landmine/i.test(name)) return 'Halter';
  if (/machine|leg press|leg curl|leg extension|pec deck/i.test(name)) return 'Makine';
  if (/plank|push-up|pull-up|crunch|raise|dips|dead bug|mountain|lunge|step-up|bridge|clamshell|nordic|toe touch|v-up|inverted row/i.test(name)) return 'Vücut ağırlığı';
  return 'Diğer';
}
const libraryOptions = document.getElementById('libraryOptions');
const modeSelect = document.createElement('select');
modeSelect.setAttribute('aria-label', 'Hareket listesi');
[['all','Tüm hareketler'],['favorites','Favoriler'],['recent','Son kullanılanlar']].forEach(([value, text]) => modeSelect.add(new Option(text, value)));
modeSelect.onchange = () => { libraryMode = modeSelect.value; renderLibrary(); };
const equipmentSelect = document.createElement('select');
equipmentSelect.setAttribute('aria-label', 'Ekipman filtresi');
[['all','Tüm ekipmanlar'],...['Dambıl','Kablo','Halter','Makine','Vücut ağırlığı','Diğer'].map(x => [x,x])].forEach(([value,text]) => equipmentSelect.add(new Option(text,value)));
equipmentSelect.onchange = () => { equipment = equipmentSelect.value; renderLibrary(); };
libraryOptions.append(modeSelect, equipmentSelect);
const baseRenderLibrary = renderLibrary;
renderLibrary = function () {
  baseRenderLibrary();
  const list = document.getElementById('catalog');
  const cards = Array.from(list.children);
  cards.forEach(card => {
    const title = card.querySelector('.exercise-name');
    const ex = names.find(item => title.textContent === item.name + ' · ' + item.category);
    if (!ex) return;
    const matchesMode = libraryMode === 'all' || (libraryMode === 'favorites' ? state.favorites.includes(ex.id) : state.recent.includes(ex.id));
    card.hidden = !matchesMode || (equipment !== 'all' && equipmentOf(ex.name) !== equipment);
    const add = card.querySelector('.library-card-actions .smallbtn:not(.favorite)');
    if (addToActiveDay && add) {
      add.textContent = '+ Bu güne ekle';
      add.onclick = () => {
        const target = day();
        if (!target) { addToActiveDay = false; toast('Önce programa bir gün ekleyin'); return; }
        target.exercises.push(ex.name);
        if (!save()) { target.exercises.pop(); return; }
        addToActiveDay = false;
        renderProgram();
        document.querySelector('[data-view="program"]').click();
        toast(ex.name + ' güne eklendi');
      };
    }
    const favorite = document.createElement('button'); favorite.className = 'smallbtn favorite';
    favorite.textContent = state.favorites.includes(ex.id) ? '★' : '☆';
    favorite.setAttribute('aria-label', ex.name + (state.favorites.includes(ex.id) ? ' favorilerden çıkar' : ' favorilere ekle'));
    favorite.onclick = () => {
      state.favorites = state.favorites.includes(ex.id) ? state.favorites.filter(id => id !== ex.id) : [...state.favorites, ex.id];
      save(); renderLibrary();
    };
    card.querySelector('.library-card-actions').prepend(favorite);
  });
  if (libraryMode === 'recent') cards.sort((a,b) => state.recent.indexOf(names.find(x => a.querySelector('.exercise-name').textContent === x.name + ' · ' + x.category)?.id) - state.recent.indexOf(names.find(x => b.querySelector('.exercise-name').textContent === x.name + ' · ' + x.category)?.id)).forEach(card => list.append(card));
  document.getElementById('count').textContent = cards.filter(card => !card.hidden).length + ' hareket gösteriliyor';
};
document.querySelectorAll('.tabs button').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.view === 'library') renderLibrary();
  else addToActiveDay = false;
}));
const baseOpenExercise = openExercise;
openExercise = function (ex) {
  state.recent = [ex.id, ...state.recent.filter(id => id !== ex.id)].slice(0, 15);
  save();
  document.getElementById('modalVisual').classList.remove('saved-media', 'motion');
  baseOpenExercise(ex);
  const saved = state.videos[ex.id] || '';
  if (ex.id !== 'hyperextension' && !/\.gif(?:$|\?)/i.test(saved)) {
    const label = document.querySelector('#modalVisual .motion-label');
    if (label) label.remove();
    document.getElementById('modalVisual').classList.remove('motion');
  }
  if ((exerciseImageMap[ex.id] || [])[0]?.startsWith('exercise-images/real/') && !/\.(gif|mp4|webm)(?:$|\?)/i.test(saved)) {
    const link = document.querySelector('#modalCredit a');
    if (link) {
      link.href = 'https://github.com/ArelliGoutham/exercise-database/blob/main/ATTRIBUTION.md';
      link.textContent = 'Görsel kaynakları ve lisans bilgisi';
    }
  }
  const guide = document.getElementById('modalGuide');
  guide.textContent = 'Hareketi kontrollü ve ağrısız aralıkta yapın. Nefesinizi tutmayın; yükü formunuzu koruyabileceğiniz seviyede seçin. Ağrı hissederseniz durun. Görselleri hareketin adıyla karşılaştırın; benzer bir varyasyon gösteriyor olabilir.';
};
document.getElementById('saveVideo').onclick = () => {
  if (!modalEx) return;
  const url = document.getElementById('videoUrl').value.trim();
  if (url && !/^https?:\/\//i.test(url)) { toast('http:// veya https:// bağlantısı girin'); return; }
  state.videos[modalEx.id] = url;
  save(); openExercise(modalEx); toast('Bağlantı kaydedildi');
};
document.querySelector('[data-view="history"]').addEventListener('click', renderHistory);

const measurementFields = [
  ['weight', 'Kilo (kg)'], ['waist', 'Bel (cm)'], ['chest', 'Göğüs (cm)'],
  ['shoulder', 'Omuz (cm)'], ['hips', 'Kalça (cm)']
];
const measurementPairs = [
  [['armLeft', 'Sol kol (cm)'], ['armRight', 'Sağ kol (cm)']],
  [['legLeft', 'Sol bacak (cm)'], ['legRight', 'Sağ bacak (cm)']]
];
const measurementDisplayFields = [
  ...measurementFields,
  ...measurementPairs.flat(),
  ['arm', 'Kol (eski kayıt)'], ['thigh', 'Bacak (eski kayıt)']
];
let selectedMeasurementMetric = 'weight';
const measurementTrackedFields = [...measurementFields, ...measurementPairs.flat()];
function measurementHistory() {
  return state.measurements
    .map((item, index) => ({item, index}))
    .filter(({item}) => item && typeof item.date === 'string' && item.values && typeof item.values === 'object')
    .sort((a, b) => a.item.date.localeCompare(b.item.date) || a.index - b.index);
}
function renderMeasurementProgress(content, entries) {
  const hero = document.createElement('section'); hero.className = 'progress-hero';
  const eyebrow = document.createElement('div'); eyebrow.className = 'eyebrow'; eyebrow.textContent = 'FITCREW · KİŞİSEL TAKİP';
  const title = document.createElement('h2'); title.textContent = 'Ölçü gelişimin';
  const summary = document.createElement('div'); summary.className = 'progress-summary';
  const latest = entries[entries.length - 1]?.item;
  [[String(entries.length), 'ölçüm kaydı'], [latest ? latest.date : 'Henüz yok', 'son kayıt']].forEach(([value, label]) => {
    const item = document.createElement('div');
    const strong = document.createElement('b'); strong.textContent = value;
    const caption = document.createElement('span'); caption.textContent = label;
    item.append(strong, caption); summary.append(item);
  });
  hero.append(eyebrow, title, summary); content.append(hero);

  const chart = document.createElement('section'); chart.className = 'card measurement-chart';
  const chartHeading = document.createElement('b'); chartHeading.textContent = 'Ölçü trendin';
  const metric = document.createElement('select'); metric.setAttribute('aria-label', 'Trend grafiği için ölçü seçin');
  measurementTrackedFields.forEach(([key, label]) => metric.add(new Option(label, key)));
  if (!measurementTrackedFields.some(([key]) => key === selectedMeasurementMetric)) selectedMeasurementMetric = 'weight';
  metric.value = selectedMeasurementMetric;
  metric.onchange = () => { selectedMeasurementMetric = metric.value; renderMeasurements(); };
  chart.append(chartHeading, metric);
  const field = measurementTrackedFields.find(([key]) => key === selectedMeasurementMetric);
  const points = entries.map(({item}) => ({
    date: item.date,
    value: item.values[selectedMeasurementMetric]
  })).filter(point => Number.isFinite(point.value) && point.value > 0);
  if (points.length < 2) {
    const empty = document.createElement('p'); empty.className = 'measurement-empty';
    empty.textContent = points.length
      ? 'Trend grafiği için bu ölçüye bir kayıt daha ekle.'
      : 'Bu ölçü için henüz kayıt yok. İlk ölçümünü ekleyerek takibe başla.';
    chart.append(empty);
  } else {
    const width = 320, height = 132, padX = 18, padY = 18;
    const values = points.map(point => point.value);
    const min = Math.min(...values), max = Math.max(...values), spread = max - min || Math.max(max * .08, 1);
    const coords = points.map((point, index) => ({
      x: padX + index * (width - padX * 2) / (points.length - 1),
      y: height - padY - (point.value - (min - spread * .1)) / (spread * 1.2) * (height - padY * 2)
    }));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `${field[1]} ölçülerinin tarih içindeki değişimi`);
    const grid = document.createElementNS(svg.namespaceURI, 'path');
    grid.setAttribute('class', 'chart-grid'); grid.setAttribute('d', `M${padX} ${height / 2}H${width - padX}`);
    const line = document.createElementNS(svg.namespaceURI, 'polyline');
    line.setAttribute('class', 'chart-line'); line.setAttribute('points', coords.map(point => `${point.x},${point.y}`).join(' '));
    svg.append(grid, line);
    coords.forEach((point, index) => {
      const circle = document.createElementNS(svg.namespaceURI, 'circle');
      circle.setAttribute('class', 'chart-point'); circle.setAttribute('cx', point.x); circle.setAttribute('cy', point.y); circle.setAttribute('r', '4');
      circle.setAttribute('aria-label', `${points[index].date}: ${points[index].value}`);
      svg.append(circle);
    });
    const first = document.createElementNS(svg.namespaceURI, 'text'); first.setAttribute('class', 'chart-label');
    first.setAttribute('x', padX); first.setAttribute('y', height - 2); first.textContent = points[0].date;
    const last = document.createElementNS(svg.namespaceURI, 'text'); last.setAttribute('class', 'chart-label');
    last.setAttribute('x', width - padX); last.setAttribute('y', height - 2); last.setAttribute('text-anchor', 'end'); last.textContent = points[points.length - 1].date;
    svg.append(first, last); chart.append(svg);
    const previous = points[points.length - 2], current = points[points.length - 1];
    const change = document.createElement('p'); change.className = 'measurement-change';
    const delta = current.value - previous.value, unit = selectedMeasurementMetric === 'weight' ? ' kg' : ' cm';
    change.textContent = `Son iki kayıt: ${previous.value}${unit} → ${current.value}${unit} · `;
    const difference = document.createElement('strong');
    difference.textContent = `${delta > 0 ? '+' : ''}${Number(delta.toFixed(1))}${unit}`;
    change.append(difference); chart.append(change);
  }
  content.append(chart);
}
function renderMeasurements() {
  const content = document.getElementById('measurementContent');
  content.replaceChildren();
  const entries = measurementHistory();
  renderMeasurementProgress(content, entries);
  const entry = document.createElement('details'); entry.className = 'panel measurement-entry';
  const entryToggle = document.createElement('summary'); entryToggle.textContent = '＋ Ölçüm ekle';
  const form = document.createElement('form');
  const heading = document.createElement('b'); heading.textContent = 'Yeni ölçüm kaydı';
  const note = document.createElement('p'); note.className = 'feature-note';
  note.textContent = 'İstediğin alanları doldur. Kayıtların cihazında saklanır ve yedeğe dahil edilir.';
  form.append(heading, note);
  const dateLabel = document.createElement('label'); dateLabel.textContent = 'Tarih';
  const date = document.createElement('input'); date.type = 'date'; date.required = true; date.value = localDateKey(new Date());
  dateLabel.append(date); form.append(dateLabel);
  const inputs = {};
  const addMeasurementInput = (key, text, container) => {
    const label = document.createElement('label'); label.textContent = text;
    const input = document.createElement('input'); input.type = 'number'; input.min = '0.1'; input.max = '1000'; input.step = '0.1'; input.inputMode = 'decimal';
    label.append(input); container.append(label); inputs[key] = input;
  };
  measurementFields.forEach(([key, text]) => addMeasurementInput(key, text, form));
  measurementPairs.forEach(pair => {
    const group = document.createElement('div'); group.className = 'measurement-pair';
    pair.forEach(([key, text]) => addMeasurementInput(key, text, group));
    form.append(group);
  });
  const submit = document.createElement('button'); submit.className = 'primary'; submit.type = 'submit'; submit.textContent = 'Ölçüleri kaydet'; form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    const values = {};
    for (const [field] of [...measurementFields, ...measurementPairs.flat()]) {
      if (inputs[field].value === '') continue;
      const value = Number(inputs[field].value);
      if (!Number.isFinite(value) || value <= 0 || value > 1000) { toast('Geçerli bir ölçü girin'); return; }
      values[field] = value;
    }
    if (!date.value || !Object.keys(values).length) { toast('Tarih ve en az bir ölçü girin'); return; }
    state.measurements.push({date: date.value, values});
    if (!save()) { state.measurements.pop(); return; }
    renderMeasurements(); toast('Ölçüler kaydedildi');
    if (window.fitRehberRefreshSharedData) window.fitRehberRefreshSharedData().catch(() => toast('Koçla eşitleme başarısız'));
  };
  entry.append(entryToggle, form); content.append(entry);
  [...entries].reverse().forEach(({item,index}) => {
    const card = document.createElement('details'); card.className = 'card measurement-record';
    const top = document.createElement('summary'); top.className = 'measurement-record-summary';
    const title = document.createElement('b'); title.textContent = item.date;
    const displayValues = measurementDisplayFields.filter(([key]) => item.values[key] != null);
    const formatValue = ([key,text]) => text.split(' (')[0] + ': ' + item.values[key] + (key === 'weight' ? ' kg' : ' cm');
    const preview = document.createElement('span');
    preview.textContent = displayValues.slice(0, 2).map(formatValue).join(' · ') || 'Ölçüm ayrıntılarını gör';
    top.append(title, preview); card.append(top);
    const remove = document.createElement('button'); remove.className = 'smallbtn danger'; remove.textContent = 'Sil';
    remove.setAttribute('aria-label', item.date + ' ölçümünü sil');
    remove.onclick = () => { if (!confirm('Bu ölçüm silinsin mi?')) return; const removed = state.measurements.splice(index, 1)[0]; if (!save()) { state.measurements.splice(index, 0, removed); return; } renderMeasurements(); if (window.fitRehberRefreshSharedData) window.fitRehberRefreshSharedData().catch(() => toast('Koçla eşitleme başarısız')); };
    const values = document.createElement('p'); values.className = 'feature-note';
    values.textContent = displayValues.map(formatValue).join(' · ');
    card.append(values, remove); content.append(card);
  });
}
document.querySelector('[data-view="measurements"]').addEventListener('click', renderMeasurements);

const backupPanel = document.createElement('details');
backupPanel.className = 'panel';
const backupTitle = document.createElement('summary'); backupTitle.textContent = 'Yedekleme';
const exportButton = document.createElement('button'); exportButton.className = 'smallbtn'; exportButton.textContent = 'Yedeği dışa aktar';
const importButton = document.createElement('button'); importButton.className = 'smallbtn'; importButton.textContent = 'Yedeği geri yükle';
const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = 'application/json,.json'; fileInput.hidden = true;
const backupButtons = document.createElement('div'); backupButtons.className = 'feature-actions';
backupButtons.append(exportButton, importButton);
backupPanel.append(backupTitle, backupButtons, fileInput);
document.getElementById('backupArea').append(backupPanel);
let accountSettingsRender = 0;
async function renderAccountSettings(targetArea = null) {
  const renderId = ++accountSettingsRender;
  const area = targetArea || document.getElementById('accountSettings');
  const cloud = window.FitRehberCloud;
  const user = cloud?.user;
  area.replaceChildren();

  const accountPanel = document.createElement('details');
  accountPanel.className = 'panel';
  accountPanel.open = true;
  const accountTitle = document.createElement('summary');
  accountTitle.textContent = 'Hesap ve güvenlik';
  accountPanel.append(accountTitle);
  if (!user) {
    const note = document.createElement('p');
    note.className = 'muted';
    note.textContent = 'Şifre ve gizlilik ayarları için FitCrew hesabına giriş yap.';
    const login = document.createElement('button');
    login.className = 'smallbtn';
    login.textContent = 'Sosyal hesaba giriş yap';
    login.onclick = () => document.querySelector('[data-view="social"]').click();
    accountPanel.append(note, login);
    area.append(accountPanel);
  } else {
    const email = document.createElement('p');
    email.className = 'muted';
    email.textContent = user.email || 'Hesap e-postası';
    const signOut = document.createElement('button');
    signOut.className = 'danger';
    signOut.textContent = 'Çıkış yap';
    signOut.onclick = async () => {
      signOut.disabled = true;
      try {
        const presenceError = await window.fitRehberSignOut();
        await renderAccountSettings();
        if (presenceError) toast(`Çevrimiçi durumu temizlenemedi: ${presenceError}`);
      } catch (error) {
        signOut.disabled = false;
        toast(error.message || 'Çıkış yapılamadı');
      }
    };
    accountPanel.append(email, signOut);
    area.append(accountPanel);

    const passwordPanel = document.createElement('details');
    passwordPanel.className = 'panel';
    const passwordTitle = document.createElement('summary');
    passwordTitle.textContent = 'Şifre değiştir';
    const passwordForm = document.createElement('form');
    const newPassword = document.createElement('input');
    newPassword.type = 'password';
    newPassword.minLength = 8;
    newPassword.required = true;
    newPassword.autocomplete = 'new-password';
    newPassword.placeholder = 'Yeni şifre (en az 8 karakter)';
    const confirmPassword = document.createElement('input');
    confirmPassword.type = 'password';
    confirmPassword.minLength = 8;
    confirmPassword.required = true;
    confirmPassword.autocomplete = 'new-password';
    confirmPassword.placeholder = 'Yeni şifreyi tekrar gir';
    const updatePassword = document.createElement('button');
    updatePassword.className = 'smallbtn';
    updatePassword.type = 'submit';
    updatePassword.textContent = 'Şifreyi güncelle';
    passwordForm.append(newPassword, confirmPassword, updatePassword);
    passwordPanel.append(passwordTitle, passwordForm);
    area.append(passwordPanel);
    passwordForm.onsubmit = async event => {
      event.preventDefault();
      if (newPassword.value !== confirmPassword.value) {
        toast('Şifreler eşleşmiyor');
        return;
      }
      updatePassword.disabled = true;
      try {
        await cloud.updatePassword(newPassword.value);
        passwordForm.reset();
        toast('Şifren güncellendi');
      } catch (error) {
        toast(error.message || 'Şifre güncellenemedi');
      } finally {
        updatePassword.disabled = false;
      }
    };

    const privacyPanel = document.createElement('details');
    privacyPanel.className = 'panel';
    const privacyTitle = document.createElement('summary');
    privacyTitle.textContent = 'Gizlilik';
    privacyPanel.append(privacyTitle);
    area.append(privacyPanel);
    try {
      const profile = await cloud.profile();
      if (renderId !== accountSettingsRender) return;
      const label = document.createElement('label');
      label.className = 'row';
      const text = document.createElement('span');
      text.textContent = 'Gizli profil';
      const privateProfile = document.createElement('input');
      privateProfile.type = 'checkbox';
      privateProfile.checked = !!profile?.is_private;
      privateProfile.setAttribute('aria-label', 'Gizli profil');
      label.append(text, privateProfile);
      const hint = document.createElement('p');
      hint.className = 'muted';
      hint.textContent = 'Yalnızca onaylı takipçilerin ve arkadaşların gönderilerini görebilir.';
      privacyPanel.append(label, hint);
      privateProfile.onchange = async () => {
        privateProfile.disabled = true;
        try {
          await cloud.setPrivate(privateProfile.checked);
          toast('Gizlilik tercihin güncellendi');
        } catch (error) {
          privateProfile.checked = !privateProfile.checked;
          toast(error.message || 'Gizlilik tercihi güncellenemedi');
        } finally {
          privateProfile.disabled = false;
        }
      };
    } catch (error) {
      const message = document.createElement('p');
      message.className = 'muted';
      message.textContent = error.message || 'Gizlilik ayarları yüklenemedi';
      privacyPanel.append(message);
    }

    const hiddenChatsPanel = document.createElement('details');
    hiddenChatsPanel.className = 'panel';
    const hiddenChatsTitle = document.createElement('summary');
    hiddenChatsTitle.textContent = 'Gizli sohbet kodu';
    const hiddenChatsHint = document.createElement('p');
    hiddenChatsHint.className = 'muted';
    hiddenChatsHint.textContent = 'Mesajlar bölümündeki arama alanına bu kodu yazarak gizli sohbetleri aç. En az 3 karakter kullan; kodu unutursan değiştirmek için mevcut kod gerekir. Kod ve gizli sohbet listesi bu cihazda saklanır; sohbet içeriği şifrelenmez.';
    const hiddenChatsForm = document.createElement('form');
    const currentChatCode = document.createElement('input');
    currentChatCode.type = 'password';
    currentChatCode.autocomplete = 'current-password';
    currentChatCode.placeholder = 'Mevcut kod';
    const hasChatCode = cloud.hasHiddenChatCode();
    currentChatCode.hidden = !hasChatCode;
    currentChatCode.required = hasChatCode;
    const newChatCode = document.createElement('input');
    newChatCode.type = 'password';
    newChatCode.minLength = 3;
    newChatCode.required = true;
    newChatCode.autocomplete = 'new-password';
    newChatCode.placeholder = hasChatCode ? 'Yeni kod (en az 3 karakter)' : 'Kod belirle (en az 3 karakter)';
    const confirmChatCode = document.createElement('input');
    confirmChatCode.type = 'password';
    confirmChatCode.minLength = 3;
    confirmChatCode.required = true;
    confirmChatCode.autocomplete = 'new-password';
    confirmChatCode.placeholder = 'Yeni kodu tekrar gir';
    const saveChatCode = document.createElement('button');
    saveChatCode.className = 'smallbtn';
    saveChatCode.type = 'submit';
    saveChatCode.textContent = hasChatCode ? 'Kodu değiştir' : 'Kod oluştur';
    hiddenChatsForm.append(currentChatCode, newChatCode, confirmChatCode, saveChatCode);
    hiddenChatsPanel.append(hiddenChatsTitle, hiddenChatsHint, hiddenChatsForm);
    area.append(hiddenChatsPanel);
    hiddenChatsForm.onsubmit = async event => {
      event.preventDefault();
      if (newChatCode.value !== confirmChatCode.value) {
        toast('Gizli sohbet kodları eşleşmiyor');
        return;
      }
      saveChatCode.disabled = true;
      try {
        await cloud.setHiddenChatCode(newChatCode.value, currentChatCode.value);
        hiddenChatsForm.reset();
        toast(hasChatCode ? 'Gizli sohbet kodu değiştirildi' : 'Gizli sohbet kodu oluşturuldu');
        await renderAccountSettings();
      } catch (error) {
        toast(error.message || 'Gizli sohbet kodu kaydedilemedi');
      } finally {
        saveChatCode.disabled = false;
      }
    };

    const blockedPanel = document.createElement('details');
    blockedPanel.className = 'panel';
    const blockedTitle = document.createElement('summary');
    blockedTitle.textContent = 'Engellenen kişiler';
    const blockedList = document.createElement('div');
    blockedPanel.append(blockedTitle, blockedList);
    area.append(blockedPanel);
    try {
      const blocked = await cloud.blockedUsers(user.id);
      if (renderId !== accountSettingsRender) return;
      if (!blocked.length) {
        const empty = document.createElement('p');
        empty.className = 'muted';
        empty.textContent = 'Engellenen hesap yok.';
        blockedList.append(empty);
      }
      blocked.forEach(item => {
        const row = document.createElement('div');
        row.className = 'row';
        const name = document.createElement('span');
        const profile = item.profiles || {};
        name.textContent = [profile.first_name, profile.last_name].filter(Boolean).join(' ') ||
          profile.display_name || (profile.username ? `@${profile.username}` : 'FitCrew kullanıcısı');
        const unblock = document.createElement('button');
        unblock.className = 'smallbtn';
        unblock.textContent = 'Engeli kaldır';
        unblock.onclick = async () => {
          unblock.disabled = true;
          try {
            await cloud.unblockUser(item.blocked_id);
            await renderAccountSettings();
          } catch (error) {
            unblock.disabled = false;
            toast(error.message || 'Engel kaldırılamadı');
          }
        };
        row.append(name, unblock);
        blockedList.append(row);
      });
    } catch (error) {
      const message = document.createElement('p');
      message.className = 'muted';
      message.textContent = error.message || 'Engellenen kişiler yüklenemedi';
      blockedList.append(message);
    }
  }

  const appearancePanel = document.createElement('details');
  appearancePanel.className = 'panel';
  const appearanceTitle = document.createElement('summary');
  appearanceTitle.textContent = 'Görünüm';
  const themeButton = document.createElement('button');
  themeButton.className = 'smallbtn';
  const updateThemeLabel = () => {
    themeButton.textContent = document.documentElement.dataset.theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç';
  };
  updateThemeLabel();
  themeButton.onclick = () => {
    document.getElementById('themeToggle').click();
    updateThemeLabel();
  };
  appearancePanel.append(appearanceTitle, themeButton);
  area.append(appearancePanel);
}
document.querySelectorAll('.tabs button').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.view === 'settings') renderAccountSettings();
}));
document.getElementById('settingsButton').addEventListener('click', renderAccountSettings);
window.fitRehberRenderAccountSettings = renderAccountSettings;
exportButton.onclick = () => {
  const data = JSON.stringify({format: 'fitrehber-backup', version: 1, state});
  if (window.FitRehberBackup) window.FitRehberBackup.exportBackup(data);
  else {
    const url = URL.createObjectURL(new Blob([data], {type:'application/json'}));
    const link = document.createElement('a'); link.href = url; link.download = 'FitCrew-yedek.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};
function validBackup(data) {
  const s = data && data.state;
  const record = value => value && typeof value === 'object' && !Array.isArray(value);
  const optionalStringArray = value => value == null || (Array.isArray(value) && value.every(x => typeof x === 'string'));
  const optionalMap = (value, test) => value == null || (record(value) && Object.values(value).every(test));
  const numericOrNull = value => value == null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
  return data && data.format === 'fitrehber-backup' && data.version === 1 && s &&
    Array.isArray(s.programs) && s.programs.length > 0 &&
    s.programs.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.days) &&
      p.days.every(d => d && typeof d.id === 'string' && typeof d.name === 'string' && Array.isArray(d.exercises) && d.exercises.every(x => typeof x === 'string') && optionalStringArray(d.initialExercises))) &&
    optionalMap(s.checks, value => typeof value === 'boolean') && optionalMap(s.videos, value => typeof value === 'string') &&
    optionalMap(s.setDetails, value => record(value) && numericOrNull(value.weight) && numericOrNull(value.reps)) &&
    optionalMap(s.restTimes, value => Number.isInteger(value) && value >= 10 && value <= 1800) &&
    (!s.history || (Array.isArray(s.history) && s.history.every(h => h && typeof h.date === 'string' &&
      typeof h.program === 'string' && typeof h.day === 'string' && Array.isArray(h.exercises) &&
      h.exercises.every(ex => ex && typeof ex.name === 'string' && Array.isArray(ex.sets) && ex.sets.every(set => record(set) && numericOrNull(set.weight) && numericOrNull(set.reps))) &&
      (h.programId == null || typeof h.programId === 'string') && (h.dayId == null || typeof h.dayId === 'string') &&
      optionalMap(h.checkSnapshot, value => typeof value === 'boolean') &&
      optionalMap(h.setDetailsSnapshot, value => record(value) && numericOrNull(value.weight) && numericOrNull(value.reps))))) &&
    optionalStringArray(s.favorites) && optionalStringArray(s.recent) &&
    (s.measurements == null || (Array.isArray(s.measurements) && s.measurements.every(item => item && typeof item.date === 'string' && record(item.values) && Object.values(item.values).every(value => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1000))));
}
importButton.onclick = () => fileInput.click();
fileInput.onchange = () => {
  const file = fileInput.files[0]; fileInput.value = '';
  if (!file) return;
  if (file.size > 5000000) { toast('Yedek dosyası çok büyük'); return; }
  const reader = new FileReader();
  reader.onerror = () => toast('Yedek okunamadı');
  reader.onload = () => {
    let data;
    try { data = JSON.parse(reader.result); } catch (e) { toast('Geçersiz yedek dosyası'); return; }
    if (!validBackup(data)) { toast('Geçersiz veya uyumsuz yedek'); return; }
    if (!confirm('Mevcut program ve kayıtlar yedekteki verilerle değiştirilsin mi?')) return;
    ensureFeatures(data.state);
    try { localStorage.setItem(key, JSON.stringify(data.state)); } catch (e) { toast('Yedek kaydedilemedi'); return; }
    state = data.state; activeProgramId = state.programs[0].id; active = state.programs[0].days[0]?.id || '';
    renderProgram(); renderLibrary(); renderHistory(); renderMeasurements(); toast('Yedek geri yüklendi');
  };
  reader.readAsText(file);
};
renderProgram(); renderLibrary(); renderHistory(); renderMeasurements();
