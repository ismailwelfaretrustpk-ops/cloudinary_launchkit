import express from 'express';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';

const { CLOUDINARY_CLOUD_NAME: cloud_name, CLOUDINARY_API_KEY: api_key,
  CLOUDINARY_API_SECRET: api_secret, APP_PASSWORD } = process.env;
cloudinary.config({ cloud_name, api_key, api_secret, secure: true });

const app = express();
app.set('trust proxy', 1);
app.use(express.static('public'));
app.get('/', (req, res) => res.sendFile(fileURLToPath(new URL('./public/index.html', import.meta.url))));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 40 }), express.json({ limit: '5kb' }));

const admin = (req, res, next) => APP_PASSWORD && req.get('x-app-password') === APP_PASSWORD
  ? next() : res.status(401).json({ error: 'Wrong password' });
const clean = (v, max = 40) => String(v ?? '').replace(/[|=\\\n]/g, ' ').trim().slice(0, max);
const run = fn => (req, res, next) => fn(req, res).catch(next);

app.post('/api/sign', admin, (req, res) => {
  const { kind, item, place, contact, hide } = req.body;
  if (!clean(item) || !clean(place) || !clean(contact)) return res.status(400).json({ error: 'Fill in item, place and contact' });
  const context = `kind=${kind === 'Found' ? 'Found' : 'Lost'}|item=${clean(item, 30)}|place=${clean(place)}|contact=${clean(contact)}|status=open|hide=${hide ? 'yes' : 'no'}`;
  const params = { timestamp: Math.round(Date.now() / 1000), folder: 'findback', tags: 'findback', type: 'authenticated', context };
  res.json({ url: `https://api.cloudinary.com/v1_1/${cloud_name}/image/upload`,
    fields: { ...params, api_key, signature: cloudinary.utils.api_sign_request(params, api_secret) } });
});

const text = (value, size, gravity, y, background) => [
  { overlay: { font_family: 'Arial', font_size: size, font_weight: 'bold', text: value }, color: 'white', background },
  { flags: 'layer_apply', gravity, y }];

function poster(r, { story = false, download = false } = {}) {
  const c = r.context?.custom ?? {};
  const done = c.status === 'returned';
  const transformation = [
    { width: 1080, height: story ? 1920 : 1350, crop: 'fill', gravity: 'auto' },
    ...(c.hide === 'yes' ? [{ effect: 'blur_faces:1500' }] : []),
    ...(done ? [{ effect: 'grayscale' }] : []),
    ...text(done ? 'RETURNED' : `${c.kind}: ${c.item}`, 70, 'north', 50, done ? '#1b7f4d' : '#b3261e'),
    ...text(`Near ${c.place}`, 42, 'south', 140, 'black'),
    ...text(`Contact: ${c.contact}`, 42, 'south', 60, 'black'),
    ...(download ? [{ flags: 'attachment' }] : []),
    { fetch_format: 'jpg', quality: 'auto' }];
  return cloudinary.url(r.public_id, { type: 'authenticated', sign_url: true, version: r.version, transformation });
}

app.get('/api/posts', run(async (req, res) => {
  const { resources } = await cloudinary.api.resources_by_tag('findback', { context: true, max_results: 100 });
  res.json(resources.sort((a, b) => b.created_at.localeCompare(a.created_at)).map(r => ({
    id: r.public_id, ...r.context?.custom,
    poster: poster(r), story: poster(r, { story: true }), download: poster(r, { download: true }) })));
}));

const valid = (req, res, next) => String(req.body.id).startsWith('findback/') ? next() : res.status(400).json({ error: 'Invalid post' });

app.patch('/api/posts', admin, valid, run(async (req, res) => {
  const status = req.body.status === 'returned' ? 'returned' : 'open';
  await cloudinary.uploader.add_context(`status=${status}`, [req.body.id], { type: 'authenticated' });
  res.json({ status });
}));

app.delete('/api/posts', admin, valid, run(async (req, res) => {
  res.json(await cloudinary.uploader.destroy(req.body.id, { type: 'authenticated', invalidate: true }));
}));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Cloudinary request failed. Check the server log.' });
});
app.listen(process.env.PORT || 3000);
export default app;
