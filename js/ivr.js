/* ============================================================================
   Kishan Sathi (किसान साथी) — js/ivr.js
   Explicit rule-based IVR (Interactive Voice Response) state machine for the
   fictional short code 55555.
   - Keypad clicks & keyboard input invoke the exact same logic (simulating DTMF).
   - Decimal input uses `*` and commits with `#` (e.g. `1*5#` -> 1.5 kg).
   - Speaks EVERY screen out loud in natural offline Nepali using bundled MP3
     clips + concatenative number/crop/market/supply audio parts (`assets/audio/parts/`).
   - LCD displays strictly relevant call/menu data and nothing else.
   - No real phone calls, tel: URIs, telecom gateways, or live AI speech.
   ============================================================================ */

(function () {
  'use strict';

  window.KishanSathi = window.KishanSathi || {};
  var DATA = window.KishanSathi.DATA;
  var Store = window.KishanSathi.Store;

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

  var NUMERIC_STATES = [
    STATES.SELL_ENTER_QTY,
    STATES.SELL_ENTER_PRICE,
    STATES.SUPPLY_QTY
  ];

  var session = {
    state: STATES.IDLE,
    dialBuffer: DATA.SHORT_CODE,
    callerId: 'KS-0001',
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
    lastListingSummary: null,
    lastOrderSummary: null,
    isSubmitting: false,
    callSeconds: 0,
    feedbackMessage: '',
    feedbackTone: 'info',
    audioEnabled: true,
    dtmfEnabled: true,
    ttsEnabled: false,
    audioStatus: 'Ready — Nepali voice speaks when you press Call',
    callLog: []
  };

  var currentAudio = null;
  var playbackToken = 0; // Incremented on every stop/state-change to prevent overlap
  var callTimerId = null;
  var audioCtx = null;
  var cachedVoices = [];
  var listeners = [];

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

  var PARTS_BASE = 'assets/audio/parts/';

  var SUPPLY_CLIP_MAP = {
    'sup-urea': 'sup_urea',
    'sup-dap': 'sup_dap',
    'sup-compost': 'sup_compost',
    'sup-potash': 'sup_potash',
    'sup-seed-tomato': 'sup_seed_tomato',
    'sup-seed-potato': 'sup_seed_potato',
    'sup-seed-mustard': 'sup_seed_mustard',
    'sup-sprayer': 'sup_sprayer',
    'sup-drip-kit': 'sup_drip_kit'
  };

  var DTMF_MAP = {
    '1': [697, 1209], '2': [697, 1336], '3': [697, 1477],
    '4': [770, 1209], '5': [770, 1336], '6': [770, 1477],
    '7': [852, 1209], '8': [852, 1336], '9': [852, 1477],
    '*': [941, 1209], '0': [941, 1336], '#': [941, 1477]
  };

  function partUrl(key) {
    return PARTS_BASE + key + '.mp3';
  }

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
    } catch (e) { /* ignore */ }
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  function emit() {
    var snap = getSnapshot();
    listeners.forEach(function (fn) { fn(snap); });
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

  function formatTimer(secs) {
    var m = Math.floor(secs / 60);
    var s = secs % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function startCallTimer() {
    stopCallTimer();
    session.callSeconds = 0;
    if (typeof window.setInterval !== 'function') return;
    callTimerId = window.setInterval(function () {
      if (session.state === STATES.IDLE) {
        stopCallTimer();
        return;
      }
      session.callSeconds += 1;
      emit();
    }, 1000);
  }

  function stopCallTimer() {
    if (callTimerId !== null && typeof window.clearInterval === 'function') {
      window.clearInterval(callTimerId);
    }
    callTimerId = null;
    session.callSeconds = 0;
  }

  // ---------- Number -> Nepali Audio Clip Key Sequence ----------
  // Supports 0 .. 99,999.99 (e.g. 65 -> ['num_65'], 1.5 -> ['num_1','num_point','num_5'])
  function numberToClipKeys(rawNum) {
    var val = Number(rawNum);
    if (!Number.isFinite(val) || val < 0) return ['num_0'];

    val = Store.round2(val);
    var intPart = Math.floor(val);
    var fracStr = '';
    var parts = String(val).split('.');
    if (parts.length === 2) {
      fracStr = parts[1].replace(/0+$/, '');
    }

    var keys = [];
    if (intPart === 0) {
      keys.push('num_0');
    } else if (intPart <= 100) {
      keys.push('num_' + intPart);
    } else {
      var remaining = intPart;
      if (remaining >= 1000) {
        var thousands = Math.floor(remaining / 1000);
        if (thousands <= 100) {
          keys.push('num_' + thousands);
        } else {
          // Rare fallback for huge demo numbers: read digits
          String(thousands).split('').forEach(function (d) { keys.push('num_' + d); });
        }
        keys.push('num_thousand');
        remaining = remaining % 1000;
      }
      if (remaining >= 100) {
        var hundreds = Math.floor(remaining / 100);
        keys.push('num_' + hundreds);
        keys.push('num_hundred');
        remaining = remaining % 100;
      }
      if (remaining > 0) {
        keys.push('num_' + remaining);
      }
    }

    if (fracStr) {
      keys.push('num_point');
      fracStr.split('').forEach(function (d) {
        if (/^[0-9]$/.test(d)) keys.push('num_' + d);
      });
    }

    return keys;
  }

  // ---------- Sequential Audio Playback Engine ----------
  function stopAudio() {
    playbackToken += 1;
    if (currentAudio) {
      try {
        currentAudio.onended = null;
        currentAudio.onerror = null;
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
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      gain.connect(audioCtx.destination);

      freqs.forEach(function (f) {
        var osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.09);
      });
    } catch (e) { /* ignore */ }
  }

  function playClipSequence(urls, label, fallbackNe, fallbackEn) {
    stopAudio();
    var myToken = playbackToken;
    var idx = 0;

    if (!urls || urls.length === 0 || typeof Audio === 'undefined') {
      if (session.ttsEnabled) speakFallback(fallbackNe, fallbackEn);
      return;
    }

    session.audioStatus = 'Speaking Nepali: ' + label;

    function playNext() {
      if (myToken !== playbackToken) return;
      if (idx >= urls.length) {
        currentAudio = null;
        if (session.state !== STATES.IDLE) {
          session.audioStatus = 'Finished speaking: ' + label + ' — press ↻ to replay.';
          emit();
        }
        return;
      }

      var url = urls[idx++];
      var audio = new Audio(url);
      // Slight speed boost only on parts so stitched phrases feel natural and crisp
      if (url.indexOf('/parts/') !== -1) {
        audio.playbackRate = 1.12;
      }
      currentAudio = audio;

      audio.onended = function () {
        if (myToken !== playbackToken) return;
        playNext();
      };
      audio.onerror = function () {
        if (myToken !== playbackToken) return;
        // Skip a missing optional part cleanly instead of hanging playback
        playNext();
      };

      var p = audio.play();
      if (p && typeof p.then === 'function') {
        p.catch(function () {
          if (myToken !== playbackToken) return;
          currentAudio = null;
          if (session.ttsEnabled) {
            speakFallback(fallbackNe, fallbackEn);
          } else {
            session.audioStatus = 'Audio blocked by browser — tap Call or ↻ Replay.';
            emit();
          }
        });
      }
    }

    playNext();
  }

  function playPromptAudio(prompt) {
    stopAudio();
    if (!session.audioEnabled || session.state === STATES.IDLE) {
      session.audioStatus = session.audioEnabled ? 'Idle' : 'Audio muted (transcript active)';
      return;
    }

    if (DATA.HAS_AUDIO_CLIPS && Array.isArray(prompt.audioClips) && prompt.audioClips.length > 0) {
      playClipSequence(prompt.audioClips, prompt.audioLabel || prompt.title, prompt.textNe, prompt.textEn);
      return;
    }

    if (session.ttsEnabled) {
      speakFallback(prompt.textNe, prompt.textEn);
    } else {
      session.audioStatus = 'Transcript active.';
    }
  }

  function speakFallback(textNe, textEn) {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      session.audioStatus = 'Browser speech synthesis unavailable — transcript active.';
      return;
    }
    try {
      refreshVoices();
      var nepaliVoice = cachedVoices.find(function (v) { return /^ne/i.test(v.lang); });
      var useNepali = !!nepaliVoice;
      var utter = new SpeechSynthesisUtterance(useNepali ? textNe : textEn);
      if (useNepali) {
        utter.lang = nepaliVoice.lang;
        utter.voice = nepaliVoice;
      } else {
        var engVoice = cachedVoices.find(function (v) { return /^en(-|_)/i.test(v.lang); });
        utter.lang = engVoice ? engVoice.lang : 'en-US';
        if (engVoice) utter.voice = engVoice;
      }
      utter.rate = 0.96;

      var modeLabel = useNepali
        ? 'Nepali: ' + nepaliVoice.name
        : 'English TTS';
      session.audioStatus = 'Speaking via Browser TTS (' + modeLabel + ')';
      utter.onend = function () {
        if (session.state !== STATES.IDLE) {
          session.audioStatus = 'Finished speaking (' + modeLabel + ') — press ↻ to replay.';
          emit();
        }
      };
      utter.onerror = function (ev) {
        var errCode = ev && ev.error ? ev.error : '';
        if (errCode === 'canceled' || errCode === 'interrupted') return;
        session.audioStatus = 'Browser speech unavailable — transcript active.';
        emit();
      };
      window.speechSynthesis.speak(utter);
    } catch (e) {
      session.audioStatus = 'Speech fallback unavailable — transcript active.';
    }
  }

  // ---------- Numeric Keypad Validation ----------
  function parseKeypadNumber(rawInput, options) {
    var opts = options || {};
    var allowDecimal = opts.allowDecimal !== false;
    var min = typeof opts.min === 'number' ? opts.min : 0.01;
    var max = typeof opts.max === 'number' ? opts.max : 100000;
    var unitLabel = opts.unitLabel || '';

    var raw = String(rawInput || '').trim();
    if (!raw) {
      return { ok: false, error: 'Empty input. Enter digits' + (allowDecimal ? ' (* decimal)' : '') + ' then #.' };
    }
    if (!allowDecimal && raw.indexOf('*') !== -1) {
      return { ok: false, error: 'Whole numbers only (* not allowed).' };
    }
    if (raw.charAt(0) === '*') {
      return { ok: false, error: 'Start with a digit (e.g. 0*5#).' };
    }
    if (raw.charAt(raw.length - 1) === '*') {
      return { ok: false, error: 'Add digits after *.' };
    }
    var starCount = (raw.match(/\*/g) || []).length;
    if (starCount > 1) {
      return { ok: false, error: 'Only one decimal (*) allowed.' };
    }
    if (!/^[0-9]+(\*[0-9]+)?$/.test(raw)) {
      return { ok: false, error: 'Use digits 0–9' + (allowDecimal ? ' and one *' : '') + '.' };
    }
    var normalized = raw.replace('*', '.');
    if (allowDecimal && normalized.indexOf('.') !== -1 && normalized.split('.')[1].length > 2) {
      return { ok: false, error: 'Max 2 decimals (e.g. 2*25#).' };
    }
    var value = Number(normalized);
    if (!Number.isFinite(value) || value <= 0) {
      return { ok: false, error: 'Must be greater than 0.' };
    }
    if (value < min || value > max) {
      return { ok: false, error: 'Enter ' + min + '–' + max + (unitLabel ? ' ' + unitLabel : '') + '.' };
    }
    return { ok: true, value: allowDecimal ? Store.round2(value) : Math.round(value), display: normalized };
  }

  function formatBufferDisplay(raw) {
    if (!raw) return '_';
    return String(raw).replace(/\*/g, '.');
  }

  function getSuppliesByCategory(cat) {
    return Store.getState().supplies.filter(function (s) { return s.category === cat; });
  }

  function cropPartUrl(cropId) {
    return partUrl('crop_' + cropId);
  }

  function marketPartUrl(marketId) {
    return partUrl('mkt_' + marketId);
  }

  function supplyPartUrl(supplyId) {
    var key = SUPPLY_CLIP_MAP[supplyId];
    return key ? partUrl(key) : null;
  }

  function numParts(val) {
    return numberToClipKeys(val).map(partUrl);
  }

  // ---------- Prompt & Relevant-Only LCD Builder ----------
  function getPromptForCurrentState() {
    var caller = getCaller();
    var market = Store.getMarketById(session.marketId) || DATA.MARKETS[0];
    var crop = session.selectedCropId ? Store.getCropById(session.selectedCropId) : null;
    var supply = session.selectedSupplyId ? Store.getSupplyById(session.selectedSupplyId) : null;

    switch (session.state) {
      case STATES.IDLE:
        return {
          title: '',
          lcdKind: 'idle',
          lcdPrimary: session.dialBuffer || '—',
          lcdSub: caller ? caller.id + ' • ' + caller.status.toUpperCase() : 'Guest',
          lcdRows: ['Press Call (☏) to dial'],
          screenLines: ['Press Call (☏) to dial'],
          softLeft: 'Clear',
          softRight: 'Back',
          textNe: 'सिम्युलेटेड कल सुरु गर्न ' + DATA.SHORT_CODE + ' डायल गरी कल बटन थिच्नुहोस्।',
          textEn: 'Press Call to dial fictional short code ' + DATA.SHORT_CODE + '.',
          hint: 'Call starts • 0–9 edit code',
          audioClips: [],
          audioLabel: ''
        };

      case STATES.MAIN_MENU:
        return {
          title: 'मुख्य मेनु',
          lcdKind: 'menu',
          lcdRows: [
            '1. बजार मूल्य (Prices)',
            '2. उपज बिक्री (Sell)',
            '3. सामग्री (Supplies)',
            '4. सहयोग (Help)'
          ],
          screenLines: [
            '1. बजार मूल्य (Prices)',
            '2. उपज बिक्री (Sell)',
            '3. सामग्री (Supplies)',
            '4. सहयोग (Help)'
          ],
          softLeft: '9 Repeat',
          softRight: 'End',
          textNe: 'किसान साथीमा तपाईंलाई स्वागत छ। बजार मूल्य बुझ्न १ थिच्नुहोस्। कृषि उपज बिक्रीको लागि दर्ता गर्न २ थिच्नुहोस्। मल, बीउ तथा कृषि औजारको अनुरोध गर्न ३ थिच्नुहोस्। सहयोगका लागि ४ थिच्नुहोस्। पुनः सुन्न ९ थिच्नुहोस्।',
          textEn: 'Welcome to Kishan Sathi. Press 1 Prices, 2 Sell, 3 Supplies, 4 Help, 9 Repeat.',
          hint: '1 Prices • 2 Sell • 3 Supplies • 4 Help • 9 Repeat',
          audioClips: [STATIC_CLIPS.welcome],
          audioLabel: 'Main Menu (welcome.mp3)'
        };

      case STATES.PRICE_SELECT_CROP:
        return {
          title: market.nameNe + ' • बाली छान्नुहोस्',
          lcdKind: 'grid',
          lcdRows: [
            '1 आलु', '5 काउली',
            '2 गोलभेँडा', '6 धान',
            '3 प्याज', '7 गाजर',
            '4 बन्दा', '8 खुर्सानी'
          ],
          screenLines: [
            '1 आलु  5 काउली',
            '2 गोलभेँडा  6 धान',
            '3 प्याज  7 गाजर',
            '4 बन्दा  8 खुर्सानी'
          ],
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: 'कृपया बाली छान्नुहोस्। आलुको लागि १, गोलभेँडाको लागि २, प्याजको लागि ३, बन्दाको लागि ४, काउलीको लागि ५, धानको लागि ६, गाजरको लागि ७, र हरियो खुर्सानीको लागि ८ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Select crop for ' + market.label + ': 1 Potato, 2 Tomato, 3 Onion, 4 Cabbage, 5 Cauliflower, 6 Rice, 7 Carrot, 8 Chili. 0 Menu.',
          hint: '1–8 Crop • 0 Menu • 9 Repeat',
          audioClips: [STATIC_CLIPS.crop_select],
          audioLabel: 'Crop menu (1–8)'
        };

      case STATES.PRICE_RESULT: {
        var info = Store.getLatestPrice(session.marketId, session.selectedCropId || 'potato');
        var trendShort = info.trend === 'up' ? '▲ Rising' : info.trend === 'down' ? '▼ Falling' : '— Stable';
        var trendNe = info.trend === 'up' ? 'मूल्य बढेको छ।' : info.trend === 'down' ? 'मूल्य घटेको छ।' : 'मूल्य स्थिर छ।';
        var trendClip = info.trend === 'up' ? 'phr_trend_up' : info.trend === 'down' ? 'phr_trend_down' : 'phr_trend_stable';

        var priceClips = [
          marketPartUrl(info.market.id),
          cropPartUrl(info.crop.id),
          partUrl('phr_ko_mulya')
        ].concat(numParts(info.latestPrice)).concat([
          partUrl('phr_rupaiya_cha'),
          partUrl(trendClip),
          partUrl('phr_price_next')
        ]);

        return {
          title: info.market.nameNe + ' • ' + info.crop.nameNe,
          lcdKind: 'result',
          lcdPrimary: 'NPR ' + Store.formatNumber(info.latestPrice, 2) + ' / kg',
          lcdSub: info.crop.nameEn + ' • ' + trendShort,
          lcdRows: [
            info.latestDate,
            '1: अर्को बाली   0: मेनु'
          ],
          screenLines: [
            info.crop.nameEn + ' • ' + trendShort,
            'NPR ' + Store.formatNumber(info.latestPrice, 2) + ' / kg',
            info.latestDate,
            '1: अर्को बाली   0: मेनु'
          ],
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: info.market.nameNe + ' बजारमा ' + info.crop.nameNe + ' को नमुना मूल्य प्रति किलो ' + info.latestPrice + ' रुपैयाँ छ। ' + trendNe + ' अर्को बाली हेर्न १ र मुख्य मेनुको लागि ० थिच्नुहोस्।',
          textEn: info.market.label + ' — ' + info.crop.nameEn + ': ' + Store.formatNpr(info.latestPrice) + '/kg (' + trendShort + ', ' + info.latestDate + '). 1 Another • 0 Menu.',
          hint: '1 Another crop • 0 Menu • 9 Repeat',
          audioClips: priceClips,
          audioLabel: info.market.name + ' • ' + info.crop.nameEn + ' — NPR ' + info.latestPrice + '/kg'
        };
      }

      case STATES.SELL_UNVERIFIED:
        return {
          title: 'प्रमाणीकरण आवश्यक',
          lcdKind: 'info',
          lcdPrimary: caller ? caller.id : 'Guest',
          lcdSub: caller ? caller.status.toUpperCase() : 'UNVERIFIED',
          lcdRows: [
            'Verified account needed',
            '0: मुख्य मेनु'
          ],
          screenLines: [
            caller ? caller.id + ' (' + caller.status.toUpperCase() + ')' : 'Guest',
            'Verified account needed',
            '0: मुख्य मेनु'
          ],
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: 'कृषि उपज बिक्री वा सामग्री अनुरोध गर्न प्रमाणित किसान खाता आवश्यक छ। कृपया डेमो अधिकृत प्यानलबाट खाता स्वीकृत गर्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Only verified demo farmers can sell or request supplies. Current caller: ' + (caller ? caller.id + ' (' + caller.status + ')' : 'Guest') + '. Press 0 for Main Menu.',
          hint: '0 Menu • 9 Repeat',
          audioClips: [STATIC_CLIPS.unverified],
          audioLabel: 'Verification required'
        };

      case STATES.SELL_SELECT_CROP:
        return {
          title: 'बिक्री • बाली छान्नुहोस्',
          lcdKind: 'grid',
          lcdRows: [
            '1 आलु', '5 काउली',
            '2 गोलभेँडा', '6 धान',
            '3 प्याज', '7 गाजर',
            '4 बन्दा', '8 खुर्सानी'
          ],
          screenLines: [
            '1 आलु  5 काउली',
            '2 गोलभेँडा  6 धान',
            '3 प्याज  7 गाजर',
            '4 बन्दा  8 खुर्सानी'
          ],
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: 'कृपया बाली छान्नुहोस्। आलुको लागि १, गोलभेँडाको लागि २, प्याजको लागि ३, बन्दाको लागि ४, काउलीको लागि ५, धानको लागि ६, गाजरको लागि ७, र हरियो खुर्सानीको लागि ८ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Choose crop to list: 1 Potato, 2 Tomato, 3 Onion, 4 Cabbage, 5 Cauliflower, 6 Rice, 7 Carrot, 8 Chili. 0 Menu.',
          hint: '1–8 Crop • 0 Menu • 9 Repeat',
          audioClips: [STATIC_CLIPS.crop_select],
          audioLabel: 'Sell crop menu (1–8)'
        };

      case STATES.SELL_ENTER_QTY:
        return {
          title: (crop ? crop.nameNe + ' (' + crop.nameEn + ')' : 'बाली') + ' • परिमाण',
          lcdKind: 'input',
          lcdPrimary: formatBufferDisplay(session.inputBuffer) + ' kg',
          lcdSub: '* दशमलव   # पक्का',
          lcdRows: ['e.g. 1*5# = 1.5 kg'],
          screenLines: [
            (crop ? crop.nameNe + ' (' + crop.nameEn + ')' : '—'),
            formatBufferDisplay(session.inputBuffer) + ' kg',
            '* दशमलव   # पक्का'
          ],
          softLeft: 'Clear',
          softRight: 'Back',
          textNe: (crop ? crop.nameNe + '। ' : '') + 'तपाईं कति किलो बिक्री गर्न चाहनुहुन्छ? अंक थिच्नुहोस्। दशमलवको लागि स्टार र पूरा भएपछि ह्यास थिच्नुहोस्। उदाहरणको लागि, डेढ किलोको लागि एक, स्टार, पाँच, ह्यास थिच्नुहोस्।',
          textEn: 'Enter kg for ' + (crop ? crop.nameEn : 'crop') + '. Use * for decimal and # to confirm (1*5# = 1.5 kg).',
          hint: '0–9 Digits • * Decimal • # Confirm',
          audioClips: (crop ? [cropPartUrl(crop.id)] : []).concat([STATIC_CLIPS.enter_qty]),
          audioLabel: (crop ? crop.nameEn : 'Crop') + ' — enter quantity'
        };

      case STATES.SELL_ENTER_PRICE:
        return {
          title: (crop ? crop.nameNe : 'बाली') + ' • ' + Store.formatKg(session.quantityKg),
          lcdKind: 'input',
          lcdPrimary: 'NPR ' + formatBufferDisplay(session.inputBuffer) + '/kg',
          lcdSub: '* दशमलव   # पक्का',
          lcdRows: ['e.g. 50# = NPR 50/kg'],
          screenLines: [
            (crop ? crop.nameEn : '') + ' • ' + Store.formatKg(session.quantityKg),
            'NPR ' + formatBufferDisplay(session.inputBuffer) + ' / kg',
            '* दशमलव   # पक्का'
          ],
          softLeft: 'Clear',
          softRight: 'Back',
          textNe: (crop ? crop.nameNe + '। ' : '') + 'प्रति किलो कति रुपैयाँमा बिक्री गर्न चाहनुहुन्छ? रकम लेख्न अंक थिच्नुहोस् र पूरा भएपछि ह्यास थिच्नुहोस्।',
          textEn: 'Enter asking price in NPR/kg for ' + Store.formatKg(session.quantityKg) + ' ' + (crop ? crop.nameEn : '') + ', then press #.',
          hint: '0–9 Digits • * Decimal • # Confirm',
          audioClips: (crop ? [cropPartUrl(crop.id)] : []).concat([STATIC_CLIPS.enter_price]),
          audioLabel: (crop ? crop.nameEn : 'Crop') + ' — enter price/kg'
        };

      case STATES.SELL_REVIEW: {
        var estTotal = Store.round2((session.quantityKg || 0) * (session.pricePerKg || 0));
        var reviewClips = [partUrl('phr_tapai')]
          .concat(numParts(session.quantityKg))
          .concat([partUrl('phr_kilo'), cropPartUrl(session.selectedCropId), partUrl('phr_prati_kilo')])
          .concat(numParts(session.pricePerKg))
          .concat([partUrl('phr_rupaiya'), partUrl('phr_jamma')])
          .concat(numParts(estTotal))
          .concat([partUrl('phr_rupaiya'), partUrl('phr_review_confirm')]);

        return {
          title: 'विवरण जाँच • Review',
          lcdKind: 'result',
          lcdPrimary: 'NPR ' + Store.formatNumber(estTotal, 2),
          lcdSub: (crop ? crop.nameNe + ' • ' : '') + Store.formatKg(session.quantityKg) + ' @ ' + Store.formatNumber(session.pricePerKg, 2) + '/kg',
          lcdRows: [
            '1: दर्ता (Publish)   2: रद्द (Cancel)'
          ],
          screenLines: [
            (crop ? crop.nameNe + ' (' + crop.nameEn + ')' : '') + ' • ' + Store.formatKg(session.quantityKg),
            Store.formatNpr(session.pricePerKg) + '/kg',
            'Est. Total: ' + Store.formatNpr(estTotal),
            '1: दर्ता   2: रद्द'
          ],
          softLeft: '1 Publish',
          softRight: '2 Cancel',
          textNe: 'तपाईंले ' + Store.formatNumber(session.quantityKg, 2) + ' किलो ' + (crop ? crop.nameNe : '') + ', प्रति किलो ' + Store.formatNumber(session.pricePerKg, 2) + ' रुपैयाँ। जम्मा अनुमानित ' + Store.formatNumber(estTotal, 2) + ' रुपैयाँ। बिक्रीको लागि दर्ता गर्दै हुनुहुन्छ। पुष्टि गर्न १ र रद्द गर्न २ थिच्नुहोस्।',
          textEn: 'Review: ' + Store.formatKg(session.quantityKg) + ' ' + (crop ? crop.nameEn : '') + ' at ' + Store.formatNpr(session.pricePerKg) + '/kg = Est. Total ' + Store.formatNpr(estTotal) + '. Press 1 to publish or 2 to cancel.',
          hint: '1 Publish • 2 Cancel • 9 Repeat',
          audioClips: reviewClips,
          audioLabel: Store.formatKg(session.quantityKg) + ' ' + (crop ? crop.nameEn : '') + ' • NPR ' + estTotal
        };
      }

      case STATES.SELL_CONFIRMED: {
        var sum = session.lastListingSummary;
        return {
          title: '✓ दर्ता सफल भयो',
          lcdKind: 'result',
          lcdPrimary: sum ? 'NPR ' + Store.formatNumber(sum.totalNpr, 2) : 'Saved',
          lcdSub: sum ? sum.cropNe + ' • ' + Store.formatKg(sum.qty) : '',
          lcdRows: [
            'Ref: ' + (session.lastListingId || '—'),
            '0: मुख्य मेनु'
          ],
          screenLines: [
            sum ? sum.cropNe + ' • ' + Store.formatKg(sum.qty) : '',
            sum ? 'NPR ' + Store.formatNumber(sum.totalNpr, 2) : '',
            'Ref: ' + (session.lastListingId || '—'),
            '0: मुख्य मेनु'
          ],
          softLeft: '0 Menu',
          softRight: 'End',
          textNe: 'बधाई छ! तपाईंको कृषि उपज बिक्रीको लागि दर्ता भयो। यो तुरुन्तै वेबसाइटको बजारमा देखिनेछ। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Published (' + (session.lastListingId || '') + ') to the shared marketplace. Press 0 for Main Menu.',
          hint: '0 Menu • Hang Up • 9 Repeat',
          audioClips: [STATIC_CLIPS.success],
          audioLabel: 'Listing published'
        };
      }

      case STATES.SELL_CANCELLED:
        return {
          title: 'रद्द गरियो',
          lcdKind: 'info',
          lcdPrimary: 'Cancelled',
          lcdSub: 'Nothing saved',
          lcdRows: ['0: मुख्य मेनु'],
          screenLines: ['Cancelled', 'Nothing saved', '0: मुख्य मेनु'],
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: 'बिक्री दर्ता रद्द गरिएको छ। कुनै नयाँ विवरण सुरक्षित गरिएको छैन। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Listing cancelled. Nothing saved. Press 0 for Main Menu.',
          hint: '0 Menu • 9 Repeat',
          audioClips: [STATIC_CLIPS.cancelled],
          audioLabel: 'Listing cancelled'
        };

      case STATES.SUPPLY_CATEGORY:
        return {
          title: 'कृषि सामग्री • छान्नुहोस्',
          lcdKind: 'menu',
          lcdRows: [
            '1. मल (Fertilizers)',
            '2. बीउ (Seeds)',
            '3. औजार र सिँचाइ (Tools)'
          ],
          screenLines: [
            '1. मल (Fertilizers)',
            '2. बीउ (Seeds)',
            '3. औजार र सिँचाइ (Tools)'
          ],
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: 'सामग्री अनुरोध गर्न श्रेणी छान्नुहोस्। मलको लागि १, बीउको लागि २, र कृषि औजार तथा सिँचाइको लागि ३ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Choose category: 1 Fertilizers, 2 Seeds, 3 Tools & Irrigation. Press 0 for Main Menu.',
          hint: '1 Fertilizers • 2 Seeds • 3 Tools • 0 Menu',
          audioClips: [STATIC_CLIPS.supply_category],
          audioLabel: 'Supply categories'
        };

      case STATES.SUPPLY_ITEM: {
        var items = getSuppliesByCategory(session.selectedSupplyCategory);
        var lines = items.map(function (it, i) {
          return (i + 1) + '. ' + it.nameNe + ' — NPR ' + it.unitPriceNpr;
        });
        var itemClips = [partUrl('phr_choose')];
        items.forEach(function (it, i) {
          var sUrl = supplyPartUrl(it.id);
          if (sUrl) {
            itemClips.push(sUrl, partUrl('phr_ko_lagi'), partUrl('num_' + (i + 1)));
          }
        });
        itemClips.push(partUrl('phr_thichnuhos'));

        var neChoices = items.map(function (it, i) {
          return it.nameNe + ' को लागि ' + (i + 1);
        }).join(', ');
        var catTitle = session.selectedSupplyCategory === 'seeds'
          ? 'बीउ छान्नुहोस्'
          : session.selectedSupplyCategory === 'tools'
            ? 'औजार छान्नुहोस्'
            : 'मल छान्नुहोस्';
        return {
          title: catTitle,
          lcdKind: 'menu',
          lcdRows: lines,
          screenLines: lines,
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: 'कृपया छान्नुहोस्: ' + neChoices + ' थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: items.map(function (it, i) { return (i + 1) + ' ' + it.name + ' (NPR ' + it.unitPriceNpr + ')'; }).join(', ') + '. 0 Menu.',
          hint: '1–' + items.length + ' Item • 0 Menu • 9 Repeat',
          audioClips: itemClips,
          audioLabel: catTitle
        };
      }

      case STATES.SUPPLY_QTY: {
        var sClip = supply ? supplyPartUrl(supply.id) : null;
        return {
          title: supply ? supply.nameNe : 'संख्या',
          lcdKind: 'input',
          lcdPrimary: (session.inputBuffer || '_') + ' थान',
          lcdSub: supply ? 'NPR ' + supply.unitPriceNpr + ' / ' + supply.unit : '',
          lcdRows: ['# पक्का'],
          screenLines: [
            supply ? supply.nameNe : '',
            (session.inputBuffer || '_') + ' थान',
            '# पक्का'
          ],
          softLeft: 'Clear',
          softRight: 'Back',
          textNe: (supply ? supply.nameNe + '। ' : '') + 'तपाईंलाई कति थान चाहिन्छ? पूरा अंक थिचेर ह्यास थिच्नुहोस्।',
          textEn: 'Enter whole units of ' + (supply ? supply.name : 'item') + ', then press #.',
          hint: '0–9 Digits • # Confirm',
          audioClips: (sClip ? [sClip] : []).concat([STATIC_CLIPS.supply_qty]),
          audioLabel: (supply ? supply.name : 'Supply') + ' — enter quantity'
        };
      }

      case STATES.SUPPLY_REVIEW: {
        var supTotal = supply ? Store.round2((session.supplyQty || 0) * supply.unitPriceNpr) : 0;
        var srClips = [partUrl('phr_tapai')]
          .concat(numParts(session.supplyQty))
          .concat([partUrl('phr_thaan')]);
        var srUrl = supply ? supplyPartUrl(supply.id) : null;
        if (srUrl) srClips.push(srUrl);
        srClips = srClips
          .concat([partUrl('phr_jamma')])
          .concat(numParts(supTotal))
          .concat([partUrl('phr_rupaiya'), partUrl('phr_supply_confirm')]);

        return {
          title: 'अनुरोध पुष्टि • Review',
          lcdKind: 'result',
          lcdPrimary: 'NPR ' + Store.formatNumber(supTotal, 2),
          lcdSub: supply ? session.supplyQty + ' × ' + supply.nameNe : '',
          lcdRows: ['1: पुष्टि (Confirm)   2: रद्द (Cancel)'],
          screenLines: [
            supply ? session.supplyQty + ' × ' + supply.nameNe : '',
            'NPR ' + Store.formatNumber(supTotal, 2),
            '1: पुष्टि   2: रद्द'
          ],
          softLeft: '1 Confirm',
          softRight: '2 Cancel',
          textNe: 'तपाईंले ' + session.supplyQty + ' थान ' + (supply ? supply.nameNe : '') + '। जम्मा अनुमानित ' + supTotal + ' रुपैयाँ। अनुरोध गर्दै हुनुहुन्छ। पुष्टि गर्न १ र रद्द गर्न २ थिच्नुहोस्।',
          textEn: 'Review: ' + session.supplyQty + ' × ' + (supply ? supply.name : '') + ' = ' + Store.formatNpr(supTotal) + '. Press 1 to confirm or 2 to cancel.',
          hint: '1 Confirm • 2 Cancel • 9 Repeat',
          audioClips: srClips,
          audioLabel: (supply ? session.supplyQty + ' × ' + supply.name : 'Supply') + ' — NPR ' + supTotal
        };
      }

      case STATES.SUPPLY_CONFIRMED: {
        var os = session.lastOrderSummary;
        return {
          title: '✓ अनुरोध दर्ता भयो',
          lcdKind: 'result',
          lcdPrimary: os ? 'NPR ' + Store.formatNumber(os.totalNpr, 2) : 'Requested',
          lcdSub: os ? os.qty + ' × ' + os.nameNe : '',
          lcdRows: [
            'Ref: ' + (session.lastOrderId || '—'),
            '0: मुख्य मेनु'
          ],
          screenLines: [
            os ? os.qty + ' × ' + os.nameNe : '',
            os ? 'NPR ' + Store.formatNumber(os.totalNpr, 2) : '',
            'Ref: ' + (session.lastOrderId || '—'),
            '0: मुख्य मेनु'
          ],
          softLeft: '0 Menu',
          softRight: 'End',
          textNe: 'तपाईंको सामग्रीको नमुना अनुरोध सुरक्षित भयो। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Supply request ' + (session.lastOrderId || '') + ' saved. Press 0 for Main Menu.',
          hint: '0 Menu • Hang Up • 9 Repeat',
          audioClips: [STATIC_CLIPS.supply_success],
          audioLabel: 'Supply request saved'
        };
      }

      case STATES.ASSISTANCE:
        return {
          title: 'सहयोग • Help',
          lcdKind: 'info',
          lcdPrimary: DATA.SHORT_CODE,
          lcdSub: '* दशमलव   # पक्का',
          lcdRows: [
            '9: पुनः सुन्नुहोस्',
            '0: मुख्य मेनु'
          ],
          screenLines: [
            'Code: ' + DATA.SHORT_CODE,
            '* दशमलव   # पक्का',
            '9: Repeat   0: Menu'
          ],
          softLeft: '0 Menu',
          softRight: '9 Repeat',
          textNe: 'यो किसान साथीको ब्राउजर फोन सिम्युलेटर हो। यहाँको नम्बर पाँच पाँच पाँच पाँच पाँच काल्पनिक हो। बिक्री गर्दा दशमलवको लागि स्टार र पूरा भएपछि ह्यास थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।',
          textEn: 'Keypad simulator for fictional code ' + DATA.SHORT_CODE + '. Use * for decimal and # to confirm. Press 0 for Main Menu.',
          hint: '0 Menu • 9 Repeat',
          audioClips: [STATIC_CLIPS.assistance],
          audioLabel: 'Help & usage'
        };

      default:
        return {
          title: 'Kishan Sathi',
          lcdKind: 'idle',
          lcdPrimary: DATA.SHORT_CODE,
          lcdSub: '',
          lcdRows: ['Press Call (☏)'],
          screenLines: ['Press Call (☏)'],
          softLeft: 'Clear',
          softRight: 'Back',
          textNe: '',
          textEn: '',
          hint: '',
          audioClips: [],
          audioLabel: ''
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
    logLine('System', (prompt.title || prompt.lcdPrimary || nextState) + ' — ' + prompt.textEn);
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
      logLine('Caller', 'Caller switched to ' + (callerId === 'guest' ? 'Guest' : callerId));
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
    clearTransientInputs();
    session.lastListingId = null;
    session.lastOrderId = null;
    session.lastListingSummary = null;
    session.lastOrderSummary = null;
    if (!session.dialBuffer) session.dialBuffer = DATA.SHORT_CODE;
    startCallTimer();
    var caller = getCaller();
    logLine('Call', 'Dialed ' + session.dialBuffer + ' as ' + (caller ? caller.id + ' (' + caller.status + ')' : 'Guest'));
    transitionTo(STATES.MAIN_MENU, '', 'info');
  }

  function hangUp() {
    stopAudio();
    stopCallTimer();
    clearTransientInputs();
    session.dialBuffer = DATA.SHORT_CODE;
    session.state = STATES.IDLE;
    session.feedbackMessage = '';
    session.feedbackTone = 'info';
    session.audioStatus = 'Idle';
    logLine('Call', 'Call ended.');
    emit();
  }

  function replayPrompt() {
    if (session.state === STATES.IDLE) {
      startCall();
      return;
    }
    var prompt = getPromptForCurrentState();
    session.feedbackMessage = '';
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
    } else if (session.state !== STATES.MAIN_MENU) {
      clearTransientInputs();
      transitionTo(STATES.MAIN_MENU);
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
      session.feedbackMessage = '';
      emit();
    } else if (session.state !== STATES.MAIN_MENU) {
      clearTransientInputs();
      transitionTo(STATES.MAIN_MENU);
    } else {
      replayPrompt();
    }
  }

  function handleInvalidKey(key, extraHint) {
    session.feedbackMessage = 'Invalid: ' + key + (extraHint ? ' (' + extraHint + ')' : '');
    session.feedbackTone = 'error';
    logLine('System', 'Invalid key "' + key + '" in ' + session.state);
    emit();
  }

  function pressKey(rawKey) {
    var key = String(rawKey);
    if (!/^[0-9*#]$/.test(key)) return;

    playDtmf(key);

    if (session.state === STATES.IDLE) {
      if (key === '#') {
        startCall();
        return;
      }
      if (session.dialBuffer.length < 10) {
        session.dialBuffer += key;
      }
      session.feedbackMessage = '';
      emit();
      return;
    }

    logLine('Key', 'Pressed ' + key);

    if (session.state === STATES.SELL_ENTER_QTY) {
      if (key === '#') {
        var qtyCheck = parseKeypadNumber(session.inputBuffer, { allowDecimal: true, min: 0.01, max: 100000, unitLabel: 'kg' });
        if (!qtyCheck.ok) {
          session.feedbackMessage = qtyCheck.error;
          session.feedbackTone = 'error';
          emit();
          return;
        }
        session.quantityKg = qtyCheck.value;
        session.inputBuffer = '';
        transitionTo(STATES.SELL_ENTER_PRICE);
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
        var priceCheck = parseKeypadNumber(session.inputBuffer, { allowDecimal: true, min: 0.01, max: 100000, unitLabel: 'NPR/kg' });
        if (!priceCheck.ok) {
          session.feedbackMessage = priceCheck.error;
          session.feedbackTone = 'error';
          emit();
          return;
        }
        session.pricePerKg = priceCheck.value;
        session.inputBuffer = '';
        transitionTo(STATES.SELL_REVIEW);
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
        var supQtyCheck = parseKeypadNumber(session.inputBuffer, { allowDecimal: false, min: 1, max: 500, unitLabel: 'units' });
        if (!supQtyCheck.ok) {
          session.feedbackMessage = supQtyCheck.error;
          session.feedbackTone = 'error';
          emit();
          return;
        }
        session.supplyQty = supQtyCheck.value;
        session.inputBuffer = '';
        transitionTo(STATES.SUPPLY_REVIEW);
        return;
      }
      if (session.inputBuffer.length < 5) {
        session.inputBuffer += key;
        session.feedbackMessage = '';
      }
      emit();
      return;
    }

    if (key === '9') {
      replayPrompt();
      return;
    }
    if (key === '0' && session.state !== STATES.MAIN_MENU) {
      clearTransientInputs();
      transitionTo(STATES.MAIN_MENU);
      return;
    }

    switch (session.state) {
      case STATES.MAIN_MENU:
        if (key === '1') transitionTo(STATES.PRICE_SELECT_CROP);
        else if (key === '2') {
          var sellCaller = getCaller();
          if (!sellCaller || sellCaller.status !== 'verified') transitionTo(STATES.SELL_UNVERIFIED);
          else transitionTo(STATES.SELL_SELECT_CROP);
        } else if (key === '3') {
          var supCaller = getCaller();
          if (!supCaller || supCaller.status !== 'verified') transitionTo(STATES.SELL_UNVERIFIED);
          else transitionTo(STATES.SUPPLY_CATEGORY);
        } else if (key === '4') transitionTo(STATES.ASSISTANCE);
        else handleInvalidKey(key, '1–4 or 9');
        break;

      case STATES.PRICE_SELECT_CROP: {
        var priceCrop = Store.getCropByKeypad(key);
        if (!priceCrop) {
          handleInvalidKey(key, '1–8 or 0');
          return;
        }
        session.selectedCropId = priceCrop.id;
        transitionTo(STATES.PRICE_RESULT);
        break;
      }

      case STATES.PRICE_RESULT:
        if (key === '1') transitionTo(STATES.PRICE_SELECT_CROP);
        else handleInvalidKey(key, '1 or 0');
        break;

      case STATES.SELL_SELECT_CROP: {
        var sellCrop = Store.getCropByKeypad(key);
        if (!sellCrop) {
          handleInvalidKey(key, '1–8 or 0');
          return;
        }
        session.selectedCropId = sellCrop.id;
        session.inputBuffer = '';
        transitionTo(STATES.SELL_ENTER_QTY);
        break;
      }

      case STATES.SELL_REVIEW:
        if (key === '1') {
          if (session.isSubmitting) return;
          session.isSubmitting = true;
          var caller = getCaller();
          var cropObj = Store.getCropById(session.selectedCropId);
          var qtyVal = session.quantityKg;
          var result = Store.addListing({
            farmerId: caller ? caller.id : null,
            cropId: session.selectedCropId,
            quantityKg: qtyVal,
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
          session.lastListingSummary = {
            cropNe: cropObj ? cropObj.nameNe : session.selectedCropId,
            qty: qtyVal,
            totalNpr: result.totalNpr
          };
          clearTransientInputs();
          transitionTo(STATES.SELL_CONFIRMED);
        } else if (key === '2') {
          clearTransientInputs();
          transitionTo(STATES.SELL_CANCELLED);
        } else {
          handleInvalidKey(key, '1 or 2');
        }
        break;

      case STATES.SUPPLY_CATEGORY:
        if (key === '1') { session.selectedSupplyCategory = 'fertilizer'; transitionTo(STATES.SUPPLY_ITEM); }
        else if (key === '2') { session.selectedSupplyCategory = 'seeds'; transitionTo(STATES.SUPPLY_ITEM); }
        else if (key === '3') { session.selectedSupplyCategory = 'tools'; transitionTo(STATES.SUPPLY_ITEM); }
        else handleInvalidKey(key, '1–3 or 0');
        break;

      case STATES.SUPPLY_ITEM: {
        var list = getSuppliesByCategory(session.selectedSupplyCategory);
        var idx = parseInt(key, 10) - 1;
        if (isNaN(idx) || idx < 0 || idx >= list.length) {
          handleInvalidKey(key, '1–' + list.length + ' or 0');
          return;
        }
        session.selectedSupplyId = list[idx].id;
        session.inputBuffer = '';
        transitionTo(STATES.SUPPLY_QTY);
        break;
      }

      case STATES.SUPPLY_REVIEW:
        if (key === '1') {
          if (session.isSubmitting) return;
          session.isSubmitting = true;
          var sCaller = getCaller();
          var supObj = Store.getSupplyById(session.selectedSupplyId);
          var sQty = session.supplyQty;
          var orderRes = Store.createOrder({
            farmerId: sCaller ? sCaller.id : null,
            supplyId: session.selectedSupplyId,
            quantity: sQty,
            source: 'ivr'
          });
          if (!orderRes.ok) {
            session.isSubmitting = false;
            transitionTo(STATES.SELL_UNVERIFIED, orderRes.error, 'error');
            return;
          }
          session.lastOrderId = orderRes.order.id;
          session.lastOrderSummary = {
            nameNe: supObj ? supObj.nameNe : session.selectedSupplyId,
            qty: sQty,
            totalNpr: orderRes.totalNpr
          };
          clearTransientInputs();
          transitionTo(STATES.SUPPLY_CONFIRMED);
        } else if (key === '2') {
          clearTransientInputs();
          transitionTo(STATES.MAIN_MENU);
        } else {
          handleInvalidKey(key, '1 or 2');
        }
        break;

      default:
        handleInvalidKey(key, '0 or 9');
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
      callTimer: formatTimer(session.callSeconds),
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
    numberToClipKeys: numberToClipKeys,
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
