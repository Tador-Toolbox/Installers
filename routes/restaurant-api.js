const express    = require('express');
const multer     = require('multer');
const cloudinary = require('cloudinary').v2;
const router     = express.Router();

const { Restaurant, RestaurantClick } = require('../db');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } });

function uploadToCloudinary(buffer, options = {}) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    stream.end(buffer);
  });
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

/* The fields the admin form may write. Anything not listed here is ignored,
   so a stray key in the request can never overwrite slug, _id or createdAt. */
const TEXT_FIELDS = [
  'name', 'branch', 'tagline', 'about',
  'phone', 'whatsapp', 'address', 'mapUrl', 'hours',
  'orderUrl', 'orderLabel', 'woltUrl', 'woltLabel',
  'accent', 'pixelId'
];

function applyFields(doc, body) {
  TEXT_FIELDS.forEach(function (k) {
    if (body[k] !== undefined) { doc[k] = String(body[k]); }
  });
  if (body.noindex  !== undefined) { doc.noindex  = !!body.noindex; }
  if (body.isActive !== undefined) { doc.isActive = !!body.isActive; }
  if (Array.isArray(body.trays))   { doc.trays   = body.trays; }
  if (Array.isArray(body.dishes))  { doc.dishes  = body.dishes; }
  if (Array.isArray(body.gallery)) { doc.gallery = body.gallery; }
}

// ────────────────────────────────────────────────────────────────────
// PUBLIC
// ────────────────────────────────────────────────────────────────────

/* Every order button on the landing page reports here. The Meta pixel is the
   campaign's own measurement; this is ours, so we can see the split between the
   restaurant's site and Wolt without logging into anyone's ad account. */
router.post('/restaurant/click/:slug', async (req, res) => {
  try {
    const r = await Restaurant.findOne({ slug: String(req.params.slug || '').toLowerCase() });
    if (!r) return res.json({ ok: true });
    await RestaurantClick.create({
      restaurantId:   r._id,
      restaurantSlug: r.slug,
      type:           String((req.body && req.body.type) || '').slice(0, 40)
    });
    res.json({ ok: true });
  } catch (e) { res.json({ ok: true }); }   // never let tracking break a click
});

// ────────────────────────────────────────────────────────────────────
// ADMIN
// ────────────────────────────────────────────────────────────────────

router.get('/admin/restaurants', requireAdmin, async (req, res) => {
  try {
    const list = await Restaurant.find().sort({ createdAt: -1 });
    res.json({ restaurants: list });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.get('/admin/restaurants/:id', requireAdmin, async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    const clicks = await RestaurantClick.aggregate([
      { $match: { restaurantSlug: r.slug } },
      { $group: { _id: '$type', n: { $sum: 1 } } }
    ]);
    res.json({ restaurant: r, clicks: clicks });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/admin/restaurants', requireAdmin, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const slug = String(req.body.slug || '').trim().toLowerCase();
    if (!name || !slug) return res.status(400).json({ error: 'חסר שם או כתובת (slug)' });
    if (!/^[a-z0-9-]+$/.test(slug)) return res.status(400).json({ error: 'הכתובת יכולה להכיל רק אותיות באנגלית, ספרות ומקף' });
    const exists = await Restaurant.findOne({ slug });
    if (exists) return res.status(409).json({ error: 'הכתובת הזאת כבר תפוסה' });

    const r = new Restaurant({ name, slug });
    applyFields(r, req.body);
    await r.save();
    res.json({ ok: true, restaurant: r });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/admin/restaurants/:id', requireAdmin, async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    applyFields(r, req.body);
    await r.save();
    res.json({ ok: true, restaurant: r });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/admin/restaurants/:id', requireAdmin, async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    await Restaurant.deleteOne({ _id: r._id });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* One upload endpoint for every picture on the page. `slot` says where it goes:
   logo | heroPoster | heroVideo | gallery | tray:<i> | tray:<i>:roll:<j> | dish:<i> */
router.post('/admin/restaurants/:id/upload', requireAdmin, upload.single('file'), async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    if (!req.file) return res.status(400).json({ error: 'לא התקבל קובץ' });

    const slot    = String(req.body.slot || '');
    const isVideo = slot === 'heroVideo';
    const up = await uploadToCloudinary(req.file.buffer, {
      folder:         'restaurants/' + r.slug,
      resource_type:  isVideo ? 'video' : 'image'
    });
    const picture = { url: up.secure_url, publicId: up.public_id };

    const tray = slot.match(/^tray:(\d+)$/);
    const roll = slot.match(/^tray:(\d+):roll:(\d+)$/);
    const dish = slot.match(/^dish:(\d+)$/);

    if (slot === 'logo' || slot === 'heroPoster' || slot === 'heroVideo') {
      r[slot] = picture;
    } else if (slot === 'gallery') {
      r.gallery.push(picture);
    } else if (roll && r.trays[roll[1]] && r.trays[roll[1]].rolls[roll[2]]) {
      r.trays[roll[1]].rolls[roll[2]].image = picture;
    } else if (tray && r.trays[tray[1]]) {
      r.trays[tray[1]].image = picture;
    } else if (dish && r.dishes[dish[1]]) {
      r.dishes[dish[1]].image = picture;
    } else {
      return res.status(400).json({ error: 'slot לא מוכר: ' + slot });
    }

    await r.save();
    res.json({ ok: true, image: picture, restaurant: r });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/admin/restaurants/:id/gallery/:index', requireAdmin, async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    const i = parseInt(req.params.index, 10);
    if (!r.gallery[i]) return res.status(404).json({ error: 'אין תמונה במקום הזה' });
    const publicId = r.gallery[i].publicId;
    r.gallery.splice(i, 1);
    await r.save();
    if (publicId) { cloudinary.uploader.destroy(publicId).catch(function(){}); }
    res.json({ ok: true, restaurant: r });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
