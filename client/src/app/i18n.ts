// Bilingual copy deck — Hindi (Devanagari) default with English toggle (UI/UX §8, SRS FR-55, NFR-15).

import type { FieldKey, Lang, VisitType } from '../core/types';

export interface Copy {
  app_name: string;
  demo_banner: string;
  offline_banner: string;
  offline_save_ok: string;
  offline_note: string;
  tab_home: string;
  tab_records: string;
  tab_supervisor: string;
  tab_settings: string;
  home_title: string;
  due_title: string;
  empty_today: string;
  mic_hint: string;
  sample_phrases_btn: string;
  speak_reminders: string;
  listening: string;
  stop_listening: string;
  processing: string;
  silence: string;
  low_conf: string;
  nothing_parsed: string;
  quiet_spot: string;
  confirm_title: string;
  confirm_q: string;
  yes: string;
  no: string;
  back: string;
  cancel: string;
  retry: string;
  skip: string;
  save: string;
  done: string;
  saved: string;
  sync_pending: string;
  synced_sim: string;
  sync_now_btn: string;
  sync_done_toast: string;
  sync_sim_note: string;
  incentive_title: string;
  incentive_note: string;
  add_optional: string;
  listening_pause_tip: string;
  tap_to_correct: string;
  speak_one_change: string;
  listening_confirm: string;
  reading_back: string;
  repeat_audio: string;
  no_hindi_voice_note: string;
  answer_unclear: string;
  confirm_unclear: string;
  ask_correction_banner: string;
  ask_correction_spoken: string;
  discard_redo: string;
  danger_general: string;
  danger_bp: string;
  not_medical_advice: string;
  key_not_set: string;
  llm_active: string;
  unsupported: string;
  mic_denied: string;
  network_err: string;
  mic_silent: string;
  stt_busy: string;
  mic_starting: string;
  mic_on: string;
  mic_hearing: string;
  mic_quiet_warn: string;
  mic_transcribing: string;
  mic_noisy_warn: string;
  speech_box_placeholder: string;
  speech_box_hearing: string;
  missing_placeholder: string;
  uncertain_badge: string;
  fallback_title: string;
  fallback_continue: string;
  manual_type_label: string;
  manual_name_label: string;
  manual_name_placeholder: string;
  manual_bp_label: string;
  manual_month_label: string;
  manual_day_label: string;
  manual_age_label: string;
  manual_date_label: string;
  type_voice_sim: string;
  type_voice_placeholder: string;
  send: string;
  // Records & views
  records_title: string;
  filter_all: string;
  filter_today: string;
  filter_due: string;
  filter_danger: string;
  view_list: string;
  view_register: string;
  view_form: string;
  export_csv: string;
  print_btn: string;
  delete_btn: string;
  edit_btn: string;
  confirm_delete: string;
  example_layout_note: string;
  original_transcript: string;
  next_scheduled: string;
  // Supervisor
  supervisor_title: string;
  demo_data_badge: string;
  stat_visits: string;
  stat_overdue: string;
  stat_danger: string;
  by_worker: string;
  overdue_visits: string;
  danger_cases: string;
  none_found: string;
  // Settings
  settings_title: string;
  language_label: string;
  sample_section: string;
  sample_desc: string;
  voice_test_section: string;
  voice_test_btn: string;
  voice_test_sentence: string;
  voice_hi_ok: string;
  voice_hi_missing: string;
  llm_section: string;
  llm_toggle: string;
  debug_section: string;
  debug_toggle: string;
  hands_free_section: string;
  hands_free_toggle: string;
  outputs_ready_title: string;
  out_register: string;
  out_form: string;
  out_dashboard: string;
  back_home: string;
  reset_demo: string;
  reset_done: string;
  about_section: string;
  about_text: string;
  privacy_note: string;
  storage_fallback_warn: string;
}

export const LANG_OPTIONS: Array<{ code: Lang; short: string; label: string }> = [
  { code: 'hi', short: 'हिं', label: 'हिंदी' },
  { code: 'mr', short: 'मरा', label: 'मराठी' },
  { code: 'bn', short: 'বাং', label: 'বাংলা' },
  { code: 'en', short: 'EN', label: 'English' },
];

