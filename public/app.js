const $ = id => document.getElementById(id);
const say = t => $('status').textContent = t;
const run = fn => fn().catch(e => say(e.message));
let posts = [];

async function api(path, method = 'GET', body) {
  const res = await fetch(path, { method, body: body && JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-app-password': $('password').value } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data;
}

function button(label, action) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => run(action);
  return b;
}

function render() {
  const q = $('search').value.toLowerCase(), f = $('filter').value;
  const shown = posts.filter(p => `${p.item} ${p.place}`.toLowerCase().includes(q)
    && (!f || p.kind === f || p.status === f));
  $('posts').replaceChildren(...shown.map(p => {
    const card = document.createElement('article'), img = new Image(), row = document.createElement('div');
    img.src = p.poster; img.alt = `${p.kind}: ${p.item} near ${p.place}`; img.loading = 'lazy';
    row.className = 'row';
    row.append(
      button('Download', async () => location.href = p.download),
      button('Story size', async () => open(p.story)),
      button('Share on WhatsApp', async () => open(`https://wa.me/?text=${encodeURIComponent(`${p.kind}: ${p.item} ${p.poster}`)}`)),
      button('Copy link', async () => { await navigator.clipboard.writeText(p.poster); say('Link copied'); }),
      button(p.status === 'returned' ? 'Reopen' : 'Mark returned', async () => {
        p.status = (await api('/api/posts', 'PATCH', { id: p.id, status: p.status === 'returned' ? 'open' : 'returned' })).status;
        await load(); }),
      button('Delete', async () => {
        if (!confirm('Delete this post?')) return;
        await api('/api/posts', 'DELETE', { id: p.id }); await load(); }));
    card.append(img, row);
    return card;
  }));
  say(shown.length ? '' : 'No posts to show.');
}

async function load() { posts = await api('/api/posts'); render(); }

$('search').oninput = $('filter').onchange = render;
$('refresh').onclick = () => run(load);
$('post').onclick = () => run(async () => {
  const file = $('file').files[0];
  if (!file) return say('Choose a photo first.');
  $('post').disabled = true;
  try {
    say('Publishing…');
    const body = Object.fromEntries(['kind', 'item', 'place', 'contact'].map(k => [k, $(k).value]));
    const { url, fields } = await api('/api/sign', 'POST', { ...body, hide: $('hide').checked });
    const form = new FormData();
    for (const [k, v] of Object.entries({ ...fields, file })) form.append(k, v);
    const res = await fetch(url, { method: 'POST', body: form });
    if (!res.ok) throw new Error((await res.json()).error.message);
    await load();
  } finally { $('post').disabled = false; }
});
run(load);
