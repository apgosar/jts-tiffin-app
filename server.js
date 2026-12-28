require('dotenv').config();
const express      = require('express');
const cors         = require('cors');
const helmet       = require('helmet');
const path         = require('path');
const fs           = require('fs');
const { v4: uuidv4 } = require('uuid');
const rateLimit    = require('express-rate-limit');
const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const app = express();
app.set('trust proxy', 1); // needed when behind React dev proxy / reverse proxy

// ─── Security headers (helmet) ────────────────────────────────────────────────
app.use(helmet());

// ─── CORS ─────────────────────────────────────────────────────────────────────
app.use(cors());

// ─── Body size limit (prevents large-payload DoS) ────────────────────────────
app.use(express.json({ limit: '50kb' }));

// ─── Config ───────────────────────────────────────────────────────────────────
const USE_MOCK         = process.env.USE_MOCK_DATA === 'true';
const ADMIN_PASSWORD   = process.env.ADMIN_PASSWORD || 'changeme';
if (ADMIN_PASSWORD === 'changeme') {
  console.warn('⚠️  WARNING: ADMIN_PASSWORD is set to the default "changeme". Set a strong password in .env before going live!');
}
const SURCHARGE_AMOUNT = parseInt(process.env.OUTSIDE_DELIVERY_SURCHARGE || '40', 10);

