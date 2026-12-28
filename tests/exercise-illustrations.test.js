'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('app/src/main/assets/index.html', 'utf8');
const assetRoot = 'app/src/main/assets';
assert.match(html, /form\.textContent='▶ Form';form\.onclick=\(\)=>openExercise\(ex\)/,
  'program cards keep the Form button connected to the exercise detail view');
const start = html.indexOf('function animatedExerciseIllustration(ex){');
const end = html.indexOf('\nfunction fillExerciseVisual', start);
assert.notEqual(start, -1, 'animated illustration renderer exists');
assert.notEqual(end, -1, 'animated illustration renderer ends before visual binding');
const source = html.slice(start, end);
const context = {};
vm.runInNewContext(`${source};globalThis.render = animatedExerciseIllustration;`, context);

for (const exercise of [
  {name: 'Barbell Curl', category: 'Biceps'},
  {name: 'Lateral Raise', category: 'Omuz'},
  {name: 'Goblet Squat', category: 'Bacak'},
  {name: 'Push-up', category: 'Göğüs'},
  {name: 'Plank', category: 'Karın'}
]) {
  const svg = context.render(exercise);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /<animateTransform\b/);
  assert.match(svg, /repeatCount="indefinite"/);
}

const groupsStart = html.indexOf('const groups=');
const groupsEnd = html.indexOf('\nfunction exerciseId', groupsStart);
assert.notEqual(groupsStart, -1, 'exercise catalog exists');
const catalogContext = {};
vm.runInNewContext(`${html.slice(groupsStart, groupsEnd)};globalThis.groups=groups;`, catalogContext);
const exercises = Object.entries(catalogContext.groups).flatMap(([category, names]) =>
  names.map(name => ({
    id: name.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ğ/g, 'g')
      .replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    name,
    category
  })));
assert.equal(exercises.length, 119, 'catalog contains all 119 movements');

const mapContext = {};
vm.runInNewContext(
  `${fs.readFileSync(`${assetRoot}/exercise-images/map.js`, 'utf8')};globalThis.map=exerciseImageMap;`,
  mapContext);
const spriteStart = html.indexOf('const generatedExerciseSprites={');
const spriteEnd = html.indexOf('\nfunction animatedExerciseIllustration', spriteStart);
const spriteContext = {};
vm.runInNewContext(
  `${html.slice(spriteStart, spriteEnd)};globalThis.sprites=generatedExerciseSprites;`,
  spriteContext);
const missing = [];
for (const exercise of exercises) {
  const mapped = mapContext.map[exercise.id];
  const generated = spriteContext.sprites[exercise.id];
  assert.ok(mapped || generated, `${exercise.name} has an animated visual source`);
  if (mapped) {
    for (const sourcePath of mapped) {
      assert.ok(fs.existsSync(`${assetRoot}/${sourcePath}`), `${exercise.name} asset exists: ${sourcePath}`);
    }
    if (mapped.length === 2) {
      assert.ok(fs.existsSync(`${assetRoot}/exercise-images/animated/${exercise.id}.gif`),
        `${exercise.name} has an animated pair`);
    }
  }
  if (generated) {
    const [file, row, rows] = generated;
    assert.ok(fs.existsSync(`${assetRoot}/exercise-images/animations/${file}`),
      `${exercise.name} sprite sheet exists`);
    assert.ok(row >= 0 && row < rows, `${exercise.name} points to a valid sprite row`);
  }
}
assert.match(html, /animation:exercise-sprite-cycle 1\.8s steps\(6,end\) infinite/);
assert.match(html, /@keyframes exercise-sprite-cycle\{from\{background-position-x:0\}to\{background-position-x:120%\}\}/,
  'six steps advance by one cell each without drifting between frames');

const visualStart = html.indexOf('function fillExerciseVisual(container,ex){');
const visualEnd = html.indexOf('\nfunction openExercise(ex){', visualStart);
assert.notEqual(visualStart, -1);
assert.notEqual(visualEnd, -1);
const visualContext = {
  exerciseImageMap: mapContext.map,
  generatedExerciseSprites: spriteContext.sprites,
  document: {
    createElement() {
      return {style: {setProperty() {}}, setAttribute() {}};
    }
  }
};
vm.runInNewContext(`${html.slice(visualStart, visualEnd)};globalThis.render=fillExerciseVisual;`, visualContext);
function visualFor(id) {
  const visual = {
    children: [],
    classList: {toggle() {}},
    replaceChildren() { this.children = []; },
    append(child) { this.children.push(child); }
  };
  visualContext.render(visual, {id, name: id});
  return visual.children[0];
}
assert.equal(visualFor('lat-pulldown').src, 'exercise-images/animated/lat-pulldown.gif',
  'two single-frame GIFs use the generated animated pair');
assert.equal(visualFor('flat-barbell-press').src, 'exercise-images/animated/flat-barbell-press.gif',
  'two PNGs use the generated animated pair');
assert.equal(visualFor('hyperextension').src, mapContext.map.hyperextension[0],
  'the existing animated GIF is retained');
assert.equal(visualFor('dumbbell-bench-press').className, 'exercise-sprite',
  'sprite-only exercises keep their generated animation');

console.log('Exercise animation tests passed');
