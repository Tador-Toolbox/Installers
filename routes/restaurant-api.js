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
const CONTENT_FIELDS = [
  'name', 'branch', 'tagline', 'about',
  'traysEyebrow', 'traysTitle', 'insideLabel', 'dishesEyebrow', 'dishesTitle',
  'galleryEyebrow', 'galleryTitle', 'orderEyebrow', 'orderTitle', 'orderText',
  'branchEyebrow', 'branchTitle', 'addressLabel', 'hoursLabel', 'phoneLabel',
  'mapLabel', 'scrollLabel', 'footerText',
  'phone', 'whatsapp', 'address', 'mapUrl', 'hours',
  'orderUrl', 'orderLabel', 'woltUrl', 'woltLabel'
];
/* campaign settings: only the admin touches these (the owner cannot unblock
   search indexing, switch the page off, or change the ad pixel) */
const ADMIN_ONLY_FIELDS = ['accent', 'pixelId'];

/* These become href="" on the public page, so only web links are allowed:
   "javascript:..." or "data:..." typed into one of them must never be saved. */
const URL_FIELDS = ['orderUrl', 'woltUrl', 'mapUrl'];
function cleanUrl(v) {
  v = String(v).trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return '';     // any other scheme: drop it
  return 'https://' + v.replace(/^\/+/, '');            // "wolt.com/..." -> https://wolt.com/...
}

function applyFields(doc, body, isOwner) {
  const fields = isOwner ? CONTENT_FIELDS : CONTENT_FIELDS.concat(ADMIN_ONLY_FIELDS);
  fields.forEach(function (k) {
    if (body[k] !== undefined) { doc[k] = URL_FIELDS.indexOf(k) >= 0 ? cleanUrl(body[k]) : String(body[k]); }
  });
  if (!isOwner) {
    if (body.noindex  !== undefined) { doc.noindex  = !!body.noindex; }
    if (body.isActive !== undefined) { doc.isActive = !!body.isActive; }
  }
  if (Array.isArray(body.trays))   { doc.trays   = body.trays; }
  if (Array.isArray(body.dishes))  { doc.dishes  = body.dishes; }
  if (Array.isArray(body.gallery)) { doc.gallery = body.gallery; }
}

/* The owner's browser sends the picture records back with every save. Admin is
   trusted; an owner is not: a forged publicId could later be used to delete
   somebody else's Cloudinary file. So an owner may only keep pictures this
   restaurant already has — anything else is dropped. */
function ownPictureIds(r) {
  const ids = new Set();
  const add = function (p) { if (p && p.publicId) ids.add(p.publicId); };
  add(r.logo); add(r.heroPoster); add(r.heroVideo);
  (r.gallery || []).forEach(add);
  (r.dishes  || []).forEach(function (d) { add(d.image); });
  (r.trays   || []).forEach(function (t) { add(t.image); (t.rolls || []).forEach(function (x) { add(x.image); }); });
  return ids;
}
function sanitizePictures(r, body) {
  const ids  = ownPictureIds(r);
  const keep = function (p) { return p && p.publicId && ids.has(p.publicId) ? { url: p.url, publicId: p.publicId } : undefined; };
  const out  = Object.assign({}, body);
  if (Array.isArray(body.gallery)) out.gallery = body.gallery.map(keep).filter(Boolean);
  if (Array.isArray(body.dishes))  out.dishes  = body.dishes.map(function (d) { return Object.assign({}, d, { image: keep(d.image) }); });
  if (Array.isArray(body.trays))   out.trays   = body.trays.map(function (t) {
    return Object.assign({}, t, { image: keep(t.image), rolls: (t.rolls || []).map(function (x) { return Object.assign({}, x, { image: keep(x.image) }); }) });
  });
  return out;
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

/* One upload for every picture on the page. `slot` says where it goes:
   logo | heroPoster | heroVideo | gallery | tray:<i> | tray:<i>:roll:<j> | dish:<i>
   Shared by the admin route and the owner route — they differ only in who `r` is. */
async function handleUpload(r, req, res) {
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
    cloudinary.uploader.destroy(up.public_id, { resource_type: isVideo ? 'video' : 'image' }).catch(function () {});
    return res.status(400).json({ error: 'slot לא מוכר: ' + slot });
  }

  await r.save();
  res.json({ ok: true, image: picture, restaurant: r });
}

async function handleGalleryDelete(r, req, res) {
  const i = parseInt(req.params.index, 10);
  if (!r.gallery[i]) return res.status(404).json({ error: 'אין תמונה במקום הזה' });
  const publicId = r.gallery[i].publicId;
  r.gallery.splice(i, 1);
  await r.save();
  if (publicId) { cloudinary.uploader.destroy(publicId).catch(function () {}); }
  res.json({ ok: true, restaurant: r });
}

