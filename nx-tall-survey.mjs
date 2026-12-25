import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const root = 'C:/Users/Victus/nexapp/public';

async function walk(dir, acc) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full, acc);
    else if (/\.(png|jpg|jpeg|webp)$/i.test(e.name)) acc.push(full);
  }
}

const files = [];
await walk(root, files);
const tall = [];
const errs = [];
let i = 0;
for (const f of files) {
  try {
    const m = await sharp(f).metadata();
    if (m.height && m.width && m.height > m.width) {
      tall.push({ f, w: m.width, h: m.height });
    }
  } catch { errs.push(f); }
  if (++i % 200 === 0) process.stderr.write(i + '/' + files.length + ' ');
}

const groups = {};
for (const t of tall) {
  const rel = path.relative(root, t.f).split(path.sep).join('/');
  const top = rel.split('/')[0];
  const sub = rel.split('/').slice(0, 2).join('/');
  groups[top] = groups[top] || { count: 0, subs: {}, samples: [] };
  groups[top].count++;
  groups[top].subs[sub] = (groups[top].subs[sub] || 0) + 1;
  if (groups[top].samples.length < 2) groups[top].samples.push({ rel, w: t.w, h: t.h });
}

console.log('\nTotal images scanned:', files.length);
console.log('Total tall (height>width):', tall.length);
console.log('Errors:', errs.length);
console.log('\n--- Tall by top-level dir ---');
for (const [k, v] of Object.entries(groups).sort((a, b) => b[1].count - a[1].count)) {
  console.log(k, 'TOTAL=' + v.count);
  const subsSorted = Object.entries(v.subs).sort((a, b) => b[1] - a[1]);
  for (const [s, c] of subsSorted.slice(0, 10)) console.log('  ' + s, c);
  if (subsSorted.length > 10) console.log('  ... +' + (subsSorted.length - 10) + ' more subdirs');
  for (const sm of v.samples) console.log('  sample:', sm.rel, sm.w + 'x' + sm.h);
}

// write tall list to disk for later use
fs.writeFileSync('C:/Users/Victus/AppData/Local/Temp/nx-tall-list.json', JSON.stringify(tall.map(t => ({
  path: t.f.split(path.sep).join('/'),
  rel: path.relative(root, t.f).split(path.sep).join('/'),
  w: t.w, h: t.h,
})), null, 2));
console.log('\nWrote list to C:/Users/Victus/AppData/Local/Temp/nx-tall-list.json');