// Borivali pincodes: comma or space-separated list configured via BORIVALI_PINCODES environment variable.
const rawPincodes = process.env.BORIVALI_PINCODES || '';
const BORIVALI_PINCODES = new Set(
  rawPincodes
    .split(/[,| \t]+/)
    .map(p => p.trim().replace(/^["']+|["']+$/g, ''))
    .filter(p => /^\d{6}$/.test(p))
);

// ─── Firebase Initialization ─────────────────────────────────────────────────
if (!USE_MOCK && !process.env.FIREBASE_CREDENTIALS_PATH && process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  console.error('ERROR: FIREBASE_CREDENTIALS_PATH not set in .env');
  process.exit(1);
}

let db = null;
if (!USE_MOCK) {
  if (process.env.FIREBASE_CREDENTIALS_JSON) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_CREDENTIALS_JSON);
    initializeApp({
      credential: cert(serviceAccount)
    });
  } else if (process.env.FIREBASE_CREDENTIALS_PATH) {
    const credPath = path.resolve(process.env.FIREBASE_CREDENTIALS_PATH);
    if (fs.existsSync(credPath)) {
      const serviceAccount = require(credPath);
      initializeApp({
        credential: cert(serviceAccount)
      });
    } else {
      console.warn(`WARNING: FIREBASE_CREDENTIALS_PATH is set to ${credPath} but the file does not exist. Falling back to Application Default Credentials.`);
      initializeApp();
    }
  } else {
    // In Google Cloud Run (production), initialize without arguments to use Application Default Credentials
    initializeApp();
  }
  db = getFirestore();
}

// ─── Rate limiting ────────────────────────────────────────────────────────────
// Disable rate limiting in test mode to prevent 429s from rapid test calls
const noopMiddleware = (_req, _res, next) => next();
const orderLimiter    = process.env.NODE_ENV === 'test' ? noopMiddleware : rateLimit({ windowMs: 15 * 60 * 1000, max: 20,  standardHeaders: true, legacyHeaders: false });
const adminLimiter    = process.env.NODE_ENV === 'test' ? noopMiddleware : rateLimit({ windowMs: 15 * 60 * 1000, max: 100, standardHeaders: true, legacyHeaders: false });
const publicLimiter   = process.env.NODE_ENV === 'test' ? noopMiddleware : rateLimit({ windowMs: 15 * 60 * 1000, max: 200, standardHeaders: true, legacyHeaders: false });
const lookupLimiter   = process.env.NODE_ENV === 'test' ? noopMiddleware : rateLimit({ windowMs: 15 * 60 * 1000, max: 10,  standardHeaders: true, legacyHeaders: false }); // phone lookup: 10/15min

// ─── Mock data ────────────────────────────────────────────────────────────────
let MOCK_MENU = [
  { name: 'Mini Lunch',  description: '3 Roti, Sabji, Dal, Rice, Salad / Sweet / Namkeen / Farsan', price: 140, available: true, category: 'Lunch', order: 0 },
  { name: 'Brunch',      description: '6 Roti, Sabji, 1/2 Dal, 1/2 Rice, Salad / Sweet / Namkeen / Farsan', price: 180, available: true, category: 'Lunch', order: 1 },
  { name: 'Full Lunch',  description: '6 Roti, Sabji, Dal, Rice, Salad / Sweet / Namkeen / Farsan', price: 220, available: true, category: 'Lunch', order: 2 },
  { name: 'Family Meal', description: '9 Roti, Sabji, Dal, Rice, Salad / Sweet / Namkeen / Farsan', price: 320, available: true, category: 'Lunch', order: 3 },
  { name: 'Choviar Special', description: 'Ragdo, 4 Kelawada, Dal Khichdi', price: 160, available: true, category: 'Choviar', qty: 4, order: 4 },
];
let MOCK_METADATA = { 
  sabji: 'Bhindi', sweet: 'Aamras', dal: 'Gujarati Dal', farsan: 'Dhokla', 
  betaTesting: 'Yes',
  breadType: 'Roti',
  rotiPrice: 8,
  puriPrice: 5,
  parathaPrice: 12,
  theplaPrice: 12,
  dalHalfPrice: 25,
  dalFullPrice: 50,
  sabjiHalfPrice: 50,
  sabjiFullPrice: 90,
  lunchCutoff: '05:00',
  choviarCutoff: '11:00',
  tiffinMatrix: {
    "Mini Lunch": { Roti: 3, Paratha: 3, Puri: 3, Namkeen: 1, Salad: 1, Farsan: 1, Sweet: 1 },
    "Brunch": { Roti: 6, Paratha: 4, Puri: 6, Namkeen: 1, Salad: 1, Farsan: 1, Sweet: 1 },
    "Full Lunch": { Roti: 6, Paratha: 4, Puri: 6, Namkeen: 1, Salad: 1, Farsan: 1, Sweet: 1 },
    "Family Meal": { Roti: 9, Paratha: 6, Puri: 9, Namkeen: 2, Salad: 2, Farsan: 2, Sweet: 2 }
  }
};

let MOCK_ORDERS    = [];
let MOCK_BULK_QUOTATIONS = [];
let MOCK_MENU_HISTORY = [];
let MOCK_CUSTOMERS = [
  {
    name: 'Keyur Shah',
    phone: '9876543210',
    wingFlat: 'A-101',
    building: 'Shanti Sadan',
    street: 'Station Road',
    landmark: 'Near Jain Temple',
    locality: 'Borivali West',
    pincode: '400092',
    address: 'A-101, Shanti Sadan, Station Road, Near Jain Temple, Borivali West – 400092',
    instructions: 'Leave at security',
    addresses: [
      {
        id: 'addr_1',
        name: 'Keyur Shah (Home)',
        wingFlat: 'A-101',
        building: 'Shanti Sadan',
        street: 'Station Road',
        landmark: 'Near Jain Temple',
        locality: 'Borivali West',
        pincode: '400092',
        address: 'A-101, Shanti Sadan, Station Road, Near Jain Temple, Borivali West – 400092',
        instructions: 'Leave at security',
        isDefault: true
      }
    ]
  }
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function parseJsonSafe(str, fallback = []) {
  try { return JSON.parse(str); } catch { return fallback; }
}

async function getMenuForPricing() {
  if (USE_MOCK) return { menuItems: MOCK_MENU, metadata: MOCK_METADATA };
  
  const menuSnap = await db.collection('menu').get();
  let menuItems = menuSnap.docs.map(doc => doc.data());
  
  // Sort menu items in specific order: Lunch meals first, then remaining items by their order
  const orderList = ['Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal'];
  menuItems.sort((a, b) => {
    const idxA = orderList.indexOf(a.name);
    const idxB = orderList.indexOf(b.name);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    if (typeof a.order === 'number' && typeof b.order === 'number') {
      return a.order - b.order;
    }
    if (typeof a.order === 'number') return -1;
    if (typeof b.order === 'number') return 1;
    return 0;
  });
  
  const metaDoc = await db.collection('metadata').doc('global').get();
  const metadata = metaDoc.exists ? metaDoc.data() : {};
  
  return { menuItems, metadata };
}

function computeServerPrice(itemObj, menuItems, metadata) {
  const itemName = itemObj.name || '';
  const clientCategory = itemObj.category;
  const meta = metadata || {};

  const isChoviarCombo = itemName === 'Full Choviar' || itemName === 'Choviar' || itemName === 'Choviar Special' || itemName === 'Family Choviar';
  if (isChoviarCombo) {
    const directItem = (menuItems || []).find(m => m.category === 'Choviar' && m.name && m.name.trim() === itemName && Number(m.price) > 0);
    if (directItem) {
      return { price: Number(directItem.price), category: 'Choviar' };
    }
    const choviarItems = (menuItems || []).filter(m => m.category === 'Choviar' && m.name && m.name.trim() && !['Full Choviar', 'Choviar', 'Choviar Special', 'Family Choviar'].includes(m.name.trim()));
    if (choviarItems.length > 0) {
      const exactPrice = choviarItems.reduce((sum, item) => {
        const qty = Number(item.qty) || 1;
        const rate = Number(item.price) || 0;
        return sum + (qty * rate);
      }, 0);
      if (itemName === 'Family Choviar') {
        const price = Math.round((exactPrice * 1.5) / 5) * 5;
        return { price, category: 'Choviar' };
      } else {
        const price = Math.round(exactPrice / 5) * 5;
        return { price, category: 'Choviar' };
      }
    }
    return { price: itemName === 'Family Choviar' ? 225 : 150, category: 'Choviar' };
  }

  if (clientCategory === 'Choviar') {
    let matchName = itemName;
    let isSingle = false;
    if (itemName.endsWith(' (Single)')) {
      matchName = itemName.replace(' (Single)', '');
      isSingle = true;
    } else if (itemName.endsWith(' (Full Plate)')) {
      matchName = itemName.replace(' (Full Plate)', '');
    }

    const chItem = (menuItems || []).find(m => m.category === 'Choviar' && m.name === matchName);
    if (chItem) {
      if (!isSingle && chItem.qty > 1) {
        return { price: Number(chItem.price) * Number(chItem.qty), category: 'Choviar' };
      }
      return { price: Number(chItem.price), category: 'Choviar' };
    }
  }

  const breadType = meta.breadType || 'Roti';
  const getBreadPrice = (type) => {
    const t = (type || '').toLowerCase();
    if (t === 'puri') return parseFloat(meta.puriPrice) || 5;
    if (t === 'paratha') return parseFloat(meta.parathaPrice) || 12;
    return parseFloat(meta.rotiPrice) || 8;
  };

  if (itemName === 'Paratha' || itemName === 'Extra Paratha') {
    return { price: parseFloat(meta.parathaPrice) || 12, category: 'Individual' };
  }
  if (itemName === 'Puri' || itemName === 'Extra Puri') {
    return { price: parseFloat(meta.puriPrice) || 5, category: 'Individual' };
  }
  if (itemName === 'Roti' || itemName === 'Extra Roti') {
    return { price: parseFloat(meta.rotiPrice) || 8, category: 'Individual' };
  }
  if (itemName === breadType || itemName === `Extra ${breadType}`) {
    return { price: getBreadPrice(breadType), category: 'Individual' };
  }
  if (itemName === 'Thepla' || itemName === 'Extra Thepla' || itemName === 'Thepla (Choviar)') {
    return { price: parseFloat(meta.theplaPrice) || 12, category: (itemName === 'Thepla (Choviar)' || clientCategory === 'Choviar') ? 'Choviar' : 'Individual' };
  }

  // Custom Order Items - check prefix so that dish name changes (e.g. Sabji (Full) - Bhindi vs Paneer) don't prevent price updates
  if (itemName.startsWith('Sabji (Half)')) {
    const updatedName = meta.sabji ? `Sabji (Half) - ${meta.sabji}` : itemName;
    return { price: parseFloat(meta.sabjiHalfPrice) || 0, category: 'Individual', name: updatedName };
  }
  if (itemName.startsWith('Sabji (Full)')) {
    const updatedName = meta.sabji ? `Sabji (Full) - ${meta.sabji}` : itemName;
    return { price: parseFloat(meta.sabjiFullPrice) || 0, category: 'Individual', name: updatedName };
  }
  if (itemName.startsWith('Dal / Kadhi (Half)') || itemName.startsWith('Dal (Half)')) {
    const updatedName = meta.dal ? `Dal / Kadhi (Half) - ${meta.dal}` : itemName;
    return { price: parseFloat(meta.dalHalfPrice) || 25, category: 'Individual', name: updatedName };
  }
  if (itemName.startsWith('Dal / Kadhi (Full)') || itemName.startsWith('Dal (Full)')) {
    const updatedName = meta.dal ? `Dal / Kadhi (Full) - ${meta.dal}` : itemName;
    return { price: parseFloat(meta.dalFullPrice) || 50, category: 'Individual', name: updatedName };
  }
  if (itemName.startsWith('Rice (Half)')) {
    const updatedName = meta.rice ? `Rice (Half) - ${meta.rice}` : itemName;
    return { price: parseFloat(meta.riceHalfPrice) || 0, category: 'Individual', name: updatedName };
  }
  if (itemName.startsWith('Rice (Full)')) {
    const updatedName = meta.rice ? `Rice (Full) - ${meta.rice}` : itemName;
    return { price: parseFloat(meta.riceFullPrice) || 0, category: 'Individual', name: updatedName };
  }
  if (itemName === 'Rice' || itemName.startsWith('Rice -')) {
    return { price: parseFloat(meta.ricePrice) || 0, category: 'Individual' };
  }
  if (itemName.startsWith('Farsan')) {
    const updatedName = meta.farsan ? `Farsan - ${meta.farsan}` : itemName;
    return { price: parseFloat(meta.farsanPrice) || 0, category: 'Individual', name: updatedName };
  }
  if (itemName.startsWith('Sweet')) {
    const updatedName = meta.sweet ? `Sweet - ${meta.sweet}` : itemName;
    return { price: parseFloat(meta.sweetPrice) || 0, category: 'Individual', name: updatedName };
  }

  // Regular menu item (Lunch / Choviar fallback)
  const item = (menuItems || []).find(m => m.name.toLowerCase() === itemName.toLowerCase());
  if (item) return { price: item.price, category: item.category || 'Lunch', name: item.name };

  return null;
}

function recalculateOrderTotals(order, updatedItems) {
  const zone = order.zone || getZone(order.pincode || '');

  const lunchItems = updatedItems.filter(i => i.category !== 'Choviar');
  const choviarItems = updatedItems.filter(i => i.category === 'Choviar');

  const lunchSubtotal = lunchItems.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
  const choviarSubtotal = choviarItems.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);

  let lunchSurcharge = 0;
  let choviarSurcharge = 0;

  if (zone === 'outside') {
    let lunchOutsideTiffins = lunchItems.filter(i => i.name.includes('Lunch') || i.name.includes('Meal') || i.name.includes('Brunch')).reduce((s, i) => s + (Number(i.quantity) || 1), 0);
    if (lunchOutsideTiffins === 0 && lunchItems.length > 0) lunchOutsideTiffins = 1;

    let choviarOutsideTiffins = choviarItems.filter(i => i.name.includes('Choviar') || i.name.includes('Meal')).reduce((s, i) => s + (Number(i.quantity) || 1), 0);
    if (choviarOutsideTiffins === 0 && choviarItems.length > 0) choviarOutsideTiffins = 1;

    lunchSurcharge = lunchItems.length > 0 ? 40 * lunchOutsideTiffins : 0;
    choviarSurcharge = choviarItems.length > 0 ? 40 * choviarOutsideTiffins : 0;
  } else if (zone === 'borivali') {
    const hasLunchMeal = lunchItems.some(i => ['Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal'].includes(i.name));
    const hasFullChoviar = choviarItems.some(i => ['Choviar Special', 'Full Choviar', 'Choviar', 'Family Choviar'].includes(i.name));

    if (lunchItems.length > 0 && !hasLunchMeal && lunchSubtotal < 250) lunchSurcharge = 30;
    if (choviarItems.length > 0 && !hasFullChoviar && choviarSubtotal < 250) choviarSurcharge = 30;
  }

  const exactLunchTotal = lunchItems.length > 0 ? lunchSubtotal + lunchSurcharge : 0;
  const exactChoviarTotal = choviarItems.length > 0 ? choviarSubtotal + choviarSurcharge : 0;

  const roundedLunchTotal = Math.round(exactLunchTotal / 5) * 5;
  const roundedChoviarTotal = Math.round(exactChoviarTotal / 5) * 5;

  let surchargeTotal = 0;
  let grandTotal = 0;

  if (order.category === 'Lunch') {
    surchargeTotal = lunchSurcharge;
    grandTotal = roundedLunchTotal;
  } else if (order.category === 'Choviar') {
    surchargeTotal = choviarSurcharge;
    grandTotal = roundedChoviarTotal;
  } else {
    surchargeTotal = lunchSurcharge + choviarSurcharge;
    grandTotal = roundedLunchTotal + roundedChoviarTotal;
  }

  return {
    items: updatedItems,
    itemsSummary: updatedItems.map(i => `${i.name}×${i.quantity}`).join(', '),
    surchargeTotal,
    grandTotal,
  };
}

async function syncRecurringOrdersForDate(targetDate, menuItems, metadata = {}, existingBatch = null) {
  if (!targetDate || typeof targetDate !== 'string' || !/^\d{2}\/\d{2}\/\d{4}$/.test(targetDate.trim())) {
    return { updatedCount: 0, cancelledCount: 0, valueOf: () => 0, toString: () => '0' };
  }
  const dateStr = targetDate.trim();
  const isLunchClosed = metadata.lunchClosed === 'Yes';
  const isChoviarClosed = metadata.choviarClosed === 'Yes';

  if (USE_MOCK) {
    const activeRecurring = MOCK_ORDERS.filter(o => o.date === dateStr && o.isRecurring && o.status === 'ACTIVE');
    let updatedCount = 0;
    let cancelledCount = 0;

    for (const ord of activeRecurring) {
      const isLunchOrder = ord.category === 'Lunch' || (ord.items || []).some(i => i.category !== 'Choviar');
      const isChoviarOrder = ord.category === 'Choviar' || (ord.items || []).some(i => i.category === 'Choviar');

      if (isLunchClosed && isLunchOrder && !isChoviarOrder) {
        ord.status = 'CANCELLED';
        ord.cancelledReason = 'Lunch closed by admin';
        cancelledCount++;
        continue;
      }
      if (isChoviarClosed && isChoviarOrder && !isLunchOrder) {
        ord.status = 'CANCELLED';
        ord.cancelledReason = 'Choviar closed by admin';
        cancelledCount++;
        continue;
      }
      if (isLunchClosed && isChoviarClosed) {
        ord.status = 'CANCELLED';
        ord.cancelledReason = 'Meal closed by admin';
        cancelledCount++;
        continue;
      }

      let currentItems = ord.items || [];
      if (isLunchClosed && isLunchOrder) {
        currentItems = currentItems.filter(i => i.category === 'Choviar');
        if (currentItems.length === 0) {
          ord.status = 'CANCELLED';
          ord.cancelledReason = 'Lunch closed by admin';
          cancelledCount++;
          continue;
        }
      }
      if (isChoviarClosed && isChoviarOrder) {
        currentItems = currentItems.filter(i => i.category !== 'Choviar');
        if (currentItems.length === 0) {
          ord.status = 'CANCELLED';
          ord.cancelledReason = 'Choviar closed by admin';
          cancelledCount++;
          continue;
        }
      }

      const updatedItems = currentItems.map(item => {
        const serverData = computeServerPrice(item, menuItems, metadata);
        if (serverData && typeof serverData.price === 'number') {
          return {
            ...item,
            name: serverData.name || item.name,
            price: serverData.price,
            category: serverData.category || item.category || ord.category || 'Lunch',
          };
        }
        return item;
      });
      const recalculated = recalculateOrderTotals(ord, updatedItems);
      ord.items = recalculated.items;
      ord.itemsSummary = recalculated.itemsSummary;
      ord.surchargeTotal = recalculated.surchargeTotal;
      ord.grandTotal = recalculated.grandTotal;
      updatedCount++;
    }

    return {
      updatedCount,
      cancelledCount,
      valueOf: () => updatedCount,
      toString: () => String(updatedCount)
    };
  }

  const snap = await db.collection('orders')
    .where('date', '==', dateStr)
    .where('isRecurring', '==', true)
    .where('status', '==', 'ACTIVE')
    .get();

  const docs = snap.docs || [];
  if (docs.length === 0) {
    return {
      updatedCount: 0,
      cancelledCount: 0,
      valueOf: () => 0,
      toString: () => '0'
    };
  }

  const batch = existingBatch || db.batch();
  let updatedCount = 0;
  let cancelledCount = 0;

  for (const doc of docs) {
    const orderData = typeof doc.data === 'function' ? doc.data() : (doc.ref ? doc.ref : {});
    const isLunchOrder = orderData.category === 'Lunch' || (orderData.items || []).some(i => i.category !== 'Choviar');
    const isChoviarOrder = orderData.category === 'Choviar' || (orderData.items || []).some(i => i.category === 'Choviar');

    if (isLunchClosed && isLunchOrder && !isChoviarOrder) {
      batch.update(doc.ref, {
        status: 'CANCELLED',
        cancelledReason: 'Lunch closed by admin'
      });
      cancelledCount++;
      continue;
    }
    if (isChoviarClosed && isChoviarOrder && !isLunchOrder) {
      batch.update(doc.ref, {
        status: 'CANCELLED',
        cancelledReason: 'Choviar closed by admin'
      });
      cancelledCount++;
      continue;
    }
    if (isLunchClosed && isChoviarClosed) {
      batch.update(doc.ref, {
        status: 'CANCELLED',
        cancelledReason: 'Meal closed by admin'
      });
      cancelledCount++;
      continue;
    }

    let currentItems = orderData.items || [];
    if (isLunchClosed && isLunchOrder) {
      currentItems = currentItems.filter(i => i.category === 'Choviar');
      if (currentItems.length === 0) {
        batch.update(doc.ref, {
          status: 'CANCELLED',
          cancelledReason: 'Lunch closed by admin'
        });
        cancelledCount++;
        continue;
      }
    }
    if (isChoviarClosed && isChoviarOrder) {
      currentItems = currentItems.filter(i => i.category !== 'Choviar');
      if (currentItems.length === 0) {
        batch.update(doc.ref, {
          status: 'CANCELLED',
          cancelledReason: 'Choviar closed by admin'
        });
        cancelledCount++;
        continue;
      }
    }

    const updatedItems = currentItems.map(item => {
      const serverData = computeServerPrice(item, menuItems, metadata);
      if (serverData && typeof serverData.price === 'number') {
        return {
          ...item,
          name: serverData.name || item.name,
          price: serverData.price,
          category: serverData.category || item.category || orderData.category || 'Lunch',
        };
      }
      return item;
    });

    const recalculated = recalculateOrderTotals(orderData, updatedItems);
    batch.update(doc.ref, {
      items: recalculated.items,
      itemsSummary: recalculated.itemsSummary,
      surchargeTotal: recalculated.surchargeTotal,
      grandTotal: recalculated.grandTotal,
    });
    updatedCount++;
  }

  if (!existingBatch) {
    await batch.commit();
  }

  return {
    updatedCount,
    cancelledCount,
    valueOf: () => updatedCount,
    toString: () => String(updatedCount)
  };
}

function getZone(pincode) {
  // Fail-secure: If for some reason the set is empty, default to 'outside' to prevent loss.
  if (BORIVALI_PINCODES.size === 0) return 'outside';
  return BORIVALI_PINCODES.has(String(pincode).trim()) ? 'borivali' : 'outside';
}

function formatDate(date) {
  return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatTime(date) {
  return date.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// GET /api/menu
app.get('/api/menu', publicLimiter, async (req, res) => {
  if (USE_MOCK) return res.json({ menu: MOCK_MENU, metadata: MOCK_METADATA });
  try {
    const { menuItems, metadata } = await getMenuForPricing();
    res.json({ menu: menuItems, metadata });
  } catch (err) {
    console.error('Error fetching menu:', err.message);
    res.status(500).json({ error: 'Failed to fetch menu.' });
  }
});

// GET /api/check-pincode?pincode=XXXXXX&date=DD/MM/YYYY
app.get('/api/check-pincode', publicLimiter, async (req, res) => {
  const { pincode, date } = req.query;
  if (!pincode) return res.status(400).json({ error: 'Missing pincode' });
  const zone = getZone(pincode);
  let outsideBlocked = false;
  if (zone === 'outside' && date) {
    try {
      const { metadata } = await getMenuForPricing();
      if (metadata.outsideBlockedDate === date || (Array.isArray(metadata.outsideBlockedDates) && metadata.outsideBlockedDates.includes(date))) {
        outsideBlocked = true;
      }
    } catch (e) {}
  }
  res.json({ zone, surchargePerTiffin: SURCHARGE_AMOUNT, outsideBlocked });
});

// GET /api/customer/lookup?phone=XXXXXXXXXX&date=DD/MM/YYYY
app.get('/api/customer/lookup', lookupLimiter, async (req, res) => {
  const { phone, date } = req.query;
  if (!phone || !/^[6-9]\d{9}$/.test(phone.trim())) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }
  const queryPhone = phone.trim();

  let existingOrders = [];

  if (USE_MOCK) {
    const customer = MOCK_CUSTOMERS.find(c => c.phone === queryPhone);
    const profiles = customer
      ? ((customer.addresses && Array.isArray(customer.addresses) && customer.addresses.length > 0)
          ? customer.addresses.map(a => ({ ...a, phone: customer.phone, name: a.name || customer.name }))
          : [customer])
      : [];
    if (date) {
      existingOrders = MOCK_ORDERS.filter(o => o.phone === queryPhone && o.date === date && o.status !== 'CANCELLED')
        .map(o => ({
          orderId: o.orderId,
          date: o.date,
          name: o.name,
          itemsSummary: o.itemsSummary || (o.items || []).map(i => `${i.name}×${i.quantity}`).join(', '),
          grandTotal: o.grandTotal,
          category: o.category,
          status: o.status,
          time: o.time
        }));
    }
    return res.json({ found: profiles.length > 0, profiles, existingOrders });
  }

  try {
    const customerDoc = await db.collection('customers').doc(queryPhone).get();

    if (date) {
      const ordersSnap = await db.collection('orders')
        .where('phone', '==', queryPhone)
        .where('date', '==', date)
        .get();
      existingOrders = ordersSnap.docs
        .map(d => d.data())
        .filter(o => o.status !== 'CANCELLED')
        .map(o => ({
          orderId: o.orderId,
          date: o.date,
          name: o.name,
          itemsSummary: o.itemsSummary || (o.items || []).map(i => `${i.name}×${i.quantity}`).join(', '),
          grandTotal: o.grandTotal,
          category: o.category,
          status: o.status,
          time: o.time
        }));
    }

    if (customerDoc.exists) {
      const data = customerDoc.data();
      const profiles = (data.addresses && Array.isArray(data.addresses) && data.addresses.length > 0)
        ? data.addresses.map(a => ({ ...a, phone: data.phone, name: a.name || data.name }))
        : [data];
      return res.json({ found: true, profiles, existingOrders });
    } else {
      return res.json({ found: false, profiles: [], existingOrders });
    }
  } catch (err) {
    console.error('Error looking up customer:', err.message);
    res.status(500).json({ error: 'Failed to look up customer.' });
  }
});

// POST /api/orders
app.post('/api/orders', orderLimiter, async (req, res) => {
  const { customer, items } = req.body;

  if (!customer || !items) {
    return res.status(400).json({ error: 'Missing required fields: customer, items' });
  }
  const required = ['name', 'phone', 'wingFlat', 'building', 'street', 'locality', 'pincode', 'address'];
  for (const f of required) {
    if (!customer[f] || !String(customer[f]).trim()) {
      return res.status(400).json({ error: `Missing customer field: ${f}` });
    }
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'No items in order' });
  }
  if (!/^\d{6}$/.test(customer.pincode.trim())) {
    return res.status(400).json({ error: 'Invalid PINCODE' });
  }

  const MAX_QTY_PER_ITEM = 20;
  const MAX_EXTRA_ROTI_QTY = 50;
  const MAX_ROTI_QTY = 200;
  const MAX_ITEM_TYPES   = 50;
  if (items.length > MAX_ITEM_TYPES) {
    return res.status(400).json({ error: `Too many item types. Maximum ${MAX_ITEM_TYPES} allowed per order.` });
  }
  for (const item of items) {
    const qty = parseInt(item.quantity, 10);
    let minLimit = 1;
    let limit = MAX_QTY_PER_ITEM;
    if (item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') {
      minLimit = 6;
      limit = MAX_ROTI_QTY;
    } else if (item.name === 'Roti') {
      limit = MAX_ROTI_QTY;
    } else if (/^(extra\s+)?(roti|paratha|puri)$/i.test((item.name || '').trim()) || (item.name || '').toLowerCase().startsWith('extra ')) {
      limit = MAX_EXTRA_ROTI_QTY;
    }
    if (!qty || qty < minLimit || qty > limit) {
      if ((item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') && qty < 6) {
        return res.status(400).json({ error: 'Minimum order quantity for Thepla is 6 pcs.' });
      }
      return res.status(400).json({ error: `Invalid quantity for "${item.name}". Must be ${minLimit}–${limit}.` });
    }
  }

  let menuItems, metadata;
  try {
    const result = await getMenuForPricing();
    menuItems = result.menuItems;
    metadata = result.metadata;
  } catch (err) {
    console.error('[INTERNAL] Failed to fetch menu for pricing:', err.message);
    return res.status(500).json({ error: 'Failed to validate order. Please try again.' });
  }

  const validatedItems = [];
  for (const item of items) {
    const serverData = computeServerPrice(item, menuItems, metadata);
    if (!serverData) {
      return res.status(400).json({ error: `Unknown or invalid item: "${item.name}"` });
    }
    const qty = parseInt(item.quantity, 10);
    if ((item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') && qty < 6) {
      return res.status(400).json({ error: 'Minimum order quantity for Thepla is 6 pcs.' });
    }
    validatedItems.push({ name: item.name, price: serverData.price, quantity: qty, category: serverData.category });
  }

  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istTime = new Date(utc + (3600000 * 5.5));
  const istHour = istTime.getHours();

  const betaTesting = metadata.betaTesting === 'Yes';
  const lunchCutoff = parseInt(metadata.lunchCutoff?.split(':')[0] || '5', 10);
  const choviarCutoff = parseInt(metadata.choviarCutoff?.split(':')[0] || '11', 10);

  // Determine target date (delivery date)
  let deliveryTime = null;
  const todayDateObj = new Date(istTime);
  todayDateObj.setHours(0, 0, 0, 0);

  if (metadata.liveMenuDate && /^\d{2}\/\d{2}\/\d{4}$/.test(metadata.liveMenuDate)) {
    const [d, m, y] = metadata.liveMenuDate.split('/');
    const liveDateObj = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
    liveDateObj.setHours(0, 0, 0, 0);
    if (liveDateObj >= todayDateObj) {
      deliveryTime = liveDateObj;
    }
  }

  if (!deliveryTime) {
    deliveryTime = new Date(istTime);
    if (istHour >= 19) {
      deliveryTime.setDate(deliveryTime.getDate() + 1);
    }
    deliveryTime.setHours(0, 0, 0, 0);
  }
  
  const date = `${String(deliveryTime.getDate()).padStart(2, '0')}/${String(deliveryTime.getMonth() + 1).padStart(2, '0')}/${deliveryTime.getFullYear()}`;

  if (!betaTesting) {
    const hasLunch = validatedItems.some(i => i.category !== 'Choviar');
    const hasChoviar = validatedItems.some(i => i.category === 'Choviar');

    if (hasLunch && metadata.lunchClosed === 'Yes') {
      return res.status(400).json({ error: `Lunch is closed for ${date}.` });
    }
    if (hasChoviar && metadata.choviarClosed === 'Yes') {
      return res.status(400).json({ error: `Choviar is closed for ${date}.` });
    }

    if (hasLunch) {
      const [lHr = '5', lMin = '0'] = (metadata.lunchCutoff || '05:00').split(':');
      const lunchCutoffDay = metadata.lunchCutoffDay || 'Same Day';
      const lunchCutoffTime = new Date(deliveryTime);
      if (lunchCutoffDay === 'Previous Day') {
        lunchCutoffTime.setDate(lunchCutoffTime.getDate() - 1);
      }
      lunchCutoffTime.setHours(parseInt(lHr, 10), parseInt(lMin, 10), 0, 0);

      if (istTime >= lunchCutoffTime) {
        return res.status(400).json({ error: `Lunch order cutoff (${metadata.lunchCutoff || '05:00'} ${lunchCutoffDay === 'Previous Day' ? 'Yesterday' : 'Today'}) has passed for the selected delivery day.` });
      }
    }

    if (hasChoviar) {
      const [cHr = '11', cMin = '0'] = (metadata.choviarCutoff || '11:00').split(':');
      const choviarCutoffDay = metadata.choviarCutoffDay || 'Same Day';
      const choviarCutoffTime = new Date(deliveryTime);
      if (choviarCutoffDay === 'Previous Day') {
        choviarCutoffTime.setDate(choviarCutoffTime.getDate() - 1);
      }
      choviarCutoffTime.setHours(parseInt(cHr, 10), parseInt(cMin, 10), 0, 0);

      if (istTime >= choviarCutoffTime) {
        return res.status(400).json({ error: `Choviar order cutoff (${metadata.choviarCutoff || '11:00'} ${choviarCutoffDay === 'Previous Day' ? 'Yesterday' : 'Today'}) has passed for the selected delivery day.` });
      }
    }
  }

  const zone = getZone(customer.pincode.trim());
  const subtotal = validatedItems.reduce((s, i) => s + i.price * i.quantity, 0);
  
  const baseOrderId  = uuidv4().slice(0, 8).toUpperCase();

  if (zone === 'outside') {
    const isBlocked = metadata.outsideBlockedDate === date || (Array.isArray(metadata.outsideBlockedDates) && metadata.outsideBlockedDates.includes(date));
    if (isBlocked) {
      return res.status(400).json({ error: 'Outside Borivali orders are closed because of Dabbawala Mama Holiday' });
    }
  }
  const time = formatTime(now);

  const lunchItems = validatedItems.filter(i => i.category !== 'Choviar');
  const choviarItems = validatedItems.filter(i => i.category === 'Choviar').map(i => ({
    ...i,
    name: i.name === 'Thepla (Choviar)' ? 'Thepla' : i.name
  }));

  const lunchSubtotal = lunchItems.reduce((s, i) => s + i.price * i.quantity, 0);
  const choviarSubtotal = choviarItems.reduce((s, i) => s + i.price * i.quantity, 0);

  let lunchSurcharge = 0;
  let choviarSurcharge = 0;

  if (zone === 'outside') {
    let lunchOutsideTiffins = lunchItems.filter(i => i.name.includes('Lunch') || i.name.includes('Meal') || i.name.includes('Brunch')).reduce((s, i) => s + i.quantity, 0);
    if (lunchOutsideTiffins === 0 && lunchItems.length > 0) lunchOutsideTiffins = 1;
    
    let choviarOutsideTiffins = choviarItems.filter(i => i.name.includes('Choviar') || i.name.includes('Meal')).reduce((s, i) => s + i.quantity, 0);
    if (choviarOutsideTiffins === 0 && choviarItems.length > 0) choviarOutsideTiffins = 1;

    lunchSurcharge = lunchItems.length > 0 ? 40 * lunchOutsideTiffins : 0;
    choviarSurcharge = choviarItems.length > 0 ? 40 * choviarOutsideTiffins : 0;
  } else if (zone === 'borivali') {
    const hasLunchMeal = lunchItems.some(i => ['Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal'].includes(i.name));
    const hasFullChoviar = choviarItems.some(i => ['Choviar Special', 'Full Choviar', 'Choviar', 'Family Choviar'].includes(i.name));
    
    if (lunchItems.length > 0 && !hasLunchMeal && lunchSubtotal < 250) lunchSurcharge = 30;
    if (choviarItems.length > 0 && !hasFullChoviar && choviarSubtotal < 250) choviarSurcharge = 30;
  }

  const exactLunchTotal = lunchItems.length > 0 ? lunchSubtotal + lunchSurcharge : 0;
  const exactChoviarTotal = choviarItems.length > 0 ? choviarSubtotal + choviarSurcharge : 0;

  const roundedLunchTotal = Math.round(exactLunchTotal / 5) * 5;
  const roundedChoviarTotal = Math.round(exactChoviarTotal / 5) * 5;

  const lunchRoundOff = roundedLunchTotal - exactLunchTotal;
  const choviarRoundOff = roundedChoviarTotal - exactChoviarTotal;

  const totalSurcharge = lunchSurcharge + choviarSurcharge;
  const grandTotalRounded = roundedLunchTotal + roundedChoviarTotal;

  const subOrders = [];
  
  if (lunchItems.length > 0) {
    subOrders.push({
      orderId: choviarItems.length > 0 ? `${baseOrderId}-L` : baseOrderId,
      items: lunchItems,
      subtotal: lunchSubtotal,
      surchargeTotal: lunchSurcharge,
      roundOffAmount: lunchRoundOff,
      grandTotal: roundedLunchTotal,
      category: 'Lunch'
    });
  }

  if (choviarItems.length > 0) {
    subOrders.push({
      orderId: lunchItems.length > 0 ? `${baseOrderId}-C` : baseOrderId,
      items: choviarItems,
      subtotal: choviarSubtotal,
      surchargeTotal: choviarSurcharge,
      roundOffAmount: choviarRoundOff,
      grandTotal: roundedChoviarTotal,
      category: 'Choviar'
    });
  }

  const customerRecord = {
    name:     customer.name.trim(),
    phone:    customer.phone.trim(),
    wingFlat: customer.wingFlat.trim(),
    building: customer.building.trim(),
    street:   customer.street.trim(),
    landmark: (customer.landmark || '').trim(),
    locality: customer.locality.trim(),
    pincode:  customer.pincode.trim(),
    address:  customer.address.trim(),
    lastOrderDate: date,
    instructions: (customer.instructions || '').trim(),
  };

  if (USE_MOCK) {
    for (const sub of subOrders) {
      MOCK_ORDERS.push({
        orderId: sub.orderId, date, time,
        ...customerRecord,
        zone,
        items: sub.items,
        itemsSummary: sub.items.map(i => `${i.name}×${i.quantity}`).join(', '),
        surchargeTotal: sub.surchargeTotal,
        grandTotal: sub.grandTotal,
        deliveryPerson: '',
        routeOrder: 9999,
        paymentReceived: false,
        paymentMethod: 'Cash',
        amountReceived: '',
        status: 'ACTIVE'
      });
    }

    const existingIdx = MOCK_CUSTOMERS.findIndex(c => c.phone === customer.phone.trim());
    if (existingIdx >= 0) {
      MOCK_CUSTOMERS[existingIdx] = customerRecord;
    } else {
      MOCK_CUSTOMERS.push(customerRecord);
    }

    return res.json({ success: true, orderId: baseOrderId, zone, surchargeTotal: totalSurcharge, grandTotal: grandTotalRounded, date });
  }

  try {
    const batch = db.batch();

    for (const sub of subOrders) {
      const orderRef = db.collection('orders').doc(sub.orderId);
      batch.set(orderRef, {
        orderId: sub.orderId, date, time,
        createdAt: FieldValue.serverTimestamp(),
        ...customerRecord,
        zone,
        items: sub.items,
        itemsSummary: sub.items.map(i => `${i.name}×${i.quantity}`).join(', '),
        surchargeTotal: sub.surchargeTotal,
        grandTotal: sub.grandTotal,
        deliveryPerson: '',
        routeOrder: 9999,
        paymentReceived: false,
        paymentMethod: 'Cash',
        amountReceived: '',
        status: 'ACTIVE',
        category: sub.category
      });
    }

    const custRef = db.collection('customers').doc(customer.phone.trim());
    batch.set(custRef, customerRecord, { merge: true });

    await batch.commit();

    res.json({ 
      success: true, 
      orderId: baseOrderId, 
      zone, 
      surchargeTotal: totalSurcharge, 
      grandTotal: grandTotalRounded,
      date
    });
  } catch (err) {
    console.error('Error writing order:', err.message);
    res.status(500).json({ error: 'Failed to place order. Please try again later.' });
  }
});

// POST /api/orders/recurring
app.post('/api/orders/recurring', orderLimiter, async (req, res) => {
  const { customer, items, deliveryDates } = req.body;

  if (!customer || !items || !deliveryDates || !Array.isArray(deliveryDates)) {
    return res.status(400).json({ error: 'Missing required fields: customer, items, deliveryDates' });
  }
  const required = ['name', 'phone', 'wingFlat', 'building', 'street', 'locality', 'pincode', 'address'];
  for (const f of required) {
    if (!customer[f] || !String(customer[f]).trim()) {
      return res.status(400).json({ error: `Missing customer field: ${f}` });
    }
  }
  if (!/^\d{6}$/.test(customer.pincode.trim())) {
    return res.status(400).json({ error: 'Invalid PINCODE' });
  }

  let menuItems, metadata;
  try {
    const result = await getMenuForPricing();
    menuItems = result.menuItems;
    metadata = result.metadata;
  } catch (err) {
    return res.status(500).json({ error: 'Failed to validate order. Please try again.' });
  }

  const validatedItems = [];
  for (const item of items) {
    const serverData = computeServerPrice(item, menuItems, metadata);
    if (!serverData) return res.status(400).json({ error: `Unknown item: ${item.name}` });
    const qty = parseInt(item.quantity, 10);
    let minLimit = 1;
    let limit = 20;
    if (item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') {
      minLimit = 6;
      limit = 200;
    } else if (item.name === 'Roti') {
      limit = 200;
    } else if (/^(extra\s+)?(roti|paratha|puri)$/i.test((item.name || '').trim()) || (item.name || '').toLowerCase().startsWith('extra ')) {
      limit = 50;
    }
    if (!qty || qty < minLimit || qty > limit) {
      if ((item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') && qty < 6) {
        return res.status(400).json({ error: 'Minimum order quantity for Thepla is 6 pcs.' });
      }
      return res.status(400).json({ error: `Invalid quantity for "${item.name}". Must be ${minLimit}–${limit}.` });
    }
    validatedItems.push({ name: item.name, price: serverData.price, quantity: qty, category: serverData.category });
  }

  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istTime = new Date(utc + (3600000 * 5.5));
  const betaTesting = metadata.betaTesting === 'Yes';

  if (!betaTesting && deliveryDates.length > 0) {
    const firstDay = deliveryDates[0];
    const [d, m, y] = firstDay.dateStr.split('/');
    const firstDeliveryTime = new Date(parseInt(y, 10), parseInt(m, 10) - 1, parseInt(d, 10));
    
    // Check if Lunch is ordered on the very first day
    const hasLunch = validatedItems.some(i => i.category !== 'Choviar') && !firstDay.skipLunch;
    const hasChoviar = validatedItems.some(i => i.category === 'Choviar') && !firstDay.skipChoviar;

    if (hasLunch) {
      const lunchCutoffHr = parseInt(metadata.lunchCutoff?.split(':')[0] || '5', 10);
      const lunchCutoffDay = metadata.lunchCutoffDay || 'Same Day';
      const lunchCutoffTime = new Date(firstDeliveryTime);
      if (lunchCutoffDay === 'Previous Day') lunchCutoffTime.setDate(lunchCutoffTime.getDate() - 1);
      lunchCutoffTime.setHours(lunchCutoffHr, 0, 0, 0);

      if (istTime >= lunchCutoffTime) {
        return res.status(400).json({ error: `Lunch order cutoff (${lunchCutoffHr}:00) has passed for the first selected delivery date (${firstDay.dateStr}).` });
      }
    }

    if (hasChoviar) {
      const choviarCutoffHr = parseInt(metadata.choviarCutoff?.split(':')[0] || '11', 10);
      const choviarCutoffDay = metadata.choviarCutoffDay || 'Same Day';
      const choviarCutoffTime = new Date(firstDeliveryTime);
      if (choviarCutoffDay === 'Previous Day') choviarCutoffTime.setDate(choviarCutoffTime.getDate() - 1);
      choviarCutoffTime.setHours(choviarCutoffHr, 0, 0, 0);

      if (istTime >= choviarCutoffTime) {
        return res.status(400).json({ error: `Choviar order cutoff (${choviarCutoffHr}:00) has passed for the first selected delivery date (${firstDay.dateStr}).` });
      }
    }
  }

  const zone = getZone(customer.pincode.trim());
  if (zone === 'outside') {
    const isBlockedDate = (dStr) => metadata.outsideBlockedDate === dStr || (Array.isArray(metadata.outsideBlockedDates) && metadata.outsideBlockedDates.includes(dStr));
    const blockedDay = deliveryDates.find(d => isBlockedDate(d.dateStr));
    if (blockedDay) {
      return res.status(400).json({ error: `Outside Borivali orders are closed on ${blockedDay.dateStr} because of Dabbawala Mama Holiday` });
    }
  }
  const subtotal = validatedItems.reduce((s, i) => s + i.price * i.quantity, 0);

  const lunchItems = validatedItems.filter(i => i.category !== 'Choviar');
  const choviarItems = validatedItems.filter(i => i.category === 'Choviar').map(i => ({
    ...i,
    name: i.name === 'Thepla (Choviar)' ? 'Thepla' : i.name
  }));

  const lunchSubtotal = lunchItems.reduce((s, i) => s + i.price * i.quantity, 0);
  const choviarSubtotal = choviarItems.reduce((s, i) => s + i.price * i.quantity, 0);

  let lunchSurcharge = 0;
  let choviarSurcharge = 0;

  if (zone === 'outside') {
    let lunchOutsideTiffins = lunchItems.filter(i => i.name.includes('Lunch') || i.name.includes('Meal') || i.name.includes('Brunch')).reduce((s, i) => s + i.quantity, 0);
    if (lunchOutsideTiffins === 0 && lunchItems.length > 0) lunchOutsideTiffins = 1;
    let choviarOutsideTiffins = choviarItems.filter(i => i.name.includes('Choviar') || i.name.includes('Meal')).reduce((s, i) => s + i.quantity, 0);
    if (choviarOutsideTiffins === 0 && choviarItems.length > 0) choviarOutsideTiffins = 1;

    lunchSurcharge = lunchItems.length > 0 ? 40 * lunchOutsideTiffins : 0;
    choviarSurcharge = choviarItems.length > 0 ? 40 * choviarOutsideTiffins : 0;
  } else if (zone === 'borivali') {
    const hasLunchMeal = lunchItems.some(i => ['Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal'].includes(i.name));
    const hasFullChoviar = choviarItems.some(i => ['Choviar Special', 'Full Choviar', 'Choviar', 'Family Choviar'].includes(i.name));
    
    if (lunchItems.length > 0 && !hasLunchMeal && lunchSubtotal < 250) lunchSurcharge = 30;
    if (choviarItems.length > 0 && !hasFullChoviar && choviarSubtotal < 250) choviarSurcharge = 30;
  }

  const totalSurcharge = lunchSurcharge + choviarSurcharge;
  const exactTotal = subtotal + totalSurcharge;
  const grandTotalRounded = Math.round(exactTotal / 5) * 5;
  const roundOffAmount = grandTotalRounded - exactTotal;

  const customerRecord = {
    name: customer.name.trim(), phone: customer.phone.trim(), wingFlat: customer.wingFlat.trim(),
    building: customer.building.trim(), street: customer.street.trim(), landmark: (customer.landmark || '').trim(),
    locality: customer.locality.trim(), pincode: customer.pincode.trim(), address: customer.address.trim(),
    lastOrderDate: deliveryDates[deliveryDates.length - 1] || formatDate(new Date()),
    instructions: (customer.instructions || '').trim(),
  };

  if (USE_MOCK) return res.json({ success: true, count: deliveryDates.length });

  try {
    const batch = db.batch();

    for (const d of deliveryDates) {
      const dateStr = typeof d === 'string' ? d : d.dateStr;
      
      const now = new Date();
      const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
      const istTime = new Date(utc + (3600000 * 5.5));
      istTime.setDate(istTime.getDate() + 1);
      const tomorrowStr = `${String(istTime.getDate()).padStart(2, '0')}/${String(istTime.getMonth() + 1).padStart(2, '0')}/${istTime.getFullYear()}`;
      
      let skipLunch = typeof d === 'object' ? d.skipLunch : false;
      let skipChoviar = typeof d === 'object' ? d.skipChoviar : false;

      if (dateStr === tomorrowStr) {
        if (metadata.lunchClosed === 'Yes') skipLunch = true;
        if (metadata.choviarClosed === 'Yes') skipChoviar = true;
      }

      const baseOrderId = uuidv4().slice(0, 8).toUpperCase();
      let roundOffApplied = false;

      if (lunchItems.length > 0 && !skipLunch) {
        const isFirst = !roundOffApplied;
        roundOffApplied = true;
        const subId = (choviarItems.length > 0 && !skipChoviar) ? `${baseOrderId}-L` : baseOrderId;
        batch.set(db.collection('orders').doc(subId), {
          orderId: subId, date: dateStr, time: '12:00', createdAt: FieldValue.serverTimestamp(),
          isRecurring: true,
          ...customerRecord, zone, items: lunchItems,
          itemsSummary: lunchItems.map(i => `${i.name}×${i.quantity}`).join(', '),
          surchargeTotal: lunchSurcharge, grandTotal: lunchSubtotal + lunchSurcharge + (isFirst ? roundOffAmount : 0),
          deliveryPerson: '', routeOrder: 9999, paymentReceived: false, paymentMethod: 'Cash', amountReceived: '', status: 'ACTIVE', category: 'Lunch'
        });
      }

      if (choviarItems.length > 0 && !skipChoviar) {
        const isFirst = !roundOffApplied;
        roundOffApplied = true;
        const subId = (lunchItems.length > 0 && !skipLunch) ? `${baseOrderId}-C` : baseOrderId;
        batch.set(db.collection('orders').doc(subId), {
          orderId: subId, date: dateStr, time: '12:00', createdAt: FieldValue.serverTimestamp(),
          isRecurring: true,
          ...customerRecord, zone, items: choviarItems,
          itemsSummary: choviarItems.map(i => `${i.name}×${i.quantity}`).join(', '),
          surchargeTotal: choviarSurcharge, grandTotal: choviarSubtotal + choviarSurcharge + (isFirst ? roundOffAmount : 0),
          deliveryPerson: '', routeOrder: 9999, paymentReceived: false, paymentMethod: 'Cash', amountReceived: '', status: 'ACTIVE', category: 'Choviar'
        });
      }
    }

    batch.set(db.collection('customers').doc(customer.phone.trim()), customerRecord, { merge: true });
    await batch.commit();
    res.json({ success: true, count: deliveryDates.length });
  } catch (err) {
    console.error('Error writing recurring order:', err.message);
    res.status(500).json({ error: 'Failed to place recurring order. Please try again later.' });
  }
});

// 📱 CUSTOMER PORTAL 📱
// GET /api/orders/manage?phone=XXXXXXXXXX
app.get('/api/orders/manage', publicLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');

  const { phone } = req.query;
  if (!phone || !/^[6-9]\d{9}$/.test(phone.trim())) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }

  const queryPhone = phone.trim();

  // Helper to parse DD/MM/YYYY to a local midnight Date obj
  const parseDate = (dStr) => {
    const [day, month, year] = dStr.split('/');
    return new Date(year, month - 1, day);
  };

  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istTime = new Date(utc + (3600000 * 5.5));
  const istHour = istTime.getHours();
  const istTodayStr = `${String(istTime.getDate()).padStart(2, '0')}/${String(istTime.getMonth() + 1).padStart(2, '0')}/${istTime.getFullYear()}`;
  const todayDateObj = parseDate(istTodayStr);

  let metadata = MOCK_METADATA;

  if (USE_MOCK) {
    const orders = MOCK_ORDERS.filter(o => o.phone === queryPhone && o.status !== 'CANCELLED');
    const mappedOrders = [];
    
    const lunchCutoff = parseInt(metadata.lunchCutoff?.split(':')[0] || '5', 10);
    const choviarCutoff = parseInt(metadata.choviarCutoff?.split(':')[0] || '11', 10);
    const betaTesting = metadata.betaTesting === 'Yes';

    for (const o of orders) {
      const oDate = parseDate(o.date);
      if (oDate > todayDateObj) {
        mappedOrders.push({ ...o, id: o.orderId, canCancel: true, canEdit: true });
      } else if (oDate.getTime() === todayDateObj.getTime()) {
        let canModify = betaTesting;
        if (!betaTesting) {
          if (o.category === 'Lunch' && istHour < lunchCutoff) canModify = true;
          if (o.category === 'Choviar' && istHour < choviarCutoff) canModify = true;
        }
        mappedOrders.push({ ...o, id: o.orderId, canCancel: canModify, canEdit: canModify });
      }
    }
    return res.json({ success: true, orders: mappedOrders.sort((a, b) => parseDate(a.date) - parseDate(b.date)) });
  }

  try {
    const metaSnap = await db.collection('metadata').doc('global').get();
    if (metaSnap.exists) metadata = metaSnap.data();
    
    const lunchCutoff = parseInt(metadata.lunchCutoff?.split(':')[0] || '5', 10);
    const choviarCutoff = parseInt(metadata.choviarCutoff?.split(':')[0] || '11', 10);
    const betaTesting = metadata.betaTesting === 'Yes';

    const snapshot = await db.collection('orders')
      .where('phone', '==', queryPhone)
      .get();
      
    const allOrders = snapshot.docs.map(doc => doc.data()).filter(o => o.status !== 'CANCELLED');
    const mappedOrders = [];
    
    for (const o of allOrders) {
      const oDate = parseDate(o.date);
      if (oDate > todayDateObj) {
        mappedOrders.push({ ...o, id: o.orderId, canCancel: true, canEdit: true });
      } else if (oDate.getTime() === todayDateObj.getTime()) {
        let canModify = betaTesting;
        if (!betaTesting) {
          if (o.category === 'Lunch' && istHour < lunchCutoff) canModify = true;
          if (o.category === 'Choviar' && istHour < choviarCutoff) canModify = true;
        }
        mappedOrders.push({ ...o, id: o.orderId, canCancel: canModify, canEdit: canModify });
      }
    }
    
    mappedOrders.sort((a, b) => parseDate(a.date) - parseDate(b.date));
    res.json({ success: true, orders: mappedOrders });
  } catch (err) {
    console.error('Error fetching customer orders:', err.message);
    res.status(500).json({ error: 'Failed to fetch your orders.' });
  }
});

// GET /api/customer/billing?phone=XXXXXXXXXX
app.get('/api/customer/billing', publicLimiter, async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');

  const { phone } = req.query;
  if (!phone || !/^[6-9]\d{9}$/.test(phone.trim())) {
    return res.status(400).json({ error: 'Invalid phone number' });
  }

  const queryPhone = phone.trim();

  const parseDate = (dStr) => {
    if (!dStr) return new Date(0);
    const [day, month, year] = dStr.split('/');
    return new Date(year, month - 1, day);
  };

  const parseDateToComp = (dStr) => {
    if (!dStr) return 0;
    if (dStr.includes('/')) {
      const parts = dStr.split('/');
      if (parts.length === 3) {
        const [d, m, y] = parts.map(Number);
        if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return y * 10000 + m * 100 + d;
      }
    } else if (dStr.includes('-')) {
      const parts = dStr.split('-');
      if (parts.length === 3) {
        const [y, m, d] = parts.map(Number);
        if (!isNaN(d) && !isNaN(m) && !isNaN(y)) return y * 10000 + m * 100 + d;
      }
    }
    return 0;
  };
  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istTime = new Date(utc + (3600000 * 5.5));
  const todayComp = istTime.getFullYear() * 10000 + (istTime.getMonth() + 1) * 100 + istTime.getDate();

  const allocateCustomerBillingOrders = (ordersList) => {
    // Sort chronologically ascending
    const sorted = [...ordersList].sort((a, b) => parseDate(a.date) - parseDate(b.date));

    // Pass 1: compute direct paid, self-allocation and excess
    sorted.forEach(o => {
      const grandTotal = Number(o.grandTotal) || 0;
      let directPaid = 0;
      if (o.paymentReceived) {
        if (o.amountReceived !== undefined && o.amountReceived !== '') {
          const amt = Number(o.amountReceived);
          directPaid = !isNaN(amt) ? amt : grandTotal;
        } else {
          directPaid = grandTotal;
        }
      }
      o.directPaid = directPaid;
      const appliedToSelf = Math.min(grandTotal, directPaid);
      o.paid = appliedToSelf;
      o.outstanding = Math.max(0, grandTotal - appliedToSelf);
      o.excessPaid = Math.max(0, directPaid - grandTotal);
      o.creditNotes = [];
    });

    // Pass 2: credit excess to previous outstanding orders, then subsequent
    sorted.forEach((o, idx) => {
      if (o.excessPaid <= 0) return;
      let remaining = o.excessPaid;

      // 1. Credit previous unpaid orders
      for (let prevIdx = idx - 1; prevIdx >= 0 && remaining > 0; prevIdx--) {
        const prev = sorted[prevIdx];
        if (prev.outstanding > 0) {
          const credit = Math.min(prev.outstanding, remaining);
          prev.paid += credit;
          prev.outstanding -= credit;
          prev.creditNotes.push(`₹${credit} credited from payment on ${o.date}`);
          o.creditNotes.push(`₹${credit} applied to ${prev.date} order`);
          remaining -= credit;
        }
      }

      // 2. Credit subsequent unpaid orders if excess remains
      for (let nextIdx = idx + 1; nextIdx < sorted.length && remaining > 0; nextIdx++) {
        const next = sorted[nextIdx];
        if (next.outstanding > 0) {
          const credit = Math.min(next.outstanding, remaining);
          next.paid += credit;
          next.outstanding -= credit;
          next.creditNotes.push(`₹${credit} credited from advance payment on ${o.date}`);
          o.creditNotes.push(`₹${credit} applied in advance to ${next.date} order`);
          remaining -= credit;
        }
      }

      if (remaining > 0) {
        o.paid += remaining;
      }
    });

    return sorted.map(o => {
      const grandTotal = Number(o.grandTotal) || 0;
      const orderComp = parseDateToComp(o.date);
      const isTillDate = orderComp <= todayComp;

      return {
        orderId: o.orderId || o.id,
        date: o.date,
        category: o.category || 'Lunch',
        itemsSummary: o.itemsSummary || (o.items || []).map(i => `${i.name}x${i.quantity}`).join(', '),
        grandTotal,
        paid: o.paid,
        directPaid: o.directPaid,
        outstanding: o.outstanding,
        isTillDate,
        isFuture: !isTillDate,
        paymentReceived: o.outstanding === 0 || !!o.paymentReceived,
        paymentMethod: o.paymentMethod || 'Cash',
        amountReceived: o.amountReceived || '',
        paymentDate: o.paymentDate || '',
        status: o.status || 'ACTIVE',
        creditNotes: o.creditNotes || []
      };
    }).sort((a, b) => parseDate(b.date) - parseDate(a.date));
  };

  if (USE_MOCK) {
    const orders = MOCK_ORDERS.filter(o => o.phone === queryPhone && o.status !== 'CANCELLED');
    const mapped = allocateCustomerBillingOrders(orders);
    const customer = MOCK_CUSTOMERS.find(c => c.phone === queryPhone) || { phone: queryPhone };
    return res.json({
      success: true,
      customer: {
        name: customer.name || 'Customer',
        phone: customer.phone,
        address: customer.address || ''
      },
      orders: mapped
    });
  }

  try {
    const [ordersSnap, custSnap] = await Promise.all([
      db.collection('orders').where('phone', '==', queryPhone).get(),
      db.collection('customers').doc(queryPhone).get()
    ]);

    const orders = ordersSnap.docs
      .map(doc => ({ id: doc.id, ...doc.data() }))
      .filter(o => o.status !== 'CANCELLED');

    const mapped = allocateCustomerBillingOrders(orders);
    const custData = custSnap.exists ? custSnap.data() : {};

    res.json({
      success: true,
      customer: {
        name: custData.name || (orders[0] && orders[0].name) || 'Customer',
        phone: queryPhone,
        address: custData.address || (orders[0] && orders[0].address) || ''
      },
      orders: mapped
    });
  } catch (err) {
    console.error('Error fetching customer billing:', err.message);
    res.status(500).json({ error: 'Failed to fetch billing information.' });
  }
});

