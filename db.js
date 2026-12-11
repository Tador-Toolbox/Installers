const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.error('❌ MongoDB error:', err));

// ─── Shared Sub-Schemas ───────────────────────────────────────────

const PortfolioImageSchema = new mongoose.Schema({
  url:        { type: String, required: true },
  publicId:   { type: String, required: true },
  status:     { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  uploadedAt: { type: Date, default: Date.now }
});

const TestimonialSchema = new mongoose.Schema({
  clientName: { type: String, required: true },
  text:       { type: String, required: true },
  rating:     { type: Number, min: 1, max: 5, default: 5 }
});

const NotificationSchema = new mongoose.Schema({
  message:   { type: String, required: true },
  read:      { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

// ─── Installer Schema ─────────────────────────────────────────────

const InstallerSchema = new mongoose.Schema({
  slug:         { type: String, required: true, unique: true, lowercase: true, trim: true },
  username:     { type: String, required: true, unique: true, trim: true },
  password:     { type: String, required: true },
  name:         { type: String, required: true },
  businessName: { type: String, default: '' },
  phone:        { type: String, default: '' },
  whatsapp:     { type: String, default: '' },
  tagline:      { type: String, default: '' },
  about:        { type: String, default: '' },
  services:     [{ type: String }],
  areas:        [{ type: String }],
  profileImage: { url: String, publicId: String },
  heroImage:    { url: String, publicId: String },
  logo:         { url: String, publicId: String },
  facebook:     { type: String, default: '' },
  instagram:    { type: String, default: '' },
  badge:          { type: String, default: 'מומחה מוסמך ומנוסה' },
  checklistItems: [{ type: String }],
  trustItems:     [{ type: String }],
  template:       { type: String, enum: ['white','dark','red'], default: 'white' },
  popup: {
    active:    { type: Boolean, default: false },
    title:     { type: String, default: '' },
    text:      { type: String, default: '' },
    btnText:   { type: String, default: 'קבל הצעת מחיר' },
    image:     { url: String, publicId: String },
    delay:     { type: Number, default: 3 }
  },
  portfolioImages: [PortfolioImageSchema],
  testimonials:    [TestimonialSchema],
  notifications:   [NotificationSchema],
  isActive:   { type: Boolean, default: true },
  createdAt:  { type: Date, default: Date.now },
  lastLogin:  { type: Date },
  loginCount: { type: Number, default: 0 }
});

InstallerSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});
InstallerSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

// ─── Designer Schema ──────────────────────────────────────────────

const DesignerSchema = new mongoose.Schema({
  slug:            { type: String, required: true, unique: true, lowercase: true, trim: true },
  username:        { type: String, required: true, unique: true, trim: true },
  password:        { type: String, required: true },
  name:            { type: String, required: true },
  businessName:    { type: String, default: '' },
  phone:           { type: String, default: '' },
  whatsapp:        { type: String, default: '' },
  tagline:         { type: String, default: '' },
  about:           { type: String, default: '' },
  services:        [{ type: String }],
  areas:           [{ type: String }],
  specialties:     [{ type: String }],
  yearsExperience: { type: Number, default: 0 },
  projectsDone:    { type: Number, default: 0 },
  profileImage: { url: String, publicId: String },
  heroImage:    { url: String, publicId: String },
  logo:         { url: String, publicId: String },
  facebook:     { type: String, default: '' },
  instagram:    { type: String, default: '' },
  badge:          { type: String, default: 'מעצבת פנים מובילה' },
  checklistItems: [{ type: String }],
  trustItems:     [{ type: String }],
  template:       { type: String, enum: ['elegant','minimal','bold','industry','industry-en','industry-en-v2'], default: 'elegant' },
  hideCredit:     { type: Boolean, default: false },   // admin: hide the "Proudly built by Tador" footer line
  shortLink:      { type: String, default: '', lowercase: true, trim: true },   // admin: short address, e.g. "haia" → installers.co.il/haia
  // Hebrew version of the content, shown on /d/<slug>?lang=he (English templates). Empty field = English is shown.
  he: {
    name:         { type: String, default: '' },
    businessName: { type: String, default: '' },
    badge:        { type: String, default: '' },
    tagline:      { type: String, default: '' },
    about:        { type: String, default: '' },
    services:     [{ type: String }],   // same order as services
    specialties:  [{ type: String }],
    areas:        [{ type: String }],
    trustItems:   [{ type: String }],
    testimonials: [{ _id: false, clientName: { type: String, default: '' }, text: { type: String, default: '' } }],
    popup: {
      title:   { type: String, default: '' },
      text:    { type: String, default: '' },
      btnText: { type: String, default: '' }
    }
  },
  popup: {
    active:    { type: Boolean, default: false },
    title:     { type: String, default: '' },
    text:      { type: String, default: '' },
    btnText:   { type: String, default: 'לייעוץ חינם' },
    image:     { url: String, publicId: String },
    delay:     { type: Number, default: 3 }
  },
  portfolioImages: [PortfolioImageSchema],
  testimonials:    [TestimonialSchema],
  notifications:   [NotificationSchema],
  isActive:   { type: Boolean, default: true },
  createdAt:  { type: Date, default: Date.now },
  lastLogin:  { type: Date },
  loginCount: { type: Number, default: 0 }
});

DesignerSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});
DesignerSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