const HI_COPY: Copy = {
    app_name: 'आशा आवाज़',
    demo_banner: 'डेमो — नकली डेटा (असली मरीज़ का डेटा न डालें)',
    offline_banner: 'ऑफ़लाइन — सेव और देखना चालू है',
    offline_save_ok: 'बिना इंटरनेट सेव हो जाएगा',
    offline_note: 'आवाज़ पहचानने के लिए इंटरनेट चाहिए',
    tab_home: 'आज',
    tab_records: 'रजिस्टर',
    tab_supervisor: 'सुपरवाइज़र',
    tab_settings: 'सेटिंग',
    home_title: 'आज की विज़िट',
    due_title: 'बाकी / देर से विज़िट',
    empty_today: 'आज की कोई विज़िट नहीं। माइक दबाकर शुरू करें।',
    mic_hint: 'बोलने के लिए दबाएँ',
    sample_phrases_btn: 'नमूना वाक्य आज़माएँ',
    speak_reminders: 'बाकी विज़िट सुनें',
    listening: 'बोलिए, हम सुन रहे हैं',
    stop_listening: '✓ बोल दिया — रोकें',
    processing: 'समझ रहे हैं…',
    silence: 'कुछ सुनाई नहीं दिया। बोलिए।',
    low_conf: 'आवाज़ साफ़ नहीं आई, दोबारा बोलिए',
    nothing_parsed: 'समझ नहीं आया, दोबारा बोलिए',
    quiet_spot: 'थोड़ी शांत जगह पर जाकर बोलिए, या नीचे बटन दबाएँ',
    confirm_title: 'जाँच कीजिए',
    confirm_q: 'सही है?',
    yes: 'हाँ',
    no: 'नहीं',
    back: 'वापस',
    cancel: 'रद्द करें',
    retry: 'दोबारा बोलिए',
    skip: 'छोड़ें',
    save: 'सेव करें',
    done: 'हो गया',
    saved: 'सेव हो गया',
    sync_pending: 'सिंक बाकी है',
    synced_sim: 'सिंक (नकली)',
    sync_now_btn: 'सिंक करें (डेमो)',
    sync_done_toast: 'रिकॉर्ड सिंक हो गए (v1 डेमो सिमुलेशन)',
    sync_sim_note: 'v1 में सिंक केवल डेमो स्थिति है; डेटा सिर्फ़ आपके फ़ोन/ब्राउज़र में रहता है।',
    incentive_title: 'HBNC / HBYC प्रोत्साहन प्रगति',
    incentive_note: 'NHM प्रोत्साहन 6 HBNC या 5 HBYC विज़िट पर आधारित हैं (डेमो ट्रैकिंग)।',
    add_optional: '+ जोड़ें:',
    listening_pause_tip: 'बोलने के ~2 सेकंड बाद अपने-आप रुकेगा — शोर में बोलकर तुरंत "बोल दिया — रोकें" दबाएँ',
    tap_to_correct: 'बदलने के लिए किसी भी पंक्ति पर दबाएँ',
    speak_one_change: 'एक चीज़ बदलने के लिए बोलिए (जैसे "नहीं, 140")',
    listening_confirm: '"हाँ", "नहीं" या सुधार बोलिए…',
    reading_back: 'पढ़कर सुना रहे हैं…',
    repeat_audio: 'फिर से सुनें',
    no_hindi_voice_note: 'इस ब्राउज़र में हिंदी आवाज़ नहीं है — ऊपर लिखा पढ़कर जाँच करें।',
    answer_unclear: 'समझ नहीं आया। कृपया फिर बोलिए या नीचे चुनें।',
    confirm_unclear: 'समझ नहीं आया — "हाँ", "नहीं", या "नहीं, 140" बोलिए।',
    ask_correction_banner: 'क्या बदलना है? बोलिए (जैसे: "BP 140", "140", "8वाँ महीना", "20 तारीख") या ऊपर किसी भी खाने पर दबाएँ।',
    ask_correction_spoken: 'ठीक है, क्या बदलना है? बोलिए, या ऊपर किसी खाने पर दबाएँ।',
    discard_redo: 'रद्द करें व फिर से बोलें',
    danger_general: 'सावधान: ख़तरे का संकेत। तुरंत ANM को बताएँ।',
    danger_bp: 'सावधान: BP ज़्यादा है। तुरंत ANM को बताएँ।',
    not_medical_advice: 'यह डॉक्टर की सलाह या निदान नहीं है — केवल ANM को बताने के लिए संकेत है।',
    key_not_set: 'यह सुविधा बंद है (key not set)',
    llm_active: 'LLM सहायता चालू है',
    unsupported: 'इस ब्राउज़र में आवाज़ पहचान नहीं चलती। नमूना वाक्य आज़माएँ।',
    mic_denied: 'माइक की अनुमति नहीं मिली। ब्राउज़र में अनुमति दें या नमूना वाक्य आज़माएँ।',
    network_err: 'इस ब्राउज़र की आवाज़ सेवा नहीं जुड़ पाई (Brave या इन-ऐप ब्राउज़र में ऐसा होता है)। लाइव माइक के लिए Google Chrome / Edge में खोलें, या नीचे नमूना वाक्य आज़माएँ।',
  mic_silent: 'माइक चालू हुआ, पर कोई आवाज़ नहीं आई। माइक म्यूट तो नहीं? एड्रेस बार के 🎤 आइकन से सही माइक चुनें, फिर दोबारा बोलें।',
  stt_busy: 'सर्वर STT अभी व्यस्त था — अब की-लेस ब्राउज़र माइक अपने-आप चालू है। कृपया एक बार फिर माइक दबाकर बोलिए, या नीचे नमूना वाक्य आज़माएँ।',
  mic_starting: 'माइक शुरू हो रहा है…',
  mic_on: '🎤 माइक चालू है — अब बोलिए',
  mic_hearing: '🟢 आवाज़ आ रही है…',
  mic_quiet_warn: '⚠️ माइक से आवाज़ नहीं आ रही — माइक म्यूट या गलत माइक चुना हो सकता है',
  mic_transcribing: '⏳ आवाज़ समझ रहे हैं…',
  mic_noisy_warn: '🔊 शोर ज़्यादा है — बोलने के बाद तुरंत नीचे "बोल दिया — रोकें" दबाएँ',
  speech_box_placeholder: 'बोलना शुरू करें — बोलते ही शब्द यहाँ दिखेंगे…',
  speech_box_hearing: '🎙️ आपकी आवाज़ सुन रहे हैं — शब्द यहाँ आ रहे हैं…',
    missing_placeholder: '— बताइए —',
    uncertain_badge: 'जाँचें',
    fallback_title: 'बटन से जानकारी भरें',
    fallback_continue: 'जाँच कार्ड देखें',
    manual_type_label: 'विज़िट का प्रकार चुनें',
    manual_name_label: 'मरीज़ का नाम',
    manual_name_placeholder: 'जैसे: सुनीता',
    manual_bp_label: 'BP (जैसे 140/90)',
    manual_month_label: 'गर्भ का महीना (1–9, 10 = तय तारीख़ पार)',
    manual_day_label: 'नवजात दिन (1, 3, 7, 14, 21, 28, 42)',
    manual_age_label: 'बच्चे की उम्र (महीने)',
    manual_date_label: 'अगली विज़िट की तारीख़',
    type_voice_sim: 'बिना माइक के बोलने का अभ्यास (टेस्ट)',
    type_voice_placeholder: 'जैसे: नहीं, 140  या  हाँ',
    send: 'भेजें',
    records_title: 'रजिस्टर और रिकॉर्ड',
    filter_all: 'सभी',
    filter_today: 'आज',
    filter_due: 'बाकी / देर',
    filter_danger: 'ख़तरा',
    view_list: 'सूची',
    view_register: 'रजिस्टर दृश्य',
    view_form: 'ऐप फ़ॉर्म दृश्य',
    export_csv: 'CSV डाउनलोड',
    print_btn: 'प्रिंट',
    delete_btn: 'हटाएँ',
    edit_btn: 'बदलें',
    confirm_delete: 'क्या यह रिकॉर्ड हटाना है?',
    example_layout_note: 'यह v1 का सामान्य उदाहरण रूप है, किसी राज्य का आधिकारिक सरकारी फ़ॉर्म नहीं।',
    original_transcript: 'बोला गया वाक्य',
    next_scheduled: 'अगला तय चरण',
    supervisor_title: 'सुपरवाइज़र डैशबोर्ड',
    demo_data_badge: 'डेमो डेटा',
    stat_visits: 'विज़िट',
    stat_overdue: 'देर से',
    stat_danger: 'ख़तरे',
    by_worker: 'आशा के अनुसार',
    overdue_visits: 'देर से बाकी विज़िट',
    danger_cases: 'ख़तरे के संकेत',
    none_found: 'अभी कोई नहीं',
    settings_title: 'सेटिंग',
    language_label: 'भाषा / Language',
    sample_section: 'नमूना वाक्य (बिना माइक के आज़माएँ)',
    sample_desc: 'किसी भी वाक्य पर दबाएँ — वही पूरा प्रोसेस चलेगा।',
    voice_test_section: 'आवाज़ जाँच (बोलकर सुनाना)',
    voice_test_btn: 'सुनिए',
    voice_test_sentence: 'नमस्ते, आशा आवाज़ तैयार है। सुनीता बेन, सातवाँ महीना, बीपी एक सौ पचास बाई पचानवे।',
    voice_hi_ok: 'हिंदी आवाज़ उपलब्ध है',
    voice_hi_missing: 'इस डिवाइस में हिंदी आवाज़ नहीं मिली — स्क्रीन पर पढ़कर जाँच दिखेगी।',
    llm_section: 'वैकल्पिक LLM सहायता',
    llm_toggle: 'यदि key सेट हो तो LLM से मदद लें',
    debug_section: 'डेवलपर डिबग पैनल',
    debug_toggle: 'ट्रांसक्रिप्ट और JSON दिखाएँ',
    hands_free_section: 'हैंड्स-फ़्री आवाज़ मोड',
    hands_free_toggle: '"सही है?" सुनने के बाद माइक अपने-आप खुले',
    outputs_ready_title: '1 आवाज़ → 3 रिकॉर्ड तैयार',
    out_register: 'रजिस्टर पंक्ति',
    out_form: 'ऐप फ़ॉर्म',
    out_dashboard: 'सुपरवाइज़र डैशबोर्ड',
    back_home: 'होम पर जाएँ',
    reset_demo: '8 डेमो रिकॉर्ड फिर से लाएँ',
    reset_done: 'डेमो डेटा रीसेट हो गया।',
    about_section: 'जानकारी और सीमाएँ',
    about_text: 'आशा आवाज़ (v1.0 प्रोटोटाइप) — टीम न्यूरल नाइट्स। यह केवल नकली डेटा वाला हैकथॉन प्रोटोटाइप है।',
    privacy_note: 'नोट: Chrome की आवाज़ पहचान ऑडियो को ब्राउज़र प्रदाता के सर्वर पर भेजती है। असली स्वास्थ्य डेटा के लिए DPDP Act 2023 के अनुरूप व्यवस्था ज़रूरी है।',
    storage_fallback_warn: 'प्राइवेट मोड: डेटा केवल इस सत्र तक अस्थायी रूप से सुरक्षित है।',
};