// DELETE /api/orders/manage/:orderId?phone=XXXXXXXXXX
app.delete('/api/orders/manage/:orderId', publicLimiter, async (req, res) => {
  const { phone } = req.query;
  const { orderId } = req.params;
  
  if (!phone || !orderId) {
    return res.status(400).json({ error: 'Phone number and Order ID required' });
  }

  const queryPhone = phone.trim();
  console.log(`[DELETE /api/orders/manage] Received cancellation request: orderId=${orderId}, phone=${queryPhone}`);
  
  const parseDate = (dStr) => {
    const [day, month, year] = dStr.split('/');
    return new Date(year, month - 1, day);
  };

  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istTime = new Date(utc + (3600000 * 5.5));
  const istHour = istTime.getHours();
  const istTodayStr = `${String(istTime.getDate()).padStart(2, '0')}/${String(istTime.getMonth() + 1).padStart(2, '0')}/${istTime.getFullYear()}`;
  const todayDateObj = parseDate(istTodayStr);

  let metadata = MOCK_METADATA;

  if (USE_MOCK) {
    const order = MOCK_ORDERS.find(o => o.orderId === orderId && o.phone === queryPhone);
    if (!order) {
      console.warn(`[DELETE /api/orders/manage] Order ${orderId} not found or unauthorized for phone ${queryPhone}`);
      return res.status(404).json({ error: 'Order not found or unauthorized' });
    }
    
    const lunchCutoff = parseInt(metadata.lunchCutoff?.split(':')[0] || '5', 10);
    const choviarCutoff = parseInt(metadata.choviarCutoff?.split(':')[0] || '11', 10);
    const betaTesting = metadata.betaTesting === 'Yes';

    const oDate = parseDate(order.date);
    if (oDate < todayDateObj) return res.status(400).json({ error: 'Cannot cancel past orders' });
    if (oDate.getTime() === todayDateObj.getTime() && !betaTesting) {
      if (order.category === 'Lunch' && istHour >= lunchCutoff) return res.status(400).json({ error: `Lunch order cutoff (${lunchCutoff} AM) has passed for today` });
      if (order.category === 'Choviar' && istHour >= choviarCutoff) return res.status(400).json({ error: `Choviar order cutoff (${choviarCutoff} AM) has passed for today` });
    }
    
    order.status = 'CANCELLED';
    console.log(`[DELETE /api/orders/manage] Order ${orderId} cancelled successfully (mock)`);
    return res.json({ success: true, message: 'Order cancelled successfully' });
  }

  try {
    const metaSnap = await db.collection('metadata').doc('global').get();
    if (metaSnap.exists) metadata = metaSnap.data();

    const lunchCutoff = parseInt(metadata.lunchCutoff?.split(':')[0] || '5', 10);
    const choviarCutoff = parseInt(metadata.choviarCutoff?.split(':')[0] || '11', 10);
    const betaTesting = metadata.betaTesting === 'Yes';

    const orderRef = db.collection('orders').doc(orderId);
    const doc = await orderRef.get();
    
    if (!doc.exists) {
      console.warn(`[DELETE /api/orders/manage] Order #${orderId} not found in database`);
      return res.status(404).json({ error: 'Order not found' });
    }
    
    const orderData = doc.data();
    if (orderData.phone !== queryPhone) {
      console.warn(`[DELETE /api/orders/manage] Unauthorized: order phone ${orderData.phone} does not match request phone ${queryPhone}`);
      return res.status(403).json({ error: 'Unauthorized to cancel this order' });
    }
    
    const oDate = parseDate(orderData.date);
    if (oDate < todayDateObj) {
      console.warn(`[DELETE /api/orders/manage] Rejected: cannot cancel past order (${orderData.date})`);
      return res.status(400).json({ error: 'Cannot cancel past orders' });
    }
    if (oDate.getTime() === todayDateObj.getTime() && !betaTesting) {
      if (orderData.category === 'Lunch' && istHour >= lunchCutoff) {
        console.warn(`[DELETE /api/orders/manage] Rejected: lunch cutoff passed (${lunchCutoff}:00)`);
        return res.status(400).json({ error: `Lunch order cutoff (${lunchCutoff} AM) has passed for today` });
      }
      if (orderData.category === 'Choviar' && istHour >= choviarCutoff) {
        console.warn(`[DELETE /api/orders/manage] Rejected: choviar cutoff passed (${choviarCutoff}:00)`);
        return res.status(400).json({ error: `Choviar order cutoff (${choviarCutoff} AM) has passed for today` });
      }
    }

    await orderRef.update({ status: 'CANCELLED' });
    console.log(`[DELETE /api/orders/manage] Order #${orderId} cancelled successfully in Firestore.`);
    res.json({ success: true, message: 'Order cancelled successfully' });
  } catch (err) {
    console.error('Error cancelling order:', err.message);
    res.status(500).json({ error: 'Failed to cancel order.' });
  }
});

