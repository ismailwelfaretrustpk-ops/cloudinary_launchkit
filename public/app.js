const $ = id => document.getElementById(id);
const say = text => $('status').textContent = text;
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

async function api(path, options = {}) {
  const res = await fetch(path, { ...options, headers: {
    'content-type': 'application/json', 'x-app-password': $('password').value } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

// AI results can take a while on first request, so retry
function media({ type, url }) {
  const node = el(type === 'video' ? 'video' : 'img', { src: url, controls: true });
  let tries = 0;
  node.onerror = () => {
    if (++tries > 6) return node.replaceWith(el('p', { textContent: 'Could not generate this one. Check your plan limits.' }));
    setTimeout(() => node.src = url, tries * 3000);
  };
  return node;
}

async function load() {
  const { assets } = await api('/api/assets');
  $('assets').replaceChildren(...assets.map(asset => {
    const section = el('section'), grid = el('div', { className: 'grid' });
    for (const item of asset.kit) {
      const figure = el('figure'), caption = el('figcaption');
      caption.append(el('a', { href: item.url, textContent: item.name, target: '_blank' }));
      figure.append(media(item), caption);
      grid.append(figure);
    }
    const remove = el('button', { textContent: 'Delete' });
    remove.onclick = () => run(async () => {
      await api('/api/assets', { method: 'DELETE', body: JSON.stringify(asset) });
      section.remove(); say('Deleted');
    });
    section.append(el('h2', { textContent: asset.id }), remove, grid);
    return section;
  }));
  say(assets.length ? '' : 'No uploads yet. Choose a file and upload it.');
}

const run = task => task().catch(e => say(e.message));
$('load').onclick = () => run(load);
$('upload').onclick = () => run(async () => {
  const file = $('file').files[0];
  if (!file) return say('Choose a file first.');
  say('Uploading…');
  const { url, fields } = await api('/api/sign', { method: 'POST' });
  const form = new FormData();
  for (const [k, v] of Object.entries({ ...fields, file })) form.append(k, v);
  const res = await fetch(url, { method: 'POST', body: form });
  if (!res.ok) throw new Error((await res.json()).error.message);
  say('Uploaded. Building your kit…');
  setTimeout(() => run(load), 3000); // search index takes a moment
});
new EventSource('/api/events').onmessage = () => $('password').value && run(load);