const EN_COPY: Copy = {
    app_name: 'ASHA Awaaz',
    demo_banner: 'Demo — fake data (do not enter real patient info)',
    offline_banner: 'Offline — saving and viewing still work',
    offline_save_ok: 'Saved locally without internet',
    offline_note: 'Speech recognition needs internet',
    tab_home: 'Today',
    tab_records: 'Register',
    tab_supervisor: 'Supervisor',
    tab_settings: 'Settings',
    home_title: "Today's visits",
    due_title: 'Due & overdue visits',
    empty_today: "No visits recorded today. Press the mic to start.",
    mic_hint: 'Press to speak',
    sample_phrases_btn: 'Try sample phrases',
    speak_reminders: 'Hear due reminders',
    listening: 'Speak, we are listening',
    stop_listening: '✓ Done Speaking',
    processing: 'Understanding…',
    silence: "Didn't hear anything. Please speak.",
    low_conf: "Couldn't hear clearly, please repeat",
    nothing_parsed: "Couldn't understand that, please repeat",
    quiet_spot: 'Move somewhere quieter and speak, or use the buttons below',
    confirm_title: 'Please confirm',
    confirm_q: 'Is this correct?',
    yes: 'Yes',
    no: 'No',
    back: 'Back',
    cancel: 'Cancel',
    retry: 'Speak again',
    skip: 'Skip',
    save: 'Save',
    done: 'Done',
    saved: 'Saved',
    sync_pending: 'Sync pending',
    synced_sim: 'Synced (demo)',
    sync_now_btn: 'Sync now (demo)',
    sync_done_toast: 'records marked synced (v1 simulated)',
    sync_sim_note: 'Sync is simulated in v1; records stay only on your browser/device.',
    incentive_title: 'HBNC / HBYC Incentive Progress',
    incentive_note: 'NHM incentives rely on completing 6 HBNC or 5 HBYC visits (demo tracker).',
    add_optional: '+ Add:',
    listening_pause_tip: 'Auto-submits ~2 s after you finish — in a noisy room, tap "Done Speaking" right away',
    tap_to_correct: 'Tap any row to correct that field',
    speak_one_change: 'Speak to fix one field (e.g. "nahin, 140")',
    listening_confirm: 'Say "haan", "nahin", or a correction…',
    reading_back: 'Reading summary aloud…',
    repeat_audio: 'Play again',
    no_hindi_voice_note: 'No Hindi voice found in this browser — review the summary above.',
    answer_unclear: "Didn't catch that. Please repeat or pick below.",
    confirm_unclear: 'Not understood — say "haan", "nahin", or "nahin, 140".',
    ask_correction_banner: 'What should I change? Speak the fix (e.g. "BP 140", "140", "8th month", "20 tarikh") or tap any field above.',
    ask_correction_spoken: 'Okay, what should I change? Speak the correction or tap any field.',
    discard_redo: 'Discard & record again',
    danger_general: 'Warning: possible danger sign. Tell the ANM immediately.',
    danger_bp: 'Warning: BP is high. Tell the ANM immediately.',
    not_medical_advice: 'Not medical advice or diagnosis — prompt to contact the ANM only.',
    key_not_set: 'This feature is off (key not set)',
    llm_active: 'Optional LLM assist active',
    unsupported: "Speech recognition isn't available in this browser. Try sample phrases.",
    mic_denied: 'Microphone permission was denied. Allow mic access or try sample phrases.',
    network_err: 'Browser speech service could not connect (common in embedded preview tabs or Brave). Open in Google Chrome / Edge for live mic, or try sample phrases below.',
  mic_silent: 'The mic turned on but picked up no sound. Is it muted? Pick the right microphone from the 🎤 icon in the address bar, then try again.',
  stt_busy: 'Server STT was busy (rate limit) — auto-switched to keyless Browser Mic. Tap the mic once to speak again, or try any sample phrase below.',
  mic_starting: 'Starting microphone…',
  mic_on: '🎤 Mic is on — speak now',
  mic_hearing: '🟢 Hearing you…',
  mic_quiet_warn: '⚠️ No sound from the mic — it may be muted or the wrong mic is selected',
  mic_transcribing: '⏳ Transcribing your voice…',
  mic_noisy_warn: '🔊 Background noise detected — tap "Done Speaking" right after talking',
  speech_box_placeholder: 'Start speaking — words will appear here as you speak…',
  speech_box_hearing: '🎙️ Hearing your voice — live words coming in…',
    missing_placeholder: '— please tell —',
    uncertain_badge: 'Check',
    fallback_title: 'Enter details with large buttons',
    fallback_continue: 'Review confirm card',
    manual_type_label: 'Choose visit type',
    manual_name_label: 'Patient name',
    manual_name_placeholder: 'e.g. Sunita',
    manual_bp_label: 'BP (e.g. 140/90)',
    manual_month_label: 'Pregnancy month (1–9, 10 = Post-term)',
    manual_day_label: 'Newborn day (1, 3, 7, 14, 21, 28, 42)',
    manual_age_label: 'Child age (months)',
    manual_date_label: 'Next visit date',
    type_voice_sim: 'Test voice reply without mic',
    type_voice_placeholder: 'e.g. nahin, 140  or  haan',
    send: 'Send',
    records_title: 'Records & Register',
    filter_all: 'All',
    filter_today: 'Today',
    filter_due: 'Due / Overdue',
    filter_danger: 'Danger',
    view_list: 'List',
    view_register: 'Register view',
    view_form: 'App-form view',
    export_csv: 'Export CSV',
    print_btn: 'Print',
    delete_btn: 'Delete',
    edit_btn: 'Edit',
    confirm_delete: 'Delete this record?',
    example_layout_note: 'Generic example layout for v1 — not an official state government form.',
    original_transcript: 'Original transcript',
    next_scheduled: 'Next scheduled visit',
    supervisor_title: 'Supervisor Dashboard',
    demo_data_badge: 'Demo data',
    stat_visits: 'Visits',
    stat_overdue: 'Overdue',
    stat_danger: 'Danger',
    by_worker: 'Visits by ASHA',
    overdue_visits: 'Overdue visits',
    danger_cases: 'Danger signs',
    none_found: 'None right now',
    settings_title: 'Settings',
    language_label: 'Language / भाषा',
    sample_section: 'Sample phrases (test without a mic)',
    sample_desc: 'Tap any phrase to run the exact same parsing and confirmation pipeline.',
    voice_test_section: 'Voice test (spoken read-back)',
    voice_test_btn: 'Listen',
    voice_test_sentence: 'ASHA Awaaz is ready. Sunita ben, seventh month, BP one hundred fifty by ninety five.',
    voice_hi_ok: 'Hindi voice available',
    voice_hi_missing: 'No Hindi voice detected on this device — visual read-back will be shown.',
    llm_section: 'Optional LLM extraction',
    llm_toggle: 'Use LLM assist when server key is set',
    debug_section: 'Developer debug panel',
    debug_toggle: 'Show raw transcript & parsed JSON',
    hands_free_section: 'Hands-free voice loop',
    hands_free_toggle: 'Auto-listen for "haan" / corrections after read-back',
    outputs_ready_title: '1 Voice → 3 Outputs Ready',
    out_register: 'Register row',
    out_form: 'App form',
    out_dashboard: 'Supervisor view',
    back_home: 'Back to Home',
    reset_demo: 'Reset 8 seeded demo records',
    reset_done: 'Demo data restored.',
    about_section: 'About & limitations',
    about_text: 'ASHA Awaaz (v1.0 prototype) — Team Neural Knights. Hackathon prototype with mock data only.',
    privacy_note: "Note: Chrome's Web Speech API sends audio to the browser vendor's cloud. Real patient use requires a DPDP Act 2023 compliant setup.",
    storage_fallback_warn: 'Private mode: IndexedDB unavailable, keeping records in memory for this session.',
};