// PUT /api/orders/manage/:orderId?phone=XXXXXXXXXX
app.put('/api/orders/manage/:orderId', orderLimiter, async (req, res) => {
  const { phone } = req.query;
  const { orderId } = req.params;
  const { customer, items } = req.body;
  
  if (!phone || !orderId || !customer || !items) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const queryPhone = phone.trim();

  // Validate items
  const MAX_QTY_PER_ITEM = 20;
  const MAX_EXTRA_ROTI_QTY = 50;
  const MAX_ROTI_QTY = 200;
  const MAX_ITEM_TYPES = 50;
  if (items.length > MAX_ITEM_TYPES) return res.status(400).json({ error: 'Too many items' });
  for (const item of items) {
    const qty = parseInt(item.quantity, 10);
    let minLimit = 1;
    let limit = MAX_QTY_PER_ITEM;
    if (item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') {
      minLimit = 6;
      limit = MAX_ROTI_QTY;
    } else if (item.name === 'Roti') {
      limit = MAX_ROTI_QTY;
    } else if (/^(extra\s+)?(roti|paratha|puri)$/i.test((item.name || '').trim()) || (item.name || '').toLowerCase().startsWith('extra ')) {
      limit = MAX_EXTRA_ROTI_QTY;
    }
    if (!qty || qty < minLimit || qty > limit) {
      if ((item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') && qty < 6) {
        return res.status(400).json({ error: 'Minimum order quantity for Thepla is 6 pcs.' });
      }
      return res.status(400).json({ error: `Invalid quantity for ${item.name}` });
    }
  }

  try {
    let orderRef;
    let orderData;
    
    if (USE_MOCK) {
      orderData = MOCK_ORDERS.find(o => o.orderId === orderId && o.phone === queryPhone);
    } else {
      orderRef = db.collection('orders').doc(orderId);
      const doc = await orderRef.get();
      if (doc.exists) orderData = doc.data();
    }
    
    if (!orderData) return res.status(404).json({ error: 'Order not found' });
    if (orderData.phone !== queryPhone) return res.status(403).json({ error: 'Unauthorized to edit this order' });
    
    const parseDate = (dStr) => {
      const [day, month, year] = dStr.split('/');
      return new Date(year, month - 1, day);
    };
    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const istTime = new Date(utc + (3600000 * 5.5));
    const istHour = istTime.getHours();
    const istTodayStr = `${String(istTime.getDate()).padStart(2, '0')}/${String(istTime.getMonth() + 1).padStart(2, '0')}/${istTime.getFullYear()}`;
    const todayDateObj = parseDate(istTodayStr);
    const oDate = parseDate(orderData.date);
    
    const result = await getMenuForPricing();
    const menuItems = result.menuItems;
    const metadata = result.metadata;
    
    const lunchCutoffHr = parseInt(metadata.lunchCutoff?.split(':')[0] || '5', 10);
    const lunchCutoffDay = metadata.lunchCutoffDay || 'Same Day';
    const choviarCutoffHr = parseInt(metadata.choviarCutoff?.split(':')[0] || '11', 10);
    const choviarCutoffDay = metadata.choviarCutoffDay || 'Same Day';
    const betaTesting = metadata.betaTesting === 'Yes';

    if (oDate < todayDateObj) return res.status(400).json({ error: 'Cannot edit past orders' });

    if (!betaTesting) {
      const deliveryTime = new Date(oDate);
      deliveryTime.setHours(0, 0, 0, 0);

      if (orderData.category === 'Lunch') {
        const lunchCutoffTime = new Date(deliveryTime);
        if (lunchCutoffDay === 'Previous Day') lunchCutoffTime.setDate(lunchCutoffTime.getDate() - 1);
        lunchCutoffTime.setHours(lunchCutoffHr, 0, 0, 0);

        if (istTime >= lunchCutoffTime) {
          return res.status(400).json({ error: `Lunch order cutoff (${lunchCutoffHr}:00 ${lunchCutoffDay === 'Previous Day' ? 'Yesterday' : 'Today'}) has passed for this order's delivery day` });
        }
      }

      if (orderData.category === 'Choviar') {
        const choviarCutoffTime = new Date(deliveryTime);
        if (choviarCutoffDay === 'Previous Day') choviarCutoffTime.setDate(choviarCutoffTime.getDate() - 1);
        choviarCutoffTime.setHours(choviarCutoffHr, 0, 0, 0);

        if (istTime >= choviarCutoffTime) {
          return res.status(400).json({ error: `Choviar order cutoff (${choviarCutoffHr}:00 ${choviarCutoffDay === 'Previous Day' ? 'Yesterday' : 'Today'}) has passed for this order's delivery day` });
        }
      }
    }
    
    const validatedItems = [];
    for (const item of items) {
      const serverData = computeServerPrice(item, menuItems, metadata);
      if (!serverData) return res.status(400).json({ error: `Unknown item: "${item.name}"` });
      
      if (serverData.category === 'Choviar' && orderData.category === 'Lunch') {
        return res.status(400).json({ error: 'Cannot add Choviar items to a Lunch order edit' });
      }
      if (serverData.category === 'Lunch' && orderData.category === 'Choviar') {
        return res.status(400).json({ error: 'Cannot add Lunch items to a Choviar order edit' });
      }
      
      const qty = parseInt(item.quantity, 10);
      if ((item.name === 'Thepla' || item.name === 'Extra Thepla') && qty < 6) {
        return res.status(400).json({ error: 'Minimum order quantity for Thepla is 6 pcs.' });
      }
      validatedItems.push({ name: item.name, price: serverData.price, quantity: qty, category: serverData.category });
    }

    if (validatedItems.length === 0) return res.status(400).json({ error: 'No valid items provided' });

    const zone = getZone(customer.pincode.trim());
    if (zone === 'outside') {
      const isBlocked = metadata.outsideBlockedDate === orderData.date || (Array.isArray(metadata.outsideBlockedDates) && metadata.outsideBlockedDates.includes(orderData.date));
      if (isBlocked) {
        return res.status(400).json({ error: 'Outside Borivali orders are closed because of Dabbawala Mama Holiday' });
      }
    }
    const subtotal = validatedItems.reduce((s, i) => s + i.price * i.quantity, 0);
    
    let surcharge = 0;
    if (zone === 'outside') {
      let tiffins = validatedItems.filter(i => i.name.includes('Lunch') || i.name.includes('Meal') || i.name.includes('Brunch') || i.name.includes('Choviar')).reduce((s, i) => s + i.quantity, 0);
      if (tiffins === 0) tiffins = 1;
      surcharge = 40 * tiffins;
    } else if (zone === 'borivali') {
      const hasMeal = validatedItems.some(i => ['Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal', 'Choviar Special', 'Full Choviar', 'Choviar', 'Family Choviar'].includes(i.name));
      if (!hasMeal && subtotal < 250) {
        surcharge = 30;
      }
    }

    const exactTotal = subtotal + surcharge;
    const grandTotalRounded = Math.round(exactTotal / 5) * 5;
    
    const customerRecord = {
      name:     customer.name.trim(),
      phone:    customer.phone.trim(),
      wingFlat: customer.wingFlat.trim(),
      building: customer.building.trim(),
      street:   customer.street.trim(),
      landmark: (customer.landmark || '').trim(),
      locality: customer.locality.trim(),
      pincode:  customer.pincode.trim(),
      address:  customer.address.trim(),
      lastOrderDate: orderData.date,
      instructions: (customer.instructions || '').trim(),
    };

    const updatedData = {
      ...customerRecord,
      zone,
      items: validatedItems,
      itemsSummary: validatedItems.map(i => `${i.name}×${i.quantity}`).join(', '),
      surchargeTotal: surcharge,
      grandTotal: grandTotalRounded,
    };

    if (USE_MOCK) {
      Object.assign(orderData, updatedData);
    } else {
      await orderRef.update(updatedData);
    }
    
    res.json({ 
      success: true, 
      message: 'Order updated successfully', 
      orderId, 
      zone, 
      surchargeTotal: surcharge, 
      grandTotal: grandTotalRounded, 
      date: orderData.date,
      items: validatedItems,
      itemsSummary: updatedData.itemsSummary
    });
  } catch (err) {
    console.error('Error updating order:', err.message);
    res.status(500).json({ error: 'Failed to update order.' });
  }
});

// 🛡️ ADMIN & AUTH 🛡️─────────────────────────────────────────────────────────────
const requireAdmin = (req, res, next) => {
  const auth = req.headers['x-admin-password'];
  if (!auth || auth !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
};

app.post('/api/admin/login', adminLimiter, (req, res) => {
  const { password } = req.body;
  if (password === ADMIN_PASSWORD) {
    res.json({ success: true, token: ADMIN_PASSWORD });
  } else {
    res.status(401).json({ error: 'Invalid credentials' });
  }
});

app.get('/api/admin/orders', adminLimiter, requireAdmin, async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');

  const { date, month, all, fromDate, toDate } = req.query;
  const isAll = all === 'true' || all === '1';
  const hasRange = !!(fromDate || toDate);
  // If no filter is provided (like the frontend's auth ping), just return empty orders.
  if (!date && !month && !isAll && !hasRange) return res.json({ success: true, orders: [] });

  const parseDateComp = (dStr) => {
    if (!dStr) return 0;
    const parts = String(dStr).split('/');
    if (parts.length !== 3) return 0;
    const [d, m, y] = parts.map(Number);
    if (isNaN(d) || isNaN(m) || isNaN(y)) return 0;
    return y * 10000 + m * 100 + d;
  };
  const fromComp = fromDate ? parseDateComp(fromDate) : 0;
  const toComp = toDate ? parseDateComp(toDate) : 99999999;

  if (USE_MOCK) {
    let filtered = MOCK_ORDERS;
    if (date) filtered = filtered.filter(o => o.date === date);
    if (month) filtered = filtered.filter(o => o.date && o.date.substring(3) === month);
    if (hasRange) {
      filtered = filtered.filter(o => {
        const c = parseDateComp(o.date);
        return c >= fromComp && c <= toComp;
      });
    }
    return res.json({ success: true, orders: filtered });
  }

  try {
    let snapshot;
    if (date) {
      snapshot = await db.collection('orders').where('date', '==', date).get();
    } else {
      // Month, date range, or all-time billing query
      snapshot = await db.collection('orders').get();
    }
    let orders = snapshot.docs.map(doc => {
      let data = doc.data();
      if (data.createdAt && data.createdAt.toDate) {
        try {
          data.createdAtStr = data.createdAt.toDate().toLocaleString('en-IN', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: true
          }).toUpperCase();
        } catch(e) {}
      }
      return data;
    });
    
    if (month) {
      orders = orders.filter(o => o.date && o.date.substring(3) === month);
    }
    if (hasRange) {
      orders = orders.filter(o => {
        const c = parseDateComp(o.date);
        return c >= fromComp && c <= toComp;
      });
    }
    orders.sort((a, b) => {
      // Primary sort by deliveryPerson
      if (a.deliveryPerson !== b.deliveryPerson) {
        if (!a.deliveryPerson) return 1;
        if (!b.deliveryPerson) return -1;
        return a.deliveryPerson.localeCompare(b.deliveryPerson);
      }
      // Secondary sort by routeOrder
      const rA = typeof a.routeOrder === 'number' ? a.routeOrder : 9999;
      const rB = typeof b.routeOrder === 'number' ? b.routeOrder : 9999;
      return rA - rB;
    });

    res.json({ success: true, orders });
  } catch (err) {
    console.error('Error fetching admin orders:', err.message);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// POST /api/admin/orders - Admin placing order after cut-off or on-demand
app.post('/api/admin/orders', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { customer, items, date: customDate, deliveryPerson, paymentMethod } = req.body;

  if (!customer || !customer.phone || !customer.name || !customer.pincode) {
    return res.status(400).json({ error: 'Customer name, phone and pincode are required.' });
  }
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one item is required.' });
  }

  let menuItems, metadata;
  try {
    const result = await getMenuForPricing();
    menuItems = result.menuItems;
    metadata = result.metadata;
  } catch (err) {
    console.error('[INTERNAL] Failed to fetch menu for pricing:', err.message);
    return res.status(500).json({ error: 'Failed to validate order pricing.' });
  }

  const validatedItems = [];
  for (const item of items) {
    const qty = parseInt(item.quantity, 10);
    if (!qty || qty < 1) return res.status(400).json({ error: `Invalid quantity for "${item.name}".` });
    if ((item.name === 'Thepla' || item.name === 'Extra Thepla' || item.name === 'Thepla (Choviar)') && qty < 6) {
      return res.status(400).json({ error: 'Minimum order quantity for Thepla is 6 pcs.' });
    }
    const serverData = computeServerPrice(item, menuItems, metadata);
    if (!serverData) {
      return res.status(400).json({ error: `Unknown or invalid item: "${item.name}"` });
    }
    validatedItems.push({
      name: item.name,
      price: serverData.price,
      quantity: qty,
      category: serverData.category
    });
  }

  const now = new Date();
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const istTime = new Date(utc + (3600000 * 5.5));

  let targetDate = customDate;
  if (!targetDate) {
    targetDate = `${String(istTime.getDate()).padStart(2, '0')}/${String(istTime.getMonth() + 1).padStart(2, '0')}/${istTime.getFullYear()}`;
  }

  const zone = getZone(customer.pincode.trim());
  const subtotal = validatedItems.reduce((s, i) => s + i.price * i.quantity, 0);

  const lunchItems = validatedItems.filter(i => i.category !== 'Choviar');
  const choviarItems = validatedItems.filter(i => i.category === 'Choviar').map(i => ({
    ...i,
    name: i.name === 'Thepla (Choviar)' ? 'Thepla' : i.name
  }));

  const lunchSubtotal = lunchItems.reduce((s, i) => s + i.price * i.quantity, 0);
  const choviarSubtotal = choviarItems.reduce((s, i) => s + i.price * i.quantity, 0);

  let lunchSurcharge = 0;
  let choviarSurcharge = 0;

  if (zone === 'outside') {
    let lunchOutsideTiffins = lunchItems.filter(i => i.name.includes('Lunch') || i.name.includes('Meal') || i.name.includes('Brunch')).reduce((s, i) => s + i.quantity, 0);
    if (lunchOutsideTiffins === 0 && lunchItems.length > 0) lunchOutsideTiffins = 1;

    let choviarOutsideTiffins = choviarItems.filter(i => i.name.includes('Choviar') || i.name.includes('Meal')).reduce((s, i) => s + i.quantity, 0);
    if (choviarOutsideTiffins === 0 && choviarItems.length > 0) choviarOutsideTiffins = 1;

    lunchSurcharge = lunchItems.length > 0 ? 40 * lunchOutsideTiffins : 0;
    choviarSurcharge = choviarItems.length > 0 ? 40 * choviarOutsideTiffins : 0;
  } else if (zone === 'borivali') {
    const hasLunchMeal = lunchItems.some(i => ['Mini Lunch', 'Brunch', 'Full Lunch', 'Family Meal'].includes(i.name));
    const hasFullChoviar = choviarItems.some(i => ['Choviar Special', 'Full Choviar', 'Choviar', 'Family Choviar'].includes(i.name));

    if (lunchItems.length > 0 && !hasLunchMeal && lunchSubtotal < 250) lunchSurcharge = 30;
    if (choviarItems.length > 0 && !hasFullChoviar && choviarSubtotal < 250) choviarSurcharge = 30;
  }

  const exactLunchTotal = lunchItems.length > 0 ? lunchSubtotal + lunchSurcharge : 0;
  const exactChoviarTotal = choviarItems.length > 0 ? choviarSubtotal + choviarSurcharge : 0;

  const roundedLunchTotal = Math.round(exactLunchTotal / 5) * 5;
  const roundedChoviarTotal = Math.round(exactChoviarTotal / 5) * 5;

  const lunchRoundOff = roundedLunchTotal - exactLunchTotal;
  const choviarRoundOff = roundedChoviarTotal - exactChoviarTotal;

  const customerRecord = {
    name:     customer.name.trim(),
    phone:    customer.phone.trim(),
    wingFlat: (customer.wingFlat || '').trim(),
    building: (customer.building || '').trim(),
    street:   (customer.street || '').trim(),
    landmark: (customer.landmark || '').trim(),
    locality: (customer.locality || '').trim(),
    pincode:  customer.pincode.trim(),
    address:  customer.address || `${customer.wingFlat || ''}, ${customer.building || ''}, ${customer.street || ''}${customer.landmark ? `, ${customer.landmark}` : ''}, ${customer.locality || ''}`.trim(),
    lastOrderDate: targetDate,
    instructions: (customer.instructions || '').trim(),
  };

  const baseOrderId = uuidv4().slice(0, 8).toUpperCase();
  const time = formatTime(now);
  const dp = deliveryPerson ? String(deliveryPerson).trim() : '';
  const pm = paymentMethod ? String(paymentMethod).trim() : 'Cash';

  const createdOrderIds = [];
  const subOrders = [];

  if (lunchItems.length > 0) {
    const subId = choviarItems.length > 0 ? `${baseOrderId}-L` : baseOrderId;
    subOrders.push({
      orderId: subId,
      date: targetDate,
      time,
      createdAt: USE_MOCK ? new Date().toISOString() : FieldValue.serverTimestamp(),
      ...customerRecord,
      zone,
      items: lunchItems,
      itemsSummary: lunchItems.map(i => `${i.name}×${i.quantity}`).join(', '),
      subtotal: lunchSubtotal,
      surchargeTotal: lunchSurcharge,
      roundOffAmount: lunchRoundOff,
      grandTotal: roundedLunchTotal,
      deliveryPerson: dp,
      routeOrder: 9999,
      paymentReceived: false,
      paymentMethod: pm,
      amountReceived: '',
      status: 'ACTIVE',
      category: 'Lunch',
      adminPlaced: true
    });
    createdOrderIds.push(subId);
  }

  if (choviarItems.length > 0) {
    const subId = lunchItems.length > 0 ? `${baseOrderId}-C` : baseOrderId;
    subOrders.push({
      orderId: subId,
      date: targetDate,
      time,
      createdAt: USE_MOCK ? new Date().toISOString() : FieldValue.serverTimestamp(),
      ...customerRecord,
      zone,
      items: choviarItems,
      itemsSummary: choviarItems.map(i => `${i.name}×${i.quantity}`).join(', '),
      subtotal: choviarSubtotal,
      surchargeTotal: choviarSurcharge,
      roundOffAmount: choviarRoundOff,
      grandTotal: roundedChoviarTotal,
      deliveryPerson: dp,
      routeOrder: 9999,
      paymentReceived: false,
      paymentMethod: pm,
      amountReceived: '',
      status: 'ACTIVE',
      category: 'Choviar',
      adminPlaced: true
    });
    createdOrderIds.push(subId);
  }

  if (USE_MOCK) {
    subOrders.forEach(so => MOCK_ORDERS.push(so));
    const cIdx = MOCK_CUSTOMERS.findIndex(c => c.phone === customerRecord.phone);
    if (cIdx >= 0) Object.assign(MOCK_CUSTOMERS[cIdx], customerRecord);
    else MOCK_CUSTOMERS.push(customerRecord);
    return res.json({ success: true, orderIds: createdOrderIds, grandTotal: roundedLunchTotal + roundedChoviarTotal });
  }

  try {
    const batch = db.batch();
    subOrders.forEach(so => {
      batch.set(db.collection('orders').doc(so.orderId), so);
    });
    batch.set(db.collection('customers').doc(customer.phone.trim()), customerRecord, { merge: true });
    await batch.commit();

    res.json({ success: true, orderIds: createdOrderIds, grandTotal: roundedLunchTotal + roundedChoviarTotal });
  } catch (err) {
    console.error('Error creating admin order:', err.message);
    res.status(500).json({ error: 'Failed to create order.' });
  }
});

app.put('/api/admin/orders/delivery/batch', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { updates } = req.body;
  if (!Array.isArray(updates) || updates.length === 0) return res.status(400).json({ error: 'updates array required' });

  if (USE_MOCK) {
    updates.forEach(u => {
      const o = MOCK_ORDERS.find(ord => ord.orderId === u.orderId);
      if (o) {
        o.deliveryPerson = u.deliveryPerson;
        o.routeOrder = u.routeOrder;
        if (u.routeOrder === 'CANCELLED') {
          o.status = 'CANCELLED';
        }
      }
    });
    return res.json({ success: true });
  }

  try {
    const batch = db.batch();
    updates.forEach(u => {
      const orderRef = db.collection('orders').doc(u.orderId);
      let updateData = {
        deliveryPerson: u.deliveryPerson,
        routeOrder: u.routeOrder === 'CANCELLED' ? 9999 : parseInt(u.routeOrder, 10) || 9999
      };
      if (u.routeOrder === 'CANCELLED') {
        updateData.status = 'CANCELLED';
      }
      batch.update(orderRef, updateData);
    });

    await batch.commit();
    res.json({ success: true });
  } catch (err) {
    console.error('Error batch updating delivery:', err.message);
    res.status(500).json({ error: 'Failed to update delivery details.' });
  }
});

