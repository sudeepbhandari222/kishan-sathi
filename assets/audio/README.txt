# Kishan Sathi (किसान साथी) — Optional Nepali IVR Audio Prompts

This folder is ready for original team-recorded Nepali voice prompts (MP3 or WAV).
No external audio APIs or remote files are used.

The IVR simulator (`js/ivr.js`) works completely offline using readable Nepali +
English transcripts even when these files are absent. After you add recordings
using the exact filenames below, open `js/data.js` and change
`HAS_AUDIO_CLIPS = false` to `HAS_AUDIO_CLIPS = true`. The simulator will then
automatically play them after a user starts a simulated call and cancel previous
audio on state changes (avoiding unnecessary 404 console errors when clips are absent).

## Suggested Static Prompt Filenames

- `welcome.mp3` — Main menu welcome:
  "किसान साथीमा तपाईंलाई स्वागत छ। बजार मूल्य बुझ्न १ थिच्नुहोस्। कृषि उपज बिक्रीको लागि दर्ता गर्न २ थिच्नुहोस्। मल तथा बीउको अनुरोध गर्न ३ थिच्नुहोस्। सहयोगका लागि ४ थिच्नुहोस्।"
- `crop_select.mp3` — Crop selection menu:
  "आलुको लागि १, गोलभेँडाको लागि २, प्याजको लागि ३, बन्दाको लागि ४, काउलीको लागि ५, धानको लागि ६ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।"
- `enter_qty.mp3` — Sale quantity instruction:
  "तपाईं कति किलो बिक्री गर्न चाहनुहुन्छ? अंक थिच्नुहोस्। दशमलवको लागि स्टार र पूरा भएपछि ह्यास थिच्नुहोस्।"
- `enter_price.mp3` — Sale price instruction:
  "प्रति किलो कति रुपैयाँमा बिक्री गर्न चाहनुहुन्छ? रकम लेख्न अंक थिच्नुहोस् र पूरा भएपछि ह्यास थिच्नुहोस्।"
- `review_prompt.mp3` — Generic confirmation reminder (do NOT record fake dynamic prices):
  "कृपया स्क्रिनमा देखाइएको विवरण जाँच गर्नुहोस्। पुष्टि गर्न १ र रद्द गर्न २ थिच्नुहोस्।"
- `success.mp3` — Listing confirmation:
  "तपाईंको कृषि उपज बिक्रीको लागि दर्ता भयो। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।"
- `supply_category.mp3` — Supply category prompt:
  "मलको लागि १ र बीउको लागि २ थिच्नुहोस्। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।"
- `assistance.mp3` — Assistance / simulation notice:
  "यो किसान साथीको ब्राउजर फोन सिम्युलेटर हो। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।"
- `unverified.mp3` — Pending/guest notice:
  "बिक्री वा मल अनुरोध गर्न प्रमाणित किसान खाता आवश्यक छ। मुख्य मेनुमा फर्कन ० थिच्नुहोस्।"
