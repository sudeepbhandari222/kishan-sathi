/* ============================================================================
   Kishan Sathi (किसान साथी) — js/data.js
   Immutable catalogs and fictional seed data for the frontend-only demo.
   No external APIs, real phone numbers, real IDs, or live market feeds.
   Edit this file to customize crops, markets, sample prices, or demo farmers.
   ============================================================================ */

(function () {
  'use strict';

  window.KishanSathi = window.KishanSathi || {};

  // Single namespaced localStorage key & custom same-tab event name
  var STORAGE_KEY = 'kishansathi-demo-v1';
  var UPDATE_EVENT = 'kishansathi:updated';
  var SHORT_CODE = '55555'; // Fictional IVR simulator short code — NOT operational
  // Flip to true after placing recorded MP3 files inside assets/audio/
  var HAS_AUDIO_CLIPS = false;

  // Helper to produce YYYY-MM-DD strings relative to today (local browser date)
  function daysAgoIso(daysAgo) {
    var d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - daysAgo);
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function daysAgoTimestamp(daysAgo, hours) {
    var d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(typeof hours === 'number' ? hours : 9, 15, 0, 0);
    return d.toISOString();
  }

  // Canonical crop catalog (keypad numbers 1–6 match array order everywhere)
  var CROPS = [
    {
      id: 'potato',
      keypad: '1',
      nameEn: 'Potato',
      nameNe: 'आलु',
      unit: 'kg',
      image: 'assets/images/crop-potato.jpg'
    },
    {
      id: 'tomato',
      keypad: '2',
      nameEn: 'Tomato',
      nameNe: 'गोलभेँडा',
      unit: 'kg',
      image: 'assets/images/crop-tomato.jpg'
    },
    {
      id: 'onion',
      keypad: '3',
      nameEn: 'Onion',
      nameNe: 'प्याज',
      unit: 'kg',
      image: 'assets/images/crop-onion.jpg'
    },
    {
      id: 'cabbage',
      keypad: '4',
      nameEn: 'Cabbage',
      nameNe: 'बन्दा',
      unit: 'kg',
      image: 'assets/images/crop-cabbage.jpg'
    },
    {
      id: 'cauliflower',
      keypad: '5',
      nameEn: 'Cauliflower',
      nameNe: 'काउली',
      unit: 'kg',
      image: 'assets/images/crop-cauliflower.jpg'
    },
    {
      id: 'rice',
      keypad: '6',
      nameEn: 'Rice (Paddy)',
      nameNe: 'धान',
      unit: 'kg',
      image: 'assets/images/crop-rice.jpg'
    }
  ];

  // Illustrative demo regional markets (NOT verified live government feeds)
  var MARKETS = [
    { id: 'butwal', name: 'Butwal Agro Market', label: 'Butwal (Demo)', nameNe: 'बुटवल' },
    { id: 'tilottama', name: 'Tilottama Local Mandi', label: 'Tilottama (Demo)', nameNe: 'तिलोत्तमा' },
    { id: 'kathmandu', name: 'Kathmandu Valley Hub', label: 'Kathmandu (Demo)', nameNe: 'काठमाडौं' }
  ];

  // Sample Nepali districts / municipalities for registration and filtering
  var LOCALITIES = [
    'Rupandehi — Butwal',
    'Rupandehi — Tilottama',
    'Kathmandu — Kirtipur',
    'Chitwan — Bharatpur',
    'Kaski — Pokhara',
    'Palpa — Tansen'
  ];

  // Seeded agricultural supply catalog (P1 feature — simulated requests only)
  var SUPPLIES = [
    {
      id: 'sup-urea',
      name: 'Urea Fertilizer',
      nameNe: 'युरिया मल',
      category: 'fertilizer',
      keypad: '1',
      supplierName: 'Lumbini Agro Cooperative (Demo)',
      unit: '50 kg bag',
      unitPriceNpr: 1250,
      image: 'assets/images/supply-fertilizer.jpg',
      note: 'Indicative demo catalog item. No dosage advice or live stock claim.'
    },
    {
      id: 'sup-dap',
      name: 'DAP Fertilizer',
      nameNe: 'डी.ए.पी. मल',
      category: 'fertilizer',
      keypad: '2',
      supplierName: 'Lumbini Agro Cooperative (Demo)',
      unit: '50 kg bag',
      unitPriceNpr: 2400,
      image: 'assets/images/supply-fertilizer.jpg',
      note: 'Indicative demo catalog item. Request only — no payment or delivery.'
    },
    {
      id: 'sup-compost',
      name: 'Organic Vermicompost',
      nameNe: 'गँड्यौला मल',
      category: 'fertilizer',
      keypad: '3',
      supplierName: 'Terai Green Compost (Demo)',
      unit: '25 kg bag',
      unitPriceNpr: 650,
      image: 'assets/images/supply-compost.jpg',
      note: 'Locally composted demo product for illustrative supply requests.'
    },
    {
      id: 'sup-seed-tomato',
      name: 'Local Tomato Seeds',
      nameNe: 'गोलभेँडा बीउ',
      category: 'seeds',
      keypad: '1',
      supplierName: 'Nepal Seed House (Demo)',
      unit: '100 g packet',
      unitPriceNpr: 320,
      image: 'assets/images/supply-seeds.jpg',
      note: 'Fictional demo seed packet listing for prototype exploration.'
    },
    {
      id: 'sup-seed-potato',
      name: 'Highland Seed Potatoes',
      nameNe: 'आलु बीउ',
      category: 'seeds',
      keypad: '2',
      supplierName: 'Palpa Agro Suppliers (Demo)',
      unit: '10 kg sack',
      unitPriceNpr: 780,
      image: 'assets/images/supply-seeds.jpg',
      note: 'Fictional demo seed potato sack for prototype exploration.'
    }
  ];

  // Helper to construct a 7-day sample price history array ending today
  function makePriceHistory(values) {
    var history = [];
    for (var i = 0; i < values.length; i++) {
      var daysBack = values.length - 1 - i;
      history.push({
        date: daysAgoIso(daysBack),
        priceNprPerKg: values[i]
      });
    }
    return history;
  }

  // Freshly generated seed state (used only on first run or explicit Reset Demo)
  function createSeedState() {
    var marketPrices = [
      // Butwal Agro Market (Demo)
      { marketId: 'butwal', cropId: 'potato', source: 'Fictional demo sample', history: makePriceHistory([42, 43, 42, 44, 43, 44, 45]) },
      { marketId: 'butwal', cropId: 'tomato', source: 'Fictional demo sample', history: makePriceHistory([72, 70, 69, 68, 67, 68, 65]) },
      { marketId: 'butwal', cropId: 'onion', source: 'Fictional demo sample', history: makePriceHistory([78, 79, 80, 80, 79, 80, 80]) },
      { marketId: 'butwal', cropId: 'cabbage', source: 'Fictional demo sample', history: makePriceHistory([30, 32, 31, 33, 34, 34, 36]) },
      { marketId: 'butwal', cropId: 'cauliflower', source: 'Fictional demo sample', history: makePriceHistory([58, 56, 55, 57, 55, 54, 52]) },
      { marketId: 'butwal', cropId: 'rice', source: 'Fictional demo sample', history: makePriceHistory([62, 62, 63, 62, 62, 62, 62]) },

      // Tilottama Local Mandi (Demo)
      { marketId: 'tilottama', cropId: 'potato', source: 'Fictional demo sample', history: makePriceHistory([40, 41, 42, 41, 43, 43, 44]) },
      { marketId: 'tilottama', cropId: 'tomato', source: 'Fictional demo sample', history: makePriceHistory([66, 67, 68, 68, 67, 69, 70]) },
      { marketId: 'tilottama', cropId: 'onion', source: 'Fictional demo sample', history: makePriceHistory([82, 81, 80, 79, 79, 78, 77]) },
      { marketId: 'tilottama', cropId: 'cabbage', source: 'Fictional demo sample', history: makePriceHistory([32, 32, 32, 33, 32, 32, 32]) },
      { marketId: 'tilottama', cropId: 'cauliflower', source: 'Fictional demo sample', history: makePriceHistory([50, 51, 52, 54, 53, 55, 56]) },
      { marketId: 'tilottama', cropId: 'rice', source: 'Fictional demo sample', history: makePriceHistory([60, 61, 61, 60, 61, 62, 61]) },

      // Kathmandu Valley Hub (Demo)
      { marketId: 'kathmandu', cropId: 'potato', source: 'Fictional demo sample', history: makePriceHistory([52, 53, 54, 54, 55, 54, 56]) },
      { marketId: 'kathmandu', cropId: 'tomato', source: 'Fictional demo sample', history: makePriceHistory([80, 79, 78, 76, 77, 76, 74]) },
      { marketId: 'kathmandu', cropId: 'onion', source: 'Fictional demo sample', history: makePriceHistory([86, 87, 88, 88, 89, 88, 90]) },
      { marketId: 'kathmandu', cropId: 'cabbage', source: 'Fictional demo sample', history: makePriceHistory([42, 41, 41, 40, 40, 40, 40]) },
      { marketId: 'kathmandu', cropId: 'cauliflower', source: 'Fictional demo sample', history: makePriceHistory([65, 66, 68, 67, 69, 68, 70]) },
      { marketId: 'kathmandu', cropId: 'rice', source: 'Fictional demo sample', history: makePriceHistory([70, 70, 71, 71, 72, 72, 73]) }
    ];

    return {
      schemaVersion: 1,
      farmers: [
        {
          id: 'KS-0001',
          name: 'Ram Bahadur Thapa',
          demoPhone: 'DEMO-9801',
          locality: 'Rupandehi — Butwal',
          district: 'Rupandehi',
          crops: ['potato', 'tomato', 'onion'],
          status: 'verified',
          reviewReason: 'Demo approval: Sample cooperative farmer verified.',
          createdAt: daysAgoTimestamp(12, 8)
        },
        {
          id: 'KS-0002',
          name: 'Sita Kumari Gurung',
          demoPhone: 'DEMO-9802',
          locality: 'Rupandehi — Tilottama',
          district: 'Rupandehi',
          crops: ['cabbage', 'cauliflower'],
          status: 'pending',
          reviewReason: '',
          createdAt: daysAgoTimestamp(2, 11)
        },
        {
          id: 'KS-0003',
          name: 'Hari Prasad Paudel',
          demoPhone: 'DEMO-9803',
          locality: 'Kathmandu — Kirtipur',
          district: 'Kathmandu',
          crops: ['rice', 'potato'],
          status: 'rejected',
          reviewReason: 'Demo review: Ward number missing from sample application.',
          createdAt: daysAgoTimestamp(5, 14)
        },
        {
          id: 'KS-0004',
          name: 'Kamala Devi Magar',
          demoPhone: 'DEMO-9804',
          locality: 'Chitwan — Bharatpur',
          district: 'Chitwan',
          crops: ['tomato', 'cauliflower', 'rice'],
          status: 'verified',
          reviewReason: 'Demo approval: Verified local smallholder profile.',
          createdAt: daysAgoTimestamp(9, 10)
        }
      ],
      listings: [
        {
          id: 'LST-1001',
          farmerId: 'KS-0001',
          cropId: 'potato',
          quantityKg: 25,
          pricePerKgNpr: 46,
          locality: 'Rupandehi — Butwal',
          note: 'Freshly dug hill potatoes, cleaned and sorted (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(1, 7)
        },
        {
          id: 'LST-1002',
          farmerId: 'KS-0004',
          cropId: 'tomato',
          quantityKg: 12.5,
          pricePerKgNpr: 64,
          locality: 'Chitwan — Bharatpur',
          note: 'Ripe local tomatoes harvested this morning (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(1, 9)
        },
        {
          id: 'LST-1003',
          farmerId: 'KS-0001',
          cropId: 'onion',
          quantityKg: 18,
          pricePerKgNpr: 79,
          locality: 'Rupandehi — Butwal',
          note: 'Sun-dried red onions ready for pickup (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(2, 10)
        },
        {
          id: 'LST-1004',
          farmerId: 'KS-0004',
          cropId: 'cauliflower',
          quantityKg: 9.5,
          pricePerKgNpr: 55,
          locality: 'Chitwan — Bharatpur',
          note: 'Crisp winter cauliflower heads (demo listing).',
          status: 'active',
          source: 'ivr',
          createdAt: daysAgoTimestamp(0, 8)
        },
        {
          id: 'LST-1005',
          farmerId: 'KS-0001',
          cropId: 'cabbage',
          quantityKg: 30,
          pricePerKgNpr: 34,
          locality: 'Rupandehi — Butwal',
          note: 'Medium green cabbage heads (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(3, 13)
        },
        {
          id: 'LST-1006',
          farmerId: 'KS-0004',
          cropId: 'rice',
          quantityKg: 40,
          pricePerKgNpr: 63,
          locality: 'Chitwan — Bharatpur',
          note: 'Aromatic local paddy rice in clean sacks (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(4, 15)
        },
        {
          id: 'LST-1007',
          farmerId: 'KS-0001',
          cropId: 'tomato',
          quantityKg: 2.5,
          pricePerKgNpr: 68,
          locality: 'Rupandehi — Butwal',
          note: 'Small smallholder basket of vine-ripe tomatoes (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(0, 6)
        }
      ],
      marketPrices: marketPrices,
      supplies: SUPPLIES.slice(),
      orders: [
        {
          id: 'ORD-3001',
          farmerId: 'KS-0001',
          supplyId: 'sup-compost',
          quantity: 2,
          unitPriceNpr: 650,
          source: 'web',
          status: 'requested',
          createdAt: daysAgoTimestamp(2, 11)
        }
      ],
      inquiries: [
        {
          id: 'INQ-4001',
          listingId: 'LST-1001',
          farmerId: 'KS-0001',
          buyerName: 'Bina Shrestha (Demo Buyer)',
          message: 'Interested in 10 kg of potatoes if available at the morning market stall.',
          createdAt: daysAgoTimestamp(0, 10)
        },
        {
          id: 'INQ-4002',
          listingId: 'LST-1003',
          farmerId: 'KS-0001',
          buyerName: 'Dipak Oli (Demo Buyer)',
          message: 'Can I pick up this onion lot tomorrow afternoon? Simulated inquiry only.',
          createdAt: daysAgoTimestamp(1, 16)
        }
      ],
      notifications: [
        {
          id: 'NTF-5001',
          farmerId: 'KS-0001',
          type: 'inquiry',
          message: 'Demo SMS: Bina Shrestha (Demo Buyer) sent an inquiry on your Potato (25 kg) listing.',
          read: false,
          createdAt: daysAgoTimestamp(0, 10)
        },
        {
          id: 'NTF-5002',
          farmerId: 'KS-0001',
          type: 'order',
          message: 'Demo SMS: Your supply request ORD-3001 (2 × Organic Vermicompost) is marked requested.',
          read: true,
          createdAt: daysAgoTimestamp(2, 11)
        }
      ],
      session: {
        role: 'guest',
        farmerId: null
      }
    };
  }

  window.KishanSathi.DATA = {
    STORAGE_KEY: STORAGE_KEY,
    UPDATE_EVENT: UPDATE_EVENT,
    SHORT_CODE: SHORT_CODE,
    HAS_AUDIO_CLIPS: HAS_AUDIO_CLIPS,
    CROPS: CROPS,
    MARKETS: MARKETS,
    LOCALITIES: LOCALITIES,
    SUPPLIES: SUPPLIES,
    daysAgoIso: daysAgoIso,
    createSeedState: createSeedState
  };
})();