// PUT /api/admin/orders/:orderId - Admin update order grandTotal, status, or cancellation reason
app.put('/api/admin/orders/:orderId', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { orderId } = req.params;
  const { grandTotal, status, cancelledReason } = req.body;

  try {
    if (USE_MOCK) {
      const o = MOCK_ORDERS.find(ord => ord.orderId === orderId);
      if (!o) return res.status(404).json({ error: 'Order not found' });
      if (grandTotal !== undefined && grandTotal !== null && !isNaN(Number(grandTotal))) {
        o.grandTotal = Number(grandTotal);
      }
      if (status !== undefined) {
        o.status = status;
      }
      if (cancelledReason !== undefined) {
        o.cancelledReason = cancelledReason;
      }
      return res.json({ success: true, order: o });
    }

    const orderRef = db.collection('orders').doc(orderId);
    const doc = await orderRef.get();
    if (!doc.exists) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const updateData = {};
    if (grandTotal !== undefined && grandTotal !== null && !isNaN(Number(grandTotal))) {
      updateData.grandTotal = Number(grandTotal);
    }
    if (status !== undefined) {
      updateData.status = status;
    }
    if (cancelledReason !== undefined) {
      updateData.cancelledReason = cancelledReason;
    }

    await orderRef.update(updateData);
    const updatedDoc = await orderRef.get();
    res.json({ success: true, order: updatedDoc.data() });
  } catch (err) {
    console.error(`[PUT /api/admin/orders/${orderId}] Error:`, err);
    res.status(500).json({ error: 'Failed to update order: ' + err.message });
  }
});

const MENU_HISTORY_RETENTION_DAYS = 365;

function toMenuHistoryDateKey(dStr) {
  if (!dStr) return '';
  const str = String(dStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parts = str.split('/');
  if (parts.length !== 3) return '';
  const [d, m, y] = parts;
  if (!d || !m || !y || y.length !== 4) return '';
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function getMenuHistoryCutoffKey() {
  const d = new Date();
  d.setDate(d.getDate() - MENU_HISTORY_RETENTION_DAYS);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildMenuHistorySnapshot(targetDate, menuItems, meta) {
  const dateKey = toMenuHistoryDateKey(targetDate);
  if (!dateKey) return null;
  const m = meta || {};
  const list = Array.isArray(menuItems) ? menuItems : [];

  const lunchItems = list
    .filter(i => (i.category || 'Lunch') === 'Lunch' && String(i.name || '').trim())
    .map(i => ({
      name: String(i.name).trim(),
      description: String(i.description || '').trim(),
      price: parseFloat(i.price) || 0,
      available: i.available !== false,
      category: 'Lunch'
    }));

  const choviarItems = list
    .filter(i => i.category === 'Choviar' && String(i.name || '').trim())
    .map(i => {
      const obj = {
        name: String(i.name).trim(),
        description: String(i.description || '').trim(),
        price: parseFloat(i.price) || 0,
        available: i.available !== false,
        category: 'Choviar'
      };
      if (i.qty && parseInt(i.qty, 10) > 0) obj.qty = parseInt(i.qty, 10);
      return obj;
    });

  return {
    date: String(targetDate).trim(),
    dateKey,
    updatedAt: new Date().toISOString(),
    lunch: {
      breadType: m.breadType || 'Roti',
      sabji: String(m.sabji || '').trim(),
      sabjiPrice: m.sabjiPrice !== undefined ? String(m.sabjiPrice) : '',
      dal: String(m.dal || '').trim(),
      rice: String(m.rice || '').trim(),
      farsan: String(m.farsan || '').trim(),
      farsanPrice: m.farsanPrice !== undefined ? String(m.farsanPrice) : '',
      farsanAvailable: m.farsanAvailable || 'No',
      sweet: String(m.sweet || '').trim(),
      sweetPrice: m.sweetPrice !== undefined ? String(m.sweetPrice) : '',
      sweetAvailable: m.sweetAvailable || 'No',
      namkeenAvailable: m.namkeenAvailable || 'No',
      saladAvailable: m.saladAvailable || 'No',
      lunchClosed: m.lunchClosed || 'No',
      rotiPrice: m.rotiPrice !== undefined ? String(m.rotiPrice) : '8',
      parathaPrice: m.parathaPrice !== undefined ? String(m.parathaPrice) : '12',
      puriPrice: m.puriPrice !== undefined ? String(m.puriPrice) : '5',
      theplaPrice: m.theplaPrice !== undefined ? String(m.theplaPrice) : '12',
      sabjiHalfPrice: m.sabjiHalfPrice !== undefined ? String(m.sabjiHalfPrice) : '25',
      sabjiFullPrice: m.sabjiFullPrice !== undefined ? String(m.sabjiFullPrice) : '50',
      dalHalfPrice: m.dalHalfPrice !== undefined ? String(m.dalHalfPrice) : '25',
      dalFullPrice: m.dalFullPrice !== undefined ? String(m.dalFullPrice) : '50',
      riceHalfPrice: m.riceHalfPrice !== undefined ? String(m.riceHalfPrice) : '15',
      riceFullPrice: m.riceFullPrice !== undefined ? String(m.riceFullPrice) : '30',
      items: lunchItems
    },
    choviar: {
      choviarClosed: m.choviarClosed || 'No',
      items: choviarItems
    }
  };
}

app.get('/api/admin/menu/history', adminLimiter, requireAdmin, async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');

  const cutoffKey = getMenuHistoryCutoffKey();

  if (USE_MOCK) {
    const filtered = MOCK_MENU_HISTORY
      .filter(h => h.dateKey && h.dateKey >= cutoffKey)
      .sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)));
    return res.json({ success: true, history: filtered });
  }

  try {
    const snap = await db.collection('menuHistory').get();
    const list = snap.docs
      .map(doc => ({ ...doc.data(), dateKey: doc.data().dateKey || doc.id }))
      .filter(h => h.dateKey && h.dateKey >= cutoffKey)
      .sort((a, b) => String(b.dateKey).localeCompare(String(a.dateKey)));
    res.json({ success: true, history: list });
  } catch (err) {
    console.error('Error fetching menu history:', err.message);
    res.status(500).json({ error: 'Failed to fetch menu history.' });
  }
});