// ─── Lead Schemas ─────────────────────────────────────────────────

const LeadSchema = new mongoose.Schema({
  installerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Installer', required: true },
  installerSlug: { type: String, required: true },
  name:          { type: String, required: true },
  phone:         { type: String, required: true },
  serviceType:   { type: String, default: '' },
  message:       { type: String, default: '' },
  read:          { type: Boolean, default: false },
  createdAt:     { type: Date, default: Date.now }
});

const DesignerLeadSchema = new mongoose.Schema({
  designerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Designer', required: true },
  designerSlug: { type: String, required: true },
  name:         { type: String, required: true },
  phone:        { type: String, required: true },
  serviceType:  { type: String, default: '' },
  message:      { type: String, default: '' },
  read:         { type: Boolean, default: false },
  createdAt:    { type: Date, default: Date.now }
});

// ─── Admin Schema ─────────────────────────────────────────────────

const AdminSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }
});
AdminSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});
AdminSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

// ─── Click Analytics ──────────────────────────────────────────────

const ClickEventSchema = new mongoose.Schema({
  installerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Installer', required: true },
  installerSlug: { type: String, required: true },
  type:          { type: String, enum: ['call', 'whatsapp', 'quote'], required: true },
  createdAt:     { type: Date, default: Date.now }
});

const DesignerClickEventSchema = new mongoose.Schema({
  designerId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Designer', required: true },
  designerSlug: { type: String, required: true },
  type:         { type: String, enum: ['call', 'whatsapp', 'quote'], required: true },
  createdAt:    { type: Date, default: Date.now }
});

// ─── Order Schema ─────────────────────────────────────────────────

const OrderSchema = new mongoose.Schema({
  installerId:    { type: mongoose.Schema.Types.ObjectId, ref: 'Installer', required: true },
  installerSlug:  { type: String, required: true },
  installerName:  { type: String, required: true },
  installerPhone: { type: String, default: '' },
  orderType:      { type: String, required: true },
  notes:          { type: String, default: '' },
  status:         { type: String, enum: ['pending','processing','done'], default: 'pending' },
  read:           { type: Boolean, default: false },
  createdAt:      { type: Date, default: Date.now }
});

// ─── Restaurant Schema ────────────────────────────────────────────
// A restaurant is the third tenant type, next to Installer and Designer.
// The page is a campaign landing page we run for the business, so it is noindex by
// default. The admin manages everything; the owner can optionally get a login
// (username + password, set by the admin) to edit the content of their own page.

const TrayRollSchema = new mongoose.Schema({
  name:  { type: String, default: '' },
  image: { url: String, publicId: String }
}, { _id: false });

const TraySchema = new mongoose.Schema({
  name:  { type: String, required: true },
  desc:  { type: String, default: '' },
  price: { type: String, default: '' },
  note:  { type: String, default: '' },          // the small line under the price, e.g. "כולל רטבים"
  image: { url: String, publicId: String },
  rolls: [TrayRollSchema]                        // the small pictures under each tray
});

const DishSchema = new mongoose.Schema({
  name:  { type: String, required: true },
  price: { type: String, default: '' },
  image: { url: String, publicId: String }
});