const MR_COPY: Copy = {
  ...HI_COPY,
  app_name: 'आशा आवाज',
  demo_banner: 'डेमो — नकली डेटा (खऱ्या रुग्णाचा डेटा टाकू नका)',
  offline_banner: 'ऑफलाइन — सेव्ह आणि पाहणे सुरू आहे',
  offline_save_ok: 'इंटरनेटशिवाय सेव्ह झाले',
  offline_note: 'आवाज ओळखण्यासाठी इंटरनेट किंवा सर्व्हर STT आवश्यक आहे',
  tab_home: 'आज',
  tab_records: 'रजिस्टर',
  tab_supervisor: 'सुपरवायझर',
  tab_settings: 'सेटिंग',
  home_title: 'आजच्या भेटी',
  due_title: 'बाकी / उशिरा भेटी',
  empty_today: 'आजची कोणतीही भेट नाही. माईक दाबून सुरू करा.',
  mic_hint: 'बोलण्यासाठी दाबा',
  sample_phrases_btn: 'नमुना वाक्ये वापरा',
  speak_reminders: 'बाकी भेटी ऐका',
  listening: 'बोला, आम्ही ऐकत आहोत',
  stop_listening: '✓ बोलून झाले — थांबा',
  processing: 'समजून घेत आहोत…',
  listening_pause_tip: 'बोलल्यानंतर ~2 सेकंदांत आपोआप थांबेल — गोंगाटात बोलून लगेच "बोलून झाले" दाबा',
  mic_transcribing: '⏳ आवाज समजून घेत आहोत…',
  mic_noisy_warn: '🔊 गोंगाट जास्त आहे — बोलल्यानंतर लगेच "बोलून झाले" दाबा',
  speech_box_placeholder: 'बोलायला सुरुवात करा — बोलताना शब्द येथे दिसतील…',
  speech_box_hearing: '🎙️ तुमचा आवाज ऐकत आहोत — शब्द येथे येत आहेत…',
  stt_busy: 'सर्व्हर STT व्यस्त होता — आता की-लेस ब्राउझर माईक आपोआप सुरू झाला आहे. कृपया पुन्हा माईक दाबून बोला, किंवा खाली नमुना वाक्ये वापरा.',
  silence: 'काही ऐकू आले नाही. पुन्हा बोला.',
  low_conf: 'आवाज स्पष्ट आला नाही, पुन्हा बोला',
  nothing_parsed: 'समजले नाही, पुन्हा बोला',
  quiet_spot: 'थोड्या शांत जागी जाऊन बोला, किंवा खालील बटणे वापरा',
  confirm_title: 'तपासून पहा',
  confirm_q: 'बरोबर आहे का?',
  yes: 'होय',
  no: 'नाही',
  back: 'मागे',
  cancel: 'रद्द करा',
  retry: 'पुन्हा बोला',
  skip: 'वगळा',
  save: 'सेव्ह करा',
  done: 'पूर्ण',
  saved: 'सेव्ह झाले',
  sync_pending: 'सिंक बाकी',
  synced_sim: 'सिंक (डेमो)',
  sync_now_btn: 'सिंक करा (डेमो)',
  sync_done_toast: 'रेकॉर्ड सिंक झाले (v1 डेमो)',
  tap_to_correct: 'बदलण्यासाठी कोणत्याही ओळीवर दाबा',
  speak_one_change: 'बदलासाठी बोला (उदा. "नाही, 140")',
  reading_back: 'वाचून दाखवत आहोत…',
  danger_general: 'सावधान: धोक्याचे लक्षण. तात्काळ ANM ला कळवा.',
  danger_bp: 'सावधान: BP जास्त आहे. तात्काळ ANM ला कळवा.',
  not_medical_advice: 'हा वैद्यकीय सल्ला किंवा निदान नाही — फक्त ANM ला कळवण्यासाठी सूचना आहे.',
  outputs_ready_title: '1 आवाज → 3 रेकॉर्ड तयार',
  out_register: 'रजिस्टर ओळ',
  out_form: 'अॅप फॉर्म',
  out_dashboard: 'सुपरवायझर',
  back_home: 'होमवर जा',
  records_title: 'रजिस्टर आणि रुग्ण कार्ड',
  supervisor_title: 'सुपरवायझर डॅशबोर्ड',
  settings_title: 'सेटिंग',
  voice_test_sentence: 'नमस्कार, आशा आवाज तयार आहे. सुनीता ताई, सातवा महिना, बीपी दीडशे बाय नव्वद.',
};

const BN_COPY: Copy = {
  ...EN_COPY,
  app_name: 'আশা আওয়াজ',
  demo_banner: 'ডেমো — নকল ডেটা (আসল রোগীর তথ্য দেবেন না)',
  offline_banner: 'অফলাইন — সেভ ও দেখা চালু আছে',
  offline_save_ok: 'ইন্টারনেট ছাড়াই সেভ হয়েছে',
  offline_note: 'কণ্ঠ চিনতে ইন্টারনেট বা সার্ভার STT প্রয়োজন',
  tab_home: 'আজ',
  tab_records: 'রেজিস্টার',
  tab_supervisor: 'সুপারভাইজার',
  tab_settings: 'সেটিংস',
  home_title: 'আজকের ভিজিট',
  due_title: 'বাকি / বিলম্বিত ভিজিট',
  empty_today: 'আজ কোনো ভিজিট নেই। মাইক টিপে শুরু করুন।',
  mic_hint: 'বলতে টিপুন',
  sample_phrases_btn: 'নমুনা বাক্য ব্যবহার করুন',
  speak_reminders: 'বাকি ভিজিট শুনুন',
  listening: 'বলুন, আমরা শুনছি',
  stop_listening: '✓ বলা শেষ — থামুন',
  processing: 'বোঝা হচ্ছে…',
  listening_pause_tip: 'বলার ~২ সেকেন্ড পর আপনা-আপনি থামবে — কোলাহলে বলা শেষে "বলা শেষ" টিপুন',
  mic_transcribing: '⏳ আপনার কথা বোঝা হচ্ছে…',
  mic_noisy_warn: '🔊 আশেপাশে শব্দ বেশি — বলা শেষে নিচে "বলা শেষ" টিপুন',
  speech_box_placeholder: 'কথা বলুন — বলার সাথে সাথে শব্দ এখানে দেখাবে…',
  speech_box_hearing: '🎙️ আপনার কথা শোনা হচ্ছে — শব্দ এখানে আসছে…',
  stt_busy: 'সার্ভার STT ব্যস্ত ছিল — এখন কী-লেস ব্রাউজার মাইক চালু হয়েছে। অনুগ্রহ করে আবার মাইক টিপে বলুন, বা নিচের নমুনা বাক্য ব্যবহার করুন।',
  silence: 'কিছু শোনা যায়নি। আবার বলুন।',
  low_conf: 'আওয়াজ পরিষ্কার নয়, আবার বলুন',
  nothing_parsed: 'বোঝা যায়নি, আবার বলুন',
  quiet_spot: 'একটু শান্ত জায়গায় গিয়ে বলুন, বা নিচের বোতাম ব্যবহার করুন',
  confirm_title: 'যাচাই করুন',
  confirm_q: 'ঠিক আছে?',
  yes: 'হ্যাঁ',
  no: 'না',
  back: 'পেছনে',
  cancel: 'বাতিল',
  retry: 'আবার বলুন',
  skip: 'এড়িয়ে যান',
  save: 'সেভ করুন',
  done: 'সম্পন্ন',
  saved: 'সেভ হয়েছে',
  sync_pending: 'সিঙ্ক বাকি',
  synced_sim: 'সিঙ্ক (ডেমো)',
  sync_now_btn: 'সিঙ্ক করুন (ডেমো)',
  sync_done_toast: 'রেকর্ড সিঙ্ক হয়েছে (v1 ডেমো)',
  tap_to_correct: 'বদলাতে যেকোনো সারিতে টিপুন',
  speak_one_change: 'সংশোধনের জন্য বলুন (যেমন "না, 140")',
  reading_back: 'পড়ে শোনানো হচ্ছে…',
  danger_general: 'সতর্কতা: বিপদের লক্ষণ। অবিলম্বে ANM-কে জানান।',
  danger_bp: 'সতর্কতা: BP বেশি। অবিলম্বে ANM-কে জানান।',
  not_medical_advice: 'এটি চিকিৎসা পরামর্শ বা রোগ নির্ণয় নয় — শুধুমাত্র ANM-কে জানানোর সতর্কতা।',
  outputs_ready_title: '১ কণ্ঠ → ৩ রেকর্ড তৈরি',
  out_register: 'রেজিস্টার সারি',
  out_form: 'অ্যাপ ফর্ম',
  out_dashboard: 'সুপারভাইজার',
  back_home: 'হোমে ফিরুন',
  records_title: 'রেজিস্টার ও রোগীর কার্ড',
  supervisor_title: 'সুপারভাইজার ড্যাশবোর্ড',
  settings_title: 'সেটিংস',
  voice_test_sentence: 'নমস্কার, আশা আওয়াজ প্রস্তুত। সুনীতা দিদি, সাত মাস, বিপি ১৫০ বাই ৯৫।',
};