app.put('/api/admin/menu', adminLimiter, requireAdmin, async (req, res) => {
  const { items, metadata } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items array is required' });
  }

  let effectiveMetadata = { ...(metadata || {}) };

  if (USE_MOCK) {
    MOCK_MENU = items.map((item, index) => ({
      name:        String(item.name || '').trim(),
      description: String(item.description || '').trim(),
      price:       parseFloat(item.price) || 0,
      available:   item.available !== false,
      category:    String(item.category || 'Lunch').trim(),
      qty:         item.qty ? parseInt(item.qty, 10) : null,
      order:       index,
    }));
    if (metadata) MOCK_METADATA = { ...MOCK_METADATA, ...metadata };
    effectiveMetadata = { ...MOCK_METADATA };

    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const istTime = new Date(utc + (3600000 * 5.5));
    istTime.setDate(istTime.getDate() + 1);
    const tomorrowDateStr = `${String(istTime.getDate()).padStart(2, '0')}/${String(istTime.getMonth() + 1).padStart(2, '0')}/${istTime.getFullYear()}`;

    const targetDate = req.body.targetDate || (metadata && metadata.liveMenuDate) || effectiveMetadata.liveMenuDate || tomorrowDateStr;
    const snapshot = buildMenuHistorySnapshot(targetDate, MOCK_MENU, effectiveMetadata);
    if (snapshot) {
      const cutoffKey = getMenuHistoryCutoffKey();
      const idx = MOCK_MENU_HISTORY.findIndex(h => h.dateKey === snapshot.dateKey);
      if (idx >= 0) MOCK_MENU_HISTORY[idx] = snapshot;
      else MOCK_MENU_HISTORY.push(snapshot);
      // Prune entries older than 365 days
      for (let i = MOCK_MENU_HISTORY.length - 1; i >= 0; i--) {
        if (MOCK_MENU_HISTORY[i].dateKey < cutoffKey) MOCK_MENU_HISTORY.splice(i, 1);
      }
    }

    const syncRes = await syncRecurringOrdersForDate(targetDate, MOCK_MENU, effectiveMetadata);
    const updatedCount = typeof syncRes === 'object' ? syncRes.updatedCount : syncRes;
    const cancelledCount = typeof syncRes === 'object' ? syncRes.cancelledCount : 0;
    return res.json({ success: true, updatedRecurringCount: updatedCount, cancelledRecurringCount: cancelledCount });
  }

  try {
    const metaRef = db.collection('metadata').doc('global');
    const existingMetaDoc = await metaRef.get();
    const existingMetadata = existingMetaDoc.exists ? existingMetaDoc.data() : {};
    effectiveMetadata = { ...existingMetadata, ...(metadata || {}) };

    const batch = db.batch();
    
    // Clear old menu docs
    const menuSnap = await db.collection('menu').get();
    (menuSnap.docs || []).forEach(doc => {
      batch.delete(doc.ref);
    });

    // Add new menu docs
    const validMenuItems = [];
    items.forEach((item, index) => {
      const trimmedName = String(item.name || '').trim();
      if (!trimmedName) return; // Skip blank items
      const docRef = db.collection('menu').doc();
      const docData = {
        name:        trimmedName,
        description: String(item.description || '').trim(),
        price:       parseFloat(item.price) || 0,
        available:   item.available !== false,
        category:    String(item.category || 'Lunch').trim(),
        order:       index,
      };
      // Only persist qty when it is a positive integer (Choviar qty-per-order)
      if (item.qty && parseInt(item.qty, 10) > 0) {
        docData.qty = parseInt(item.qty, 10);
      }
      batch.set(docRef, docData);
      validMenuItems.push(docData);
    });

    // Update metadata
    if (metadata) {
      batch.set(metaRef, effectiveMetadata);
    }

    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const istTime = new Date(utc + (3600000 * 5.5));
    istTime.setDate(istTime.getDate() + 1);
    const tomorrowDateStr = `${String(istTime.getDate()).padStart(2, '0')}/${String(istTime.getMonth() + 1).padStart(2, '0')}/${istTime.getFullYear()}`;

    const targetDate = req.body.targetDate || (metadata && metadata.liveMenuDate) || effectiveMetadata.liveMenuDate || tomorrowDateStr;
    const historySnapshot = buildMenuHistorySnapshot(targetDate, validMenuItems, effectiveMetadata);
    if (historySnapshot) {
      batch.set(db.collection('menuHistory').doc(historySnapshot.dateKey), historySnapshot);
    }

    const syncRes = await syncRecurringOrdersForDate(targetDate, validMenuItems, effectiveMetadata, batch);
    const updatedRecurringCount = typeof syncRes === 'object' ? syncRes.updatedCount : syncRes;
    const cancelledRecurringCount = typeof syncRes === 'object' ? syncRes.cancelledCount : 0;

    await batch.commit();

    // Non-blocking retention cleanup: prune menuHistory docs older than 365 days
    try {
      const cutoffKey = getMenuHistoryCutoffKey();
      const oldSnap = await db.collection('menuHistory').where('dateKey', '<', cutoffKey).get();
      if (oldSnap && !oldSnap.empty) {
        const pruneBatch = db.batch();
        oldSnap.docs.forEach(d => pruneBatch.delete(d.ref));
        await pruneBatch.commit();
      }
    } catch (pruneErr) {
      console.warn('Menu history retention prune warning:', pruneErr.message);
    }

    res.json({ success: true, updatedRecurringCount, cancelledRecurringCount });
  } catch (err) {
    console.error('Error saving menu:', err.message);
    res.status(500).json({ error: 'Failed to save menu.' });
  }
});

app.post('/api/admin/orders/recalculate-recurring', adminLimiter, requireAdmin, async (req, res) => {
  try {
    const { menuItems, metadata } = await getMenuForPricing();
    const targetDate = req.body.date || req.body.targetDate || metadata.liveMenuDate;
    if (!targetDate || !/^\d{2}\/\d{2}\/\d{4}$/.test(String(targetDate).trim())) {
      return res.status(400).json({ error: 'Valid date (DD/MM/YYYY) is required' });
    }

    const dateStr = String(targetDate).trim();
    const syncRes = await syncRecurringOrdersForDate(dateStr, menuItems, metadata);
    const count = typeof syncRes === 'object' ? syncRes.updatedCount : syncRes;
    const cancelledCount = typeof syncRes === 'object' ? syncRes.cancelledCount : 0;
    res.json({ success: true, count, cancelledCount, date: dateStr });
  } catch (err) {
    console.error('Error recalculating recurring orders:', err.message);
    res.status(500).json({ error: 'Failed to recalculate recurring orders.' });
  }
});

// ─── Admin Customer Management Endpoints ─────────────────────────────────────
function normalizeCustomerAddresses(cust) {
  if (cust.addresses && Array.isArray(cust.addresses) && cust.addresses.length > 0) {
    return cust.addresses;
  }
  const addr = cust.address || [cust.wingFlat, cust.building, cust.street, cust.locality].filter(Boolean).join(', ');
  return [{
    id: 'addr_1',
    name: cust.name ? `${cust.name} (Default)` : 'Default Address',
    wingFlat: cust.wingFlat || '',
    building: cust.building || '',
    street: cust.street || '',
    landmark: cust.landmark || '',
    locality: cust.locality || '',
    pincode: cust.pincode || '',
    address: addr,
    instructions: cust.instructions || '',
    isDefault: true
  }];
}

// GET /api/admin/customers - List or search customers
app.get('/api/admin/customers', adminLimiter, requireAdmin, async (req, res) => {
  const { search } = req.query;
  const q = (search || '').trim().toLowerCase();

  if (USE_MOCK) {
    let list = MOCK_CUSTOMERS.map(c => ({
      ...c,
      addresses: normalizeCustomerAddresses(c)
    }));
    if (q) {
      list = list.filter(c => 
        (c.name && c.name.toLowerCase().includes(q)) || 
        (c.phone && c.phone.includes(q))
      );
    }
    list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return res.json({ success: true, customers: list });
  }

  try {
    const snapshot = await db.collection('customers').get();
    let customers = snapshot.docs.map(doc => {
      const data = doc.data();
      return {
        ...data,
        addresses: normalizeCustomerAddresses(data)
      };
    });

    if (q) {
      customers = customers.filter(c => 
        (c.name && c.name.toLowerCase().includes(q)) || 
        (c.phone && c.phone.includes(q))
      );
    }
    customers.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    res.json({ success: true, customers });
  } catch (err) {
    console.error('Error fetching admin customers:', err.message);
    res.status(500).json({ error: 'Failed to fetch customers.' });
  }
});

// POST /api/admin/customers - Add a new customer
app.post('/api/admin/customers', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { name, phone, wingFlat, building, street, landmark, locality, pincode, instructions, addresses } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({ error: 'Customer name is required.' });
  }
  if (!phone || !/^[6-9]\d{9}$/.test(phone.trim())) {
    return res.status(400).json({ error: 'Valid 10-digit mobile number starting 6-9 is required.' });
  }

  const cleanPhone = phone.trim();
  const formattedAddress = req.body.address || [
    [wingFlat, building, street].filter(Boolean).join(', '),
    landmark ? `, ${landmark.trim()}` : '',
    locality ? `, ${locality.trim()}` : '',
    pincode ? ` – ${pincode.trim()}` : ''
  ].join('');

  const initialAddresses = (Array.isArray(addresses) && addresses.length > 0)
    ? addresses
    : [{
        id: `addr_${Date.now()}`,
        name: `${name.trim()} (Primary)`,
        wingFlat: (wingFlat || '').trim(),
        building: (building || '').trim(),
        street: (street || '').trim(),
        landmark: (landmark || '').trim(),
        locality: (locality || '').trim(),
        pincode: (pincode || '').trim(),
        address: formattedAddress,
        instructions: (instructions || '').trim(),
        isDefault: true
      }];

  const primaryAddr = initialAddresses.find(a => a.isDefault) || initialAddresses[0];

  const customerRecord = {
    name: name.trim(),
    phone: cleanPhone,
    wingFlat: primaryAddr.wingFlat || (wingFlat || '').trim(),
    building: primaryAddr.building || (building || '').trim(),
    street: primaryAddr.street || (street || '').trim(),
    landmark: primaryAddr.landmark || (landmark || '').trim(),
    locality: primaryAddr.locality || (locality || '').trim(),
    pincode: primaryAddr.pincode || (pincode || '').trim(),
    address: primaryAddr.address || formattedAddress,
    instructions: primaryAddr.instructions || (instructions || '').trim(),
    addresses: initialAddresses,
    updatedAt: new Date().toISOString()
  };

  if (USE_MOCK) {
    const existingIdx = MOCK_CUSTOMERS.findIndex(c => c.phone === cleanPhone);
    if (existingIdx >= 0) {
      MOCK_CUSTOMERS[existingIdx] = customerRecord;
    } else {
      MOCK_CUSTOMERS.push(customerRecord);
    }
    return res.json({ success: true, customer: customerRecord });
  }

  try {
    await db.collection('customers').doc(cleanPhone).set(customerRecord, { merge: true });
    res.json({ success: true, customer: customerRecord });
  } catch (err) {
    console.error('Error creating customer:', err.message);
    res.status(500).json({ error: 'Failed to create customer.' });
  }
});

// PUT /api/admin/customers/:phone - Update customer and associated addresses
app.put('/api/admin/customers/:phone', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { phone } = req.params;
  if (!phone || !/^[6-9]\d{9}$/.test(phone.trim())) {
    return res.status(400).json({ error: 'Valid 10-digit mobile number required.' });
  }
  const cleanPhone = phone.trim();
  const { name, wingFlat, building, street, landmark, locality, pincode, instructions, addresses } = req.body;

  let formattedAddress = req.body.address;
  if (!formattedAddress && (wingFlat || building || street || locality)) {
    formattedAddress = [
      [wingFlat, building, street].filter(Boolean).join(', '),
      landmark ? `, ${landmark.trim()}` : '',
      locality ? `, ${locality.trim()}` : '',
      pincode ? ` – ${pincode.trim()}` : ''
    ].join('');
  }

  let finalAddresses = Array.isArray(addresses) ? addresses : undefined;
  let primaryAddr = finalAddresses ? (finalAddresses.find(a => a.isDefault) || finalAddresses[0]) : null;

  const updateFields = {
    updatedAt: new Date().toISOString()
  };
  if (name !== undefined) updateFields.name = name.trim();
  if (finalAddresses !== undefined) updateFields.addresses = finalAddresses;

  if (primaryAddr) {
    updateFields.wingFlat = primaryAddr.wingFlat || '';
    updateFields.building = primaryAddr.building || '';
    updateFields.street = primaryAddr.street || '';
    updateFields.landmark = primaryAddr.landmark || '';
    updateFields.locality = primaryAddr.locality || '';
    updateFields.pincode = primaryAddr.pincode || '';
    updateFields.address = primaryAddr.address || '';
    updateFields.instructions = primaryAddr.instructions || '';
  } else {
    if (wingFlat !== undefined) updateFields.wingFlat = wingFlat.trim();
    if (building !== undefined) updateFields.building = building.trim();
    if (street !== undefined) updateFields.street = street.trim();
    if (landmark !== undefined) updateFields.landmark = landmark.trim();
    if (locality !== undefined) updateFields.locality = locality.trim();
    if (pincode !== undefined) updateFields.pincode = pincode.trim();
    if (formattedAddress !== undefined) updateFields.address = formattedAddress.trim();
    if (instructions !== undefined) updateFields.instructions = instructions.trim();
  }

  if (USE_MOCK) {
    const idx = MOCK_CUSTOMERS.findIndex(c => c.phone === cleanPhone);
    if (idx >= 0) {
      MOCK_CUSTOMERS[idx] = { ...MOCK_CUSTOMERS[idx], ...updateFields, phone: cleanPhone };
      return res.json({ success: true, customer: MOCK_CUSTOMERS[idx] });
    } else {
      const newCust = { phone: cleanPhone, ...updateFields };
      MOCK_CUSTOMERS.push(newCust);
      return res.json({ success: true, customer: newCust });
    }
  }

  try {
    await db.collection('customers').doc(cleanPhone).set(updateFields, { merge: true });
    const updatedDoc = await db.collection('customers').doc(cleanPhone).get();
    res.json({ success: true, customer: updatedDoc.data() });
  } catch (err) {
    console.error('Error updating customer:', err.message);
    res.status(500).json({ error: 'Failed to update customer.' });
  }
});

// POST /api/admin/orders/bulk - Log a bulk food order (up to 20 rows)
app.post('/api/admin/orders/bulk', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const {
    customer,
    date,
    items,
    time = '12:00',
    paymentReceived,
    paymentStatus,
    paymentMethod,
    paymentMode,
    notes = ''
  } = req.body;
  const resolvedPaymentReceived = paymentReceived === true || paymentStatus === 'Paid';
  const resolvedPaymentMethod = paymentMethod || paymentMode || 'Cash';

  if (!customer || !customer.name || !customer.phone) {
    return res.status(400).json({ error: 'Customer name and mobile number are required.' });
  }
  if (!/^[6-9]\d{9}$/.test(customer.phone.trim())) {
    return res.status(400).json({ error: 'Valid 10-digit mobile number starting 6-9 is required.' });
  }
  if (!date || !/^\d{2}\/\d{2}\/\d{4}$/.test(date.trim())) {
    return res.status(400).json({ error: 'Delivery date is required in DD/MM/YYYY format.' });
  }
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'At least one food item row is required.' });
  }
  if (items.length > 20) {
    return res.status(400).json({ error: 'Maximum 20 items allowed for bulk food logging.' });
  }

  const validatedItems = [];
  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    const name = (it.name || it.item || '').trim();
    const qty = parseInt(it.quantity, 10);
    const price = parseFloat(it.price);

    if (!name) {
      return res.status(400).json({ error: `Row #${idx + 1}: Item name is required.` });
    }
    if (isNaN(qty) || qty < 1) {
      return res.status(400).json({ error: `Row #${idx + 1}: Quantity must be at least 1.` });
    }
    if (isNaN(price) || price < 0) {
      return res.status(400).json({ error: `Row #${idx + 1}: Price must be a valid amount (>= 0).` });
    }

    validatedItems.push({
      name,
      quantity: qty,
      price,
      total: qty * price,
      category: 'Bulk Food'
    });
  }

  const grandTotal = validatedItems.reduce((sum, i) => sum + i.total, 0);
  const itemsSummary = validatedItems.map(i => `${i.name}×${i.quantity}`).join(', ');
  const orderId = `B-${uuidv4().slice(0, 6).toUpperCase()}`;

  const formattedAddress = customer.address || [
    [customer.wingFlat, customer.building, customer.street].filter(Boolean).join(', '),
    customer.locality,
    customer.pincode ? `– ${customer.pincode}` : ''
  ].filter(Boolean).join(', ');

  const orderRecord = {
    orderId,
    date: date.trim(),
    time,
    createdAt: USE_MOCK ? new Date().toISOString() : FieldValue.serverTimestamp(),
    name: customer.name.trim(),
    phone: customer.phone.trim(),
    address: formattedAddress,
    wingFlat: customer.wingFlat || '',
    building: customer.building || '',
    street: customer.street || '',
    locality: customer.locality || '',
    pincode: customer.pincode || '',
    items: validatedItems,
    itemsSummary,
    subtotal: grandTotal,
    surchargeTotal: 0,
    grandTotal,
    deliveryPerson: '',
    routeOrder: 9999,
    paymentReceived: resolvedPaymentReceived,
    paymentMethod: resolvedPaymentMethod,
    amountReceived: resolvedPaymentReceived ? grandTotal : '',
    status: 'ACTIVE',
    category: 'Bulk Food',
    isBulk: true,
    notes: (notes || '').trim()
  };

  const customerRecord = {
    name: customer.name.trim(),
    phone: customer.phone.trim(),
    wingFlat: customer.wingFlat || '',
    building: customer.building || '',
    street: customer.street || '',
    locality: customer.locality || '',
    pincode: customer.pincode || '',
    address: formattedAddress,
    lastOrderDate: date.trim(),
    updatedAt: new Date().toISOString()
  };

  if (USE_MOCK) {
    MOCK_ORDERS.push(orderRecord);
    const cIdx = MOCK_CUSTOMERS.findIndex(c => c.phone === customer.phone.trim());
    if (cIdx >= 0) {
      Object.assign(MOCK_CUSTOMERS[cIdx], customerRecord);
    } else {
      MOCK_CUSTOMERS.push(customerRecord);
    }
    return res.json({ success: true, orderId, order: orderRecord });
  }

  try {
    const batch = db.batch();
    batch.set(db.collection('orders').doc(orderId), orderRecord);
    batch.set(db.collection('customers').doc(customer.phone.trim()), customerRecord, { merge: true });
    await batch.commit();

    res.json({ success: true, orderId, order: orderRecord });
  } catch (err) {
    console.error('Error logging bulk order:', err.message);
    res.status(500).json({ error: 'Failed to log bulk order.' });
  }
});

// ─── Bulk Food Quotations (Inquiry -> Quote PDF -> Convert to Billing) ───────
const parseQuoteDateComp = (dStr) => {
  if (!dStr) return 0;
  const parts = String(dStr).split('/');
  if (parts.length !== 3) return 0;
  const [d, m, y] = parts.map(Number);
  if (isNaN(d) || isNaN(m) || isNaN(y)) return 0;
  return y * 10000 + m * 100 + d;
};

const normalizeBulkQuoteItems = (items) => {
  if (!Array.isArray(items)) return [];
  return items
    .map(it => (typeof it === 'string' ? it : (it?.name || it?.item || '')).trim())
    .filter(Boolean);
};

// GET /api/admin/bulk-quotations - List all bulk food quotations sorted by date desc
app.get('/api/admin/bulk-quotations', adminLimiter, requireAdmin, async (req, res) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');

  const sortQuotes = (list) => [...list].sort((a, b) => {
    const dc = parseQuoteDateComp(b.date) - parseQuoteDateComp(a.date);
    if (dc !== 0) return dc;
    const tA = a.createdAtMs || 0;
    const tB = b.createdAtMs || 0;
    return tB - tA;
  });

  if (USE_MOCK) {
    return res.json({ success: true, quotations: sortQuotes(MOCK_BULK_QUOTATIONS) });
  }

  try {
    const snap = await db.collection('bulkQuotations').get();
    const list = snap.docs.map(doc => {
      const data = doc.data();
      let createdAtMs = data.createdAtMs || 0;
      if (data.createdAt && data.createdAt.toDate) {
        createdAtMs = data.createdAt.toDate().getTime();
      }
      return { ...data, quoteId: data.quoteId || doc.id, createdAtMs };
    });
    res.json({ success: true, quotations: sortQuotes(list) });
  } catch (err) {
    console.error('Error fetching bulk quotations:', err.message);
    res.status(500).json({ error: 'Failed to fetch bulk quotations.' });
  }
});