const RestaurantSchema = new mongoose.Schema({
  slug:         { type: String, required: true, unique: true, lowercase: true, trim: true },
  name:         { type: String, required: true },          // e.g. אצה
  branch:       { type: String, default: '' },             // e.g. ביג קסטינה
  tagline:      { type: String, default: '' },
  about:        { type: String, default: '' },
  /* Every word on the page is a field. Empty means "use the built-in wording",
     so an untouched restaurant still reads correctly. */
  traysEyebrow:  { type: String, default: '' },            // "הכי מוזמנים"
  traysTitle:    { type: String, default: '' },            // "מגשי מסיבה"
  insideLabel:   { type: String, default: '' },            // "מה יש במגש"
  dishesEyebrow: { type: String, default: '' },            // "מהבר"
  dishesTitle:   { type: String, default: '' },            // "הרולים שלנו"
  galleryEyebrow:{ type: String, default: '' },            // "הבר"
  galleryTitle:  { type: String, default: '' },            // "איך זה נראה אצלנו"
  orderEyebrow:  { type: String, default: '' },            // "הזמנה"
  orderTitle:    { type: String, default: '' },            // "מזמינים מראש, אוספים חם"
  orderText:     { type: String, default: '' },            // the line under it
  branchEyebrow: { type: String, default: '' },            // "הסניף"
  branchTitle:   { type: String, default: '' },            // defaults to the branch name
  addressLabel:  { type: String, default: '' },            // "כתובת"
  hoursLabel:    { type: String, default: '' },            // "שעות"
  phoneLabel:    { type: String, default: '' },            // "טלפון"
  mapLabel:      { type: String, default: '' },            // "פתיחה בניווט →"
  scrollLabel:   { type: String, default: '' },            // "גללו"
  footerText:    { type: String, default: '' },            // "כל הזכויות שמורות"

  phone:        { type: String, default: '' },
  whatsapp:     { type: String, default: '' },
  address:      { type: String, default: '' },
  mapUrl:       { type: String, default: '' },
  hours:        { type: String, default: '' },             // free text, line breaks kept

  // where the order actually happens — these are other people's systems, we only link out
  orderUrl:     { type: String, default: '' },
  orderLabel:   { type: String, default: 'הזמנה מקדימה' },
  woltUrl:      { type: String, default: '' },
  woltLabel:    { type: String, default: 'הזמנה בוולט' },

  heroVideo:    { url: String, publicId: String },
  heroPoster:   { url: String, publicId: String },
  logo:         { url: String, publicId: String },

  trays:        [TraySchema],
  dishes:       [DishSchema],
  gallery:       [{ url: String, publicId: String }],

  accent:       { type: String, enum: ['gold','red'], default: 'gold' },
  pixelId:      { type: String, default: '' },             // Meta pixel for the campaign
  noindex:      { type: Boolean, default: true },          // a campaign page must not compete with the brand's own site
  isActive:     { type: Boolean, default: true },

  // owner login — optional, created by the admin. Absent (not '') when there is none,
  // so the unique+sparse index only covers restaurants that actually have a login.
  username:     { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  password:     { type: String },
  lastLogin:    { type: Date },
  createdAt:    { type: Date, default: Date.now }
});

RestaurantSchema.pre('save', async function (next) {
  if (!this.password || !this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});
RestaurantSchema.methods.comparePassword = function (plain) {
  return this.password ? bcrypt.compare(plain, this.password) : Promise.resolve(false);
};
// the hash never leaves the server, whichever route serialises the document
RestaurantSchema.set('toJSON', { transform: function (doc, ret) { delete ret.password; return ret; } });

const RestaurantClickSchema = new mongoose.Schema({
  restaurantId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Restaurant', required: true },
  restaurantSlug: { type: String, required: true },
  type:           { type: String, default: '' },           // order_site / order_wolt / order_sticky / call / waze
  createdAt:      { type: Date, default: Date.now }
});

// ─── Models ───────────────────────────────────────────────────────

const Installer          = mongoose.model('Installer', InstallerSchema);
const Designer           = mongoose.model('Designer', DesignerSchema);
const Lead               = mongoose.model('Lead', LeadSchema);
const DesignerLead       = mongoose.model('DesignerLead', DesignerLeadSchema);
const Admin              = mongoose.model('Admin', AdminSchema);
const ClickEvent         = mongoose.model('ClickEvent', ClickEventSchema);
const DesignerClickEvent = mongoose.model('DesignerClickEvent', DesignerClickEventSchema);
const Order              = mongoose.model('Order', OrderSchema);
const Restaurant         = mongoose.model('Restaurant', RestaurantSchema);
const RestaurantClick    = mongoose.model('RestaurantClick', RestaurantClickSchema);

// ─── Seed Admin ───────────────────────────────────────────────────

async function seedAdmin() {
  try {
    const exists = await Admin.findOne({ username: process.env.ADMIN_USERNAME });
    if (!exists) {
      await Admin.create({
        username: process.env.ADMIN_USERNAME || 'admin',
        password: process.env.ADMIN_PASSWORD || 'admin123'
      });
      console.log('✅ Admin seeded');
    }
  } catch (e) {
    console.error('Seed admin error:', e.message);
  }
}

setTimeout(seedAdmin, 2000);

module.exports = { Installer, Designer, Lead, DesignerLead, Admin, ClickEvent, DesignerClickEvent, Order, Restaurant, RestaurantClick };