export const COPY: Record<Lang, Copy> = {
  hi: HI_COPY,
  mr: MR_COPY,
  bn: BN_COPY,
  en: EN_COPY,
};

export const FIELD_LABELS: Record<Lang, Record<FieldKey, string>> = {
  hi: {
    patient_name: 'मरीज़ का नाम',
    visit_type: 'विज़िट प्रकार',
    pregnancy_month: 'गर्भ महीना',
    special_pregnancy: 'विशेष गर्भावस्था स्थिति',
    hbnc_day: 'नवजात दिन',
    child_age_months: 'बच्चे की उम्र',
    bp: 'BP',
    hemoglobin_gdl: 'हीमोग्लोबिन (Hb)',
    temperature_c: 'तापमान',
    weight_kg: 'वज़न',
    muac_cm: 'बाँह माप (MUAC)',
    fetal_movement: 'बच्चे की हरकत',
    breastfeeding_ok: 'स्तनपान (दूध)',
    cord_status: 'नाभि (नाल) जाँच',
    medicines_given: 'दवा दी',
    ifa_tablets_count: 'आयरन गोली संख्या',
    vaccines_given: 'टीकाकरण',
    advice: 'सलाह',
    next_visit_date: 'अगली विज़िट',
  },
  mr: {
    patient_name: 'रुग्णाचे नाव',
    visit_type: 'भेटीचा प्रकार',
    pregnancy_month: 'गरोदर महिना',
    special_pregnancy: 'विशेष गरोदरपण स्थिती',
    hbnc_day: 'नवजात दिवस',
    child_age_months: 'बाळाचे वय',
    bp: 'BP',
    hemoglobin_gdl: 'हिमोग्लोबिन (Hb)',
    temperature_c: 'तापमान',
    weight_kg: 'वजन',
    muac_cm: 'दंडाचे माप (MUAC)',
    fetal_movement: 'बाळाची हालचाल',
    breastfeeding_ok: 'स्तनपान',
    cord_status: 'नाळ तपासणी',
    medicines_given: 'दिलेली औषधे',
    ifa_tablets_count: 'आयर्न गोळ्यांची संख्या',
    vaccines_given: 'लसीकरण',
    advice: 'सल्ला',
    next_visit_date: 'पुढची भेट',
  },
  bn: {
    patient_name: 'রোগীর নাম',
    visit_type: 'ভিজিটের ধরন',
    pregnancy_month: 'গর্ভের মাস',
    special_pregnancy: 'বিশেষ গর্ভাবস্থা',
    hbnc_day: 'নবজাতকের দিন',
    child_age_months: 'শিশুর বয়স',
    bp: 'BP',
    hemoglobin_gdl: 'হিমোগ্লোবিন (Hb)',
    temperature_c: 'তাপমাত্রা',
    weight_kg: 'ওজন',
    muac_cm: 'বাহুর মাপ (MUAC)',
    fetal_movement: 'বাচ্চার নড়াচড়া',
    breastfeeding_ok: 'স্তন্যপান',
    cord_status: 'নাভি পরীক্ষা',
    medicines_given: 'ওষুধ',
    ifa_tablets_count: 'আয়রন বড়ির সংখ্যা',
    vaccines_given: 'টিকা',
    advice: 'পরামর্শ',
    next_visit_date: 'পরের ভিজিট',
  },
  en: {
    patient_name: 'Patient name',
    visit_type: 'Visit type',
    pregnancy_month: 'Pregnancy month',
    special_pregnancy: 'Special pregnancy case',
    hbnc_day: 'HBNC day',
    child_age_months: 'Child age',
    bp: 'BP',
    hemoglobin_gdl: 'Hemoglobin (Hb)',
    temperature_c: 'Temperature',
    weight_kg: 'Weight',
    muac_cm: 'Arm MUAC',
    fetal_movement: 'Fetal movement',
    breastfeeding_ok: 'Breastfeeding',
    cord_status: 'Umbilical cord',
    medicines_given: 'Medicines',
    ifa_tablets_count: 'IFA tablet count',
    vaccines_given: 'Vaccines',
    advice: 'Advice',
    next_visit_date: 'Next visit',
  },
};

