/* ============================================================================
   Kishan Sathi (किसान साथी) — js/ivr.js
   Explicit rule-based IVR (Interactive Voice Response) state machine for the
   fictional short code 55555.
   - Keypad clicks & keyboard input invoke the exact same logic (simulating DTMF).
   - Decimal input uses `*` and commits with `#` (e.g. `1*5#` -> 1.5 kg).
   - Reads prices and saves listings/orders directly into the shared Store.
   - No real phone calls, tel: URIs, telecom gateways, or live AI speech.
   ============================================================================ */

(function () {
  'use strict';

  window.KishanSathi = window.KishanSathi || {};
  var DATA = window.KishanSathi.DATA;
  var Store = window.KishanSathi.Store;

  // All explicit IVR conversation states
  var STATES = {
    IDLE: 'IDLE',
    MAIN_MENU: 'MAIN_MENU',
    PRICE_SELECT_CROP: 'PRICE_SELECT_CROP',
    PRICE_RESULT: 'PRICE_RESULT',
    SELL_SELECT_CROP: 'SELL_SELECT_CROP',
    SELL_UNVERIFIED: 'SELL_UNVERIFIED',
    SELL_ENTER_QTY: 'SELL_ENTER_QTY',
    SELL_ENTER_PRICE: 'SELL_ENTER_PRICE',
    SELL_REVIEW: 'SELL_REVIEW',
    SELL_CONFIRMED: 'SELL_CONFIRMED',
    SELL_CANCELLED: 'SELL_CANCELLED',
    SUPPLY_CATEGORY: 'SUPPLY_CATEGORY',
    SUPPLY_ITEM: 'SUPPLY_ITEM',
    SUPPLY_QTY: 'SUPPLY_QTY',
    SUPPLY_REVIEW: 'SUPPLY_REVIEW',
    SUPPLY_CONFIRMED: 'SUPPLY_CONFIRMED',
    ASSISTANCE: 'ASSISTANCE'
  };

  // Numeric-entry states where 0–9 are strictly digits (never menu shortcuts)
  var NUMERIC_STATES = [
    STATES.SELL_ENTER_QTY,
    STATES.SELL_ENTER_PRICE,
    STATES.SUPPLY_QTY
  ];

  // Runtime session object (transient call state — cleared on hang up)
  var session = {
    state: STATES.IDLE,
    dialBuffer: DATA.SHORT_CODE,
    callerId: 'KS-0001', // Demo caller default for fast walkthrough (can switch to Guest/Pending)
    marketId: 'butwal',
    selectedCropId: null,
    inputBuffer: '',
    quantityKg: null,
    pricePerKg: null,
    selectedSupplyCategory: null,
    selectedSupplyId: null,
    supplyQty: null,
    lastListingId: null,
    lastOrderId: null,
    isSubmitting: false, // Prevents double-save on repeated "1" presses
    feedbackMessage: '',
    feedbackTone: 'info', // 'info' | 'error' | 'success'
    audioEnabled: true,
    dtmfEnabled: true,
    ttsEnabled: false, // Off by default — bundled Nepali MP3s play automatically!
    audioStatus: 'Ready — Nepali voice prompts start when you press Call',
    callLog: []
  };

  var currentAudio = null;
  var audioCtx = null;
  var cachedVoices = [];
  var listeners = [];

  // Preload browser speech voices when supported (Chrome/Edge populate asynchronously)
  function refreshVoices() {
    if (window.speechSynthesis && typeof window.speechSynthesis.getVoices === 'function') {
      try {
        cachedVoices = window.speechSynthesis.getVoices() || [];
      } catch (e) {
        cachedVoices = [];
      }
    }
  }
  refreshVoices();
  if (window.speechSynthesis && 'onvoiceschanged' in window.speechSynthesis) {
    try {
      window.speechSynthesis.addEventListener('voiceschanged', refreshVoices);
    } catch (e) { /* ignore older browsers */ }
  }

  // Bundled natural Nepali neural MP3 clips in assets/audio/
  var STATIC_CLIPS = {
    welcome: 'assets/audio/welcome.mp3',
    crop_select: 'assets/audio/crop_select.mp3',
    price_notice: 'assets/audio/price_notice.mp3',
    enter_qty: 'assets/audio/enter_qty.mp3',
    enter_price: 'assets/audio/enter_price.mp3',
    review_prompt: 'assets/audio/review_prompt.mp3',
    success: 'assets/audio/success.mp3',
    cancelled: 'assets/audio/cancelled.mp3',
    supply_category: 'assets/audio/supply_category.mp3',
    supply_qty: 'assets/audio/supply_qty.mp3',
    supply_success: 'assets/audio/supply_success.mp3',
    assistance: 'assets/audio/assistance.mp3',
    unverified: 'assets/audio/unverified.mp3'
  };

  // DTMF dual-tone frequencies (Hz) for subtle keypad feedback
  var DTMF_MAP = {
    '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
    '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
    '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
    '*': [941, 1209], '0': [941, 1336], '#': [941, 1477]
  };

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function emit() {
    listeners.forEach(function (fn) { fn(getSnapshot()); });
  }

  function isNumericState(st) {
    return NUMERIC_STATES.indexOf(st) !== -1;
  }

  function getCaller() {
    if (!session.callerId || session.callerId === 'guest') return null;
    return Store.getFarmerById(session.callerId);
  }

  function logLine(actor, text) {
    var time = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    session.callLog.unshift({ time: time, actor: actor, text: text });
    if (session.callLog.length > 24) session.callLog.pop();
  }

  // ---------- Audio / DTMF / Optional TTS ----------

  function stopAudio() {
    if (currentAudio) {
      try {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      } catch (e) { /* ignore */ }
      currentAudio = null;
    }
    if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) { /* ignore */ }
    }
  }

  function playDtmf(key) {
    if (!session.dtmfEnabled) return;
    var freqs = DTMF_MAP[key];
    if (!freqs) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var now = audioCtx.currentTime;
      var gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      gain.connect(audioCtx.destination);

      freqs.forEach(function (f) {
        var osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.11);
      });
    } catch (e) {
      // Ignore Web Audio errors on restricted devices
    }
  }

  function playPromptAudio(prompt) {
    stopAudio();
    if (!session.audioEnabled || session.state === STATES.IDLE) {
      session.audioStatus = session.audioEnabled ? 'Idle' : 'Audio muted (transcript active)';
      return;
    }

    // Play static prerecorded clip ONLY when bundled (DATA.HAS_AUDIO_CLIPS === true) and prompt is NOT purely dynamic
    if (DATA.HAS_AUDIO_CLIPS && prompt.clip && STATIC_CLIPS[prompt.clip] && typeof Audio !== 'undefined') {
      var src = STATIC_CLIPS[prompt.clip];
      try {
        var audio = new Audio(src);
        currentAudio = audio;
        session.audioStatus = 'Checking local clip: ' + src;
        var playPromise = audio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.then(function () {
            session.audioStatus = 'Playing Nepali voice (' + prompt.clip + '.mp3)';
            audio.onended = function () {
              if (currentAudio === audio) {
                session.audioStatus = 'Finished Nepali prompt (' + prompt.clip + '.mp3) — press ↻ Replay anytime.';
                emit();
              }
            };
            emit();
          }).catch(function () {
            currentAudio = null;
            if (session.ttsEnabled) {
              speakFallback(prompt.textNe, prompt.textEn);
            } else {
              session.audioStatus = 'No local MP3 added yet — showing transcript fallback.';
              emit();
            }
          });
        }
        return;
      } catch (e) {
        currentAudio = null;
      }
    }

    if (session.ttsEnabled) {
      speakFallback(prompt.textNe, prompt.textEn);
    } else if (prompt.dynamic) {
      session.audioStatus = 'Dynamic values shown accurately in transcript (never faked with static audio).';
    } else {
      session.audioStatus = 'Transcript active (add MP3s in assets/audio/ and set HAS_AUDIO_CLIPS: true).';
    }
  }

  function speakFallback(textNe, textEn) {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      session.audioStatus = 'Browser speech synthesis unavailable — transcript active.';
      return;
    }
    try {
      refreshVoices();
      var voices = cachedVoices;
      var nepaliVoice = voices.find(function (v) { return /^ne/i.test(v.lang); });
      var useNepali = !!nepaliVoice;
      var utter = new SpeechSynthesisUtterance(useNepali ? textNe : textEn);
      if (useNepali) {
        utter.lang = nepaliVoice.lang;
        utter.voice = nepaliVoice;
      } else {
        var engVoice = voices.find(function (v) { return /^en(-|_)/i.test(v.lang); });
        utter.lang = engVoice ? engVoice.lang : 'en-US';
        if (engVoice) utter.voice = engVoice;
      }
      utter.rate = 0.96;

      var modeLabel = useNepali
        ? 'Nepali: ' + nepaliVoice.name
        : 'English — no Nepali voice installed on this browser';

      session.audioStatus = 'Speaking via Browser Speech Fallback (' + modeLabel + ')';
      utter.onend = function () {
        if (session.state !== STATES.IDLE) {
          session.audioStatus = 'Finished speaking (' + modeLabel + ') — press ↻ Replay anytime.';
          emit();
        }
      };
      utter.onerror = function (ev) {
        var errCode = ev && ev.error ? ev.error : '';
        // Ignore benign cancel/interrupt when switching IVR states quickly
        if (errCode === 'canceled' || errCode === 'interrupted') return;
        session.audioStatus = 'Browser speech unavailable (' + (errCode || 'error') + ') — transcript active.';
        emit();
      };
      window.speechSynthesis.speak(utter);
    } catch (e) {
      session.audioStatus = 'Speech fallback unavailable — transcript active.';
    }
  }

  // ---------- Numeric Keypad Validation ----------
  // Example rules: `1*5#` -> 1.5, `0*5#` -> 0.5, `2*25#` -> 2.25, `12#` -> 12
  function parseKeypadNumber(rawInput, options) {
    var opts = options || {};
    var allowDecimal = opts.allowDecimal !== false;
    var min = typeof opts.min === 'number' ? opts.min : 0.01;
    var max = typeof opts.max === 'number' ? opts.max : 100000;
    var unitLabel = opts.unitLabel || '';

    var raw = String(rawInput || '').trim();
    if (!raw) {
      return { ok: false, error: 'Input is empty. Enter digits' + (allowDecimal ? ' (use * for decimal)' : '') + ' then press #.' };
    }

    if (!allowDecimal && raw.indexOf('*') !== -1) {
      return { ok: false, error: 'Whole units only. Decimal (*) is not allowed for this item. Clear and enter a whole number.' };
    }

    if (raw.charAt(0) === '*') {
      return { ok: false, error: 'Please start with a digit before * (for example, enter 0*5# for 0.5).' };
    }

    if (raw.charAt(raw.length - 1) === '*') {
      return { ok: false, error: 'Trailing decimal (*) is invalid. Add digits after * or remove it.' };
    }

    var starCount = (raw.match(/\*/g) || []).length;
    if (starCount > 1) {
      return { ok: false, error: 'Only one decimal point (*) is allowed (e.g. 1*5# for 1.5).' };
    }

    if (!/^[0-9]+(\*[0-9]+)?$/.test(raw)) {
      return { ok: false, error: 'Invalid characters in keypad input. Use digits 0–9' + (allowDecimal ? ' and one *' : '') + '.' };
    }

    var normalized = raw.replace('*', '.');
    if (allowDecimal && normalized.indexOf('.') !== -1) {
      var fracPart = normalized.split('.')[1];
      if (fracPart.length > 2) {
        return { ok: false, error: 'Maximum two decimal places allowed (e.g. 2*25# for 2.25).' };
      }
    }

    var value = Number(normalized);
    if (!Number.isFinite(value) || value <= 0) {
      return { ok: false, error: 'Value must be greater than zero.' };
    }
    if (value < min || value > max) {
      return {
        ok: false,
        error: 'Value must be between ' + min + ' and ' + max + (unitLabel ? ' ' + unitLabel : '') + '.'
      };
    }

    return { ok: true, value: allowDecimal ? Store.round2(value) : Math.round(value), display: normalized };
  }

  function formatBufferDisplay(raw) {
    if (!raw) return '—';
    return String(raw).replace(/\*/g, '.');
  }

  // ---------- Supply Lists by Category ----------
  function getSuppliesByCategory(cat) {
    return Store.getState().supplies.filter(function (s) { return s.category === cat; });
  }

  // ---------- Prompt Builder (Nepali Primary + English Read-Along) ----------
  function getPromptForCurrentState() {
    var caller = getCaller();
    var market = Store.getMarketById(session.marketId) || DATA.MARKETS[0];
    var crop = session.selectedCropId ? Store.getCropById(session.selectedCropId) : null;
    var supply = session.selectedSupplyId ? Store.getSupplyById(session.selectedSupplyId) : null;

    switch (session.state) {
      case STATES.IDLE:
        return {
          title: 'Ready to Dial (Simulated)',
          screenLines: [
            'Short Code: ' + DATA.SHORT_CODE + ' (Demo)',
            'Caller: ' + (caller ? caller.id + ' (' + caller.status.toUpperCase() + ')' : 'Guest (Read-only)'),
            'Press Call or "Start Simulated Call"'
          ],
          textNe: 'सिम्युलेटेड कल सुरु गर्न ' + DATA.SHORT_CODE + ' डायल गरी कल बटन थिच्नुहोस्।',
          textEn: 'Dial fictional short code ' + DATA.SHORT_CODE + ' and press Call to start a simulated voice session. No real phone call is placed.',
          hint: 'Digits edit dial code • Call starts • Not a real phone number',
          clip: null,
          dynamic: false
        };

      case STATES.MAIN_MENU:
        return {
          title: 'Main Menu • मुख्य मेनु',
          screenLines: [
            '1: Market Prices (मूल्य)',
            '2: Sell Produce (बिक्री)',
            '3: Request Supplies (मल/बीउ)',
            '4: Help (सहयोग) • 9: Repeat'
          ],
          textNe: 'किसान साथीमा तपाईंलाई स्वागत छ। बजार मूल्य बुझ्न १ थिच्नुहोस्। कृषि उपज बिक्रीको लागि दर्ता गर्न २ थिच्नुहोस्। मल तथा बीउको अनुरोध गर्न ३ थिच्नुहोस्। सहयोगका लागि ४ थिच्नुहोस्। पुनः सुन्न ९ थिच्नुहोस्।',
          textEn: 'Welcome to Kishan Sathi. Press 1 for sample market prices, 2 to publish produce for sale, 3 to request supplies, 4 for help, or 9 to repeat.',
          hint: '1 Prices • 2 Sell • 3 Supplies • 4 Help • 9 Repeat',
          clip: 'welcome',
          dynamic: false
        };

      case STATES.PRICE_SELECT_CROP:
        return {
          title: 'Select Crop for Price • बाली छान्नुहोस्',
          screenLines: [
            '1: आलु (Potato)    5: काउली (Cauli)',
            '2: गोलभेँडा (Tomato) 6: धान (Rice)',
            '3: प्याज (Onion)    7: गाजर (Carrot)',
            '4: बन्दा (Cabbage)  8: खुर्सानी (Chili)'
          ],
          textNe: 'बजार मूल्य बुझ्न बाली छान्नुहोस्। आलुको लागि १, गोलभेँडाको लागि २, प्याजको लागि ३, बन्दाको लागि ४, काउलीको लागि ५, धानको लागि ६, गाजरको लागि ७ र हरियो खुर्सानीको लागि ८ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Select a crop for ' + market.label + ' prices: 1 Potato, 2 Tomato, 3 Onion, 4 Cabbage, 5 Cauliflower, 6 Rice, 7 Carrot, 8 Green Chili. Press 0 for Main Menu.',
          hint: '1–8 Crop • 0 Menu • 9 Repeat',
          clip: 'crop_select',
          dynamic: false
        };

      case STATES.PRICE_RESULT: {
        var info = Store.getLatestPrice(session.marketId, session.selectedCropId || 'potato');
        var trendText = info.trend === 'up' ? '▲ Rising' : info.trend === 'down' ? '▼ Falling' : '— Stable';
        return {
          title: 'Sample Market Price • नमुना मूल्य',
          screenLines: [
            info.crop.nameNe + ' (' + info.crop.nameEn + ') — ' + market.nameNe,
            'NPR ' + Store.formatNumber(info.latestPrice, 2) + ' / kg  ' + trendText,
            'Date: ' + info.latestDate + ' (DEMO)',
            '1: Another Crop • 0: Menu'
          ],
          textNe: market.nameNe + ' बजारको नमुना मूल्य अनुसार ' + info.crop.nameNe + ' प्रति किलो ' + info.latestPrice + ' रुपैयाँ रहेको छ। मिति: ' + info.latestDate + '। अर्को बाली हेर्न १ र मुख्य मेनुको लागि ० थिच्नुहोस्।',
          textEn: 'Sample demo price in ' + market.label + ' for ' + info.crop.nameEn + ': ' + Store.formatNpr(info.latestPrice) + ' per kg (' + trendText + ', ' + info.latestDate + '). Source: ' + info.source + '. Press 1 for another crop or 0 for Main Menu.',
          hint: '1 Another crop • 0 Menu • 9 Repeat',
          clip: 'price_notice',
          dynamic: true
        };
      }

      case STATES.SELL_UNVERIFIED:
        return {
          title: 'Verification Needed • प्रमाणीकरण आवश्यक',
          screenLines: [
            'Caller: ' + (caller ? caller.id + ' (' + caller.status.toUpperCase() + ')' : 'Guest'),
            'Publishing requires VERIFIED status.',
            'Use Demo Officer panel to approve.',
            '0: Main Menu  •  9: Repeat'
          ],
          textNe: 'कृषि उपज बिक्री वा मल अनुरोध गर्न प्रमाणित किसान खाता आवश्यक छ। कृपया डेमो अधिकृत प्यानलबाट खाता स्वीकृत गर्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Only a verified demo farmer can publish listings or request supplies. Current caller is ' + (caller ? caller.id + ' (' + caller.status + ')' : 'Guest') + '. Switch to a verified caller (e.g. KS-0001) or approve this account in the Demo Officer panel. Press 0 for Main Menu.',
          hint: '0 Menu • 9 Repeat',
          clip: 'unverified',
          dynamic: false
        };

      case STATES.SELL_SELECT_CROP:
        return {
          title: 'Sell Produce — Crop • बाली छान्नुहोस्',
          screenLines: [
            '1: आलु (Potato)    5: काउली (Cauli)',
            '2: गोलभेँडा (Tomato) 6: धान (Rice)',
            '3: प्याज (Onion)    7: गाजर (Carrot)',
            '4: बन्दा (Cabbage)  8: खुर्सानी (Chili)'
          ],
          textNe: 'बिक्री गर्न चाहेको बाली छान्नुहोस्। आलुको लागि १, गोलभेँडाको लागि २, प्याजको लागि ३, बन्दाको लागि ४, काउलीको लागि ५, धानको लागि ६, गाजरको लागि ७ र हरियो खुर्सानीको लागि ८ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Choose the crop you want to list for sale: 1 Potato, 2 Tomato, 3 Onion, 4 Cabbage, 5 Cauliflower, 6 Rice, 7 Carrot, 8 Green Chili. Press 0 for Main Menu.',
          hint: '1–8 Crop • 0 Menu • 9 Repeat',
          clip: 'crop_select',
          dynamic: false
        };

      case STATES.SELL_ENTER_QTY:
        return {
          title: 'Enter Quantity (kg) • परिमाण (किलो)',
          screenLines: [
            'Crop: ' + (crop ? crop.nameNe + ' (' + crop.nameEn + ')' : '—'),
            'Quantity: ' + formatBufferDisplay(session.inputBuffer) + ' kg',
            'Use * for decimal  •  # to confirm',
            'Example: 1*5# = 1.5 kg'
          ],
          textNe: 'तपाईं कति किलो ' + (crop ? crop.nameNe : 'उपज') + ' बिक्री गर्न चाहनुहुन्छ? अंक थिच्नुहोस्। दशमलवको लागि स्टार (*) र पूरा भएपछि ह्यास (#) थिच्नुहोस्।',
          textEn: 'Enter the quantity in kg for ' + (crop ? crop.nameEn : 'your crop') + '. Press * for decimal and # to confirm (for example, 1*5# for 1.5 kg). Note: 0 and 9 are valid digits here.',
          hint: '0–9 Digits • * Decimal • # Confirm • C Clear • ⌫ Backspace',
          clip: 'enter_qty',
          dynamic: false
        };

      case STATES.SELL_ENTER_PRICE:
        return {
          title: 'Asking Price (NPR/kg) • प्रति किलो मूल्य',
          screenLines: [
            'Crop: ' + (crop ? crop.nameEn : '') + ' • ' + Store.formatKg(session.quantityKg),
            'Price: NPR ' + formatBufferDisplay(session.inputBuffer) + ' / kg',
            'Use * for decimal  •  # to confirm',
            'Example: 50# = NPR 50/kg'
          ],
          textNe: 'प्रति किलो कति रुपैयाँमा बिक्री गर्न चाहनुहुन्छ? रकम लेख्न अंक थिच्नुहोस् (दशमलवको लागि *) र पूरा भएपछि ह्यास (#) थिच्नुहोस्।',
          textEn: 'Enter your asking price in NPR per kg. Use * for decimal if needed and press # to confirm (for example, 50# for NPR 50/kg).',
          hint: '0–9 Digits • * Decimal • # Confirm • C Clear • ⌫ Backspace',
          clip: 'enter_price',
          dynamic: false
        };

      case STATES.SELL_REVIEW: {
        var estTotal = Store.round2((session.quantityKg || 0) * (session.pricePerKg || 0));
        return {
          title: 'Review & Confirm • विवरण जाँच गर्नुहोस्',
          screenLines: [
            (crop ? crop.nameNe + ' (' + crop.nameEn + ')' : '—') + ': ' + Store.formatKg(session.quantityKg),
            'Rate: ' + Store.formatNpr(session.pricePerKg) + '/kg',
            'Est. Total: ' + Store.formatNpr(estTotal),
            '1: Publish Once  •  2: Cancel'
          ],
          textNe: 'तपाईं ' + Store.formatNumber(session.quantityKg, 2) + ' किलो ' + (crop ? crop.nameNe : '') + ', प्रति किलो ' + Store.formatNumber(session.pricePerKg, 2) + ' रुपैयाँमा (जम्मा अनुमानित ' + Store.formatNumber(estTotal, 2) + ' रुपैयाँ) बिक्रीको लागि दर्ता गर्दै हुनुहुन्छ। पुष्टि गर्न १, रद्द गर्न २ थिच्नुहोस्।',
          textEn: 'Review: ' + Store.formatKg(session.quantityKg) + ' of ' + (crop ? crop.nameEn : '') + ' at ' + Store.formatNpr(session.pricePerKg) + '/kg = estimated total ' + Store.formatNpr(estTotal) + ' by ' + (caller ? caller.name + ' (' + caller.id + ')' : '—') + '. Press 1 to publish to the shared marketplace, or 2 to cancel.',
          hint: '1 Publish • 2 Cancel • 9 Repeat',
          clip: 'review_prompt',
          dynamic: true
        };
      }

      case STATES.SELL_CONFIRMED:
        return {
          title: 'Listing Published! • दर्ता सफल भयो',
          screenLines: [
            'Saved to shared marketplace!',
            'Ref: ' + (session.lastListingId || '—') + ' (IVR)',
            'Check Marketplace & My Listings.',
            '0: Main Menu  •  Hang Up'
          ],
          textNe: 'तपाईंको कृषि उपज बिक्रीको लागि दर्ता भयो। यो तुरुन्तै वेबसाइटको बजारमा देखिनेछ। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Your produce listing (' + (session.lastListingId || '') + ') is now published to the shared browser marketplace and tagged as Phone IVR 55555! Switch to Marketplace to see it immediately. Press 0 for Main Menu or Hang Up.',
          hint: '0 Menu • Hang Up • 9 Repeat',
          clip: 'success',
          dynamic: false
        };

      case STATES.SELL_CANCELLED:
        return {
          title: 'Listing Cancelled • रद्द गरियो',
          screenLines: [
            'No listing was created.',
            'Your draft was discarded safely.',
            '0: Main Menu  •  9: Repeat'
          ],
          textNe: 'बिक्री दर्ता रद्द गरिएको छ। कुनै नयाँ विवरण सुरक्षित गरिएको छैन। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Listing cancelled. Nothing was saved to the marketplace. Press 0 to return to Main Menu.',
          hint: '0 Menu • 9 Repeat',
          clip: 'cancelled',
          dynamic: false
        };

      case STATES.SUPPLY_CATEGORY:
        return {
          title: 'Request Supplies • मल, बीउ र औजार',
          screenLines: [
            '1: Fertilizers (मल)',
            '2: Seeds (बीउ)',
            '3: Tools & Irrigation (औजार)',
            '0: Main Menu  •  9: Repeat'
          ],
          textNe: 'सामग्री अनुरोध गर्न श्रेणी छान्नुहोस्। मलको लागि १, बीउको लागि २, र कृषि औजार तथा सिँचाइको लागि ३ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Choose a supply category: press 1 for Fertilizers, 2 for Seeds, or 3 for Tools & Irrigation. Simulated request only — no checkout or delivery. Press 0 for Main Menu.',
          hint: '1 Fertilizers • 2 Seeds • 3 Tools • 0 Menu • 9 Repeat',
          clip: 'supply_category',
          dynamic: false
        };

      case STATES.SUPPLY_ITEM: {
        var items = getSuppliesByCategory(session.selectedSupplyCategory);
        var lines = items.map(function (it, i) {
          return (i + 1) + ': ' + it.name + ' (NPR ' + it.unitPriceNpr + ')';
        });
        lines.push('0: Main Menu  •  9: Repeat');
        var neChoices = items.map(function (it, i) {
          return it.nameNe + ' को लागि ' + (i + 1);
        }).join(', ');
        var catTitle = session.selectedSupplyCategory === 'seeds'
          ? 'Select Seeds • बीउ छान्नुहोस्'
          : session.selectedSupplyCategory === 'tools'
            ? 'Select Tools • औजार छान्नुहोस्'
            : 'Select Fertilizer • मल छान्नुहोस्';
        return {
          title: catTitle,
          screenLines: lines,
          textNe: 'कृपया छान्नुहोस्: ' + neChoices + ' थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Select an item by number: ' + items.map(function (it, i) { return (i + 1) + ' ' + it.name + ' (' + Store.formatNpr(it.unitPriceNpr) + '/' + it.unit + ')'; }).join(', ') + '. Press 0 for Main Menu.',
          hint: '1–' + items.length + ' Item • 0 Menu • 9 Repeat',
          clip: null,
          dynamic: true
        };
      }

      case STATES.SUPPLY_QTY:
        return {
          title: 'Supply Quantity • संख्या लेख्नुहोस्',
          screenLines: [
            supply ? supply.name + ' (' + supply.unit + ')' : '—',
            'Qty: ' + (session.inputBuffer || '—') + ' units',
            'Whole numbers only • # to confirm'
          ],
          textNe: 'तपाईंलाई ' + (supply ? supply.nameNe : 'सामग्री') + ' कति थान चाहिन्छ? पूरा अंक थिचेर ह्यास (#) थिच्नुहोस्।',
          textEn: 'Enter how many units (' + (supply ? supply.unit : 'unit') + ') of ' + (supply ? supply.name : 'item') + ' you want to request, then press #.',
          hint: '0–9 Whole digits • # Confirm • C Clear • ⌫ Backspace',
          clip: 'supply_qty',
          dynamic: true
        };

      case STATES.SUPPLY_REVIEW: {
        var supTotal = supply ? Store.round2((session.supplyQty || 0) * supply.unitPriceNpr) : 0;
        return {
          title: 'Confirm Supply Request • अनुरोध पुष्टि',
          screenLines: [
            supply ? session.supplyQty + ' × ' + supply.name : '—',
            'Est. Total: ' + Store.formatNpr(supTotal),
            'Supplier: ' + (supply ? supply.supplierName.split(' (')[0] : '—'),
            '1: Confirm Request • 2: Cancel'
          ],
          textNe: 'तपाईं ' + session.supplyQty + ' थान ' + (supply ? supply.nameNe : '') + ' (अनुमानित ' + supTotal + ' रुपैयाँ) अनुरोध गर्दै हुनुहुन्छ। पुष्टि गर्न १ र रद्द गर्न २ थिच्नुहोस्।',
          textEn: 'Review supply request: ' + session.supplyQty + ' × ' + (supply ? supply.name : '') + ' (est. ' + Store.formatNpr(supTotal) + '). Demo request only. Press 1 to confirm or 2 to cancel.',
          hint: '1 Confirm • 2 Cancel • 9 Repeat',
          clip: 'review_prompt',
          dynamic: true
        };
      }

      case STATES.SUPPLY_CONFIRMED:
        return {
          title: 'Supply Requested! • अनुरोध दर्ता भयो',
          screenLines: [
            'Saved as REQUESTED (Demo)',
            'Ref: ' + (session.lastOrderId || '—'),
            'View in Supplies / Dashboard.',
            '0: Main Menu  •  Hang Up'
          ],
          textNe: 'तपाईंको सामग्रीको नमुना अनुरोध सुरक्षित भयो। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Simulated supply request ' + (session.lastOrderId || '') + ' saved locally as requested. View it on the Supplies page or your Farmer Dashboard. Press 0 for Main Menu.',
          hint: '0 Menu • Hang Up • 9 Repeat',
          clip: 'supply_success',
          dynamic: false
        };

      case STATES.ASSISTANCE:
        return {
          title: 'Help & Simulation Info • सहयोग',
          screenLines: [
            'Fictional short code: ' + DATA.SHORT_CODE,
            'Browser simulator — NOT live telecom.',
            'Dec: use * (1*5# = 1.5 kg).',
            '0: Main Menu  •  9: Repeat'
          ],
          textNe: 'यो किसान साथीको ब्राउजर फोन सिम्युलेटर हो। यहाँको नम्बर ५५५५५ काल्पनिक हो। बिक्री गर्दा दशमलवको लागि स्टार (*) र पूरा भएपछि ह्यास (#) थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'This is a browser-based IVR simulation demonstrating keypad access for feature-phone farmers. Number ' + DATA.SHORT_CODE + ' is fictional. Both web and phone share localStorage in this browser. Press 0 for Main Menu.',
          hint: '0 Menu • 9 Repeat',
          clip: 'assistance',
          dynamic: false
        };

      default:
        return {
          title: 'Kishan Sathi Phone Simulator',
          screenLines: ['Press Call to begin.'],
          textNe: '',
          textEn: '',
          hint: '',
          clip: null,
          dynamic: false
        };
    }
  }

  // ---------- Transitions ----------

  function transitionTo(nextState, feedback, tone) {
    session.state = nextState;
    session.feedbackMessage = feedback || '';
    session.feedbackTone = tone || 'info';
    session.isSubmitting = false;

    var prompt = getPromptForCurrentState();
    logLine('System', prompt.title + ' — ' + prompt.textEn);
    playPromptAudio(prompt);
    emit();
  }

  function clearTransientInputs() {
    session.selectedCropId = null;
    session.inputBuffer = '';
    session.quantityKg = null;
    session.pricePerKg = null;
    session.selectedSupplyCategory = null;
    session.selectedSupplyId = null;
    session.supplyQty = null;
    session.isSubmitting = false;
  }

  function setCaller(callerId) {
    if (callerId !== 'guest' && !Store.getFarmerById(callerId)) {
      callerId = 'guest';
    }
    session.callerId = callerId;
    if (session.state !== STATES.IDLE) {
      logLine('Caller', 'Caller identity switched to ' + (callerId === 'guest' ? 'Guest (read-only)' : callerId));
    }
    emit();
  }

  function setMarket(marketId) {
    if (!Store.getMarketById(marketId)) return;
    session.marketId = marketId;
    emit();
  }

  function toggleAudio() {
    session.audioEnabled = !session.audioEnabled;
    if (!session.audioEnabled) stopAudio();
    emit();
  }

  function toggleDtmf() {
    session.dtmfEnabled = !session.dtmfEnabled;
    emit();
  }

  function toggleTts() {
    session.ttsEnabled = !session.ttsEnabled;
    if (!session.ttsEnabled && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    }
    emit();
  }

  function startCall() {
    // Do NOT dial a real phone line; strictly start local state machine
    clearTransientInputs();
    session.lastListingId = null;
    session.lastOrderId = null;
    if (!session.dialBuffer) session.dialBuffer = DATA.SHORT_CODE;
    var caller = getCaller();
    logLine('Call', 'Simulated call started to fictional short code ' + session.dialBuffer + ' as ' + (caller ? caller.id + ' (' + caller.status + ')' : 'Guest'));
    transitionTo(STATES.MAIN_MENU, 'Simulated call connected (demo only — no telecom line used).', 'success');
  }

  function hangUp() {
    stopAudio();
    clearTransientInputs();
    session.dialBuffer = DATA.SHORT_CODE;
    session.state = STATES.IDLE;
    session.feedbackMessage = 'Call ended. Transient draft cleared; confirmed records remain saved.';
    session.feedbackTone = 'info';
    session.audioStatus = 'Idle';
    logLine('Call', 'Simulated call ended. Draft inputs cleared.');
    emit();
  }

  function replayPrompt() {
    if (session.state === STATES.IDLE) return;
    var prompt = getPromptForCurrentState();
    session.feedbackMessage = 'Replaying current prompt.';
    session.feedbackTone = 'info';
    playPromptAudio(prompt);
    emit();
  }

  function handleBackspace() {
    if (session.state === STATES.IDLE) {
      session.dialBuffer = session.dialBuffer.slice(0, -1);
      emit();
      return;
    }
    if (isNumericState(session.state)) {
      session.inputBuffer = session.inputBuffer.slice(0, -1);
      session.feedbackMessage = '';
      emit();
    }
  }

  function handleClear() {
    if (session.state === STATES.IDLE) {
      session.dialBuffer = '';
      emit();
      return;
    }
    if (isNumericState(session.state)) {
      session.inputBuffer = '';
      session.feedbackMessage = 'Input cleared.';
      session.feedbackTone = 'info';
      emit();
    }
  }

  function handleInvalidKey(key, extraHint) {
    session.feedbackMessage = 'Invalid key "' + key + '" for this menu.' + (extraHint ? ' ' + extraHint : ' Press 9 to repeat or 0 for Main Menu.');
    session.feedbackTone = 'error';
    logLine('System', 'Invalid selection: "' + key + '" in ' + session.state);
    emit();
  }

  // Primary entry point for BOTH button clicks and keyboard presses
  function pressKey(rawKey) {
    var key = String(rawKey);
    if (!/^[0-9*#]$/.test(key)) return;

    playDtmf(key);

    // 1. IDLE / Dialing
    if (session.state === STATES.IDLE) {
      if (key === '#') {
        startCall();
        return;
      }
      if (session.dialBuffer.length < 10) {
        session.dialBuffer += key;
      }
      session.feedbackMessage = 'Press Call to start simulated session.';
      session.feedbackTone = 'info';
      emit();
      return;
    }

    logLine('Key', 'Pressed ' + key);

    // 2. Numeric input states — NEVER treat 0 or 9 as menu shortcuts here
    if (session.state === STATES.SELL_ENTER_QTY) {
      if (key === '#') {
        var qtyCheck = parseKeypadNumber(session.inputBuffer, {
          allowDecimal: true,
          min: 0.01,
          max: 100000,
          unitLabel: 'kg'
        });
        if (!qtyCheck.ok) {
          session.feedbackMessage = qtyCheck.error;
          session.feedbackTone = 'error';
          emit();
          return;
        }
        session.quantityKg = qtyCheck.value;
        session.inputBuffer = '';
        transitionTo(STATES.SELL_ENTER_PRICE, 'Quantity set to ' + Store.formatKg(qtyCheck.value) + '.', 'success');
        return;
      }
      if (session.inputBuffer.length < 10) {
        session.inputBuffer += key;
        session.feedbackMessage = '';
      }
      emit();
      return;
    }

    if (session.state === STATES.SELL_ENTER_PRICE) {
      if (key === '#') {
        var priceCheck = parseKeypadNumber(session.inputBuffer, {
          allowDecimal: true,
          min: 0.01,
          max: 100000,
          unitLabel: 'NPR/kg'
        });
        if (!priceCheck.ok) {
          session.feedbackMessage = priceCheck.error;
          session.feedbackTone = 'error';
          emit();
          return;
        }
        session.pricePerKg = priceCheck.value;
        session.inputBuffer = '';
        transitionTo(STATES.SELL_REVIEW, 'Price set to ' + Store.formatNpr(priceCheck.value) + '/kg.', 'success');
        return;
      }
      if (session.inputBuffer.length < 10) {
        session.inputBuffer += key;
        session.feedbackMessage = '';
      }
      emit();
      return;
    }

    if (session.state === STATES.SUPPLY_QTY) {
      if (key === '#') {
        var supQtyCheck = parseKeypadNumber(session.inputBuffer, {
          allowDecimal: false,
          min: 1,
          max: 500,
          unitLabel: 'units'
        });
        if (!supQtyCheck.ok) {
          session.feedbackMessage = supQtyCheck.error;
          session.feedbackTone = 'error';
          emit();
          return;
        }
        session.supplyQty = supQtyCheck.value;
        session.inputBuffer = '';
        transitionTo(STATES.SUPPLY_REVIEW, 'Quantity set to ' + supQtyCheck.value + ' units.', 'success');
        return;
      }
      if (session.inputBuffer.length < 5) {
        session.inputBuffer += key;
        session.feedbackMessage = '';
      }
      emit();
      return;
    }

    // 3. Shared menu shortcuts (9 = replay, 0 = back to Main Menu)
    if (key === '9') {
      replayPrompt();
      return;
    }
    if (key === '0' && session.state !== STATES.MAIN_MENU) {
      clearTransientInputs();
      transitionTo(STATES.MAIN_MENU, 'Returned to Main Menu.', 'info');
      return;
    }

    // 4. Explicit state handlers
    switch (session.state) {
      case STATES.MAIN_MENU:
        if (key === '1') {
          transitionTo(STATES.PRICE_SELECT_CROP);
        } else if (key === '2') {
          var sellCaller = getCaller();
          if (!sellCaller || sellCaller.status !== 'verified') {
            transitionTo(STATES.SELL_UNVERIFIED, 'Verification required before listing produce.', 'error');
          } else {
            transitionTo(STATES.SELL_SELECT_CROP);
          }
        } else if (key === '3') {
          var supCaller = getCaller();
          if (!supCaller || supCaller.status !== 'verified') {
            transitionTo(STATES.SELL_UNVERIFIED, 'Verification required before requesting supplies.', 'error');
          } else {
            transitionTo(STATES.SUPPLY_CATEGORY);
          }
        } else if (key === '4') {
          transitionTo(STATES.ASSISTANCE);
        } else {
          handleInvalidKey(key, 'Choose 1 (Prices), 2 (Sell), 3 (Supplies), 4 (Help), or 9 (Repeat).');
        }
        break;

      case STATES.PRICE_SELECT_CROP: {
        var priceCrop = Store.getCropByKeypad(key);
        if (!priceCrop) {
          handleInvalidKey(key, 'Choose 1–8 for a crop, or 0 for Main Menu.');
          return;
        }
        session.selectedCropId = priceCrop.id;
        transitionTo(STATES.PRICE_RESULT);
        break;
      }

      case STATES.PRICE_RESULT:
        if (key === '1') {
          transitionTo(STATES.PRICE_SELECT_CROP);
        } else {
          handleInvalidKey(key, 'Press 1 for another crop or 0 for Main Menu.');
        }
        break;

      case STATES.SELL_SELECT_CROP: {
        var sellCrop = Store.getCropByKeypad(key);
        if (!sellCrop) {
          handleInvalidKey(key, 'Choose 1–8 for a crop, or 0 for Main Menu.');
          return;
        }
        session.selectedCropId = sellCrop.id;
        session.inputBuffer = '';
        transitionTo(STATES.SELL_ENTER_QTY, 'Selected ' + sellCrop.nameEn + ' (' + sellCrop.nameNe + ').', 'info');
        break;
      }

      case STATES.SELL_REVIEW:
        if (key === '1') {
          if (session.isSubmitting) return;
          session.isSubmitting = true;
          var caller = getCaller();
          var result = Store.addListing({
            farmerId: caller ? caller.id : null,
            cropId: session.selectedCropId,
            quantityKg: session.quantityKg,
            pricePerKgNpr: session.pricePerKg,
            locality: caller ? caller.locality : 'Rupandehi — Butwal',
            note: 'Published via Kishan Sathi IVR Phone Simulator (Short Code ' + DATA.SHORT_CODE + ').',
            source: 'ivr'
          });
          if (!result.ok) {
            session.isSubmitting = false;
            transitionTo(STATES.SELL_UNVERIFIED, result.error, 'error');
            return;
          }
          session.lastListingId = result.listing.id;
          clearTransientInputs();
          transitionTo(STATES.SELL_CONFIRMED, 'Published to shared marketplace! Ref: ' + result.listing.id, 'success');
        } else if (key === '2') {
          clearTransientInputs();
          transitionTo(STATES.SELL_CANCELLED, 'Draft cancelled. No listing saved.', 'info');
        } else {
          handleInvalidKey(key, 'Press 1 to publish or 2 to cancel.');
        }
        break;

      case STATES.SUPPLY_CATEGORY:
        if (key === '1') {
          session.selectedSupplyCategory = 'fertilizer';
          transitionTo(STATES.SUPPLY_ITEM);
        } else if (key === '2') {
          session.selectedSupplyCategory = 'seeds';
          transitionTo(STATES.SUPPLY_ITEM);
        } else if (key === '3') {
          session.selectedSupplyCategory = 'tools';
          transitionTo(STATES.SUPPLY_ITEM);
        } else {
          handleInvalidKey(key, 'Press 1 for Fertilizers, 2 for Seeds, 3 for Tools & Irrigation, or 0 for Main Menu.');
        }
        break;

      case STATES.SUPPLY_ITEM: {
        var list = getSuppliesByCategory(session.selectedSupplyCategory);
        var idx = parseInt(key, 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= list.length) {
          handleInvalidKey(key, 'Choose 1–' + list.length + ', or 0 for Main Menu.');
          return;
        }
        session.selectedSupplyId = list[idx].id;
        session.inputBuffer = '';
        transitionTo(STATES.SUPPLY_QTY, 'Selected ' + list[idx].name + '.', 'info');
        break;
      }

      case STATES.SUPPLY_REVIEW:
        if (key === '1') {
          if (session.isSubmitting) return;
          session.isSubmitting = true;
          var sCaller = getCaller();
          var orderRes = Store.createOrder({
            farmerId: sCaller ? sCaller.id : null,
            supplyId: session.selectedSupplyId,
            quantity: session.supplyQty,
            source: 'ivr'
          });
          if (!orderRes.ok) {
            session.isSubmitting = false;
            transitionTo(STATES.SELL_UNVERIFIED, orderRes.error, 'error');
            return;
          }
          session.lastOrderId = orderRes.order.id;
          clearTransientInputs();
          transitionTo(STATES.SUPPLY_CONFIRMED, 'Supply request saved! Ref: ' + orderRes.order.id, 'success');
        } else if (key === '2') {
          clearTransientInputs();
          transitionTo(STATES.MAIN_MENU, 'Supply request cancelled. Nothing saved.', 'info');
        } else {
          handleInvalidKey(key, 'Press 1 to confirm or 2 to cancel.');
        }
        break;

      case STATES.SELL_UNVERIFIED:
      case STATES.SELL_CONFIRMED:
      case STATES.SELL_CANCELLED:
      case STATES.SUPPLY_CONFIRMED:
      case STATES.ASSISTANCE:
        handleInvalidKey(key, 'Press 0 for Main Menu or 9 to repeat.');
        break;

      default:
        handleInvalidKey(key);
    }
  }

  function getSnapshot() {
    var prompt = getPromptForCurrentState();
    return {
      state: session.state,
      isInCall: session.state !== STATES.IDLE,
      isNumericEntry: isNumericState(session.state),
      dialBuffer: session.dialBuffer,
      callerId: session.callerId,
      caller: getCaller(),
      marketId: session.marketId,
      selectedCropId: session.selectedCropId,
      inputBuffer: session.inputBuffer,
      inputDisplay: formatBufferDisplay(session.inputBuffer),
      quantityKg: session.quantityKg,
      pricePerKg: session.pricePerKg,
      selectedSupplyCategory: session.selectedSupplyCategory,
      selectedSupplyId: session.selectedSupplyId,
      supplyQty: session.supplyQty,
      lastListingId: session.lastListingId,
      lastOrderId: session.lastOrderId,
      feedbackMessage: session.feedbackMessage,
      feedbackTone: session.feedbackTone,
      audioEnabled: session.audioEnabled,
      dtmfEnabled: session.dtmfEnabled,
      ttsEnabled: session.ttsEnabled,
      audioStatus: session.audioStatus,
      callLog: session.callLog.slice(),
      prompt: prompt
    };
  }

  window.KishanSathi.IVR = {
    STATES: STATES,
    parseKeypadNumber: parseKeypadNumber,
    subscribe: subscribe,
    getSnapshot: getSnapshot,
    setCaller: setCaller,
    setMarket: setMarket,
    startCall: startCall,
    hangUp: hangUp,
    pressKey: pressKey,
    handleBackspace: handleBackspace,
    handleClear: handleClear,
    replayPrompt: replayPrompt,
    toggleAudio: toggleAudio,
    toggleDtmf: toggleDtmf,
    toggleTts: toggleTts
  };
})();
