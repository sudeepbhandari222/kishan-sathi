/* ============================================================================
   Kishan Sathi (किसान साथी) — js/store.js
   Shared browser-only localStorage persistence and validated CRUD operations.
   Both the web interface and the IVR phone simulator read and write this
   exact same store, surviving reloads and syncing across same-origin tabs.

   IMPORTANT: localStorage is NOT a secure backend database. Demo auth and
   officer verification exist strictly to demonstrate the intended workflow.
   ============================================================================ */

(function () {
  'use strict';

  window.KishanSathi = window.KishanSathi || {};
  var DATA = window.KishanSathi.DATA;

  var memoryState = null;
  var storageError = null;

  // ---------- Safe Formatting & Escaping Helpers ----------

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function round2(num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  }

  function formatNumber(num, maxDecimals) {
    var val = Number(num);
    if (!Number.isFinite(val)) return '0';
    var decimals = typeof maxDecimals === 'number' ? maxDecimals : 2;
    return val.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals
    });
  }

  function formatNpr(num) {
    return 'NPR ' + formatNumber(round2(num), 2);
  }

  function formatKg(num) {
    return formatNumber(round2(num), 2) + ' kg';
  }

  function formatDate(isoOrDate) {
    if (!isoOrDate) return '—';
    var d = new Date(isoOrDate);
    if (isNaN(d.getTime())) return String(isoOrDate);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function formatShortDate(isoDate) {
    if (!isoDate) return '';
    var parts = String(isoDate).split('-');
    if (parts.length === 3) {
      var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }
    }
    return String(isoDate);
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit'
    });
  }

  function makeId(prefix) {
    var suffix = Math.floor(1000 + Math.random() * 9000);
    return prefix + '-' + Date.now().toString(36).toUpperCase().slice(-4) + suffix;
  }

  function notifyUpdate() {
    window.dispatchEvent(new CustomEvent(DATA.UPDATE_EVENT));
  }

  // ---------- Storage Load / Save / Recovery ----------

  function isValidStateObject(obj) {
    return (
      obj &&
      typeof obj === 'object' &&
      (obj.schemaVersion === 1 || obj.schemaVersion === 2) &&
      Array.isArray(obj.farmers) &&
      Array.isArray(obj.listings) &&
      Array.isArray(obj.marketPrices) &&
      Array.isArray(obj.supplies) &&
      Array.isArray(obj.orders) &&
      Array.isArray(obj.inquiries) &&
      Array.isArray(obj.notifications) &&
      obj.session &&
      typeof obj.session === 'object'
    );
  }

  // Non-destructive upgrade from schemaVersion 1 -> 2 (adds new crops, supplies, farmer & listings)
  function migrateStateIfNeeded(parsed) {
    if (parsed.schemaVersion >= 2) return false;
    var fresh = DATA.createSeedState();

    fresh.farmers.forEach(function (f) {
      if (!parsed.farmers.some(function (x) { return x.id === f.id; })) {
        parsed.farmers.push(f);
      }
    });
    fresh.listings.forEach(function (l) {
      if (!parsed.listings.some(function (x) { return x.id === l.id; })) {
        parsed.listings.push(l);
      }
    });
    fresh.marketPrices.forEach(function (mp) {
      var exists = parsed.marketPrices.some(function (x) {
        return x.marketId === mp.marketId && x.cropId === mp.cropId;
      });
      if (!exists) parsed.marketPrices.push(mp);
    });
    fresh.supplies.forEach(function (s) {
      if (!parsed.supplies.some(function (x) { return x.id === s.id; })) {
        parsed.supplies.push(s);
      }
    });

    parsed.schemaVersion = 2;
    return true;
  }

  function loadState() {
    storageError = null;
    try {
      var raw = window.localStorage.getItem(DATA.STORAGE_KEY);
      if (!raw) {
        var seeded = DATA.createSeedState();
        memoryState = seeded;
        saveState(seeded, { silent: true });
        return memoryState;
      }
      var parsed = JSON.parse(raw);
      if (!isValidStateObject(parsed)) {
        storageError = 'Stored demo data had an unexpected format. You can restore the fresh demo state below.';
        memoryState = DATA.createSeedState();
        return memoryState;
      }
      var migrated = migrateStateIfNeeded(parsed);
      memoryState = parsed;
      if (migrated) {
        saveState(parsed, { silent: true });
      }
      return memoryState;
    } catch (err) {
      if (err && err.name === 'SyntaxError') {
        storageError = 'Stored demo data in this browser appears corrupted (invalid JSON). Click "Restore Demo Data" to reset safely.';
      } else {
        storageError = 'Browser localStorage is unavailable or blocked. Changes will only last until this page closes.';
      }
      memoryState = DATA.createSeedState();
      return memoryState;
    }
  }

  function saveState(nextState, options) {
    memoryState = nextState;
    try {
      window.localStorage.setItem(DATA.STORAGE_KEY, JSON.stringify(nextState));
      storageError = null;
    } catch (err) {
      storageError = 'Could not save to browser localStorage (storage may be full or disabled).';
    }
    if (!options || !options.silent) {
      notifyUpdate();
    }
  }

  function getState() {
    if (!memoryState) {
      loadState();
    }
    return memoryState;
  }

  function getStorageError() {
    return storageError;
  }

  function resetDemo() {
    var seeded = DATA.createSeedState();
    saveState(seeded);
    return { ok: true, state: seeded };
  }

  function recoverCorruptedStorage() {
    return resetDemo();
  }

  // ---------- Lookups ----------

  function getCropById(cropId) {
    return DATA.CROPS.find(function (c) { return c.id === cropId; }) || null;
  }

  function getCropByKeypad(key) {
    return DATA.CROPS.find(function (c) { return c.keypad === String(key); }) || null;
  }

  function getMarketById(marketId) {
    return DATA.MARKETS.find(function (m) { return m.id === marketId; }) || null;
  }

  function getSupplyById(supplyId) {
    var state = getState();
    return state.supplies.find(function (s) { return s.id === supplyId; }) || null;
  }

  function getFarmerById(farmerId) {
    var state = getState();
    return state.farmers.find(function (f) { return f.id === farmerId; }) || null;
  }

  function getListingById(listingId) {
    var state = getState();
    return state.listings.find(function (l) { return l.id === listingId; }) || null;
  }

  // ---------- Demo Session & Accounts ----------

  function getSession() {
    return getState().session || { role: 'guest', farmerId: null };
  }

  function getCurrentFarmer() {
    var session = getSession();
    if (session.role !== 'farmer' || !session.farmerId) return null;
    return getFarmerById(session.farmerId);
  }

  function signInFarmer(identifier) {
    var clean = String(identifier || '').trim().toUpperCase();
    if (!clean) {
      return { ok: false, error: 'Please enter a demo Farmer ID (e.g. KS-0001) or demo phone ID (e.g. DEMO-9801).' };
    }
    var state = loadState();
    var match = state.farmers.find(function (f) {
      return f.id.toUpperCase() === clean || f.demoPhone.toUpperCase() === clean;
    });
    if (!match) {
      return { ok: false, error: 'No demo profile found for "' + identifier.trim() + '". Try KS-0001 or register a new demo farmer.' };
    }
    state.session = { role: 'farmer', farmerId: match.id };
    saveState(state);
    return { ok: true, farmer: match };
  }

  function signInAdmin() {
    var state = loadState();
    state.session = { role: 'admin', farmerId: null };
    saveState(state);
    return { ok: true };
  }

  function signOut() {
    var state = loadState();
    state.session = { role: 'guest', farmerId: null };
    saveState(state);
    return { ok: true };
  }

  function generateNextFarmerId(farmers) {
    var maxNum = 0;
    farmers.forEach(function (f) {
      var m = /^KS-(\d+)$/i.exec(f.id || '');
      if (m) {
        var n = parseInt(m[1], 10);
        if (n > maxNum) maxNum = n;
      }
    });
    return 'KS-' + String(maxNum + 1).padStart(4, '0');
  }

  function registerFarmer(input) {
    var state = loadState();
    var name = String(input.name || '').trim();
    var demoPhone = String(input.demoPhone || '').trim().toUpperCase();
    var locality = String(input.locality || '').trim();
    var crops = Array.isArray(input.crops) ? input.crops.filter(function (c) { return !!getCropById(c); }) : [];

    if (!name || name.length < 2) {
      return { ok: false, error: 'Please enter a fictional farmer display name (at least 2 characters).' };
    }
    if (!locality) {
      return { ok: false, error: 'Please select a sample district / municipality.' };
    }

    var nextId = generateNextFarmerId(state.farmers);
    if (!demoPhone) {
      // Auto-assign a clearly fictional phone identifier if left blank
      demoPhone = 'DEMO-' + nextId.replace('KS-', '');
    }

    // Duplicate ID / phone check (case-insensitive)
    var duplicate = state.farmers.find(function (f) {
      return f.demoPhone.toUpperCase() === demoPhone || f.id.toUpperCase() === demoPhone;
    });
    if (duplicate) {
      return { ok: false, error: 'Identifier "' + demoPhone + '" is already registered in this browser. Please choose another fictional ID or sign in.' };
    }

    var district = locality.split('—')[0].trim();
    var farmer = {
      id: nextId,
      name: name.slice(0, 60),
      demoPhone: demoPhone.slice(0, 24),
      locality: locality,
      district: district,
      crops: crops,
      status: 'pending',
      reviewReason: '',
      createdAt: new Date().toISOString()
    };

    state.farmers.unshift(farmer);
    state.notifications.unshift({
      id: makeId('NTF'),
      farmerId: farmer.id,
      type: 'status',
      message: 'Demo account ' + farmer.id + ' created with status: PENDING. Open the Demo Officer panel to approve or reject.',
      read: false,
      createdAt: new Date().toISOString()
    });
    state.session = { role: 'farmer', farmerId: farmer.id };
    saveState(state);
    return { ok: true, farmer: farmer };
  }

  function setVerification(farmerId, status, reason) {
    var allowed = ['pending', 'verified', 'rejected'];
    if (allowed.indexOf(status) === -1) {
      return { ok: false, error: 'Invalid verification status.' };
    }
    var state = loadState();
    var farmer = state.farmers.find(function (f) { return f.id === farmerId; });
    if (!farmer) {
      return { ok: false, error: 'Demo farmer profile not found.' };
    }

    farmer.status = status;
    farmer.reviewReason = String(reason || '').trim().slice(0, 180);

    var label = status.toUpperCase();
    var msg = 'Simulated Officer Review: Account ' + farmer.id + ' is now ' + label + '.';
    if (farmer.reviewReason) {
      msg += ' Note: ' + farmer.reviewReason;
    }
    state.notifications.unshift({
      id: makeId('NTF'),
      farmerId: farmer.id,
      type: 'status',
      message: msg,
      read: false,
      createdAt: new Date().toISOString()
    });

    saveState(state);
    return { ok: true, farmer: farmer };
  }

  // ---------- Listings ----------

  function addListing(input) {
    var state = loadState();
    var farmer = state.farmers.find(function (f) { return f.id === input.farmerId; });
    if (!farmer) {
      return { ok: false, error: 'Please sign in with a demo farmer profile before publishing a listing.' };
    }
    if (farmer.status !== 'verified') {
      return {
        ok: false,
        error: 'Only verified demo farmers can publish listings. Account ' + farmer.id + ' is currently "' + farmer.status + '". Use the Demo Officer panel to simulate approval.'
      };
    }

    var crop = getCropById(input.cropId);
    if (!crop) {
      return { ok: false, error: 'Please select a valid crop from the catalog.' };
    }

    var qty = Number(input.quantityKg);
    var price = Number(input.pricePerKgNpr);

    if (!Number.isFinite(qty) || qty < 0.01 || qty > 100000) {
      return { ok: false, error: 'Quantity must be between 0.01 kg and 100,000 kg.' };
    }
    if (!Number.isFinite(price) || price < 0.01 || price > 100000) {
      return { ok: false, error: 'Asking price must be between NPR 0.01 and NPR 100,000 per kg.' };
    }

    qty = round2(qty);
    price = round2(price);

    var locality = String(input.locality || farmer.locality || 'Rupandehi — Butwal').trim().slice(0, 80);
    var note = String(input.note || '').trim().slice(0, 220);
    var source = input.source === 'ivr' ? 'ivr' : 'web';

    var listing = {
      id: makeId('LST'),
      farmerId: farmer.id,
      cropId: crop.id,
      quantityKg: qty,
      pricePerKgNpr: price,
      locality: locality,
      note: note,
      status: 'active',
      source: source,
      createdAt: new Date().toISOString()
    };

    var total = round2(qty * price);
    state.listings.unshift(listing);
    state.notifications.unshift({
      id: makeId('NTF'),
      farmerId: farmer.id,
      type: 'listing',
      message:
        'Demo SMS (' + (source === 'ivr' ? 'Phone IVR 55555' : 'Web') + '): Published ' +
        formatKg(qty) + ' ' + crop.nameEn + ' at ' + formatNpr(price) + '/kg (est. ' + formatNpr(total) + ').',
      read: false,
      createdAt: new Date().toISOString()
    });

    saveState(state);
    return { ok: true, listing: listing, totalNpr: total };
  }

  function closeListing(listingId, farmerId) {
    var state = loadState();
    var listing = state.listings.find(function (l) { return l.id === listingId; });
    if (!listing) {
      return { ok: false, error: 'Listing not found.' };
    }
    if (listing.farmerId !== farmerId) {
      return { ok: false, error: 'You can only close your own demo listings.' };
    }
    listing.status = 'closed';
    saveState(state);
    return { ok: true, listing: listing };
  }

  // ---------- Market Prices ----------

  function getPriceSeries(marketId, cropId) {
    var state = getState();
    var market = getMarketById(marketId) || DATA.MARKETS[0];
    var crop = getCropById(cropId) || DATA.CROPS[0];
    var record = state.marketPrices.find(function (p) {
      return p.marketId === market.id && p.cropId === crop.id;
    });

    var history = record && Array.isArray(record.history)
      ? record.history.slice().sort(function (a, b) { return a.date.localeCompare(b.date); })
      : [];

    var latestPoint = history.length > 0 ? history[history.length - 1] : { date: DATA.daysAgoIso(0), priceNprPerKg: 0 };
    var prevPoint = history.length > 1 ? history[history.length - 2] : latestPoint;

    var latest = Number(latestPoint.priceNprPerKg) || 0;
    var previous = Number(prevPoint.priceNprPerKg) || 0;
    var diff = round2(latest - previous);
    var pct = previous > 0 ? round2((diff / previous) * 100) : 0;
    var trend = diff > 0 ? 'up' : diff < 0 ? 'down' : 'stable';

    return {
      market: market,
      crop: crop,
      source: record ? record.source : 'Fictional demo sample',
      history: history,
      latestPrice: latest,
      latestDate: latestPoint.date,
      previousPrice: previous,
      diff: diff,
      pct: pct,
      trend: trend
    };
  }

  function getLatestPrice(marketId, cropId) {
    return getPriceSeries(marketId, cropId);
  }

  function updateMarketPrice(input) {
    var state = loadState();
    var market = getMarketById(input.marketId);
    var crop = getCropById(input.cropId);
    var price = Number(input.priceNprPerKg);
    var date = String(input.date || DATA.daysAgoIso(0)).trim();

    if (!market) return { ok: false, error: 'Please choose a valid demo market.' };
    if (!crop) return { ok: false, error: 'Please choose a valid crop.' };
    if (!Number.isFinite(price) || price < 1 || price > 100000) {
      return { ok: false, error: 'Price must be between NPR 1 and NPR 100,000 per kg.' };
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      date = DATA.daysAgoIso(0);
    }

    price = round2(price);

    var record = state.marketPrices.find(function (p) {
      return p.marketId === market.id && p.cropId === crop.id;
    });
    if (!record) {
      record = { marketId: market.id, cropId: crop.id, source: 'Updated by Demo Officer', history: [] };
      state.marketPrices.push(record);
    }

    var existingPoint = record.history.find(function (pt) { return pt.date === date; });
    if (existingPoint) {
      existingPoint.priceNprPerKg = price;
    } else {
      record.history.push({ date: date, priceNprPerKg: price });
    }
    record.history.sort(function (a, b) { return a.date.localeCompare(b.date); });
    if (record.history.length > 10) {
      record.history = record.history.slice(record.history.length - 10);
    }
    record.source = 'Updated by Demo Officer (fictional)';

    saveState(state);
    return { ok: true, series: getPriceSeries(market.id, crop.id) };
  }

  // ---------- Supplies & Orders (P1) ----------

  function createOrder(input) {
    var state = loadState();
    var farmer = state.farmers.find(function (f) { return f.id === input.farmerId; });
    if (!farmer) {
      return { ok: false, error: 'Please sign in with a demo farmer account to request supplies.' };
    }
    if (farmer.status !== 'verified') {
      return {
        ok: false,
        error: 'Only verified demo farmers can submit supply requests. Account ' + farmer.id + ' is "' + farmer.status + '".'
      };
    }

    var supply = state.supplies.find(function (s) { return s.id === input.supplyId; });
    if (!supply) {
      return { ok: false, error: 'Selected supply item was not found.' };
    }

    var qty = Number(input.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
      return { ok: false, error: 'Supply quantity must be a whole number between 1 and 500.' };
    }

    var source = input.source === 'ivr' ? 'ivr' : 'web';
    var order = {
      id: makeId('ORD'),
      farmerId: farmer.id,
      supplyId: supply.id,
      quantity: qty,
      unitPriceNpr: supply.unitPriceNpr,
      source: source,
      status: 'requested',
      createdAt: new Date().toISOString()
    };

    var total = round2(qty * supply.unitPriceNpr);
    state.orders.unshift(order);
    state.notifications.unshift({
      id: makeId('NTF'),
      farmerId: farmer.id,
      type: 'order',
      message:
        'Demo SMS (' + (source === 'ivr' ? 'Phone IVR 55555' : 'Web') + '): Supply request ' +
        order.id + ' for ' + qty + ' × ' + supply.name + ' (est. ' + formatNpr(total) + ') saved as requested.',
      read: false,
      createdAt: new Date().toISOString()
    });

    saveState(state);
    return { ok: true, order: order, totalNpr: total, supply: supply };
  }

  function cancelOrder(orderId, farmerId) {
    var state = loadState();
    var order = state.orders.find(function (o) { return o.id === orderId; });
    if (!order) return { ok: false, error: 'Order not found.' };
    if (order.farmerId !== farmerId) return { ok: false, error: 'You can only cancel your own requests.' };
    order.status = 'cancelled';
    saveState(state);
    return { ok: true, order: order };
  }

  // ---------- Inquiries & Notifications (P1) ----------

  function addInquiry(input) {
    var state = loadState();
    var listing = state.listings.find(function (l) { return l.id === input.listingId; });
    if (!listing) return { ok: false, error: 'Listing not found.' };

    var buyerName = String(input.buyerName || '').trim();
    var message = String(input.message || '').trim();

    if (!buyerName || buyerName.length < 2) {
      return { ok: false, error: 'Please enter a fictional buyer display name.' };
    }
    if (!message || message.length < 5) {
      return { ok: false, error: 'Please enter a short message (at least 5 characters).' };
    }

    var crop = getCropById(listing.cropId);
    var inquiry = {
      id: makeId('INQ'),
      listingId: listing.id,
      farmerId: listing.farmerId,
      buyerName: buyerName.slice(0, 60),
      message: message.slice(0, 300),
      createdAt: new Date().toISOString()
    };

    state.inquiries.unshift(inquiry);
    state.notifications.unshift({
      id: makeId('NTF'),
      farmerId: listing.farmerId,
      type: 'inquiry',
      message:
        'Demo SMS: ' + inquiry.buyerName + ' inquired about your ' +
        (crop ? crop.nameEn : listing.cropId) + ' (' + formatKg(listing.quantityKg) + ') listing.',
      read: false,
      createdAt: new Date().toISOString()
    });

    saveState(state);
    return { ok: true, inquiry: inquiry };
  }

  function markNotificationsRead(farmerId) {
    var state = loadState();
    var changed = false;
    state.notifications.forEach(function (n) {
      if (n.farmerId === farmerId && !n.read) {
        n.read = true;
        changed = true;
      }
    });
    if (changed) {
      saveState(state);
    }
    return { ok: true };
  }

  // ---------- Cross-Tab Sync Listener ----------
  // `storage` fires in OTHER same-origin tabs when localStorage changes.
  window.addEventListener('storage', function (event) {
    if (event.key === DATA.STORAGE_KEY) {
      loadState();
      notifyUpdate();
    }
  });

  // Initial load on script startup
  loadState();

  window.KishanSathi.Store = {
    // Helpers
    escapeHtml: escapeHtml,
    round2: round2,
    formatNumber: formatNumber,
    formatNpr: formatNpr,
    formatKg: formatKg,
    formatDate: formatDate,
    formatShortDate: formatShortDate,
    formatDateTime: formatDateTime,
    // State lifecycle
    loadState: loadState,
    saveState: saveState,
    getState: getState,
    getStorageError: getStorageError,
    resetDemo: resetDemo,
    recoverCorruptedStorage: recoverCorruptedStorage,
    // Lookups
    getCropById: getCropById,
    getCropByKeypad: getCropByKeypad,
    getMarketById: getMarketById,
    getSupplyById: getSupplyById,
    getFarmerById: getFarmerById,
    getListingById: getListingById,
    // Auth / demo accounts
    getSession: getSession,
    getCurrentFarmer: getCurrentFarmer,
    signInFarmer: signInFarmer,
    signInAdmin: signInAdmin,
    signOut: signOut,
    registerFarmer: registerFarmer,
    setVerification: setVerification,
    // Marketplace & prices
    addListing: addListing,
    closeListing: closeListing,
    getPriceSeries: getPriceSeries,
    getLatestPrice: getLatestPrice,
    updateMarketPrice: updateMarketPrice,
    // Supplies & inquiries
    createOrder: createOrder,
    cancelOrder: cancelOrder,
    addInquiry: addInquiry,
    markNotificationsRead: markNotificationsRead
  };
})();