export const MISSING_QUESTIONS: Record<Lang, Record<FieldKey, { q: string; example: string }>> = {
  hi: {
    patient_name: { q: 'मरीज़ का नाम बताइए', example: 'जैसे: "सुनीता बेन" या "कविता दीदी"' },
    visit_type: { q: 'विज़िट किस तरह की है?', example: 'जैसे: "गर्भवती", "नवजात", "छोटा बच्चा", या "अन्य विज़िट"' },
    pregnancy_month: { q: 'गर्भ का कौन सा महीना है?', example: 'जैसे: "सातवाँ महीना", "5", या "10वाँ (तय तारीख़ पार)"' },
    special_pregnancy: { q: 'क्या विशेष गर्भावस्था स्थिति है?', example: 'जैसे: "प्रीमेच्योर / समय से पहले" या "10वाँ महीना / तारीख़ पार"' },
    hbnc_day: { q: 'नवजात का कौन सा दिन है?', example: 'जैसे: "दिन 7" या "दिन 14" (1, 3, 7, 14, 21, 28, 42)' },
    child_age_months: { q: 'बच्चा कितने महीने का है?', example: 'जैसे: "9 महीने" या "1 साल"' },
    bp: { q: 'BP सही से फिर से बताइए', example: 'जैसे: "120 बाय 80" या "140 बाय 90"' },
    hemoglobin_gdl: { q: 'हीमोग्लोबिन (Hb) कितना है?', example: 'जैसे: "Hb 10.5" या "9"' },
    temperature_c: { q: 'तापमान कितना है?', example: 'जैसे: "99 डिग्री" या "37.5"' },
    weight_kg: { q: 'वज़न कितना किलो है?', example: 'जैसे: "3.2 किलो" या "52 किलो"' },
    muac_cm: { q: 'बाँह की माप (MUAC) कितनी है?', example: 'जैसे: "MUAC 12.5"' },
    fetal_movement: { q: 'क्या बच्चे की हरकत ठीक है?', example: 'जैसे: "हरकत ठीक है" या "हरकत कम है"' },
    breastfeeding_ok: { q: 'क्या बच्चा ठीक से दूध पी रहा है?', example: 'जैसे: "दूध ठीक पी रहा है" या "दूध नहीं पी रहा"' },
    cord_status: { q: 'बच्चे की नाभि कैसी है?', example: 'जैसे: "नाभि सूखी है" या "नाभि में मवाद है"' },
    medicines_given: { q: 'कौन सी दवा दी?', example: 'जैसे: "आयरन की गोली"' },
    ifa_tablets_count: { q: 'कितनी आयरन गोली दी?', example: 'जैसे: "30" या "60"' },
    vaccines_given: { q: 'कौन सा टीका लगा?', example: 'जैसे: "TD 1", "BCG", या "पोलियो"' },
    advice: { q: 'क्या सलाह दी?', example: 'जैसे: "आराम करने की सलाह"' },
    next_visit_date: { q: 'अगली विज़िट कब है?', example: 'जैसे: "15 तारीख", "कल", या "7 दिन बाद"' },
  },
  mr: {
    patient_name: { q: 'रुग्णाचे नाव सांगा', example: 'उदा.: "सुनीता ताई" किंवा "कविता बाई"' },
    visit_type: { q: 'भेट कोणत्या प्रकारची आहे?', example: 'उदा.: "गरोदर", "नवजात", "लहान बाळ", किंवा "इतर भेट"' },
    pregnancy_month: { q: 'गरोदरपणाचा कितवा महिना आहे?', example: 'उदा.: "सातवा महिना", "5", किंवा "10वा (पोस्ट-टर्म)"' },
    special_pregnancy: { q: 'विशेष गरोदरपण स्थिती आहे का?', example: 'उदा.: "प्रीमेच्योर" किंवा "10वा महिना / तारीख ओलांडली"' },
    hbnc_day: { q: 'नवजात बाळाचा कितवा दिवस आहे?', example: 'उदा.: "दिवस 7" (1, 3, 7, 14, 21, 28, 42)' },
    child_age_months: { q: 'बाळ किती महिन्यांचे आहे?', example: 'उदा.: "9 महिने" किंवा "1 वर्ष"' },
    bp: { q: 'BP पुन्हा स्पष्ट सांगा', example: 'उदा.: "120 बाय 80"' },
    hemoglobin_gdl: { q: 'हिमोग्लोबिन (Hb) किती आहे?', example: 'उदा.: "Hb 10.5"' },
    temperature_c: { q: 'तापमान किती आहे?', example: 'उदा.: "99" किंवा "37.5"' },
    weight_kg: { q: 'वजन किती किलो आहे?', example: 'उदा.: "3.2 किलो"' },
    muac_cm: { q: 'दंडाचे माप (MUAC) किती आहे?', example: 'उदा.: "12.5"' },
    fetal_movement: { q: 'बाळाची हालचाल नीट आहे का?', example: 'उदा.: "हालचाल ठीक" किंवा "कमी"' },
    breastfeeding_ok: { q: 'बाळ नीट दूध पिते का?', example: 'उदा.: "दूध ठीक पिते"' },
    cord_status: { q: 'नाळ कोरडी व स्वच्छ आहे का?', example: 'उदा.: "नाळ कोरडी आहे"' },
    medicines_given: { q: 'कोणते औषध दिले?', example: 'उदा.: "आयर्नची गोळी"' },
    ifa_tablets_count: { q: 'किती आयर्न गोळ्या दिल्या?', example: 'उदा.: "30"' },
    vaccines_given: { q: 'कोणती लस दिली?', example: 'उदा.: "TD 1", "BCG", "पोलिओ"' },
    advice: { q: 'काय सल्ला दिला?', example: 'उदा.: "विश्रांती घ्या"' },
    next_visit_date: { q: 'पुढची भेट कधी आहे?', example: 'उदा.: "15 तारीख", "उद्या", "7 दिवसानंतर"' },
  },
  bn: {
    patient_name: { q: 'রোগীর নাম বলুন', example: 'যেমন: "সুনীতা দিদি" বা "রীতা"' },
    visit_type: { q: 'ভিজিটটি কোন ধরনের?', example: 'যেমন: "গর্ভবতী", "নবজাতক", "শিশু", বা "অন্য ভিজিট"' },
    pregnancy_month: { q: 'গর্ভের কত মাস চলছে?', example: 'যেমন: "সাত মাস", "5", বা "10ম (পোস্ট-টার্ম)"' },
    special_pregnancy: { q: 'বিশেষ গর্ভাবস্থার লক্ষণ আছে কি?', example: 'যেমন: "প্রিম্যাচিউর" বা "১০ম মাস / তারিখ পার"' },
    hbnc_day: { q: 'নবজাতকের কততম দিন?', example: 'যেমন: "দিন 7" (1, 3, 7, 14, 21, 28, 42)' },
    child_age_months: { q: 'শিশুর বয়স কত মাস?', example: 'যেমন: "9 মাস" বা "1 বছর"' },
    bp: { q: 'BP আবার পরিষ্কার করে বলুন', example: 'যেমন: "120 বাই 80"' },
    hemoglobin_gdl: { q: 'হিমোগ্লোবিন (Hb) কত?', example: 'যেমন: "10.5"' },
    temperature_c: { q: 'তাপমাত্রা কত?', example: 'যেমন: "99" বা "37.5"' },
    weight_kg: { q: 'ওজন কত কেজি?', example: 'যেমন: "3.2 কেজি"' },
    muac_cm: { q: 'বাহুর মাপ (MUAC) কত?', example: 'যেমন: "12.5"' },
    fetal_movement: { q: 'বাচ্চার নড়াচড়া কি ঠিক আছে?', example: 'যেমন: "ঠিক আছে" বা "কম"' },
    breastfeeding_ok: { q: 'বাচ্চা কি ঠিকমতো দুধ খাচ্ছে?', example: 'যেমন: "ঠিকমতো খাচ্ছে"' },
    cord_status: { q: 'নাভি কি শুকনো ও পরিষ্কার?', example: 'যেমন: "শুকনো আছে"' },
    medicines_given: { q: 'কোন ওষুধ দেওয়া হয়েছে?', example: 'যেমন: "আয়রন বড়ি"' },
    ifa_tablets_count: { q: 'কয়টি আয়রন বড়ি দেওয়া হয়েছে?', example: 'যেমন: "30"' },
    vaccines_given: { q: 'কোন টিকা দেওয়া হয়েছে?', example: 'যেমন: "TD 1", "BCG", "পোলিও"' },
    advice: { q: 'কী পরামর্শ দেওয়া হয়েছে?', example: 'যেমন: "বিশ্রাম নিন"' },
    next_visit_date: { q: 'পরের ভিজিট কবে?', example: 'যেমন: "15 তারিখ", "আগামীকাল"' },
  },
  en: {
    patient_name: { q: "Tell me the patient's name", example: 'e.g. "Sunita ben" or "Kavita"' },
    visit_type: { q: 'What type of visit is it?', example: 'e.g. "Pregnant (ANC)", "Newborn (HBNC)", "Child (HBYC)", or "Other visit"' },
    pregnancy_month: { q: 'Which month of pregnancy?', example: 'e.g. "7th month", "5", or "10th month (Post-term)"' },
    special_pregnancy: { q: 'Any special pregnancy alert?', example: 'e.g. "Premature / preterm" or "10th month / post-term"' },
    hbnc_day: { q: 'Which HBNC day is this?', example: 'e.g. "Day 7" or "Day 14" (1, 3, 7, 14, 21, 28, 42)' },
    child_age_months: { q: 'How many months old is the child?', example: 'e.g. "9 months" or "1 year"' },
    bp: { q: 'Please repeat the blood pressure', example: 'e.g. "120 by 80" or "140 by 90"' },
    hemoglobin_gdl: { q: 'What is the Hemoglobin (Hb) value?', example: 'e.g. "10.5" or "8.2" g/dL' },
    temperature_c: { q: 'What is the temperature?', example: 'e.g. "99 degrees" or "37.5"' },
    weight_kg: { q: 'What is the weight in kg?', example: 'e.g. "3.2 kg" or "52 kg"' },
    muac_cm: { q: 'What is the arm MUAC measurement (cm)?', example: 'e.g. "12.5"' },
    fetal_movement: { q: 'Are fetal movements normal?', example: 'e.g. "movement normal" or "reduced"' },
    breastfeeding_ok: { q: 'Is the newborn breastfeeding well?', example: 'e.g. "feeding well" or "not feeding"' },
    cord_status: { q: 'How is the umbilical cord?', example: 'e.g. "cord clean" or "cord infected"' },
    medicines_given: { q: 'Which medicine was given?', example: 'e.g. "iron tablets"' },
    ifa_tablets_count: { q: 'How many IFA tablets were given?', example: 'e.g. "30" or "60"' },
    vaccines_given: { q: 'Which vaccines were given?', example: 'e.g. "TD-1", "BCG", "OPV"' },
    advice: { q: 'What advice was given?', example: 'e.g. "take rest"' },
    next_visit_date: { q: 'When is the next visit?', example: 'e.g. "15 tarikh", "tomorrow", or "7 din baad"' },
  },
};

export function visitTypeLabel(vt: VisitType | null, lang: Lang): string {
  if (!vt) return '—';
  if (lang === 'hi') {
    if (vt === 'ANC') return 'गर्भवती (ANC)';
    if (vt === 'HBNC') return 'नवजात (HBNC)';
    if (vt === 'HBYC') return 'छोटा बच्चा (HBYC)';
    return 'अन्य विज़िट';
  }
  if (lang === 'mr') {
    if (vt === 'ANC') return 'गरोदर (ANC)';
    if (vt === 'HBNC') return 'नवजात (HBNC)';
    if (vt === 'HBYC') return 'लहान बाळ (HBYC)';
    return 'इतर भेट';
  }
  if (lang === 'bn') {
    if (vt === 'ANC') return 'গর্ভবতী (ANC)';
    if (vt === 'HBNC') return 'নবজাতক (HBNC)';
    if (vt === 'HBYC') return 'শিশু (HBYC)';
    return 'অন্য ভিজিট';
  }
  if (vt === 'ANC') return 'Pregnant (ANC)';
  if (vt === 'HBNC') return 'Newborn (HBNC)';
  if (vt === 'HBYC') return 'Young Child (HBYC)';
  return 'Other visit';
}

