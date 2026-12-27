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
    if (!day()) { toast('Önce bu programa bir gün ekleyin'); document.querySelector('[data-view="create"]').click(); return; }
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
  if (/dumbbell|hammer curl|arnold|lateral raise|front raise|shrug/i.test(name)) return 'Dambıl';
  if (/cable|pulldown|pushdown|face pull|crossover/i.test(name)) return 'Kablo';
  if (/barbell|ez-bar|pendlay/i.test(name)) return 'Halter';
  if (/machine|leg press|leg curl|leg extension|pec deck/i.test(name)) return 'Makine';
  if (/plank|push-up|pull-up|crunch|raise|dips|dead bug|mountain/i.test(name)) return 'Vücut ağırlığı';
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
function renderMeasurements() {
  const content = document.getElementById('measurementContent');
  content.replaceChildren();
  const form = document.createElement('form'); form.className = 'panel';
  const heading = document.createElement('b'); heading.textContent = 'Vücut ölçüleri';
  const note = document.createElement('p'); note.className = 'feature-note';
  note.textContent = 'İstediğiniz alanları doldurun. Ölçüler cihazınızda saklanır ve yedeğe dahil edilir.';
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
  };
  content.append(form);
  [...state.measurements].map((item, index) => ({item,index})).reverse().forEach(({item,index}) => {
    const card = document.createElement('div'); card.className = 'card';
    const top = document.createElement('div'); top.className = 'row';
    const title = document.createElement('b'); title.textContent = item.date;
    const remove = document.createElement('button'); remove.className = 'smallbtn danger'; remove.textContent = 'Sil';
    remove.setAttribute('aria-label', item.date + ' ölçümünü sil');
    remove.onclick = () => { if (!confirm('Bu ölçüm silinsin mi?')) return; const removed = state.measurements.splice(index, 1)[0]; if (!save()) { state.measurements.splice(index, 0, removed); return; } renderMeasurements(); };
    top.append(title, remove); card.append(top);
    const values = document.createElement('p'); values.className = 'feature-note';
    values.textContent = measurementDisplayFields.filter(([key]) => item.values[key] != null).map(([key,text]) =>
      text.split(' (')[0] + ': ' + item.values[key] + (key === 'weight' ? ' kg' : ' cm')
    ).join(' · ');
    card.append(values); content.append(card);
  });
}
document.querySelector('[data-view="measurements"]').addEventListener('click', renderMeasurements);

const backupPanel = document.createElement('div');
backupPanel.className = 'panel';
const backupTitle = document.createElement('b'); backupTitle.textContent = 'Yedekleme';
const exportButton = document.createElement('button'); exportButton.className = 'smallbtn'; exportButton.textContent = 'Yedeği dışa aktar';
const importButton = document.createElement('button'); importButton.className = 'smallbtn'; importButton.textContent = 'Yedeği geri yükle';
const fileInput = document.createElement('input'); fileInput.type = 'file'; fileInput.accept = 'application/json,.json'; fileInput.hidden = true;
const backupButtons = document.createElement('div'); backupButtons.className = 'feature-actions';
backupButtons.append(exportButton, importButton);
backupPanel.append(backupTitle, backupButtons, fileInput);
document.getElementById('create').prepend(backupPanel);
exportButton.onclick = () => {
  const data = JSON.stringify({format: 'fitrehber-backup', version: 1, state});
  if (window.FitRehberBackup) window.FitRehberBackup.exportBackup(data);
  else {
    const url = URL.createObjectURL(new Blob([data], {type:'application/json'}));
    const link = document.createElement('a'); link.href = url; link.download = 'FitRehber-yedek.json'; link.click();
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