// POST /api/admin/bulk-quotations - Create a new bulk food quotation
app.post('/api/admin/bulk-quotations', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { customer, date, items, persons, ratePerPerson, notes = '' } = req.body;

  if (!customer || !customer.name || !customer.phone) {
    return res.status(400).json({ error: 'Customer name and mobile number are required.' });
  }
  const cleanPhone = String(customer.phone).trim();
  if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
    return res.status(400).json({ error: 'Valid 10-digit mobile number starting 6-9 is required.' });
  }
  if (!date || !/^\d{2}\/\d{2}\/\d{4}$/.test(String(date).trim())) {
    return res.status(400).json({ error: 'Event / delivery date is required in DD/MM/YYYY format.' });
  }
  const cleanItems = normalizeBulkQuoteItems(items);
  if (cleanItems.length === 0) {
    return res.status(400).json({ error: 'At least one menu item is required.' });
  }
  if (cleanItems.length > 20) {
    return res.status(400).json({ error: 'Maximum 20 items allowed per quotation.' });
  }
  const parsedPersons = parseInt(persons, 10);
  const parsedRate = parseFloat(ratePerPerson);
  if (isNaN(parsedPersons) || parsedPersons < 1) {
    return res.status(400).json({ error: 'Number of persons must be at least 1.' });
  }
  if (isNaN(parsedRate) || parsedRate < 0) {
    return res.status(400).json({ error: 'Per-person rate must be a valid amount (>= 0).' });
  }

  const grandTotal = Math.round(parsedPersons * parsedRate);
  const quoteId = `Q-${uuidv4().slice(0, 6).toUpperCase()}`;
  const formattedAddress = customer.address || [
    [customer.wingFlat, customer.building, customer.street].filter(Boolean).join(', '),
    customer.locality,
    customer.pincode ? `– ${customer.pincode}` : ''
  ].filter(Boolean).join(', ');

  const nowIso = new Date().toISOString();
  const quoteRecord = {
    quoteId,
    date: String(date).trim(),
    customer: {
      name: String(customer.name).trim(),
      phone: cleanPhone,
      wingFlat: customer.wingFlat || '',
      building: customer.building || '',
      street: customer.street || '',
      landmark: customer.landmark || '',
      locality: customer.locality || '',
      pincode: customer.pincode || '',
      address: formattedAddress
    },
    items: cleanItems,
    persons: parsedPersons,
    ratePerPerson: parsedRate,
    grandTotal,
    notes: String(notes || '').trim(),
    status: 'QUOTED',
    convertedOrderId: null,
    convertedAt: null,
    createdAtMs: Date.now(),
    createdAt: USE_MOCK ? nowIso : FieldValue.serverTimestamp(),
    updatedAt: nowIso
  };

  const customerRecord = {
    name: String(customer.name).trim(),
    phone: cleanPhone,
    wingFlat: customer.wingFlat || '',
    building: customer.building || '',
    street: customer.street || '',
    locality: customer.locality || '',
    pincode: customer.pincode || '',
    address: formattedAddress,
    updatedAt: nowIso
  };

  if (USE_MOCK) {
    MOCK_BULK_QUOTATIONS.push(quoteRecord);
    const cIdx = MOCK_CUSTOMERS.findIndex(c => c.phone === cleanPhone);
    if (cIdx >= 0) Object.assign(MOCK_CUSTOMERS[cIdx], customerRecord);
    else MOCK_CUSTOMERS.push(customerRecord);
    return res.json({ success: true, quoteId, quotation: quoteRecord });
  }

  try {
    const batch = db.batch();
    batch.set(db.collection('bulkQuotations').doc(quoteId), quoteRecord);
    batch.set(db.collection('customers').doc(cleanPhone), customerRecord, { merge: true });
    await batch.commit();
    res.json({ success: true, quoteId, quotation: quoteRecord });
  } catch (err) {
    console.error('Error creating bulk quotation:', err.message);
    res.status(500).json({ error: 'Failed to create bulk quotation.' });
  }
});

// PUT /api/admin/bulk-quotations/:quoteId - Edit an unconverted bulk quotation
app.put('/api/admin/bulk-quotations/:quoteId', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { quoteId } = req.params;
  const { customer, date, items, persons, ratePerPerson, notes } = req.body;

  if (!customer || !customer.name || !customer.phone) {
    return res.status(400).json({ error: 'Customer name and mobile number are required.' });
  }
  const cleanPhone = String(customer.phone).trim();
  if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
    return res.status(400).json({ error: 'Valid 10-digit mobile number starting 6-9 is required.' });
  }
  if (!date || !/^\d{2}\/\d{2}\/\d{4}$/.test(String(date).trim())) {
    return res.status(400).json({ error: 'Event / delivery date is required in DD/MM/YYYY format.' });
  }
  const cleanItems = normalizeBulkQuoteItems(items);
  if (cleanItems.length === 0) {
    return res.status(400).json({ error: 'At least one menu item is required.' });
  }
  if (cleanItems.length > 20) {
    return res.status(400).json({ error: 'Maximum 20 items allowed per quotation.' });
  }
  const parsedPersons = parseInt(persons, 10);
  const parsedRate = parseFloat(ratePerPerson);
  if (isNaN(parsedPersons) || parsedPersons < 1) {
    return res.status(400).json({ error: 'Number of persons must be at least 1.' });
  }
  if (isNaN(parsedRate) || parsedRate < 0) {
    return res.status(400).json({ error: 'Per-person rate must be a valid amount (>= 0).' });
  }

  const grandTotal = Math.round(parsedPersons * parsedRate);
  const formattedAddress = customer.address || [
    [customer.wingFlat, customer.building, customer.street].filter(Boolean).join(', '),
    customer.locality,
    customer.pincode ? `– ${customer.pincode}` : ''
  ].filter(Boolean).join(', ');

  const updateFields = {
    date: String(date).trim(),
    customer: {
      name: String(customer.name).trim(),
      phone: cleanPhone,
      wingFlat: customer.wingFlat || '',
      building: customer.building || '',
      street: customer.street || '',
      landmark: customer.landmark || '',
      locality: customer.locality || '',
      pincode: customer.pincode || '',
      address: formattedAddress
    },
    items: cleanItems,
    persons: parsedPersons,
    ratePerPerson: parsedRate,
    grandTotal,
    notes: String(notes || '').trim(),
    updatedAt: new Date().toISOString()
  };

  if (USE_MOCK) {
    const existing = MOCK_BULK_QUOTATIONS.find(q => q.quoteId === quoteId);
    if (!existing) return res.status(404).json({ error: 'Quotation not found.' });
    if (existing.status === 'CONVERTED') {
      return res.status(400).json({ error: 'Converted quotations cannot be edited.' });
    }
    Object.assign(existing, updateFields);
    return res.json({ success: true, quotation: existing });
  }

  try {
    const ref = db.collection('bulkQuotations').doc(quoteId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Quotation not found.' });
    if (snap.data().status === 'CONVERTED') {
      return res.status(400).json({ error: 'Converted quotations cannot be edited.' });
    }
    await ref.update(updateFields);
    const updated = (await ref.get()).data();
    res.json({ success: true, quotation: updated });
  } catch (err) {
    console.error('Error updating bulk quotation:', err.message);
    res.status(500).json({ error: 'Failed to update bulk quotation.' });
  }
});

// DELETE /api/admin/bulk-quotations/:quoteId - Delete an unconverted quotation
app.delete('/api/admin/bulk-quotations/:quoteId', adminLimiter, requireAdmin, async (req, res) => {
  const { quoteId } = req.params;

  if (USE_MOCK) {
    const idx = MOCK_BULK_QUOTATIONS.findIndex(q => q.quoteId === quoteId);
    if (idx < 0) return res.status(404).json({ error: 'Quotation not found.' });
    if (MOCK_BULK_QUOTATIONS[idx].status === 'CONVERTED') {
      return res.status(400).json({ error: 'Converted quotations cannot be deleted.' });
    }
    MOCK_BULK_QUOTATIONS.splice(idx, 1);
    return res.json({ success: true });
  }

  try {
    const ref = db.collection('bulkQuotations').doc(quoteId);
    const snap = await ref.get();
    if (!snap.exists) return res.status(404).json({ error: 'Quotation not found.' });
    if (snap.data().status === 'CONVERTED') {
      return res.status(400).json({ error: 'Converted quotations cannot be deleted.' });
    }
    await ref.delete();
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting bulk quotation:', err.message);
    res.status(500).json({ error: 'Failed to delete bulk quotation.' });
  }
});

// POST /api/admin/bulk-quotations/:quoteId/convert - Convert quotation to Billing & Orders
app.post('/api/admin/bulk-quotations/:quoteId/convert', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { quoteId } = req.params;

  let quote = null;
  if (USE_MOCK) {
    quote = MOCK_BULK_QUOTATIONS.find(q => q.quoteId === quoteId);
  } else {
    try {
      const snap = await db.collection('bulkQuotations').doc(quoteId).get();
      if (snap.exists) quote = snap.data();
    } catch (err) {
      console.error('Error reading bulk quotation:', err.message);
      return res.status(500).json({ error: 'Failed to read quotation.' });
    }
  }

  if (!quote) return res.status(404).json({ error: 'Quotation not found.' });
  if (quote.status === 'CONVERTED') {
    return res.status(400).json({ error: 'This quotation has already been converted to billing.' });
  }

  const orderId = `B-${uuidv4().slice(0, 6).toUpperCase()}`;
  const cust = quote.customer || {};
  const itemNames = normalizeBulkQuoteItems(quote.items);
  const persons = Number(quote.persons) || 1;
  const ratePerPerson = Number(quote.ratePerPerson) || 0;
  const grandTotal = Number(quote.grandTotal) || Math.round(persons * ratePerPerson);
  const itemsSummary = `Bulk Food (${persons} persons × ₹${ratePerPerson}): ${itemNames.join(', ')}`;
  const nowIso = new Date().toISOString();

  const orderRecord = {
    orderId,
    quoteId,
    date: quote.date,
    time: '12:00',
    createdAt: USE_MOCK ? nowIso : FieldValue.serverTimestamp(),
    name: cust.name || '',
    phone: cust.phone || '',
    address: cust.address || '',
    wingFlat: cust.wingFlat || '',
    building: cust.building || '',
    street: cust.street || '',
    locality: cust.locality || '',
    pincode: cust.pincode || '',
    items: itemNames.map(name => ({ name, quantity: 1, price: 0, category: 'Bulk Food' })),
    bulkMenuItems: itemNames,
    persons,
    ratePerPerson,
    itemsSummary,
    subtotal: grandTotal,
    surchargeTotal: 0,
    grandTotal,
    deliveryPerson: '',
    routeOrder: 9999,
    paymentReceived: false,
    paymentMethod: 'Cash',
    amountReceived: '',
    status: 'ACTIVE',
    category: 'Bulk Food',
    isBulk: true,
    notes: quote.notes || ''
  };

  if (USE_MOCK) {
    MOCK_ORDERS.push(orderRecord);
    quote.status = 'CONVERTED';
    quote.convertedOrderId = orderId;
    quote.convertedAt = nowIso;
    quote.updatedAt = nowIso;
    return res.json({ success: true, orderId, order: orderRecord, quotation: quote });
  }

  try {
    const batch = db.batch();
    batch.set(db.collection('orders').doc(orderId), orderRecord);
    batch.update(db.collection('bulkQuotations').doc(quoteId), {
      status: 'CONVERTED',
      convertedOrderId: orderId,
      convertedAt: nowIso,
      updatedAt: nowIso
    });
    await batch.commit();

    const updatedQuote = { ...quote, status: 'CONVERTED', convertedOrderId: orderId, convertedAt: nowIso, updatedAt: nowIso };
    res.json({ success: true, orderId, order: orderRecord, quotation: updatedQuote });
  } catch (err) {
    console.error('Error converting bulk quotation:', err.message);
    res.status(500).json({ error: 'Failed to convert quotation to billing.' });
  }
});


function getRawComponents(items, metadata) {
  const meta = metadata || MOCK_METADATA;
  const comp = { 
    Roti: 0, Paratha: 0, Puri: 0, Thepla: 0,
    RotiPacks: [], ParathaPacks: [], PuriPacks: [], TheplaPacks: [],
    Sabji: 0, Dal: 0, Rice: 0, 
    SabjiFull: 0, SabjiHalf: 0,
    DalFull: 0, DalHalf: 0,
    RiceFull: 0, RiceHalf: 0,
    Sweet: 0, Farsan: 0, Namkeen: 0, Salad: 0, Tiffins: 0 
  };
  
  const sweetOn = meta.sweetAvailable === 'Yes';
  const farsanOn = meta.farsanAvailable === 'Yes';
  const namkeenOn = meta.namkeenAvailable === 'Yes';
  const saladOn = meta.saladAvailable === 'Yes';
  const breadType = meta.breadType || 'Roti';
  const matrix = meta.tiffinMatrix || MOCK_METADATA.tiffinMatrix;
  
  (items || []).forEach(item => {
    const n = (item.name || '').trim();
    const q = item.quantity || 0;
    
    // Tiffin processing
    let tiffinName = null;
    if (n === 'Mini Lunch') tiffinName = 'Mini Lunch';
    else if (n.toLowerCase().includes('brunch')) tiffinName = 'Brunch';
    else if (n.toLowerCase().includes('full lunch')) tiffinName = 'Full Lunch';
    else if (n === 'Family Meal') tiffinName = 'Family Meal';

    if (tiffinName) {
      const dbMatrix = matrix[tiffinName] || matrix['Full Lunch'];
      const defaultMatrix = MOCK_METADATA.tiffinMatrix[tiffinName] || MOCK_METADATA.tiffinMatrix['Full Lunch'];
      const tMatrix = { ...defaultMatrix, ...dbMatrix };
      
      comp.Tiffins += q;
      
      // Bread
      const bCount = tMatrix[breadType] || 0;
      if (bCount > 0) {
        comp[breadType] += bCount * q;
      }

      // Fixed sides for tiffins
      if (tiffinName === 'Mini Lunch') {
        comp.SabjiHalf += q; comp.DalHalf += q; comp.RiceHalf += q;
      } else if (tiffinName === 'Brunch') {
        comp.SabjiFull += q; comp.DalHalf += q; comp.RiceHalf += q;
      } else if (tiffinName === 'Full Lunch') {
        comp.SabjiFull += q; comp.DalFull += q; comp.RiceFull += q;
      } else if (tiffinName === 'Family Meal') {
        comp.SabjiFull += q; comp.SabjiHalf += q;
        comp.DalFull += q; comp.DalHalf += q;
        comp.RiceFull += q; comp.RiceHalf += q;
      }
      // Addons
      if (sweetOn) comp.Sweet += (tMatrix.Sweet || 0) * q;
      if (farsanOn) comp.Farsan += (tMatrix.Farsan || 0) * q;
      if (namkeenOn) comp.Namkeen += (tMatrix.Namkeen || 0) * q;
      if (saladOn) comp.Salad += (tMatrix.Salad || 0) * q;
    } else {
      // Individual items
      if (n.toLowerCase() === breadType.toLowerCase() || n.toLowerCase() === `extra ${breadType.toLowerCase()}`) {
        comp[breadType] += 1 * q;
      } else if (n.toLowerCase() === 'extra roti' || n.toLowerCase() === 'roti') {
        comp.Roti += 1 * q;
      } else if (n.toLowerCase() === 'extra paratha' || n.toLowerCase() === 'paratha') {
        comp.Paratha += 1 * q;
      } else if (n.toLowerCase() === 'extra puri' || n.toLowerCase() === 'puri') {
        comp.Puri += 1 * q;
      } else if (n.toLowerCase() === 'thepla' || n.toLowerCase() === 'extra thepla' || n.toLowerCase() === 'thepla (choviar)') {
        comp.Thepla += 1 * q;
      } else if (n.toLowerCase().includes('sabji (half)')) {
        comp.SabjiHalf += q;
      } else if (n.toLowerCase().includes('sabji (full)')) {
        comp.SabjiFull += q;
      } else if (n.toLowerCase().includes('(half)') && (n.toLowerCase().includes('dal') || n.toLowerCase().includes('kadhi'))) {
        comp.DalHalf += q;
      } else if (n.toLowerCase().includes('(full)') && (n.toLowerCase().includes('dal') || n.toLowerCase().includes('kadhi'))) {
        comp.DalFull += q;
      } else if (n.toLowerCase().includes('rice (half)')) {
        comp.RiceHalf += q;
      } else if (n.toLowerCase().includes('rice (full)') || n.toLowerCase() === 'rice') {
        comp.RiceFull += q;
      } else if (n.toLowerCase().includes('sweet')) {
        comp.Sweet += 1 * q;
      } else if (n.toLowerCase().includes('farsan')) {
        comp.Farsan += 1 * q;
      }
    }
  });

  comp.Sabji = comp.SabjiFull + 0.5 * comp.SabjiHalf;
  comp.Dal = comp.DalFull + 0.5 * comp.DalHalf;
  comp.Rice = comp.RiceFull + 0.5 * comp.RiceHalf;

  const formatStr = (full, half) => {
     let parts = [];
     if (full > 0) parts.push(`${full}F`);
     if (half > 0) parts.push(`${half}H`);
     if (parts.length === 0) return 0;
     if (parts.length === 1 && full > 0) return full;
     return parts.join(' ');
  };
  comp.SabjiStr = formatStr(comp.SabjiFull, comp.SabjiHalf);
  comp.DalStr = formatStr(comp.DalFull, comp.DalHalf);
  comp.RiceStr = formatStr(comp.RiceFull, comp.RiceHalf);

  if (comp.Roti > 0) comp.RotiPacks = [comp.Roti];
  if (comp.Paratha > 0) comp.ParathaPacks = [comp.Paratha];
  if (comp.Puri > 0) comp.PuriPacks = [comp.Puri];
  if (comp.Thepla > 0) comp.TheplaPacks = [comp.Thepla];

  comp.Bread = comp[breadType] || 0;
  comp.breadType = breadType;

  return comp;
}

