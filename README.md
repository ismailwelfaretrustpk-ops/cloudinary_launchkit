# LaunchKit
Turn one product photo or video into a full campaign kit with Cloudinary.
Small sellers need many sizes for each product and often have no designer.

## Run (Node 20.6+)
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in (use a newly generated API secret)
3. `npm start`, then open http://localhost:3000

Webhooks (optional): set PUBLIC_URL to a public HTTPS address (deployment or tunnel).

## Cloudinary features
- Signed direct browser uploads (secret stays on the server)
- Signed delivery URLs
- Generative fill, generative restore, background removal
- Smart cropping, text overlays, automatic format and quality
- Video preview, vertical crop, poster frame
- Search API, deletion with CDN invalidation
- Verified webhooks with live page refresh

Never commit `.env`.