router.post('/admin/restaurants/:id/upload', requireAdmin, upload.single('file'), async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    await handleUpload(r, req, res);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/admin/restaurants/:id/gallery/:index', requireAdmin, async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });
    await handleGalleryDelete(r, req, res);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* The owner's login: the admin creates it (username + password) for a restaurant. */
router.put('/admin/restaurants/:id/credentials', requireAdmin, async (req, res) => {
  try {
    const r = await Restaurant.findById(req.params.id);
    if (!r) return res.status(404).json({ error: 'Not found' });

    const username = String((req.body && req.body.username) || '').trim().toLowerCase();
    const password = String((req.body && req.body.password) || '');

    if (!username) {                       // empty username = take the access away
      r.username = undefined;
      r.password = undefined;
      await r.save();
      return res.json({ ok: true, restaurant: r });
    }
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      return res.status(400).json({ error: 'שם משתמש: 3–40 תווים, אנגלית, ספרות . _ - בלבד' });
    }
    const taken = await Restaurant.findOne({ username, _id: { $ne: r._id } });
    if (taken) return res.status(409).json({ error: 'שם המשתמש תפוס' });
    if (!r.password && password.length < 6) {
      return res.status(400).json({ error: 'צריך סיסמה של 6 תווים לפחות' });
    }
    if (password && password.length < 6) {
      return res.status(400).json({ error: 'הסיסמה חייבת להיות 6 תווים לפחות' });
    }
    r.username = username;
    if (password) r.password = password;   // hashed by the pre-save hook
    await r.save();
    res.json({ ok: true, restaurant: r });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ────────────────────────────────────────────────────────────────────
// OWNER — the restaurant's own login; sees and edits only its own page
// ────────────────────────────────────────────────────────────────────

function requireOwner(req, res, next) {
  if (req.session && req.session.restaurantId) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}
async function currentOwner(req) {
  return Restaurant.findById(req.session.restaurantId);
}

/* Throttle guessing: 8 wrong tries per IP + username, then a 15 minute pause.
   In memory — resets on restart, which is fine for this. */
const failed = new Map();
const MAX_FAILS = 8, LOCK_MS = 15 * 60 * 1000;
function throttleKey(req, username) { return (req.ip || '') + '|' + username; }
function isLocked(key) {
  const f = failed.get(key);
  if (!f) return false;
  if (f.until && f.until < Date.now()) { failed.delete(key); return false; }
  return f.n >= MAX_FAILS;
}
function noteFail(key) {
  const f = failed.get(key) || { n: 0 };
  f.n += 1;
  if (f.n >= MAX_FAILS) f.until = Date.now() + LOCK_MS;
  failed.set(key, f);
}

router.post('/restaurant/login', async (req, res) => {
  try {
    const username = String((req.body && req.body.username) || '').trim().toLowerCase();
    const password = String((req.body && req.body.password) || '');
    const key = throttleKey(req, username);
    if (isLocked(key)) return res.status(429).json({ error: 'יותר מדי נסיונות. נסו שוב בעוד כמה דקות' });

    const r = username ? await Restaurant.findOne({ username }) : null;
    const ok = r ? await r.comparePassword(password) : false;
    if (!ok) { noteFail(key); return res.status(401).json({ error: 'שם משתמש או סיסמה שגויים' }); }

    failed.delete(key);
    r.lastLogin = new Date();
    await r.save();
    req.session.restaurantId = r._id.toString();
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/restaurant/logout', (req, res) => {
  if (req.session) delete req.session.restaurantId;
  res.json({ ok: true });
});

router.get('/restaurant/me', requireOwner, async (req, res) => {
  try {
    const r = await currentOwner(req);
    if (!r) { delete req.session.restaurantId; return res.status(401).json({ error: 'Unauthorized' }); }
    const clicks = await RestaurantClick.aggregate([
      { $match: { restaurantSlug: r.slug } },
      { $group: { _id: '$type', n: { $sum: 1 } } }
    ]);
    res.json({ restaurant: r, clicks: clicks });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.put('/restaurant/me', requireOwner, async (req, res) => {
  try {
    const r = await currentOwner(req);
    if (!r) return res.status(401).json({ error: 'Unauthorized' });
    applyFields(r, sanitizePictures(r, req.body || {}), true);
    await r.save();
    res.json({ ok: true, restaurant: r });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.post('/restaurant/me/upload', requireOwner, upload.single('file'), async (req, res) => {
  try {
    const r = await currentOwner(req);
    if (!r) return res.status(401).json({ error: 'Unauthorized' });
    await handleUpload(r, req, res);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

router.delete('/restaurant/me/gallery/:index', requireOwner, async (req, res) => {
  try {
    const r = await currentOwner(req);
    if (!r) return res.status(401).json({ error: 'Unauthorized' });
    await handleGalleryDelete(r, req, res);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

module.exports = router;
