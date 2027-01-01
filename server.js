import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { imageRecipes, videoRecipes } from './recipes.js';

const { CLOUDINARY_CLOUD_NAME: cloud_name, CLOUDINARY_API_KEY: api_key,
  CLOUDINARY_API_SECRET: api_secret, APP_PASSWORD, PUBLIC_URL, PORT = 3000 } = process.env;
if (!cloud_name || !api_key || !api_secret || !APP_PASSWORD) throw new Error('Fill in .env first');
cloudinary.config({ cloud_name, api_key, api_secret, secure: true });

const app = express();
const events = new Set();
app.use(helmet({ contentSecurityPolicy: { directives: {
  imgSrc: ["'self'", 'https://res.cloudinary.com'],
  mediaSrc: ['https://res.cloudinary.com'],
  connectSrc: ["'self'", 'https://api.cloudinary.com'] } } }));

// Webhook needs the raw body, so it comes before express.json()
app.post('/api/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const body = req.body.toString();
  const valid = cloudinary.utils.verifyNotificationSignature(
    body, Number(req.get('X-Cld-Timestamp')), req.get('X-Cld-Signature') ?? '');
  if (!valid) return res.sendStatus(401);
  const { public_id } = JSON.parse(body);
  for (const client of events) client.write(`data: ${JSON.stringify({ public_id })}\n\n`);
  res.sendStatus(200);
});

app.use(express.static('public'));
app.use(express.json({ limit: '10kb' }));
app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }).flushHeaders();
  events.add(res);
  req.on('close', () => events.delete(res));
});

const hash = s => crypto.createHash('sha256').update(s).digest();
app.use('/api', rateLimit({ windowMs: 60_000, limit: 60 }), (req, res, next) =>
  crypto.timingSafeEqual(hash(req.get('x-app-password') ?? ''), hash(APP_PASSWORD))
    ? next() : res.status(401).json({ error: 'Wrong password' }));

app.post('/api/sign', (req, res) => {
  const params = { timestamp: Math.round(Date.now() / 1000), folder: 'launchkit', tags: 'launchkit' };
  if (PUBLIC_URL) params.notification_url = `${PUBLIC_URL}/api/webhook`;
  const signature = cloudinary.utils.api_sign_request(params, api_secret);
  res.json({ url: `https://api.cloudinary.com/v1_1/${cloud_name}/auto/upload`,
    fields: { ...params, signature, api_key } });
});

function kit(asset) {
  const video = asset.resource_type === 'video';
  return Object.entries(video ? videoRecipes : imageRecipes).map(([name, transformation]) => {
    const image = !video || name === 'Poster frame';
    return { name, type: image ? 'image' : 'video',
      url: cloudinary.url(asset.public_id, { resource_type: asset.resource_type, transformation,
        sign_url: true, version: asset.version, format: video ? (image ? 'jpg' : 'mp4') : undefined }) };
  });
}

app.get('/api/assets', async (req, res, next) => {
  try {
    const search = cloudinary.search.expression('tags=launchkit')
      .sort_by('created_at', 'desc').max_results(12);
    if (typeof req.query.cursor === 'string') search.next_cursor(req.query.cursor);
    const result = await search.execute();
    res.json({ next: result.next_cursor, assets: result.resources.map(a =>
      ({ id: a.public_id, type: a.resource_type, kit: kit(a) })) });
  } catch (e) { next(e); }
});

app.delete('/api/assets', async (req, res, next) => {
  const { id, type } = req.body;
  if (!String(id).startsWith('launchkit/') || !['image', 'video'].includes(type))
    return res.status(400).json({ error: 'Invalid asset' });
  try { res.json(await cloudinary.uploader.destroy(id, { resource_type: type, invalidate: true })); }
  catch (e) { next(e); }
});

app.use((err, req, res, next) => {
  console.error(err.message ?? err);
  res.status(500).json({ error: 'Cloudinary request failed. Check the server log.' });
});
app.listen(PORT, () => console.log(`http://localhost:${PORT}`));