function computeSerialNumbers(orders, metadata, menuItems = []) {
  const lunchMap = {};
  const choviarMap = {};

  const lunchOrders = [];
  const choviarOrders = [];

  const isChoviarCombo = (name) => {
    const n = (name || '').trim().toLowerCase();
    return n === 'full choviar' || n === 'choviar' || n === 'choviar special' || n === 'family choviar';
  };

  const choviarMenuQtyMap = {};
  let choviarQtyItemName = null;
  (menuItems || []).forEach(m => {
    if (m.category === 'Choviar' && m.qty && Number(m.qty) > 0) {
      choviarMenuQtyMap[m.name] = Number(m.qty);
      if (!isChoviarCombo(m.name) && !choviarQtyItemName) {
        choviarQtyItemName = m.name.trim();
      }
    }
  });
  if (!choviarQtyItemName) {
    const fallbackItem = (menuItems || []).find(m => m.category === 'Choviar' && m.qty && Number(m.qty) > 0);
    if (fallbackItem) choviarQtyItemName = fallbackItem.name.trim();
  }

  orders.forEach(o => {
    if (o.status === 'CANCELLED') return;
    const lunchItems = (o.items || []).filter(i => i.category !== 'Choviar');
    const choviarItems = (o.items || []).filter(i => i.category === 'Choviar');
    
    if (lunchItems.length > 0) {
      const comp = getRawComponents(lunchItems, metadata);
      lunchOrders.push({ 
        orderId: o.orderId, 
        zone: o.zone || 'borivali', 
        routeOrder: typeof o.routeOrder === 'number' ? o.routeOrder : 9999, 
        Roti: comp.Roti || comp.Paratha || comp.Puri || 0 
      });
    }
    if (choviarItems.length > 0) {
      let qtyVal = 0;
      if (choviarQtyItemName) {
        choviarItems.forEach(item => {
          const n = (item.name || '').trim();
          const orderQty = item.quantity || 0;
          if (orderQty <= 0) return;

          if (isChoviarCombo(n)) {
            let mult = choviarMenuQtyMap[choviarQtyItemName] || 1;
            if (n === 'Family Choviar') mult *= 1.5;
            qtyVal += orderQty * mult;
          } else {
            let baseName = n;
            let mult = 1;
            if (n.endsWith(' (Single)')) {
              baseName = n.replace(' (Single)', '').trim();
            } else if (n.endsWith(' (Full Plate)')) {
              baseName = n.replace(' (Full Plate)', '').trim();
              mult = choviarMenuQtyMap[baseName] || 1;
            }
            if (baseName === choviarQtyItemName) {
              qtyVal += orderQty * mult;
            }
          }
        });
      }

      choviarOrders.push({ 
        orderId: o.orderId, 
        zone: o.zone || 'borivali', 
        routeOrder: typeof o.routeOrder === 'number' ? o.routeOrder : 9999,
        qtyVal
      });
    }
  });

  const outsideLunch = lunchOrders.filter(o => o.zone === 'outside');
  const borivaliLunch = lunchOrders.filter(o => o.zone !== 'outside');
  
  outsideLunch.sort((a, b) => {
    if (a.Roti !== b.Roti) return a.Roti - b.Roti;
    return a.routeOrder - b.routeOrder;
  });
  
  borivaliLunch.sort((a, b) => {
    if (a.Roti !== b.Roti) return a.Roti - b.Roti;
    return a.routeOrder - b.routeOrder;
  });
  
  [...outsideLunch, ...borivaliLunch].forEach((o, idx) => {
    lunchMap[o.orderId] = idx + 1;
  });

  const outsideChoviar = choviarOrders.filter(o => o.zone === 'outside');
  const borivaliChoviar = choviarOrders.filter(o => o.zone !== 'outside');
  outsideChoviar.sort((a, b) => {
    if (a.qtyVal !== b.qtyVal) return a.qtyVal - b.qtyVal;
    return a.routeOrder - b.routeOrder;
  });
  borivaliChoviar.sort((a, b) => {
    if (a.qtyVal !== b.qtyVal) return a.qtyVal - b.qtyVal;
    return a.routeOrder - b.routeOrder;
  });
  [...outsideChoviar, ...borivaliChoviar].forEach((o, idx) => {
    choviarMap[o.orderId] = idx + 1;
  });

  return { lunchMap, choviarMap };
}


app.get('/api/admin/kitchen', adminLimiter, requireAdmin, async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date parameter required (DD/MM/YYYY)' });

  let orders = [];
  let metadata = MOCK_METADATA;
  let menuItems = MOCK_MENU;

  if (USE_MOCK) {
    orders = MOCK_ORDERS.filter(o => o.date === date && o.status !== 'CANCELLED');
  } else {
    try {
      const snapshot = await db.collection('orders')
        .where('date', '==', date)
        .get();
      orders = snapshot.docs.map(doc => doc.data()).filter(o => o.status !== 'CANCELLED');
      
      const metaSnap = await db.collection('metadata').doc('global').get();
      if (metaSnap.exists) {
        metadata = metaSnap.data();
      }

      const menuSnap = await db.collection('menu').get();
      menuItems = menuSnap.docs.map(doc => doc.data());
    } catch (err) {
      console.error('Error fetching kitchen summary:', err.message);
      return res.status(500).json({ error: 'Failed to fetch kitchen summary.' });
    }
  }

  // Build a map of Choviar item name → qty-per-order from the menu definition
  // e.g. { 'Choviar Special': 4 } means each order unit = 4 pieces in the kitchen
  const choviarMenuQtyMap = {};
  (menuItems || []).forEach(m => {
    if (m.category === 'Choviar' && m.qty && Number(m.qty) > 0) {
      choviarMenuQtyMap[m.name] = Number(m.qty);
    }
  });

  const isChoviarCombo = (name) => {
    const n = (name || '').trim().toLowerCase();
    return n === 'full choviar' || n === 'choviar' || n === 'choviar special' || n === 'family choviar';
  };

  const choviarQtyItem = (menuItems || []).find(m => 
    m.category === 'Choviar' && 
    !isChoviarCombo(m.name) && 
    m.qty && 
    Number(m.qty) > 0
  ) || (menuItems || []).find(m => m.category === 'Choviar' && m.qty && Number(m.qty) > 0);
  const choviarQtyItemName = choviarQtyItem ? choviarQtyItem.name.trim() : null;
  const choviarPacketSummary = {};

  const grandTotals = { Roti: 0, Paratha: 0, Puri: 0, Thepla: 0, Sabji: 0, Dal: 0, Rice: 0, Sweet: 0, Farsan: 0 };
  const kitchenOrders = [];
  
  const choviarGrandTotals = {};
  const choviarKitchenOrders = [];

  const breadType = metadata.breadType || 'Roti';
  const packetSummary = {
    Dal: { Half: 0, Full: 0 },
    Rice: { Half: 0, Full: 0 },
    Sabji: { Half: 0, Full: 0 },
    Bread: {},
    Thepla: {}
  };
  const outsideOrders = [];

  orders.forEach(order => {
    if (order.isBulk || order.category === 'Bulk Food') return;
    const lunchItems = (order.items || []).filter(i => i.category !== 'Choviar');
    const choviarItems = (order.items || []).filter(i => i.category === 'Choviar');

    const addr = order.address || [order.wingFlat, order.building, order.street, order.locality].filter(Boolean).join(', ');

    if (order.zone === 'outside' && order.status !== 'CANCELLED' && lunchItems.length > 0) {
      outsideOrders.push({
        orderId: order.orderId,
        name: order.name,
        phone: order.phone || '',
        address: addr || '',
        locality: order.locality || '',
        itemsSummary: order.itemsSummary || lunchItems.map(i => `${i.name}×${i.quantity}`).join(', ')
      });
    }

    if (lunchItems.length > 0) {
      const comp = getRawComponents(lunchItems, metadata);
      grandTotals[breadType] = (grandTotals[breadType] || 0) + comp[breadType];
      grandTotals.Thepla = (grandTotals.Thepla || 0) + (comp.Thepla || 0);
      grandTotals.Sabji += comp.Sabji;
      grandTotals.Dal += comp.Dal;
      grandTotals.Rice += comp.Rice;
      grandTotals.Sweet += comp.Sweet;
      grandTotals.Farsan += comp.Farsan;
      grandTotals.Namkeen = (grandTotals.Namkeen || 0) + comp.Namkeen;
      grandTotals.Salad = (grandTotals.Salad || 0) + comp.Salad;
      grandTotals.Tiffins = (grandTotals.Tiffins || 0) + comp.Tiffins;

      (comp[`${breadType}Packs`] || []).forEach(packSize => {
        packetSummary.Bread[packSize] = (packetSummary.Bread[packSize] || 0) + 1;
      });
      (comp.TheplaPacks || []).forEach(packSize => {
        packetSummary.Thepla[packSize] = (packetSummary.Thepla[packSize] || 0) + 1;
      });

      kitchenOrders.push({
        orderId: order.orderId,
        name: order.name,
        phone: order.phone || '',
        address: addr || '',
        deliveryPerson: order.deliveryPerson,
        routeOrder: order.routeOrder,
        zone: order.zone || 'borivali',
        locality: order.locality || '',
        itemsSummary: order.itemsSummary || lunchItems.map(i => `${i.name}×${i.quantity}`).join(', '),
        ...comp
      });
      
      lunchItems.forEach(item => {
        const n = (item.name || '').trim();
        const q = item.quantity || 0;
        if (q <= 0) return;

        if (n === 'Mini Lunch') {
          packetSummary.Dal.Half += q; packetSummary.Rice.Half += q; packetSummary.Sabji.Half += q;
        } else if (n.toLowerCase().includes('brunch')) {
          packetSummary.Dal.Half += q; packetSummary.Rice.Half += q; packetSummary.Sabji.Full += q;
        } else if (n.toLowerCase().includes('full lunch')) {
          packetSummary.Dal.Full += q; packetSummary.Rice.Full += q; packetSummary.Sabji.Full += q;
        } else if (n === 'Family Meal') {
          packetSummary.Dal.Full += q; packetSummary.Dal.Half += q;
          packetSummary.Rice.Full += q; packetSummary.Rice.Half += q;
          packetSummary.Sabji.Full += q; packetSummary.Sabji.Half += q;
        } else if (n.toLowerCase() === breadType.toLowerCase() || n.toLowerCase() === `extra ${breadType.toLowerCase()}` || n.toLowerCase() === 'extra roti' || n.toLowerCase() === 'roti' || n.toLowerCase() === 'extra paratha' || n.toLowerCase() === 'paratha' || n.toLowerCase() === 'extra puri' || n.toLowerCase() === 'puri') {
          // Bread totals handled by grandTotals now
        } else if (n.toLowerCase() === 'thepla' || n.toLowerCase() === 'extra thepla') {
          // Thepla totals handled by grandTotals now

        } else if (n.startsWith('Sabji')) {
          if (n.includes('(Half)')) packetSummary.Sabji.Half += q;
          else packetSummary.Sabji.Full += q;
        } else if (n.startsWith('Dal')) {
          if (n.includes('(Half)')) packetSummary.Dal.Half += q;
          else packetSummary.Dal.Full += q;
        } else if (n.startsWith('Rice')) {
          if (n.includes('(Half)')) packetSummary.Rice.Half += q;
          else packetSummary.Rice.Full += q;
        }
      });
    }

    if (choviarItems.length > 0) {
      const comp = {};
      const baseChoviarItems = (menuItems || []).filter(m => m.category === 'Choviar' && !isChoviarCombo(m.name));
      
      choviarItems.forEach(item => {
        const n = (item.name || '').trim();
        const orderQty = item.quantity || 0;
        if (orderQty <= 0) return;

        if (n === 'Full Choviar' || n === 'Choviar' || n === 'Choviar Special' || n === 'Family Choviar') {
          baseChoviarItems.forEach(bm => {
             const bName = (bm.name || '').trim();
             let multiplier = choviarMenuQtyMap[bName] || 1;
             if (n === 'Family Choviar') {
                 multiplier *= 1.5;
             }
             const kitchenQty = orderQty * multiplier;
             comp[bName] = (comp[bName] || 0) + kitchenQty;
             choviarGrandTotals[bName] = (choviarGrandTotals[bName] || 0) + kitchenQty;
          });
        } else {
          // Custom order item: user specifies exact quantity.
          let kitchenQty = orderQty;
          let baseName = n;

          if (n.endsWith(' (Single)')) {
            baseName = n.replace(' (Single)', '');
          } else if (n.endsWith(' (Full Plate)')) {
            baseName = n.replace(' (Full Plate)', '');
            kitchenQty = orderQty * (choviarMenuQtyMap[baseName] || 1);
          }

          comp[baseName] = (comp[baseName] || 0) + kitchenQty;
          choviarGrandTotals[baseName] = (choviarGrandTotals[baseName] || 0) + kitchenQty;
        }
      });

      if (choviarQtyItemName && comp[choviarQtyItemName] > 0) {
        const pSize = comp[choviarQtyItemName];
        choviarPacketSummary[pSize] = (choviarPacketSummary[pSize] || 0) + 1;
      }

      choviarKitchenOrders.push({
        orderId: order.orderId,
        name: order.name,
        deliveryPerson: order.deliveryPerson,
        routeOrder: order.routeOrder,
        zone: order.zone || 'borivali',
        locality: order.locality || '',
        ...comp
      });
    }
  });

  const { lunchMap, choviarMap } = computeSerialNumbers(orders, metadata, menuItems);

  kitchenOrders.forEach(o => { o.serialNumber = lunchMap[o.orderId] || 0; });
  choviarKitchenOrders.forEach(o => { o.serialNumber = choviarMap[o.orderId] || 0; });
  outsideOrders.forEach(o => { o.serialNumber = lunchMap[o.orderId] || 0; });

  // Sort according to serial number (which corresponds to outside first by roti, then borivali by sequence)
  kitchenOrders.sort((a, b) => (a.serialNumber || 0) - (b.serialNumber || 0));
  choviarKitchenOrders.sort((a, b) => (a.serialNumber || 0) - (b.serialNumber || 0));
  outsideOrders.sort((a, b) => (a.serialNumber || 0) - (b.serialNumber || 0));

  res.json({ 
    date, 
    orderCount: kitchenOrders.length, 
    grandTotals, 
    kitchenOrders, 
    packetSummary, 
    outsideOrders,
    choviarOrderCount: choviarKitchenOrders.length,
    choviarGrandTotals,
    choviarKitchenOrders,
    choviarPacketSummary,
    choviarQtyItemName,
    breadType,
    metadata
  });
});

// ─── Delivery Portal ─────────────────────────────────────────────────────────
// Removed Hindi translation logic as requested

app.get('/api/delivery/orders', publicLimiter, async (req, res) => {
  try {
    const now = new Date();
    const today = formatDate(now);
    
    if (USE_MOCK) {
       return res.json({ success: true, orders: [] });
    }

    const snapshot = await db.collection('orders')
      .where('date', '==', today)
      .get();
      
    const rows = snapshot.docs.map(doc => doc.data()).filter(o => o.status !== 'CANCELLED');
    
    // Fetch metadata to compute serial numbers consistently
    let metadata = MOCK_METADATA;
    const metaSnap = await db.collection('metadata').doc('global').get();
    if (metaSnap.exists) {
      metadata = metaSnap.data();
    }
    
    let menuItems = MOCK_MENU;
    try {
      const menuSnap = await db.collection('menu').get();
      if (!menuSnap.empty) {
        menuItems = menuSnap.docs.map(doc => doc.data());
      }
    } catch (mErr) {
      console.error('Error fetching menu in delivery orders:', mErr.message);
    }

    const { lunchMap, choviarMap } = computeSerialNumbers(rows, metadata, menuItems);

    const orders = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      let deliveryPerson = (row.deliveryPerson || '').trim();
      if (deliveryPerson.toLowerCase() === 'dabbawala') deliveryPerson = 'Dabbawala';
      if (deliveryPerson.toLowerCase() === 'sagar') deliveryPerson = 'Sagar';
      
      if (deliveryPerson.length > 0) {
        let category = row.category;
        if (!category) {
          const items = row.items || [];
          if (items.length > 0) {
            const hasLunchItems = items.some(i => i.category !== 'Choviar');
            category = hasLunchItems ? 'Lunch' : 'Choviar';
          } else {
            category = row.orderId && row.orderId.endsWith('-C') ? 'Choviar' : 'Lunch';
          }
        }

        let serialNumber = 0;
        if (category === 'Lunch') serialNumber = lunchMap[row.orderId] || 0;
        else serialNumber = choviarMap[row.orderId] || 0;

        orders.push({
          orderId: row.orderId, // UUID instead of rowIndex
          name: row.name || '',
          phone: row.phone || '',
          address: row.address || '',
          amount: row.grandTotal || '0',
          deliveryPerson: deliveryPerson,
          routeOrder: typeof row.routeOrder === 'number' ? row.routeOrder : 9999,
          paymentReceived: !!row.paymentReceived,
          paymentMethod: row.paymentMethod || 'Cash',
          amountReceived: row.amountReceived || '',
          itemsSummary: row.itemsSummary || '',
          status: row.status || 'PENDING',
          category: category,
          serialNumber: serialNumber
        });
      }
    }
    
    orders.sort((a, b) => a.routeOrder - b.routeOrder);
    res.json({ success: true, orders });
  } catch (err) {
    console.error('Error fetching delivery orders:', err.message);
    res.status(500).json({ error: 'Failed to fetch delivery orders' });
  }
});

app.put('/api/delivery/orders/payment', publicLimiter, express.json(), async (req, res) => {
  // Using orderId instead of rowIndex for lookup now!
  // Note: We're accepting rowIndex param for backward compatibility with frontend until frontend updates
  // BUT the frontend actually sends orderId along with payment fields. Let's rely on it.
  const { orderId, paymentReceived, paymentMethod, amountReceived } = req.body;
  
  if (!orderId) return res.status(400).json({ error: 'orderId required' });

  try {
    if (!USE_MOCK) {
      const orderRef = db.collection('orders').doc(orderId);
      await orderRef.update({
        paymentReceived: !!paymentReceived,
        paymentMethod: paymentMethod || 'Cash',
        amountReceived: amountReceived !== undefined ? String(amountReceived) : ''
      });
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Error updating payment:', err.message);
    res.status(500).json({ error: 'Failed to update payment' });
  }
});

app.put('/api/admin/orders/payment/batch', adminLimiter, requireAdmin, express.json(), async (req, res) => {
  const { updates } = req.body;
  if (!Array.isArray(updates) || updates.length === 0) return res.status(400).json({ error: 'updates array required' });

  try {
    if (!USE_MOCK) {
      const batch = db.batch();
      updates.forEach(u => {
        const orderRef = db.collection('orders').doc(u.orderId);
        batch.update(orderRef, {
          paymentReceived: !!u.paymentReceived,
          paymentMethod: u.paymentMethod || 'Cash',
          amountReceived: u.amountReceived !== undefined ? String(u.amountReceived) : '',
          paymentDate: u.paymentDate || ''
        });
      });
      await batch.commit();
    }
    res.json({ success: true });
  } catch (err) {
    console.error('Error in batch payment:', err.message);
    res.status(500).json({ error: 'Failed to batch update payments' });
  }
});

// ─── Serve React in production ────────────────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  const staticLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });
  const buildPath = path.join(__dirname, 'client', 'build');

  // Cache static assets (JS, CSS, images) which have hashes for 1 year
  app.use('/static', express.static(path.join(buildPath, 'static'), { maxAge: '1y', immutable: true }));
  
  // Serve other files like manifest, favicon with a short cache
  // Intercept index.html to apply strict no-cache headers
  app.use(express.static(buildPath, { 
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) {
        res.set({
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        });
      }
    }
  }));

  // Client-side routing catch-all
  app.get('*', staticLimiter, (req, res) => {
    res.set({
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });
    res.sendFile(path.join(buildPath, 'index.html'));
  });
}

const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\nJTS Tiffin App server running on port ${PORT} [mock=${USE_MOCK}]`);
    if (USE_MOCK) {
      console.log('Using mock data - no Firestore connection required.');
    }
    if (BORIVALI_PINCODES.size > 0) {
      console.log(`Borivali pincodes: ${[...BORIVALI_PINCODES].join(', ')}`);
    } else {
      console.log('No Borivali pincodes configured – all orders treated as Borivali (no surcharge).');
    }
  });
}

module.exports = app;
module.exports.computeServerPrice = computeServerPrice;
module.exports.recalculateOrderTotals = recalculateOrderTotals;
module.exports.syncRecurringOrdersForDate = syncRecurringOrdersForDate;
if (USE_MOCK) {
  module.exports.MOCK_ORDERS = MOCK_ORDERS;
  module.exports.MOCK_CUSTOMERS = MOCK_CUSTOMERS;
  module.exports.MOCK_BULK_QUOTATIONS = MOCK_BULK_QUOTATIONS;
  module.exports.MOCK_MENU_HISTORY = MOCK_MENU_HISTORY;
}

app.get('/debug-mock', (req,res) => res.json(MOCK_ORDERS));