export function visitTypeShort(vt: VisitType | null, lang: Lang): string {
  if (!vt) return '—';
  if (lang === 'hi') return vt === 'ANC' ? 'गर्भवती' : vt === 'HBNC' ? 'नवजात' : vt === 'HBYC' ? 'छोटा बच्चा' : 'अन्य';
  if (lang === 'mr') return vt === 'ANC' ? 'गरोदर' : vt === 'HBNC' ? 'नवजात' : vt === 'HBYC' ? 'बाळ' : 'इतर';
  if (lang === 'bn') return vt === 'ANC' ? 'গর্ভবতী' : vt === 'HBNC' ? 'নবজাতক' : vt === 'HBYC' ? 'শিশু' : 'অন্য';
  return vt;
}

export function formatStageShort(
  r: { pregnancy_month: number | null; hbnc_day: number | null; child_age_months: number | null },
  lang: Lang,
): string {
  if (r.pregnancy_month != null) {
    if (lang === 'hi') return `${r.pregnancy_month}वाँ माह`;
    if (lang === 'mr') return `${r.pregnancy_month}वा महिना`;
    if (lang === 'bn') return `${r.pregnancy_month} মাস`;
    return `Mo ${r.pregnancy_month}`;
  }
  if (r.hbnc_day != null) {
    if (lang === 'hi') return `दिन ${r.hbnc_day}`;
    if (lang === 'mr') return `दिवस ${r.hbnc_day}`;
    if (lang === 'bn') return `দিন ${r.hbnc_day}`;
    return `Day ${r.hbnc_day}`;
  }
  if (r.child_age_months != null) {
    if (lang === 'hi') return `${r.child_age_months} माह`;
    if (lang === 'mr') return `${r.child_age_months} महिने`;
    if (lang === 'bn') return `${r.child_age_months} মাস`;
    return `${r.child_age_months}m`;
  }
  return '';
}

export function dangerChipText(lang: Lang): string {
  if (lang === 'hi') return 'ख़तरा';
  if (lang === 'mr') return 'धोका';
  if (lang === 'bn') return 'বিপদ';
  return 'Danger';
}

export function nextLabelText(lang: Lang): string {
  if (lang === 'hi') return 'अगली:';
  if (lang === 'mr') return 'पुढची:';
  if (lang === 'bn') return 'পরের:';
  return 'Next:';
}

const MED_LABELS: Record<Lang, Record<string, string>> = {
  hi: {
    iron: 'आयरन की गोली',
    calcium: 'कैल्शियम',
    folic_acid: 'फोलिक एसिड',
    ors: 'ORS',
    zinc: 'ज़िंक',
    paracetamol: 'पैरासिटामोल',
    albendazole: 'एल्बेंडाजोल',
    vitamin_a: 'विटामिन A',
  },
  mr: {
    iron: 'आयर्नची गोळी',
    calcium: 'कॅल्शियम',
    folic_acid: 'फॉलिक अॅसिड',
    ors: 'ORS',
    zinc: 'झिंक',
    paracetamol: 'पॅरासिटामॉल',
    albendazole: 'अल्बेंडाझोल',
    vitamin_a: 'व्हिटॅमिन A',
  },
  bn: {
    iron: 'আয়রন বড়ি',
    calcium: 'ক্যালসিয়াম',
    folic_acid: 'ফলিক অ্যাসিড',
    ors: 'ORS',
    zinc: 'জিংক',
    paracetamol: 'প্যারাসিটামল',
    albendazole: 'অ্যালবেন্ডাজল',
    vitamin_a: 'ভিটামিন A',
  },
  en: {
    iron: 'Iron (IFA)',
    calcium: 'Calcium',
    folic_acid: 'Folic acid',
    ors: 'ORS',
    zinc: 'Zinc',
    paracetamol: 'Paracetamol',
    albendazole: 'Albendazole',
    vitamin_a: 'Vitamin A',
  },
};

export const ALL_MEDICINES = [
  'iron',
  'calcium',
  'folic_acid',
  'ors',
  'zinc',
  'paracetamol',
  'albendazole',
  'vitamin_a',
] as const;

export function medicineLabel(id: string, lang: Lang): string {
  return MED_LABELS[lang][id] ?? id;
}

export function formatMedicines(meds: string[], lang: Lang): string {
  if (!meds.length) return '—';
  return meds.map((m) => MED_LABELS[lang][m] ?? m).join(', ');
}

export const ALL_VACCINES = ['td_1', 'td_2', 'td_booster', 'td', 'bcg', 'opv', 'hep_b', 'penta', 'rota', 'mr'] as const;

const VAX_LABELS: Record<Lang, Record<string, string>> = {
  hi: {
    td_1: 'TD-1 टीका',
    td_2: 'TD-2 टीका',
    td_booster: 'TD बूस्टर',
    td: 'TD/TT टीका',
    bcg: 'BCG',
    opv: 'पोलियो (OPV)',
    hep_b: 'हेपेटाइटिस-B',
    penta: 'पेंटावेलेंट',
    rota: 'रोटावायरस',
    mr: 'खसरा (MR)',
  },
  mr: {
    td_1: 'TD-1 लस',
    td_2: 'TD-2 लस',
    td_booster: 'TD बूस्टर',
    td: 'TD/TT लस',
    bcg: 'BCG',
    opv: 'पोलिओ (OPV)',
    hep_b: 'हेपॅटायटिस-B',
    penta: 'पेंटा',
    rota: 'रोटाव्हायरस',
    mr: 'गोवर (MR)',
  },
  bn: {
    td_1: 'TD-1 টিকা',
    td_2: 'TD-2 টিকা',
    td_booster: 'TD বুস্টার',
    td: 'TD/TT টিকা',
    bcg: 'BCG',
    opv: 'পোলিও (OPV)',
    hep_b: 'হেপাটাইটিস-B',
    penta: 'পেন্টা',
    rota: 'রোটাভাইরাস',
    mr: 'হাম (MR)',
  },
  en: {
    td_1: 'TD-1',
    td_2: 'TD-2',
    td_booster: 'TD Booster',
    td: 'TD / TT',
    bcg: 'BCG',
    opv: 'OPV (Polio)',
    hep_b: 'Hep-B',
    penta: 'Pentavalent',
    rota: 'Rotavirus',
    mr: 'Measles (MR)',
  },
};

export function vaccineLabel(id: string, lang: Lang): string {
  return VAX_LABELS[lang][id] ?? id;
}

export function formatVaccines(vax: string[] | undefined, lang: Lang): string {
  if (!vax || !vax.length) return '—';
  return vax.map((v) => vaccineLabel(v, lang)).join(', ');
}

export function formatFetalMovement(v: 'normal' | 'reduced' | null | undefined, lang: Lang): string {
  if (!v) return '—';
  if (v === 'reduced') return lang === 'en' ? 'Reduced ⚠' : lang === 'mr' ? 'कमी ⚠' : lang === 'bn' ? 'কম ⚠' : 'कम ⚠';
  return lang === 'en' ? 'Normal ✓' : lang === 'mr' ? 'ठीक ✓' : lang === 'bn' ? 'ঠিক আছে ✓' : 'ठीक ✓';
}

export function formatBreastfeeding(v: boolean | null | undefined, lang: Lang): string {
  if (v == null) return '—';
  if (!v) return lang === 'en' ? 'Not feeding ⚠' : lang === 'mr' ? 'पीत नाही ⚠' : lang === 'bn' ? 'খাচ্ছে না ⚠' : 'दूध नहीं पी रहा ⚠';
  return lang === 'en' ? 'Feeding well ✓' : lang === 'mr' ? 'ठीक ✓' : lang === 'bn' ? 'ঠিকমতো খাচ্ছে ✓' : 'ठीक पी रहा ✓';
}

