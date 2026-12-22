const editing = location.hash === '#edit';
addEventListener('hashchange', () => location.reload());
let D = { saved: 0, profile: {}, photo: '', experience: [], education: [], projects: [], files: [], cv: null, ...window.DATA };
let status = '';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };

// Draft kept in this browser until you export it
const store = mode => new Promise((ok, no) => {
  const r = indexedDB.open('portfolio', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('s');
  r.onsuccess = () => ok(r.result.transaction('s', mode).objectStore('s'));
  r.onerror = no;
});
async function change(msg = 'Saved as a draft. Download data.js when you are done.') {
  D.saved = Date.now();
  try { (await store('readwrite')).put(D, 'draft'); status = msg; }
  catch { status = 'This browser cannot keep a draft, so download data.js before leaving.'; }
  render();
}

const read = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
async function shrink(file, max) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = el('canvas', { width: img.width * k, height: img.height * k });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
function picker(label, accept, multiple, done) {
  const input = el('input', { type: 'file', accept, multiple });
  input.onchange = async () => {
    const files = [...input.files];
    if (files.some(f => f.size > 8e6)) { status = 'Each file must be under 8 MB.'; return render(); }
    try { await done(files); } catch { status = 'That file could not be read.'; return render(); }
    change();
  };
  return el('label', {}, label, input);
}
const button = (text, fn) => el('button', { type: 'button', textContent: text, onclick: fn });
const remove = (text, fn) => { const b = button(text, () => { if (b.dataset.armed) { fn(); change(); } else { b.dataset.armed = 1; b.textContent = 'Tap again to remove'; } }); return b; };
const download = (file, text) => el('a', { className: 'btn', href: file.data, download: file.name, textContent: text });

function form(fields, values, button_, onSave) {
  const f = el('form');
  for (const [name, label, long] of fields)
    f.append(el('label', {}, label, el(long ? 'textarea' : 'input', { name, value: values[name] || '', rows: 4 })));
  f.append(el('button', { textContent: button_ }));
  f.onsubmit = e => { e.preventDefault(); onSave(Object.fromEntries(new FormData(f))); change(); };
  return f;
}
const section = (title, ...kids) => el('section', {}, el('h2', { textContent: title }), ...kids);
const text = (t, className) => el('p', { textContent: t || '', className: className || '' });

function entries(key, title, fields) {
  const list = D[key].map((item, i) => {
    const a = el('article', {}, el('h3', { textContent: item.title }), text([item.place, item.dates].filter(Boolean).join(', '), 'soft'), text(item.desc));
    if (String(item.link).startsWith('https://')) a.append(el('a', { href: item.link, textContent: 'View project', target: '_blank', rel: 'noopener' }));
    if (item.shots?.length) a.append(el('div', { className: 'shots' }, ...item.shots.map((src, j) =>
      el('div', {}, el('img', { src, alt: `Screenshot ${j + 1} of ${item.title}` }), editing && remove('Remove', () => item.shots.splice(j, 1))))));
    if (editing) {
      if (key === 'projects') a.append(picker('Would you like to add screenshots?', 'image/*', true, async files => {
        for (const f of files) (item.shots ||= []).push(await shrink(f, 1200));
      }));
      const edit = form(fields, item, 'Save changes', v => Object.assign(item, v));
      edit.hidden = true;
      a.append(button('Edit', () => edit.hidden = !edit.hidden), remove('Delete', () => D[key].splice(i, 1)), edit);
    }
    return a;
  });
  return section(title, ...(list.length ? list : [text('Nothing added yet.', 'soft')]),
    editing && el('h3', { textContent: 'Add new' }), editing && form(fields, {}, 'Add', v => D[key].push(v)));
}

async function exportData() {
  const blob = new Blob(['window.DATA=' + JSON.stringify(D) + ';'], { type: 'text/javascript' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'data.js' });
  a.click();
  status = blob.size > 25e6 ? 'data.js is over 25 MB, too big to upload on the GitHub website. Remove some files.' : 'Downloaded. Upload data.js to your repository.';
  render();
}

function render() {
  const p = D.profile, app = document.getElementById('app');
  const initials = (p.name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const details = [['name', 'Full name'], ['headline', 'Headline'], ['about', 'About you', 1], ['email', 'Email'], ['phone', 'Phone'], ['address', 'Suburb or city'], ['links', 'Links'], ['skills', 'Skills', 1]];
  app.replaceChildren(...[
    editing && el('div', { id: 'bar' }, button('Download data.js', exportData), el('span', { textContent: status })),
    el('header', {}, el('div', { className: 'banner' }), el('div', { className: 'intro' },
      D.photo ? el('img', { className: 'avatar', src: D.photo, alt: 'Profile photo' }) : el('div', { className: 'avatar', textContent: initials }),
      el('h1', { textContent: p.name || 'Your name' }), text(p.headline),
      text([p.email, p.phone, p.address, p.links].filter(Boolean).join('\n'), 'soft'),
      editing && picker('Profile photo', 'image/*', false, async ([f]) => D.photo = await shrink(f, 500)))),
    editing && section('Your details', form(details, p, 'Save details', v => D.profile = v)),
    section('About', text(p.about || 'Nothing added yet.')),
    entries('experience', 'Work experience', [['title', 'Role'], ['place', 'Organisation'], ['dates', 'Dates'], ['desc', 'What you did', 1]]),
    entries('education', 'Education', [['title', 'Qualification'], ['place', 'Institution'], ['dates', 'Dates'], ['desc', 'Details', 1]]),
    entries('projects', 'Projects', [['title', 'Project name'], ['place', 'Tools used'], ['dates', 'Dates'], ['link', 'Link (https://)'], ['desc', 'Description', 1]]),
    section('Project files', ...D.files.map((f, i) => el('div', {}, download(f, f.name), editing && remove('Remove', () => D.files.splice(i, 1)))),
      !D.files.length && text('No files yet.', 'soft'),
      editing && picker('Attach project files', '', true, async files => { for (const f of files) D.files.push({ name: f.name, data: await read(f) }); })),
    section('Skills', text(p.skills || 'Nothing added yet.')),
    section('My CV', D.cv ? download(D.cv, 'Download CV') : text('CV coming soon.', 'soft'),
      editing && picker('Attach your CV (PDF)', '.pdf', false, async ([f]) => D.cv = { name: f.name, data: await read(f) }),
      editing && D.cv && remove('Remove CV', () => D.cv = null))
  ].filter(Boolean));
}

(async () => {
  if (editing) try {
    const s = await store('readonly');
    await new Promise(done => { const r = s.get('draft'); r.onsuccess = () => { if (r.result?.saved > D.saved) D = r.result; done(); }; r.onerror = done; });
  } catch {}
  render();
})();
