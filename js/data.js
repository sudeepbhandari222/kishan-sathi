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
  // True because 13 natural Nepali MP3 clips are bundled inside assets/audio/
  var HAS_AUDIO_CLIPS = true;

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

  // Produce categories for Marketplace filtering
  var CROP_CATEGORIES = [
    { id: 'vegetables', name: 'Vegetables', nameNe: 'तरकारी' },
    { id: 'greens', name: 'Leafy Greens', nameNe: 'सागपात' },
    { id: 'spices', name: 'Spices & Aromatics', nameNe: 'मसला' },
    { id: 'fruits', name: 'Fruits', nameNe: 'फलफूल' },
    { id: 'grains', name: 'Grains & Pulses', nameNe: 'अन्न तथा दाल' }
  ];

  // Canonical crop catalog (keypad numbers 1–8 match IVR order everywhere)
  var CROPS = [
    {
      id: 'potato',
      keypad: '1',
      category: 'vegetables',
      nameEn: 'Potato',
      nameNe: 'आलु',
      unit: 'kg',
      image: 'assets/images/crop-potato.jpg'
    },
    {
      id: 'tomato',
      keypad: '2',
      category: 'vegetables',
      nameEn: 'Tomato',
      nameNe: 'गोलभेँडा',
      unit: 'kg',
      image: 'assets/images/crop-tomato.jpg'
    },
    {
      id: 'onion',
      keypad: '3',
      category: 'vegetables',
      nameEn: 'Onion',
      nameNe: 'प्याज',
      unit: 'kg',
      image: 'assets/images/crop-onion.jpg'
    },
    {
      id: 'cabbage',
      keypad: '4',
      category: 'vegetables',
      nameEn: 'Cabbage',
      nameNe: 'बन्दा',
      unit: 'kg',
      image: 'assets/images/crop-cabbage.jpg'
    },
    {
      id: 'cauliflower',
      keypad: '5',
      category: 'vegetables',
      nameEn: 'Cauliflower',
      nameNe: 'काउली',
      unit: 'kg',
      image: 'assets/images/crop-cauliflower.jpg'
    },
    {
      id: 'rice',
      keypad: '6',
      category: 'grains',
      nameEn: 'Rice (Paddy)',
      nameNe: 'धान',
      unit: 'kg',
      image: 'assets/images/crop-rice.jpg'
    },
    {
      id: 'carrot',
      keypad: '7',
      category: 'vegetables',
      nameEn: 'Carrot',
      nameNe: 'गाजर',
      unit: 'kg',
      image: 'assets/images/crop-carrot.jpg'
    },
    {
      id: 'chili',
      keypad: '8',
      category: 'spices',
      nameEn: 'Green Chili',
      nameNe: 'हरियो खुर्सानी',
      unit: 'kg',
      image: 'assets/images/crop-chili.jpg'
    },
    {
      id: 'spinach',
      keypad: null,
      category: 'greens',
      nameEn: 'Rayo Saag',
      nameNe: 'रायोको साग',
      unit: 'kg',
      image: 'assets/images/crop-spinach.jpg'
    },
    {
      id: 'ginger',
      keypad: null,
      category: 'spices',
      nameEn: 'Fresh Ginger',
      nameNe: 'अदुवा',
      unit: 'kg',
      image: 'assets/images/crop-ginger.jpg'
    },
    {
      id: 'orange',
      keypad: null,
      category: 'fruits',
      nameEn: 'Sweet Mandarin',
      nameNe: 'सुन्तला',
      unit: 'kg',
      image: 'assets/images/crop-orange.jpg'
    },
    {
      id: 'lentils',
      keypad: null,
      category: 'grains',
      nameEn: 'Black Lentils',
      nameNe: 'मासको दाल',
      unit: 'kg',
      image: 'assets/images/crop-lentils.jpg'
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
      id: 'sup-potash',
      name: 'MOP Potash Fertilizer',
      nameNe: 'पोटास मल',
      category: 'fertilizer',
      keypad: '4',
      supplierName: 'Lumbini Agro Cooperative (Demo)',
      unit: '50 kg bag',
      unitPriceNpr: 1850,
      image: 'assets/images/supply-fertilizer.jpg',
      note: 'Indicative demo potassium fertilizer bag for prototype requests.'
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
    },
    {
      id: 'sup-seed-mustard',
      name: 'Rayo & Mustard Seed Pack',
      nameNe: 'रायो र तोरी बीउ',
      category: 'seeds',
      keypad: '3',
      supplierName: 'Nepal Seed House (Demo)',
      unit: '250 g packet',
      unitPriceNpr: 240,
      image: 'assets/images/supply-seeds.jpg',
      note: 'Leafy green seed pack demo entry for seasonal kitchen gardens.'
    },
    {
      id: 'sup-sprayer',
      name: 'Manual Knapsack Sprayer',
      nameNe: 'हाते स्प्रेयर',
      category: 'tools',
      keypad: '1',
      supplierName: 'Butwal Farm Tools Hub (Demo)',
      unit: '16 L unit',
      unitPriceNpr: 2200,
      image: 'assets/images/supply-sprayer.jpg',
      note: 'Illustrative farm equipment listing — demo request only, no shipping.'
    },
    {
      id: 'sup-drip-kit',
      name: 'Drip Irrigation Kit',
      nameNe: 'थोपा सिँचाइ किट',
      category: 'tools',
      keypad: '2',
      supplierName: 'Himal Water & Agro (Demo)',
      unit: '1 set (demo)',
      unitPriceNpr: 3500,
      image: 'assets/images/supply-irrigation.jpg',
      note: 'Water-saving smallholder tubing kit for illustrative demo requests.'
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
      // Butwal Agro Market (Demo) — 12 crops
      { marketId: 'butwal', cropId: 'potato', source: 'Fictional demo sample', history: makePriceHistory([42, 43, 42, 44, 43, 44, 45]) },
      { marketId: 'butwal', cropId: 'tomato', source: 'Fictional demo sample', history: makePriceHistory([72, 70, 69, 68, 67, 68, 65]) },
      { marketId: 'butwal', cropId: 'onion', source: 'Fictional demo sample', history: makePriceHistory([78, 79, 80, 80, 79, 80, 80]) },
      { marketId: 'butwal', cropId: 'cabbage', source: 'Fictional demo sample', history: makePriceHistory([30, 32, 31, 33, 34, 34, 36]) },
      { marketId: 'butwal', cropId: 'cauliflower', source: 'Fictional demo sample', history: makePriceHistory([58, 56, 55, 57, 55, 54, 52]) },
      { marketId: 'butwal', cropId: 'rice', source: 'Fictional demo sample', history: makePriceHistory([62, 62, 63, 62, 62, 62, 62]) },
      { marketId: 'butwal', cropId: 'carrot', source: 'Fictional demo sample', history: makePriceHistory([54, 55, 56, 55, 57, 58, 60]) },
      { marketId: 'butwal', cropId: 'chili', source: 'Fictional demo sample', history: makePriceHistory([110, 112, 115, 114, 118, 116, 120]) },
      { marketId: 'butwal', cropId: 'spinach', source: 'Fictional demo sample', history: makePriceHistory([48, 46, 45, 44, 45, 42, 40]) },
      { marketId: 'butwal', cropId: 'ginger', source: 'Fictional demo sample', history: makePriceHistory([165, 168, 170, 170, 172, 170, 175]) },
      { marketId: 'butwal', cropId: 'orange', source: 'Fictional demo sample', history: makePriceHistory([135, 132, 130, 130, 128, 130, 130]) },
      { marketId: 'butwal', cropId: 'lentils', source: 'Fictional demo sample', history: makePriceHistory([182, 184, 184, 185, 185, 186, 188]) },

      // Tilottama Local Mandi (Demo) — 12 crops
      { marketId: 'tilottama', cropId: 'potato', source: 'Fictional demo sample', history: makePriceHistory([40, 41, 42, 41, 43, 43, 44]) },
      { marketId: 'tilottama', cropId: 'tomato', source: 'Fictional demo sample', history: makePriceHistory([66, 67, 68, 68, 67, 69, 70]) },
      { marketId: 'tilottama', cropId: 'onion', source: 'Fictional demo sample', history: makePriceHistory([82, 81, 80, 79, 79, 78, 77]) },
      { marketId: 'tilottama', cropId: 'cabbage', source: 'Fictional demo sample', history: makePriceHistory([32, 32, 32, 33, 32, 32, 32]) },
      { marketId: 'tilottama', cropId: 'cauliflower', source: 'Fictional demo sample', history: makePriceHistory([50, 51, 52, 54, 53, 55, 56]) },
      { marketId: 'tilottama', cropId: 'rice', source: 'Fictional demo sample', history: makePriceHistory([60, 61, 61, 60, 61, 62, 61]) },
      { marketId: 'tilottama', cropId: 'carrot', source: 'Fictional demo sample', history: makePriceHistory([50, 52, 52, 53, 54, 54, 55]) },
      { marketId: 'tilottama', cropId: 'chili', source: 'Fictional demo sample', history: makePriceHistory([105, 108, 106, 109, 110, 112, 110]) },
      { marketId: 'tilottama', cropId: 'spinach', source: 'Fictional demo sample', history: makePriceHistory([44, 42, 42, 40, 42, 41, 42]) },
      { marketId: 'tilottama', cropId: 'ginger', source: 'Fictional demo sample', history: makePriceHistory([160, 162, 160, 164, 165, 166, 168]) },
      { marketId: 'tilottama', cropId: 'orange', source: 'Fictional demo sample', history: makePriceHistory([125, 128, 130, 129, 132, 134, 135]) },
      { marketId: 'tilottama', cropId: 'lentils', source: 'Fictional demo sample', history: makePriceHistory([180, 180, 182, 182, 182, 181, 182]) },

      // Kathmandu Valley Hub (Demo) — 12 crops
      { marketId: 'kathmandu', cropId: 'potato', source: 'Fictional demo sample', history: makePriceHistory([52, 53, 54, 54, 55, 54, 56]) },
      { marketId: 'kathmandu', cropId: 'tomato', source: 'Fictional demo sample', history: makePriceHistory([80, 79, 78, 76, 77, 76, 74]) },
      { marketId: 'kathmandu', cropId: 'onion', source: 'Fictional demo sample', history: makePriceHistory([86, 87, 88, 88, 89, 88, 90]) },
      { marketId: 'kathmandu', cropId: 'cabbage', source: 'Fictional demo sample', history: makePriceHistory([42, 41, 41, 40, 40, 40, 40]) },
      { marketId: 'kathmandu', cropId: 'cauliflower', source: 'Fictional demo sample', history: makePriceHistory([65, 66, 68, 67, 69, 68, 70]) },
      { marketId: 'kathmandu', cropId: 'rice', source: 'Fictional demo sample', history: makePriceHistory([70, 70, 71, 71, 72, 72, 73]) },
      { marketId: 'kathmandu', cropId: 'carrot', source: 'Fictional demo sample', history: makePriceHistory([68, 70, 69, 71, 72, 72, 74]) },
      { marketId: 'kathmandu', cropId: 'chili', source: 'Fictional demo sample', history: makePriceHistory([130, 128, 126, 125, 127, 125, 124]) },
      { marketId: 'kathmandu', cropId: 'spinach', source: 'Fictional demo sample', history: makePriceHistory([55, 54, 56, 55, 58, 57, 60]) },
      { marketId: 'kathmandu', cropId: 'ginger', source: 'Fictional demo sample', history: makePriceHistory([185, 188, 190, 192, 190, 194, 195]) },
      { marketId: 'kathmandu', cropId: 'orange', source: 'Fictional demo sample', history: makePriceHistory([150, 148, 146, 145, 144, 145, 142]) },
      { marketId: 'kathmandu', cropId: 'lentils', source: 'Fictional demo sample', history: makePriceHistory([195, 196, 196, 198, 197, 198, 200]) }
    ];

    return {
      schemaVersion: 2,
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
        },
        {
          id: 'KS-0005',
          name: 'Bishnu Maya Pun',
          demoPhone: 'DEMO-9805',
          locality: 'Palpa — Tansen',
          district: 'Palpa',
          crops: ['ginger', 'orange', 'carrot'],
          status: 'verified',
          reviewReason: 'Demo approval: Verified highland spice & citrus grower.',
          createdAt: daysAgoTimestamp(7, 9)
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
        },
        {
          id: 'LST-1008',
          farmerId: 'KS-0005',
          cropId: 'carrot',
          quantityKg: 14,
          pricePerKgNpr: 58,
          locality: 'Palpa — Tansen',
          note: 'Sweet highland orange carrots washed with tops on (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(0, 9)
        },
        {
          id: 'LST-1009',
          farmerId: 'KS-0005',
          cropId: 'chili',
          quantityKg: 3.25,
          pricePerKgNpr: 118,
          locality: 'Palpa — Tansen',
          note: 'Freshly picked spicy green chilies (demo IVR fractional listing).',
          status: 'active',
          source: 'ivr',
          createdAt: daysAgoTimestamp(0, 7)
        },
        {
          id: 'LST-1010',
          farmerId: 'KS-0001',
          cropId: 'spinach',
          quantityKg: 6,
          pricePerKgNpr: 42,
          locality: 'Rupandehi — Butwal',
          note: 'Tender morning-cut rayo mustard greens in tied bundles (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(0, 5)
        },
        {
          id: 'LST-1011',
          farmerId: 'KS-0005',
          cropId: 'ginger',
          quantityKg: 8.5,
          pricePerKgNpr: 172,
          locality: 'Palpa — Tansen',
          note: 'Organic hillside ginger rhizomes, freshly dug (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(1, 14)
        },
        {
          id: 'LST-1012',
          farmerId: 'KS-0005',
          cropId: 'orange',
          quantityKg: 22,
          pricePerKgNpr: 132,
          locality: 'Palpa — Tansen',
          note: 'Juicy sweet Tansen mandarin oranges picked with leaves (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(1, 11)
        },
        {
          id: 'LST-1013',
          farmerId: 'KS-0004',
          cropId: 'lentils',
          quantityKg: 15,
          pricePerKgNpr: 186,
          locality: 'Chitwan — Bharatpur',
          note: 'Clean sun-dried black lentils (mas ko dal) ready to pack (demo listing).',
          status: 'active',
          source: 'web',
          createdAt: daysAgoTimestamp(2, 16)
        },
        {
          id: 'LST-1014',
          farmerId: 'KS-0005',
          cropId: 'carrot',
          quantityKg: 4.5,
          pricePerKgNpr: 56,
          locality: 'Palpa — Tansen',
          note: 'Small smallholder basket of crisp baby carrots (demo listing).',
          status: 'active',
          source: 'ivr',
          createdAt: daysAgoTimestamp(3, 8)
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
    CROP_CATEGORIES: CROP_CATEGORIES,
    CROPS: CROPS,
    MARKETS: MARKETS,
    LOCALITIES: LOCALITIES,
    SUPPLIES: SUPPLIES,
    daysAgoIso: daysAgoIso,
    createSeedState: createSeedState
  };
})();