export function formatCordStatus(v: 'clean' | 'infected' | null | undefined, lang: Lang): string {
  if (!v) return '—';
  if (v === 'infected') return lang === 'en' ? 'Red / Pus ⚠' : lang === 'mr' ? 'लाल / पू ⚠' : lang === 'bn' ? 'সংক্রমণ ⚠' : 'लाल / मवाद ⚠';
  return lang === 'en' ? 'Dry & Clean ✓' : lang === 'mr' ? 'कोरडी व स्वच्छ ✓' : lang === 'bn' ? 'শুকনো ও পরিষ্কার ✓' : 'सूखी व साफ़ ✓';
}

export function formatSpecialPregnancy(v: 'premature' | 'post_term' | null | undefined, lang: Lang): string {
  if (!v) return '—';
  if (v === 'premature') {
    return lang === 'en'
      ? 'Premature / Preterm ⚠'
      : lang === 'mr'
        ? 'प्रीमेच्योर / वेळेआधी प्रसूती ⚠'
        : lang === 'bn'
          ? 'প্রিম্যাচিউর / সময়ের আগে ⚠'
          : 'प्रीमेच्योर / समय से पहले ⚠';
  }
  return lang === 'en'
    ? '10th Month / Post-term (Overdue) ⚠'
    : lang === 'mr'
      ? '10वा महिना / तारीख ओलांडली ⚠'
      : lang === 'bn'
        ? '১০ম মাস / নির্ধারিত তারিখ পার ⚠'
        : '10वाँ महीना / तय तारीख़ पार (Post-term) ⚠';
}

const SHORT_MONTHS_HI = ['जन.', 'फ़र.', 'मार्च', 'अप्रै.', 'मई', 'जून', 'जुल.', 'अग.', 'सितं.', 'अक्टू.', 'नवं.', 'दिसं.'];
const SHORT_MONTHS_MR = ['जाने.', 'फेब्रु.', 'मार्च', 'एप्रि.', 'मे', 'जून', 'जुलै', 'ऑग.', 'सप्टें.', 'ऑक्टो.', 'नोव्हें.', 'डिसें.'];
const SHORT_MONTHS_BN = ['জানু', 'ফেব্রু', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টে', 'অক্টো', 'নভে', 'ডিসে'];
const SHORT_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortDate(iso: string | null, lang: Lang): string {
  if (!iso) return '—';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const [, m, d] = parts;
  const list =
    lang === 'hi' ? SHORT_MONTHS_HI : lang === 'mr' ? SHORT_MONTHS_MR : lang === 'bn' ? SHORT_MONTHS_BN : SHORT_MONTHS_EN;
  return `${d} ${list[m - 1] ?? ''}`;
}

export function dangerMessage(flags: string[], lang: Lang): string {
  if (flags.includes('DR-BP') && flags.length === 1) return COPY[lang].danger_bp;
  return COPY[lang].danger_general;
}

const DANGER_LABELS: Record<Lang, Record<string, string>> = {
  hi: {
    'DR-BP': 'ज़्यादा BP',
    'DR-TEMP': 'तेज़ तापमान',
    'DR-HB': 'गंभीर एनीमिया (Hb < 7)',
    'DR-LBW': 'कम जन्म वज़न (< 2.5 kg)',
    'DR-MUAC': 'गंभीर कुपोषण (MUAC < 11.5)',
    'DR-POSTTERM': '10वाँ महीना / तय तारीख़ पार (Post-term)',
    'DR-PRETERM': 'समय से पहले प्रसव / प्रीमेच्योर (Premature)',
    'DR-FMOVE': 'बच्चे की हरकत कम',
    'DR-CORD': 'नाभि में संक्रमण / मवाद',
    'DR-JAUNDICE': 'नवजात पीलिया',
    'DR-BLEED': 'ज़्यादा ख़ून बहना',
    'DR-FEVER': 'बुखार / बदन गरम',
    'DR-DISCHARGE': 'बदबूदार स्राव',
    'DR-NOFEED': 'बच्चा दूध नहीं पी रहा',
    'DR-BREATH': 'तेज़ साँस / पसली चलना',
    'DR-FITS': 'झटके / दौरा',
    'DR-SWELL': 'हाथ-पाँव / चेहरे पर सूजन',
  },
  mr: {
    'DR-BP': 'जास्त BP',
    'DR-TEMP': 'जास्त तापमान',
    'DR-HB': 'तीव्र रक्तक्षय (Hb < 7)',
    'DR-LBW': 'कमी जन्म वजन (< 2.5 kg)',
    'DR-MUAC': 'तीव्र कुपोषण (MUAC < 11.5)',
    'DR-POSTTERM': '10वा महिना / तारीख ओलांडली (Post-term)',
    'DR-PRETERM': 'वेळेआधी प्रसूती / प्रीमेच्योर (Premature)',
    'DR-FMOVE': 'बाळाची हालचाल कमी',
    'DR-CORD': 'नाळेचा संसर्ग',
    'DR-JAUNDICE': 'कावीळ (पीलिया)',
    'DR-BLEED': 'जास्त रक्तस्राव',
    'DR-FEVER': 'ताप',
    'DR-DISCHARGE': 'दुर्गंधी स्राव',
    'DR-NOFEED': 'बाळ दूध पीत नाही',
    'DR-BREATH': 'वेगाने श्वास / दम',
    'DR-FITS': 'आकडी / झटके',
    'DR-SWELL': 'हात-पाय / चेहऱ्यावर सूज',
  },
  bn: {
    'DR-BP': 'উচ্চ BP',
    'DR-TEMP': 'উচ্চ তাপমাত্রা',
    'DR-HB': 'তীব্র রক্তাল্পতা (Hb < 7)',
    'DR-LBW': 'কম জন্ম ওজন (< 2.5 kg)',
    'DR-MUAC': 'তীব্র অপুষ্টি (MUAC < 11.5)',
    'DR-POSTTERM': '১০ম মাস / নির্ধারিত তারিখ পার (Post-term)',
    'DR-PRETERM': 'সময়ের আগে প্রসব / প্রিম্যাচিউর (Premature)',
    'DR-FMOVE': 'বাচ্চার নড়াচড়া কম',
    'DR-CORD': 'নাভিতে সংক্রমণ',
    'DR-JAUNDICE': 'জন্ডিস',
    'DR-BLEED': 'অতিরিক্ত রক্তপাত',
    'DR-FEVER': 'জ্বর',
    'DR-DISCHARGE': 'দুর্গন্ধযুক্ত স্রাব',
    'DR-NOFEED': 'শিশু দুধ খাচ্ছে না',
    'DR-BREATH': 'দ্রুত শ্বাস / শ্বাসকষ্ট',
    'DR-FITS': 'খিঁচুনি',
    'DR-SWELL': 'হাত-পা / মুখে ফোলা',
  },
  en: {
    'DR-BP': 'High BP',
    'DR-TEMP': 'High temperature',
    'DR-HB': 'Severe anemia (Hb < 7)',
    'DR-LBW': 'Low birth weight (< 2.5 kg)',
    'DR-MUAC': 'Severe malnutrition (MUAC < 11.5)',
    'DR-POSTTERM': '10th month / Post-term (Overdue)',
    'DR-PRETERM': 'Premature / Preterm pregnancy alert',
    'DR-FMOVE': 'Reduced fetal movement',
    'DR-CORD': 'Umbilical cord infection',
    'DR-JAUNDICE': 'Newborn jaundice',
    'DR-BLEED': 'Heavy bleeding',
    'DR-FEVER': 'Fever / hot body',
    'DR-DISCHARGE': 'Foul-smelling discharge',
    'DR-NOFEED': 'Baby not feeding',
    'DR-BREATH': 'Fast breathing / chest indrawing',
    'DR-FITS': 'Convulsions / fits',
    'DR-SWELL': 'Face / hand / foot swelling',
  },
};

export function formatDangerTags(flags: string[], lang: Lang): string[] {
  return flags.map((id) => DANGER_LABELS[lang][id] ?? id);
}
