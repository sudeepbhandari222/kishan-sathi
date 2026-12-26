/* ============================================================================
   Kishan Sathi (किसान साथी) — js/app.js
   Main UI controller coordinating SPA navigation, marketplace, price trends,
   supplies, farmer dashboard, simulated officer panel, and IVR bindings.
   All user-supplied values are escaped via Store.escapeHtml() to prevent XSS.
   ============================================================================ */

(function () {
  'use strict';

  var KS = window.KishanSathi;
  var DATA = KS.DATA;
  var Store = KS.Store;
  var Charts = KS.Charts;
  var IVR = KS.IVR;
  var esc = Store.escapeHtml;

  var VALID_VIEWS = ['home', 'marketplace', 'prices', 'supplies', 'ivr', 'auth', 'dashboard', 'admin'];

  var VIEW_TITLES = {
    home: 'Kishan Sathi (किसान साथी) — Accessible Agricultural Marketplace Prototype',
    marketplace: 'Marketplace — Kishan Sathi (किसान साथी)',
    prices: 'Market Prices — Kishan Sathi (किसान साथी)',
    supplies: 'Agricultural Supplies — Kishan Sathi (किसान साथी)',
    ivr: 'Phone Simulator (55555) — Kishan Sathi (किसान साथी)',
    auth: 'Sign In & Register — Kishan Sathi (किसान साथी)',
    dashboard: 'Farmer Dashboard — Kishan Sathi (किसान साथी)',
    admin: 'Officer Demo — Kishan Sathi (किसान साथी)'
  };

  // Compute site base path once (e.g. '/kishan-sathi/' on GitHub Pages, '/' on localhost)
  function computeBasePath() {
    var pathname = window.location.pathname || '/';
    // Strip trailing index.html or trailing slashes
    pathname = pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
    var parts = pathname.split('/').filter(Boolean);
    if (parts.length > 0 && VALID_VIEWS.indexOf(parts[parts.length - 1].toLowerCase()) !== -1) {
      parts.pop();
    }
    return parts.length > 0 ? '/' + parts.join('/') + '/' : '/';
  }

  // Only use History API path URLs on http/https (avoids SecurityError when opened directly via file://)
  var CAN_USE_HISTORY =
    (window.location.protocol === 'http:' || window.location.protocol === 'https:') &&
    !!(window.history && window.history.pushState);

  var BASE_PATH = CAN_USE_HISTORY ? computeBasePath() : './';

  function getViewUrl(view) {
    if (!CAN_USE_HISTORY) return './';
    if (!view || view === 'home') return BASE_PATH;
    return BASE_PATH + view;
  }

  function extractViewFromPath(pathname) {
    if (!CAN_USE_HISTORY) return 'home';
    var clean = String(pathname || '/').replace(/\/index\.html$/i, '');
    if (clean.indexOf(BASE_PATH) === 0) {
      clean = clean.slice(BASE_PATH.length);
    } else if (clean.indexOf(BASE_PATH.slice(0, -1)) === 0) {
      clean = clean.slice(BASE_PATH.length - 1);
    }
    var segment = clean.replace(/^\/+|\/+$/g, '').split('/')[0].toLowerCase();
    return VALID_VIEWS.indexOf(segment) !== -1 ? segment : 'home';
  }

  function normalizeNavLinks() {
    if (!CAN_USE_HISTORY) return;
    document.querySelectorAll('a[data-nav]').forEach(function (link) {
      link.setAttribute('href', getViewUrl(link.getAttribute('data-nav')));
    });
  }

  var uiState = {
    view: 'home',
    selectedMarketId: 'butwal',
    selectedCropId: 'potato',
    supplyCategory: 'all',
    listingFormOpen: false
  };

  // ---------- Toast Helper ----------
  function showToast(message, tone) {
    var container = document.getElementById('toast-container');
    if (!container) return;
    var el = document.createElement('div');
    el.className = 'toast' + (tone === 'error' ? ' toast-error' : '');
    el.textContent = message;
    container.appendChild(el);
    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3600);
  }

  // ---------- Status & Trend Badges ----------
  function verificationBadgeHtml(status) {
    if (status === 'verified') return '<span class="badge badge-verified">✓ Verified</span>';
    if (status === 'pending') return '<span class="badge badge-pending">◷ Pending Review</span>';
    if (status === 'rejected') return '<span class="badge badge-rejected">✕ Rejected</span>';
    return '<span class="badge badge-guest">Guest</span>';
  }

  function trendBadgeHtml(info) {
    var sign = info.diff > 0 ? '+' : '';
    if (info.trend === 'up') {
      return '<span class="badge badge-up">▲ Rising ' + sign + esc(Store.formatNumber(info.diff, 2)) + ' (' + sign + esc(info.pct) + '%)</span>';
    }
    if (info.trend === 'down') {
      return '<span class="badge badge-down">▼ Falling ' + esc(Store.formatNumber(info.diff, 2)) + ' (' + esc(info.pct) + '%)</span>';
    }
    return '<span class="badge badge-stable">— Stable (0%)</span>';
  }

  function sourceBadgeHtml(source) {
    if (source === 'ivr') {
      return '<span class="badge badge-ivr">☎ Phone IVR 55555</span>';
    }
    return '<span class="badge badge-web">Web</span>';
  }

  // ---------- Navigation / Routing (Clean History API URLs — no #) ----------
  function parseCurrentView() {
    // Consume any redirect saved by 404.html (GitHub Pages deep link / reload support)
    try {
      var saved = window.sessionStorage.getItem('ks_redirect');
      if (saved) {
        window.sessionStorage.removeItem('ks_redirect');
        var savedView = extractViewFromPath(saved.split('?')[0]);
        return { view: savedView, migrateUrl: true };
      }
    } catch (e) { /* ignore storage errors */ }

    // Gracefully upgrade legacy #view bookmarks to clean path URLs (only on http/https)
    var legacyHash = (window.location.hash || '').replace(/^#/, '').trim().toLowerCase();
    if (legacyHash && VALID_VIEWS.indexOf(legacyHash) !== -1) {
      return { view: legacyHash, migrateUrl: CAN_USE_HISTORY };
    }

    return { view: extractViewFromPath(window.location.pathname), migrateUrl: false };
  }

  function navigateTo(view, options) {
    var opts = options || {};
    if (VALID_VIEWS.indexOf(view) === -1) view = 'home';

    // Redirect dashboard to auth if no farmer is signed in
    if (view === 'dashboard' && !Store.getCurrentFarmer()) {
      view = 'auth';
    }

    uiState.view = view;
    var targetUrl = getViewUrl(view);

    if (!opts.skipHistory && CAN_USE_HISTORY) {
      try {
        var currentPath = window.location.pathname;
        if (opts.replace) {
          window.history.replaceState({ view: view }, '', targetUrl);
        } else if (currentPath !== targetUrl || window.location.hash) {
          window.history.pushState({ view: view }, '', targetUrl);
        }
      } catch (e) {
        // Ignore History API errors on restricted origins so navigation still works
      }
    }

    document.title = VIEW_TITLES[view] || VIEW_TITLES.home;

    document.querySelectorAll('.app-view').forEach(function (sec) {
      sec.hidden = sec.getAttribute('data-view') !== view;
    });

    document.querySelectorAll('.nav-link').forEach(function (link) {
      link.classList.toggle('active', link.getAttribute('data-nav') === view);
    });

    var officerBtn = document.getElementById('nav-admin-btn');
    if (officerBtn) officerBtn.classList.toggle('active', view === 'admin');

    // Close mobile menu after navigation
    var nav = document.getElementById('primary-nav');
    var toggle = document.getElementById('nav-toggle');
    if (nav && nav.classList.contains('is-open')) {
      nav.classList.remove('is-open');
      if (toggle) toggle.setAttribute('aria-expanded', 'false');
    }

    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function renderHeaderSession() {
    var session = Store.getSession();
    var pill = document.getElementById('nav-account-pill');
    var label = document.getElementById('nav-account-label');
    if (!pill || !label) return;

    pill.classList.remove('is-verified', 'is-pending', 'is-rejected', 'is-admin');

    if (session.role === 'admin') {
      pill.href = getViewUrl('admin');
      pill.setAttribute('data-nav', 'admin');
      pill.classList.add('is-admin');
      label.textContent = 'Officer Mode';
    } else if (session.role === 'farmer') {
      var farmer = Store.getCurrentFarmer();
      if (farmer) {
        pill.href = getViewUrl('dashboard');
        pill.setAttribute('data-nav', 'dashboard');
        pill.classList.add('is-' + farmer.status);
        label.textContent = farmer.id + ' • ' + farmer.name.split(' ')[0];
      } else {
        pill.href = getViewUrl('auth');
        pill.setAttribute('data-nav', 'auth');
        label.textContent = 'Sign In';
      }
    } else {
      pill.href = getViewUrl('auth');
      pill.setAttribute('data-nav', 'auth');
      label.textContent = 'Sign In';
    }
  }

  function renderStorageBanner() {
    var banner = document.getElementById('storage-banner');
    var text = document.getElementById('storage-banner-text');
    var err = Store.getStorageError();
    if (!banner || !text) return;
    if (err) {
      text.textContent = err;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  // ---------- Listing Card Component ----------
  function renderListingCard(listing, showInquiryBtn) {
    var crop = Store.getCropById(listing.cropId) || { nameEn: listing.cropId, nameNe: '', image: 'assets/images/crop-potato.jpg' };
    var farmer = Store.getFarmerById(listing.farmerId);
    var total = Store.round2(listing.quantityKg * listing.pricePerKgNpr);
    var sellerName = farmer ? farmer.name : 'Unknown Farmer';
    var sellerStatus = farmer ? farmer.status : 'pending';

    var catLabel = '';
    if (crop.category && Array.isArray(DATA.CROP_CATEGORIES)) {
      var catObj = DATA.CROP_CATEGORIES.find(function (c) { return c.id === crop.category; });
      if (catObj) catLabel = catObj.name;
    }

    return (
      '<article class="item-card">' +
        '<div class="item-card-media">' +
          '<img src="' + esc(crop.image) + '" alt="' + esc(crop.nameEn) + ' produce photo" loading="lazy">' +
          '<div class="media-badges">' +
            verificationBadgeHtml(sellerStatus) +
            sourceBadgeHtml(listing.source) +
          '</div>' +
        '</div>' +
        '<div class="item-card-body">' +
          '<div class="item-title-row">' +
            '<h3 class="item-title">' + esc(crop.nameEn) + '</h3>' +
            '<span class="item-ne">' + esc(crop.nameNe) + '</span>' +
          '</div>' +
          (catLabel ? '<span class="badge badge-outline-green" style="align-self:flex-start;">' + esc(catLabel) + '</span>' : '') +
          '<div class="item-price-line">' +
            '<span class="item-price-big">' + esc(Store.formatNpr(listing.pricePerKgNpr)) + ' <small>/kg</small></span>' +
            '<span class="item-qty">' + esc(Store.formatKg(listing.quantityKg)) + '</span>' +
          '</div>' +
          '<div class="item-meta">' +
            '<span><strong>Seller:</strong> ' + esc(sellerName) + ' (' + esc(listing.farmerId) + ')</span>' +
            '<span><strong>Location:</strong> ' + esc(listing.locality) + '</span>' +
            '<span><strong>Listed:</strong> ' + esc(Store.formatDateTime(listing.createdAt)) + '</span>' +
          '</div>' +
          (listing.note ? '<p class="item-note">' + esc(listing.note) + '</p>' : '<p class="item-note"></p>') +
          '<div class="item-footer item-footer-split">' +
            '<span class="item-total-pill">' + esc(Store.formatNpr(total)) + '</span>' +
            (showInquiryBtn
              ? '<button type="button" class="btn btn-sm btn-primary btn-pill-cta" data-inquiry-id="' + esc(listing.id) + '">Inquire</button>'
              : '<a href="' + esc(getViewUrl('marketplace')) + '" class="btn btn-sm btn-primary btn-pill-cta" data-nav="marketplace">Details</a>') +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  // ---------- HOME VIEW ----------
  function renderHome() {
    var featEl = document.getElementById('home-featured-listings');
    if (featEl) {
      var active = Store.getState().listings
        .filter(function (l) { return l.status === 'active'; })
        .slice()
        .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); })
        .slice(0, 3);

      var dealCard =
        '<article class="deal-highlight-card">' +
          '<h2 class="deal-title">Deal of the Day</h2>' +
          '<div class="deal-media">' +
            '<img src="assets/images/crop-tomato.jpg" alt="Fresh local harvest produce" loading="lazy">' +
          '</div>' +
          '<p class="deal-eyebrow">Fresh Harvest Today</p>' +
          '<p class="deal-copy">Live records straight from this browser — publish via Web or Phone IVR <strong>55555</strong> and see fresh listings appear here immediately.</p>' +
          '<a href="' + esc(getViewUrl('marketplace')) + '" class="btn btn-sm btn-deal-cta" data-nav="marketplace">Browse All Listings →</a>' +
        '</article>';

      if (active.length === 0) {
        featEl.innerHTML = dealCard +
          '<div class="empty-state" style="grid-column: span 3;"><h3>No active listings yet</h3><p>Publish a listing via Web or Phone IVR 55555.</p></div>';
      } else {
        featEl.innerHTML = dealCard + active.map(function (l) { return renderListingCard(l, true); }).join('');
      }
    }

    var snapEl = document.getElementById('home-price-snapshot');
    if (snapEl) {
      var featuredCrops = ['potato', 'tomato', 'onion', 'cauliflower'];
      snapEl.innerHTML = featuredCrops.map(function (cropId) {
        var info = Store.getLatestPrice('butwal', cropId);
        return (
          '<button type="button" class="rate-card" data-jump-crop="' + esc(cropId) + '">' +
            '<div class="rate-card-media">' +
              '<img src="' + esc(info.crop.image) + '" alt="' + esc(info.crop.nameEn) + '" loading="lazy">' +
            '</div>' +
            '<div class="rate-card-name">' + esc(info.crop.nameEn) + '</div>' +
            '<div class="rate-card-ne">' + esc(info.crop.nameNe) + '</div>' +
            '<div class="rate-card-price">' + esc(Store.formatNpr(info.latestPrice)) + ' <small>/ kg</small></div>' +
            '<div class="rate-card-trend">' + trendBadgeHtml(info) + '</div>' +
            '<span class="rate-card-btn">View Chart</span>' +
          '</button>'
        );
      }).join('');
    }
  }

  // ---------- MARKETPLACE VIEW ----------
  function populateMarketplaceSelects() {
    var catSelect = document.getElementById('filter-category');
    var cropSelect = document.getElementById('filter-crop');
    var listCrop = document.getElementById('list-crop');
    var locSelect = document.getElementById('filter-locality');
    var listLoc = document.getElementById('list-locality');

    if (catSelect && catSelect.options.length === 0) {
      catSelect.innerHTML = '<option value="all">All Categories</option>' +
        (DATA.CROP_CATEGORIES || []).map(function (cat) {
          return '<option value="' + esc(cat.id) + '">' + esc(cat.name) + ' (' + esc(cat.nameNe) + ')</option>';
        }).join('');
    }
    if (cropSelect && cropSelect.options.length === 0) {
      cropSelect.innerHTML = '<option value="all">All Crops</option>' +
        DATA.CROPS.map(function (c) {
          return '<option value="' + esc(c.id) + '">' + esc(c.nameEn) + ' (' + esc(c.nameNe) + ')</option>';
        }).join('');
    }
    if (listCrop && listCrop.options.length === 0) {
      listCrop.innerHTML = DATA.CROPS.map(function (c) {
        return '<option value="' + esc(c.id) + '">' + esc(c.nameEn) + ' — ' + esc(c.nameNe) + '</option>';
      }).join('');
    }
    if (locSelect && locSelect.options.length === 0) {
      locSelect.innerHTML = '<option value="all">All Localities</option>' +
        DATA.LOCALITIES.map(function (loc) {
          return '<option value="' + esc(loc) + '">' + esc(loc) + '</option>';
        }).join('');
    }
    if (listLoc && listLoc.options.length === 0) {
      listLoc.innerHTML = DATA.LOCALITIES.map(function (loc) {
        return '<option value="' + esc(loc) + '">' + esc(loc) + '</option>';
      }).join('');
    }
  }

  function renderListingFormGate() {
    var panel = document.getElementById('listing-form-panel');
    var gate = document.getElementById('listing-gate-message');
    var form = document.getElementById('listing-form');
    if (!panel || !gate || !form) return;

    panel.hidden = !uiState.listingFormOpen;
    if (!uiState.listingFormOpen) return;

    var farmer = Store.getCurrentFarmer();
    if (!farmer) {
      form.hidden = true;
      gate.innerHTML =
        '<div class="notice-bar" style="margin-bottom:0;">' +
          '<strong>Sign in required:</strong> Sign in with a verified demo farmer account (such as <code>KS-0001</code>) to publish a produce listing. ' +
          '<a href="' + esc(getViewUrl('auth')) + '" data-nav="auth"><strong>Go to Sign In →</strong></a>' +
        '</div>';
      return;
    }

    if (farmer.status !== 'verified') {
      form.hidden = true;
      gate.innerHTML =
        '<div class="notice-bar" style="margin-bottom:0;">' +
          '<strong>Verification required:</strong> Account <code>' + esc(farmer.id) + '</code> is currently ' +
          verificationBadgeHtml(farmer.status) + '. ' +
          'Pending or rejected accounts can browse market prices, but cannot publish listings on Web or IVR. ' +
          '<button type="button" class="text-link btn-as-link" data-nav-action="admin">Open Demo Officer Panel to review →</button>' +
        '</div>';
      return;
    }

    gate.innerHTML = '<p class="muted-text small-note" style="margin-bottom:14px;">Publishing as <strong>' + esc(farmer.name) + '</strong> (<code>' + esc(farmer.id) + '</code>) ' + verificationBadgeHtml(farmer.status) + '</p>';
    form.hidden = false;
    var locInput = document.getElementById('list-locality');
    if (locInput && farmer.locality && !locInput.dataset.touched) {
      locInput.value = farmer.locality;
    }
    updateListingPreviewTotal();
  }

  function updateListingPreviewTotal() {
    var qty = Number((document.getElementById('list-qty') || {}).value);
    var price = Number((document.getElementById('list-price') || {}).value);
    var preview = document.getElementById('list-total-preview');
    if (!preview) return;
    if (Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price > 0) {
      preview.textContent = Store.formatNpr(Store.round2(qty * price));
    } else {
      preview.textContent = 'NPR 0';
    }
  }

  function renderMarketplace() {
    populateMarketplaceSelects();
    renderListingFormGate();

    var search = ((document.getElementById('filter-search') || {}).value || '').trim().toLowerCase();
    var catFilter = (document.getElementById('filter-category') || {}).value || 'all';
    var cropFilter = (document.getElementById('filter-crop') || {}).value || 'all';
    var locFilter = (document.getElementById('filter-locality') || {}).value || 'all';
    var srcFilter = (document.getElementById('filter-source') || {}).value || 'all';
    var sortBy = (document.getElementById('filter-sort') || {}).value || 'recent';
    var verifiedOnly = !!((document.getElementById('filter-verified') || {}).checked);

    var filtered = Store.getState().listings.filter(function (l) {
      if (l.status !== 'active') return false;
      var cropObj = Store.getCropById(l.cropId);
      if (catFilter !== 'all' && (!cropObj || cropObj.category !== catFilter)) return false;
      if (cropFilter !== 'all' && l.cropId !== cropFilter) return false;
      if (locFilter !== 'all' && l.locality !== locFilter) return false;
      if (srcFilter !== 'all' && l.source !== srcFilter) return false;
      var farmer = Store.getFarmerById(l.farmerId);
      if (verifiedOnly && (!farmer || farmer.status !== 'verified')) return false;

      if (search) {
        var crop = Store.getCropById(l.cropId);
        var haystack = [
          crop ? crop.nameEn : '',
          crop ? crop.nameNe : '',
          farmer ? farmer.name : '',
          l.farmerId,
          l.locality,
          l.note || '',
          l.source
        ].join(' ').toLowerCase();
        if (haystack.indexOf(search) === -1) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (sortBy === 'price-asc') return a.pricePerKgNpr - b.pricePerKgNpr;
      if (sortBy === 'price-desc') return b.pricePerKgNpr - a.pricePerKgNpr;
      if (sortBy === 'qty-desc') return b.quantityKg - a.quantityKg;
      return b.createdAt.localeCompare(a.createdAt);
    });

    var countEl = document.getElementById('marketplace-count');
    if (countEl) {
      countEl.textContent = 'Showing ' + filtered.length + ' active ' + (filtered.length === 1 ? 'listing' : 'listings');
    }

    var grid = document.getElementById('marketplace-grid');
    if (!grid) return;

    if (filtered.length === 0) {
      grid.innerHTML =
        '<div class="empty-state">' +
          '<h3>No matching listings found</h3>' +
          '<p>Try clearing your search or resetting the filters to view all active produce.</p>' +
          '<button type="button" class="btn btn-outline btn-sm" id="btn-empty-reset">Reset Filters</button>' +
        '</div>';
      var emptyReset = document.getElementById('btn-empty-reset');
      if (emptyReset) emptyReset.addEventListener('click', resetMarketplaceFilters);
      return;
    }

    grid.innerHTML = filtered.map(function (l) { return renderListingCard(l, true); }).join('');
  }

  function resetMarketplaceFilters() {
    var searchEl = document.getElementById('filter-search');
    if (searchEl) searchEl.value = '';
    ['filter-category', 'filter-crop', 'filter-locality', 'filter-source'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = 'all';
    });
    var sortEl = document.getElementById('filter-sort');
    if (sortEl) sortEl.value = 'recent';
    var verEl = document.getElementById('filter-verified');
    if (verEl) verEl.checked = false;
    renderMarketplace();
  }

  // ---------- MARKET PRICES VIEW ----------
  function renderPrices() {
    var tabBar = document.getElementById('market-tabs');
    if (tabBar) {
      tabBar.innerHTML = DATA.MARKETS.map(function (m) {
        var active = m.id === uiState.selectedMarketId;
        return '<button type="button" role="tab" aria-selected="' + active + '" class="tab-btn' + (active ? ' active' : '') + '" data-market-id="' + esc(m.id) + '">' + esc(m.name) + ' <small>(' + esc(m.nameNe) + ')</small></button>';
      }).join('');
    }

    var cardsGrid = document.getElementById('price-cards-grid');
    if (cardsGrid) {
      cardsGrid.innerHTML = DATA.CROPS.map(function (c) {
        var info = Store.getPriceSeries(uiState.selectedMarketId, c.id);
        var selected = c.id === uiState.selectedCropId;
        return (
          '<button type="button" class="price-card' + (selected ? ' selected' : '') + '" data-price-crop="' + esc(c.id) + '">' +
            '<img class="price-card-thumb" src="' + esc(c.image) + '" alt="' + esc(c.nameEn) + '">' +
            '<div class="price-card-body">' +
              '<div class="price-card-name">' + esc(c.nameEn) + ' <span class="price-card-ne">' + esc(c.nameNe) + '</span></div>' +
              '<div class="price-card-rate">' + esc(Store.formatNpr(info.latestPrice)) + ' <small>/ kg</small></div>' +
              trendBadgeHtml(info) +
            '</div>' +
          '</button>'
        );
      }).join('');
    }

    var series = Store.getPriceSeries(uiState.selectedMarketId, uiState.selectedCropId);
    var chartTitle = document.getElementById('chart-title');
    var chartSubtitle = document.getElementById('chart-subtitle');
    var chartBadge = document.getElementById('chart-trend-badge');
    if (chartTitle) {
      chartTitle.textContent = series.crop.nameEn + ' (' + series.crop.nameNe + ') — ' + series.market.label;
    }
    if (chartSubtitle) {
      chartSubtitle.textContent = 'Latest: ' + Store.formatNpr(series.latestPrice) + '/kg on ' + Store.formatDate(series.latestDate) + ' • Source: ' + series.source;
    }
    if (chartBadge) {
      chartBadge.outerHTML = '<span id="chart-trend-badge">' + trendBadgeHtml(series) + '</span>';
    }

    var canvas = document.getElementById('price-chart-canvas');
    if (canvas && uiState.view === 'prices') {
      Charts.renderPriceChart(canvas, series);
    }

    var tbody = document.getElementById('price-history-tbody');
    if (tbody) {
      tbody.innerHTML = series.history.map(function (pt, idx) {
        var changeCell = '—';
        if (idx > 0) {
          var prev = series.history[idx - 1].priceNprPerKg;
          var diff = Store.round2(pt.priceNprPerKg - prev);
          if (diff > 0) changeCell = '<span style="color:var(--green-primary);font-weight:700;">▲ +' + esc(Store.formatNumber(diff, 2)) + '</span>';
          else if (diff < 0) changeCell = '<span style="color:var(--danger-red);font-weight:700;">▼ ' + esc(Store.formatNumber(diff, 2)) + '</span>';
          else changeCell = '<span class="muted-text">— 0</span>';
        }
        return (
          '<tr>' +
            '<td>' + esc(Store.formatShortDate(pt.date)) + '</td>' +
            '<td><strong>' + esc(Store.formatNpr(pt.priceNprPerKg)) + '</strong></td>' +
            '<td>' + changeCell + '</td>' +
          '</tr>'
        );
      }).join('');
    }
  }

  // ---------- SUPPLIES VIEW (P1) ----------
  function renderSupplies() {
    var farmer = Store.getCurrentFarmer();
    var gate = document.getElementById('supply-gate-notice');
    if (gate) {
      if (!farmer) {
        gate.innerHTML = '<div class="notice-bar">Sign in with a verified demo farmer (e.g. <code>KS-0001</code>) to submit a simulated supply request. <a href="' + esc(getViewUrl('auth')) + '" data-nav="auth"><strong>Sign In →</strong></a></div>';
      } else if (farmer.status !== 'verified') {
        gate.innerHTML = '<div class="notice-bar">Account <code>' + esc(farmer.id) + '</code> is ' + verificationBadgeHtml(farmer.status) + '. Supply requests require simulated verification in the <button type="button" class="text-link btn-as-link" data-nav-action="admin">Demo Officer Panel</button>.</div>';
      } else {
        gate.innerHTML = '';
      }
    }

    document.querySelectorAll('#supply-category-tabs .tab-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-supply-cat') === uiState.supplyCategory);
    });

    var grid = document.getElementById('supplies-grid');
    if (grid) {
      var items = Store.getState().supplies.filter(function (s) {
        return uiState.supplyCategory === 'all' || s.category === uiState.supplyCategory;
      });
      grid.innerHTML = items.map(function (s) {
        var canOrder = farmer && farmer.status === 'verified';
        return (
          '<article class="item-card">' +
            '<div class="item-card-media">' +
              '<img src="' + esc(s.image) + '" alt="' + esc(s.name) + '" loading="lazy">' +
              '<div class="media-badges">' +
                '<span class="badge badge-outline-green">' + (s.category === 'fertilizer' ? 'Fertilizer' : s.category === 'tools' ? 'Tools & Irrigation' : 'Seeds') + '</span>' +
                '<span class="badge badge-web">Demo Item</span>' +
              '</div>' +
            '</div>' +
            '<div class="item-card-body">' +
              '<div class="item-title-row">' +
                '<h3 class="item-title">' + esc(s.name) + '</h3>' +
                '<span class="item-ne">' + esc(s.nameNe) + '</span>' +
              '</div>' +
              '<div class="item-price-line">' +
                '<span class="item-price-big">' + esc(Store.formatNpr(s.unitPriceNpr)) + '</span>' +
                '<span class="item-qty">' + esc(s.unit) + '</span>' +
              '</div>' +
              '<div class="item-meta"><span><strong>Supplier:</strong> ' + esc(s.supplierName) + '</span></div>' +
              '<p class="item-note">' + esc(s.note) + '</p>' +
              '<div class="item-footer">' +
                '<div class="supply-order-row">' +
                  '<input type="number" class="supply-qty-input" min="1" max="500" step="1" value="1" aria-label="Quantity for ' + esc(s.name) + '" id="sup-qty-' + esc(s.id) + '"' + (canOrder ? '' : ' disabled') + '>' +
                  '<button type="button" class="btn btn-sm btn-primary" style="flex:1;" data-order-supply="' + esc(s.id) + '"' + (canOrder ? '' : ' disabled') + '>Request (Demo)</button>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</article>'
        );
      }).join('');
    }

    var ordersEl = document.getElementById('supplies-orders-list');
    if (ordersEl) {
      var orders = Store.getState().orders;
      if (orders.length === 0) {
        ordersEl.innerHTML = '<p class="muted-text">No simulated supply requests yet.</p>';
      } else {
        ordersEl.innerHTML = '<div class="dash-list">' + orders.map(function (o) {
          var supply = Store.getSupplyById(o.supplyId);
          var owner = Store.getFarmerById(o.farmerId);
          var total = Store.round2(o.quantity * o.unitPriceNpr);
          return (
            '<div class="dash-row">' +
              '<div class="dash-row-main">' +
                '<strong>' + esc(o.quantity) + ' × ' + esc(supply ? supply.name : o.supplyId) + ' (' + esc(Store.formatNpr(total)) + ')</strong>' +
                '<span>Ref: ' + esc(o.id) + ' • ' + esc(owner ? owner.name + ' (' + owner.id + ')' : o.farmerId) + ' • ' + esc(Store.formatDateTime(o.createdAt)) + '</span>' +
              '</div>' +
              '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' +
                sourceBadgeHtml(o.source) +
                (o.status === 'requested'
                  ? '<span class="badge badge-blue">Requested</span>'
                  : '<span class="badge badge-guest">Cancelled</span>') +
              '</div>' +
            '</div>'
          );
        }).join('') + '</div>';
      }
    }
  }

  // ---------- IVR VIEW ----------
  function renderIvr(snapshot) {
    var snap = snapshot || IVR.getSnapshot();

    // Populate caller & market dropdowns
    var callerSel = document.getElementById('ivr-caller-select');
    if (callerSel) {
      var farmers = Store.getState().farmers;
      callerSel.innerHTML =
        '<option value="guest">Guest (Read-only Price Lookup)</option>' +
        farmers.map(function (f) {
          return '<option value="' + esc(f.id) + '">' + esc(f.id) + ' — ' + esc(f.name) + ' (' + esc(f.status.toUpperCase()) + ')</option>';
        }).join('');
      callerSel.value = snap.callerId;
    }

    var marketSel = document.getElementById('ivr-market-select');
    if (marketSel && marketSel.options.length === 0) {
      marketSel.innerHTML = DATA.MARKETS.map(function (m) {
        return '<option value="' + esc(m.id) + '">' + esc(m.name) + ' (' + esc(m.nameNe) + ')</option>';
      }).join('');
    }
    if (marketSel) marketSel.value = snap.marketId;

    var callerBadge = document.getElementById('ivr-caller-badge');
    if (callerBadge) {
      callerBadge.outerHTML = '<span id="ivr-caller-badge">' + (snap.caller ? verificationBadgeHtml(snap.caller.status) : verificationBadgeHtml('guest')) + '</span>';
    }

    // Classic feature-phone LCD elements (strictly relevant call/menu data only)
    var p = snap.prompt;
    var statusPill = document.getElementById('ivr-status-pill');
    if (statusPill) {
      statusPill.textContent = snap.isInCall ? (DATA.SHORT_CODE + '  ' + snap.callTimer) : 'KISHAN SATHI';
    }

    var titleEl = document.getElementById('ivr-screen-title');
    if (titleEl) {
      if (p.title) {
        titleEl.textContent = p.title;
        titleEl.hidden = false;
      } else {
        titleEl.textContent = '';
        titleEl.hidden = true;
      }
    }

    var primaryEl = document.getElementById('ivr-lcd-primary');
    if (primaryEl) {
      if (p.lcdPrimary) {
        primaryEl.textContent = p.lcdPrimary;
        primaryEl.hidden = false;
      } else {
        primaryEl.textContent = '';
        primaryEl.hidden = true;
      }
    }

    var subEl = document.getElementById('ivr-lcd-sub');
    if (subEl) {
      if (p.lcdSub) {
        subEl.textContent = p.lcdSub;
        subEl.hidden = false;
      } else {
        subEl.textContent = '';
        subEl.hidden = true;
      }
    }

    var screenLines = document.getElementById('ivr-screen-lines');
    if (screenLines) {
      var rows = p.lcdRows || p.screenLines || [];
      screenLines.classList.toggle('is-grid', p.lcdKind === 'grid');
      screenLines.innerHTML = rows.map(function (line) {
        return '<div class="fp-lcd-row">' + esc(line) + '</div>';
      }).join('');
    }

    var softLeft = document.getElementById('ivr-soft-left');
    var softRight = document.getElementById('ivr-soft-right');
    if (softLeft) softLeft.textContent = p.softLeft || 'Clear';
    if (softRight) softRight.textContent = p.softRight || 'Back';

    var feedbackEl = document.getElementById('ivr-screen-feedback');
    if (feedbackEl) {
      if (snap.feedbackMessage) {
        feedbackEl.hidden = false;
        feedbackEl.textContent = snap.feedbackMessage;
      } else {
        feedbackEl.hidden = true;
      }
    }

    // Transcript panel
    var trNe = document.getElementById('ivr-transcript-ne');
    var trEn = document.getElementById('ivr-transcript-en');
    var trHint = document.getElementById('ivr-transcript-hint');
    if (trNe) trNe.textContent = snap.prompt.textNe;
    if (trEn) trEn.textContent = snap.prompt.textEn;
    if (trHint) trHint.textContent = snap.prompt.hint;

    var postCta = document.getElementById('ivr-post-publish-cta');
    if (postCta) postCta.hidden = snap.state !== IVR.STATES.SELL_CONFIRMED;

    var audioStatus = document.getElementById('ivr-audio-status');
    if (audioStatus) audioStatus.textContent = 'Audio status: ' + snap.audioStatus;

    var togAudio = document.getElementById('ivr-toggle-audio');
    var togDtmf = document.getElementById('ivr-toggle-dtmf');
    var togTts = document.getElementById('ivr-toggle-tts');
    if (togAudio) togAudio.checked = snap.audioEnabled;
    if (togDtmf) togDtmf.checked = snap.dtmfEnabled;
    if (togTts) togTts.checked = snap.ttsEnabled;

    // Activity Log
    var logEl = document.getElementById('ivr-call-log');
    if (logEl) {
      if (snap.callLog.length === 0) {
        logEl.innerHTML = '<li class="muted-text">No call activity yet. Click Call or press Start Simulated Call (55555).</li>';
      } else {
        logEl.innerHTML = snap.callLog.map(function (entry) {
          return '<li><span class="log-time">' + esc(entry.time) + '</span><strong>' + esc(entry.actor) + ':</strong> ' + esc(entry.text) + '</li>';
        }).join('');
      }
    }
  }

  // ---------- AUTH VIEW ----------
  function renderAuth() {
    var listEl = document.getElementById('quick-profile-list');
    if (listEl) {
      var farmers = Store.getState().farmers.slice(0, 5);
      listEl.innerHTML = farmers.map(function (f) {
        return (
          '<button type="button" class="profile-chip" data-quick-farmer="' + esc(f.id) + '">' +
            '<div class="profile-chip-main">' +
              '<strong>' + esc(f.name) + ' (' + esc(f.id) + ')</strong>' +
              '<span>' + esc(f.demoPhone) + ' • ' + esc(f.locality) + '</span>' +
            '</div>' +
            verificationBadgeHtml(f.status) +
          '</button>'
        );
      }).join('');
    }

    var locSel = document.getElementById('reg-locality');
    if (locSel && locSel.options.length === 0) {
      locSel.innerHTML = DATA.LOCALITIES.map(function (loc) {
        return '<option value="' + esc(loc) + '">' + esc(loc) + '</option>';
      }).join('');
    }

    var cropList = document.getElementById('reg-crops-list');
    if (cropList && cropList.children.length === 0) {
      cropList.innerHTML = DATA.CROPS.map(function (c) {
        return (
          '<label class="checkbox-label">' +
            '<input type="checkbox" name="reg-crops" value="' + esc(c.id) + '">' +
            '<span>' + esc(c.nameEn) + ' (' + esc(c.nameNe) + ')</span>' +
          '</label>'
        );
      }).join('');
    }
  }

  // ---------- DASHBOARD VIEW ----------
  function renderDashboard() {
    var farmer = Store.getCurrentFarmer();
    if (!farmer) return;

    document.getElementById('dash-farmer-name').textContent = farmer.name;
    document.getElementById('dash-farmer-meta').textContent = farmer.id + ' • ' + farmer.demoPhone + ' • ' + farmer.locality;
    document.getElementById('dash-status-badge').outerHTML = '<span id="dash-status-badge">' + verificationBadgeHtml(farmer.status) + '</span>';

    var callout = document.getElementById('dash-status-callout');
    if (callout) {
      if (farmer.status === 'pending') {
        callout.innerHTML =
          '<div class="notice-bar"><strong>Verification Pending:</strong> You can browse prices and listings, but publishing produce or requesting supplies requires simulated approval. ' +
          '<button type="button" class="text-link btn-as-link" data-nav-action="admin">Open Demo Officer Panel to approve →</button></div>';
      } else if (farmer.status === 'rejected') {
        callout.innerHTML =
          '<div class="notice-bar" style="border-left-color:var(--danger-red);background:var(--danger-soft);"><strong>Account Rejected (Simulated):</strong> ' +
          esc(farmer.reviewReason || 'No reason provided.') + ' ' +
          '<button type="button" class="text-link btn-as-link" data-nav-action="admin">Review in Demo Officer Panel →</button></div>';
      } else {
        callout.innerHTML = '';
      }
    }

    var state = Store.getState();

    // My Listings
    var myListings = state.listings.filter(function (l) { return l.farmerId === farmer.id; });
    document.getElementById('dash-listings-count').textContent = myListings.length + ' total';
    var listEl = document.getElementById('dash-listings-body');
    if (myListings.length === 0) {
      listEl.innerHTML = '<p class="muted-text">No listings yet. Publish via Web or Phone IVR 55555.</p>';
    } else {
      listEl.innerHTML = '<div class="dash-list">' + myListings.map(function (l) {
        var crop = Store.getCropById(l.cropId);
        var total = Store.round2(l.quantityKg * l.pricePerKgNpr);
        return (
          '<div class="dash-row">' +
            '<div class="dash-row-main">' +
              '<strong>' + esc(crop ? crop.nameEn : l.cropId) + ' — ' + esc(Store.formatKg(l.quantityKg)) + ' @ ' + esc(Store.formatNpr(l.pricePerKgNpr)) + '/kg</strong>' +
              '<span>Est. ' + esc(Store.formatNpr(total)) + ' • ' + esc(l.locality) + ' • ' + esc(Store.formatDateTime(l.createdAt)) + '</span>' +
            '</div>' +
            '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">' +
              sourceBadgeHtml(l.source) +
              (l.status === 'active'
                ? '<button type="button" class="btn btn-sm btn-danger-outline" data-close-listing="' + esc(l.id) + '">Close</button>'
                : '<span class="badge badge-guest">Closed</span>') +
            '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }

    // My Orders
    var myOrders = state.orders.filter(function (o) { return o.farmerId === farmer.id; });
    document.getElementById('dash-orders-count').textContent = myOrders.length + ' total';
    var ordEl = document.getElementById('dash-orders-body');
    if (myOrders.length === 0) {
      ordEl.innerHTML = '<p class="muted-text">No simulated supply requests yet.</p>';
    } else {
      ordEl.innerHTML = '<div class="dash-list">' + myOrders.map(function (o) {
        var sup = Store.getSupplyById(o.supplyId);
        return (
          '<div class="dash-row">' +
            '<div class="dash-row-main">' +
              '<strong>' + esc(o.quantity) + ' × ' + esc(sup ? sup.name : o.supplyId) + '</strong>' +
              '<span>' + esc(Store.formatNpr(Store.round2(o.quantity * o.unitPriceNpr))) + ' • ' + esc(o.id) + '</span>' +
            '</div>' +
            '<div style="display:flex;gap:6px;align-items:center;">' +
              sourceBadgeHtml(o.source) +
              (o.status === 'requested'
                ? '<button type="button" class="btn btn-sm btn-danger-outline" data-cancel-order="' + esc(o.id) + '">Cancel</button>'
                : '<span class="badge badge-guest">Cancelled</span>') +
            '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }

    // Buyer Inquiries
    var myInq = state.inquiries.filter(function (inq) { return inq.farmerId === farmer.id; });
    document.getElementById('dash-inquiries-count').textContent = myInq.length + ' total';
    var inqEl = document.getElementById('dash-inquiries-body');
    if (myInq.length === 0) {
      inqEl.innerHTML = '<p class="muted-text">No simulated buyer inquiries yet.</p>';
    } else {
      inqEl.innerHTML = '<div class="dash-list">' + myInq.map(function (inq) {
        var listing = Store.getListingById(inq.listingId);
        var crop = listing ? Store.getCropById(listing.cropId) : null;
        return (
          '<div class="dash-row">' +
            '<div class="dash-row-main">' +
              '<strong>' + esc(inq.buyerName) + ' → ' + esc(crop ? crop.nameEn : 'Listing') + '</strong>' +
              '<span>' + esc(inq.message) + '</span>' +
              '<span>' + esc(Store.formatDateTime(inq.createdAt)) + '</span>' +
            '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }

    // Notifications / Demo SMS Inbox
    var myNotifs = state.notifications.filter(function (n) { return n.farmerId === farmer.id; });
    var ntfEl = document.getElementById('dash-notifications-body');
    if (myNotifs.length === 0) {
      ntfEl.innerHTML = '<p class="muted-text">No demo SMS alerts yet.</p>';
    } else {
      ntfEl.innerHTML = '<div class="dash-list">' + myNotifs.map(function (n) {
        return (
          '<div class="dash-row' + (n.read ? '' : ' is-unread') + '">' +
            '<div class="dash-row-main">' +
              '<strong>' + (n.read ? 'Read' : '● New') + ' • ' + esc(n.type.toUpperCase()) + '</strong>' +
              '<span>' + esc(n.message) + '</span>' +
              '<span>' + esc(Store.formatDateTime(n.createdAt)) + '</span>' +
            '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }
  }

  // ---------- ADMIN / SIMULATED OFFICER VIEW ----------
  function renderAdmin() {
    var state = Store.getState();
    var pending = state.farmers.filter(function (f) { return f.status === 'pending'; }).length;
    var verified = state.farmers.filter(function (f) { return f.status === 'verified'; }).length;
    var rejected = state.farmers.filter(function (f) { return f.status === 'rejected'; }).length;
    var activeListings = state.listings.filter(function (l) { return l.status === 'active'; }).length;
    var activeOrders = state.orders.filter(function (o) { return o.status === 'requested'; }).length;

    var kpiEl = document.getElementById('admin-kpi-grid');
    if (kpiEl) {
      kpiEl.innerHTML =
        '<div class="kpi-card kpi-pending"><span class="kpi-label">Pending</span><div class="kpi-value">' + pending + '</div></div>' +
        '<div class="kpi-card kpi-verified"><span class="kpi-label">Verified</span><div class="kpi-value">' + verified + '</div></div>' +
        '<div class="kpi-card kpi-rejected"><span class="kpi-label">Rejected</span><div class="kpi-value">' + rejected + '</div></div>' +
        '<div class="kpi-card"><span class="kpi-label">Active Listings</span><div class="kpi-value">' + activeListings + '</div></div>' +
        '<div class="kpi-card"><span class="kpi-label">Supply Requests</span><div class="kpi-value">' + activeOrders + '</div></div>';
    }

    var tbody = document.getElementById('admin-farmers-tbody');
    if (tbody) {
      tbody.innerHTML = state.farmers.map(function (f) {
        return (
          '<tr>' +
            '<td><strong>' + esc(f.name) + '</strong><br><small class="muted-text">' + esc(Store.formatDate(f.createdAt)) + '</small></td>' +
            '<td><code>' + esc(f.id) + '</code><br><small class="muted-text">' + esc(f.demoPhone) + '</small></td>' +
            '<td>' + esc(f.locality) + '</td>' +
            '<td>' + verificationBadgeHtml(f.status) + '</td>' +
            '<td style="max-width:200px;font-size:0.84rem;" class="muted-text">' + esc(f.reviewReason || '—') + '</td>' +
            '<td>' +
              '<div class="admin-action-group">' +
                '<input type="text" class="admin-reason-input" placeholder="Optional note/reason" id="adm-reason-' + esc(f.id) + '">' +
                '<div class="admin-btn-row">' +
                  '<button type="button" class="btn btn-sm btn-primary" data-verify-farmer="' + esc(f.id) + '" data-verify-status="verified">Approve</button>' +
                  '<button type="button" class="btn btn-sm btn-danger-outline" data-verify-farmer="' + esc(f.id) + '" data-verify-status="rejected">Reject</button>' +
                '</div>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');
    }

    var admMarket = document.getElementById('adm-market');
    var admCrop = document.getElementById('adm-crop');
    var admDate = document.getElementById('adm-date');
    if (admMarket && admMarket.options.length === 0) {
      admMarket.innerHTML = DATA.MARKETS.map(function (m) {
        return '<option value="' + esc(m.id) + '">' + esc(m.name) + '</option>';
      }).join('');
    }
    if (admCrop && admCrop.options.length === 0) {
      admCrop.innerHTML = DATA.CROPS.map(function (c) {
        return '<option value="' + esc(c.id) + '">' + esc(c.nameEn) + ' (' + esc(c.nameNe) + ')</option>';
      }).join('');
    }
    if (admDate && !admDate.value) {
      admDate.value = DATA.daysAgoIso(0);
    }
  }

  // ---------- Inquiry Modal ----------
  function openInquiryModal(listingId) {
    var listing = Store.getListingById(listingId);
    if (!listing) return;
    var crop = Store.getCropById(listing.cropId);
    var farmer = Store.getFarmerById(listing.farmerId);
    document.getElementById('inquiry-listing-id').value = listing.id;
    document.getElementById('inquiry-listing-summary').textContent =
      'Regarding: ' + (crop ? crop.nameEn : listing.cropId) + ' — ' + Store.formatKg(listing.quantityKg) +
      ' at ' + Store.formatNpr(listing.pricePerKgNpr) + '/kg by ' + (farmer ? farmer.name : listing.farmerId);
    document.getElementById('inquiry-error').hidden = true;
    document.getElementById('inquiry-modal').hidden = false;
    document.getElementById('inquiry-buyer-name').focus();
  }

  function closeInquiryModal() {
    document.getElementById('inquiry-modal').hidden = true;
    document.getElementById('inquiry-form').reset();
  }

  // ---------- Master Render ----------
  function renderCurrentView() {
    renderStorageBanner();
    renderHeaderSession();

    switch (uiState.view) {
      case 'home': renderHome(); break;
      case 'marketplace': renderMarketplace(); break;
      case 'prices': renderPrices(); break;
      case 'supplies': renderSupplies(); break;
      case 'ivr': renderIvr(); break;
      case 'auth': renderAuth(); break;
      case 'dashboard': renderDashboard(); break;
      case 'admin': renderAdmin(); break;
    }
  }

  // ---------- Global Event Wiring ----------
  function bindEvents() {
    // Delegated click handler for navigation & dynamic cards
    document.addEventListener('click', function (e) {
      var navEl = e.target.closest('[data-nav]');
      if (navEl) {
        e.preventDefault();
        navigateTo(navEl.getAttribute('data-nav'));
        return;
      }

      var filterCropEl = e.target.closest('[data-filter-crop]');
      if (filterCropEl) {
        e.preventDefault();
        var targetCrop = filterCropEl.getAttribute('data-filter-crop');
        populateMarketplaceSelects();
        var fc = document.getElementById('filter-crop');
        if (fc) fc.value = targetCrop;
        navigateTo('marketplace');
        return;
      }

      var navAction = e.target.closest('[data-nav-action]');
      if (navAction && navAction.getAttribute('data-nav-action') === 'admin') {
        e.preventDefault();
        Store.signInAdmin();
        navigateTo('admin');
        showToast('Entered Demo Officer mode (simulation only).');
        return;
      }

      var jumpCrop = e.target.closest('[data-jump-crop]');
      if (jumpCrop) {
        uiState.selectedMarketId = 'butwal';
        uiState.selectedCropId = jumpCrop.getAttribute('data-jump-crop');
        navigateTo('prices');
        return;
      }

      var mktBtn = e.target.closest('[data-market-id]');
      if (mktBtn) {
        uiState.selectedMarketId = mktBtn.getAttribute('data-market-id');
        renderPrices();
        return;
      }

      var priceCropBtn = e.target.closest('[data-price-crop]');
      if (priceCropBtn) {
        uiState.selectedCropId = priceCropBtn.getAttribute('data-price-crop');
        renderPrices();
        return;
      }

      var supTab = e.target.closest('[data-supply-cat]');
      if (supTab) {
        uiState.supplyCategory = supTab.getAttribute('data-supply-cat');
        renderSupplies();
        return;
      }

      var inqBtn = e.target.closest('[data-inquiry-id]');
      if (inqBtn) {
        openInquiryModal(inqBtn.getAttribute('data-inquiry-id'));
        return;
      }

      var orderBtn = e.target.closest('[data-order-supply]');
      if (orderBtn) {
        var supplyId = orderBtn.getAttribute('data-order-supply');
        var qtyInput = document.getElementById('sup-qty-' + supplyId);
        var farmer = Store.getCurrentFarmer();
        var res = Store.createOrder({
          farmerId: farmer ? farmer.id : null,
          supplyId: supplyId,
          quantity: qtyInput ? Number(qtyInput.value) : 1,
          source: 'web'
        });
        if (!res.ok) showToast(res.error, 'error');
        else showToast('Simulated request ' + res.order.id + ' saved (' + Store.formatNpr(res.totalNpr) + ').');
        return;
      }

      var quickFarmer = e.target.closest('[data-quick-farmer]');
      if (quickFarmer) {
        var fid = quickFarmer.getAttribute('data-quick-farmer');
        var sRes = Store.signInFarmer(fid);
        if (sRes.ok) {
          showToast('Signed in as ' + sRes.farmer.name + ' (' + sRes.farmer.status.toUpperCase() + ').');
          IVR.setCaller(sRes.farmer.id);
          navigateTo('dashboard');
        }
        return;
      }

      var closeListBtn = e.target.closest('[data-close-listing]');
      if (closeListBtn) {
        var f = Store.getCurrentFarmer();
        if (!f) return;
        if (window.confirm('Close this demo listing so it no longer appears as active?')) {
          var cRes = Store.closeListing(closeListBtn.getAttribute('data-close-listing'), f.id);
          if (cRes.ok) showToast('Listing closed.');
          else showToast(cRes.error, 'error');
        }
        return;
      }

      var cancelOrdBtn = e.target.closest('[data-cancel-order]');
      if (cancelOrdBtn) {
        var fo = Store.getCurrentFarmer();
        if (!fo) return;
        if (window.confirm('Cancel this simulated supply request?')) {
          var oRes = Store.cancelOrder(cancelOrdBtn.getAttribute('data-cancel-order'), fo.id);
          if (oRes.ok) showToast('Supply request cancelled.');
          else showToast(oRes.error, 'error');
        }
        return;
      }

      var verifyBtn = e.target.closest('[data-verify-farmer]');
      if (verifyBtn) {
        var targetId = verifyBtn.getAttribute('data-verify-farmer');
        var nextStatus = verifyBtn.getAttribute('data-verify-status');
        var reasonEl = document.getElementById('adm-reason-' + targetId);
        var reason = reasonEl ? reasonEl.value.trim() : '';
        var verb = nextStatus === 'verified' ? 'APPROVE' : 'REJECT';
        if (window.confirm(verb + ' demo account ' + targetId + '? This immediately updates Web & IVR permissions.')) {
          var vRes = Store.setVerification(targetId, nextStatus, reason);
          if (vRes.ok) showToast('Account ' + targetId + ' marked ' + nextStatus.toUpperCase() + ' (simulated).');
          else showToast(vRes.error, 'error');
        }
        return;
      }

      var kpBtn = e.target.closest('.kp-btn[data-key]');
      if (kpBtn) {
        var key = kpBtn.getAttribute('data-key');
        kpBtn.classList.add('is-pressed');
        window.setTimeout(function () { kpBtn.classList.remove('is-pressed'); }, 120);
        IVR.pressKey(key);
        return;
      }
    });

    // Mobile menu toggle
    var navToggle = document.getElementById('nav-toggle');
    var primaryNav = document.getElementById('primary-nav');
    if (navToggle && primaryNav) {
      navToggle.addEventListener('click', function () {
        var isOpen = primaryNav.classList.toggle('is-open');
        navToggle.setAttribute('aria-expanded', String(isOpen));
      });
    }

    // Storage recovery
    var recoverBtn = document.getElementById('btn-recover-storage');
    if (recoverBtn) {
      recoverBtn.addEventListener('click', function () {
        Store.recoverCorruptedStorage();
        showToast('Fresh demo data restored.');
      });
    }

    // Listing form controls
    document.getElementById('btn-toggle-listing-form').addEventListener('click', function () {
      uiState.listingFormOpen = !uiState.listingFormOpen;
      renderListingFormGate();
    });
    document.getElementById('btn-close-listing-form').addEventListener('click', function () {
      uiState.listingFormOpen = false;
      renderListingFormGate();
    });
    document.getElementById('btn-cancel-listing-form').addEventListener('click', function () {
      uiState.listingFormOpen = false;
      renderListingFormGate();
    });
    document.getElementById('list-qty').addEventListener('input', updateListingPreviewTotal);
    document.getElementById('list-price').addEventListener('input', updateListingPreviewTotal);
    document.getElementById('list-locality').addEventListener('change', function (e) {
      e.target.dataset.touched = '1';
    });

    document.getElementById('listing-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = document.getElementById('listing-form-error');
      errEl.hidden = true;
      var farmer = Store.getCurrentFarmer();
      var res = Store.addListing({
        farmerId: farmer ? farmer.id : null,
        cropId: document.getElementById('list-crop').value,
        quantityKg: document.getElementById('list-qty').value,
        pricePerKgNpr: document.getElementById('list-price').value,
        locality: document.getElementById('list-locality').value,
        note: document.getElementById('list-note').value,
        source: 'web'
      });
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.hidden = false;
        return;
      }
      e.target.reset();
      delete document.getElementById('list-locality').dataset.touched;
      uiState.listingFormOpen = false;
      showToast('Published! Est. value: ' + Store.formatNpr(res.totalNpr));
      renderMarketplace();
    });

    // Marketplace filters
    ['filter-search', 'filter-category', 'filter-crop', 'filter-locality', 'filter-source', 'filter-sort', 'filter-verified'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener(id === 'filter-search' ? 'input' : 'change', renderMarketplace);
      }
    });
    document.getElementById('btn-reset-filters').addEventListener('click', resetMarketplaceFilters);

    // IVR buttons & settings
    document.getElementById('btn-ivr-call').addEventListener('click', function () { IVR.startCall(); });
    document.getElementById('btn-ivr-quick-start').addEventListener('click', function () { IVR.startCall(); });
    document.getElementById('btn-ivr-hangup').addEventListener('click', function () { IVR.hangUp(); });
    document.getElementById('btn-ivr-clear').addEventListener('click', function () { IVR.handleClear(); });
    document.getElementById('btn-ivr-back').addEventListener('click', function () { IVR.handleBackspace(); });
    document.getElementById('btn-ivr-replay').addEventListener('click', function () { IVR.replayPrompt(); });
    document.getElementById('ivr-caller-select').addEventListener('change', function (e) { IVR.setCaller(e.target.value); });
    document.getElementById('ivr-market-select').addEventListener('change', function (e) { IVR.setMarket(e.target.value); });
    document.getElementById('ivr-toggle-audio').addEventListener('change', function () { IVR.toggleAudio(); });
    document.getElementById('ivr-toggle-dtmf').addEventListener('change', function () { IVR.toggleDtmf(); });
    document.getElementById('ivr-toggle-tts').addEventListener('change', function () { IVR.toggleTts(); });

    // Computer keyboard support for IVR keypad when Phone Simulator view is open
    document.addEventListener('keydown', function (e) {
      if (uiState.view !== 'ivr') return;
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;

      if (/^[0-9*#]$/.test(e.key)) {
        e.preventDefault();
        var btn = document.querySelector('.kp-btn[data-key="' + e.key + '"]');
        if (btn) {
          btn.classList.add('is-pressed');
          window.setTimeout(function () { btn.classList.remove('is-pressed'); }, 120);
        }
        IVR.pressKey(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        IVR.handleBackspace();
      } else if (e.key === 'Escape') {
        IVR.handleClear();
      }
    });

    // Sign In / Register
    document.getElementById('signin-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = document.getElementById('signin-error');
      errEl.hidden = true;
      var res = Store.signInFarmer(document.getElementById('signin-id').value);
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.hidden = false;
        return;
      }
      e.target.reset();
      IVR.setCaller(res.farmer.id);
      showToast('Signed in as ' + res.farmer.name + ' (' + res.farmer.id + ').');
      navigateTo('dashboard');
    });

    document.getElementById('btn-quick-admin').addEventListener('click', function () {
      Store.signInAdmin();
      showToast('Entered Demo Officer panel (simulation only).');
      navigateTo('admin');
    });

    document.getElementById('register-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = document.getElementById('register-error');
      errEl.hidden = true;
      var crops = Array.prototype.slice.call(document.querySelectorAll('input[name="reg-crops"]:checked'))
        .map(function (el) { return el.value; });
      var res = Store.registerFarmer({
        name: document.getElementById('reg-name').value,
        locality: document.getElementById('reg-locality').value,
        demoPhone: document.getElementById('reg-phone').value,
        crops: crops
      });
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.hidden = false;
        return;
      }
      e.target.reset();
      IVR.setCaller(res.farmer.id);
      showToast('Registered ' + res.farmer.id + ' as PENDING. Review in Officer Demo to approve.');
      navigateTo('dashboard');
    });

    // Dashboard controls
    document.getElementById('btn-dash-signout').addEventListener('click', function () {
      Store.signOut();
      showToast('Signed out to Guest mode.');
      navigateTo('home');
    });
    document.getElementById('btn-mark-read').addEventListener('click', function () {
      var f = Store.getCurrentFarmer();
      if (f) {
        Store.markNotificationsRead(f.id);
        showToast('Marked all notifications read.');
      }
    });

    // Admin controls
    document.getElementById('btn-admin-exit').addEventListener('click', function () {
      Store.signOut();
      showToast('Exited Demo Officer mode.');
      navigateTo('home');
    });

    document.getElementById('admin-price-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = document.getElementById('admin-price-error');
      errEl.hidden = true;
      var res = Store.updateMarketPrice({
        marketId: document.getElementById('adm-market').value,
        cropId: document.getElementById('adm-crop').value,
        priceNprPerKg: document.getElementById('adm-price').value,
        date: document.getElementById('adm-date').value
      });
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.hidden = false;
        return;
      }
      uiState.selectedMarketId = res.series.market.id;
      uiState.selectedCropId = res.series.crop.id;
      e.target.reset();
      document.getElementById('adm-date').value = DATA.daysAgoIso(0);
      showToast('Updated sample price for ' + res.series.crop.nameEn + ' in ' + res.series.market.label + '.');
    });

    document.getElementById('btn-reset-demo').addEventListener('click', function () {
      if (window.confirm('Reset ALL demo data (farmers, listings, prices, orders, inbox) back to default seed state?')) {
        Store.resetDemo();
        IVR.hangUp();
        IVR.setCaller('KS-0001');
        showToast('Demo data reset to fresh seed state.');
      }
    });

    // Inquiry modal
    document.getElementById('btn-close-inquiry').addEventListener('click', closeInquiryModal);
    document.getElementById('btn-cancel-inquiry').addEventListener('click', closeInquiryModal);
    document.getElementById('inquiry-modal').addEventListener('click', function (e) {
      if (e.target.id === 'inquiry-modal') closeInquiryModal();
    });
    document.getElementById('inquiry-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var errEl = document.getElementById('inquiry-error');
      errEl.hidden = true;
      var res = Store.addInquiry({
        listingId: document.getElementById('inquiry-listing-id').value,
        buyerName: document.getElementById('inquiry-buyer-name').value,
        message: document.getElementById('inquiry-message').value
      });
      if (!res.ok) {
        errEl.textContent = res.error;
        errEl.hidden = false;
        return;
      }
      closeInquiryModal();
      showToast('Demo inquiry saved to the seller\'s local notification inbox.');
    });

    // Keep skip link accessible without appending #main-content to the URL
    var skipLink = document.querySelector('.skip-link');
    if (skipLink) {
      skipLink.addEventListener('click', function (e) {
        e.preventDefault();
        var mainEl = document.getElementById('main-content');
        if (mainEl) {
          mainEl.focus();
          mainEl.scrollIntoView({ behavior: 'auto' });
        }
      });
    }

    // Browser Back / Forward navigation (clean History API on http/https)
    if (CAN_USE_HISTORY) {
      window.addEventListener('popstate', function () {
        var target = extractViewFromPath(window.location.pathname);
        if (target !== uiState.view) {
          navigateTo(target, { skipHistory: true });
        }
      });
    }

    // Responsive chart redraw
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      if (uiState.view !== 'prices') return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(renderPrices, 140);
    });

    // Shared store update listener (same-tab mutations + cross-tab storage sync!)
    window.addEventListener(DATA.UPDATE_EVENT, function () {
      renderCurrentView();
    });

    // IVR state listener
    IVR.subscribe(function (snap) {
      if (uiState.view === 'ivr') renderIvr(snap);
    });
  }

  // ---------- Boot ----------
  document.addEventListener('DOMContentLoaded', function () {
    normalizeNavLinks();
    bindEvents();
    var initial = parseCurrentView();
    if (initial.migrateUrl) {
      navigateTo(initial.view, { replace: true });
    } else {
      navigateTo(initial.view, { skipHistory: true });
    }
  });
})();
