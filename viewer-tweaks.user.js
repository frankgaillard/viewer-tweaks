// ==UserScript==
// @name         Viewer tweaks
// @namespace    frankgaillard.viewer-tweaks
// @version      0.51.2
// @description  Personal display preferences.
// @match        https://pacs.mh.org.au/ImageViewer/*
// @grant        none
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/frankgaillard/viewer-tweaks/main/viewer-tweaks.user.js
// @downloadURL  https://raw.githubusercontent.com/frankgaillard/viewer-tweaks/main/viewer-tweaks.user.js
// ==/UserScript==

(function () {
  'use strict';
  // Shown in the avocado menu; the same as @version above (a test checks).
  const VERSION = '0.51.2';

  // Styles go straight into the page (the script runs in the page so it can
  // reach the viewer's own objects for the linked MPR planes).
  const addStyle = (css) => {
    const s = document.createElement('style');
    s.textContent = css;
    const put = () => {
      const t = document.head || document.documentElement;
      if (t) t.appendChild(s); else requestAnimationFrame(put);
    };
    put();
    return s;
  };

  // The viewer's namespace: found once on the page (an object two levels
  // under window whose `viewer` holds MainViewModel), then kept.
  // Only plain properties are read (no getters run), and while it is not
  // there yet the page is searched twice a second (every 5 s after 30 s).
  const tryq = (f) => { try { return f(); } catch (e) { return undefined; } };
  const nsT0 = Date.now(), plain = (o, k) => { const d = tryq(() => Object.getOwnPropertyDescriptor(o, k)); return d && d.value; };
  let nsPath = null, nsLook = 0;
  const findNS = () => {
    if (nsPath) { const v = tryq(() => window[nsPath[0]][nsPath[1]].viewer); if (v) return v; nsPath = null; }
    const now = Date.now();
    if (now - nsLook < (now - nsT0 > 30000 ? 5000 : 500)) return null;
    nsLook = now;
    for (const a of Object.keys(window)) {
      const A = plain(window, a);
      if (!A || typeof A !== 'object' || A === window || Array.isArray(A)) continue;
      for (const b of tryq(() => Object.keys(A)) || []) {
        const B = plain(A, b), v = B && typeof B === 'object' && plain(B, 'viewer');
        if (v && typeof v === 'object' && v.MainViewModel) { nsPath = [a, b]; return v; }
      }
    }
    return null;
  };

  // ---- New look on or off ------------------------------------------------
  // The new colours, fonts and icons (and the quieter image text and slider)
  // can be switched off to get the viewer's own look back, without reloading
  // and without turning the script off. The MPR planes, centre marker and
  // orientation cube work either way. Switch with the toolbar button or
  // Alt+Shift+L; the choice is remembered in this browser (on/off only).
  //
  // Preferences (avocado menu): which features the avocado switches
  // ("skin": the new look; "mpr": the MPR tools; "icons": seldom used
  // toolbar buttons hidden), "quiet" (part of the new look: image text
  // small and dim until the mouse is near), and whether they are on now. Unticked features
  // stay off; the avocado turns the ticked ones on or off together, so with
  // all ticked it gives the plain viewer back.
  // Kept clear with Understated text (Frank, 2026-12-15): the pieces of
  // image text that stay full size and bright while the rest is small and
  // dim. [key, title, detail, field names, field-name prefixes, on at
  // first, drawn larger and bold]. Fields are picked by the name the viewer
  // marks them with (data-sourcetype); their values are never read. Raw
  // tags by group: 0010 patient, 0008 study and series, 0018 and the
  // scanners' own groups (0019, 0021, 0029, 0043, 0051) acquisition, 0020
  // position. A field in no group is understated. (Fields seen on the real
  // viewer, 2026-12-15, all have a group.)
  const KEEP = [
    ['name', 'Patient name', 'Larger and bold', ['patientFullName_DB'], [], true, true],
    ['date', 'Study date', 'Larger and bold', ['date', 'studyDate', 'acquisitionDate', 'DICOMTAG_0008_0020'], [], true, true],
    ['age', 'Age', '', ['patientAge', 'DICOMTAG_0010_1010'], [], true, false],
    ['series', 'Sequence description', '', ['standardSeriesDescription', 'seriesDescription', 'DICOMTAG_0008_103E'], [], true, false],
    ['patient', 'Other patient details', 'UR number, birth date, sex', ['internalPatientUID_DB', 'birthDate_DB', 'gender_DB'], ['DICOMTAG_0010_'], false, false],
    ['study', 'Other study details', 'Time, accession number, procedure, institution, operator, station, comments', ['time', 'studyTime', 'acquisitionTime', 'accessionNumber_DB', 'procedureDescription', 'institutionName', 'operatorName', 'stationName', 'imageComments'], ['DICOMTAG_0008_'], false, false],
    ['position', 'Image position', 'Image and series number, page, slice position', ['imageNumber', 'seriesNumber', 'Page', 'TotalPages', 'sliceLocation'], ['DICOMTAG_0020_'], false, false],
    ['tech', 'Technical parameters', 'Sequence, TR, TE, flip angle, thickness, matrix, coil, scan time, contrast, compression', ['sliceThickness', 'sliceSpacing', 'patientPosition', 'echoNumber', 'scanSequence', 'flipAngle', 'repetitionTime', 'echoTime', 'acquisitionMatrix', 'contrastBolusAgent', 'lossyImageCompressionRatio'], ['DICOMTAG_0018_', 'DICOMTAG_0019_', 'DICOMTAG_0021_', 'DICOMTAG_0029_', 'DICOMTAG_0043_', 'DICOMTAG_0051_'], false, false],
    ['window', 'Window, zoom and field of view', '', ['windowCenter', 'windowWidth', 'imageZoom', 'zoomMode', 'DisplayFieldOfViewWidthCMs', 'DisplayFieldOfViewHeightCMs'], [], false, false],
    ['orient', 'Orientation letters', 'At the edges of the view', ['patientOrientationLeft', 'patientOrientationTop', 'patientOrientationRight', 'patientOrientationBottom'], [], false, false],
  ];
  const keepDefaults = () => Object.fromEntries(KEEP.map((g) => [g[0], g[5]]));
  const readKeep = (o) => { const k = keepDefaults(); if (o && typeof o === 'object') for (const g of KEEP) if (typeof o[g[0]] === 'boolean') k[g[0]] = o[g[0]]; return k; };
  // Fast scroll in the fourth MPR view: which way a drag up goes (as the
  // wheel turned up, or the other way) and how fast (1 to 4).
  const readScroll = (o) => ({ up: o && o.up === 'flip' ? 'flip' : 'wheel', speed: o && [1, 2, 3, 4].includes(o.speed) ? o.speed : 2 });
  const PREF_KEY = 'vt-prefs';
  const prefs = (() => {
    try {
      const o = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
      if (o && typeof o === 'object') return { skin: o.skin !== false, mpr: o.mpr !== false, icons: o.icons !== false, lock: o.lock !== false, scroll: readScroll(o.scroll), quiet: o.quiet !== false, on: o.on !== false, keep: readKeep(o.keep) };
    } catch (e) { /* storage unavailable */ }
    // First run with this version: carry over the old separate switches.
    let skin = true, mpr = true;
    try { skin = localStorage.getItem('vt-skin-off') !== '1'; mpr = localStorage.getItem('vt-mpr-off') !== '1'; } catch (e) { /* storage unavailable */ }
    return { skin, mpr, icons: true, lock: true, scroll: readScroll(null), quiet: true, on: true, keep: keepDefaults() };
  })();
  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) { /* storage unavailable */ } };
  const want = (k) => prefs.on && prefs[k];
  const mprHooks = [];
  const markMpr = () => { const r = document.documentElement; if (r) r.classList.toggle('vt-off-mpr', !want('mpr')); else requestAnimationFrame(markMpr); };
  markMpr();
  // Understated text off: image text at full size and brightness always
  // (the rules below that ask for it only apply with the new look on).
  const markQuiet = () => { const r = document.documentElement; if (r) r.classList.toggle('vt-loud', !prefs.quiet); else requestAnimationFrame(markQuiet); };
  markQuiet();
  let skinOn = want('skin');
  const skinSheets = [];
  const skinStyle = (css) => {
    const s = addStyle(css);
    s.media = skinOn ? 'all' : 'not all';
    skinSheets.push(s);
    return s;
  };
  const setSkin = (on) => {
    skinOn = on;
    for (const s of skinSheets) s.media = on ? 'all' : 'not all';
  };
  // Seldom used toolbar buttons (dictation, sign, skip, SR/PDF, comparison
  // studies, chat, close), hidden while that feature is on.
  let iconSheet = null;
  const syncIcons = () => {
    if (!iconSheet) iconSheet = addStyle(`#Base0_TB_LM :is(#Lm_Dictation, #Lm_SignStudy, #Lm_SkipStudy, #Lm_OpenDicomSR_PDF,
      #Lm_PrevComparison, #Lm_NextComparison, #Lm_ThinklogChat, #Lm_Close) { display: none !important; }
      /* The viewer's dividers too (the one before the avocado is ours). */
      #Base0_TB_LM .VDivider_IV { display: none !important; }
      /* Each view's link icons (bottom left), in every view (Frank,
         2026-12-07). Hidden in place. */
      .TileView_IV .LinkIcons_IR_IV { visibility: hidden !important; pointer-events: none !important; }
      /* And the scale ruler (its layer marked when the viewer draws it). */
      [data-vt-scale] { visibility: hidden !important; }`);
    iconSheet.media = want('icons') ? 'all' : 'not all';
  };
  syncIcons();
  // The patient's name and the study date: larger and brighter than the
  // viewer's own, in every view, and never dimmed or shrunk with the rest
  // of the image text (Frank, 2026-12-13: so a wrong patient or a wrong
  // study is harder to miss). On whenever the avocado is on, whatever is
  // ticked. The fields are picked by the name the viewer marks them with;
  // their values are never read.
  // (selectors for the ticked groups: all of them, the larger ones, the
  // rest; one that matches nothing when none is ticked)
  // (a raw-tag prefix never takes a field another group names: unticking
  // the date leaves its raw tag understated with Other study details on)
  const NAMED = KEEP.flatMap((g) => g[3]).map((f) => `[data-sourcetype="${f}"]`).join(', ');
  const keepSel = (pick, all) => {
    const out = [];
    for (const g of KEEP) {
      if (!(all || prefs.keep[g[0]]) || !pick(g)) continue;
      for (const f of g[3]) out.push(`[data-sourcetype="${f}"]`);
      for (const f of g[4]) out.push(`[data-sourcetype^="${f}"]:not(${NAMED})`);
    }
    return out.length ? out.join(', ') : '[data-vt-none]';
  };
  const K_ALL = () => keepSel(() => true), K_BIG = () => keepSel((g) => g[6]), K_REST = () => keepSel((g) => !g[6]);
  // The name and date are never faded out (only dimmed), ticked or not.
  const ID_ANY = keepSel((g) => g[6], true);
  // Size: 1.3 times the text it sits in, measured where the viewer sets it
  // (a registered length is worked out where it is set, not where it is
  // used, so shrinking the rest of the text leaves this alone).
  // Without it (not expected in Edge or Chrome 111 and later) the size is
  // simply 1.3 times the text around it, so a little smaller while shrunk.
  const idfsOk = (() => {
    try { CSS.registerProperty({ name: '--vt-idfs', syntax: '<length>', inherits: true, initialValue: '0px' }); return true; }
    catch (e) { return !!e && e.name === 'InvalidModificationError'; } // already registered
  })();
  // The same for kept text at the normal size (--vt-kfs: 1em of the view).
  const kfsOk = idfsOk && (() => {
    try { CSS.registerProperty({ name: '--vt-kfs', syntax: '<length>', inherits: true, initialValue: '0px' }); return true; }
    catch (e) { return !!e && e.name === 'InvalidModificationError'; }
  })();
  let idSheet = null;
  const idOn = () => prefs.on && (prefs.skin || prefs.mpr || prefs.icons); // the avocado's "on" for the features you can see (not Steady window)
  const syncId = () => {
    if (!idSheet) idSheet = addStyle('');
    const css = `.TileView_IV > .Layer_TO_IV { --vt-idfs: 1.3em; }
      .TileView_IV > .Layer_TO_IV :is(${K_BIG()}) {
        font-size: ${idfsOk ? 'var(--vt-idfs)' : '1.3em'} !important; font-weight: 600 !important;
        color: #F4F7FB !important; opacity: 1 !important;
      }`;
    if (idSheet.textContent !== css) idSheet.textContent = css;
    idSheet.media = idOn() ? 'all' : 'not all';
  };
  // The kept-clear rules for Understated text (written further down, once
  // the blocks they work on are named).
  let syncKeep = () => {};
  syncId();
  // Put every feature in the state the preferences ask for.
  function applyPrefs() {
    savePrefs();
    syncIcons();
    syncId();
    syncKeep();
    // (Understated text off or on: no block left grown from before.)
    for (const el of document.querySelectorAll('.Layer_TO_IV > [class*="Region_TO_IV"]:not([data-vt-grp])')) el.style.removeProperty('--vt-g');
    if (skinOn !== want('skin')) setSkin(want('skin'));
    markQuiet();
    markMpr();
    for (const h of mprHooks) { try { h(want('mpr')); } catch (e) { console.warn('Viewer tweaks: MPR switch', e); } }
    try { syncLock(); } catch (e) { /* the timer tries again */ }
    if (typeof syncSwitch === 'function') syncSwitch();
    // The compare button and bars at once, not at the next second.
    if (typeof compareIcons === 'function') { try { compareIcons(); cmpBars(); } catch (e) { /* the interval tries again */ } }
  }

  // ---- Colours and type ---------------------------------------------------
  // Blue-grey reading-room look from the design mock-up (2026-11-30). Every
  // part of the viewer's own look is replaced except the study flags and
  // study colour marks (the coloured icons, bars and lines that tell one
  // study from another), which other windows also use. Text content is
  // never changed, and nothing inside the image area changes size or place.
  const C = {
    deep: '#0A0E13', bar: '#0D1219', bg0: '#10161E', bg1: '#17202C',
    bg2: '#1E2938', bg3: '#26334A', hover: '#1C2735', menu: '#1F2A38',
    sel: '#2E3B4F', edge: '#3A4A61', line: '#243042', rule: '#1E2734',
    dim: '#8B9BB0', muted: '#7F8EA3', soft: '#A9B6C6', text: '#C7D2E0',
    bright: '#E3EAF3', overlay: '#93A3B8', accent: '#5B9BFF',
    accentSoft: 'rgba(91, 155, 255, 0.18)', active: '#ffc300'
  };
  const SANS = '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
  const MONO = '"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace';

  // Fonts come from the computer only (no outside font service is contacted).

  // ---- Icons --------------------------------------------------------------
  // Line icons drawn with a mask, so they take the colour of their element.
  const svgUrl = (d, stroke) => 'url("data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${stroke || 'black'}' ` +
    `stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'><path d='${d}'/></svg>`) + '")';
  const I = {
    chevL: 'M15 18l-6-6 6-6', chevR: 'M9 18l6-6-6-6', chevD: 'M6 9l6 6 6-6', chevU: 'M18 15l-6-6-6 6',
    history: 'M3 12a9 9 0 1 0 3-6.7 M3 4v5h5 M12 7v5l3 2',
    list: 'M8 6h13 M8 12h13 M8 18h13 M3.5 6h.01 M3.5 12h.01 M3.5 18h.01',
    searchAll: 'M3 6h10 M3 12h6 M3 18h6 M12 15a4 4 0 1 0 8 0a4 4 0 1 0-8 0 M19 18l3 3',
    mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M19 11a7 7 0 0 1-14 0 M12 18v3',
    check: 'M5 12l5 5 9-10',
    skip: 'M5 5l10 7-10 7z M19 5v14',
    external: 'M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    fileText: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6',
    fileChart: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 17v-3 M12 17v-5 M15 17v-2',
    file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5',
    folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    prevStudy: 'M11 17l-5-5 5-5 M18 17l-5-5 5-5',
    nextStudy: 'M13 17l5-5-5-5 M6 17l5-5-5-5',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 10.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6z',
    chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
    close: 'M6 6l12 12 M18 6L6 18',
    compare: 'M4 5h16v14H4z M12 5v14',
    compareOff: 'M4 5h16v14H4z M12 5v14 M4 19L20 5',
    notes: 'M5 4h10l4 4v12H5z M15 4v4h4 M8 12h8 M8 16h5',
    lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
    database: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
    refresh: 'M20 11a8 8 0 0 0-14.6-4.5L4 8 M4 4v4h4 M4 13a8 8 0 0 0 14.6 4.5L20 16 M20 20v-4h-4',
    checkCircle: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M8 12l3 3 5-6',
    layers: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5',
    grip: 'M9 6h.01 M9 12h.01 M9 18h.01 M15 6h.01 M15 12h.01 M15 18h.01',
    square: 'M5 5h14v14H5z',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    fit: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
    grid: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
    spark: 'M12 4v16 M5 8l14 8 M19 8L5 16',
    cog: 'M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z',
    contrast: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 3v18 M12 7h5 M12 11h7 M12 15h6',
    banana: 'M3.5 12.5C6 18 15 19.5 19.5 13C20.6 11.4 21 9.6 21 8 M3.5 12.5C7.5 14.5 14.5 14 18 9.5C18.8 8.4 19.2 7.4 19.3 6.5 M19.3 6.5L19.6 4L21.2 4.3L21 8 M3.5 12.5L2.6 11.8',
    search: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13z M20 20l-4.8-4.8',
    pin: 'M12 17v5 M8 3h8l-1 6 3 4H6l3-4z'
  };

  // Which of the viewer's icons gets which new icon. Study flags (anything
  // with groupIcon in its class) are deliberately absent.
  const ICONS = [
    ['.fmsicons.leftChevron', I.chevL], ['.fmsicons.rightChevron', I.chevR],
    ['.fmsicons.down', I.chevD], ['.glyphicons.collapse_top', I.chevU],
    ['.fmsicons.history', I.history], ['.fmsicons.list', I.list],
    ['.fmsicons.allStudiesSearch', I.searchAll], ['.fmsicons.dictation', I.mic],
    ['.fmsicons.finalize', I.check], ['.fmsicons.SkipDisplayBack', I.skip],
    ['.fmsicons.externalLinks', I.external], ['.fmsicons.report', I.fileText],
    ['.fmsicons.powerJacket', I.folder], ['.fmsicons.documentSR', I.fileChart],
    ['.fmsicons.previousComparableStudy', I.prevStudy], ['.fmsicons.nextComparableStudy', I.nextStudy],
    ['.fmsicons.snapshot', I.camera], ['.fmsicons.chat', I.chat],
    ['.fmsicons.closeButton', I.close], ['.fmsicons.comparison', I.compare],
    ['.fmsicons.comparisonOff', I.compareOff], ['.fmsicons.notes', I.notes],
    ['.fmsicons.document', I.file], ['.fmsicons.lock', I.lock],
    ['.fmsicons.cachedStudy', I.database], ['.fmsicons.cvMigratedStudy', I.refresh],
    ['.fmsicons.aiCircleOk', I.checkCircle], ['.fmsicons.allImageSeries', I.layers],
    ['.fmsicons.SP_SnaDragSpan', I.grip], ['.fmsicons.mode2D', I.square],
    ['.fmsicons.autoLinkIndicatorSmall', I.link], ['.fmsicons.zoomToFit', I.fit],
    ['.glyphicons.show_big_thumbnails', I.grid], ['.glyphicons.asterisk', I.spark],
    ['.glyphicons.cogwheel', I.cog], ['.glyphicons.adjust', I.contrast],
    ['.glyphicons.search', I.search], ['.glyphicons.file:not(.SP_Center)', I.file]
  ];
  {
    // Icons outside the image area get a new box; icons inside it keep the
    // viewer's own box (nothing there may move) and the new icon is centred in it.
    const OUT = ':not([id^="FrameView"] *)', IN = ':is([id^="FrameView"] *)';
    const all = ICONS.map(([s]) => s + OUT).join(',\n    ');
    const before = ICONS.map(([s]) => s + OUT + '::before').join(',\n    ');
    const inBox = ICONS.map(([s]) => s + IN).join(',\n    ');
    const inGlyph = ICONS.map(([s]) => s + IN + '::before, ' + s + IN + '::after').join(',\n    ');
    const inMasks = ICONS.map(([s, d]) =>
      `${s}${IN} { -webkit-mask: ${svgUrl(d)} center / contain no-repeat; mask: ${svgUrl(d)} center / contain no-repeat; }`).join('\n    ');
    const masks = ICONS.map(([s, d]) =>
      `${s}::before { -webkit-mask-image: ${svgUrl(d)} !important; mask-image: ${svgUrl(d)} !important; }`).join('\n    ');
    skinStyle(`
    ${all} {
      --vt-ic: 18px; font-size: 0 !important; line-height: 0 !important;
      width: auto !important; padding: 0 !important; color: ${C.soft} !important;
      display: inline-flex; align-items: center; justify-content: center;
      vertical-align: middle; text-shadow: none !important;
    }
    ${before} {
      content: "" !important; display: block !important;
      width: var(--vt-ic) !important; height: var(--vt-ic) !important;
      background: currentColor !important; color: inherit !important;
      -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
      -webkit-mask-position: center; mask-position: center;
      -webkit-mask-size: contain; mask-size: contain;
      font-family: inherit !important; text-shadow: none !important;
    }
    /* Inside the image area: the viewer's glyph stays (invisible) to hold the
       exact size, and the new icon is painted over the same box. */
    ${inBox} { background-color: var(--vt-col, ${C.soft}) !important; text-shadow: none !important; }
    ${inGlyph} { color: transparent !important; text-shadow: none !important; }
    ${inMasks}
    ${ICONS.map(([s]) => s + OUT + '::after').join(',\n    ')} { content: none !important; display: none !important; }
    ${masks}
    /* Icons that are images rather than glyphs */
    #autoHidebtn img.fmsicons { content: ${svgUrl(I.pin, C.soft)}; width: 16px !important; height: 16px !important; }
    #snaPopOutBtn img.fmsicons { content: ${svgUrl(I.external, C.soft)}; width: 16px !important; height: 16px !important; }
    `);
  }

  skinStyle(`
    /* ---- Whole window ---- */
    body.Root_IV { background-color: ${C.deep} !important; }
    body.Root_IV, body.Root_IV button, body.Root_IV input, body.Root_IV select,
    body.Root_IV textarea, .Base_SP_LM, .slg-body, .SPContainer, .ToolBar_TB_LM,
    .Dialog_IV, .dropdown-menu,
    .dropDown_DD_IV, .dropDown_DD_IV_ul, #Base0_SP_LM .control_IV, .Dialog_IV .control_IV {
      font-family: ${SANS} !important;
    }
    /* Scrollbars: thin and blue-grey everywhere. (The viewer's own are wide
       and grey-green, with arrow buttons, set with !important in places.) */
    body.Root_IV ::-webkit-scrollbar { width: 8px !important; height: 8px !important; min-width: 0 !important; min-height: 0 !important; background: transparent !important; }
    body.Root_IV ::-webkit-scrollbar-track, body.Root_IV ::-webkit-scrollbar-track-piece,
    body.Root_IV .SP_ScrollbarContainer_L::-webkit-scrollbar-track { background: transparent !important; }
    body.Root_IV ::-webkit-scrollbar-button, body.Root_IV .SP_ScrollbarContainer_L::-webkit-scrollbar-button {
      display: none !important; width: 0 !important; height: 0 !important; min-width: 0 !important; min-height: 0 !important; background: none !important; }
    body.Root_IV ::-webkit-scrollbar-thumb, body.Root_IV .SP_ScrollbarContainer_L::-webkit-scrollbar-thumb {
      background: ${C.sel} !important; border-radius: 4px !important; border: 2px solid transparent !important;
      background-clip: padding-box !important; box-shadow: none !important; }
    body.Root_IV ::-webkit-scrollbar-thumb:hover, body.Root_IV .SP_ScrollbarContainer_L::-webkit-scrollbar-thumb:hover { background-color: ${C.edge} !important; }
    body.Root_IV ::-webkit-scrollbar-corner { background: transparent !important; }
    body.Root_IV button[disabled] { opacity: 0.35; }
    body.Root_IV [hidden], body.Root_IV .hidden { display: none !important; }

    /* ---- Series panel ---- */
    #Base0_SP_LM, #ListPane_SP_LM, #ThmPaneM_SP_LM, #SP_Container_SNA, #SP_SPContainer_SNA,
    #SLG_SNA, #SLG_SNA .slg-wrapper, #SLG_SNA .slg-study-list-panel,
    #SLG_SNA .GridControl, #SLG_SNA .contentHolder, #SLG_SNA .content,
    #SLG_SNA .tableContainer, #SLG_SNA .tableControl {
      background-color: ${C.bg0} !important; color: ${C.text} !important;
    }
    #Base0_SP_LM { border-bottom: 1px solid ${C.rule} !important; }
    #ListPane_SP_LM, #ThmPaneM_SP_LM { border-color: ${C.rule} !important; }
    /* The series-picker toggle at the top right: navy instead of grey-green. */
    #sp_toggle.SeriesPickerToggler_SP_LM { background-color: ${C.bg1} !important; }
    #sp_toggle.SeriesPickerToggler_SP_LM:hover { background-color: ${C.sel} !important; }
    /* Docked series panel, simplified: no top line; one thin line between
       the two panes (drag it sideways) and a small grip along the bottom
       (drag it up and down); no scroll arrows (the
       lower one hung off the panel) and no lighter strip under the
       thumbnails. */
    #ListPane_SP_LM, #ThmPaneM_SP_LM { border-bottom-color: transparent !important; border-top-color: transparent !important; }
    #ListPane_SP_LM { border-right-color: transparent !important; }
    #ThmPaneM_SP_LM { border-left-color: transparent !important; }
    #Base0_SP_LM #iconContainer { border-top-color: transparent !important; }
    /* The splitter between the panes: one line down its middle and a
       left-right cursor (the toggle on it is the handle). */
    #Base0_SP_LM .SP_Splitter { border-color: transparent !important; cursor: col-resize !important; }
    #Base0_SP_LM .SP_Splitter::before, #Base0_SP_LM .SP_Splitter::after {
      background: linear-gradient(${C.line}, ${C.line}) center / 1px 100% no-repeat !important; box-shadow: none !important;
    }
    #SP_Container_Viewer .SP_FloatSplitter::before, #SP_Container_Viewer .SP_FloatSplitter::after {
      background: linear-gradient(${C.line}, ${C.line}) center / 100% 1px no-repeat !important; box-shadow: none !important;
    }
    /* (The strip's lower edge overlaps the toolbar by a few pixels, so its
       buttons sat against the line; centred in what shows.) */
    body:has(#Base0_SP_LM:not(.Hide_SNA)) #Lm_ToolBar { transform: translateY(2px); }
    #ListPane_SP_LM :is(.upBtnVerticalScrollBar, .downBtnVerticalScrollBar) { visibility: hidden !important; }
    #Base0_SP_LM .SP_Splitter_SNA { background: transparent !important; border-color: transparent !important; }
    #Base0_SP_LM .SP_Splitter_SNA::after { display: none !important; }
    #Base0_SP_LM .SP_Splitter_SNA::before {
      content: '' !important; position: absolute !important; left: 50% !important; top: 50% !important;
      width: 36px !important; height: 3px !important; margin: -1.5px 0 0 -18px !important; transform: none !important;
      border-radius: 2px !important; background: ${C.edge} !important; border: 0 !important;
    }
    #Base0_SP_LM .SP_ScrollbarInner_L { background: transparent !important; border-color: transparent !important; }
    #SLG_SNA .other-studies-text { background-color: ${C.bg0} !important; }
    #Base0_SP_LM .SP_IconContainer, #SLG_SNA .slg-panel-header {
      background-color: ${C.bg0} !important; border-color: ${C.rule} !important;
    }
    #Base0_SP_LM .SP_IconDivider, #SLG_SNA .slgDivider { background: ${C.line} !important; width: 1px !important; border: 0 !important; }

    /* Panel buttons and the study-group picker */
    #Base0_SP_LM .SP_Icon_Btn, #SLG_SNA .popOutBtn, #SLG_SNA .compareBtn,
    #SLG_SNA .compareOffBtn, #SLG_SNA .study-group {
      background: ${C.bg1} !important; border: 1px solid ${C.line} !important;
      color: ${C.bright} !important; border-radius: 6px !important; box-shadow: none !important;
      transition: background-color 120ms ease, border-color 120ms ease;
    }
    #Base0_SP_LM .SP_Icon_Btn:hover, #SLG_SNA .popOutBtn:hover, #SLG_SNA .compareBtn:hover,
    #SLG_SNA .compareOffBtn:hover, #SLG_SNA .study-group:hover {
      background: ${C.menu} !important; border-color: ${C.edge} !important;
    }
    #SLG_SNA .study-group-options { color: ${C.bright} !important; font-size: 12px !important; }
    #SLG_SNA .study-group-list, #SLG_SNA .study-group-ul {
      background-color: rgba(18, 25, 35, 0.96) !important; color: ${C.text} !important;
      border: 1px solid ${C.line} !important; border-radius: 10px !important;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55) !important;
    }

    /* Study list */
    #SLG_SNA .headerRow, #SLG_SNA .headerCell {
      background-color: ${C.bg0} !important; color: ${C.dim} !important;
      border-color: ${C.rule} !important; background-image: none !important;
    }
    #SLG_SNA .headerRow { border-bottom: 1px solid ${C.rule} !important; }
    #SLG_SNA .headerCell .sort-link { color: ${C.dim} !important; font-size: 11px !important; font-weight: 600 !important; }
    #SLG_SNA .syn-sort-order, #SLG_SNA .sortIcon { color: ${C.accent} !important; }
    #SLG_SNA .headerCell { border-left-color: transparent !important; border-right-color: transparent !important; }
    #SLG_SNA .resize-handler { border-color: transparent !important; }
    #SLG_SNA .resize-handler:hover { background: linear-gradient(${C.edge}, ${C.edge}) center / 1px 70% no-repeat !important; }
    #SLG_SNA .itemRow, #SLG_SNA .itemRowBg {
      background-color: ${C.bg0} !important; color: ${C.text} !important;
      border-color: transparent !important; border-radius: 6px;
      transition: background-color 120ms ease;
    }
    #SLG_SNA .itemRow .dataValue, #SLG_SNA .itemRow .comparisonNumber { color: ${C.text} !important; }
    #SLG_SNA .itemRow:hover { background-color: ${C.bg1} !important; }
    /* Studies on screen: a lighter fill, no border. */
    #SLG_SNA .itemRow.rowSelected { background-color: ${C.bg2} !important; }
    #SLG_SNA .itemRow.rowSelected .dataValue, #SLG_SNA .itemRow.rowSelected .comparisonNumber { color: ${C.bright} !important; }
    #SLG_SNA .itemRow.rowSelected:hover { background-color: ${C.bg3} !important; }
    #SLG_SNA .other-studies { background-color: ${C.bg0} !important; color: ${C.dim} !important; border-color: ${C.rule} !important; }
    #SLG_SNA .virtualscrollbar { background-color: transparent !important; }
    #SLG_SNA .virtualscrollbarthumb { background-color: ${C.sel} !important; border-radius: 4px !important; }
    #SLG_SNA .upBtnVerticalScrollBar, #SLG_SNA .downBtnVerticalScrollBar {
      background-color: transparent !important; color: ${C.dim} !important;
    }

    /* Thumbnails: study card, cells and labels */
    #ThmPaneM_SP_LM .SP_StudyRow_SNA, #ThmPaneM_SP_LM .SP_StudyContainer_L,
    #ThmPaneM_SP_LM .Study_Table_Cell, #ThmPaneM_SP_LM .SP_Flex_Container,
    #ThmPaneM_SP_LM .SP_ThumbnailCell_L, #ThmPaneM_SP_LM .SP_ThumbnailOuterWrapper,
    #ThmPaneM_SP_LM .SP_FloatingHeader, #ThmPaneM_SP_LM .SP_PersistHeader {
      background-color: ${C.bg0} !important;
    }
    #ThmPaneM_SP_LM .SP_StudyBox_L {
      background-color: ${C.bg2} !important; border: 0 !important; border-radius: 8px !important;
      color: ${C.bright} !important; box-shadow: none !important;
    }
    #ThmPaneM_SP_LM .SP_StudyBoxModality { color: ${C.bright} !important; font-weight: 600 !important; }
    #ThmPaneM_SP_LM .SP_StudyBoxFullDate_SNA, #ThmPaneM_SP_LM .SP_StudyBoxCount {
      color: ${C.soft} !important; font-family: ${MONO} !important; font-size: 10.5px !important;
    }
    /* The study box: its lines spread evenly down it; its height is set to
       end level with the thumbnails beside it (studyBoxFit). */
    #ThmPaneM_SP_LM .SP_StudyBox_SNA {
      display: flex !important; flex-direction: column; align-items: center; justify-content: space-evenly;
      box-sizing: border-box; padding: 6px 0 !important;
    }
    #ThmPaneM_SP_LM .SP_StudyBox_SNA > * { margin: 0 !important; flex: none; }
    #ThmPaneM_SP_LM .SP_IndicatorText_L { color: ${C.bright} !important; font-weight: 600 !important; }
    #ThmPaneM_SP_LM .SP_ThumbnailWrapper {
      background-color: #000 !important; border-radius: 6px !important; overflow: hidden;
      transition: outline-color 120ms ease;
    }
    #ThmPaneM_SP_LM .SP_Thumbnail { border-radius: 4px !important; }
    #ThmPaneM_SP_LM .SP_ThumbnailCell_L:hover .SP_ThumbnailWrapper { outline: 1px solid #8AA4C8 !important; outline-offset: -1px; }
    #ThmPaneM_SP_LM .SP_ThumbnailWrapper[style*="135, 237, 205"] {
      outline: 1px solid ${C.accent} !important; outline-offset: -1px;
    }
    #ThmPaneM_SP_LM .SP_ImageCount {
      background: rgba(10, 14, 19, 0.75) !important; color: ${C.text} !important;
      font-family: ${MONO} !important; font-size: 10px !important;
      border-radius: 3px !important; border: 0 !important; padding: 0 4px !important;
    }
    #ThmPaneM_SP_LM .SP_Description, #ThmPaneM_SP_LM .SP_DescriptionText, .SP_Description, .SP_DescriptionText {
      background: transparent !important; color: ${C.soft} !important;
      font-size: 11px !important; line-height: 1.3 !important; border: 0 !important;
    }
    #ThmPaneM_SP_LM .SP_ThumbnailCell_L:hover .SP_DescriptionText { color: ${C.bright} !important; }
    #ThmPaneM_SP_LM .SP_ScrollbarContainer_L { background-color: transparent !important; }

    /* Small arrows and boxes the viewer draws as pictures */
    #SLG_SNA .slg-group-button-expand {
      background: ${C.dim} !important;
      -webkit-mask: ${svgUrl(I.chevD)} center / 13px no-repeat; mask: ${svgUrl(I.chevD)} center / 13px no-repeat;
    }
    #SLG_SNA .upBtnVerticalScrollBar, #SLG_SNA .downBtnVerticalScrollBar {
      background-color: transparent !important; filter: grayscale(1) brightness(1.1); opacity: 0.6;
    }
    /* The buttons that fold the study list away all look alike: a small
       borderless squircle with the viewer's own arrow (so it still turns the right
       way), tinted to match, lighter under the mouse. */
    #Base0_SP_LM :is(.SP_SplitterToggle, .Splitter-toggler_SP_LM),
    #SP_Container_Viewer :is(.SP_FloatSplitterToggle, .SP_CollapseExpandButton) {
      background-color: ${C.bg1} !important; background-blend-mode: luminosity;
      box-shadow: none !important; border-color: transparent !important;
      border-radius: 35% !important; color: ${C.soft} !important;
      filter: none !important; opacity: 0.85; transition: background-color 120ms ease, opacity 120ms ease;
    }
    #Base0_SP_LM :is(.SP_SplitterToggle, .Splitter-toggler_SP_LM):hover,
    #SP_Container_Viewer :is(.SP_FloatSplitterToggle, .SP_CollapseExpandButton):hover {
      background-color: ${C.sel} !important; color: ${C.bright} !important; opacity: 1;
    }
    #SLG_SNA .customCheckbox::before {
      background: ${C.bg1} !important; border: 1px solid ${C.edge} !important;
      border-radius: 3px !important; box-shadow: none !important;
    }
    #SLG_SNA input:checked + .customCheckbox::before { background-color: ${C.accent} !important; border-color: ${C.accent} !important; }
    #SLG_SNA .syn-sort-order::after { color: ${C.accent} !important; }

    /* ---- Toolbar ---- */
    #Base0_TB_LM, #Lm_ToolBar { background-color: ${C.bar} !important; color: ${C.soft} !important; }
    #Base0_TB_LM { border-top: 0 !important; border-bottom: 1px solid ${C.rule} !important; border-left-color: ${C.rule} !important; border-right-color: ${C.rule} !important; }
    #Base0_TB_LM .VDivider_IV {
      background: ${C.line} !important; width: 1px !important; border: 0 !important;
      margin: 0 5px !important; transform: scaleY(0.6);
    }
    #Base0_TB_LM .btn_IV {
      min-width: 26px; height: 28px; margin: 2px 1px !important; padding: 0 4px !important;
      border-radius: 6px !important; border: 0 !important; background: transparent !important;
      box-shadow: none !important; color: ${C.soft} !important;
      display: inline-flex; align-items: center; justify-content: center; vertical-align: middle;
      transition: background-color 120ms ease, color 120ms ease;
    }
    #Base0_TB_LM #Lm_StatusIcon { min-width: 0 !important; padding: 0 !important; }
    #Base0_TB_LM .btn_IV:hover:not([disabled]) { background: ${C.hover} !important; }
    #Base0_TB_LM .btn_IV:hover:not([disabled]) .fmsicons:not([class*="groupIcon"]),
    #Base0_TB_LM .btn_IV:hover:not([disabled]) .glyphicons:not([class*="groupIcon"]) { color: ${C.bright} !important; }
    #Base0_TB_LM .btn_IV.selected { background: ${C.accentSoft} !important; }
    /* The active tool: gold icon only. */
    #Base0_TB_LM .btn_IV.Active:not([disabled]) .glyphicons > span,
    #Base0_TB_LM .btn_IV.Active:not([disabled]) .fmsicons > span { background: transparent !important; }
    #Base0_TB_LM .btn_IV.Active:not([disabled]) .glyphicons:not([class*="groupIcon"]),
    #Base0_TB_LM .btn_IV.Active:not([disabled]) .fmsicons:not([class*="groupIcon"]) { color: ${C.active} !important; }
    /* Sign as the main action; Skip as an outlined button. */
    #Base0_TB_LM #Lm_SignStudy:not([disabled]) { background: ${C.accent} !important; }
    #Base0_TB_LM #Lm_SignStudy:not([disabled]) .fmsicons { color: ${C.deep} !important; }
    #Base0_TB_LM #Lm_SignStudy:hover:not([disabled]) { background: #7FB0FF !important; }
    #Base0_TB_LM #Lm_SkipStudy { box-shadow: inset 0 0 0 1px ${C.sel} !important; }
    #Base0_TB_LM #Lm_OpenDicomSR_PDF[data-vt-none] { opacity: 0.35 !important; pointer-events: none !important; }
    #Base0_TB_LM #Lm_OpenSettings .fmsicons.down { --vt-ic: 10px; margin-left: 2px; }

    /* Drop-down boxes (layout, protocol step, saved states) */
    .dropDown_DD_IV .header_DD_IV, #Lm_SnapshotList.dropDown_DD_IV {
      height: 28px !important; background: ${C.bg1} !important; color: ${C.bright} !important;
      border: 1px solid ${C.line} !important; border-radius: 6px !important;
      box-shadow: none !important; font-size: 12.5px !important;
      display: inline-flex; align-items: center;
      transition: background-color 120ms ease, border-color 120ms ease;
    }
    .dropDown_DD_IV .header_DD_IV:hover, #Lm_SnapshotList.dropDown_DD_IV:hover {
      background: ${C.menu} !important; border-color: ${C.edge} !important;
    }
    .dropDown_DD_IV .headerText_DD_IV, #Lm_SnapshotList_Label {
      color: ${C.bright} !important; font-size: 12.5px !important; padding: 0 4px 0 8px !important;
    }
    .dropDown_DD_IV .iconFolded, #Lm_SnapshotList .iconFolded {
      box-shadow: none !important; background: none !important; color: ${C.dim} !important;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .dropDown_DD_IV .iconFolded .fmsicons, #Lm_SnapshotList .fmsicons.down { --vt-ic: 14px; color: ${C.dim} !important; }
    .dropDown_DD_IV .iconFolded:empty::before {
      content: ""; display: block; width: 14px; height: 14px; background: ${C.dim};
      -webkit-mask: ${svgUrl(I.chevD)} center / contain no-repeat; mask: ${svgUrl(I.chevD)} center / contain no-repeat;
    }
    #Lm_SnapshotList_Icon { --vt-ic: 12px; margin-left: 6px; }
    .dropDown_DD_IV ul, .dropDown_DD_IV_ul {
      background: rgba(18, 25, 35, 0.96) !important; border: 1px solid ${C.line} !important;
      border-radius: 10px !important; padding: 6px !important;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55) !important;
      animation: vt-menu-in 120ms ease-out;
    }
    .dropDown_DD_IV ul li, .dropDown_DD_IV_ul li,
    .dropDown_DD_IV ul li:nth-of-type(n), .dropDown_DD_IV_ul li:nth-of-type(n) {
      background-color: transparent !important; color: #D3DCE8 !important;
      border-radius: 6px; padding: 7px 10px !important; font-size: 13px !important;
      transition: background-color 120ms ease;
    }
    .dropDown_DD_IV ul li:hover:nth-of-type(n), .dropDown_DD_IV_ul li:hover:nth-of-type(n) {
      background-color: ${C.menu} !important; color: #fff !important;
    }
    .dropDown_DD_IV_ul .selected, .dropDown_DD_IV .selected {
      background-color: ${C.accentSoft} !important; color: #fff !important;
    }
    .dropDown_DD_IV_ul .disabled, .dropDown_DD_IV .disabled { opacity: 0.38; }
    .dropDown_DD_IV .divider, .dropDown_DD_IV_ul .divider, .dropDown_DD_IV ul li .divider {
      border: 0 !important; height: 1px !important; background: rgba(199, 210, 224, 0.10) !important;
      margin: 4px 8px !important; padding: 0 !important;
    }
    .select_DD_IV option:nth-child(n) { background-color: ${C.bg1} !important; color: ${C.text} !important; }

    /* ---- Viewports (look only; size and place unchanged) ---- */
    #MainView001_IV { background-color: ${C.deep} !important; }
    #MainView001_IV > [id^="FrameView"] { outline-color: ${C.deep} !important; }
    .TileView_IV { border-color: ${C.deep} !important; border-radius: 8px !important; background-color: #000 !important; }
    .ActiveTileLayer_IV {
      border-style: solid !important; border-radius: 8px !important;
      /* The same weight however many views there are (the viewer draws it
         heavier in a single view). */
      border-width: 2px !important;
    }
    .ActiveTileLayer_IV[style*="224, 224, 144"] { border-color: ${C.accent} !important; }
    /* View header: flag untouched, the study label and view-type icon restyled */
    .View_FI_IV { color: ${C.bright} !important; }
    .View_FI_IV .Text_FI_IV {
      color: ${C.bright} !important;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
    }
    .View_FI_IV .fmsicons:not([class*="groupIcon"]), .View_FI_IV .glyphicons:not([class*="groupIcon"]) { --vt-col: ${C.dim}; }
    /* Small tools tray at the bottom of each view */
    .TileView_IV .IntelliScroll_Icon_IR_IV .fmsicons, .TileView_IV .LinkWL_Icon_IR_IV .glyphicons,
    .TileView_IV .LinkZoomPan_Icon_IR_IV .glyphicons, .TileView_IV .fmsicons.zoomToFit { --vt-col: ${C.soft}; }
    .TileView_IV .disableTrayIcon { opacity: 0.4; }
    /* Image-area text: the viewer's colour replaced by the quiet grey-blue */
    .TileView_IV > .Layer_TO_IV { color: ${C.overlay} !important; font-family: ${MONO} !important; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9) !important; }
    .TileView_IV .Reverse_TO_IV > span {
      background-color: rgba(127, 176, 255, 0.22) !important; color: ${C.bright} !important;
      box-shadow: -2px 0 0 rgba(127, 176, 255, 0.22), 2px 0 0 rgba(127, 176, 255, 0.22);
    }

    /* ---- Stack slider parts ---- */
    .Slider_Container_IV .SliderBar_IV { background-color: rgba(199, 210, 224, 0.4) !important; border-radius: 1px; }
    .Slider_Container_IV .Slider_Thumb_IV {
      background-color: ${C.hover} !important; border-color: transparent !important;
      border-radius: 4px !important; box-shadow: inset 0 0 0 1.5px ${C.accent}, 0 2px 8px rgba(0, 0, 0, 0.6) !important;
    }
    .Slider_Container_IV .Slider_Label_IV {
      color: ${C.soft} !important; background: rgba(10, 14, 19, 0.7) !important;
      border-radius: 4px !important; border-color: transparent !important;
    }
    .Slider_Container_IV .Slider_ThicknessInfo_IV { color: ${C.soft} !important; }
    .Slider_Container_IV .Slider_Toggle_Button_IV { --vt-col: ${C.dim}; }
    .Slider_Container_IV .Slider_Trim_Marker_IV { background-color: ${C.accent} !important; border-color: ${C.accent} !important; }
    .Slider_Container_IV .Slider_Thumb_CP_IV { background-color: ${C.hover} !important; border-color: ${C.edge} !important; }

    /* ---- Dialogs and form controls ---- */
    .Dialog_IV {
      background-color: #121923 !important; border: 1px solid ${C.line} !important;
      border-radius: 12px !important; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6) !important; color: ${C.text} !important;
    }
    .Dialog_IV .btn_IV, .form-control_IV {
      background: ${C.bg1} !important; color: ${C.bright} !important; border: 1px solid ${C.line} !important;
      border-radius: 6px !important; box-shadow: none !important;
    }
    .Dialog_IV .btn_IV:hover:not([disabled]), .form-control_IV:hover { background: ${C.menu} !important; border-color: ${C.edge} !important; }
    .control_IV input[type="text"], .Dialog_IV input[type="text"], .control_IV textarea, .Dialog_IV textarea {
      background: ${C.bar} !important; color: ${C.bright} !important; border: 1px solid ${C.line} !important;
      border-radius: 6px !important; box-shadow: none !important;
    }
    .btn_IV:focus:not([disabled]), .form-control_IV:focus, .control_IV input[type="text"]:focus,
    .Dialog_IV input[type="text"]:focus, .control_IV textarea:focus, .Dialog_IV textarea:focus {
      border-color: ${C.accent} !important; outline: none !important;
    }
    .Dialog_IV .error { color: #FF8A8A !important; }

    /* ---- Sweep: the viewer's own green and teal states ---- */
    .btn_IV.Active:not([disabled]), .btn_commonui.Active:not([disabled]), .SP_Btn.Active:not([disabled]),
    .btn.btn-toggle.clicked, .btn.btn-toggle.clicked:disabled, .btn.btn-toggle.clicked.disabled,
    .btn.btn-toggle:not(:disabled):not(.disabled):active,
    .OrganizeSelected, .TileOverview_PageInfo_FI_IV > button.btnPinDown, .DeltaIScroll_Icon_IR_IV,
    .customList option:checked, .swatList option:checked {
      background: ${C.accentSoft} !important; border-color: ${C.accent} !important; box-shadow: none !important;
    }
    #Base0_TB_LM .btn_IV.Active:not([disabled]) { background: transparent !important; }
    .btn_IV.Active:hover:not([disabled]), .btn_commonui.Active:hover:not([disabled]), .SP_Btn.Active:hover:not([disabled]),
    .btn.btn-toggle:not(:disabled):not(.disabled):hover, .slg-panel-header button.btn-toggle:not(:disabled):not(.disabled):hover,
    .customList option:hover, .swatList option:hover, .customList option:focus, .swatList option:focus,
    .SNA_Auto_Hide .SP_AutoHide_Btn:hover, .CAD_Icon_IR_IV:hover, .Implant_Icon_IR_IV:hover {
      background: ${C.menu} !important;
    }
    #SLG_SNA .tableControl .rowSelected.hover, #SLG_SNA .tableControl .rowSelected:hover { background-color: ${C.bg3} !important; }
    #SLG_SNA .tableControl .itemRow.hover { background-color: ${C.bg1} !important; }
    .GridControl .headerCell .header-title.is-sorted, .GridControl .headerCell .syn-sort-order { color: ${C.accent} !important; }
    .series_Visible { outline: 1px solid ${C.accent} !important; }
    .sereis_SSMActive { outline: 1px solid ${C.accent} !important; background-color: ${C.accentSoft} !important; }
    .Slider_Virtual_Thumb_IV { border-color: ${C.accent} !important; }
    .MG_TB_Container .Toolbar .btn_IV.selected { color: ${C.accent} !important; }
    ${ICONS.map(([s]) => s + ' > span:not([class*="groupIcon"])').join(', ')} { background: transparent !important; }

    /* Dialogs, prompts and pop-up boxes */
    .Dialog_commonui, .SP_Dialog, .custom-modal-dialog, .custom-modal-dialog-top,
    .prompt-dialog-content, .confirmation-dialog-content, .notify-dialog-box, .logout-dialog-box,
    .notify-dialog-content, .logout-dialog-content, .confirm-dialog-footer, .alert-dialog-footer,
    .prompt-dialog-footer, .notify-dialog-footer, .logout-dialog-footer, .Report_View_IV,
    .tooltipboxDefault .tooltipboxInfo, .SP_WindowRoot div.custom-modal-dialog, .SP_WindowRoot div.custom-modal-dialog-top {
      background-color: #121923 !important; border-color: ${C.line} !important; color: ${C.text} !important;
    }
    .Report_View_IV .Report_View_Title_IV { background-color: ${C.bg1} !important; border-radius: 10px 10px 0 0; }
    .Report_View_IV .Report_View_Container_IV { background-color: ${C.bg0} !important; border-radius: 0 0 10px 10px; overflow: hidden; }
    .Report_View_IV iframe.Report_View_IFrame_IV:not([data-vt-ok]) { visibility: hidden; }
    /* Only divs the report already borders get the thin line; nothing gains a border. */
    .Report_View_IV .Report_Basic_SR_Text_IV div { border-width: 1px !important; border-color: ${C.line} !important; border-radius: 8px !important; }
    .Report_View_IV .Report_Basic_SR_Text_IV :is(div, dl, dt, dd) { background: transparent !important; color: ${C.text} !important; }
    .Dialog_commonui, .SP_Dialog, .custom-modal-dialog, .notify-dialog-box, .logout-dialog-box, .Report_View_IV {
      border-radius: 12px !important; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6) !important;
    }
    .Dialog_commonui .btn_commonui, .form-control_commonui, .SP_Dialog .SP_Btn, .SP_Button, .SP_CompareBtn, .Close_CP_IV, .Pin_CP_IV {
      background: ${C.bg1} !important; color: ${C.bright} !important; border: 1px solid ${C.line} !important;
      border-radius: 6px !important; box-shadow: none !important;
    }
    .btn_commonui:focus:not([disabled]), .form-control_commonui:focus, .SP_Button:focus:not([disabled]),
    .SP_Btn:focus:not([disabled]), .control_commonui input:focus { border-color: ${C.accent} !important; }
    .Dialog_IV option, .control_IV option, .Dialog_commonui option, .control_commonui option { background: ${C.bg1} !important; color: ${C.text} !important; }
    .Dialog_IV .divider, .SP_DelDivider { background: ${C.line} !important; border-color: ${C.line} !important; }
    .Row_DH_IV > td { background-color: ${C.bg0} !important; color: ${C.text} !important; border-color: ${C.rule} !important; }
    .Row_DH_IV:nth-child(2n+1) > td { background-color: ${C.bg1} !important; }
  `);

  // ---- The viewer's own messages ("Loading priors" and such) ------------
  // Shown in the middle of the screen as a blue-edged dialog, as the script's
  // own messages about the whole viewer are, instead of a pale box at the
  // bottom right. Warnings keep a warm edge.
  skinStyle(`
    .toast_msg_box { left: 50% !important; top: 50% !important; right: auto !important; bottom: auto !important;
      translate: -50% -50%; width: max-content !important; max-width: min(480px, 90vw); padding: 0 !important; margin: 0 !important; }
    .toast_msg_box .toast_alert + .toast_alert { margin-top: 8px !important; }
    .toast_msg_box .toast_alert { width: auto !important; margin: 0 !important; padding: 16px 24px !important;
      background: #121923 !important; border: 1px solid rgba(91, 155, 255, 0.6) !important; border-radius: 12px !important;
      color: ${C.bright} !important; font: 14px/1.35 ${SANS} !important; text-align: center;
      box-shadow: 0 0 0 1px rgba(91, 155, 255, 0.15), 0 24px 60px rgba(0, 0, 0, 0.6) !important; }
    .toast_msg_box .toast_alert:is(.alert-warning, .alert-danger) { border-color: #7A5A20 !important; }
    .toast_msg_box .toast_alert * { color: inherit !important; }
  `);

  // ---- Image-area text: quiet until wanted -----------------------------
  // Normally small and dim. When the mouse is over any of a view's text
  // (worked out below from positions only), that view's text returns to
  // full size and brightness, and the parts the viewer lets you click get
  // a dotted underline. Only size, opacity, underline and a faint hover
  // fill change here; the text colour is set with the rest of the look.
  // The patient's name and the study date are left out (they keep their
  // own size and full brightness, above), so the dimming is on each piece
  // of text around them rather than on the whole layer. It reaches three
  // levels down (region, line, piece); bare text sitting directly in the
  // name's or date's own line stays bright with them.
  // (the pieces dimmed: written with the kept-clear rules, below; a line
  // holding a kept piece stays bright whole, except next to the name and
  // date, which stand out on their own)
  const DIM = (K, B) => [
    `.TileView_IV > .Layer_TO_IV > :not([class*="Region_TO_IV"])`,
    `.TileView_IV > .Layer_TO_IV > [class*="Region_TO_IV"] > :not(:is(${K})):not(:has(:is(${K})))`,
    `.TileView_IV > .Layer_TO_IV > [class*="Region_TO_IV"] > :has(:is(${B})) > :not(:is(${K})):not(:has(:is(${K})))`
  ];
  // Every block of text shrinks and grows as a whole, about its own corner,
  // by how near the mouse is to it (--vt-g, 0 to 1, set below from
  // positions only), as the block under the flag does: no jump in size.
  // (The top-left block is measured to place it under the flag, so it is
  // never scaled before it joins the flag's block: by size instead.)
  const REG = `.TileView_IV > .Layer_TO_IV > [class*="Region_TO_IV"]:not(.TLRegion_TO_IV)`;
  const TL1 = `.TileView_IV > .Layer_TO_IV > .TLRegion_TO_IV:not([data-vt-grp])`;
  skinStyle(`
    /* The text at the view's own size; each block is shrunk as a whole. */
    .TileView_IV > .Layer_TO_IV { font-size: 100% !important; }
    /* Name and date at 1.3 times the normal size, not the shrunk one. */
    .TileView_IV > .Layer_TO_IV { --vt-idfs: inherit !important; }
    .TileView_IV { --vt-idfs: 1.3em; }
    ${REG} { scale: calc(0.82 + 0.18 * var(--vt-g, 0)); transition: scale 120ms ease, opacity 160ms ease !important; }
    .TileView_IV > .Layer_TO_IV > :where([class*="Region_TO_IV"]:not([data-vt-grp])) { transform-origin: left top !important; }
    .TileView_IV > .Layer_TO_IV > .TRRegion_TO_IV { transform-origin: right top !important; }
    .TileView_IV > .Layer_TO_IV > :is(.BLRegion_TO_IV, .LCRegion_TO_IV) { transform-origin: left bottom !important; }
    .TileView_IV > .Layer_TO_IV > :is(.BRRegion_TO_IV, .RCRegion_TO_IV, .BCRegion_TO_IV) { transform-origin: right bottom !important; }
    .TileView_IV > .Layer_TO_IV > .TCRegion_TO_IV { transform-origin: center top !important; }
    .TileView_IV > .Layer_TO_IV > .BCRegion_TO_IV { transform-origin: center bottom !important; }
    .TileView_IV > .Layer_TO_IV > .LCRegion_TO_IV { transform-origin: left center !important; }
    .TileView_IV > .Layer_TO_IV > .RCRegion_TO_IV { transform-origin: right center !important; }
    ${TL1} { font-size: calc(100% * (0.82 + 0.18 * var(--vt-g, 0))) !important; transition: font-size 120ms ease, opacity 160ms ease !important; }
    /* (any text outside the blocks: bright while the mouse is on the view's text) */
    .TileView_IV[data-vt-ov] > .Layer_TO_IV > :not([class*="Region_TO_IV"]) { opacity: 1; }
    .TileView_IV[data-vt-ov] .PointerEnabledLine_TO_IV .Activatable_TO_IV {
      text-decoration: underline dotted rgba(127, 176, 255, 0.75);
      text-underline-offset: 3px; border-radius: 3px; cursor: pointer;
      transition: background-color 120ms ease, color 120ms ease;
    }
    .TileView_IV[data-vt-ov] .PointerEnabledLine_TO_IV .Activatable_TO_IV::after {
      text-decoration: underline dotted rgba(127, 176, 255, 0.75);
      text-underline-offset: 3px;
    }
    .TileView_IV[data-vt-ov] .PointerEnabledLine_TO_IV .Activatable_TO_IV:hover {
      background-color: rgba(91, 155, 255, 0.16);
    }
    /* The viewer's yellow box round clickable text: the dotted line instead. */
    .Activatable_TO_IV { border-color: transparent !important; outline: none !important; }
    .PointerEnabledLine_TO_IV .Activatable_TO_IV {
      text-decoration: underline dotted rgba(127, 176, 255, 0.75); text-underline-offset: 3px; border-radius: 3px;
    }
  `);

  // ---- Stack slider: small until wanted ----------------------------------
  // The viewer's own slider keeps its position and behaviour, and always
  // shows where you are: away from the mouse it is drawn narrower, with
  // only its track and knob; with the mouse over it, it widens smoothly to
  // full size with its labels. Only its width changes, never its height,
  // so the knob stays where it is under the mouse as it grows (Frank,
  // 2026-12-15: shrunk in height too, the knob slid away from the cursor
  // and a press landed on the track and jumped). While it is open, the text on the left of
  // that view fades, except the Page line.
  skinStyle(`
    /* Scaling makes the box its own layer, so it needs the height its parts
       had (501) or the image draws over it and takes the mouse. */
    .Slider_Container_IV { scale: 0.6 1; transform-origin: 0 50%; z-index: 501; transition: scale 160ms ease; }
    .Slider_Container_IV:hover, .Slider_Container_IV:focus-within, .Slider_Container_IV:active { scale: 1; }
    .Slider_Container_IV :is(.Slider_Label_IV, .Slider_ThicknessInfo_IV, .Slider_Toggle_Button_IV, .Slider_Trim_Marker_IV, .Slider_Thumb_CP_IV) {
      opacity: 0; transition: opacity 160ms ease;
    }
    .Slider_Container_IV:is(:hover, :focus-within, :active) :is(.Slider_Label_IV, .Slider_ThicknessInfo_IV, .Slider_Toggle_Button_IV, .Slider_Trim_Marker_IV, .Slider_Thumb_CP_IV) { opacity: 1; }
    .TileView_IV .TLRegion_TO_IV, .TileView_IV .LCRegion_TO_IV,
    .TileView_IV .BLRegion_TO_IV .Line_TO_IV { transition: opacity 160ms ease; }
    /* (the text that fades: with the kept-clear rules, below) */
  `);

  // ---- Right-click menu ---------------------------------------------------
  // Same items and behaviour; only the look changes. The settings (cog)
  // menu in the toolbar gets the same look (written so the rules weigh no
  // more than before, so the series menu's own rules still win).
  skinStyle(`
    @keyframes vt-menu-in {
      from { opacity: 0; transform: translateY(-3px) scale(0.98); }
      to { opacity: 1; transform: none; }
    }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) {
      background: rgba(18, 25, 35, 0.96) !important; color: #D3DCE8 !important;
      border: 1px solid ${C.line} !important; border-radius: 12px !important;
      padding: 6px !important; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55) !important;
      animation: vt-menu-in 120ms ease-out;
    }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) > li:not(.divider) {
      border-radius: 6px; color: #D3DCE8 !important;
      transition: background-color 120ms ease, color 120ms ease;
    }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) > li:not(.divider) > span { color: inherit !important; }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) > li:not(.divider):not(.disabled):hover {
      background: #1F2A38 !important; color: #fff !important;
    }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) > li.disabled { opacity: 0.38; }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) > li.divider {
      background: rgba(199, 210, 224, 0.10) !important; height: 1px !important;
      margin: 4px 8px !important; border: 0 !important;
    }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) .floatRight_shortcut {
      font-family: ${MONO} !important; font-size: 11px; color: ${C.muted} !important;
    }
    /* Ticked items: a blue tick (or blue text) instead of the green bar */
    body :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.Active, body :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.ActiveItalic, body :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.ActiveBold,
    body .dropdown-menu li.Active, body .dropdown-menu li.ActiveItalic, body .dropdown-menu li.ActiveBold,
    body .DropDown_SS_LM li.Active { background-color: transparent !important; color: #9CC2FF !important; }
    body :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.Active, body .dropdown-menu li.Active, body .DropDown_SS_LM li.Active {
      font-weight: 600 !important; font-style: normal !important;
    }
    body :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.Active:hover, body .dropdown-menu li.Active:hover,
    body .dropdown-menu li.ActiveItalic:hover, body .dropdown-menu li.ActiveBold:hover { background-color: ${C.menu} !important; }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.Active > .cm-icon_CM_IV, :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.ActiveItalic > .cm-icon_CM_IV,
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) li.ActiveBold > .cm-icon_CM_IV {
      background: ${C.accent} !important;
      -webkit-mask: ${svgUrl(I.check)} center / 13px no-repeat; mask: ${svgUrl(I.check)} center / 13px no-repeat;
    }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) .dropdown-submenu > span.cm-text_CM_IV::after {
      border: 0 !important; width: 12px !important; height: 12px !important; margin-top: 2px !important;
      background: ${C.dim} !important;
      -webkit-mask: ${svgUrl(I.chevR)} center / contain no-repeat; mask: ${svgUrl(I.chevR)} center / contain no-repeat;
    }
    :is(ul.dropdown-context, ul[id="Lm_ToolMenu"], :where([id="Lm_ToolMenu"]) ul.dropdown-menu) .dropdown-submenu:hover > span.cm-text_CM_IV::after { background: #fff !important; }
    /* Series menu: the series on show get a blue bar and blue text instead
       of the green outline. */
    ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV {
      outline: none !important; border-radius: 6px; padding-left: 8px;
      transition: background-color 120ms ease, color 120ms ease;
    }
    /* (The group holding them had a grey-green fill.) */
    html body ul.dropdown-menu.dropdown-context.SeriesSelection > li.studymarker_seriesselection_Container {
      background: transparent !important; background-color: transparent !important; background-image: none !important;
    }
    ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV.series_Visible {
      box-shadow: none !important; color: #9CC2FF !important;
    }
    ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV:hover { background: #1F2A38 !important; color: #fff !important; }
    /* Its tick boxes drawn like ours: rounded, blue with a white tick when
       the series is on show. */
    ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV > .series_display_status {
      width: 14px !important; height: 14px !important; box-sizing: border-box !important;
      border: 1.5px solid ${C.edge} !important; border-radius: 4px !important;
      background: ${C.bg0} !important; background-image: none !important;
    }
    ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV.series_Visible > .series_display_status {
      background: ${C.accent} !important; border-color: ${C.accent} !important;
    }
    ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV.series_Visible > .series_display_status::after {
      content: '' !important; position: absolute !important; inset: 0 !important; background: #fff !important;
      -webkit-mask: ${svgUrl(I.check)} center / 11px no-repeat; mask: ${svgUrl(I.check)} center / 11px no-repeat;
    }
    /* The series in this view: a soft blue fill instead of the green. */
    body ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV.sereis_SSMActive {
      background-color: ${C.accentSoft} !important; outline: none !important; box-shadow: none !important;
      color: #fff !important; font-weight: 600;
    }
    body ul.dropdown-context.SeriesSelection li.seriesSelection_TEXT_IV.sereis_SSMActive > .cm-icon_CM_IV { color: ${C.accent} !important; }

    @media (prefers-reduced-motion: reduce) {
      ul.dropdown-context { animation: none !important; }
      .TileView_IV > .Layer_TO_IV, .Slider_Container_IV, .Slider_Container_IV *,
      #Base0_TB_LM .btn_IV, #Base0_TB_LM .form-control_IV,
      #SLG_SNA .itemRow, ul.dropdown-context > li, .Activatable_TO_IV,
      .TileView_IV .TLRegion_TO_IV, .TileView_IV .LCRegion_TO_IV,
      .TileView_IV .BLRegion_TO_IV .Line_TO_IV,
      .TileView_IV > .Layer_TO_IV > *, .TileView_IV > .Layer_TO_IV > * > *, .TileView_IV > .Layer_TO_IV > * > * > * { transition: none !important; }
    }
  `);

  // ---- Corners: flag and link tray inside the rounded border --------------
  // The view's flag (its colour is the viewer's), label and view-type icon
  // sit at the very corner and the image text runs under them; the small
  // link tray (bottom left) does the same at the bottom. With the new look:
  // the header and the tray move in from the rounded view border, the flag
  // and tray get rounded corners, the label and view-type icon are centred
  // on the flag with even gaps, and the image text is moved just clear of
  // them, lined up with the flag (measured from positions only). As the
  // mouse comes near, the header and the text under it grow as one block
  // about the flag's top-left corner, so their spacing holds; the tray
  // grows on its own.
  skinStyle(`
    [data-vt-hdr] { translate: calc(5px + var(--vt-dx, 0px)) calc(5px + var(--vt-dy, 0px)); }
    [data-vt-hdr], [data-vt-grp] { scale: calc(1 + 0.22 * var(--vt-g, 0)); transform-origin: var(--vt-o, left top) !important;
      transition: scale 120ms ease, opacity 160ms ease !important; }
    /* (The viewer's own slides would be measured part-way.) */
    .TileView_IV .BLRegion_TO_IV { transition: opacity 160ms ease !important; }
    /* (Its colour is a background picture, which keeps inside a rounded border.) */
    /* (The viewer draws it larger and shrinks it, so the rounding is in
       proportion: about 5px on a 26x17 flag.) */
    .Icon_SD_IV[data-vt-hdr], [data-vt-hdr] .Icon_SD_IV { border-radius: 20% / 30% !important; clip-path: inset(0 round 20% / 30%); }
    /* The same flag in the series list, the series panel's header and menus. */
    .study-icon[class*="groupIcon"], [class*="SP_StudyIcon"][class*="groupIcon"], ul.dropdown-context .studymarker_seriesselection[class*="groupIcon"] {
      border-radius: 20% / 30% !important; clip-path: inset(0 round 20% / 30%);
    }
    /* Each tile's link-icon tray: navy instead of the grey-green, and the
       IntelliScroll box (marked by the viewer's own AutoIScroll class) blue. */
    /* The flag's floating series panel: navy, with blue edges instead of
       the grey-green and the mint thumbnail frames. */
    #SP_Container_Viewer { background-color: ${C.bg0} !important; border-color: ${C.edge} !important; }
    #SP_Container_Viewer :is(.SP_TitleBar_R, .SP_SPContainer_R, .SP_PersistHeader, .SP_ThumbnailCell_R) { background-color: ${C.bg0} !important; }
    #SP_Container_Viewer .SP_StudyBox_P { background-color: ${C.menu} !important; border-color: ${C.edge} !important; }
    /* Thumbnails as in the docked panel: rounded, with a thin outline. */
    #SP_Container_Viewer .SP_ThumbnailWrapper_R {
      outline-color: ${C.accent} !important; outline-width: 1px !important; outline-offset: -1px !important;
      border-width: 0 !important; border-radius: 6px !important;
    }
    #SP_Container_Viewer .SP_Thumbnail_R, #SP_Container_Viewer .SP_ThumbnailWrapper_R img { border-radius: 4px !important; }
    .TileView_IV .LinkIcons_IR_IV { background-color: ${C.bg0} !important; border-color: ${C.edge} !important; }
    .TileView_IV .LinkIcons_IR_IV > div { border-color: ${C.edge} !important; }
    .TileView_IV .LinkIcons_IR_IV > .AutoIScroll_Icon_IR_IV { background-color: rgba(91, 155, 255, 0.45) !important; }
    /* The text under the flag keeps one size; it grows with the block. */
    .TileView_IV .Layer_TO_IV .TLRegion_TO_IV[data-vt-grp] { font-size: 82% !important; }
    [data-vt-tray] { translate: 5px -5px; scale: calc(1 + 0.45 * var(--vt-g, 0)); transform-origin: left bottom !important;
      transition: scale 120ms ease !important; border-radius: 5px !important; clip-path: inset(0 round 5px); }
    @media (prefers-reduced-motion: reduce) { [data-vt-hdr], [data-vt-grp], [data-vt-tray], .TileView_IV .BLRegion_TO_IV,
      :root:root .TileView_IV > .Layer_TO_IV > [class*="Region_TO_IV"] { transition: none !important; } }
    /* Understated text off: full size and brightness, no growing. */
    html.vt-loud .TileView_IV > .Layer_TO_IV { font-size: 100% !important; opacity: 1 !important; }
    html.vt-loud ${REG} { scale: 1 !important; }
    html.vt-loud ${TL1} { font-size: 100% !important; }
    html.vt-loud .TileView_IV .Layer_TO_IV .TLRegion_TO_IV[data-vt-grp] { font-size: 100% !important; }
    html.vt-loud :is([data-vt-hdr], [data-vt-grp], [data-vt-tray]) { scale: 1 !important; }
  `);
  // Kept clear (see KEEP): written again when the choice changes. Kept
  // pieces are left out of the dimming; the name and date are drawn larger
  // (their size set above), the rest at the normal size of the view's text
  // while their block is shrunk. With the slider open, the text on the left
  // fades except the Page line and the kept pieces.
  {
    const sheet = skinStyle('');
    syncKeep = () => {
      const K = K_ALL(), B = K_BIG(), R = K_REST(), D = DIM(K, B), F = `${K}, ${ID_ANY}`;
      const SL = ':root [id^="FrameView"]:has(> .Slider_Container_IV:hover)';
      const sized = kfsOk && R !== '[data-vt-none]';
      const TS = 'transition: font-size 120ms ease, opacity 120ms ease;';
      const css = `
        ${D.join(', ')} { opacity: calc(0.45 + 0.55 * var(--vt-g, 0)); transition: opacity 120ms ease; }
        /* (inside a shrunk block the name and date are drawn larger to match) */
        ${REG} :is(${B}) { font-size: calc(var(--vt-idfs) / 0.82) !important; }
        ${sized ? `.TileView_IV { --vt-kfs: 1em; }
        ${REG} > :has(:is(${R})) { font-size: calc(var(--vt-kfs) / (0.82 + 0.18 * var(--vt-g, 0))) !important; ${TS} }
        ${TL1} > :has(:is(${R})) { font-size: var(--vt-kfs) !important; ${TS} }
        .TileView_IV .Layer_TO_IV .TLRegion_TO_IV[data-vt-grp] > :has(:is(${R})) { font-size: calc(var(--vt-kfs) / (1 + 0.22 * var(--vt-g, 0))) !important; ${TS} }` : ''}
        ${SL} :is(.TLRegion_TO_IV, .LCRegion_TO_IV):not(:has(:is(${F}))),
        ${SL} :is(.TLRegion_TO_IV, .LCRegion_TO_IV):has(:is(${F})) > :not(:is(${F})):not(:has(:is(${F}))),
        ${SL} :is(.TLRegion_TO_IV, .LCRegion_TO_IV) > :has(:is(${F})) > :not(:is(${F})):not(:has(:is(${F}))),
        ${SL} .BLRegion_TO_IV .Line_TO_IV:not(:has([data-sourcetype="Page"])):not(:has(:is(${F}))) {
          opacity: 0 !important; /* (:root: weighs more than the Understated-off rule) */
        }
        /* Understated text off: full size and brightness. */
        html.vt-loud :is(${D.join(', ')}) { opacity: 1; }
        html.vt-loud ${REG} :is(${B}) { font-size: var(--vt-idfs) !important; }
        ${sized ? `html.vt-loud :is(${REG}, ${TL1}, .TileView_IV .Layer_TO_IV .TLRegion_TO_IV[data-vt-grp]) > :has(:is(${R})) { font-size: 100% !important; }` : ''}
      `;
      if (sheet.textContent !== css) sheet.textContent = css;
    };
    syncKeep();
  }
  {
    const GAPY = 5, GAPX = 6;
    const HDR_SEL = '.Icon_SD_IV, .Text_FI_IV, .Vtype_FI_IV';
    const VARS = ['--vt-g', '--vt-o', '--vt-dx', '--vt-dy'];
    const box = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
    const px = (el, k) => parseFloat(el.style.getPropertyValue(k) || '0') || 0;
    const setVar = (el, k, v) => { if (el.style.getPropertyValue(k) !== v) { if (v) el.style.setProperty(k, v); else el.style.removeProperty(k); } };
    // The text's own move (x, y), as set in its style.
    const shiftOf = (el) => { const a = (el.style.translate || '').trim().split(/\s+/); return [parseFloat(a[0]) || 0, parseFloat(a[1]) || 0]; };
    const setShift = (el, v) => {
      const [x, y] = shiftOf(el);
      if (Math.abs(x - v[0]) < 1 && Math.abs(y - v[1]) < 1) return;
      el.style.translate = v[0] || v[1] ? v[0] + 'px ' + v[1] + 'px' : '';
    };
    // Grown, or still shrinking back: not a time to measure.
    // (By the size drawn now: a newly tagged item "animates" from no scale to
    // 1, which is no change at all.)
    const grown = (el) => {
      if (px(el, '--vt-g') > 0) return true;
      const v = parseFloat(getComputedStyle(el).scale);
      return Number.isFinite(v) && Math.abs(v - 1) > 0.002;
    };
    // The view a header item or tray belongs to: its own if it sits inside
    // one, otherwise the smallest view whose box holds its top-left corner
    // (with some slack above and left: growing can lift it a little past the
    // edge, and the next view is further off than that).
    const tileFor = (el, r, tiles) => {
      const own = el.closest('.TileView_IV');
      const hit = tiles.filter((t) => own ? t.el === own : r.left >= t.r.left - 12 && r.left <= t.r.right && r.top >= t.r.top - 12 && r.top <= t.r.bottom);
      return hit.sort((a, b) => a.r.width * a.r.height - b.r.width * b.r.height)[0];
    };
    const unmark = (el) => {
      el.removeAttribute('data-vt-hdr'); el.removeAttribute('data-vt-tray'); el.removeAttribute('data-vt-grp');
      for (const k of VARS) el.style.removeProperty(k);
    };
    // What grows together: [{ els }].
    let parts = [];
    function clearCorners() {
      parts = [];
      for (const el of document.querySelectorAll('[data-vt-hdr], [data-vt-tray], [data-vt-grp]')) unmark(el);
      for (const el of document.querySelectorAll('.TLRegion_TO_IV[style*="translate"], .BLRegion_TO_IV[style*="translate"]')) el.style.translate = '';
    }
    function cornerFit() {
      if (!skinOn) { if (parts.length || document.querySelector('[data-vt-hdr], [data-vt-tray], [data-vt-grp]')) clearCorners(); return; }
      const tiles = [];
      for (const el of document.querySelectorAll('.TileView_IV')) { const r = box(el); if (r) tiles.push({ el, r }); }
      const next = [], marked = new Set();
      // How far each text region moves ([x, y]), or null to leave it as it
      // is this time (something is grown).
      const want = new Map();
      const ask = (el, v) => {
        const o = want.get(el);
        if (o === null || v === null) { want.set(el, null); return; }
        want.set(el, o ? [Math.max(o[0], v[0]), Math.abs(v[1]) > Math.abs(o[1]) ? v[1] : o[1]] : v);
      };
      // Where the top-left text's block grows from, worked out once its
      // move is known: text -> { q: [x, y], at: [left, top] unmoved }.
      const pivots = new Map();
      // Header items, by view (the flag in the series menu is not one).
      const groups = new Map();
      for (const it of document.querySelectorAll(HDR_SEL)) {
        if (it.closest('ul, .dropdown-menu, #vt-prefs')) continue;
        const b = box(it);
        if (!b || b.height > 60) continue;
        // Where it sits unmoved: our own move can lift it past the view's
        // top edge, and it must still count as that view's.
        const cs = getComputedStyle(it), tr = cs.display === 'inline' ? [] : (cs.translate || '').split(/\s+/);
        const tx = parseFloat(tr[0]) || 0, ty = parseFloat(tr[1]) || 0;
        const r = { left: b.left - tx, top: b.top - ty, right: b.right - tx, bottom: b.bottom - ty };
        const t = tileFor(it, r, tiles);
        if (!t || r.left - t.r.left > 160 || r.top - t.r.top > 50) continue;
        if (!groups.has(t)) groups.set(t, []);
        groups.get(t).push(it);
      }
      for (const [t, found] of groups) {
        const items = found.filter((i) => !found.some((j) => j !== i && j.contains(i)));
        for (const el of items) { marked.add(el); if (!el.hasAttribute('data-vt-hdr')) el.setAttribute('data-vt-hdr', ''); }
        const tl = t.el.querySelector('.Layer_TO_IV > .TLRegion_TO_IV'), rt = tl && box(tl);
        const els = rt ? [...items, tl] : items.slice();
        if (rt) { marked.add(tl); if (!tl.hasAttribute('data-vt-grp')) tl.setAttribute('data-vt-grp', ''); }
        // Nearness counts the header and the text under it, as every other
        // block counts its own text (Frank, 2026-12-15: it grew fully only
        // over the flag, so its text was hard to bring up). Over the text it
        // is fully grown, so it holds still while read or clicked.
        next.push({ els, hit: rt ? [...items, tl] : items });
        if (els.some(grown)) { if (rt) ask(tl, null); continue; }
        // Each item where it would be with no extra move: its box, and the
        // part that shows (the view-type icon's box is taller than its icon).
        const info = items.map((el) => {
          const r = box(el); if (!r) return null;
          // Where it would be unmoved: its box less the move it shows now
          // (as drawn, so a move still under way is counted as it stands).
          // A plain inline box ignores translate and scale.
          const cs = getComputedStyle(el), still = cs.display === 'inline';
          const tr = (cs.translate || '').split(/\s+/);
          const ix = still ? 0 : parseFloat(tr[0]) || 0, iy = still ? 0 : parseFloat(tr[1]) || 0;
          // The part that shows: the label's letters, the view-type icon's
          // glyph (its box is taller than the icon).
          let g = null;
          if (el.matches('.Text_FI_IV')) { const rg = document.createRange(); rg.selectNodeContents(el); const b = rg.getBoundingClientRect(); if (b.width && b.height) g = b; }
          const inner = el.matches('.Vtype_FI_IV') && (el.querySelector(':scope > .vt-cmp') || el.querySelector('.fmsicons, [class*="mode"]'));
          g = g || (inner && box(inner)) || r;
          return { el, still, x: r.left - ix, y: r.top - iy, gx: g.left - ix, gy: g.top - iy, gw: g.width, gh: g.height };
        }).filter(Boolean);
        const flag = info.find((i) => i.el.matches('.Icon_SD_IV'));
        // The label and view-type icon: centred on the flag, evenly spaced.
        if (flag) {
          const cy = flag.gy + flag.gh / 2;
          let right = flag.gx + flag.gw;
          for (const i of info.filter((i) => i !== flag && !i.still && i.gx >= flag.gx).sort((a, b) => a.gx - b.gx)) {
            i.dx = Math.max(-24, Math.min(24, Math.round(right + GAPX - i.gx)));
            i.dy = Math.max(-14, Math.min(14, Math.round(cy - (i.gy + i.gh / 2))));
            right = i.gx + i.dx + i.gw;
          }
        }
        for (const i of info) {
          i.dx = i.dx || 0; i.dy = i.dy || 0;
          setVar(i.el, '--vt-dx', i.dx ? i.dx + 'px' : '');
          setVar(i.el, '--vt-dy', i.dy ? i.dy + 'px' : '');
        }
        // Where each shows now (moved in by 5px), and the block's pivot: the
        // flag's top-left corner, else the leftmost item's.
        const off = (i) => i.still ? [0, 0] : [5 + i.dx, 5 + i.dy];
        const at = (i) => [i.x + off(i)[0], i.y + off(i)[1]];
        const lead = flag || info.slice().sort((a, b) => a.gx - b.gx)[0];
        if (!lead) { if (rt) { marked.delete(tl); ask(tl, [0, 0]); } continue; }
        const q = [lead.gx + off(lead)[0], lead.gy + off(lead)[1]];
        for (const i of info) { const [ax, ay] = at(i); setVar(i.el, '--vt-o', Math.round(q[0] - ax) + 'px ' + Math.round(q[1] - ay) + 'px'); }
        if (!rt) continue;
        let bottom = -Infinity;
        for (const i of info) bottom = Math.max(bottom, i.gy + off(i)[1] + i.gh);
        const [sx, sy] = shiftOf(tl);
        const top0 = rt.top - sy, left0 = rt.left - sx;
        ask(tl, [Math.min(12, Math.max(0, Math.round(q[0] - left0))), Math.min(60, Math.max(0, Math.ceil(bottom + GAPY - top0)))]);
        pivots.set(tl, { q, at: [left0, top0] });
      }
      for (const tray of document.querySelectorAll('.LinkIcons_IR_IV')) {
        const r = box(tray);
        const t = r && r.width < 200 && tileFor(tray, r, tiles);
        if (!t) continue;
        marked.add(tray);
        if (!tray.hasAttribute('data-vt-tray')) tray.setAttribute('data-vt-tray', '');
        next.push({ els: [tray], hit: [tray] });
        const bl = t.el.querySelector('.BLRegion_TO_IV'), rb = bl && box(bl);
        if (!rb) continue;
        if (grown(tray)) { ask(bl, null); continue; }
        // (The text moves up, so its shift is negative.)
        const bottom = rb.bottom - shiftOf(bl)[1];
        // (Against its full width: the block shrinks and grows with the mouse.)
        ask(bl, [0, r.left < rb.left + bl.offsetWidth ? -Math.min(60, Math.max(0, Math.ceil(bottom + 4 - r.top))) : 0]);
      }
      for (const el of document.querySelectorAll('[data-vt-hdr], [data-vt-tray], [data-vt-grp]')) if (!marked.has(el)) unmark(el);
      parts = next;
      for (const el of document.querySelectorAll('.TLRegion_TO_IV, .BLRegion_TO_IV')) {
        const v = want.has(el) ? want.get(el) : [0, 0];
        if (!v) continue;
        setShift(el, v);
        const pv = pivots.get(el);
        if (pv) setVar(el, '--vt-o', Math.round(pv.q[0] - pv.at[0] - v[0]) + 'px ' + Math.round(pv.q[1] - pv.at[1] - v[1]) + 'px');
      }
    }
    setInterval(cornerFit, 500);
    // When the viewer rebuilds the corner text or header (a layout change),
    // or wipes our moves from them, fit again at once, before it is drawn,
    // rather than up to half a second later. Only those changes count: not
    // our own writes, nor the text inside changing (image number while
    // scrolling). At most once straight away and once more next frame.
    const PIECES = '.TLRegion_TO_IV, .BLRegion_TO_IV, .Icon_SD_IV, .Text_FI_IV, .Vtype_FI_IV, .LinkIcons_IR_IV';
    // (Not the flags in the series menu: never ours.)
    const isPiece = (n) => n && n.nodeType === 1 && n.matches(PIECES) && !n.closest('ul, .dropdown-menu, #vt-prefs');
    const brings = (n) => n && n.nodeType === 1 && (n.matches(PIECES) || !!n.querySelector(PIECES));
    // Ours missing from it: the viewer has reset its style.
    const wiped = (el) => {
      if (el.matches('.TLRegion_TO_IV, .BLRegion_TO_IV')) return el.hasAttribute('data-vt-grp') ? !el.style.getPropertyValue('--vt-o') : false;
      if (el.hasAttribute('data-vt-hdr')) return !el.style.getPropertyValue('--vt-o');
      return !el.hasAttribute('data-vt-tray') && !el.hasAttribute('data-vt-hdr');
    };
    let fitAt = -1, fitPending = 0;
    const fitSoon = () => {
      const now = performance.now();
      if (now - fitAt > 12) { fitAt = now; try { cornerFit(); } catch (e) { /* the interval tries again */ } return; }
      if (!fitPending) fitPending = requestAnimationFrame(() => { fitPending = 0; fitAt = performance.now(); try { cornerFit(); } catch (e) { /* as above */ } });
    };
    new MutationObserver((recs) => {
      if (!skinOn) return;
      for (const r of recs) {
        if (r.type === 'childList' ? [...r.addedNodes].some(brings) || [...r.removedNodes].some(brings)
          : isPiece(r.target) && wiped(r.target)) { fitSoon(); return; }
      }
    }).observe(document.body || document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    // Growing as the mouse comes near (not while a button is held): each
    // block by the mouse's distance from the whole block.
    let gx = -1e4, gy = -1e4, gRaf = 0;
    function growNear() {
      gRaf = 0;
      for (const { els, hit } of parts) {
        let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
        for (const el of hit) {
          if (!el.isConnected) continue;
          const x = el.getBoundingClientRect();
          if (!x.width) continue;
          l = Math.min(l, x.left); t = Math.min(t, x.top); r = Math.max(r, x.right); b = Math.max(b, x.bottom);
        }
        if (l === Infinity) continue;
        const dx = Math.max(l - gx, 0, gx - r), dy = Math.max(t - gy, 0, gy - b);
        // (Measured on the grown box, so a small margin keeps it steady.)
        let g = Math.max(0, Math.min(1, (60 - Math.hypot(dx, dy)) / 50));
        g = String(Math.round(g * 10) / 10);
        for (const el of els) if (el.style.getPropertyValue('--vt-g') !== g) el.style.setProperty('--vt-g', g);
      }
    }
    window.addEventListener('mousemove', (e) => {
      // While a button is held, sizes stay as they are (a press on a grown
      // icon must not lose it).
      if (e.buttons) return;
      gx = e.clientX; gy = e.clientY;
      if (!gRaf && parts.length) gRaf = requestAnimationFrame(growNear);
    }, { capture: true, passive: true });
    document.addEventListener('mouseleave', () => { gx = gy = -1e4; if (!gRaf) gRaf = requestAnimationFrame(growNear); });
  }

  // ---- No active-view border in MPR ---------------------------------------
  // In a view showing MPR (it has the 3D localiser), the active-view border
  // adds nothing, so it is made invisible (the element stays, same size).
  addStyle(`
    html:not(.vt-off-mpr) [id^="FrameView"]:has(.Localizer_LC_IV) .ActiveTileLayer_IV, [id^="FrameView"]:has(.vt-mpr-svg) .ActiveTileLayer_IV,
    html:not(.vt-off-mpr) .ActiveTileLayer_IV.vt-noactive {
      border-color: transparent !important; box-shadow: none !important; outline-color: transparent !important;
    }
    /* Coming down from a single MPR plane: the viewer redraws the four
       planes more than once (zoom, then the script's turn). Hidden until
       the last images are in, then shown. */
    .vt-switching .TileView_IV { opacity: 0 !important; transition: none !important; }
    .vt-shown .TileView_IV { transition: opacity 120ms ease-out; }
  `);

  // ---- Centre marker ---------------------------------------------------
  // While Shift is held, a thin cross with an open centre marks the middle
  // of the tile under the mouse. Only on tiles that have the 3D localiser.
  // Drawn as a pseudo-element: no layout change, no mouse interaction.
  const M = C.active;
  addStyle(`
    html.vt-shift:not(.vt-off-mpr) .TileView_IV:hover:has(> .Localizer_LC_IV)::after {
      content: '';
      position: absolute;
      left: 50%;
      top: 50%;
      width: 61px;
      height: 61px;
      transform: translate(-50%, -50%);
      pointer-events: none;
      z-index: 160;
      background:
        linear-gradient(${M}, ${M}) center top    / 1px 20px no-repeat,
        linear-gradient(${M}, ${M}) center bottom / 1px 20px no-repeat,
        linear-gradient(${M}, ${M}) left center   / 20px 1px no-repeat,
        linear-gradient(${M}, ${M}) right center  / 20px 1px no-repeat;
      filter: drop-shadow(0 0 1px #000);
    }
  `);

  // ---- Orientation cube ------------------------------------------------
  // While Shift is held over a 3D tile, a small cube in the tile's bottom
  // right shows how the volume is turned. Clicking a face picks the matching
  // standard plane from the viewer's own menu (sides: sagittal, front or
  // back: coronal, top or bottom: axial).
  //
  // The cube is built only from the positions of the viewer's own (usually
  // hidden) orientation box: its three axis lines. Axes: X to the patient's
  // left, Y to the back, Z to the head. Which faces point at the viewer comes
  // from the order of the axes on screen, so no depth data is needed.
  const FACE = {
    '+x': { label: 'L', plane: 'Sagittal' }, '-x': { label: 'R', plane: 'Sagittal' },
    '+y': { label: 'P', plane: 'Coronal' },  '-y': { label: 'A', plane: 'Coronal' },
    '+z': { label: 'S', plane: 'Axial' },    '-z': { label: 'I', plane: 'Axial' }
  };
  const CUBE_PX = 104;
  const SVGNS = 'http://www.w3.org/2000/svg';

  addStyle(`
    #vt-cube {
      position: fixed; z-index: 2147483000; display: none;
      width: ${CUBE_PX}px; height: ${CUBE_PX}px;
      background: rgba(1, 28, 51, 0.55); border: 1px solid ${C.bg2};
      border-radius: 6px; cursor: pointer; user-select: none;
    }
    #vt-cube.vt-on { display: block; }
    #vt-cube polygon { fill: ${C.bg1}; fill-opacity: 0.92; stroke: ${C.edge}; stroke-width: 1; }
    #vt-cube g.vt-face:hover polygon { fill: ${C.sel}; }
    #vt-cube text {
      fill: ${C.text}; font: bold 15px Arial, sans-serif;
      text-anchor: middle; dominant-baseline: central; pointer-events: none;
    }
    #vt-cube g.vt-face:hover text { fill: ${C.active}; }
    #vt-cube .vt-msg {
      position: absolute; right: 0; bottom: ${CUBE_PX + 6}px; width: 190px;
      padding: 4px 6px; border-radius: 4px; font: 12px Arial, sans-serif;
      background: ${C.bg0}; color: ${C.text}; border: 1px solid ${C.bg2};
      display: none;
    }
  `);

  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : NaN; };
  const rotOf = (el) => {
    const m = /rotate\(\s*(-?[\d.e+-]+)deg\s*\)/.exec(el.style.transform || '');
    return m ? num(m[1]) : NaN;
  };

  // Half-axis vectors on screen (y up), as fractions of the box size.
  function readAxes(tile) {
    const box = tile.querySelector(':scope > .Localizer_LC_IV > .Tumble_Cube_LC_IV[style*="width"]');
    const size = box ? num(box.style.width) : NaN;
    if (!(size > 0)) return null;
    const out = {};
    for (const k of ['X', 'Y', 'Z']) {
      const el = tile.querySelector(`:scope > .Localizer_LC_IV .Tumble_${k}Axis_LC_IV`);
      if (!el) return null;
      const w = num(el.style.width), a = rotOf(el);
      if (!Number.isFinite(w) || !Number.isFinite(a)) return null;
      const r = a * Math.PI / 180, h = w / 2 / size;
      out[k.toLowerCase()] = [h * Math.cos(r), -h * Math.sin(r)];
    }
    return out;
  }

  const cross = (p, q) => p[0] * q[1] - p[1] * q[0];

  function faces(ax) {
    // Sign of each axis's depth (towards the viewer is positive), from a
    // right-handed X, Y, Z: depth(X) ~ Y x Z, depth(Y) ~ Z x X, depth(Z) ~ X x Y.
    const d = { x: cross(ax.y, ax.z), y: cross(ax.z, ax.x), z: cross(ax.x, ax.y) };
    const list = [];
    const other = { x: ['y', 'z'], y: ['z', 'x'], z: ['x', 'y'] };
    for (const k of ['x', 'y', 'z']) {
      if (Math.abs(d[k]) < 0.004) continue;            // edge-on: not visible
      const s = d[k] > 0 ? 1 : -1;
      const [u, v] = other[k];
      const c = [s * ax[k][0], s * ax[k][1]];
      const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) =>
        [c[0] + a * ax[u][0] + b * ax[v][0], c[1] + a * ax[u][1] + b * ax[v][1]]);
      list.push({ key: (s > 0 ? '+' : '-') + k, centre: c, pts, depth: Math.abs(d[k]) });
    }
    return list;
  }

  let cubeEl = null, svgEl = null, msgEl = null, curTile = null, shiftOn = false, raf = 0;
  // Set by the MPR tools: turns a 2x2 MPR's fourth view to a face's plane.
  let cubeFaceHook = null;
  // Set by the MPR code: Reset, Max and Min, shown at the bottom left of
  // the view under the mouse while Shift is held. toolHook.state(tile)
  // says which apply there; toolHook.run(kind, tile) does one.
  let toolHook = null, toolsEl = null, toolTile = null;
  const RESET_PX = 34;
  addStyle(`
    #vt-tools { position: fixed; z-index: 2147483000; display: none; gap: 6px; }
    #vt-tools.vt-on { display: flex; }
    #vt-tools > div { width: ${RESET_PX}px; height: ${RESET_PX}px; box-sizing: border-box; display: grid;
      place-content: center; border-radius: 8px; border: 1px solid ${C.bg2}; background: rgba(1, 28, 51, 0.75); cursor: pointer; }
    #vt-tools > div:hover { background: ${C.sel}; }
    #vt-tools > div.vt-dis { opacity: 0.3; pointer-events: none; }
    #vt-tools svg { display: block; }
  `);
  const TOOL_SVG = (d) => `<svg xmlns="${SVGNS}" width="20" height="20" viewBox="0 0 20 20"><path d="${d}" fill="none" stroke="#E3EAF3" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const TOOLS = [
    ['reset', 'vt-reset', 'Reset: back to how it opened (planes, pan, zoom, window and pane sizes)', 'M4.5 10a5.5 5.5 0 1 0 1.8-4.1M3.2 3.2V7.4H7.4'],
    ['max', 'vt-max', 'Max: this view alone in the window, then (in an MPR) this plane alone', 'M3 8V3H8M12 3H17V8M17 12V17H12M8 17H3V12'],
    ['min', 'vt-min', 'Min: back to the four planes, then back to all the views', 'M3 8H8V3M12 3V8H17M17 12H12V17M8 17V12H3']
  ];
  function ensureTools() {
    if (toolsEl || !document.body) return;
    toolsEl = document.createElement('div');
    toolsEl.id = 'vt-tools';
    for (const [kind, id, title, d] of TOOLS) {
      const b = document.createElement('div');
      b.id = id; b.dataset.tool = kind; b.title = title; b.setAttribute('role', 'button');
      b.innerHTML = TOOL_SVG(d);
      toolsEl.appendChild(b);
    }
    for (const t of ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel', 'pointerdown', 'pointerup']) {
      toolsEl.addEventListener(t, (e) => { e.stopPropagation(); if (t !== 'wheel') e.preventDefault(); });
    }
    toolsEl.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-tool]') : null;
      if (!b || !toolHook || !toolTile) return;
      try { toolHook.run(b.dataset.tool, toolTile); } catch (err) { console.warn('Viewer tweaks: ' + b.dataset.tool, err); }
      // The views change size: follow them.
      for (const ms of [300, 1200, 3000]) setTimeout(kick, ms);
    });
    document.body.appendChild(toolsEl);
  }
  function placeTools(ok) {
    if (!toolsEl) ensureTools();
    if (!toolsEl) return;
    let st = null;
    if (ok && toolHook) { try { st = toolHook.state(toolTile); } catch (err) { st = null; } }
    toolsEl.classList.toggle('vt-on', !!st);
    if (!st) return;
    for (const b of toolsEl.children) b.classList.toggle('vt-dis', !st[b.dataset.tool]);
    const r = toolTile.getBoundingClientRect();
    toolsEl.style.left = (r.left + 28) + 'px';
    toolsEl.style.top = (r.bottom - RESET_PX - 40) + 'px';
  }
  let lastKey = '', menuTile = null;

  function ensureCube() {
    if (cubeEl || !document.body) return;
    cubeEl = document.createElement('div');
    cubeEl.id = 'vt-cube';
    svgEl = document.createElementNS(SVGNS, 'svg');
    svgEl.setAttribute('width', CUBE_PX);
    svgEl.setAttribute('height', CUBE_PX);
    msgEl = document.createElement('div');
    msgEl.className = 'vt-msg';
    cubeEl.append(svgEl, msgEl);
    // Keep the cube's own mouse events away from the viewer underneath.
    for (const t of ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel', 'pointerdown', 'pointerup']) {
      cubeEl.addEventListener(t, (e) => {
        e.stopPropagation();
        if (t === 'contextmenu' || t === 'mousedown') e.preventDefault();
      });
    }
    cubeEl.addEventListener('click', onCubeClick);
    document.body.appendChild(cubeEl);
  }

  function draw(tile) {
    const ax = readAxes(tile);
    if (!ax) return false;
    const r = tile.getBoundingClientRect();
    cubeEl.style.left = (r.right - CUBE_PX - 14) + 'px';
    cubeEl.style.top = (r.bottom - CUBE_PX - 40) + 'px';
    // Rebuild only when the orientation changes, so a click is not lost.
    const key = [ax.x, ax.y, ax.z].map((v) => v.map((n) => n.toFixed(3)).join(',')).join(';');
    if (key === lastKey) return svgEl.childNodes.length > 0;
    lastKey = key;
    const fs = faces(ax);
    if (!fs.length) { svgEl.replaceChildren(); return false; }
    // Fit all visible corners into the box.
    let m = 0;
    for (const f of fs) for (const p of f.pts) m = Math.max(m, Math.abs(p[0]), Math.abs(p[1]));
    const k = (CUBE_PX / 2 - 10) / (m || 1);
    const X = (p) => (CUBE_PX / 2 + p[0] * k).toFixed(1);
    const Y = (p) => (CUBE_PX / 2 - p[1] * k).toFixed(1);
    svgEl.replaceChildren();
    fs.sort((a, b) => a.depth - b.depth);                 // most face-on last
    for (const f of fs) {
      const g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', 'vt-face');
      g.dataset.face = f.key;
      const poly = document.createElementNS(SVGNS, 'polygon');
      poly.setAttribute('points', f.pts.map((p) => X(p) + ',' + Y(p)).join(' '));
      g.appendChild(poly);
      if (f.depth > 0.05) {
        const t = document.createElementNS(SVGNS, 'text');
        t.setAttribute('x', X(f.centre));
        t.setAttribute('y', Y(f.centre));
        t.textContent = FACE[f.key].label;
        g.appendChild(t);
      }
      const title = document.createElementNS(SVGNS, 'title');
      title.textContent = FACE[f.key].plane;
      g.appendChild(title);
      svgEl.appendChild(g);
    }
    return true;
  }

  function showMsg(text) {
    msgEl.textContent = text;
    msgEl.style.display = 'block';
    clearTimeout(showMsg.t);
    showMsg.t = setTimeout(() => { msgEl.style.display = 'none'; }, 4000);
  }

  function onCubeClick(e) {
    const g = e.target.closest && e.target.closest('g.vt-face');
    if (!g) return;
    const plane = FACE[g.dataset.face] && FACE[g.dataset.face].plane;
    if (!plane) return;
    // In the 2x2 MPR the fourth view is turned straight to that plane.
    if (cubeFaceHook && curTile && cubeFaceHook(curTile, plane)) return;
    // The viewer's own menu item for that plane. Its menu acts on the view
    // it was last opened on, so only use it when that is this view.
    const item = document.querySelector(`ul.dropdown-context.ImageArea li[action="${plane}"]`);
    if (!item || !curTile || menuTile !== curTile) {
      showMsg('Right-click this view once, then try again.');
      return;
    }
    if (item.classList.contains('disabled')) { showMsg('Not available for this view.'); return; }
    item.click();
  }

  function update() {
    raf = 0;
    if (!cubeEl && want('mpr')) ensureCube();
    if (!cubeEl) return;
    const ok = shiftOn && want('mpr') && curTile && curTile.isConnected && draw(curTile);
    cubeEl.classList.toggle('vt-on', !!ok);
    placeTools(shiftOn && want('mpr') && toolTile && toolTile.isConnected);
    if (ok) raf = requestAnimationFrame(update);         // follow tumbling live
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(update); };

  // ---- Shift and pointer tracking ----------------------------------------
  // Only the Shift state and which tile is under the mouse are read.
  // Nothing the viewer does with these events is blocked or changed.
  const setShift = (on) => {
    shiftOn = on;
    const root = document.documentElement;
    if (root) root.classList.toggle('vt-shift', on);
    kick();
  };

  // ---- Image-area text hover ---------------------------------------------
  // The text layer ignores the mouse, so hovering is worked out by comparing
  // the mouse position with where each block of text is drawn. Each block
  // grows away from its own corner, so a point inside the small block stays
  // inside the full-size one (no flicker). Read-only: the only change made
  // is a marker attribute on the view.
  let ovTile = null, ovX = 0, ovY = 0, ovIn = null, ovRaf = 0;
  const OV_PAD = 6;
  // Each block of text (other than the one under the flag, which has its
  // own) gets --vt-g from the mouse's distance to it, as the flag's block
  // does: full at 10 px or nearer, none beyond 60 px. Unchanged while a
  // mouse button is held.
  const grown = new Set();
  let ovBtn = 0;
  function regionsNear() {
    if (ovBtn) return;
    const keep = new Set();
    if (skinOn && prefs.quiet && ovIn && ovIn.isConnected) {
      for (const s of ovIn.querySelectorAll(':scope > .Layer_TO_IV > [class*="Region_TO_IV"]:not([data-vt-grp])')) {
        const r = s.getBoundingClientRect();
        if (!r.width) continue;
        const dx = Math.max(r.left - ovX, 0, ovX - r.right), dy = Math.max(r.top - ovY, 0, ovY - r.bottom);
        const g = Math.round(Math.max(0, Math.min(1, (60 - Math.hypot(dx, dy)) / 50)) * 10) / 10;
        if (g > 0) { keep.add(s); if (s.style.getPropertyValue('--vt-g') !== String(g)) s.style.setProperty('--vt-g', String(g)); }
      }
    }
    for (const s of grown) if (!keep.has(s) && !s.hasAttribute('data-vt-grp')) s.style.removeProperty('--vt-g');
    grown.clear();
    for (const s of keep) grown.add(s);
  }
  function ovCheck() {
    ovRaf = 0;
    regionsNear();
    let hit = null;
    if (skinOn && ovIn && ovIn.isConnected) {
      for (const s of ovIn.querySelectorAll(':scope > .Layer_TO_IV > [class*="Region_TO_IV"]')) {
        const r = s.getBoundingClientRect();
        if (r.width > 0 && ovX >= r.left - OV_PAD && ovX <= r.right + OV_PAD &&
            ovY >= r.top - OV_PAD && ovY <= r.bottom + OV_PAD) { hit = ovIn; break; }
      }
    }
    if (hit === ovTile) return;
    if (ovTile) ovTile.removeAttribute('data-vt-ov');
    if (hit) hit.setAttribute('data-vt-ov', '');
    ovTile = hit;
  }
  window.addEventListener('mousemove', (e) => {
    const t = e.target;
    ovIn = t && t.closest ? t.closest('.TileView_IV') : null;
    ovX = e.clientX; ovY = e.clientY; ovBtn = e.buttons;
    if (!ovRaf && (skinOn || ovTile || grown.size)) ovRaf = requestAnimationFrame(ovCheck);
  }, { capture: true, passive: true });
  const ovClear = () => { ovIn = null; ovBtn = 0; if (!ovRaf) ovRaf = requestAnimationFrame(ovCheck); };
  window.addEventListener('mouseout', (e) => { if (!e.relatedTarget) ovClear(); }, { passive: true });
  window.addEventListener('blur', ovClear);

  window.addEventListener('keydown', (e) => { if (e.key === 'Shift') setShift(true); }, true);
  window.addEventListener('keyup', (e) => { if (e.key === 'Shift') setShift(e.shiftKey); }, true);
  window.addEventListener('mousemove', (e) => {
    const t = e.target;
    if (!(cubeEl && cubeEl.contains(t)) && !(toolsEl && toolsEl.contains(t))) {
      const tile = t && t.closest ? t.closest('.TileView_IV') : null;
      curTile = tile && tile.querySelector(':scope > .Localizer_LC_IV') ? tile : null;
      toolTile = tile;
    }
    if (e.shiftKey !== shiftOn) setShift(e.shiftKey); else kick();
  }, { capture: true, passive: true });
  window.addEventListener('blur', () => setShift(false));
  // Remember which view the viewer's own menu was last opened on (the
  // element only).
  window.addEventListener('contextmenu', (e) => {
    const t = e.target;
    if (cubeEl && cubeEl.contains(t)) return;
    menuTile = t && t.closest ? t.closest('.TileView_IV') : null;
  }, { capture: true, passive: true });

  // ---- MPR: linked perpendicular planes -------------------------------------
  // In the 2x2 MPR layout, the axial, coronal and sagittal views become one
  // rigid set of perpendicular planes. Dragging the outer half of a line
  // (beyond its small tick) turns the other two planes about the axis of the
  // view you are in; that view itself does not change. Dragging the inner
  // half moves that plane, dragging the centre moves both (pan), and the
  // pointer shows which, turned to the line. The fourth view shows the
  // picked plane. Dragging in it scrolls fast through its slices; with
  // Shift held, dragging its middle tumbles that view's plane on its own
  // (the other three stay as they are) and dragging nearer its edge turns
  // the picture in its plane, both about the point at its centre; a Reset
  // button shows in its corner. A tumbled plane's line, in a fourth colour,
  // then shows in the other three and can be turned there. Picking another plane's
  // line puts the fourth view back on that plane. A double-click on the
  // centre puts all three back to true axial, coronal and sagittal.
  //
  // The planes are changed through the viewer's own plane objects, so its
  // images, slab, measurements and linked scrolling stay consistent; only
  // the crosshair in those three views is drawn here, because the viewer's
  // own crosshair cannot show tilted lines. Alt+Shift+M turns this on or off.
  (function linkedPlanes() {
    let enabled = want('mpr');
    const NAMES = ['Axial', 'Coronal', 'Sagittal'];
    const COL = { Axial: '#5B9BFF', Coronal: '#E8B04A', Sagittal: '#E0708A', Oblique: '#5FD3BC' };
    const SVGNS2 = 'http://www.w3.org/2000/svg';
    // GAP: the open space in the drawn lines round the centre. CENTRE_R:
    // the round area there that pans (drags the centre), bigger than the
    // gap so it is easy to hit; the lines move their plane outside it.
    const GAP = 14, TICK = 6, CENTRE_R = 26;

    // The viewer's own crosshair and oblique lines are replaced by ours.
    addStyle(`
      .TileView_IV[data-vt-mpr] .Localizer_LC_IV { display: none !important; }
      .vt-mpr-svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%;
        pointer-events: none; z-index: 152; overflow: hidden; }
      .vt-mpr-svg [data-act] { pointer-events: auto; }
      .vt-mpr-svg [data-act="move"] { cursor: move; pointer-events: stroke; }
      .vt-mpr-svg [data-act="rotate"] { cursor: grab; pointer-events: stroke; }
      .vt-mpr-svg [data-act="centre"] { cursor: move; stroke: transparent; stroke-width: 1; transition: stroke 120ms ease; }
      .vt-mpr-svg [data-act="centre"]:hover { stroke: rgba(227, 234, 243, 0.35); }
      .vt-mpr-svg.vt-idle [data-act] { pointer-events: none; }
      .vt-mpr-svg .vt-dot { transition: r 120ms ease, stroke-width 120ms ease; }
      .vt-mpr-svg g:hover > .vt-dot { r: 6.5px; stroke-width: 2px; }
      .vt-mpr-svg .vt-line { transition: stroke-width 120ms ease, opacity 120ms ease; }
      .vt-mpr-svg g:hover > .vt-line { stroke-width: 2px; opacity: 1; }
      html:not(.vt-mpr-drag):not(.vt-shift):not(.vt-handed) .TileView_IV[data-vt-tumble],
      html:not(.vt-mpr-drag):not(.vt-shift):not(.vt-handed) .TileView_IV[data-vt-tumble] *:not(.vt-four):not(.vt-four *):not(.vt-obar):not(.vt-obar *):not(button):not(input):not(select):not(a) {
        cursor: ns-resize !important; }
      html.vt-shift:not(.vt-mpr-drag):not(.vt-handed) .TileView_IV[data-vt-tumble][data-vt-zone="c"],
      html.vt-shift:not(.vt-mpr-drag):not(.vt-handed) .TileView_IV[data-vt-tumble][data-vt-zone="c"] *:not(.vt-four):not(.vt-four *):not(.vt-obar):not(.vt-obar *):not(button):not(input):not(select):not(a) {
        cursor: var(--vt-tumble-cursor, grab) !important; }
      html.vt-shift:not(.vt-mpr-drag):not(.vt-handed) .TileView_IV[data-vt-tumble][data-vt-zone="p"],
      html.vt-shift:not(.vt-mpr-drag):not(.vt-handed) .TileView_IV[data-vt-tumble][data-vt-zone="p"] *:not(.vt-four):not(.vt-four *):not(.vt-obar):not(.vt-obar *):not(button):not(input):not(select):not(a) {
        cursor: var(--vt-spin-cursor, grab) !important; }
      html.vt-mpr-drag, html.vt-mpr-drag * { cursor: var(--vt-drag-cursor, grabbing) !important; }
      /* The fourth view's own scroll bar (the viewer shows none there). */
      .vt-obar { position: absolute; left: 4px; top: 20%; height: 60%; width: 18px; z-index: 501; cursor: pointer !important; opacity: 0.7; transition: opacity 120ms ease; }
      .vt-obar:hover, html.vt-obar-drag .vt-obar { opacity: 1; }
      .vt-obar::before { content: ''; position: absolute; left: 8px; top: 0; bottom: 0; width: 2px; border-radius: 1px; background: rgba(199, 210, 224, 0.4); }
      .vt-obar > i { position: absolute; left: 3px; width: 12px; height: 22px; margin-top: -11px; box-sizing: border-box; border-radius: 4px;
        background: ${C.hover}; border: 1px solid ${C.edge}; cursor: ns-resize !important; }
      .TileView_IV:not([data-vt-tumble]) > .vt-obar { display: none; }
      .vt-four { --g: 0; position: absolute; top: 16px; left: 50%; transform: translateX(-50%); z-index: 2147483000;
        display: flex; align-items: center; padding: calc(3px + 3px * var(--g)); border-radius: 12px; cursor: pointer;
        background: rgba(16, 22, 30, calc(0.55 + 0.33 * var(--g))); font: 500 calc(13px + 4px * var(--g))/1 ${SANS}; color: #A9B6C6;
        user-select: none; white-space: nowrap; opacity: calc(0.75 + 0.25 * var(--g));
        box-shadow: 0 4px 14px rgba(0, 0, 0, calc(0.35 * var(--g))); }
      .vt-four button { all: unset; cursor: pointer; border-radius: 7px; overflow: hidden; box-sizing: border-box;
        padding: calc(5px + 2px * var(--g)) calc(5px + 5px * var(--g)); transition: max-width 120ms ease, padding 120ms ease, opacity 120ms ease; }
      /* Away from the mouse: only the current setting. */
      .vt-four button:not(.on) { max-width: calc(96px * var(--g)); padding-left: calc(10px * var(--g)); padding-right: calc(10px * var(--g)); opacity: var(--g); }
      .vt-four button:hover { background: #1C2735; color: #E3EAF3; }
      .vt-four button.on { background: rgba(91, 155, 255, calc(0.18 * var(--g))); color: #E3EAF3; max-width: 110px; }
      .vt-four .vt-sep { width: 1px; height: calc(14px + 6px * var(--g)); background: #243042; margin: 0 calc(3px * var(--g)); opacity: var(--g); transform: scaleX(var(--g)); }
      .vt-four .vt-th { all: unset; box-sizing: content-box; min-width: 2.2em; text-align: center; color: #C7D2E0; padding: calc(4px + 2px * var(--g)) 5px;
        border-radius: 4px; font: inherit; cursor: text; }
      .vt-four .vt-th:focus { background: #0E141C; box-shadow: inset 0 0 0 1px rgba(91, 155, 255, 0.6); color: #fff; }
      .vt-four .vt-th[readonly] { cursor: pointer; }
      .vt-four.vt-nothick .vt-th { max-width: calc(60px * var(--g)); min-width: 0; padding: 3px calc(4px * var(--g)); overflow: hidden; opacity: calc(0.35 * var(--g)); }
      .vt-four.vt-nothick [data-t] { opacity: calc(0.35 * var(--g)); pointer-events: none; }
      .vt-four.vt-nolink .vt-link, .vt-four.vt-nolink .vt-sep2 { display: none; }
      .vt-four.vt-slab [data-m="MPR"], .vt-four:not(.vt-slab) [data-m="One"] { display: none; }
      .vt-four .vt-sep1 { display: none; }
      .vt-four button[data-m="One"]:not(.on) { max-width: calc(120px * var(--g)); white-space: nowrap; }
      .vt-four.vt-slab .vt-sep1 { display: block; }
      /* The viewer's own 2D / slab icon, where the bar does its job. */
      [data-vt-gone] { display: none !important; }
    `);

    // Small vector helpers on plain [x, y, z] arrays.
    const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    // Rotate v about unit axis k by angle t (radians).
    const rot = (v, k, t) => add(add(mul(v, Math.cos(t)), mul(cross(k, v), Math.sin(t))), mul(k, dot(k, v) * (1 - Math.cos(t))));
    const quiet = (f) => { try { return f(); } catch (e) { return undefined; } };

    const NS = findNS;
    const orig = new WeakMap();        // render -> original { v, u }
    const tiles = new Map();           // tile view model -> { svg, el, hash, fvm }
    let holdUntil = 0, holdBy = null, synthDown = false, hideSeq = 0, passNext = false;
    let failures = 0, pausedUntil = 0, drag = null, pending = null, raf2 = 0;
    // The plane last picked (by its line or handle); the fourth tile shows it.
    let sel = 'Axial';
    // A fourth tile tumbled free of the three planes: its own plane
    // { n, u, p } (through p), per frame. None: it shows the picked plane.
    const oblOf = new WeakMap();
    try { const v = localStorage.getItem('vt-mpr-sel'); if (NAMES.includes(v)) sel = v; } catch (e) { /* storage unavailable */ }

    // A measuring or annotation tool is active: let its clicks through.
    function toolBusy() {
      return !!quiet(() => {
        const V = NS(), U = V.UIMode, m = U.CURRENT.mode;
        return (U.isROIModeType && U.isROIModeType(m)) || m === V.UIModeType.AnnotationCreation;
      });
    }

    function quadrantPlanes(fvm) {
      const V = NS();
      const arr = fvm.getTileViewModelArray();
      if (!arr || arr.length !== 4 || !arr[0].isQuadrantView || !arr[0].isQuadrantView()) return null;
      const by = {};
      for (const t of arr) {
        const r = t.getTileModel().render;
        if (!r || !r.getPlaneType) continue;
        const n = String(V.PlaneType[r.getPlaneType()] || '').replace(/R$/, '');
        if (NAMES.includes(n) || n === 'Oblique') by[n] = t;
      }
      return by.Axial && by.Coronal && by.Sagittal ? by : null;
    }

    // Geometry of one tile, or null while it is still loading.
    function geom(t) {
      const V = NS();
      const r = t.getTileModel().render;
      const div = t.getTileView().getTileViewportDiv();
      const img = r && r.getImageData && r.getImageData();
      const tr = img && img.getTransformation && img.getTransformation();
      if (!tr || !div) return null;
      const w = div.clientWidth, h = div.clientHeight;
      if (!(w > 0 && h > 0)) return null;
      const v = new V.Vector(), u = new V.Vector();
      r.getDirectionVectors(v, u);
      const p = new V.Point();
      tr.convertViewportToPatient(w / 2, h / 2, p);
      if (![v.x, v.y, v.z, p.x, p.y, p.z].every(Number.isFinite)) return null;
      if (!orig.has(r)) orig.set(r, { v: [v.x, v.y, v.z], u: [u.x, u.y, u.z] });
      return { t, r, tr, div, w, h, n: unit([v.x, v.y, v.z]), u: [u.x, u.y, u.z], p: [p.x, p.y, p.z] };
    }

    function frameGeom(fvm) {
      const by = quadrantPlanes(fvm);
      if (!by) return null;
      const g = {};
      for (const k of NAMES) { g[k] = geom(by[k]); if (!g[k]) return null; }
      g.Oblique = by.Oblique ? geom(by.Oblique) : null;
      g.byObl = by.Oblique || null;
      return g;
    }

    // Put the fourth tile on plane (n, u) through point X, keeping its own
    // view centre where possible (dropped onto the plane).
    function setFourth(g, fvm, n, u, X, render, keep) {
      const t = g.byObl, O = g.Oblique;
      if (!t) return;
      const V = NS(), r = t.getTileModel().render;
      const c = keep || (O ? O.p : X);
      const q = sub(c, mul(n, dot(sub(c, X), n)));
      r.updateDirectionVectors(asV(n), asV(u), asP(q));
      quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(fvm, r));
      clearAnnotations(t);
      if (render) t.changedProperty(V.PropertyChangeType.Rotate, false);
    }
    // Check what the fourth tile really shows, and fix it only if it is off
    // the selected plane (so its own pan and zoom are left alone).
    function syncFourth(g, fvm) {
      const ob = oblOf.get(fvm), O = g.Oblique;
      if (!g.byObl) return false;
      // A tumbled plane left from another volume: back to the picked plane.
      if (ob && O && quiet(() => O.tr.isVolumePoint(asP(ob.p))) === false) { oblOf.delete(fvm); for (const [, rec] of tiles) rec.hash = ''; }
      const S = oblOf.get(fvm) || g[sel];
      const so = dot(S.n, S.p);
      let last = fourLast.get(fvm);
      // Just moved the plane shown: wait (briefly) for it to arrive.
      if (last && last.wait) {
        if (Date.now() < last.wait && Math.abs(so - last.from) < 0.01) return false;
        last = null;
      }
      if (O && Math.abs(dot(O.n, S.n)) > 0.9999 && dot(O.u, S.u) > 0.9999) {
        const oo = dot(S.n, O.p);
        if (Math.abs(oo - so) < 1) { fourLast.set(fvm, { so, oo }); return false; }
        // The fourth view scrolled itself (the plane it shows has not
        // moved since): it keeps its place. A tumbled plane moves with it;
        // otherwise the plane it shows moves there, with the crosshair.
        if (last && Math.abs(last.so - so) < 0.01 && Math.abs(last.oo - oo) > 0.01) {
          if (ob) oblOf.set(fvm, { ...ob, p: O.p });
          else {
            const V = NS(), C1 = add(centreOf(g), mul(S.n, oo - dot(S.n, centreOf(g))));
            moveTo(g[sel].r, C1);
            setCrosshair(g, C1);
            quiet(() => fvm.changedProperty(V.PropertyChangeType.Intellilink, false));
            quiet(() => propagate(g, fvm, null));
            fourLast.set(fvm, { wait: Date.now() + 800, from: so });
            return false;
          }
          fourLast.set(fvm, { so: oo, oo });
          return false;
        }
      }
      setFourth(g, fvm, S.n, S.u, S.p, true);
      fourLast.set(fvm, { so, oo: so });
      return true;
    }
    const fourLast = new WeakMap();
    // Fast scroll speeds (menu: slow to fastest), millimetres per pixel.
    const SCROLL_MM = [0.25, 0.5, 1, 2];
    // Where a tile's plane T meets plane (n, p): a point on the line (the
    // nearest to X) and its direction, or null if they are parallel.
    function meet(T, n, p, X) {
      const c = dot(T.n, n), det = 1 - c * c;
      if (det < 1e-6) return null;
      const e1 = dot(T.n, T.p) - dot(T.n, X), e2 = dot(n, p) - dot(n, X);
      const a = (e1 - c * e2) / det, b = (e2 - c * e1) / det;
      return { X: add(X, add(mul(T.n, a), mul(n, b))), d: unit(cross(T.n, n)) };
    }

    // ---- The fourth tile's own projection and thickness ----
    // mode null: same as the other tiles (the viewer's own setting).
    const MODES = ['MPR', 'MIP', 'MinIP', 'AvIP'];
    const LABEL = { MPR: 'MPR', MIP: 'MIP', MinIP: 'MinIP', AvIP: 'Avg' };
    // Thickness steps for − and +, in mm; 0 is "thin" (the thinnest the
    // volume allows).
    const STEPS = [0, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50];
    // Default: the fourth tile on its own, as a 10 mm MIP (the other three
    // are put on plain MPR when the 2x2 first appears). New key, so earlier
    // stored defaults don't carry over.
    const FOUR_KEY = 'vt-mpr-four3';
    let four = { mode: 'MIP', thick: 10 };
    try {
      const o = JSON.parse(localStorage.getItem(FOUR_KEY) || 'null');
      if (o && (o.mode === null || MODES.includes(o.mode)) && o.thick >= 0) four = o;
    } catch (e) { /* storage unavailable */ }
    const saveFour = () => { try { localStorage.setItem(FOUR_KEY, JSON.stringify(four)); } catch (e) { /* storage unavailable */ } };
    const FLAGS = (V) => V.PropertyChangeType.Thickness | V.PropertyChangeType.RenderStatus3D;
    const owned = new WeakSet();       // fourth-tile renders we have overridden

    // What the override really means for this render: thickness kept within
    // what the volume and the viewer allow; at the thinnest it is plain MPR.
    function target(V, r) {
      const PM = V.ProjectionMode;
      const min = r.getMinSlabThickness();
      const max = Math.min(r.getMaxSlabThickness(), quiet(() => V.Settings.AD.ThickMax) || Infinity);
      const T = four.thick > 0 ? Math.min(max, Math.max(min, four.thick)) : min;
      const m = (four.mode === 'MPR' || T <= min + 0.01) ? PM.MPR : PM[four.mode];
      return { m, T, min, max };
    }

    // The viewer sets projection and thickness on all four tiles at once.
    // For the overridden fourth tile, apply our setting instead (VRT, a
    // different kind of view, is let through).
    let applying = false;
    function applyTo(r, base, baseThick) {
      const V = NS(), o = target(V, r);
      applying = true;
      try {
        r.appliedSlabThickness = o.T;
        base.call(r, o.m);
        if (o.m !== V.ProjectionMode.MPR) baseThick.call(r, o.T);
      } finally { applying = false; }
    }
    function patchRender(V) {
      const P = V.Rendering3DStatus && V.Rendering3DStatus.prototype;
      if (!P || P.__vtPatched || typeof P.setProjectionMode !== 'function') return;
      const setPM = P.setProjectionMode, upd = P.updateSlabThicknessAndProjectionMode, thick = P.updateSlabThickness;
      P.setProjectionMode = function (mode) {
        if (enabled && !applying && owned.has(this) && four.mode && mode !== V.ProjectionMode.VRT) { applyTo(this, setPM, thick); return; }
        return setPM.call(this, mode);
      };
      if (typeof upd === 'function') {
        P.updateSlabThicknessAndProjectionMode = function (t) {
          if (enabled && !applying && owned.has(this) && four.mode && this.getProjectionMode() !== V.ProjectionMode.VRT) { applyTo(this, setPM, thick); return true; }
          return upd.call(this, t);
        };
      }
      P.__vtPatched = true;
      P.__vtBase = { setPM, thick };
    }

    // Back to matching the axial tile.
    function unlinkFour(g) {
      const t = g.byObl;
      if (!t) return;
      const V = NS(), r = t.getTileModel().render, PM = V.ProjectionMode;
      if (!owned.has(r)) return;
      owned.delete(r);
      const A = g.Axial.r, m = A.getProjectionMode();
      r.appliedSlabThickness = A.appliedSlabThickness;
      r.setProjectionMode(m);
      if (m !== PM.MPR && m !== PM.VRT) r.updateSlabThickness(Math.min(r.getMaxSlabThickness(), Math.max(r.getMinSlabThickness(), A.getSlabThickness())));
      t.changedProperty(FLAGS(V), false);
    }

    function enforceFour(g) {
      const t = g.byObl;
      if (!t) return;
      const V = NS(), r = t.getTileModel().render, PM = V.ProjectionMode;
      // Linked, or the viewer is showing volume rendering: hands off.
      if (!four.mode || g.Axial.r.getProjectionMode() === PM.VRT) { unlinkFour(g); return; }
      const o = target(V, r);
      const ok = r.getProjectionMode() === o.m &&
        Math.abs(r.getSlabThickness() - (o.m === PM.MPR ? o.min : o.T)) < 0.01;
      owned.add(r);
      if (ok) return;
      const base = V.Rendering3DStatus.prototype.__vtBase;
      if (base) applyTo(r, base.setPM, base.thick); else { r.appliedSlabThickness = o.T; r.setProjectionMode(o.m); if (o.m !== PM.MPR) r.updateSlabThickness(o.T); }
      t.changedProperty(FLAGS(V), false);
    }

    const MM_TITLE = 'Slab thickness in mm (type a value, or thin)';
    const fmtMM = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10) + ' mm';
    // The bar: MPR MIP MinIP Avg | − thickness + | Linked. Away from the
    // mouse only the current setting shows ("MIP 10 mm", "MPR"); as the
    // mouse comes near it opens out to every option (--g, 0 to 1).
    function barEl(div) {
      let c = div.querySelector(':scope > .vt-four');
      if (c) return c;
      c = document.createElement('div');
      c.className = 'vt-four';
      c.style.setProperty('--g', '0');
      c.innerHTML = '<button data-m="One" title="Back to single slices">Single slice</button><span class="vt-sep vt-sep1"></span>' +
        MODES.map((m) => `<button data-m="${m}">${LABEL[m]}</button>`).join('') +
        '<span class="vt-sep"></span><button data-t="-1" title="Thinner">−</button>' +
        '<input class="vt-th" type="text" inputmode="decimal" spellcheck="false" autocomplete="off" title="' + MM_TITLE + '">' +
        '<button data-t="1" title="Thicker">+</button>' +
        '<span class="vt-sep vt-sep2"></span><button data-m="" class="vt-link" title="Same as the other three tiles">Linked</button>';
      div.appendChild(c);
      return c;
    }
    function showBar(c, mode, thick, slab, linkable, fmt) {
      for (const b of c.querySelectorAll('[data-m]')) b.classList.toggle('on', (b.dataset.m || null) === mode);
      c.classList.toggle('vt-nothick', !slab);
      c.classList.toggle('vt-nolink', !linkable);
      const th = c.querySelector('.vt-th');
      const txt = !slab ? '' : fmt ? fmt(thick) : thick > 0 ? fmtMM(thick) : 'thin';
      if (document.activeElement !== th && th.value !== txt) th.value = txt;
      th.readOnly = !slab;
      th.size = Math.max(3, txt.length);
    }
    function fourControl(g) {
      const t = g.byObl, div = t.getTileView().getTileViewportDiv();
      const V = NS(), r = t.getTileModel().render, PM = V.ProjectionMode;
      const c = barEl(div);
      c.classList.remove('vt-slab');
      c.querySelector('.vt-th').title = MM_TITLE;
      c.style.display = g.Axial.r.getProjectionMode() === PM.VRT ? 'none' : '';
      const o = four.mode ? target(V, r) : null;
      const slab = !!four.mode && four.mode !== 'MPR';
      showBar(c, four.mode, o ? (four.thick > 0 ? o.T : 0) : four.thick, slab, true);
      c.__vtCtx = { kind: 'four', r };
      return div;
    }
    // A single 3D plane filling the frame: the bar works on that plane
    // directly. (Came up from the fourth tile: the choice is kept for it.)
    const PMNAME = (V, m) => MODES.find((k) => V.ProjectionMode[k] === m) || null;
    function singleControl(t) {
      const div = t.getTileView().getTileViewportDiv();
      const V = NS(), r = t.getTileModel().render;
      const c = barEl(div);
      c.classList.remove('vt-slab');
      c.querySelector('.vt-th').title = MM_TITLE;
      c.style.display = '';
      const mode = PMNAME(V, r.getProjectionMode());
      const slab = !!mode && mode !== 'MPR';
      showBar(c, mode, slab ? (r.getSlabThickness() <= r.getMinSlabThickness() + 0.01 ? 0 : r.getSlabThickness()) : 0, slab, false);
      c.__vtCtx = { kind: 'single', t, r };
      return div;
    }
    function singleSet(ctx, mode, thick) {
      const V = NS(), r = ctx.r, PM = V.ProjectionMode;
      const min = r.getMinSlabThickness(), max = Math.min(r.getMaxSlabThickness(), quiet(() => V.Settings.AD.ThickMax) || Infinity);
      const T = thick > 0 ? Math.min(max, Math.max(min, thick)) : min;
      const m = mode === 'MPR' || T <= min + 0.01 ? PM.MPR : PM[mode];
      setProj(V, r, m, T);
      ctx.t.changedProperty(FLAGS(V), false);
      // Came up from the fourth tile: it keeps this choice on the way down.
      if (single && single.plane === 'Oblique' && quiet(() => single.f.getTileViewModelArray()[0]) === ctx.t) {
        four.mode = mode; four.thick = thick; saveFour();
      }
    }
    // A 2D stack the viewer can thicken: the same bar, in place of its own
    // 2D / slab icon. "Single slice" is the viewer's plain 2D; MIP, MinIP or
    // Avg switch on its slab mode (or change it), with the slab as a number
    // of slices ("5 slices": the slice and its neighbours, as the viewer's
    // own "x5"), set through the viewer's own slab-mode steps.
    const SLAB_MODES = ['MIP', 'MinIP', 'AvIP'];
    const SLAB_STEPS = [2, 3, 4, 5, 7, 10, 15, 20, 30, 50, 75, 100];
    const SLAB_TITLE = 'Slab thickness in slices (type a number)';
    const fmtSlices = (n) => n > 0 ? n + ' slices' : '';
    const slabMax = (V) => (quiet(() => V.Settings.AD.SlabMaxCount) || 100) + 1;
    let lastSlices = 5;
    const AT = (V, name) => { const A = V.ActionThickness; return A && typeof A[name] === 'function' ? (...a) => A[name](...a) : null; };
    // Can this frame's view be thickened by the viewer (a stack, not read
    // only, in 2D or already in slab mode)? Then: 'flat' or 'slab'.
    function slabKind(V, t) {
      const tm = quiet(() => t.getTileModel()), r = tm && tm.render;
      if (!r || !V.ViewerType) return null;
      const vt = quiet(() => tm.getViewerType());
      // (A flat 2D view's render may only gain the slab methods once the
      // viewer switches it to slab mode, so only slab mode needs them.)
      if (vt === V.ViewerType.P3D) return typeof r.setThickSlabParams === 'function' && typeof r.getThickSlabNeighbourCount === 'function' ? 'slab' : null;
      if (vt !== V.ViewerType.TwoD || !AT(V, 'startThickSlabMode')) return null;
      const ready = quiet(() => V.ActionThickness.isReadyToThick(tm.getImageData()));
      const locked = quiet(() => V.StudyContext.isReadOnlyStudy(t.getStudyIdentifier()) && !V.Settings.AD.IsTMV);
      return ready === true && locked !== true ? 'flat' : null;
    }
    function slabControl(t, fvm, kind) {
      const div = t.getTileView().getTileViewportDiv();
      const V = NS(), r = t.getTileModel().render;
      const c = barEl(div);
      c.style.display = '';
      c.classList.add('vt-slab');
      c.querySelector('.vt-th').title = SLAB_TITLE;
      if (kind === 'slab') {
        const n = r.getThickSlabNeighbourCount() + 1;
        if (n > 1) lastSlices = n;
        showBar(c, SLAB_MODES.find((k) => V.ProjectionMode[k] === r.getProjectionMode()) || null, n, true, false, fmtSlices);
      } else showBar(c, 'One', 0, false, false);
      c.__vtCtx = { kind: 'slab', t, fvm };
      // The viewer's own icon for this, in the same frame, is hidden.
      const icon = quiet(() => div.closest('[id^="FrameView"]').querySelector('.Vtype_FI_IV'));
      if (icon && !icon.querySelector(':scope > .vt-cmp')) { if (!icon.hasAttribute('data-vt-gone')) icon.setAttribute('data-vt-gone', ''); slabIconsNow.add(icon); }
      return div;
    }
    // Icons hidden this pass and the last; one no longer under a bar comes back.
    let slabIcons = new Set(), slabIconsNow = new Set();
    function settleSlabIcons() {
      for (const i of slabIcons) if (!slabIconsNow.has(i)) i.removeAttribute('data-vt-gone');
      slabIcons = slabIconsNow; slabIconsNow = new Set();
    }
    function slabAct(ctx, what) {
      const V = NS(), PM = V.ProjectionMode, t = ctx.t, fvm = ctx.fvm;
      const tm = t.getTileModel(), inSlab = tm.getViewerType() === V.ViewerType.P3D;
      if (what.mode === 'One') { if (inSlab) { const f = AT(V, 'cancelThickSlabMode'); if (f) f(fvm, t); } return; }
      let n = inSlab ? tm.render.getThickSlabNeighbourCount() + 1 : lastSlices;
      if ('step' in what) {
        if (what.step > 0) n = inSlab ? SLAB_STEPS.find((x) => x > n) || n : n;
        else { const below = SLAB_STEPS.filter((x) => x < n); n = below.length ? below[below.length - 1] : 2; }
      }
      if ('thick' in what) n = Math.round(what.thick) || 2;
      // (A mode-only click leaves the thickness as it is.)
      if (!(inSlab && !('step' in what) && !('thick' in what))) n = Math.max(2, Math.min(slabMax(V), n));
      if (n > 1) lastSlices = n;
      const mode = what.mode && SLAB_MODES.includes(what.mode) ? what.mode : null;
      const redraw = () => {
        if (!V.Action3d || typeof V.Action3d.updateP3dViewport !== 'function') return false;
        V.Action3d.updateP3dViewport(fvm); return true;
      };
      if (!inSlab) {
        // Into slab mode as the viewer goes there (it starts on MIP).
        AT(V, 'startThickSlabMode')(fvm, t, n - 1);
        if (mode && mode !== 'MIP') { t.getTileModel().render.setProjectionMode(PM[mode]); redraw(); }
        return;
      }
      // (Count first: the projection is read from it when it changes.)
      tm.render.setThickSlabParams(n - 1);
      if (mode) tm.render.setProjectionMode(PM[mode]);
      // Redrawn as the viewer's own slab menu items do; a plain thickness
      // change also as its thickness action does.
      if (!mode || !redraw()) t.changedProperty(V.PropertyChangeType.Thickness, true);
    }
    // The next step up or down from a thickness (which may sit between steps).
    function nextStep(cur, d) {
      if (d > 0) { const n = STEPS.find((x) => x > cur + 0.01); return n == null ? cur : n; }
      const below = STEPS.filter((x) => x < cur - 0.01);
      return below.length ? below[below.length - 1] : 0;
    }
    function stepThick(d, r) {
      const V = NS();
      four.thick = nextStep(four.thick, d);
      // Keep the stored value within what this volume allows, so the
      // buttons never go on changing nothing.
      const o = r && quiet(() => target(V, r));
      if (o && four.thick > 0) four.thick = Math.min(o.max, four.thick);
    }
    // What a bar press or typed value does, for either kind of bar.
    function barAct(c, what) {
      const ctx = c && c.__vtCtx;
      if (!ctx) return;
      if (ctx.kind === 'slab') { quiet(() => slabAct(ctx, what)); scan(); return; }
      if (ctx.kind === 'four') {
        if ('mode' in what) four.mode = what.mode;
        if ('step' in what) stepThick(what.step, ctx.r);
        if ('thick' in what) four.thick = what.thick;
        // (while it previews an export, the choice is the export's)
        if (exp.pv && exp.pv.r === ctx.r) { exp.proj = { mode: four.mode, thick: four.thick }; try { localStorage.setItem(EXP_PROJ, JSON.stringify(exp.proj)); } catch (e) { /* storage unavailable */ } }
        else saveFour();
        scan();
        return;
      }
      const V = NS(), r = ctx.r;
      let mode = PMNAME(V, r.getProjectionMode()) || 'MPR';
      const min = r.getMinSlabThickness();
      let thick = mode !== 'MPR' && r.getSlabThickness() > min + 0.01 ? r.getSlabThickness() : 0;
      if (what.mode) { mode = what.mode; if (mode !== 'MPR' && !thick) thick = four.thick || 10; }
      if ('step' in what) thick = nextStep(thick, what.step);
      if ('thick' in what) thick = what.thick;
      quiet(() => singleSet(ctx, mode, thick));
      scan();
    }
    // A typed thickness: a number in mm, or "thin".
    function readThick(txt) {
      const t = String(txt).trim().toLowerCase();
      if (!t) return null;
      if (/^thin/.test(t)) return 0;
      const v = parseFloat(t.replace(',', '.').replace(/^×/, ''));
      return Number.isFinite(v) && v >= 0 ? Math.min(200, Math.round(v * 10) / 10) : null;
    }
    // Opening out as the mouse comes near (and while typing in it).
    let nearRaf = 0, nearX = -1e4, nearY = -1e4;
    function updateNear() {
      nearRaf = 0;
      for (const c of document.querySelectorAll('.vt-four')) {
        const b = c.getBoundingClientRect();
        if (!b.width) continue;
        const dx = Math.max(b.left - nearX, 0, nearX - b.right), dy = Math.max(b.top - nearY, 0, nearY - b.bottom);
        // Only from inside its own view: not from the toolbar or the view next door.
        const v = (c.closest('.TileView_IV, [id^="FrameView"]') || c.parentElement).getBoundingClientRect();
        const inView = nearX >= v.left && nearX <= v.right && nearY >= v.top && nearY <= v.bottom;
        let gv = inView ? Math.max(0, Math.min(1, (90 - Math.hypot(dx, dy)) / 70)) : 0;
        if (c.contains(document.activeElement)) gv = 1;
        gv = Math.round(gv * 20) / 20;
        if (c.style.getPropertyValue('--g') !== String(gv)) c.style.setProperty('--g', String(gv));
      }
    }
    window.addEventListener('mousemove', (e) => {
      nearX = e.clientX; nearY = e.clientY;
      if (!nearRaf && document.querySelector('.vt-four')) nearRaf = requestAnimationFrame(updateNear);
    }, { capture: true, passive: true });
    document.addEventListener('mouseleave', () => { nearX = nearY = -1e4; if (!nearRaf) nearRaf = requestAnimationFrame(updateNear); });
    // Typing in the thickness: keys stay in the field, not the viewer.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      window.addEventListener(type, (e) => {
        const th = e.target && e.target.closest && e.target.closest('.vt-four .vt-th');
        if (!th) return;
        e.stopImmediatePropagation();
        if (type !== 'keydown') return;
        if (e.key === 'Enter') { e.preventDefault(); th.blur(); }
        else if (e.key === 'Escape') { e.preventDefault(); th.dataset.vtCancel = '1'; th.blur(); }
      }, true);
    }
    document.addEventListener('focusin', (e) => {
      const th = e.target && e.target.closest && e.target.closest('.vt-four .vt-th');
      if (!th || th.readOnly) return;
      th.dataset.vtWas = th.value;
      th.value = th.value.replace(/\s*(mm|slices)$/, '').replace(/^×/, '');
      setTimeout(() => { if (document.activeElement === th) th.select(); }, 0);
      updateNear();
    }, true);
    document.addEventListener('focusout', (e) => {
      const th = e.target && e.target.closest && e.target.closest('.vt-four .vt-th');
      if (!th || !('vtWas' in th.dataset)) return;
      // Escape, or the window losing focus mid-typing: nothing changes.
      const cancel = th.dataset.vtCancel === '1' || !document.hasFocus();
      delete th.dataset.vtCancel;
      const v = cancel || th.readOnly ? null : readThick(th.value);
      th.value = th.dataset.vtWas;
      delete th.dataset.vtWas;
      if (v != null) barAct(th.closest('.vt-four'), { thick: v });
      setTimeout(updateNear, 0);
    }, true);
    // The control's clicks are ours; the viewer never sees them. A press that
    // started elsewhere and is let go over the control still goes to the viewer.
    let ctlPress = false, wheelAcc = 0, wheelAt = 0;
    // The control under the pointer, even if a layer of the viewer's sits
    // on top of it and gets the event.
    const inRect = (el, e) => { const b = el.getBoundingClientRect(); return e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom; };
    function ctlAt(e) {
      const direct = e.target && e.target.closest && e.target.closest('.vt-four');
      if (direct) return { c: direct, b: e.target.closest('button, input') };
      if (!('clientX' in e)) return null;
      // Not when the press is on a control of the viewer's own.
      if (e.target && e.target.closest && e.target.closest('button, input, select, textarea, a, [role="menu"], [role="menuitem"]')) return null;
      for (const c of document.querySelectorAll('.vt-four')) {
        if (getComputedStyle(c).visibility !== 'visible' || c.closest('.vt-switching') || !inRect(c, e)) continue;
        const tile = c.closest('.TileView_IV');
        if (tile && e.target && !tile.contains(e.target)) continue;
        return { c, b: [...c.querySelectorAll('button, input')].find((b) => getComputedStyle(b).pointerEvents !== 'none' && inRect(b, e)) || null, byPos: true };
      }
      return null;
    }
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel']) {
      window.addEventListener(type, (e) => {
        const hitC = ctlAt(e), c = hitC && hitC.c;
        const up = type === 'pointerup' || type === 'mouseup' || type === 'click';
        if (!c) { if (type === 'click') ctlPress = false; return; }
        // Plain MPR or Linked: the wheel scrolls the slices as usual.
        if (type === 'wheel' && c.classList.contains('vt-nothick')) return;
        if (up && !ctlPress) return;
        if (type === 'pointerdown') ctlPress = true;
        if (type === 'click') ctlPress = false;
        e.stopImmediatePropagation();
        const b = hitC.b, field = !!b && b.matches('input');
        // (Cancelling pointer events would stop the mouse events that
        // follow; cancelling a press on the field would stop it focusing.)
        if (type === 'mousedown' || type === 'wheel' || type === 'contextmenu' || type === 'dblclick') {
          if (!(field && type === 'mousedown' && !b.readOnly)) e.preventDefault();
        }
        if (type === 'mousedown' && e.button === 0) {
          ctlPress = true;
          note('bar press', hitC.byPos ? 'by position' : 'direct', b ? (b.dataset.m !== undefined ? b.dataset.m || 'Linked' : b.dataset.t || 'field') : '-');
          if (field) { if (hitC.byPos && !b.readOnly) b.focus(); }
          else if (b && 'm' in b.dataset) barAct(c, { mode: b.dataset.m || null });
          else if (b && b.dataset.t) barAct(c, { step: +b.dataset.t });
        } else if (type === 'wheel' && e.deltaY) {
          // One step per notch, however fine-grained the wheel or trackpad.
          const now = Date.now();
          if (now - wheelAt > 400) wheelAcc = 0;
          wheelAt = now;
          wheelAcc += e.deltaY;
          if (Math.abs(wheelAcc) >= 60) { barAct(c, { step: wheelAcc < 0 ? 1 : -1 }); wheelAcc = 0; }
        }
      }, { capture: true, passive: false });
    }
    window.addEventListener('mouseup', () => { setTimeout(() => { ctlPress = false; }, 0); }, false);

    // Where the three planes meet.
    function centreOf(g) {
      const [a, b, c] = NAMES.map((k) => g[k]);
      const d1 = dot(a.n, a.p), d2 = dot(b.n, b.p), d3 = dot(c.n, c.p);
      const det = dot(a.n, cross(b.n, c.n));
      if (Math.abs(det) < 1e-6) return a.p;
      return mul(add(add(mul(cross(b.n, c.n), d1), mul(cross(c.n, a.n), d2)), mul(cross(a.n, b.n), d3)), 1 / det);
    }

    const toView = (tr, X) => {
      const V = NS();
      const o = new V.Point();
      tr.convertPatientToViewport(new V.Point(X[0], X[1], X[2]), o);
      return [o.x, o.y];
    };
    const toPatient = (tr, x, y) => {
      const V = NS();
      const o = new V.Point();
      tr.convertViewportToPatient(x, y, o);
      return [o.x, o.y, o.z];
    };

    function el(tag, attrs, parent) {
      const e = document.createElementNS(SVGNS2, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(e);
      return e;
    }

    // Mouse pointers that show what a drag will do, turned to match the line:
    // a four-way arrow at the centre (pan), a two-way arrow across the inner
    // half of a line (move that plane), and a curved arrow on the outer half
    // (rotate about the centre). White with a dark outline, 32 px, hotspot in
    // the middle. Drawn locally; nothing is loaded.
    const CURSOR_PATHS = {
      pan: 'M16 2L20.5 7H17.6V14.4H25V11.5L30 16L25 20.5V17.6H17.6V25H20.5L16 30L11.5 25H14.4V17.6H7V20.5L2 16L7 11.5V14.4H14.4V7H11.5Z',
      move: 'M16 3L21.5 9.5H18V22.5H21.5L16 29L10.5 22.5H14V9.5H10.5Z',
      rotate: null
    };
    const ROTATE_SVG =
      "<path d='M15.5 8Q24 16 15.5 24' fill='none' stroke='#0A0E13' stroke-width='5.5' stroke-linecap='round'/>" +
      "<path d='M12.6 3.6L20.3 5.2L14.6 10.9Z M12.6 28.4L20.3 26.8L14.6 21.1Z' fill='white' stroke='#0A0E13' stroke-width='1.6' stroke-linejoin='round'/>" +
      "<path d='M15.5 8Q24 16 15.5 24' fill='none' stroke='white' stroke-width='2.4' stroke-linecap='round'/>";
    // A gyroscope: two rings round a centre dot.
    const TUMBLE_SVG =
      "<ellipse cx='16' cy='16' rx='12' ry='5' fill='none' stroke='#0A0E13' stroke-width='4.2'/>" +
      "<ellipse cx='16' cy='16' rx='5' ry='12' fill='none' stroke='#0A0E13' stroke-width='4.2'/>" +
      "<ellipse cx='16' cy='16' rx='12' ry='5' fill='none' stroke='white' stroke-width='1.6'/>" +
      "<ellipse cx='16' cy='16' rx='5' ry='12' fill='none' stroke='white' stroke-width='1.6'/>" +
      "<circle cx='16' cy='16' r='2.4' fill='white' stroke='#0A0E13' stroke-width='1.2'/>";
    const FALLBACK = { pan: 'move', move: 'move', rotate: 'grab', tumble: 'grab' };
    const cursorCache = new Map();
    const setTumbleCursor = () => { const r = document.documentElement; if (r) r.style.setProperty('--vt-tumble-cursor', cursorFor('tumble', 0)); else requestAnimationFrame(setTumbleCursor); };
    // kind: pan | move | rotate; deg: screen angle of the line's outward
    // direction (rotate) or of the line itself (move, pan).
    function cursorFor(kind, deg) {
      const a = ((Math.round(deg / 5) * 5) % 360 + 360) % 360;
      const key = kind + a;
      let c = cursorCache.get(key);
      if (!c) {
        const body = kind === 'rotate' ? ROTATE_SVG : kind === 'tumble' ? TUMBLE_SVG :
          `<path d='${CURSOR_PATHS[kind]}' fill='white' stroke='#0A0E13' stroke-width='1.6' stroke-linejoin='round'/>`;
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32'>` +
          `<g transform='rotate(${a} 16 16)'>${body}</g></svg>`;
        c = `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, ${FALLBACK[kind]}`;
        cursorCache.set(key, c);
      }
      return c;
    }

    function draw(name, g, C, fvm, busy, as) {
      const T = g[name];
      const plane = as || name;
      // Work out the picture on screen first; redraw only when it changes
      // (this also catches zoom, pan, flip and in-plane rotation).
      const c2 = toView(T.tr, C);
      const s2 = toView(T.tr, add(C, mul(T.u, 50)));
      const lines = [];
      for (const other of NAMES) {
        if (other === plane) continue;
        const d = unit(cross(T.n, g[other].n));
        const e2 = toView(T.tr, add(C, mul(d, 50)));
        let dx = e2[0] - c2[0], dy = e2[1] - c2[1];
        const dl = Math.hypot(dx, dy) || 1;
        lines.push({ other, dx: dx / dl, dy: dy / dl });
      }
      if (![...c2, ...s2].every(Number.isFinite)) return;
      // The fourth tile's own plane, when it is tumbled free of the set.
      const ob = oblOf.get(fvm);
      let oline = null;
      if (ob) {
        const m = meet(T, ob.n, ob.p, C);
        if (m) {
          const a2 = toView(T.tr, m.X), b2 = toView(T.tr, add(m.X, mul(m.d, 50)));
          const ox = b2[0] - a2[0], oy = b2[1] - a2[1], ol = Math.hypot(ox, oy);
          if (ol > 1e-6 && [...a2].every(Number.isFinite)) oline = { x: a2[0], y: a2[1], dx: ox / ol, dy: oy / ol, X: m.X };
        }
      }
      const hi = ob ? null : sel;
      const hash = [plane, hi, ...[T.w, T.h, ...c2, ...s2, ...lines.flatMap((l) => [l.dx, l.dy]),
        ...(oline ? [oline.x, oline.y, oline.dx, oline.dy] : [])].map((x) => x.toFixed(2))].join('|');

      let rec = tiles.get(T.t);
      const tileEl = T.div.closest('.TileView_IV') || T.div;
      if (!rec || !rec.svg.isConnected) {
        const svg = el('svg', { class: 'vt-mpr-svg' });
        T.div.appendChild(svg);
        rec = { svg, el: tileEl, hash: '' };
        tiles.set(T.t, rec);
      }
      rec.seen = true;
      rec.fvm = fvm;
      rec.svg.classList.toggle('vt-idle', busy);
      if (hash !== rec.hash) {
        rec.hash = hash;
        const svg = rec.svg;
        svg.replaceChildren();
        svg.setAttribute('viewBox', `0 0 ${T.w} ${T.h}`);
        el('rect', { x: 0, y: 0, width: T.w, height: 3, fill: COL[plane], opacity: 0.85 }, svg);
        const L = Math.hypot(T.w, T.h);
        // Distance from the centre to the tile edge along a direction.
        const toEdge = (sx, sy) => {
          const tx = sx > 1e-9 ? (T.w - c2[0]) / sx : sx < -1e-9 ? -c2[0] / sx : Infinity;
          const ty = sy > 1e-9 ? (T.h - c2[1]) / sy : sy < -1e-9 ? -c2[1] / sy : Infinity;
          return Math.min(tx, ty);
        };
        const deg = (x, y) => Math.atan2(y, x) * 180 / Math.PI;
        for (const { other, dx, dy } of lines) {
          if (!dx && !dy) continue; // plane seen edge-on: no line
          const grp = el('g', {}, svg);
          const at = (t) => [c2[0] + dx * t, c2[1] + dy * t];
          const seg = (a, b) => { const p = at(a), q = at(b); return `M${p[0]},${p[1]}L${q[0]},${q[1]}`; };
          const col = COL[other];
          const ids = { 'data-tile': plane, 'data-src': name, 'data-plane': other };
          el('path', { d: seg(GAP, L) + seg(-GAP, -L), class: 'vt-line', stroke: col, 'stroke-width': other === hi ? 2.2 : 1.2, opacity: 0.9, fill: 'none' }, grp);
          for (const sgn of [1, -1]) {
            // Inner half of each arm (centre to half way to the tile edge):
            // move the plane. Outer half: rotate. A short tick marks the change.
            const te = toEdge(dx * sgn, dy * sgn);
            const mid = sgn * Math.max(CENTRE_R + 10, Number.isFinite(te) ? Math.max(0, te) / 2 : 0);
            const m = at(mid);
            el('path', { d: `M${m[0] - dy * TICK},${m[1] + dx * TICK}L${m[0] + dy * TICK},${m[1] - dx * TICK}`,
              stroke: col, 'stroke-width': 1.5, opacity: 0.9, fill: 'none', class: 'vt-tick' }, grp);
            el('path', { d: seg(sgn * CENTRE_R, mid), stroke: 'transparent', 'stroke-width': 9, fill: 'none',
              'data-act': 'move', style: 'cursor:' + cursorFor('move', deg(dx, dy)), ...ids }, grp);
            el('path', { d: seg(mid, sgn * L), stroke: 'transparent', 'stroke-width': 9, fill: 'none',
              'data-act': 'rotate', style: 'cursor:' + cursorFor('rotate', deg(dx * sgn, dy * sgn)), ...ids }, grp);
          }
        }
        if (oline) {
          // The fourth tile's plane: drag it to turn it about this view's axis.
          const grp = el('g', {}, svg), { x, y, dx, dy } = oline;
          const d = `M${x - dx * L},${y - dy * L}L${x + dx * L},${y + dy * L}`;
          el('path', { d, class: 'vt-line', stroke: COL.Oblique, 'stroke-width': 1.8, opacity: 0.95, fill: 'none' }, grp);
          // As the other lines: from its point nearest the centre, the inner
          // half of each arm (to half way to the tile edge) moves the plane
          // across, the outer half turns it; a short tick marks the change.
          // Not grabbable near the centre, where the other lines' handles are.
          const near = Math.hypot(x - c2[0], y - c2[1]) < CENTRE_R + 4;
          const edge = (sx, sy) => {
            const tx = sx > 1e-9 ? (T.w - x) / sx : sx < -1e-9 ? -x / sx : Infinity;
            const ty = sy > 1e-9 ? (T.h - y) / sy : sy < -1e-9 ? -y / sy : Infinity;
            return Math.min(tx, ty);
          };
          const seg = (a, b) => `M${x + dx * a},${y + dy * a}L${x + dx * b},${y + dy * b}`;
          const ids = { 'data-tile': plane, 'data-src': name, 'data-plane': 'Oblique' };
          for (const sgn of [1, -1]) {
            const a = near ? CENTRE_R + 4 : 0, te = edge(dx * sgn, dy * sgn);
            const mid = sgn * Math.max(a + 10, Number.isFinite(te) ? Math.max(0, te) / 2 : 0);
            const m = [x + dx * mid, y + dy * mid];
            el('path', { d: `M${m[0] - dy * TICK},${m[1] + dx * TICK}L${m[0] + dy * TICK},${m[1] - dx * TICK}`,
              stroke: COL.Oblique, 'stroke-width': 1.5, opacity: 0.9, fill: 'none', class: 'vt-tick' }, grp);
            el('path', { d: seg(sgn * a, mid), stroke: 'transparent', 'stroke-width': 9, fill: 'none', 'data-act': 'omove',
              style: 'cursor:' + cursorFor('move', deg(dx, dy)), ...ids }, grp);
            el('path', { d: seg(mid, sgn * L), stroke: 'transparent', 'stroke-width': 9, fill: 'none', 'data-act': 'orotate',
              style: 'cursor:' + cursorFor('rotate', deg(dx * sgn, dy * sgn)), ...ids }, grp);
          }
        }
        const cg = el('g', {}, svg);
        el('circle', { cx: c2[0], cy: c2[1], r: 3, class: 'vt-dot', fill: '#E3EAF3', stroke: '#0A0E13', 'stroke-width': 1 }, cg);
        const l0 = lines[0];
        el('circle', { cx: c2[0], cy: c2[1], r: CENTRE_R, fill: 'transparent', 'data-act': 'centre', 'data-tile': plane, 'data-src': name,
          style: 'cursor:' + cursorFor('pan', l0 ? deg(l0.dx, l0.dy) % 90 : 0) }, cg);
      }
      // Hide the viewer's own straight crosshair only once ours is drawn.
      tileEl.setAttribute('data-vt-mpr', name);
    }

    function dropRec(t, rec) {
      const c = rec.svg.parentNode && rec.svg.parentNode.querySelector(':scope > .vt-four');
      if (c) c.remove();
      rec.svg.remove();
      rec.el.removeAttribute('data-vt-mpr');
      tiles.delete(t);
    }
    // Tiles where a drag tumbles the set (the fourth tile of each MPR).
    const tumbleTiles = new Map(), tumbleSeen = new Set();
    // Where the crosshair was when each MPR was first seen (for Reset).
    const firstC = new WeakMap();
    function dropTumble(te) {
      te.removeAttribute('data-vt-tumble');
      const ob = te.querySelector(':scope > .vt-obar');
      if (ob) ob.remove();
      if (te.getAttribute('data-vt-mpr') === 'Oblique') te.removeAttribute('data-vt-mpr');
      tumbleTiles.delete(te);
    }
    function clearAll() {
      slabIconsNow = new Set(); settleSlabIcons();
      for (const i of document.querySelectorAll('[data-vt-gone]')) i.removeAttribute('data-vt-gone');
      for (const te of [...tumbleTiles.keys()]) dropTumble(te);
      for (const [t, rec] of [...tiles]) dropRec(t, rec);
      for (const c of document.querySelectorAll('.vt-four')) c.remove();
      dropSplit(new Set());
    }

    // Back to true axial, coronal and sagittal, through the current centre.
    function resetFrame(fvm, at) {
      const V = NS(), g = frameGeom(fvm);
      if (!g) return;
      oblOf.delete(fvm);
      const C = at || centreOf(g);
      for (const k of NAMES) {
        const r = g[k].r;
        const v = new V.Vector(), u = new V.Vector();
        let ok = !!quiet(() => { V.Rendering3DStatus.getDirVecForPlane(r.getPlaneType(), v, u); return true; });
        if (!ok) { const o = orig.get(r); if (!o) continue; v.set(...o.v); u.set(...o.u); }
        r.updateDirectionVectors(v, u, asP(C));
        clearAnnotations(g[k].t);
      }
      setCrosshair(g, C);
      quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(fvm));
      fvm.changedProperty(V.PropertyChangeType.Rotate, true);
    }
    // The fourth view maximised on its own (the other three are hidden, so
    // the 2x2 set cannot be read): turn just that view, through its centre.
    function cubeFaceSingle(te, plane) {
      const V = NS(), hit = tileAt(te);
      if (!hit) return false;
      const t = hit.t, r = t.getTileModel().render;
      if (!r || !r.updateDirectionVectors || planeName(V, r) !== 'Oblique') return false;
      const G = geom(t);
      if (!G) return false;
      const pt = V.PlaneType[plane + 'R'] !== undefined ? V.PlaneType[plane + 'R'] : V.PlaneType[plane];
      if (pt === undefined) return false;
      const v = new V.Vector(), u = new V.Vector();
      V.Rendering3DStatus.getDirVecForPlane(pt, v, u);
      if (![v.x, v.y, v.z, u.x, u.y, u.z].every(Number.isFinite) || !Math.hypot(v.x, v.y, v.z)) return false;
      const n = unit([v.x, v.y, v.z]), uu = [u.x, u.y, u.z];
      // Through the crosshair centre: the hidden three still know their
      // planes (any screen point of a view lies on its plane).
      const P = quiet(() => {
        const by = quadrantPlanes(hit.f);
        if (!by) return null;
        const pl = {};
        for (const k of NAMES) {
          const rk = by[k].getTileModel().render, tr = rk.getImageData().getTransformation();
          const a = new V.Vector(), b = new V.Vector(), q = new V.Point();
          rk.getDirectionVectors(a, b);
          tr.convertViewportToPatient(0, 0, q);
          const nn = [a.x, a.y, a.z], pp = [q.x, q.y, q.z];
          if (![...nn, ...pp].every(Number.isFinite)) return null;
          pl[k] = { n: unit(nn), p: pp };
        }
        const c = centreOf(pl);
        return c.every(Number.isFinite) ? c : null;
      }) || G.p;
      r.updateDirectionVectors(asV(n), asV(uu), asP(P));
      oblOf.set(hit.f, { n, u: uu, p: P });
      quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(hit.f, r));
      clearAnnotations(t);
      t.changedProperty(V.PropertyChangeType.Rotate, true);
      for (const [, rec] of tiles) rec.hash = '';
      return true;
    }
    // How far the fourth view's plane can move along its normal from where
    // it is, either way, inside the scan (halving to the edge, to 0.1 mm).
    function reach(O, base, n) {
      const inside = (k) => quiet(() => O.tr.isVolumePoint(asP(add(base, mul(n, k))))) !== false;
      if (!inside(0)) return null;
      const edge = (sgn) => {
        let lo = 0, hi = 50;
        while (inside(sgn * hi) && hi < 4000) { lo = hi; hi *= 2; }
        if (hi >= 4000) return null;
        for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (inside(sgn * mid)) lo = mid; else hi = mid; }
        return sgn * lo;
      };
      const a = edge(-1), b = edge(1);
      return a === null || b === null || b - a < 1 ? null : { a, b };
    }
    // The bar's top is where a drag up goes (the menu's way).
    const barUp = () => (prefs.scroll.up === 'flip' ? -1 : 1);
    // Measured from where a scroll moves from: a tumbled plane's own
    // centre, otherwise the crosshair (the picked plane moves with it).
    const barBase = (g, fvm) => (oblOf.get(fvm) ? g.Oblique.p : centreOf(g));
    function placeBar(te, g, fvm) {
      let bar = te.querySelector(':scope > .vt-obar');
      const O = g.Oblique;
      const r = O && reach(O, barBase(g, fvm), O.n);
      if (!r) { if (bar) bar.style.display = 'none'; return; }
      if (!bar) { bar = document.createElement('div'); bar.className = 'vt-obar'; bar.title = 'Scroll'; bar.innerHTML = '<i></i>'; te.appendChild(bar); }
      bar.style.display = '';
      const f = barUp() > 0 ? -r.a / (r.b - r.a) : r.b / (r.b - r.a);
      const th = bar.firstChild, top = (Math.max(0, Math.min(1, f)) * 100).toFixed(2) + '%';
      if (th.style.top !== top) th.style.top = top;
    }
    // Reset over any of an MPR's views (Shift held): the four views back
    // to equal sizes, the viewer's own reset (as Shift+R) for each of them,
    // for pan, zoom and window, then the planes back to true axial, coronal
    // and sagittal through where the crosshair was when this MPR opened,
    // and the fourth view back to its picked plane.
    function resetMpr(fvm) {
      if (!enabled || drag) return;
      const V = NS();
      split.x = 0.5; split.y = 0.5;
      saveSplit();
      quiet(() => relayout(fvm));
      const eh = quiet(() => V.MainViewModel.getInstance().getEventHandler());
      for (const t of quiet(() => fvm.getTileViewModelArray()) || []) {
        quiet(() => eh.executeActionByType(V.ActionMessageType.ResetAll, V.ViewType.Tile, null, null, t));
      }
      // The planes after the viewer's own reset has run (it may take a
      // moment, and may set planes of its own): again a little later.
      const planes = () => {
        if (drag) return;
        try { resetFrame(fvm, firstC.get(fvm)); } catch (err) { console.warn('Viewer tweaks: reset planes', err); }
        for (const [, rec] of tiles) rec.hash = '';
        scan();
      };
      setTimeout(planes, 60);
      setTimeout(planes, 500);
    }
    // A face of the orientation cube clicked over the fourth view: show the
    // true plane for that face through the crosshair centre.
    cubeFaceHook = (te, plane) => {
      if (!enabled || !NAMES.includes(plane)) return false;
      const fvm = tumbleTiles.get(te);
      const g = fvm && quiet(() => frameGeom(fvm));
      if (!g || !g.byObl) return !!quiet(() => cubeFaceSingle(te, plane));
      return !!quiet(() => {
        const V = NS(), r = g[plane].r;
        const v = new V.Vector(), u = new V.Vector();
        let ok = !!quiet(() => { V.Rendering3DStatus.getDirVecForPlane(r.getPlaneType(), v, u); return true; });
        let n, uu;
        if (ok && [v.x, v.y, v.z, u.x, u.y, u.z].every(Number.isFinite) && Math.hypot(v.x, v.y, v.z) > 0) { n = unit([v.x, v.y, v.z]); uu = [u.x, u.y, u.z]; }
        else { const o = orig.get(r); if (!o) return false; n = unit(o.v); uu = o.u; }
        const C = centreOf(g);
        oblOf.set(fvm, { n, u: uu, p: C });
        setFourth(g, fvm, n, uu, C, true);
        for (const [, rec] of tiles) rec.hash = '';
        return true;
      });
    };
    // Leave the planes straight before handing back to the viewer's crosshair.
    function resetAll() {
      const seen = new Set();
      for (const [, rec] of tiles) {
        if (!rec.fvm || seen.has(rec.fvm)) continue;
        seen.add(rec.fvm);
        quiet(() => resetFrame(rec.fvm));
        quiet(() => { const g = frameGeom(rec.fvm); if (g) unlinkFour(g); });
      }
    }

    // The scale ruler is drawn by the viewer on a canvas in a plain
    // annotation layer: after each of its draws the layer is marked, and the
    // "seldom used" sheet hides marked layers. Drawing itself is unchanged.
    function patchScale(V) {
      const P = V.ScaleMarkerLayerView && V.ScaleMarkerLayerView.prototype;
      if (!P || typeof P.draw !== 'function' || Object.prototype.hasOwnProperty.call(P, '__vtScale')) return;
      Object.defineProperty(P, '__vtScale', { value: true });
      const orig = P.draw;
      P.draw = function () {
        const r = orig.apply(this, arguments);
        const el = this.layerEl;
        if (el && el.setAttribute && !el.hasAttribute('data-vt-scale')) el.setAttribute('data-vt-scale', '');
        return r;
      };
    }
    // The viewer hit-tests its crosshair from its own data, not the page, so
    // its hidden lines could still be grabbed. Ignore them in our tiles.
    function patchLocalizer(V) {
      const P = V.LocalizerView && V.LocalizerView.prototype;
      if (!P || P.__vtPatched || typeof P.handleSelection !== 'function') return;
      const base = P.handleSelection;
      P.handleSelection = function (...args) {
        if (enabled && quiet(() => this.localizerDiv.closest('.TileView_IV[data-vt-mpr]'))) {
          this.tumbleSelPtIdx = -1;
          this.hitMark = 0; // HitMarker.None
          return;
        }
        return base.apply(this, args);
      };
      P.__vtPatched = true;
    }

    // ---- 2x2 split: drag the lines between the four tiles ----
    // The viewer places the four tiles itself (PositionTilesInFrame, on
    // every layout and window resize) and tells each tile its size
    // (setTileDimension), which also sizes its canvas, so the server
    // renders at the new size. After the viewer's own layout, the tiles
    // are given the split from here instead of equal quarters.
    const SPLIT_KEY = 'vt-mpr-split';
    const clampF = (v) => Math.min(0.8, Math.max(0.2, Number.isFinite(v) ? v : 0.5));
    let split = (() => { try { const o = JSON.parse(localStorage.getItem(SPLIT_KEY)); return o ? { x: clampF(o.x), y: clampF(o.y) } : { x: 0.5, y: 0.5 }; } catch (err) { return { x: 0.5, y: 0.5 }; } })();
    const saveSplit = () => { try { localStorage.setItem(SPLIT_KEY, JSON.stringify(split)); } catch (err) { /* storage unavailable */ } };
    let splitDrag = null, splitDropUntil = 0;
    const splitInit = new WeakSet(), splitOn = new Set();
    const quadTiles = (f) => {
      const ts = quiet(() => f.getTileViewModelArray());
      if (!ts || ts.length !== 4 || !quiet(() => ts[0].isQuadrantView())) return null;
      if (quiet(() => f.span.spanCount) > 1) return null;
      return ts;
    };
    const isRect = (r) => r && ['left', 'top', 'width', 'height'].every((k) => Number.isFinite(r[k]));
    // The four tiles' outer box and the gaps between them, from the
    // viewer's own (equal) layout.
    function quadBox(d) {
      const gx = d[1].left - (d[0].left + d[0].width), gy = d[2].top - (d[0].top + d[0].height);
      const L = d[0].left, T = d[0].top;
      const W = d[1].left + d[1].width - L - gx, H = d[2].top + d[2].height - T - gy;
      return W > 40 && H > 40 && gx >= 0 && gy >= 0 ? { L, T, W, H, gx, gy } : null;
    }
    function applySplit(f) {
      const ts = quadTiles(f);
      if (!enabled || Date.now() < pausedUntil || !ts || Math.abs(split.x - 0.5) < 0.005 && Math.abs(split.y - 0.5) < 0.005) return;
      const d = ts.map((t) => t.tileDimension);
      if (!d.every(isRect)) return;
      const b = quadBox(d);
      if (!b) return;
      const w0 = Math.round(b.W * split.x), h0 = Math.round(b.H * split.y);
      const want = [
        [b.L, b.T, w0, h0], [b.L + w0 + b.gx, b.T, b.W - w0, h0],
        [b.L, b.T + h0 + b.gy, w0, b.H - h0], [b.L + w0 + b.gx, b.T + h0 + b.gy, b.W - w0, b.H - h0]
      ];
      ts.forEach((t, i) => {
        const r = Object.assign(Object.create(Object.getPrototypeOf(d[i])), d[i]);
        [r.left, r.top, r.width, r.height] = want[i];
        if (Object.prototype.hasOwnProperty.call(r, 'x')) r.x = r.left;
        if (Object.prototype.hasOwnProperty.call(r, 'y')) r.y = r.top;
        if (Object.prototype.hasOwnProperty.call(r, 'right')) r.right = r.left + r.width;
        if (Object.prototype.hasOwnProperty.call(r, 'bottom')) r.bottom = r.top + r.height;
        t.setTileDimension(r);
      });
      splitOn.add(f);
    }
    function patchSplit(f) {
      let p = Object.getPrototypeOf(f);
      while (p && !Object.prototype.hasOwnProperty.call(p, 'PositionTilesInFrame')) p = Object.getPrototypeOf(p);
      if (!p || p.__vtSplit) return false;
      const base = p.PositionTilesInFrame;
      p.PositionTilesInFrame = function () {
        const r = base.apply(this, arguments);
        quiet(() => applySplit(this));
        return r;
      };
      p.__vtSplit = true;
      return true;
    }
    // While scrolling, the viewer's picture loader sizes every picture in a
    // frame by the frame's first tile (updateTransform(firstTile's rect)):
    // right for equal quarters, but with the split the other tiles' pictures
    // come out the wrong shape until the scroll ends. So in a split frame,
    // a picture of another tile given the first tile's size gets its own
    // tile's size instead.
    function ownTileRect(img, vp) {
      if (!splitOn.size || !img || !vp || !(vp.width > 0) || !(vp.height > 0)) return vp;
      for (const f of splitOn) {
        const ts = quadTiles(f);
        if (!ts) continue;
        const r0 = quiet(() => ts[0].getViewportRect());
        if (!r0 || r0.width !== vp.width || r0.height !== vp.height) continue;
        // The picture is the tile's own, or at least shares its transformation.
        const tr = quiet(() => img.getTransformation());
        const isTile = (t) => { const d = quiet(() => t.getTileModel().getImageData()); return !!d && (d === img || (!!tr && quiet(() => d.getTransformation()) === tr)); };
        if (isTile(ts[0])) return vp;
        for (let i = 1; i < 4; i++) {
          if (!isTile(ts[i])) continue;
          const r = quiet(() => ts[i].getViewportRect());
          return r && r.width > 0 && r.height > 0 && (r.width !== vp.width || r.height !== vp.height) ? r : vp;
        }
      }
      return vp;
    }
    function patchLoaderSize() {
      const V = NS();
      if (!V || patchLoaderSize.done) return;
      let n = 0;
      for (const name of ['ImageData', 'VolumeData']) {
        const P = quiet(() => V[name].prototype);
        if (!P || !Object.prototype.hasOwnProperty.call(P, 'updateTransform')) continue;
        // Its own mark: VolumeData inherits ImageData's.
        if (Object.prototype.hasOwnProperty.call(P, '__vtVp')) { n++; continue; }
        const base = P.updateTransform;
        P.updateTransform = function (vp) {
          if (!splitOn.size || !enabled || Date.now() < pausedUntil) return base.apply(this, arguments);
          const args = [...arguments];
          const r = quiet(() => ownTileRect(this, vp));
          if (r) args[0] = r;
          return base.apply(this, args);
        };
        Object.defineProperty(P, '__vtVp', { value: true });
        n++;
      }
      if (n === 2) patchLoaderSize.done = true;
    }
    // Lay the tiles out again (through the viewer, so it knows the sizes)
    // and render them afresh.
    function relayout(f, live) {
      const w = f.cacheWidth, h = f.cacheHeight;
      if (typeof f.setFrameSize === 'function' && w > 0 && h > 0) f.setFrameSize(w, h);
      else applySplit(f);
      quiet(() => f.changedProperty(NS().PropertyChangeType.Rotate, !live));
      if (!live) {
        quiet(() => note('split', split.x.toFixed(2), split.y.toFixed(2)));
        // Some of the viewer's overlays (the scale ruler) are only placed
        // again when the window changes size: let it think it did, once.
        clearTimeout(relayout.t);
        relayout.t = setTimeout(() => { relayout.busy = true; try { window.dispatchEvent(new Event('resize')); } finally { relayout.busy = false; } }, 60);
      }
    }
    const splitFrames = new Set();
    function splitHandles(f, seen) {
      const ts = quadTiles(f);
      if (!ts) return;
      patchSplit(f);
      quiet(patchLoaderSize);
      if (!splitInit.has(f)) { splitInit.add(f); if (split.x !== 0.5 || split.y !== 0.5) quiet(() => relayout(f)); }
      const divs = ts.map((t) => quiet(() => t.getTileView().getTileViewportDiv()));
      const frame = divs[0] && divs[0].parentElement;
      if (!frame || divs.some((d) => !d || d.parentElement !== frame)) return;
      seen.add(frame);
      splitFrames.add(frame);
      let c = frame.querySelector(':scope > .vt-split');
      if (!c) {
        c = document.createElement('div');
        c.className = 'vt-split';
        c.innerHTML = '<div class="vt-sv" data-ax="x"></div><div class="vt-sh" data-ax="y"></div><div class="vt-sc" data-ax="xy"></div>';
        frame.appendChild(c);
      }
      c.__vtF = f;
      if (splitDrag && splitDrag.c === c) return;
      const fr = frame.getBoundingClientRect(), r0 = divs[0].getBoundingClientRect(), r1 = divs[1].getBoundingClientRect(), r2 = divs[2].getBoundingClientRect();
      const x = (r0.right + r1.left) / 2 - fr.left, y = (r0.bottom + r2.top) / 2 - fr.top;
      const top = r0.top - fr.top, left = r0.left - fr.left, hgt = r2.bottom - r0.top, wid = r1.right - r0.left;
      const set = (el, css) => { for (const k in css) { const v = Math.round(css[k]) + 'px'; if (el.style[k] !== v) el.style[k] = v; } };
      set(c.children[0], { left: x - 3, top, height: hgt });
      set(c.children[1], { top: y - 3, left, width: wid });
      set(c.children[2], { left: x - 7, top: y - 7 });
      // The tiles' box without the gaps, as applySplit divides it.
      const gx = Math.max(0, r1.left - r0.right), gy = Math.max(0, r2.top - r0.bottom);
      c.__vtBox = { left: r0.left, top: r0.top, W: r1.right - r0.left - gx, H: r2.bottom - r0.top - gy, gx, gy, x: x + fr.left, y: y + fr.top };
    }
    function dropSplit(seen) {
      // Tiles left split by a frame that no longer gets the split
      // (planes off, paused): back to the viewer's equal layout.
      if (!enabled || Date.now() < pausedUntil) for (const f of [...splitOn]) { splitOn.delete(f); splitInit.delete(f); quiet(() => relayout(f)); }
      for (const fr of [...splitFrames]) {
        if (seen.has(fr)) continue;
        splitFrames.delete(fr);
        const c = fr.querySelector(':scope > .vt-split');
        if (c) c.remove();
      }
    }
    // While a line is dragged the tiles are resized here, in the page only
    // (every frame, no server round trip): each picture is scaled to fit
    // its new box, keeping its shape and staying centred, as the viewer's
    // own redraw fits it. The server redraws once, sharp, on release.
    // Other things drawn over the picture (the scale ruler and such) are
    // hidden meanwhile; the corner text stays.
    function previewStart(d) {
      const f = d.c.__vtF, ts = f && quadTiles(f);
      const divs = ts && ts.map((t) => quiet(() => t.getTileView().getTileViewportDiv()));
      if (!divs || divs.some((x) => !x)) return;
      const fr = divs[0].parentElement.getBoundingClientRect();
      d.prev = divs.map((div) => {
        const r = div.getBoundingClientRect(), cs = getComputedStyle(div);
        // What width/height in its style leave out of its outer size.
        const bb = cs.boxSizing === 'border-box';
        const px = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) || 0, py = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) || 0;
        return {
          div, r, fr, keep: ['left', 'top', 'width', 'height', 'overflow'].map((k) => [k, div.style[k]]),
          dl: div.offsetLeft - (r.left - fr.left), dt: div.offsetTop - (r.top - fr.top),
          bw: bb ? 0 : r.width - div.clientWidth + px, bh: bb ? 0 : r.height - div.clientHeight + py,
          canv: [...div.querySelectorAll('canvas')].map((cv) => {
            const t = cv.style.transform, o = cv.style.transformOrigin;
            // Its own transform (and the point that turns about) kept, so
            // it can be wrapped; its place measured without it.
            const cs = cv.style.transform ? getComputedStyle(cv) : null;
            const own = cs && cs.transform !== 'none' ? cs.transform : '';
            const oo = own ? cs.transformOrigin.split(' ').map(parseFloat) : [0, 0];
            cv.style.transform = 'none';
            const q = cv.getBoundingClientRect();
            cv.style.transform = t;
            return { cv, t, o, own, ox: oo[0] || 0, oy: oo[1] || 0, x: q.left - r.left, y: q.top - r.top };
          })
        };
      });
    }
    function previewMove(d) {
      if (!d.prev) return;
      const b = d.c.__vtBox;
      const w0 = Math.round(b.W * split.x), h0 = Math.round(b.H * split.y);
      const want = [
        [b.left, b.top, w0, h0], [b.left + w0 + b.gx, b.top, b.W - w0, h0],
        [b.left, b.top + h0 + b.gy, w0, b.H - h0], [b.left + w0 + b.gx, b.top + h0 + b.gy, b.W - w0, b.H - h0]
      ];
      d.prev.forEach((p, i) => {
        const [L, T, W, H] = want[i];
        const st = p.div.style;
        st.left = Math.round(L - p.fr.left + p.dl) + 'px';
        st.top = Math.round(T - p.fr.top + p.dt) + 'px';
        st.width = Math.max(1, Math.round(W - p.bw)) + 'px';
        st.height = Math.max(1, Math.round(H - p.bh)) + 'px';
        st.overflow = 'hidden';
        // Fit: the old box scaled about its centre onto the new one's.
        const k = Math.min(W / p.r.width, H / p.r.height);
        for (const c of p.canv) {
          const tx = W / 2 + k * (c.x - p.r.width / 2) - c.x, ty = H / 2 + k * (c.y - p.r.height / 2) - c.y;
          c.cv.style.transformOrigin = '0 0';
          c.cv.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${k.toFixed(4)})` +
            (c.own ? ` translate(${c.ox}px, ${c.oy}px) ${c.own} translate(${-c.ox}px, ${-c.oy}px)` : '');
        }
      });
    }
    function previewEnd(d) {
      if (!d.prev) return;
      // Back to the viewer's own styles; the real layout follows at once.
      for (const p of d.prev) {
        for (const [k, v] of p.keep) p.div.style[k] = v;
        for (const c of p.canv) { c.cv.style.transform = c.t; c.cv.style.transformOrigin = c.o; }
      }
      d.prev = null;
    }
    // Focus lost mid-drag: the tiles go back and take the split so far.
    window.addEventListener('blur', () => {
      const d = splitDrag;
      if (!d) return;
      splitDrag = null;
      previewEnd(d);
      d.c.classList.remove('vt-on-x', 'vt-on-y');
      document.documentElement.classList.remove('vt-split-drag');
      if (d.moved && d.c.__vtF) { saveSplit(); quiet(() => relayout(d.c.__vtF)); }
    });
    const splitStyle = document.createElement('style');
    splitStyle.textContent = `
      .vt-split > div { position: absolute; z-index: 2147482000; }
      .vt-split .vt-sv { width: 6px; cursor: col-resize; }
      .vt-split .vt-sh { height: 6px; cursor: row-resize; }
      .vt-split .vt-sc { width: 14px; height: 14px; cursor: move; border-radius: 50%; }
      .vt-split .vt-sv::after, .vt-split .vt-sh::after { content: ''; position: absolute; background: rgba(91, 155, 255, 0.9);
        opacity: 0; transition: opacity 120ms ease; }
      .vt-split .vt-sv::after { left: 2px; top: 0; bottom: 0; width: 2px; }
      .vt-split .vt-sh::after { top: 2px; left: 0; right: 0; height: 2px; }
      .vt-split .vt-sv:hover::after, .vt-split .vt-sh:hover::after, .vt-split.vt-on-x .vt-sv::after, .vt-split.vt-on-y .vt-sh::after { opacity: 1; }
      /* The centre moves both lines, so both light up. */
      .vt-split.vt-hov-xy .vt-sv::after, .vt-split.vt-hov-xy .vt-sh::after { opacity: 1; }
      /* Being dragged: the active yellow. */
      .vt-split.vt-on-x .vt-sv::after, .vt-split.vt-on-y .vt-sh::after { background: ${C.active}; transition: none; }
      .vt-switching .vt-split, .vt-split.vt-off { display: none; }
      html.vt-split-drag, html.vt-split-drag * { cursor: var(--vt-split-cursor) !important; user-select: none !important; }
      /* Over a line or dragging it: only the pictures and their corner text. */
      html:is(.vt-split-drag, .vt-split-hover:not(.vt-off-mpr)) .vt-mpr-svg { visibility: hidden; }
      html:is(.vt-split-drag, .vt-split-hover:not(.vt-off-mpr)) .TileView_IV > *:not(canvas):not(:has(canvas)):not(.Layer_TO_IV):not(.vt-four) { visibility: hidden; }
    `;
    (document.head || document.documentElement).appendChild(splitStyle);
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'click', 'dblclick', 'contextmenu']) {
      window.addEventListener(type, (e) => {
        const h = e.target && e.target.closest && e.target.closest('.vt-split > [data-ax]');
        if (!h && !(splitDrag && (type === 'mouseup' || type === 'pointerup' || type === 'click')) &&
          !(type === 'click' && Date.now() < splitDropUntil)) return;
        if (type === 'click' && !h) { splitDropUntil = 0; e.stopImmediatePropagation(); e.preventDefault(); return; }
        e.stopImmediatePropagation();
        if (type !== 'pointerdown' && type !== 'pointerup') e.preventDefault();
        const c = h ? h.parentElement : splitDrag && splitDrag.c;
        if (type === 'mousedown' && e.button === 0 && h && !splitDrag) {
          const b = c.__vtBox || {};
          splitDrag = { c, ax: h.dataset.ax, x0: e.clientX, y0: e.clientY, dx: e.clientX - (b.x || e.clientX), dy: e.clientY - (b.y || e.clientY), moved: false };
          c.classList.toggle('vt-on-x', h.dataset.ax.includes('x'));
          c.classList.toggle('vt-on-y', h.dataset.ax.includes('y'));
          document.documentElement.style.setProperty('--vt-split-cursor', getComputedStyle(h).cursor);
          document.documentElement.classList.add('vt-split-drag');
        } else if (type === 'mouseup' && splitDrag) {
          const d = splitDrag;
          splitDrag = null;
          setSplitHover(h);
          d.c.classList.remove('vt-on-x', 'vt-on-y');
          document.documentElement.classList.remove('vt-split-drag');
          previewEnd(d);
          if (d.moved && d.c.__vtF) { splitDropUntil = Date.now() + 400; saveSplit(); quiet(() => relayout(d.c.__vtF)); }
        } else if (type === 'dblclick' && h && c.__vtF) {
          // Double-click a line: back to equal halves.
          if (h.dataset.ax.includes('x')) split.x = 0.5;
          if (h.dataset.ax.includes('y')) split.y = 0.5;
          saveSplit();
          quiet(() => relayout(c.__vtF));
        }
      }, true);
    }
    // Over a line (the cursor has changed): the same quiet view as a drag.
    let splitHov = null;
    const setSplitHover = (h) => {
      if (h === splitHov) return;
      if (splitHov && splitHov.parentElement) splitHov.parentElement.classList.remove('vt-hov-xy');
      splitHov = h;
      if (h && h.dataset.ax === 'xy') h.parentElement.classList.add('vt-hov-xy');
      document.documentElement.classList.toggle('vt-split-hover', !!h);
    };
    const handleAt = (t) => t && t.closest ? t.closest('.vt-split > [data-ax]') : null;
    // (Not while dragging: crossing the centre must not light the other line.)
    window.addEventListener('mouseover', (e) => { if (!splitDrag) setSplitHover(handleAt(e.target)); }, true);
    window.addEventListener('mouseout', (e) => { if (!e.relatedTarget) setSplitHover(null); }, true);
    window.addEventListener('blur', () => setSplitHover(null));
    window.addEventListener('focus', () => setSplitHover(document.querySelector('.vt-split > [data-ax]:hover')));
    // A handle gone or hidden (layout change, MPR off) takes the hover with it.
    const checkSplitHover = () => { if (splitHov && (!splitHov.isConnected || !splitHov.getClientRects().length)) setSplitHover(null); };
    window.addEventListener('mousemove', (e) => {
      const d = splitDrag;
      if (!d) return;
      e.stopImmediatePropagation();
      if (!(e.buttons & 1)) { previewEnd(d); splitDrag = null; setSplitHover(handleAt(e.target)); d.c.classList.remove('vt-on-x', 'vt-on-y'); document.documentElement.classList.remove('vt-split-drag'); if (d.moved) { saveSplit(); quiet(() => relayout(d.c.__vtF)); } return; }
      const b = d.c.__vtBox;
      if (!b) return;
      if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 3) return;
      if (!d.moved) quiet(() => previewStart(d));
      d.moved = true;
      const fr = d.c.parentElement.getBoundingClientRect();
      // Where the tiles meet (as applySplit places them).
      if (d.ax.includes('x')) {
        split.x = clampF((e.clientX - d.dx - b.left - b.gx / 2) / b.W);
        const x = b.left + Math.round(b.W * split.x) + b.gx / 2 - fr.left;
        d.c.children[0].style.left = Math.round(x - 3) + 'px';
        d.c.children[2].style.left = Math.round(x - 7) + 'px';
      }
      if (d.ax.includes('y')) {
        split.y = clampF((e.clientY - d.dy - b.top - b.gy / 2) / b.H);
        const y = b.top + Math.round(b.H * split.y) + b.gy / 2 - fr.top;
        d.c.children[1].style.top = Math.round(y - 3) + 'px';
        d.c.children[2].style.top = Math.round(y - 7) + 'px';
      }
      if (!d.raf) d.raf = requestAnimationFrame(() => { d.raf = 0; if (splitDrag === d) quiet(() => previewMove(d)); });
    }, true);

    // When a 2x2 MPR first appears, the axial, coronal and sagittal tiles
    // are put on plain MPR (the fourth has its own setting). For a few
    // seconds only, so a later choice in the viewer's own menu stands.
    const acsUntil = new WeakMap();
    function acsMPR(g, fvm) {
      const now = Date.now();
      let until = acsUntil.get(fvm);
      if (until === undefined) { until = now + 4000; acsUntil.set(fvm, until); }
      if (now > until) return;
      const V = NS(), PM = V.ProjectionMode;
      if (g.Axial.r.getProjectionMode() === PM.VRT) return;
      for (const k of NAMES) {
        const r = g[k].r;
        if (r.getProjectionMode() === PM.MPR) continue;
        r.setProjectionMode(PM.MPR);
        g[k].t.changedProperty(FLAGS(V), false);
      }
    }
    // No active-view border in MPR (2x2 or a single plane): marked by
    // where the border sits, whatever element the viewer keeps it in.
    // The viewer keeps one border and moves it (its style) to the view under
    // the mouse: marked again at once, before it is drawn, not at the next scan.
    let activeFrames = new Set();
    const activeSeen = new WeakSet();
    const activeObs = new MutationObserver(() => { if (enabled && Date.now() >= pausedUntil) quiet(() => placeActive()); });
    function placeActive() {
      const boxes = [...activeFrames].filter((f) => f && f.isConnected).map((f) => f.getBoundingClientRect()).filter((b) => b.width > 0);
      for (const a of document.querySelectorAll('.ActiveTileLayer_IV')) {
        // (Its class too, in case the viewer resets it; and its parent, in
        // case the viewer puts in a new one.)
        if (!activeSeen.has(a)) {
          activeSeen.add(a);
          activeObs.observe(a, { attributes: true, attributeFilter: ['style', 'class'] });
          if (a.parentElement && !activeSeen.has(a.parentElement)) { activeSeen.add(a.parentElement); activeObs.observe(a.parentElement, { childList: true }); }
        }
        const r = a.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const inMpr = boxes.some((b) => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom);
        if (a.classList.contains('vt-noactive') !== inMpr) a.classList.toggle('vt-noactive', inMpr);
      }
    }
    function markActive(frames) {
      activeFrames = frames;
      // The MPR frames marked too (the link icons are hidden there).
      for (const f of document.querySelectorAll('[data-vt-mprf]')) if (!frames.has(f)) f.removeAttribute('data-vt-mprf');
      for (const f of frames) if (f && !f.hasAttribute('data-vt-mprf')) f.setAttribute('data-vt-mprf', '');
      placeActive();
    }
    const frameOf = (div) => div && (div.closest('[id^="FrameView"]') || div.parentElement);

    function scan() {
      const V = NS();
      if (V) { quiet(() => patchLocalizer(V)); quiet(() => patchRender(V)); quiet(() => patchSwitch(V)); quiet(() => patchScale(V)); }
      // Mid double-click switch: leave the fourth tile as it was set.
      if (V && Date.now() < holdUntil) return;
      if (!V || !enabled || Date.now() < pausedUntil) {
        if ((tiles.size || tumbleTiles.size) && !drag) clearAll();
        for (const f of document.querySelectorAll('[data-vt-mprf]')) f.removeAttribute('data-vt-mprf');
        checkSplitHover();
        return;
      }
      if (drag) return;
      try {
        for (const [, rec] of tiles) rec.seen = false;
        tumbleSeen.clear();
        const busy = toolBusy();
        const mvm = V.MainViewModel.getInstance();
        const fourDivs = new Set();
        const splitSeen = new Set(), mprFrames = new Set();
        for (const key of mvm.getFrameVMKeys()) {
          const fvm = mvm.getFrameViewModel(key);
          if (fvm) quiet(() => splitHandles(fvm, splitSeen));
          // A single 3D plane filling the frame: the projection bar there too.
          const ts1 = fvm && quiet(() => fvm.getTileViewModelArray());
          if (ts1 && ts1.length === 1) {
            const t1 = ts1[0], r1 = quiet(() => t1.getTileModel().render);
            const sk = r1 && slabKind(V, t1);
            if (sk) {
              const d1 = quiet(() => slabControl(t1, fvm, sk));
              if (d1) fourDivs.add(d1);
            } else if (r1 && quiet(() => r1.getPlaneType()) === V.PlaneType.Oblique && quiet(() => r1.getProjectionMode()) !== V.ProjectionMode.VRT) {
              const d1 = quiet(() => singleControl(t1));
              if (d1) { fourDivs.add(d1); mprFrames.add(frameOf(d1)); }
            }
          }
          const g = fvm && frameGeom(fvm);
          if (!g) continue;
          // Every one of its tiles (the frame element found from one tile
          // may be that tile's own box, not the whole 2x2).
          mprFrames.add(frameOf(g.Axial.div));
          for (const k of ['Axial', 'Coronal', 'Sagittal', 'Oblique']) {
            const dv = g[k] && g[k].div;
            if (dv) mprFrames.add(dv.closest('.TileView_IV') || dv);
          }
          if (g.byObl) mprFrames.add(quiet(() => g.byObl.getTileView().getTileViewportDiv().closest('.TileView_IV')));
          quiet(() => acsMPR(g, fvm));
          const C = centreOf(g);
          if (!firstC.has(fvm) && C.every(Number.isFinite)) firstC.set(fvm, C);
          for (const k of NAMES) draw(k, g, C, fvm, busy);
          if (g.byObl) {
            // While it previews an export its plane is the export's; its bar
            // sets the export's projection and slab.
            const pvOn = !!(exp.pv && exp.pv.t === g.byObl), held = exp.pvHold === g.byObl;
            if (!pvOn && !held && syncFourth(g, fvm)) g.Oblique = geom(g.byObl);
            quiet(() => enforceFour(g));
            const fd = quiet(() => fourControl(g));
            fourDivs.add(fd);
            const fc = fd && fd.querySelector(':scope > .vt-four');
            if (fc) fc.classList.toggle('vt-four-pv', pvOn);
            // The fourth tile has no lines: dragging in it scrolls (Shift: tumbles or turns).
            const O = g.Oblique;
            if (O) {
              const te = O.div.closest('.TileView_IV') || O.div;
              te.setAttribute('data-vt-mpr', 'Oblique');
              if (busy || pvOn) te.removeAttribute('data-vt-tumble'); else te.setAttribute('data-vt-tumble', '');
              tumbleTiles.set(te, fvm);
              tumbleSeen.add(te);
              if (!drag || drag.fvm !== fvm) quiet(() => placeBar(te, g, fvm));
            }
          }
        }
        dropSplit(splitSeen);
        checkSplitHover();
        for (const [t, rec] of [...tiles]) if (!rec.seen) dropRec(t, rec);
        for (const te of [...tumbleTiles.keys()]) if (!tumbleSeen.has(te)) dropTumble(te);
        // A control left in a tile that is no longer the fourth MPR tile.
        for (const c of document.querySelectorAll('.vt-four')) if (!fourDivs.has(c.parentNode)) c.remove();
        settleSlabIcons();
        markActive(mprFrames);
        failures = 0;
      } catch (err) {
        // Something unexpected in the viewer: step aside for a few seconds,
        // with the viewer's own crosshair back, then try again.
        if (++failures > 20) {
          failures = 0;
          pausedUntil = Date.now() + 5000;
          resetAll();
          clearAll();
          console.warn('Viewer tweaks: linked planes paused', err);
        }
      }
    }
    setTumbleCursor();
    setInterval(scan, 100);

    // ---- Dragging ----
    const mousePatient = (T, e) => {
      const rc = T.div.getBoundingClientRect();
      const sx = (rc.width / (T.div.offsetWidth || 1)) || 1, sy = (rc.height / (T.div.offsetHeight || 1)) || 1;
      const x = (e.clientX - rc.left) / sx - T.div.clientLeft;
      const y = (e.clientY - rc.top) / sy - T.div.clientTop;
      return toPatient(T.tr, x, y);
    };
    const asV = (a) => { const V = NS(); return new V.Vector(a[0], a[1], a[2]); };
    const asP = (a) => { const V = NS(); return new V.Point(a[0], a[1], a[2]); };

    function setCrosshair(g, C) {
      const P = asP(C);
      for (const k of NAMES) g[k].r.setLocalizerPosition(P);
    }
    function clearAnnotations(t) {
      quiet(() => t.clearAnnotationLayer());
      quiet(() => t.getAnnotationVM().resetAnnotationLayer());
    }
    function moveTo(r, X) { r.updateSlabPosition(r.getNearestSlabPosition(asP(X))); }
    function propagate(g, fvm, tile) {
      const V = NS();
      for (const k of NAMES) {
        if (k === tile) continue;
        quiet(() => V.PropagationHandler.triggerIntelliScroll(fvm.getParentVM(), false, false, g[k].t, null, V.PropertyChangeType.Intellilink));
      }
    }

    function apply(final) {
      raf2 = 0;
      if (!drag || !pending) return;
      const V = NS(), { g, fvm, act, tile, plane, C0 } = drag;
      const T = g[tile];
      const M = pending;
      try {
        if (act === 'rotate') {
          // Measured within this tile's plane (the fourth tile may sit on a
          // parallel slice for a moment).
          const flat = (x) => sub(x, mul(T.n, dot(x, T.n)));
          const a = flat(sub(drag.M0, C0)), b = flat(sub(M, C0));
          const theta = Math.atan2(dot(T.n, cross(a, b)), dot(a, b));
          for (const k of NAMES) {
            if (k === tile) continue;
            const s = drag.start[k];
            const n1 = unit(rot(s.n, T.n, theta)), u1 = rot(s.u, T.n, theta);
            // Keep each view where it was: its old centre, dropped onto the
            // new plane (which still passes through the crosshair centre).
            const q = s.p, q1 = sub(q, mul(n1, dot(sub(q, C0), n1)));
            g[k].r.updateDirectionVectors(asV(n1), asV(u1), asP(q1));
            clearAnnotations(g[k].t);
            if (k === sel && !oblOf.get(fvm)) quiet(() => setFourth(g, fvm, n1, u1, C0, false));
          }
          setCrosshair(g, C0);
          quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(fvm));
          fvm.changedProperty(V.PropertyChangeType.Rotate, !!final);
        } else if (act === 'tumble' && drag.kind === 'scroll') {
          // Fast scroll: the fourth view's plane moves along its own
          // normal, so many millimetres per pixel dragged up or down (the
          // way and speed set in the menu). A tumbled plane moves on its
          // own; otherwise the plane it shows moves, with the crosshair, as
          // the wheel does there.
          const s = drag.start.Oblique;
          let d = (M[1] - drag.y0) * SCROLL_MM[prefs.scroll.speed - 1] * (prefs.scroll.up === 'flip' ? -1 : 1);
          if (drag.bar) {
            const B = drag.bar, f = Math.max(0, Math.min(1, (M[1] - B.grab - B.top) / B.h));
            d = barUp() > 0 ? B.a + f * (B.b - B.a) : B.b - f * (B.b - B.a);
          }
          // Not past the end of the scan: as far as it goes inside (found
          // by halving between the last step inside and this one).
          const base = drag.tumbled ? s.p : C0;
          const inside = (k) => quiet(() => g.Oblique.tr.isVolumePoint(asP(add(base, mul(s.n, k))))) !== false;
          if (!inside(d)) {
            let lo = drag.lastD || 0, hi = d;
            if (inside(lo)) { for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (inside(mid)) lo = mid; else hi = mid; } }
            d = lo;
          }
          drag.lastD = d;
          if (drag.bar) {
            // The knob where the plane is (it stops at the end of the scan).
            const B = drag.bar, f = barUp() > 0 ? (d - B.a) / (B.b - B.a) : (B.b - d) / (B.b - B.a);
            const th = quiet(() => drag.g.byObl.getTileView().getTileViewportDiv().closest('.TileView_IV').querySelector(':scope > .vt-obar > i'));
            if (th) th.style.top = (Math.max(0, Math.min(1, f)) * 100).toFixed(2) + '%';
          }
          let p1 = add(s.p, mul(s.n, d));
          if (drag.tumbled) {
            oblOf.set(fvm, { n: s.n, u: s.u, p: p1 });
            quiet(() => setFourth(g, fvm, s.n, s.u, p1, false, p1));
          } else {
            // Where the picked plane can be (its nearest slice), so the
            // fourth view and the crosshair go where it goes.
            let C1 = add(C0, mul(s.n, d));
            const Q = quiet(() => g[sel].r.getNearestSlabPosition(asP(C1)));
            if (Q && [Q.x, Q.y, Q.z].every(Number.isFinite)) { const k = dot(sub([Q.x, Q.y, Q.z], C1), s.n); C1 = add(C1, mul(s.n, k)); p1 = add(p1, mul(s.n, k)); }
            moveTo(g[sel].r, C1);
            setCrosshair(g, C1);
            quiet(() => setFourth(g, fvm, s.n, s.u, C1, false, p1));
            fourLast.set(fvm, { wait: Date.now() + 800, from: dot(s.n, C1) });
            fvm.changedProperty(V.PropertyChangeType.Intellilink, false);
            propagate(g, fvm, null);
          }
          drag.sentAt = Date.now();
          g.byObl.changedProperty(V.PropertyChangeType.Rotate, !!final);
        } else if (act === 'tumble' && drag.kind === 'spin') {
          // Turn the picture about the point at the tile's centre, keeping
          // the plane: its up direction turns as the mouse goes round.
          const { rt, dn } = drag.screen;
          const axis = cross(dn, rt);
          const theta = Math.atan2(M[1] - drag.box.cy, M[0] - drag.box.cx) - drag.a0;
          const s = drag.start.Oblique, P0 = drag.pivot;
          const n1 = unit(rot(s.n, axis, theta)), u1 = rot(s.u, axis, theta);
          const p1 = add(P0, rot(sub(s.p, P0), axis, theta));
          oblOf.set(fvm, { n: n1, u: u1, p: p1 });
          quiet(() => setFourth(g, fvm, n1, u1, p1, false, p1));
          drag.sentAt = Date.now();
          g.byObl.changedProperty(V.PropertyChangeType.Rotate, !!final);
        } else if (act === 'tumble') {
          // Free-hand tumble in the fourth tile: its plane alone turns about
          // the point at the tile's centre so the volume follows the mouse,
          // like a trackball (a drag across the tile is about half a turn).
          // The other three stay; its line in them shows where it now cuts.
          const P0 = drag.pivot;
          const ex = M[0] - drag.x0, ey = M[1] - drag.y0, len = Math.hypot(ex, ey);
          const { rt, dn, size } = drag.screen;
          const toViewer = cross(dn, rt);
          const axis = len > 0 ? unit(cross(toViewer, add(mul(rt, ex / len), mul(dn, ey / len)))) : rt;
          const theta = -len * Math.PI / size; // turning the plane the other way turns the volume this way
          const s = drag.start.Oblique;
          const n1 = unit(rot(s.n, axis, theta)), u1 = rot(s.u, axis, theta);
          const p1 = add(P0, rot(sub(s.p, P0), axis, theta));
          oblOf.set(fvm, { n: n1, u: u1, p: p1 });
          quiet(() => setFourth(g, fvm, n1, u1, p1, false, p1));
          drag.sentAt = Date.now();
          g.byObl.changedProperty(V.PropertyChangeType.Rotate, !!final);
        } else if (act === 'orotate') {
          // The fourth tile's line turned in one of the three: its plane
          // turns about this view's axis, through the line's own pivot.
          const flat = (x) => sub(x, mul(T.n, dot(x, T.n)));
          const P0 = drag.pivot;
          const a = flat(sub(drag.M0, P0)), b = flat(sub(M, P0));
          const theta = Math.atan2(dot(T.n, cross(a, b)), dot(a, b));
          const s = drag.start.Oblique;
          const n1 = unit(rot(s.n, T.n, theta)), u1 = rot(s.u, T.n, theta);
          const p1 = add(P0, rot(sub(s.p, P0), T.n, theta));
          oblOf.set(fvm, { n: n1, u: u1, p: p1 });
          quiet(() => setFourth(g, fvm, n1, u1, p1, false, p1));
          g.byObl.changedProperty(V.PropertyChangeType.Rotate, !!final);
        } else if (act === 'omove') {
          // The fourth tile's line moved across in one of the three: its
          // plane moves along its own normal as far as the mouse goes across
          // the line (and no further than the end of the scan).
          const s = drag.start.Oblique, P0 = drag.pivot;
          let d = dot(sub(M, drag.M0), s.n);
          const inside = (k) => quiet(() => T.tr.isVolumePoint(asP(add(P0, mul(s.n, k))))) !== false;
          if (!inside(d)) {
            let lo = drag.lastD || 0, hi = d;
            if (inside(lo)) { for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (inside(mid)) lo = mid; else hi = mid; } }
            d = lo;
          }
          drag.lastD = d;
          const p1 = add(s.p, mul(s.n, d));
          oblOf.set(fvm, { n: s.n, u: s.u, p: p1 });
          quiet(() => setFourth(g, fvm, s.n, s.u, p1, false, p1));
          g.byObl.changedProperty(V.PropertyChangeType.Rotate, !!final);
        } else if (act === 'move') {
          const n = drag.start[plane].n;
          const C1 = add(C0, mul(n, dot(sub(M, drag.M0), n)));
          moveTo(g[plane].r, C1);
          setCrosshair(g, C1);
          fvm.changedProperty(V.PropertyChangeType.Intellilink, false);
          propagate(g, fvm, tile);
        } else if (act === 'centre') {
          const C1 = add(C0, sub(M, drag.M0));
          for (const k of NAMES) if (k !== tile) moveTo(g[k].r, C1);
          setCrosshair(g, C1);
          fvm.changedProperty(V.PropertyChangeType.Intellilink, false);
          propagate(g, fvm, tile);
        }
      } catch (err) { console.warn('Viewer tweaks: linked planes', err); }
      // Redraw the crosshair with the image, not on the next timer tick.
      const d = drag; drag = null;
      scan();
      drag = d;
    }

    function findTarget(e) {
      const t = e.target;
      return t && t.closest && t.closest('.vt-mpr-svg') ? t.closest('[data-act]') : null;
    }
    function swallow(e) { e.preventDefault(); e.stopImmediatePropagation(); }
    const fvmOf = (hit) => {
      const svg = hit.closest('.vt-mpr-svg');
      for (const [, rec] of tiles) if (rec.svg === svg) return rec.fvm;
      return null;
    };
    // Lighter, faster renders while dragging, as the viewer does itself.
    function busyRender(on) {
      if (!drag) return;
      const V = NS();
      if (drag.act === 'rotate' || drag.act === 'orotate' || drag.act === 'omove' || drag.act === 'tumble') quiet(() => V.UIMode.CURRENT.setIntModeDoing(on));
      else quiet(() => drag.fvm.setScrollMode(on));
    }

    // ---- Double-click: up and down through the MPR ----
    // 2x2 viewer -> MPR fills the window (the viewer's own double-click)
    // -> the double-clicked plane alone, tilt kept -> back to the four
    // planes. In the four planes, a double-click on the plane you just came
    // down from goes back to the 2x2 viewer (the viewer's own double-click);
    // a double-click on any other plane shows that one alone. The viewer
    // spots double-clicks from two quick presses (within 0.5 s and 20 px),
    // so the second press is taken here before it sees it, only when the
    // script does the step itself.
    let single = null, came = null, lastPress = null, eatUp = false, guard = null, pressAt = 0;
    const QUAD = (V) => [V.PlaneType.Axial, V.PlaneType.Coronal, V.PlaneType.Oblique, V.PlaneType.Sagittal];
    const planeName = (V, r) => String(V.PlaneType[r.getPlaneType()] || '').replace(/R$/, '');
    // A short record of what each double-click did, for vtDC() in the
    // console (state only, nothing from the page).
    const dcLog = [];
    const note = (...a) => { dcLog.push(new Date().toISOString().slice(11, 23) + ' ' + a.join(' ')); if (dcLog.length > 40) dcLog.shift(); };
    window.vtDC = () => dcLog.join('\n');
    // Tell us when the viewer has finished building a view after a switch.
    const afterSwitch = new WeakMap();
    function patchSwitch(V) {
      const A = V.Action3d;
      if (!A || A.__vtPatched || typeof A.update3dViewportAsync !== 'function') return;
      const base = A.update3dViewportAsync;
      A.update3dViewportAsync = function (...args) {
        const f = args[1], cb = args[args.length - 1], hook = f && afterSwitch.get(f);
        if (hook && typeof cb === 'function') {
          afterSwitch.delete(f);
          note('viewer switch started, args', args.length);
          // Whatever the viewer passes back, check the view ourselves after.
          args[args.length - 1] = function (result) {
            try { return cb.apply(this, arguments); } finally {
              note('viewer finished switch', result ? 'ok' : 'no result');
              setTimeout(() => quiet(hook), 0);
            }
          };
        }
        return base.apply(this, args);
      };
      A.__vtPatched = true;
    }
    const hooked = (V) => !!quiet(() => V.Action3d.__vtPatched);
    function tileAt(target) {
      const V = NS(), mvm = V.MainViewModel.getInstance();
      for (const key of mvm.getFrameVMKeys()) {
        const f = mvm.getFrameViewModel(key), ts = f && f.getTileViewModelArray();
        if (!ts) continue;
        for (const t of ts) {
          const d = quiet(() => t.getTileView().getTileViewportDiv());
          if (d && (d === target || d.contains(target) || target.contains(d))) return { f, t, ts, mvm };
        }
      }
      return null;
    }
    // Millimetres per screen pixel in a tile (its zoom).
    const scaleOf = (G) => quiet(() => { const a = toPatient(G.tr, 0, 0), b = toPatient(G.tr, 100, 0); return Math.hypot(...sub(a, b)) / 100; });
    // Wait for the viewer to build the new view (and say it has finished,
    // where it can), act, then keep checking for a few seconds and act
    // again whenever the viewer's start-up puts it back. stale() ends it.
    function waitFor(ready, done, ok, stale, giveUp) {
      const until = Date.now() + 10000;
      const tick = () => {
        if (quiet(stale)) return;
        if (!quiet(ready)) { if (Date.now() < until) setTimeout(tick, 100); else { note('gave up waiting for the viewer'); if (giveUp) quiet(giveUp); } return; }
        setTimeout(() => {
          if (quiet(stale) || !quiet(ready)) { if (!quiet(stale)) setTimeout(tick, 100); return; }
          quiet(done); scan();
          if (!ok) return;
          const end = Date.now() + 3000;
          let n = 0;
          const watch = () => {
            if (quiet(stale) || !quiet(ready)) return;
            if (quiet(ok) === false) {
              if (n < 8) { note('viewer reset the plane: applying again'); quiet(done); scan(); n++; }
              else { note('could not keep the plane'); console.warn('Viewer tweaks: could not keep the plane after the switch'); return; }
            }
            if (Date.now() < end) setTimeout(watch, 150);
          };
          setTimeout(watch, 150);
        }, 150);
      };
      setTimeout(tick, 100);
    }
    // Projection and thickness straight onto a render, past the fourth
    // tile's own override.
    function setProj(V, r, pm, th) {
      owned.delete(r);
      const base = V.Rendering3DStatus.prototype.__vtBase;
      r.appliedSlabThickness = th;
      if (base) base.setPM.call(r, pm); else r.setProjectionMode(pm);
      if (pm !== V.ProjectionMode.MPR && th > 0) { if (base) base.thick.call(r, th); else r.updateSlabThickness(th); }
    }
    // Hide the tiles while the viewer redraws them more than once; the
    // returned show(delay) brings them back (at most 5 s later anyway).
    // Marked on the page, not the frame: going up, the single view's
    // first (wrong) picture is drawn in an element the old frame lacks.
    // Only used when the MPR fills the window, so nothing else is hidden.
    function hideFrame() {
      const frameEl = document.documentElement;
      let shown = false;
      const mine = String(++hideSeq);
      const show = (delay) => {
        if (shown || !frameEl) return;
        shown = true;
        setTimeout(() => {
          if (frameEl.dataset.vtHide !== mine) return; // a newer switch owns it
          frameEl.classList.add('vt-shown'); frameEl.classList.remove('vt-switching');
          for (const el of document.querySelectorAll('.vt-switching')) el.classList.remove('vt-switching');
          setTimeout(() => frameEl.classList.remove('vt-shown'), 300);
        }, delay);
      };
      if (frameEl) { frameEl.dataset.vtHide = mine; frameEl.classList.add('vt-switching'); setTimeout(() => show(0), 5000); }
      return show;
    }
    // The viewer carries the fourth (oblique) tile's plane into the single
    // view and back again. So going up, the fourth tile is first put on the
    // double-clicked plane; the single view then starts there.
    function goUp(hit, G, idx) {
      const V = NS(), t = hit.t, r = t.getTileModel().render;
      const pm = quiet(() => r.getProjectionMode()), th = quiet(() => r.getSlabThickness());
      // Each plane's zoom now, to put back if it comes down zoomed.
      const zoom = hit.ts.map((x) => { const g = quiet(() => geom(x)); return g ? scaleOf(g) : null; });
      const s = { f: hit.f, idx, n: G.n, u: G.u, p: G.p, plane: planeName(V, r), pm, th, zoom, at: Date.now(), loaded: false, obl: oblOf.get(hit.f) || null };
      const g = quiet(() => frameGeom(hit.f)), O = g && g.byObl;
      let base = t;
      if (O && O !== t) {
        const r4 = O.getTileModel().render;
        holdUntil = Date.now() + 10000; holdBy = s;
        quiet(() => {
          r4.updateDirectionVectors(asV(s.n), asV(s.u), asP(s.p));
          if (pm != null) setProj(V, r4, pm, th);
          clearAnnotations(O);
        });
        base = O;
      }
      const viaHook = hooked(V);
      if (viaHook) afterSwitch.set(hit.f, () => { s.loaded = true; });
      const show = hideFrame(t);
      try { V.Action3d.switchTo3D(base, hit.f, [V.PlaneType.Oblique], r.getPlaneType(), pm); }
      catch (err) { holdUntil = 0; show(0); throw err; }
      single = s; came = null;
      note('up from tile', idx, s.plane, viaHook ? '(waiting for the viewer)' : '(timed)');
      const one = () => { const ts = s.f.getTileViewModelArray(); return ts && ts.length === 1 && geom(ts[0]) ? ts[0] : null; };
      const ready = () => !!one() && (s.loaded || !viaHook || Date.now() - s.at > 3000);
      const right = () => { const G1 = geom(one()); return !!G1 && dot(G1.n, s.n) > 0.9999 && dot(unit(G1.u), unit(s.u)) > 0.9999; };
      // Where the single view starts, to measure any turn from on the way down.
      const start = () => { const G0 = geom(one()); if (G0) { s.n0 = G0.n; s.u0 = G0.u; } };
      waitFor(ready, () => {
       try {
        if (holdBy === s) holdUntil = 0;
        const t1 = one(), r1 = t1.getTileModel().render;
        owned.delete(r1);
        if (right()) { note('single view on the plane clicked'); s.applied = true; start(); return; }
        note('single view off the plane clicked: setting it');
        r1.updateDirectionVectors(asV(s.n), asV(s.u), asP(s.p));
        if (s.pm != null) setProj(V, r1, s.pm, s.th);
        clearAnnotations(t1);
        t1.changedProperty(V.PropertyChangeType.Rotate | FLAGS(V), false);
        s.applied = true; start();
       } finally { show(450); }
      }, right,
      // Stop once you press in the view (to tumble or scroll it yourself).
      () => { const st = single !== s || (s.applied && pressAt > s.at + 50); if (st && holdBy === s) holdUntil = 0; if (st) show(0); return st; },
      () => { if (holdBy === s) holdUntil = 0; show(0); });
    }
    // Coming down, the viewer puts the four planes back as they were (the
    // fourth tile takes the single view's plane). A plane turned in the
    // single view comes down as the fourth tile's own plane (the other
    // three stay as they were); otherwise any scrolling is brought across.
    function goDown(hit) {
      const V = NS(), t1 = hit.ts[0], G1 = geom(t1), s = single;
      const token = {}; downToken = token;
      const viaHook = hooked(V), at = Date.now();
      let loaded = false;
      if (viaHook) afterSwitch.set(hit.f, () => { loaded = true; });
      const show = hideFrame(t1);
      try { V.Action3d.switchTo3D(t1, hit.f, QUAD(V)); } catch (err) { show(0); throw err; }
      single = null; came = { f: hit.f, idx: s.idx };
      const n0 = s.n0 || s.n, u0 = s.u0 || s.u;
      const turned = !!G1 && (dot(G1.n, n0) < 0.9999 || dot(unit(G1.u), unit(u0)) < 0.9999);
      note('down to the four planes', turned ? '(turned in the single view)' : '');
      const name = s.plane === 'Oblique' ? sel : s.plane;
      waitFor(() => !!frameGeom(hit.f) && (loaded || !viaHook || Date.now() - at > 3000), () => {
       try {
        const g = frameGeom(hit.f);
        if (G1 && NAMES.includes(name)) {
          const fromFourth = s.plane === 'Oblique';
          if (turned || (fromFourth && s.obl)) {
            // The single view's plane becomes the fourth tile's own.
            oblOf.set(hit.f, { n: G1.n, u: G1.u, p: G1.p });
          } else {
            // Not turned: the plane shown alone goes to where the single view was.
            if (fromFourth) oblOf.delete(hit.f);
            if (g && Math.abs(dot(G1.n, g[name].n)) > 0.999 && Math.abs(dot(sub(G1.p, g[name].p), g[name].n)) > 0.05) moveTo(g[name].r, G1.p);
          }
          const g2 = frameGeom(hit.f);
          if (g2) {
            setCrosshair(g2, centreOf(g2));
            quiet(() => syncFourth(g2, hit.f));
          }
          quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(hit.f));
          hit.f.changedProperty(turned ? V.PropertyChangeType.Rotate : V.PropertyChangeType.Intellilink, !!turned);
          if (!turned) propagate(g2 || g, hit.f, name);
        }
        // Planes that come back zoomed differently from before: fit them.
        hit.f.getTileViewModelArray().forEach((x, i) => {
          const was = s.zoom && s.zoom[i], G = quiet(() => geom(x)), now = G && scaleOf(G);
          // (The fourth tile brings the single view's zoom with it: left as it is.)
          if (i !== 2 && was && now && Math.abs(now / was - 1) > 0.03 &&
              V.ActionMessageType && V.ActionMessageType.ZoomFit != null && V.ViewType && V.ViewType.Tile != null) {
            note('refit tile', i);
            quiet(() => hit.mvm.getEventHandler().executeActionByType(V.ActionMessageType.ZoomFit, V.ViewType.Tile, null, null, x));
          }
        });
        scan();
       } finally {
        // Give the last renders time to arrive before showing the planes.
        show(450);
       }
      }, null, () => { const st = downToken !== token || single !== null; if (st) show(0); return st; }, () => show(0));
    }
    let downToken = null;
    window.addEventListener('mousedown', (e) => {
      if (synthDown) return; // a click the script is handing to the viewer
      eatUp = false; passNext = false;
      // Off (avocado or Alt+Shift+M): the viewer's own double-click only.
      if (!enabled || Date.now() < pausedUntil) { lastPress = null; guard = null; return; }
      if (e.isTrusted !== false) pressAt = Date.now();
      const t = e.target;
      const tile = e.button === 0 && !(e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) && t && t.closest ? t.closest('.TileView_IV') : null;
      // A third quick press right after a step we did: not a new double-click.
      if (tile && guard && guard.tile === tile && Date.now() < guard.until) { swallow(e); eatUp = true; guard = null; lastPress = null; return; }
      if (!tile || exp.on || t.closest('.vt-mpr-svg [data-act], .vt-four, button, input, select, a')) { lastPress = null; return; }
      const now = Date.now(), prev = lastPress;
      lastPress = { at: now, x: e.clientX, y: e.clientY, tile };
      if (!prev || prev.tile !== tile || now - prev.at > 500 ||
          Math.abs(e.clientX - prev.x) >= 20 || Math.abs(e.clientY - prev.y) >= 20) return;
      lastPress = null;
      if (drag || toolBusy()) { note('double-click ignored: busy'); return; }
      if (single && !single.applied && Date.now() - single.at < 10000) { swallow(e); eatUp = true; note('double-click ignored: still switching'); return; }
      const V = NS(), hit = V && V.Action3d && typeof V.Action3d.switchTo3D === 'function' && quiet(() => tileAt(t));
      if (!hit) { note('double-click: no viewer tile found'); return; }
      const keys = quiet(() => hit.mvm.getFrameVMKeys().length);
      const maxed = keys === 1 || !!quiet(() => hit.mvm.isSingleMode(hit.f));
      const quad = hit.ts.length === 4 && !!quiet(() => hit.ts[0].isQuadrantView());
      const idx = hit.ts.indexOf(hit.t);
      let act = null, G = null;
      if (!maxed) { single = null; came = null; note('double-click: frame not maximised, frames', keys, '-> viewer'); passNext = true; return; }
      if (quad) {
        single = null;
        if (came && came.f === hit.f && came.idx === idx) { came = null; note('double-click on the plane just left: tile', idx, '-> viewer'); passNext = true; return; }
        G = quiet(() => geom(hit.t));
        if (G) act = 'up';
      } else if (single && single.f === hit.f && hit.ts.length === 1 &&
               quiet(() => hit.t.getTileModel().render.getPlaneType()) === V.PlaneType.Oblique &&
               quiet(() => geom(hit.t))) act = 'down';
      if (!act) { note('double-click: not ours, tiles', hit.ts.length, 'quad', quad, 'single', !!single, '-> viewer'); single = null; came = null; passNext = true; return; }
      swallow(e); eatUp = true; dropClickUntil = Date.now() + 400; guard = { tile, until: Date.now() + 500 };
      try { if (act === 'up') goUp(hit, G, idx); else goDown(hit); } catch (err) { note('error', err && err.name); console.warn('Viewer tweaks: double-click', err); }
    }, true);
    window.addEventListener('mouseup', (e) => { if (eatUp) { eatUp = false; swallow(e); } }, true);

    // Holding the left button and clicking the right one cycles the viewer's
    // own left-button tool (window, pan, zoom). During a tumble press the
    // viewer has not seen the left press, so stop the tumble where it is,
    // hand the viewer the left press here, and let the right press through.
    // Until the left button is let go, the viewer has the drag.
    window.addEventListener('mousedown', (e) => {
      if (synthDown || !drag || drag.act !== 'tumble' || e.button !== 2) return;
      const d = drag;
      // The left button was let go outside the window: just end the tumble.
      if (!(e.buttons & 1)) { endDrag(); return; }
      note('right press during a tumble press', d.moved ? '(after a turn)' : '', '-> viewer');
      endDrag();
      lastPress = null;
      // The tile where the press began gets it, at the pointer if the
      // pointer is still over that tile, otherwise where the press began.
      const home = d.target && d.target.isConnected && d.target.closest ? d.target.closest('.TileView_IV') : null;
      const here = home && e.target && home.contains(e.target);
      const at = here ? { target: e.target, x0: e.clientX, y0: e.clientY, sx0: e.screenX, sy0: e.screenY } : d;
      // The viewer only needs to know the left button is held: it keeps
      // that in its own button state, and its right-press code reads it.
      // (A made-up left press just before the right one looked to the
      // viewer like the first half of a double-click.)
      const us = quiet(() => NS().UIState.CURRENT);
      if (us && typeof us.setByMDownEvt === 'function') {
        quiet(() => us.setByMDownEvt({ button: 0, pageX: at.x0 + window.scrollX, pageY: at.y0 + window.scrollY }));
        note('left held, told to the viewer');
      } else giveViewerDown(at);
      // The viewer's own pointer (window, pan or zoom) shows until the left
      // button is let go.
      document.documentElement.classList.add('vt-handed');
    }, true);
    const unhand = (e) => { if (!e || e.type !== 'mouseup' || e.button === 0) document.documentElement.classList.remove('vt-handed'); };
    window.addEventListener('mouseup', unhand, true);
    window.addEventListener('blur', unhand);

    // Left-drag in the fourth tile (not on its projection bar or a button):
    // a fast scroll through its slices, as the wheel does. With Shift held,
    // a drag in the middle (the box inside the outer third) tumbles its
    // plane about the point at the tile's centre (the centre cross, so it
    // follows a pan), and a drag nearer the edge turns the picture about
    // that point without changing the plane. The viewer sees none of it
    // (while it holds a press of its own it holds back renders); a plain
    // click is handed to it on release.
    const zoneBox = (te) => { const r = te.getBoundingClientRect(); return { r, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
    const inMiddle = (b, x, y) => Math.abs(x - b.cx) <= b.r.width * 0.325 && Math.abs(y - b.cy) <= b.r.height * 0.325;
    const spinCursor = (b, x, y) => cursorFor('rotate', Math.atan2(y - b.cy, x - b.cx) * 180 / Math.PI);
    let zoneTile = null;
    window.addEventListener('mousemove', (e) => {
      if (drag) return;
      const t = e.target;
      const te = e.shiftKey && t && t.closest ? t.closest('.TileView_IV[data-vt-tumble]') : null;
      if (zoneTile && zoneTile !== te) { zoneTile.removeAttribute('data-vt-zone'); zoneTile.style.removeProperty('--vt-spin-cursor'); zoneTile = null; }
      if (!te) return;
      zoneTile = te;
      const b = zoneBox(te), mid = inMiddle(b, e.clientX, e.clientY);
      if (te.getAttribute('data-vt-zone') !== (mid ? 'c' : 'p')) te.setAttribute('data-vt-zone', mid ? 'c' : 'p');
      if (!mid) te.style.setProperty('--vt-spin-cursor', spinCursor(b, e.clientX, e.clientY));
    }, { capture: true, passive: true });
    window.addEventListener('mousedown', (e) => {
      // The second press of a double-click handed to the viewer: let it through.
      if (passNext) { passNext = false; return; }
      if (synthDown || !enabled || drag || exp.on || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target;
      const te = t && t.closest ? t.closest('.TileView_IV[data-vt-tumble]') : null;
      if (!te || t.closest('.vt-four, button, input, select, a') || toolBusy()) return;
      const fvm = tumbleTiles.get(te);
      const g = fvm && quiet(() => frameGeom(fvm));
      const O = g && g.Oblique;
      const onBar = t.closest('.vt-obar');
      if (!O || !onBar && !O.div.contains(t) && O.div !== t && !t.contains(O.div)) return;
      const b = zoneBox(te);
      const kind = onBar || !e.shiftKey ? 'scroll' : inMiddle(b, e.clientX, e.clientY) ? 'tumble' : 'spin';
      const setup = quiet(() => {
        const C0 = centreOf(g);
        // The point at the tile's centre (under the centre cross).
        const P0 = mousePatient(O, { clientX: b.cx, clientY: b.cy });
        if (kind !== 'scroll' && O.tr.isVolumePoint && O.tr.isVolumePoint(asP(P0)) === false) return null;
        // The tile's screen right and down directions, in the patient.
        const Q = toPatient(O.tr, O.w / 2, O.h / 2);
        const rt = unit(sub(toPatient(O.tr, O.w / 2 + 1, O.h / 2), Q));
        const dn = unit(sub(toPatient(O.tr, O.w / 2, O.h / 2 + 1), Q));
        return [...rt, ...dn, ...P0, ...C0].every(Number.isFinite) ? { C0, P0, rt, dn } : null;
      });
      if (!setup) return;
      const { C0, P0, rt, dn } = setup;
      const ob = oblOf.get(fvm);
      // The scroll bar: the plane goes where the mouse is along it (a press
      // on the track jumps there; the knob follows the mouse).
      let bar = null;
      if (onBar) {
        const rr = quiet(() => reach(O, barBase(g, fvm), O.n)), br = onBar.getBoundingClientRect();
        if (!rr) return;
        const th = onBar.firstChild.getBoundingClientRect();
        const grab = e.target === onBar.firstChild ? e.clientY - (th.top + th.height / 2) : 0;
        bar = { a: rr.a, b: rr.b, top: br.top, h: br.height || 1, grab };
      }
      drag = {
        g, fvm, tile: 'Oblique', src: 'Oblique', C0, act: 'tumble', kind, pivot: P0, tumbled: !!ob, plane: null, moved: !!bar, bar,
        x0: e.clientX, y0: e.clientY, sx0: e.screenX, sy0: e.screenY, target: t, oblP: O.p, box: b, a0: Math.atan2(e.clientY - b.cy, e.clientX - b.cx),
        screen: { rt, dn, size: Math.max(120, Math.min(O.w, O.h)) },
        start: { ...Object.fromEntries(NAMES.map((k) => [k, { n: g[k].n, u: g[k].u, p: g[k].p }])), Oblique: { n: O.n, u: O.u, p: O.p } }
      };
      swallow(e);
      if (bar) {
        busyRender(true);
        document.documentElement.style.setProperty('--vt-drag-cursor', 'ns-resize');
        document.documentElement.classList.add('vt-mpr-drag', 'vt-obar-drag');
        pending = [e.clientX, e.clientY];
        if (!raf2) raf2 = requestAnimationFrame(() => apply(false));
      }
    }, true);

    window.addEventListener('mousedown', (e) => {
      if (drag || synthDown) return;
      const hit = enabled && e.button === 0 && !toolBusy() && findTarget(e);
      if (!hit) return;
      swallow(e);
      const fvm = fvmOf(hit);
      const g = fvm && frameGeom(fvm);
      if (!g) return;
      const tile = hit.getAttribute('data-tile');
      const src = hit.getAttribute('data-src') || tile;
      const act = hit.getAttribute('data-act');
      if (!g[src]) return;
      const C0 = centreOf(g);
      // Picking a line or handle in the first three tiles selects that plane
      // for the fourth tile. (In the fourth tile itself the choice stays.)
      const picked = hit.getAttribute('data-plane');
      // Another plane's line: the fourth tile shows that plane again.
      if (picked && picked !== 'Oblique' && src !== 'Oblique' && picked !== sel) {
        sel = picked;
        oblOf.delete(fvm);
        try { localStorage.setItem('vt-mpr-sel', sel); } catch (err) { /* storage unavailable */ }
        quiet(() => syncFourth(g, fvm));
        for (const [, rec] of tiles) rec.hash = '';
      }
      // Rotating about a centre outside the volume would give blank planes.
      if (act === 'rotate' && quiet(() => g[tile].tr.isVolumePoint(asP(C0))) === false) return;
      const ob = oblOf.get(fvm);
      if ((act === 'orotate' || act === 'omove') && (!ob || !g.Oblique || !g.byObl)) return;
      const M0 = mousePatient(g[src], e);
      drag = {
        g, fvm, tile, src, C0, act, plane: picked, M0,
        start: { ...Object.fromEntries(NAMES.map((k) => [k, { n: g[k].n, u: g[k].u, p: g[k].p }])), ...(ob ? { Oblique: { ...ob } } : {}) }
      };
      // The fourth tile's line turns about its point nearest the centre.
      if (act === 'orotate' || act === 'omove') { const m = meet(g[src], ob.n, ob.p, C0); drag.pivot = m ? m.X : C0; }
      busyRender(true);
      // Keep the same pointer for the whole drag, wherever the mouse goes.
      document.documentElement.style.setProperty('--vt-drag-cursor', hit.style.cursor || 'grabbing');
      document.documentElement.classList.add('vt-mpr-drag');
    }, true);

    function endDrag() {
      if (!drag) return;
      if (raf2) { cancelAnimationFrame(raf2); raf2 = 0; }
      clearTimeout(drag.paceT);
      const still = drag.act === 'tumble' && !drag.moved;
      // A click (no drag) on one of the three planes' lines: the fourth
      // tile goes back to that plane, even if it is the one already picked.
      const pick = !drag.dragged && drag.plane && drag.plane !== 'Oblique' && drag.src !== 'Oblique' && drag.act !== 'tumble' ? drag : null;
      if (!still) busyRender(false);
      if (pending) apply(true);
      else if (drag.act === 'rotate' || drag.act === 'orotate' || drag.act === 'omove' || (drag.act === 'tumble' && !still)) quiet(() => drag.fvm.changedProperty(NS().PropertyChangeType.Rotate, true));
      drag = null; pending = null;
      if (pick && oblOf.get(pick.fvm)) {
        oblOf.delete(pick.fvm);
        sel = pick.plane;
        try { localStorage.setItem('vt-mpr-sel', sel); } catch (err) { /* storage unavailable */ }
        for (const [, rec] of tiles) rec.hash = '';
      }
      document.documentElement.classList.remove('vt-mpr-drag', 'vt-obar-drag');
      document.documentElement.style.removeProperty('--vt-drag-cursor');
      scan();
    }

    window.addEventListener('mousemove', (e) => {
      if (!drag) return;
      swallow(e);
      if (!(e.buttons & 1)) { endDrag(); return; }
      drag.dragged = true;
      if (drag.act === 'tumble') {
        // A small dead zone, so a click with a slight wobble changes nothing.
        if (!drag.moved) {
          if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 4) return;
          drag.moved = true;
          busyRender(true);
          document.documentElement.classList.add('vt-mpr-drag');
        }
        document.documentElement.style.setProperty('--vt-drag-cursor', drag.kind === 'scroll' ? 'ns-resize'
          : drag.kind === 'spin' ? spinCursor(drag.box, e.clientX, e.clientY) : cursorFor('tumble', 0));
        pending = [e.clientX, e.clientY];
        // Each step is four renders on the server: send one about every
        // 70 ms (as the viewer does for its own tumble) so they don't
        // queue up and lag behind the mouse.
        if (raf2 || drag.paceT) return;
        const wait = 70 - (Date.now() - (drag.sentAt || 0));
        if (wait > 0) { const d = drag; d.paceT = setTimeout(() => { d.paceT = 0; if (drag === d && pending && !raf2) raf2 = requestAnimationFrame(() => apply(false)); }, wait); return; }
      } else pending = mousePatient(drag.g[drag.src], e);
      if (!raf2) raf2 = requestAnimationFrame(() => apply(false));
    }, true);

    let dropClickUntil = 0;
    window.addEventListener('mousedown', () => { dropClickUntil = 0; }, true);
    for (const t of ['click', 'dblclick']) {
      window.addEventListener(t, (e) => { if (Date.now() < dropClickUntil) { swallow(e); if (t === 'dblclick') dropClickUntil = 0; } }, true);
    }
    // A plain click in the fourth tile: give the viewer its press now (the
    // real release follows), so the tile is selected and double-clicks work.
    function giveViewerDown(d) {
      const tgt = d.target && d.target.isConnected ? d.target : document;
      synthDown = true;
      try {
        tgt.dispatchEvent(new MouseEvent('mousedown', {
          bubbles: true, cancelable: true, view: window, button: 0, buttons: 1, detail: 1,
          clientX: d.x0, clientY: d.y0, screenX: d.sx0, screenY: d.sy0
        }));
      } catch (err) { /* nothing to hand over */ } finally { synthDown = false; }
    }
    // The viewer's own double-click on a view (two quick presses, which it
    // counts in its press handler): shows that view alone in the window, or
    // all the views again. The script's own press handlers let these by.
    function viewerOneUp(t) {
      const d = quiet(() => t.getTileView().getTileViewportDiv());
      if (!d || !d.isConnected) return false;
      const r = d.getBoundingClientRect();
      const x = r.left + Math.min(30, r.width / 4), y = r.top + r.height / 2;
      const ev = (type, detail) => new MouseEvent(type, {
        bubbles: true, cancelable: true, view: window, button: 0, buttons: type === 'mousedown' ? 1 : 0, detail,
        clientX: x, clientY: y, screenX: x + window.screenX, screenY: y + window.screenY
      });
      const press = (n) => {
        if (!d.isConnected) return;
        synthDown = true;
        try { for (const type of ['mousedown', 'mouseup', 'click']) d.dispatchEvent(ev(type, n)); }
        catch (err) { /* nothing to hand over */ } finally { synthDown = false; }
      };
      press(1);
      setTimeout(() => press(2), 60);
      note('view alone / all views: handed to the viewer');
      return true;
    }
    // Check every 100 ms until ok() (then go), for at most 6 s.
    function whenReady(ok, go) {
      const until = Date.now() + 6000;
      const tick = () => { if (quiet(ok)) quiet(go); else if (Date.now() < until) setTimeout(tick, 100); else toolBusyUntil = 0; };
      setTimeout(tick, 100);
    }
    // Where a view stands: alone in the window or not, a 2x2 MPR, or one
    // plane of an MPR shown alone (by the script).
    function viewState(te) {
      const V = NS();
      if (!V || !V.MainViewModel) return null;
      const hit = quiet(() => tileAt(te));
      if (!hit) return null;
      const keys = quiet(() => hit.mvm.getFrameVMKeys().length) || 1;
      const alone = (f) => keys === 1 || !!quiet(() => hit.mvm.isSingleMode(f));
      const quad = hit.ts.length === 4 && !!quiet(() => hit.ts[0].isQuadrantView()) && !!quiet(() => frameGeom(hit.f));
      const one = !!(single && single.f === hit.f && hit.ts.length === 1);
      return { hit, keys, alone, maxed: alone(hit.f), quad, one, idx: hit.ts.indexOf(hit.t) };
    }
    // Busy from a Max or Min until its last step (so a quick second click
    // cannot switch twice).
    let toolBusyUntil = 0;
    const switching = () => Date.now() < toolBusyUntil || (single && !single.applied && Date.now() - single.at < 10000) ||
      document.documentElement.classList.contains('vt-switching');
    // A later step of a Max or Min: only while still wanted, and never
    // throwing into the page.
    const later = (fn) => () => {
      toolBusyUntil = 0;
      if (!enabled || drag) return;
      try { fn(); } catch (err) { console.warn('Viewer tweaks: max/min', err); }
    };
    toolHook = {
      state(te) {
        if (!enabled) return null;
        const s = viewState(te);
        if (!s) return null;
        return { reset: true, max: !s.maxed || s.quad, min: s.one || (s.maxed && s.keys > 1) };
      },
      run(kind, te) {
        if (!enabled || drag || toolBusy() || switching()) { note(kind, 'ignored: busy'); return; }
        const s = viewState(te);
        if (!s) return;
        const V = NS(), f = s.hit.f;
        if (kind === 'reset') {
          if (s.quad) { resetMpr(f); return; }
          const eh = quiet(() => V.MainViewModel.getInstance().getEventHandler());
          for (const t of quiet(() => f.getTileViewModelArray()) || []) {
            quiet(() => eh.executeActionByType(V.ActionMessageType.ResetAll, V.ViewType.Tile, null, null, t));
          }
          return;
        }
        // Up to this plane alone (the same as a double-click on it).
        const up = () => {
          const ts = f.getTileViewModelArray();
          if (!ts || ts.length !== 4 || !ts[s.idx]) return;
          const t = ts[s.idx], G = quiet(() => geom(t));
          if (!G || !V.Action3d || typeof V.Action3d.switchTo3D !== 'function') return;
          single = null; came = null;
          goUp({ f, t, ts, mvm: s.hit.mvm }, G, s.idx);
        };
        if (kind === 'max') {
          if (!s.maxed) {
            if (!viewerOneUp(s.hit.t)) return;
            toolBusyUntil = Date.now() + (s.quad ? 7000 : 800);
            if (s.quad) whenReady(() => s.alone(f) && f.getTileViewModelArray().length === 4, () => setTimeout(later(up), 300));
            else setTimeout(() => { toolBusyUntil = 0; }, 800);
          } else if (s.quad) up();
          return;
        }
        if (kind === 'min') {
          // Then all the views again (once the four planes are back).
          const out = () => {
            came = null;
            if (s.keys > 1 && s.alone(f)) {
              const t = f.getTileViewModelArray()[0];
              if (t && viewerOneUp(t)) { toolBusyUntil = Date.now() + 800; setTimeout(() => { toolBusyUntil = 0; }, 800); }
            }
          };
          if (s.one) {
            goDown(s.hit);
            toolBusyUntil = Date.now() + 7000;
            whenReady(() => f.getTileViewModelArray().length === 4 && !(single && !single.applied) &&
              !document.documentElement.classList.contains('vt-switching'), () => setTimeout(later(out), 300));
          } else out();
        }
      }
    };

    // Keep the tumble's pointer moves from the viewer too.
    window.addEventListener('pointermove', (e) => {
      if (drag && drag.act === 'tumble') e.stopImmediatePropagation();
    }, true);
    window.addEventListener('mouseup', (e) => {
      if (!drag) return;
      // A still click in the fourth tile: the viewer gets its press now and
      // this release as it is. After a real tumble the release and its
      // click are dropped (the viewer never saw the press).
      const d = drag;
      if (d.act !== 'tumble' || d.moved) swallow(e);
      endDrag();
      if (d.act === 'tumble') {
        if (d.moved) { dropClickUntil = Date.now() + 400; lastPress = null; }
        else giveViewerDown(d);
      }
    }, true);
    // Focus lost mid-press: the viewer never had a tumble's press, so its
    // release and click are dropped too.
    const lostFocus = () => {
      if (drag && drag.act === 'tumble') { eatUp = true; dropClickUntil = Date.now() + 400; }
      endDrag();
    };
    window.addEventListener('blur', lostFocus);
    document.addEventListener('visibilitychange', lostFocus);

    // Double-click the centre: back to true axial, coronal and sagittal.
    // Double-clicks elsewhere on the crosshair are just swallowed.
    window.addEventListener('dblclick', (e) => {
      const hit = enabled && findTarget(e);
      if (!hit) return;
      swallow(e);
      if (hit.getAttribute('data-act') !== 'centre') return;
      const fvm = fvmOf(hit);
      if (!fvm) return;
      try { resetFrame(fvm); } catch (err) { console.warn('Viewer tweaks: linked planes reset', err); }
      scan();
    }, true);

    // ---- Save to PACS: the slice range on the views ------------------------
    // With the export dialog (Cmd+S) on "3D Representation", the views that
    // cut across the exported plane show every slice as a thin red line
    // inside a band with orange ends: drag an end to change the range, or
    // the band to move it. Only the slice thickness is typed. It sets the
    // spacing and, for a plain MPR, a slab of that thickness (so the slices
    // touch); the number of images follows from range and thickness. All of
    // it goes into the dialog's own fields, so the viewer's own Export and
    // Export do the work. The blue sides set the width of the exported
    // images and the band moves them both ways. The fourth view of a 2x2
    // previews them, slice by slice with the mouse wheel. The dialog's dark
    // backdrop goes, so the views stay visible, and its own range fields are
    // replaced by one row of controls. Nothing is written on the images: the
    // text overlay and annotation options are switched off and not offered.
    const EXP_KEY = 'vt-exp-dist', EXP_PROJ = 'vt-exp-proj';
    const RED = '#E5484D', ORANGE = '#FF9F1C', BLUE = '#3E8BFF', VIOLET = '#B98CFF', TURN = 70;
    const exp = { dlg: null, on: false, rng: null, dist: 3, proj: null, saved: null, pending: null, exported: false, turned: false, drag: null, bar: null, raf: 0, svgs: new Set(), restoreT: 0,
      fov: { hR: 0, hD: 0, off: [0, 0, 0] }, ref: null, pv: null, pk: 0, wheel: 0 };
    try {
      const v = parseFloat(localStorage.getItem(EXP_KEY) || localStorage.getItem('vt-exp-thick'));
      if (v > 0) exp.dist = v;
      const o = JSON.parse(localStorage.getItem(EXP_PROJ) || 'null');
      if (o && MODES.includes(o.mode) && o.thick >= 0) exp.proj = { mode: o.mode, thick: o.thick };
    } catch (e) { /* storage unavailable */ }
    addStyle(`
      html:is(.vt-exp-on, .vt-dock-on) .Modal_IV.Modal_Background_IV { background: transparent !important; pointer-events: none !important; }
      html:is(.vt-exp-on, .vt-dock-on) .Modal_IV.Modal_Background_IV > * { pointer-events: auto; }
      .Dialog_IV.vt-dock { position: fixed !important; box-sizing: border-box; display: flex !important; flex-direction: column; gap: 10px;
        margin: 0 !important; padding: 10px 14px !important; min-height: 0 !important; height: auto !important; background: rgba(16, 22, 30, 0.95) !important; color: ${C.text};
        border: 1px solid ${C.line} !important; border-radius: 12px !important; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5) !important;
        font: 12px ${SANS}; cursor: default !important; }
      .vt-dock > .header_Dialog_IV, .vt-dock > .footer_Dialog_IV { display: none !important; }
      .vt-dock .divider { display: none !important; }
      .vt-dock-a, .vt-dock-b { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; min-height: 28px; }
      .vt-dock-a > .cell_Dialog_IV { display: block !important; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
      .vt-dock #exportOptions_DD_IV, .vt-dock #exportOptions_DD_IV .header_DD_IV { width: 156px !important; height: 28px !important; margin: 0 !important; }
      .vt-dock #exportOptions_DD_IV .header_DD_IV { box-sizing: border-box; border: 1px solid ${C.line} !important; border-radius: 7px !important; }
      .vt-dock .vt-dock-count { margin: 0 0 0 auto !important; white-space: nowrap; }
      html.vt-exp-on .vt-dock .vt-dock-count { display: none !important; }
      .vt-dock-b > .vt-dock-sd { flex: 1 1 320px; min-width: 260px; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
      .vt-dock-b > .vt-dock-sd:not([style*="none"]) { display: flex !important; }
      .vt-dock-b > .vt-dock-sd .cell_Dialog_IV:not([style*="none"]) { display: flex !important; align-items: center; gap: 10px; flex: 1; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
      .vt-dock-b > .vt-dock-sd label { margin: 0 !important; white-space: nowrap; width: auto !important; }
      .vt-dock-b > .vt-dock-fn { flex: 1 1 320px; min-width: 260px; display: flex; align-items: center; gap: 10px; }
      .vt-dock-b > .vt-dock-fn[hidden] { display: none; }
      .vt-dock-b > .vt-dock-sd.vt-sd-off { display: none !important; }
      .vt-dock-fn .vt-lab { white-space: nowrap; }
      .vt-dock .Export_SD_Input_IV, .vt-dock .vt-fname { position: static !important; flex: 1; min-width: 80px; width: auto !important; height: 28px !important; box-sizing: border-box;
        margin: 0 !important; padding: 0 8px !important; background: ${C.deep} !important; color: ${C.bright} !important; border: 1px solid ${C.line} !important; border-radius: 7px !important; }
      .vt-dock .Export_SD_Input_IV:focus, .vt-dock .vt-fname:focus { outline: none; border-color: ${C.accent} !important; }
      .vt-dock .Export_Button_Div_IV { display: grid !important; grid-auto-flow: column; grid-auto-columns: 1fr; direction: rtl; gap: 8px; margin: 0 0 0 auto !important; width: auto !important; height: auto !important; position: static !important; float: none !important; }
      .vt-dock .Export_Button_Div_IV .btn_IV { direction: ltr; float: none !important; margin: 0 !important; min-width: 84px; height: 28px !important; box-sizing: border-box; padding: 0 12px !important;
        background: ${C.bg1} !important; color: ${C.bright} !important; border: 1px solid ${C.line} !important; border-radius: 7px !important; box-shadow: none !important; }
      .vt-dock .Export_Button_Div_IV .btn_IV:hover { background: ${C.sel} !important; border-color: ${C.edge} !important; }
      .vt-dock > .vt-body { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
      .vt-dock > .vt-body > div { display: contents !important; }
      .vt-dock .vt-body .Export_ChkBox_IV { height: auto !important; display: flex !important; align-items: center; }
      .vt-dock .vt-body label, .vt-dock .vt-body .label_IV { width: auto !important; white-space: nowrap; }
      .vt-dock .vt-body .cell_Dialog_IV > div:has(> button.fmsicons) { display: inline-flex !important; gap: 6px; }
      .vt-dock .vt-body button.fmsicons { width: 28px !important; height: 28px !important; margin: 0 !important; }
      .vt-dock .vt-body input.form-control_IV { width: 56px !important; flex: none !important; text-align: right; padding: 0 8px !important; }
      .vt-dock .vt-body .row_Dialog_IV { width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
      .vt-dock .vt-body .row_Dialog_IV:not(.vt-row-off) { display: flex !important; align-items: center; }
      .vt-dock .vt-body .row_Dialog_IV.vt-row-off { display: none !important; }
      .vt-dock .vt-body .cell_Dialog_IV:not([style*="none"]) { display: flex !important; align-items: center; gap: 8px; width: auto !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
      .vt-dock .vt-body .cell_Dialog_IV > label { margin: 0 !important; width: auto !important; }
      .vt-dock .vt-body .dropDown_DD_IV, .vt-dock .vt-body .dropDown_DD_IV .header_DD_IV { height: 28px !important; margin: 0 !important; }
      .vt-dock .vt-body .dropDown_DD_IV .header_DD_IV { box-sizing: border-box; border: 1px solid ${C.line} !important; border-radius: 7px !important; }
      .vt-dock .vt-scope { display: inline-flex; border: 1px solid ${C.line}; border-radius: 7px; overflow: hidden; height: 28px; box-sizing: border-box; }
      .vt-dock .vt-scope[hidden] { display: none; }
      /* The type list opens upwards in full, no scrolling. */
      .vt-dock #exportOptions_DD_IV { position: relative; }
      .vt-dock #exportOptions_DD_IV_dropList_ul { position: absolute !important; top: auto !important; bottom: calc(100% + 4px) !important; left: 0; margin: 0 !important; max-height: none !important; height: auto !important; overflow-y: visible !important; }
      .vt-dock .vt-scope button { height: 26px; background: ${C.bg1}; color: ${C.soft}; border: 0; padding: 0 12px; font: 12px ${SANS}; cursor: pointer; }
      .vt-dock .vt-scope button + button { border-left: 1px solid ${C.line}; }
      .vt-dock .vt-scope button.on { background: ${C.sel}; color: ${C.bright}; }
      .vt-dock .checkbox, .vt-dock .radio { position: static !important; width: auto !important; margin: 0 !important; }
      .vt-dock > .ToastMessage_IV:empty, .vt-dock > .vt-body.vt-empty { display: none !important; }
      .vt-dock .Export_Button_Div_IV .btn_IV.vt-gone { display: none !important; }
      .vt-dock input.form-control_IV:not(.Export_SD_Input_IV) { position: static !important; height: 28px !important; box-sizing: border-box; border-radius: 7px !important; }
      .vt-exp-svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%;
        pointer-events: none; z-index: 160; overflow: hidden; }
      .vt-exp-svg [data-exp] { pointer-events: stroke; cursor: grab; }
      .vt-exp-svg [data-exp="band"] { pointer-events: fill; cursor: move; }
      .vt-exp-svg [data-exp="rc0"], .vt-exp-svg [data-exp="rc1"] { cursor: alias; }
      .vt-exp-svg [data-exp="w0"], .vt-exp-svg [data-exp="w1"] { cursor: ew-resize; }
      .vt-exp-svg circle[data-exp] { pointer-events: all; }
      html.vt-exp-drag, html.vt-exp-drag * { cursor: grabbing !important; }
      html.vt-exp-on .Dialog_IV .row_Dialog_IV.vt-exp-hide.vt-exp-hide { display: none !important; }
      /* While exporting, the views show only the range: no plane lines,
         handles or projection bar to catch a press. */
      html.vt-exp-on .vt-mpr-svg, html.vt-exp-on .vt-four:not(.vt-four-pv), html.vt-exp-on .TileView_IV .Localizer_LC_IV { display: none !important; }
      .vt-four.vt-four-pv .vt-link, .vt-four.vt-four-pv .vt-sep2 { display: none !important; }
      html.vt-exp-opening .Modal_IV:has(.Export_Button_Div_IV) { visibility: hidden !important; }
      .vt-dock-h { display: flex; align-items: center; gap: 10px; min-height: 22px; font: 12px ${SANS}; color: ${C.text}; }
      .vt-dock-h .vt-sum { display: none; align-items: center; gap: 10px; white-space: nowrap; }
      html.vt-exp-on .vt-dock-h .vt-sum { display: inline-flex; }
      .vt-dock-h .vt-sum b { color: ${C.bright}; font-weight: 600; margin-right: 8px; }
      .vt-dock-h .vt-x { margin-left: auto; width: 24px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: transparent; color: ${C.text}; font: 16px/1 ${SANS}; cursor: pointer; }
      .vt-dock-h .vt-x:hover { background: ${C.sel}; color: ${C.bright}; }
      .vt-dock .vt-lab { white-space: nowrap; }
      .vt-exp-bar { display: none; margin-left: auto; align-items: center; gap: 14px; flex-wrap: wrap; font: 12px ${SANS}; color: ${C.text}; }
      html.vt-exp-on .vt-exp-bar { display: flex; }
      .vt-exp-bar .vt-grp { display: inline-flex; align-items: center; gap: 6px; }
      .vt-exp-bar input { width: 52px; height: 28px; box-sizing: border-box; padding: 0 8px; text-align: right;
        background: ${C.deep}; color: ${C.bright}; border: 1px solid ${C.line}; border-radius: 7px; font: 12px ${MONO}; }
      .vt-exp-bar input:focus { outline: none; border-color: ${C.accent}; }
      .vt-exp-pv { position: absolute; left: 50%; top: 64px; transform: translateX(-50%); z-index: 6; pointer-events: none; padding: 4px 12px; border-radius: 12px;
        background: rgba(20, 22, 28, 0.82); color: ${VIOLET}; font: 600 12px ${SANS}; white-space: nowrap; border: 1px solid rgba(185, 140, 255, 0.45); }
    `);
    function expActive() {
      const V = NS(), d = exp.dlg;
      if (!enabled || !V || !d || !d.exportParams || !d.tvm || !V.ExportScope) return false;
      const m = d.modalDiv;
      if (!m || !m.isConnected || m.style.display === 'none') return false;
      return d.exportParams.scope === V.ExportScope.ThreeD && !!quiet(() => geom(d.tvm));
    }
    const expRound = (x) => Math.round(x * 1000) / 1000;
    // Spacing the viewer accepts for this view.
    function expSpacing(r) {
      const lo = quiet(() => r.getSlabInterval()) || 0.1, hi = (quiet(() => r.getMaxSlabThickness()) || 500) - 0.01;
      const v = Math.min(hi, Math.max(lo, exp.dist));
      return v <= lo ? Math.ceil(lo * 1000) / 1000 : v >= hi ? Math.floor(hi * 1000) / 1000 : expRound(v);
    }
    // Which way along the view's normal the viewer's range runs from its
    // first slice (it counts slab positions up, or down for a stack stored
    // the other way).
    function expDir(eg) {
      const r = eg.r;
      const s = quiet(() => {
        const sp = r.getSlabPosition(), a = r.getPatientPosBySlabPos(sp);
        const b = quiet(() => r.getPatientPosBySlabPos(sp + 1));
        if (b) return Math.sign(dot([b.x - a.x, b.y - a.y, b.z - a.z], eg.n));
        const c = r.getPatientPosBySlabPos(sp - 1);
        return -Math.sign(dot([c.x - a.x, c.y - a.y, c.z - a.z], eg.n));
      }) || 1;
      return quiet(() => r.getImageData().seriesData.isPositionStacking()) === false ? -s : s;
    }
    const expAt = (eg, c) => add(eg.p, mul(eg.n, c - dot(eg.n, eg.p)));
    // A plane the volume still has (unknown: yes).
    function expValid(eg, c) {
      const V = NS(), r = eg.r;
      if (typeof r.isValidSlabPosition !== 'function') return true;
      const X = expAt(eg, c);
      return quiet(() => r.isValidSlabPosition(r.getNearestSlabPosition(new V.Point(X[0], X[1], X[2]), false))) !== false;
    }
    const expCount = (iv) => Math.max(1, Math.round((exp.rng.c1 - exp.rng.c0) / iv) + 1);
    // A new range, about the plane shown, when the dialog opens or the
    // view's plane turns.
    function expRange() {
      const d = exp.dlg, eg = geom(d.tvm);
      if (!eg) return null;
      if (exp.rng && exp.rng.t === d.tvm && Math.abs(dot(exp.rng.n, eg.n)) > 0.9999) {
        if (dot(exp.rng.n, eg.n) < 0) exp.rng = { t: d.tvm, n: eg.n, c0: -exp.rng.c1, c1: -exp.rng.c0 };
        return eg;
      }
      const iv = expSpacing(eg.r), cc = dot(eg.n, eg.p);
      let lo = cc - Math.max(20, iv * 5), hi = cc + Math.max(20, iv * 5);
      for (let i = 0; i < 400 && lo < cc && !expValid(eg, lo); i++) lo += iv;
      for (let i = 0; i < 400 && hi > cc && !expValid(eg, hi); i++) hi -= iv;
      exp.rng = { t: d.tvm, n: eg.n, c0: Math.min(lo, cc), c1: Math.max(hi, cc) };
      return eg;
    }
    // Each image is a slab of the typed thickness: a plain MPR becomes an
    // average of that thickness, a MIP or MinIP keeps its kind. Put back as
    // it was when the dialog closes.
    // The view exported from takes the preview's projection and slab (set
    // on the preview's own bar). Without a preview view it is left as it is.
    function expThickness(t, r) {
      const V = NS(), PM = V.ProjectionMode, pv = exp.pv;
      if (!pv || (PM.VRT !== undefined && r.getProjectionMode() === PM.VRT)) return;
      const pm = pv.r.getProjectionMode(), th = Math.min(r.getMaxSlabThickness(), Math.max(r.getMinSlabThickness(), pv.r.getSlabThickness()));
      if (PM.VRT !== undefined && pm === PM.VRT) return;
      expKeep(t, r);
      if (r.getProjectionMode() === pm && Math.abs(r.getSlabThickness() - th) < 0.01) return;
      setProj(V, r, pm, th);
      quiet(() => t.changedProperty(FLAGS(V), false));
    }
    // Put the exported view on the range's first slice: the viewer's range
    // starts from the slice shown.
    // How the view was, kept until it is put back (a restore still waiting
    // from the last time the dialog closed is taken over, not re-read).
    function expKeep(t, r) {
      if (exp.saved && exp.saved.r === r) return;
      if (exp.pending && exp.pending.r === r) { exp.saved = exp.pending; exp.pending = null; clearInterval(exp.restoreT); return; }
      const fvm = quiet(() => t.getParentFrame()), o = fvm && oblOf.get(fvm);
      exp.saved = { t, r, pm: r.getProjectionMode(), th: r.getSlabThickness(), slab: quiet(() => r.getSlabPosition()), o, op: o && o.p };
    }
    function expScroll(t, r, pos, X) {
      const V = NS();
      if (pos === undefined || pos === quiet(() => r.getSlabPosition())) return;
      if (quiet(() => r.updateSlabPosition(pos)) === false) return;
      const fvm = quiet(() => t.getParentFrame());
      const o = fvm && oblOf.get(fvm), n = geom(t);
      if (X && n && o && o.p && o.n && Math.abs(dot(o.n, n.n)) > 0.9999) o.p = add(o.p, mul(o.n, dot(o.n, sub(X, o.p))));
      if (fvm) quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(fvm, r));
      quiet(() => t.changedProperty(V.PropertyChangeType.Rotate, true));
    }
    function expMoveTo(t, eg, c) {
      const V = NS(), r = eg.r, X = expAt(eg, c);
      expKeep(t, r);
      expScroll(t, r, quiet(() => r.getNearestSlabPosition(new V.Point(X[0], X[1], X[2]))), X);
    }
    // Into the dialog's own fields, then the dialog's own count and preview.
    // The view exported from is only changed when there is no preview view
    // (or at the moment of export).
    function expApply(place, force) {
      const V = NS(), d = exp.dlg, eg = exp.on && quiet(expRange);
      if (!eg) return;
      const P = d.exportParams, t = d.tvm, touch = force || !exp.pv;
      expParallel(d);
      if (touch) expThickness(t, eg.r);
      if (P.isParallel) {
        const iv = expSpacing(eg.r), n = expCount(iv), dir = expDir(eg);
        if (place && touch) expMoveTo(t, eg, dir > 0 ? exp.rng.c0 : exp.rng.c1);
        P.isAllSlices = false;
        quiet(() => d.setChecked(d.checkAllSlices, false));
        P.sliceInterval = iv;
        if (d.editSliceInt) d.editSliceInt.value = quiet(() => V.L10N.convertToLocaleString(iv)) || String(iv);
        P.sliceCount = n;
        if (d.editSliceCount) { d.editSliceCount.disabled = false; d.editSliceCount.value = String(n); }
      }
      quiet(() => d.updateImageCount());
      expBar();
    }

    // Always parallel slices (the viewer's radial option is not offered).
    function expParallel(d) {
      if (d.exportParams && !d.exportParams.isParallel) quiet(() => { d.setRadioSelection(d.radParallel, 'Parallel'); d.onChangePlaneDir(); });
    }
    // The row of controls in the dialog, in place of its own range fields.
    function expBar() {
      const d = exp.dlg;
      if (!d || !d.editSliceCount) return;
      let b = exp.bar;
      if (!b || b.__vtDlg !== d || !b.isConnected) {
        const row = d.editSliceCount.closest('.row_Dialog_IV');
        if (!row || !row.parentNode) return;
        b = document.createElement('div');
        b.className = 'vt-exp-bar';
        b.__vtDlg = d;
        b.innerHTML = `<span class="vt-grp"><span>Distance between slices:</span><input class="vt-dist" inputmode="decimal"><span>mm</span></span>`;
        const host = d.__vtDock && d.__vtDock.a;
        if (host) host.appendChild(b); else row.parentNode.insertBefore(b, row);
        for (const el of [d.editSliceCount, d.checkAllSlices, d.radParallel, d.radVertical, d.editPlaneRot]) {
          const r = el && el.closest && el.closest('.row_Dialog_IV');
          if (r) r.classList.add('vt-exp-hide');
        }
        const th = b.querySelector('.vt-dist');
        const setThick = (v) => {
          if (!(v > 0)) { expBar(); return; }
          exp.dist = Math.round(v * 100) / 100;
          try { localStorage.setItem(EXP_KEY, String(exp.dist)); } catch (e) { /* storage unavailable */ }
          expApply(true);
        };
        const num = (x) => parseFloat(String(x).replace(',', '.'));
        th.addEventListener('change', () => setThick(num(th.value)));
        th.addEventListener('wheel', (e) => { e.preventDefault(); setThick(Math.max(0.5, exp.dist + (e.deltaY < 0 ? 0.5 : -0.5))); }, { passive: false });
        th.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') { e.preventDefault(); th.dispatchEvent(new Event('change')); }
          else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setThick(Math.max(0.5, exp.dist + (e.key === 'ArrowUp' ? 0.5 : -0.5))); }
        });
        exp.bar = b;
      }
      const th = b.querySelector('.vt-dist');
      if (document.activeElement !== th) th.value = String(exp.dist);
    }

    // Liang-Barsky: the part of a line inside the view, or null.
    function expClip(A, B, w, h) {
      let t0 = 0, t1 = 1;
      const dx = B[0] - A[0], dy = B[1] - A[1];
      for (const [p, q] of [[-dx, A[0]], [dx, w - A[0]], [-dy, A[1]], [dy, h - A[1]]]) {
        if (p === 0) { if (q < 0) return null; continue; }
        const r = q / p;
        if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
      }
      return [[A[0] + dx * t0, A[1] + dy * t0], [A[0] + dx * t1, A[1] + dy * t1]];
    }
    const f1 = (x) => Math.round(x * 10) / 10;
    // What is exported: the view exported from, as it was (its centre c,
    // its right and down directions R and D, mm per pixel m, size w x h),
    // centred on c moved by off (the band) and as wide as the blue sides ask.
    // Without a preview that view is changed itself, so it is read once.
    function expRef() {
      const d = exp.dlg, g = d && quiet(() => geom(d.tvm));
      if (g && (!expSnap() || !exp.ref)) {
        const a = toPatient(g.tr, g.w / 2, g.h / 2);
        const R = sub(toPatient(g.tr, g.w / 2 + 100, g.h / 2), a), D = sub(toPatient(g.tr, g.w / 2, g.h / 2 + 100), a);
        const m = Math.hypot(R[0], R[1], R[2]) / 100;
        if (m > 0 && [...a, ...R, ...D].every(Number.isFinite)) exp.ref = { c: a, R: unit(R), D: unit(D), m, w: g.w, h: g.h };
      }
      const r = exp.ref, f = exp.fov;
      if (r && !(f.hR > 0 && f.hD > 0)) { f.hR = r.w / 2 * r.m; f.hD = r.h / 2 * r.m; }
      return r;
    }
    // Each view sets the width it sees (across or down the exported
    // images, in mm either side of the middle); the images are zoomed so
    // that both fit: mm per pixel of the exported view.
    const expMm = () => { const r = exp.ref, f = exp.fov; return Math.max(2 * f.hR / r.w, 2 * f.hD / r.h); };
    const expCentre = (r) => add(r.c, exp.fov.off);
    // The view exported from is changed as the export is shown (no preview
    // view, or it previews itself): its field is read once, not live.
    const expSnap = () => !exp.pv || !exp.dlg || exp.pv.self;
    // A turn with the field read once: the field turns with the plane.
    function expRefTurn() {
      const G = exp.dlg && geom(exp.dlg.tvm), r = exp.ref;
      if (!G || !r || !expSnap()) return;
      const a = toPatient(G.tr, G.w / 2, G.h / 2), R = unit(sub(toPatient(G.tr, G.w / 2 + 100, G.h / 2), a)), D = unit(sub(toPatient(G.tr, G.w / 2, G.h / 2 + 100), a));
      const c = sub(r.c, mul(G.n, dot(G.n, sub(r.c, a)))), o = exp.fov.off;
      if (![...R, ...D, ...c].every(Number.isFinite)) return;
      exp.fov.off = add(mul(R, dot(o, r.R)), mul(D, dot(o, r.D)));
      exp.ref = { ...r, c, R, D };
    }
    // While turning, the blue sides keep their distance in the view turned in.
    function expTurnKeep(dr) {
      const d = exp.dlg, eg = d && geom(d.tvm), gv = geom(dr.t), r = expRef(), f = exp.fov;
      if (!eg || !gv || !r || !(dr.keep > 0)) return;
      const dd = cross(eg.n, gv.n);
      if (Math.hypot(dd[0], dd[1], dd[2]) < 1e-6) return;
      const u = unit(dd), a = Math.abs(dot(u, r.R)), b = Math.abs(dot(u, r.D));
      if (a >= b) f.hR = Math.min(2000, Math.max(10 / a, (dr.keep - b * f.hD) / a));
      else f.hD = Math.min(2000, Math.max(10 / b, (dr.keep - a * f.hR) / b));
    }
    // How far the exported images reach along a line d in their plane,
    // from the view's own centre.
    function expExtent(d) {
      const r = exp.ref;
      if (!r) return null;
      const f = exp.fov, a = Math.abs(dot(d, r.R)), b = Math.abs(dot(d, r.D)), mm = expMm();
      const hx = a * f.hR + b * f.hD, ax = a * r.w / 2 * mm + b * r.h / 2 * mm;
      const o = dot(d, f.off);
      if (!(hx > 0.5)) return null;
      const e = [o - hx, o + hx];
      // (how far the images really reach, where that is further)
      e.act = ax - hx > 1 ? [o - ax, o + ax] : null;
      return e;
    }
    // A view's zoom and pan, set the way the viewer's own tools set them: on
    // the image, then its transformation, then the view is told.
    function expZoomOf(t) {
      const img = quiet(() => t.getTileModel().getImageData());
      const tr = quiet(() => img.getTransformation()) || quiet(() => geom(t).tr);
      if (!tr || typeof tr.getCurrentScaleFactor !== 'function' || typeof tr.applyZoom !== 'function') return null;
      const s = tr.getCurrentScaleFactor();
      return s > 0 ? { t, img, tr, s, type: quiet(() => tr.getZoomType()) } : null;
    }
    const PCzp = (V) => ((V.PropertyChangeType.ZF || 0) | (V.PropertyChangeType.Pan || 0)) || FLAGS(V);
    function expZoomTo(z, s, type) {
      const V = NS(), img = z.img, Z = V.ZoomType;
      const lo = quiet(() => img.getMinPixelZoom()), hi = quiet(() => img.getMaxPixelZoom());
      if (lo > 0) s = Math.max(lo, s);
      if (hi > 0) s = Math.min(hi, s);
      const k = type !== undefined ? type : Z && Z.ZoomToInput !== undefined ? Z.ZoomToInput : z.type;
      if (img) { quiet(() => img.setImageZoom(s)); quiet(() => img.setZoomType(k)); }
      z.tr.applyZoom(k, s);
      const p = img && quiet(() => z.tr.getActiveTranslationFactor());
      if (p) quiet(() => img.setTranslationFactor(p.x, p.y));
    }
    function expViewOf(t) {
      const z = expZoomOf(t);
      if (!z) return null;
      const tf = quiet(() => z.tr.getActiveTranslationFactor());
      return { t, s: z.s, type: z.type, tf: tf && { x: tf.x, y: tf.y } };
    }
    function expViewBack(v) {
      const V = NS(), z = v && expZoomOf(v.t);
      if (!z) return;
      expZoomTo(z, v.s, v.type);
      if (v.tf && typeof z.tr.applyPan === 'function') { z.tr.applyPan(v.tf.x, v.tf.y); if (z.img) quiet(() => z.img.setTranslationFactor(v.tf.x, v.tf.y)); }
      quiet(() => v.t.changedProperty(PCzp(V), true));
    }
    // Zoom and pan view t so that m mm span a pixel and point C is in the
    // middle. The pan is found by trying it (the viewer's pan units are its
    // own), so it holds for any view.
    function expFrame(t, C, m, final) {
      const V = NS(), z = expZoomOf(t), g = geom(t);
      if (!z || !g || !(m > 0)) return false;
      const tr = z.tr, at = () => toPatient(tr, g.w / 2, g.h / 2);
      let changed = false;
      const a0 = at(), b0 = toPatient(tr, g.w / 2 + 100, g.h / 2);
      const m0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]) / 100;
      if (m0 > 0 && Math.abs(m0 / m - 1) > 0.002) { expZoomTo(z, z.s * m0 / m); changed = true; }
      const tf = quiet(() => tr.getActiveTranslationFactor());
      if (tf && typeof tr.applyPan === 'function') {
        const C0 = at(), e = sub(C, C0), ep = sub(e, mul(g.n, dot(e, g.n)));
        if (Math.hypot(ep[0], ep[1], ep[2]) > 0.2) {
          const x0 = tf.x, y0 = tf.y;
          let to = [x0, y0];
          try {
            tr.applyPan(x0 + 10, y0); const J1 = sub(at(), C0);
            tr.applyPan(x0, y0 + 10); const J2 = sub(at(), C0);
            const a11 = dot(J1, J1), a12 = dot(J1, J2), a22 = dot(J2, J2), b1 = dot(J1, ep), b2 = dot(J2, ep), det = a11 * a22 - a12 * a12;
            if (det > 1e-9 * a11 * a22 && det > 0) to = [x0 + 10 * (b1 * a22 - b2 * a12) / det, y0 + 10 * (a11 * b2 - a12 * b1) / det];
          } finally { tr.applyPan(to[0], to[1]); }
          const p = quiet(() => tr.getActiveTranslationFactor());
          if (p && z.img) quiet(() => z.img.setTranslationFactor(p.x, p.y));
          changed = true;
        }
      }
      if (changed || final) quiet(() => t.changedProperty(PCzp(V), !!final));
      return changed;
    }
    // The preview: the fourth view of the 2x2 shows the exported images,
    // one slice at a time (the mouse wheel steps through them), with their
    // thickness and their width. It is put back afterwards.
    function expPvStart(d) {
      const fvm = quiet(() => d.tvm.getParentFrame()), g = fvm && quiet(() => frameGeom(fvm));
      const t = g && g.byObl;
      // (exported from the fourth view itself: it previews itself)
      if (!t || !g.Oblique) return null;
      const r = t.getTileModel().render, G = geom(t);
      if (!G) return null;
      // Its bar sets the exported projection and slab: the last export's
      // choice (or, the first time, what it shows), put back afterwards.
      const pv = { fvm, t, r, four: { ...four }, view: expViewOf(t), n0: G.n, u0: G.u, p0: G.p, last: fourLast.get(fvm), key: '', until: 0, self: t === d.tvm };
      if (exp.proj) Object.assign(four, exp.proj);
      else if (!four.mode) {
        const V = NS(), sr = d.tvm.getTileModel().render, m = PMNAME(V, sr.getProjectionMode()) || 'MPR';
        Object.assign(four, { mode: m, thick: m === 'MPR' ? 0 : sr.getSlabThickness() });
      }
      return pv;
    }
    function expPvEnd(pv) {
      const g = quiet(() => frameGeom(pv.fvm));
      if (four.mode) { exp.proj = { mode: four.mode, thick: four.thick }; try { localStorage.setItem(EXP_PROJ, JSON.stringify(exp.proj)); } catch (e) { /* storage unavailable */ } }
      Object.assign(four, pv.four); saveFour();
      if (g) quiet(() => enabled ? enforceFour(g) : unlinkFour(g));
      if (g && g.byObl === pv.t) {
        // As it was, scrolled away from the plane it shows or not.
        const S = oblOf.get(pv.fvm) || g[sel];
        quiet(() => setFourth(g, pv.fvm, pv.n0, pv.u0, pv.p0, true, pv.p0));
        fourLast.set(pv.fvm, pv.last || { so: dot(S.n, S.p), oo: dot(S.n, pv.p0) });
      }
      if (pv.view) quiet(() => expViewBack(pv.view));
      const lab = quiet(() => pv.t.getTileView().getTileViewportDiv().querySelector(':scope > .vt-exp-pv'));
      if (lab) lab.remove();
    }
    function expPreview() {
      const d = exp.dlg, pv = exp.pv, V = NS(), eg = d && geom(d.tvm), ref = expRef();
      if (!eg || !ref || !exp.rng) return;
      const iv = expSpacing(eg.r), n = expCount(iv), dir = expDir(eg);
      exp.pk = Math.max(0, Math.min(n - 1, exp.pk));
      const B = expCentre(ref);
      if (!pv) { // no preview view: the view exported from shows it
        expKeep(d.tvm, eg.r);
        if (exp.saved && exp.saved.r === eg.r && !exp.saved.z) exp.saved.z = expViewOf(d.tvm);
        const X = add(B, mul(eg.n, dot(eg.n, eg.p) - dot(eg.n, B))), m = expMm();
        const key = [...B, m].map((x) => Math.round(x * 100)).join();
        if (key !== exp.srcKey) { exp.srcKey = key; exp.srcUntil = Date.now() + 1000; }
        if (Date.now() < exp.srcUntil) expFrame(d.tvm, X, m, false);
        return;
      }
      const G = geom(pv.t);
      if (!G) return;
      const start = dir > 0 ? exp.rng.c0 : exp.rng.c1;
      // Scrolled some other way (the viewer's own wheel, drag or keys): the
      // nearest exported slice is shown instead, never one outside the range.
      // (not while anything is dragged or the plane has turned; a small
      // shift while the view settles after a change is taken as ours)
      if (!exp.drag && pv.setN && pv.setP && eg.n.every((x, i) => Math.abs(x - pv.setN[i]) < 1e-4) && Math.abs(dot(G.n, eg.n)) > 0.9999) {
        const moved = dot(sub(G.p, pv.setP), eg.n);
        if (Math.abs(moved) < 0.75 * iv) { if (Date.now() < pv.until) pv.setP = G.p; }
        else {
          const at = dot(eg.n, G.p);
          exp.pk = Math.max(0, Math.min(n - 1, Math.round((at - start) / (dir * iv))));
          pv.key = '';
        }
      }
      const ck = start + dir * exp.pk * iv;
      // (all of the exported field shows, whatever the shape of the view)
      const X = add(B, mul(eg.n, ck - dot(eg.n, B))), m = expMm() * Math.max(ref.w / G.w, ref.h / G.h);
      const key = [...eg.n, ...eg.u].map((x) => Math.round(x * 1e4)).join() + '|' + [...X, m].map((x) => Math.round(x * 100)).join();
      const off = Math.abs(dot(G.n, eg.n)) < 0.9999 || Math.abs(dot(G.n, sub(G.p, X))) > 0.5;
      if (key !== pv.key || (off && Date.now() > pv.until)) {
        pv.key = key; pv.until = Date.now() + 1000;
        pv.r.updateDirectionVectors(asV(eg.n), asV(eg.u), asP(X));
        quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(pv.fvm, pv.r));
        clearAnnotations(pv.t);
        quiet(() => pv.t.changedProperty(V.PropertyChangeType.Rotate, false));
        const G2 = geom(pv.t);
        pv.setN = eg.n; pv.setP = G2 ? G2.p : X;
      }
      // (again for a second: the view may still be settling)
      if (Date.now() < pv.until) expFrame(pv.t, X, m, false);
      let lab = G.div.querySelector(':scope > .vt-exp-pv');
      if (!lab) { lab = document.createElement('div'); lab.className = 'vt-exp-pv'; G.div.appendChild(lab); }
      const txt = `Preview  ·  slice ${exp.pk + 1} of ${n}`;
      if (lab.textContent !== txt) lab.textContent = txt;
    }
    function expDrawTile(t, eg, P) {
      const g = geom(t);
      const put = (html, perMm) => {
        let svg = t.__vtExpSvg;
        if (!html) { if (svg) { svg.remove(); t.__vtExpSvg = null; exp.svgs.delete(t); } return; }
        if (!svg || !svg.isConnected) {
          svg = document.createElementNS(SVGNS2, 'svg');
          svg.setAttribute('class', 'vt-exp-svg');
          g.div.appendChild(svg);
          t.__vtExpSvg = svg; exp.svgs.add(t);
        }
        svg.__vtPerMm = perMm;
        if (svg.__vtHtml !== html) {
          svg.innerHTML = html; svg.__vtHtml = html;
          for (const e of svg.querySelectorAll('[data-rot]')) e.style.cursor = cursorFor('rotate', +e.getAttribute('data-rot'));
        }
      };
      if (!g) return put('');
      const far = (X, d) => [toView(g.tr, add(X, mul(d, 3000))), toView(g.tr, add(X, mul(d, -3000)))];
      if (P.isParallel) {
        const n = eg.n, k = dot(n, g.n);
        if (Math.abs(k) > 0.97) return put('');
        const m = sub(n, mul(g.n, k)), mm = dot(n, m);
        const d = unit(cross(n, g.n));
        const at = (c) => add(g.p, mul(m, (c - dot(n, g.p)) / mm));
        const iv = expSpacing(eg.r), cnt = expCount(iv), dir = expDir(eg);
        const s = dir > 0 ? exp.rng.c0 : exp.rng.c1;
        const step = Math.max(1, Math.ceil(cnt / 300));
        // Each slice as wide as the exported view (blue sides set it).
        const ref = exp.ref, ext = ref && expExtent(d);
        const X = (c) => { const q = at(c); return add(q, mul(d, dot(d, sub(ref.c, q)))); };
        const seg = (c) => { if (!ext) return far(at(c), d); const q = X(c); return [toView(g.tr, add(q, mul(d, ext[0]))), toView(g.tr, add(q, mul(d, ext[1])))]; };
        let lines = '';
        for (let i = 0; i < cnt; i += step) {
          const [A, B] = seg(s + dir * i * iv);
          lines += `M${f1(A[0])} ${f1(A[1])}L${f1(B[0])} ${f1(B[1])}`;
        }
        const [A0, B0] = seg(exp.rng.c0), [A1, B1] = seg(exp.rng.c1);
        // Where the images reach further than asked (the other view's width
        // needs more), a faint dashed line marks their real edge.
        let reach = '';
        if (ext && ext.act) {
          for (const e of ext.act) {
            const P = toView(g.tr, add(X(exp.rng.c0), mul(d, e))), Q = toView(g.tr, add(X(exp.rng.c1), mul(d, e)));
            reach += `<path d="M${f1(P[0])} ${f1(P[1])}L${f1(Q[0])} ${f1(Q[1])}" stroke="${BLUE}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="4 4" fill="none"/>`;
          }
        }
        const p0 = toView(g.tr, at(exp.rng.c0)), p1 = toView(g.tr, at(exp.rng.c0 + 1)), p2 = toView(g.tr, add(at(exp.rng.c0), d));
        const perMm = [p1[0] - p0[0], p1[1] - p0[1]], perD = [p2[0] - p0[0], p2[1] - p0[1]];
        // The slice the preview shows.
        let cur = '';
        if (exp.pv) {
          const ck = s + dir * exp.pk * iv, [A, B] = seg(ck);
          // (with its slab, where it is thicker than a slice)
          const th = quiet(() => exp.pv.r.getProjectionMode() !== NS().ProjectionMode.MPR ? exp.pv.r.getSlabThickness() : 0) || 0;
          if (th > 1) {
            const [A2, B2] = seg(ck - th / 2), [A3, B3] = seg(ck + th / 2);
            cur += `<polygon points="${f1(A2[0])},${f1(A2[1])} ${f1(B2[0])},${f1(B2[1])} ${f1(B3[0])},${f1(B3[1])} ${f1(A3[0])},${f1(A3[1])}" fill="${VIOLET}" fill-opacity="0.16" stroke="none"/>`;
          }
          cur += `<path d="M${f1(A[0])} ${f1(A[1])}L${f1(B[0])} ${f1(B[1])}" stroke="${VIOLET}" stroke-width="2.5" fill="none"/>`;
        }
        const pt = (p) => `${f1(p[0])},${f1(p[1])}`;
        // Each end: near its knob it moves, further out it turns the range
        // (a small tick marks where).
        const knobs = {};
        const end = (A, B, key) => {
          const c = expClip(A, B, g.w, g.h);
          const path = `M${pt(A)}L${pt(B)}`;
          const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L;
          // The turning parts show the same rotate pointer as the plane
          // lines, turned to match the line.
          const rot = (sx) => `data-rot="${Math.round(Math.atan2(uy * sx, ux * sx) * 180 / Math.PI)}"`;
          let s2 = `<path d="${path}" stroke="${ORANGE}" stroke-width="2.5" fill="none"/>`;
          if (!c) s2 += `<path data-exp="r${key}" d="${path}" stroke="transparent" stroke-width="14" fill="none"/>`;
          if (c) {
            const mx = (c[0][0] + c[1][0]) / 2, my = (c[0][1] + c[1][1]) / 2;
            const R2 = Math.max(0, Math.min(TURN, Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) / 2 - 4));
            const P1 = [mx - ux * R2, my - uy * R2], P2 = [mx + ux * R2, my + uy * R2];
            knobs[key] = [mx, my];
            s2 += `<path data-exp="r${key}" d="M${pt(A)}L${pt(P1)}" stroke="transparent" stroke-width="14" fill="none" ${rot(-1)}/>` +
              `<path data-exp="r${key}" d="M${pt(P2)}L${pt(B)}" stroke="transparent" stroke-width="14" fill="none" ${rot(1)}/>`;
            s2 += `<path data-exp="${key}" d="M${pt(P1)}L${pt(P2)}" stroke="transparent" stroke-width="14" fill="none"/>`;
            for (const Q of [P1, P2]) s2 += `<path d="M${pt([Q[0] - uy * 5, Q[1] + ux * 5])}L${pt([Q[0] + uy * 5, Q[1] - ux * 5])}" stroke="${ORANGE}" stroke-width="2" fill="none"/>`;
            s2 += `<circle data-exp="${key}" cx="${f1(mx)}" cy="${f1(my)}" r="6" fill="${ORANGE}" stroke="${C.deep}" stroke-width="1.5"/>`;
          }
          return s2;
        };
        // The sides: drag out or in to show more or less of the view.
        let sides = '';
        if (ext) {
          for (const [A, B, key] of [[A0, A1, 'w0'], [B0, B1, 'w1']]) {
            // Its knob stays inside the view, where it can be caught.
            const m = [Math.min(g.w - 12, Math.max(12, (A[0] + B[0]) / 2)), Math.min(g.h - 12, Math.max(12, (A[1] + B[1]) / 2))];
            sides += `<path d="M${pt(A)}L${pt(B)}" stroke="${BLUE}" stroke-width="2.5" fill="none"/>` +
              `<path data-exp="${key}" d="M${pt(A)}L${pt(B)}" stroke="transparent" stroke-width="14" fill="none"/>` +
              `<circle data-exp="${key}" cx="${f1(m[0])}" cy="${f1(m[1])}" r="6" fill="${BLUE}" stroke="${C.deep}" stroke-width="1.5"/>`;
          }
        }
        put(`<polygon data-exp="band" points="${pt(A0)} ${pt(B0)} ${pt(B1)} ${pt(A1)}" fill="${RED}" fill-opacity="0.08" stroke="none"/>` +
          `<path d="${lines}" stroke="${RED}" stroke-opacity="0.75" stroke-width="1" fill="none"/>` +
          cur + end(A0, B0, 'c0') + end(A1, B1, 'c1') + reach + sides, perMm);
        if (t.__vtExpSvg) { t.__vtExpSvg.__vtKnobs = knobs; t.__vtExpSvg.__vtTile = t; t.__vtExpSvg.__vtW = ext && { d, ext, perD }; }
        return;
      }
      put('');
    }
    function expClear() {
      for (const t of exp.svgs) { if (t.__vtExpSvg) t.__vtExpSvg.remove(); t.__vtExpSvg = null; }
      exp.svgs.clear();
    }
    function expDraw() {
      exp.raf = 0;
      if (!exp.on) return;
      const d = exp.dlg, eg = quiet(expRange);
      if (eg && !exp.exported) { try { expRef(); expPreview(); } catch (e) { console.warn('Viewer tweaks: export preview', e); } }
      if (eg) {
        const seen = new Set();
        const ts = quiet(() => d.tvm.getParentFrame().getTileViewModelArray()) || [];
        for (const t of ts) {
          if (t === d.tvm) continue;
          seen.add(t);
          try { expDrawTile(t, eg, d.exportParams); } catch (e) { console.warn('Viewer tweaks: export range', e); }
        }
        for (const t of [...exp.svgs]) if (!seen.has(t)) { if (t.__vtExpSvg) t.__vtExpSvg.remove(); t.__vtExpSvg = null; exp.svgs.delete(t); }
      }
      exp.raf = requestAnimationFrame(expDraw);
    }
    // The view put back once any export in progress has read it.
    // After an export: once the viewer has read the view (its flag clear
    // twice in a row, from a second after closing). The slice shown, its
    // zoom and its pan are put back too (unless the range was turned).
    function expRestore() {
      const s = exp.saved, exported = exp.exported, turned = exp.turned;
      exp.saved = null; exp.exported = false; exp.turned = false;
      if (!s) return;
      clearInterval(exp.restoreT);
      exp.pending = s;
      const start = Date.now();
      let clear = 0;
      const go = () => {
        const V = NS();
        if (!V || exp.pending !== s) { clearInterval(exp.restoreT); return; }
        if (exported && Date.now() - start < 60000) {
          if (Date.now() - start < 1000) return;
          clear = quiet(() => V.ActionExport.isExpPrepInProgress) ? 0 : clear + 1;
          if (clear < 2) return;
        }
        clearInterval(exp.restoreT);
        exp.pending = null;
        quiet(() => { setProj(V, s.r, s.pm, s.th); s.t.changedProperty(FLAGS(V), false); });
        if (!turned && s.slab !== undefined) {
          quiet(() => expScroll(s.t, s.r, s.slab, null));
          if (s.o && s.op) s.o.p = s.op;
        }
        if (s.z) quiet(() => expViewBack(s.z));
      };
      exp.restoreT = setInterval(go, 250);
      go();
    }
    // Cmd+S opens on Save to PACS of a 3D reformat, where the viewer offers
    // it (any other type is still one pick away).
    function expDefault(d) {
      const V = NS(), P = d.exportParams, T = V.ExportType, S = V.ExportScope;
      if (!P || !T || !S || T.Save === undefined || S.ThreeD === undefined) return;
      const list = quiet(() => d.fileTypeDropDown.selectItemList) || [];
      if (!list.some((o) => o && String(o.value) === String(T.Save))) return;
      if (P.expType === T.Save && P.scope === S.ThreeD) return;
      P.expType = T.Save;
      P.scope = S.ThreeD;
      d.updateView(P);
    }
    // The one place the range is switched on or off.
    function expAfterPrep(cb) {
      const start = Date.now();
      let clear = 0;
      const T = setInterval(() => {
        const V = NS();
        if (Date.now() - start < 1000) return;
        clear = quiet(() => V.ActionExport.isExpPrepInProgress) ? 0 : clear + 1;
        if (clear < 3 && Date.now() - start < 60000) return;
        clearInterval(T);
        cb();
      }, 250);
    }
    function expSync() {
      const on = expActive();
      if (on === exp.on) return on;
      exp.on = on;
      document.documentElement.classList.toggle('vt-exp-on', on);
      if (on) {
        exp.sess = (exp.sess || 0) + 1;
        exp.fileName = null;
        const dk0 = exp.dlg && exp.dlg.__vtDock;
        if (dk0 && dk0.fi) { dk0.fi.value = ''; dk0.fi.__vtTyped = false; }
        // Reopened while the last export's preview was still held: put it
        // back now, so it isn't taken as the view to return to.
        if (exp.heldPv) { const h = exp.heldPv; exp.heldPv = null; exp.pvHold = null; quiet(() => expPvEnd(h)); }
        exp.rng = null; exp.ref = null; exp.srcKey = ''; exp.exportTry = 0; exp.fov = { hR: 0, hD: 0, off: [0, 0, 0] }; exp.pk = 0;
        // Opened again before the last export's view was put back: its zoom
        // and pan first, so the new range starts from the view as it was.
        if (exp.pending && exp.pending.z) quiet(() => expViewBack(exp.pending.z));
        exp.pv = quiet(() => expPvStart(exp.dlg)) || null;
        expApply(false);
      } else {
        exp.drag = null; document.documentElement.classList.remove('vt-exp-drag'); expClear();
        if (!exp.exported && exp.exportTry) exp.exported = true;
        exp.exportTry = 0;
        const pv = exp.pv, self = pv && pv.self, wait = self && exp.exported;
        exp.pv = null;
        expRestore();
        // Exported from the view that previewed: put back only once the
        // viewer has read it (and after the slice is put back).
        if (pv) {
          if (!wait) quiet(() => expPvEnd(pv));
          else {
            exp.pvHold = pv.t; exp.heldPv = pv;
            expAfterPrep(() => { if (exp.heldPv !== pv) return; exp.heldPv = null; exp.pvHold = null; quiet(() => expPvEnd(pv)); });
          }
        }
      }
      return on;
    }
    const cleanName = (s) => {
      let n = String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f\u007f-\u009f‎‏‪-‮⁦-⁩]+/g, '_').replace(/\s+/g, ' ').slice(0, 120).trim();
      n = n.replace(/^[. ]+/, '').replace(/[. ]+$/, '');
      if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n)) n = '_' + n;
      return n;
    };
    // The viewer names every download the same; an MPR export gets the
    // file name from the panel (only within 2 minutes of pressing Export).
    function patchFileName(V) {
      const X = V.Exporter;
      if (!X || X.__vtFN || typeof X.getFileName !== 'function') return;
      X.__vtFN = true;
      const g = X.getFileName;
      X.getFileName = function () {
        const out = g.apply(this, arguments), f = exp.fileName, T = V.ExportType || {}, t = arguments[1];
        if (!enabled || !f || Date.now() - f.t > 120000 || typeof out !== 'string') return out;
        // (only for the type pressed; several images come as one zip)
        if (t !== f.type && !(t === T.ZIP && (f.type === T.PNG || f.type === T.JPEG))) return out;
        const i = out.lastIndexOf('.');
        return f.n + (i > 0 ? out.slice(i) : '');
      };
    }
    // Downloads carry no image text. The viewer writes each image's corner
    // text into the export's annotation layer, and with the text overlays
    // off only hides it: some lines (page and image numbers, before 0.42.0
    // the name) still came out. A download with the overlays off skips that
    // step. Where the server draws the text instead, the request asks for it
    // whatever the dialog says, so that is switched off too. Not Save to
    // PACS or a direct print. (With the script on, downloads always have the
    // overlays off, so settings without the flag count as off.)
    const noTextDownload = (V, ep) => {
      if (!enabled || !ep || ep.showTextOverlays === true || ep.isPrint) return false;
      const T = V.ExportType || {};
      return [T.JPEG, T.PNG, T.PDF, T.MPEG, T.AVI].includes(ep.expType);
    };
    function patchLayerText(V) {
      const P = V.GSPSExporter && V.GSPSExporter.prototype;
      if (!P || Object.prototype.hasOwnProperty.call(P, '__vtTxtLayer') || typeof P.createTextoverlayGsps !== 'function') return;
      P.__vtTxtLayer = true;
      const c = P.createTextoverlayGsps;
      P.createTextoverlayGsps = function (tvm, vt, ep) {
        if (noTextDownload(V, ep)) return;
        return c.apply(this, arguments);
      };
    }
    function patchImageText(V) {
      const P = V.ImageExporter && V.ImageExporter.prototype;
      if (!P || Object.prototype.hasOwnProperty.call(P, '__vtTxtImg') || typeof P.buildImageJson !== 'function') return;
      P.__vtTxtImg = true;
      const b = P.buildImageJson;
      P.buildImageJson = function (img, tvm, vt, ep) {
        const out = b.apply(this, arguments);
        if (!noTextDownload(V, ep)) return out;
        for (const r of [out, out && out.fusionOverlay]) {
          const f = r && r.filtering;
          if (!f || typeof f !== 'object') continue;
          quiet(() => { f.textoverlays = false; delete f.page; delete f.pageSize; });
        }
        return out;
      };
    }
    function patchExport(V) {
      const P = V.ExportDlg && V.ExportDlg.prototype;
      if (!P || P.__vtExp) return;
      P.__vtExp = true;
      const show = P.show;
      P.show = function () {
        exp.dlg = this; exp.rng = null;
        // (a dialog opened again starts with the shown series' name)
        const dk0 = this.__vtDock;
        if (dk0 && dk0.fi) { dk0.fi.value = ''; dk0.fi.__vtTyped = false; }
        if (enabled) {
          try { expDefault(this); } catch (e) { console.warn('Viewer tweaks: export type', e); }
          document.documentElement.classList.add('vt-exp-opening');
          clearTimeout(exp.openT);
          exp.openT = setTimeout(() => document.documentElement.classList.remove('vt-exp-opening'), 1500);
        }
        const out = show.apply(this, arguments);
        if (enabled) { try { expTick(); } catch (e) { /* the next tick */ } }
        return out;
      };
      // What the viewer reads from the dialog as it exports or prints: no
      // text on the images (see expForce).
      const u = P.updateExportParamWithUI;
      if (typeof u === 'function') {
        P.updateExportParamWithUI = function () {
          // (header and footer are read only from the saved defaults: put
          // the user's own back before each read, or a second read would
          // take the forced ones as theirs)
          const e = this.exportParams, own = this.__vtOwn;
          if (e && own) { e.header = own.header; e.footer = own.footer; }
          if (!enabled) this.__vtOwn = null;
          const out = u.apply(this, arguments);
          if (enabled && e) { this.__vtOwn = { anonymize: e.anonymize, header: e.header, footer: e.footer }; quiet(() => expForce(this, true)); }
          return out;
        };
      }
      // The saved defaults keep the user's own anonymise, header and footer
      // (so Save to PACS, and the viewer with the script off, never take
      // the forced ones).
      const sp = P.saveParamsToPresets;
      if (typeof sp === 'function') {
        P.saveParamsToPresets = function () {
          const e = this.exportParams, own = this.__vtOwn;
          if (!e || !own) return sp.apply(this, arguments);
          const keep = { anonymize: e.anonymize, header: e.header, footer: e.footer };
          Object.assign(e, own);
          try { return sp.apply(this, arguments); } finally { Object.assign(e, keep); }
        };
      }
      // Printing names no download: a name set by an earlier Export press
      // is dropped.
      const pr = P.onBtnPrint;
      if (typeof pr === 'function') P.onBtnPrint = function () { exp.fileName = null; this.__vtPressed = Date.now(); return pr.apply(this, arguments); };
      const f = P.onBtnExport;
      if (typeof f === 'function') {
        P.onBtnExport = function () {
          if (enabled) { this.__vtPressed = Date.now(); quiet(() => expNoText(this)); }
          const mine = this === exp.dlg && expSync();
          // The name the download is saved under (any type other than
          // Save to PACS); every press sets it or clears it.
          exp.fileName = null;
          const dk = this.__vtDock;
          if (enabled && dk && dk.fn && !dk.fn.hidden) { const n = cleanName(dk.fi.value); if (n) exp.fileName = { n, t: Date.now(), type: this.exportParams && this.exportParams.expType }; }
          let back = null;
          if (mine) {
            try {
              expApply(true, true);
              // The view exported from, framed as the blue sides show.
              const eg = geom(this.tvm), ref = expRef();
              if (eg && ref && exp.saved && exp.saved.r === eg.r) {
                if (!exp.saved.z) exp.saved.z = (exp.pv && exp.pv.t === this.tvm && exp.pv.view) || expViewOf(this.tvm);
                back = exp.saved.z;
                const B = expCentre(ref);
                expFrame(this.tvm, add(B, mul(eg.n, dot(eg.n, eg.p) - dot(eg.n, B))), expMm(), true);
              }
            } catch (e) { console.warn('Viewer tweaks: export range', e); }
          }
          const out = f.apply(this, arguments);
          // Exported only if the viewer took it (it closes the dialog).
          const m = this.modalDiv, open = !!(m && m.isConnected && m.style.display !== 'none');
          // (refused, the dialog still open: no download to name)
          if (!mine && open) exp.fileName = null;
          if (mine && !open) exp.exported = true;
          // (or it closes a moment later: still taken as exported; if it
          // stays open the export was refused, so the view goes back)
          else if (mine) {
            const sess = exp.sess, t0 = exp.exportTry = Date.now();
            const T = setInterval(() => {
              if (!exp.on || exp.sess !== sess) { clearInterval(T); return; }
              // (still preparing: wait; open after a second and not
              // preparing: refused)
              const V = NS(), prep = quiet(() => V && V.ActionExport.isExpPrepInProgress);
              if (prep && Date.now() - t0 < 60000) return;
              if (Date.now() - t0 < 1000) return;
              clearInterval(T);
              exp.exportTry = 0;
              exp.fileName = null;
              if (back && exp.pv) quiet(() => expViewBack(back));
            }, 250);
          }
          return out;
        };
      }
    }
    function expTick() {
      const V = NS();
      if (!V) return;
      try { patchExport(V); } catch (e) { /* not loaded yet */ }
      try { patchFileName(V); } catch (e) { /* not loaded yet */ }
      try { patchImageText(V); } catch (e) { /* not loaded yet */ }
      try { patchLayerText(V); } catch (e) { /* not loaded yet */ }
      if (!enabled) dockOff();
      const on = expSync();
      // A 2x2 not ready as the dialog opened: the preview starts once it is
      // (the view exported from is put back as it was first).
      if (on && !exp.pv && !exp.drag && !exp.exported) {
        const pv = quiet(() => expPvStart(exp.dlg));
        if (pv) {
          if (exp.saved && exp.saved.z) { quiet(() => expViewBack(exp.saved.z)); if (pv.self) pv.view = exp.saved.z; exp.saved.z = null; }
          // (its slice as it was before the dialog, not as scrolled since)
          if (pv.self && exp.saved && exp.saved.t === pv.t && exp.saved.op) pv.p0 = exp.saved.op;
          exp.ref = null; exp.srcKey = ''; exp.pv = pv;
        }
      }
      if (on) { expBar(); if (!exp.raf) exp.raf = requestAnimationFrame(expDraw); }
      const open = dockOpen(exp.dlg);
      document.documentElement.classList.toggle('vt-dock-on', open);
      if (open) {
        try { dockBuild(exp.dlg); if (enabled) dockFill(exp.dlg); } catch (e) { console.warn('Viewer tweaks: export panel', e); }
        if (!exp.dockRaf) exp.dockRaf = requestAnimationFrame(dockPlace);
      }
    }
    setInterval(expTick, 200);

    // ---- The export dialog as a docked panel --------------------------------
    // A slim panel along the bottom of the lower-left view (outside a 2x2,
    // the view it was opened on), not movable. First row: the export type,
    // the 3D range controls and the count; second row: the series
    // description and the buttons. Any other options of the chosen type sit
    // between them in a row; ones that can't be used are left out. The
    // preview fills that view above the panel.
    function dockOpen(d) {
      const m = d && d.modalDiv;
      return !!(m && (enabled || d.__vtDock) && m && m.isConnected && m.style.display !== 'none' && d.dlgDiv);
    }
    function dockRect(d) {
      const ts = quiet(() => d.tvm.getParentFrame().getTileViewModelArray()) || [];
      let br = null;
      if (ts.length === 4 && quiet(() => ts[0].isQuadrantView())) {
        for (const t of ts) {
          const div = quiet(() => t.getTileView().getTileViewportDiv()), r = div && div.getBoundingClientRect();
          if (!r || !r.width) continue;
          if (!br || r.bottom > br.bottom + 2 || (Math.abs(r.bottom - br.bottom) <= 2 && r.left < br.left)) br = r;
        }
      }
      if (!br) { const div = quiet(() => d.tvm.getTileView().getTileViewportDiv()); br = div && div.getBoundingClientRect(); }
      return br && br.width ? br : null;
    }
    // Closed as by the viewer's Cancel.
    const dockShown = (d) => { const m = d && d.modalDiv; return !!(m && m.isConnected && m.style.display !== 'none'); };
    function dockClose(d) {
      if (d.btnCancel) quiet(() => d.btnCancel.click());
      if (dockShown(d)) quiet(() => d.close());
    }
    // Switched off with the dialog open as the script's panel: it closes
    // (the viewer makes a new dialog each time, so the next one is its
    // own). Not while an export or print just pressed is being taken: the viewer
    // closes it then, and a refused one is closed here a moment later.
    function dockOff() {
      const d = exp.dlg;
      if (!d || !d.__vtDock || !dockShown(d) || (d.__vtShut || 0) >= 3) return;
      const ago = Date.now() - (d.__vtPressed || 0), V = NS();
      if (ago < 1000 || (ago < 60000 && quiet(() => V.ActionExport.isExpPrepInProgress))) return;
      d.__vtShut = (d.__vtShut || 0) + 1;
      dockClose(d);
    }
    const dockKey = (d) => { const r = dockRect(d); return r ? [r.left, r.top, r.width, r.height].map(Math.round).join() : ''; };
    function dockBuild(d) {
      if (d.__vtDock) return d.__vtDock;
      const box = d.dlgDiv;
      const h = document.createElement('div'), a = document.createElement('div'), b = document.createElement('div');
      h.className = 'vt-dock-h'; a.className = 'vt-dock-a'; b.className = 'vt-dock-b';
      // What is exported, and Close (in place of Cancel).
      h.innerHTML = '<span class="vt-sum"><b>Reformats:</b><span class="vt-sum-t"></span></span><button type="button" class="vt-x" title="Close">✕</button>';
      h.querySelector('.vt-x').addEventListener('click', () => dockClose(d));
      const dd = box.querySelector('#exportOptions_DD_IV');
      const ddCell = dd && (dd.closest('.cell_Dialog_IV') || dd);
      const lab = document.createElement('span');
      lab.className = 'vt-lab'; lab.textContent = 'Destination:';
      a.appendChild(lab);
      if (ddCell) a.appendChild(ddCell);
      // The range (all, current, 3D) as one row of buttons by the type.
      const sc = document.createElement('span');
      sc.className = 'vt-scope';
      sc.hidden = true;
      sc.addEventListener('click', (e) => {
        const k = e.target.closest('button');
        if (!k || k.classList.contains('on')) return;
        quiet(() => { d.setRadioSelection(d.radScope, k.dataset.s); d.onChangeExportScope(); });
        dockTidy(d);
      });
      a.appendChild(sc);
      for (const body of box.querySelectorAll(':scope > div:not([class])')) body.classList.add('vt-body');
      if (d.labelImgCount && box.contains(d.labelImgCount)) { d.labelImgCount.classList.add('vt-dock-count'); a.appendChild(d.labelImgCount); }
      const sd = box.querySelector('.Export_SD_Input_IV'), sdRow = sd && sd.closest('.row_Dialog_IV');
      if (sdRow) { sdRow.classList.add('vt-dock-sd'); b.appendChild(sdRow); }
      // The other types: the name the export is saved under.
      const fn = document.createElement('div');
      fn.className = 'vt-dock-fn'; fn.hidden = true;
      fn.innerHTML = '<span class="vt-lab">File name:</span><input type="text" class="vt-fname" spellcheck="false" maxlength="120">';
      const fi = fn.querySelector('input');
      fi.addEventListener('input', (e) => { if (e.isTrusted) fi.__vtTyped = true; });
      fi.addEventListener('keydown', (e) => e.stopPropagation());
      b.appendChild(fn);
      const btns = box.querySelector('.Export_Button_Div_IV');
      if (btns) b.appendChild(btns);
      box.insertBefore(a, box.firstChild);
      box.insertBefore(h, a);
      const foot = box.querySelector('.footer_Dialog_IV');
      box.insertBefore(b, foot ? foot.nextSibling : null);
      box.classList.add('vt-dock');
      d.__vtDock = { h, a, b, sc, fn, fi };
      if (exp.bar && exp.bar.__vtDlg === d) a.appendChild(exp.bar);
      dockTidy(d);
      return d.__vtDock;
    }
    // Save to PACS of a 3D reformat: the series description starts as the
    // shown series' own, followed by "reformat" (once per dialog; it can be
    // changed). Read from the viewer's own series data, only to fill this
    // field.
    function dockFill(d) {
      const V = NS(), sd = d.editSD || d.dlgDiv.querySelector('.Export_SD_Input_IV');
      const P = d.exportParams;
      if (!sd || sd.__vtFilled) return;
      if (!sd.__vtWatch) { sd.__vtWatch = true; sd.addEventListener('input', (e) => { if (e.isTrusted) sd.__vtFilled = true; }); }
      if (!P || !V.ExportScope || P.scope !== V.ExportScope.ThreeD) return;
      if (V.ExportType && V.ExportType.Save !== undefined && P.expType !== V.ExportType.Save) return;
      if (!sd.getBoundingClientRect().width) return;
      const desc = seriesDescOf(d);
      sd.__vtFilled = true;
      if (!desc) return;
      sd.value = desc + ' reformat';
      P.seriesDesc = sd.value;
      for (const t of ['input', 'change']) sd.dispatchEvent(new Event(t, { bubbles: true }));
    }
    // The shown series' own description (only to fill these fields).
    function seriesDescOf(d) {
      const tm = quiet(() => d.tvm.getTileModel());
      const desc = [
        () => tm.getImageData().imgInfo.series.description,
        () => tm.getImageData().seriesData.getSeriesDescription(),
        () => tm.getImageData().seriesData.description,
        () => d.tvm.getParentFrame().getFrameModel().getSeriesData().getSeriesDescription(),
        () => d.tvm.getParentFrame().getFrameModel().getSeriesData().description
      ].map(quiet).find((x) => typeof x === 'string' && x.trim());
      return desc ? desc.trim() : '';
    }
    // Each frame: which of the type's own options show (ones that can be
    // used, and not the 3D range fields the bar stands in for), the range
    // buttons, and no preview.
    const SCOPES = [['All', 'All'], ['Current', 'Current'], ['ThreeD', '3D']];
    function dockTidy(d) {
      const box = d.dlgDiv, V = NS(), dk = d.__vtDock;
      if (!dk) return;
      const live = (e) => e.style.display !== 'none' && getComputedStyle(e).display !== 'none';
      for (const body of box.querySelectorAll(':scope > .vt-body')) {
        let any = false;
        for (const r of body.querySelectorAll('.row_Dialog_IV')) {
          // (an MPR export offers no more than Save to PACS does)
          const use = !exp.on && !(enabled && r.classList.contains('vt-notext')) && !(r.querySelector('#radScope') && dk.sc && dk.sc.children.length) && r.style.display !== 'none' &&
            [...r.querySelectorAll('.cell_Dialog_IV')].some((c) => c.style.display !== 'none' &&
              [...c.querySelectorAll('input, button, select')].some((x) => !x.disabled && !x.closest('.disable') && x.style.display !== 'none'));
          r.classList.toggle('vt-row-off', !use);
          if (use && live(r.parentElement)) any = true;
        }
        body.classList.toggle('vt-empty', !any);
      }
      const P = d.exportParams, S = V && V.ExportScope, T = V && V.ExportType;
      if (dk.sc && S && P) {
        const opts = SCOPES.map(([k, label]) => [S[k], label]).filter(([v]) => {
          const i = v !== undefined && box.querySelector('#radScope_' + v);
          return i && !i.disabled && !i.closest('.disable');
        });
        const show = opts.length > 1 && !(T && P.expType === T.Save) && !exp.on;
        if (exp.on && S.ThreeD !== undefined && P.scope !== S.ThreeD && opts.some(([v]) => v === S.ThreeD)) quiet(() => { d.setRadioSelection(d.radScope, String(S.ThreeD)); d.onChangeExportScope(); });
        const key = show ? opts.map((o) => o.join(':')).join() : '';
        if (dk.sc.__vtKey !== key) {
          dk.sc.__vtKey = key;
          dk.sc.innerHTML = opts.map(([v, label]) => `<button type="button" data-s="${v}">${label}</button>`).join('');
        }
        dk.sc.hidden = !show;
        for (const k of dk.sc.children) k.classList.toggle('on', String(P.scope) === k.dataset.s);
      }
      if (enabled) expNoText(d);
      // File name, for the types that download: as the series description
      // (until typed in), followed by "reformat" for an MPR export.
      if (dk.fn) {
        const want = !!(T && T.Save !== undefined && P && P.expType !== T.Save);
        dk.fn.hidden = !want;
        const sdRow = dk.b.querySelector('.vt-dock-sd');
        if (sdRow) sdRow.classList.toggle('vt-sd-off', want);
        if (want && !dk.fi.__vtTyped && document.activeElement !== dk.fi) {
          const sd = d.editSD, typed = exp.on && sd && sd.value.trim(), own = typed || seriesDescOf(d), v = typed ? own : own ? own + (exp.on ? ' reformat' : '') : '';
          if (v && dk.fi.value !== v) dk.fi.value = v;
        }
      }
      if (exp.on && P) { if (d.checkMask && quiet(() => d.getChecked(d.checkMask))) quiet(() => d.setChecked(d.checkMask, false)); P.showMasks = false; }
      if (d.btnCancel) d.btnCancel.classList.toggle('vt-gone', enabled);
      // The summary: projection, slab and how many images.
      const sum = dk.h && dk.h.querySelector('.vt-sum-t');
      if (sum && exp.on) {
        const eg = quiet(() => geom(d.tvm)), r = exp.pv ? exp.pv.r : eg && eg.r, PM = V.ProjectionMode;
        let txt = '';
        if (r && eg && exp.rng) {
          const pm = r.getProjectionMode(), name = LABEL[PMNAME(V, pm)] || (PM.VRT !== undefined && pm === PM.VRT ? 'VRT' : '');
          const parts = [name];
          if (pm !== PM.MPR && pm !== PM.VRT) parts.push('Thickness: ' + fmtMM(r.getSlabThickness()));
          parts.push('Number of slices: ' + expCount(expSpacing(eg.r)));
          txt = parts.filter(Boolean).join('   -   ');
        }
        if (sum.textContent !== txt) sum.textContent = txt;
      }
      expLabel(d, enabled && T && P && P.expType === T.Save ? 'Save to PACS' : null);
      // No preview: the views show what is exported. PDF keeps its Print.
      if (d.btnPreview) d.btnPreview.classList.toggle('vt-gone', enabled);
      const pv = d.previewPane;
      if (enabled && pv && quiet(() => pv.isVisible())) quiet(() => pv.close());
    }
    // No text on exported images: no text overlays (patient details) and no
    // annotations, and the options are not offered.
    const NOTEXT = ['checkOverlay', 'checkAnomize', 'checkAnnotation', 'editHeader', 'editFooter'];
    function expNoText(d) {
      for (const k of NOTEXT) {
        const c = d[k];
        if (!c) continue;
        const r = c.closest && c.closest('.row_Dialog_IV');
        if (r) r.classList.add('vt-row-off', 'vt-notext');
        if ((k === 'checkOverlay' || k === 'checkAnnotation') && quiet(() => d.getChecked(c))) quiet(() => d.setChecked(c, false));
      }
      expForce(d, false);
    }
    // What is exported: no text overlays and no annotations. Downloads
    // (pictures, PDF, video) are also anonymised, as the patient's name is
    // drawn even with the text overlays off, and get no PDF or video header
    // or footer. Never Save to PACS or a direct (film or paper) print:
    // anonymising it would strip the
    // patient from the saved series (it keeps the user's own setting).
    // Those three only as the viewer reads the dialog to export (full):
    // set earlier, the dialog would show them as the user's own.
    function expForce(d, full) {
      const P = d.exportParams, T = NS().ExportType;
      if (!P) return;
      P.showTextOverlays = false; P.showAnnotations = false;
      if (full && T && T.Save !== undefined && P.expType !== T.Save && (T.DirectPrint === undefined || P.expType !== T.DirectPrint)) { P.anonymize = true; P.header = ''; P.footer = ''; }
    }
    // The export button's caption (its first piece of text), or back to the
    // viewer's own.
    function expLabel(d, want) {
      const b = d.btnExport;
      if (!b) return;
      const w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
      let n = w.nextNode();
      while (n && !n.nodeValue.trim()) n = w.nextNode();
      if (!n) return;
      if (want) { if (b.__vtOwn === undefined) b.__vtOwn = n.nodeValue; if (n.nodeValue !== want) n.nodeValue = want; }
      else if (b.__vtOwn !== undefined) { if (n.nodeValue === 'Save to PACS') n.nodeValue = b.__vtOwn; b.__vtOwn = undefined; }
    }
    function dockPlace() {
      exp.dockRaf = 0;
      const d = exp.dlg;
      if (!dockOpen(d) || !d.__vtDock) return;
      const R0 = dockRect(d), box = d.dlgDiv;
      if (R0) {
        const w = Math.round(Math.min(R0.width - 20, 820)), h = box.offsetHeight;
        const L = Math.round(R0.left + (R0.width - w) / 2) + 'px', T = Math.round(R0.bottom - 10 - h) + 'px';
        if (box.style.left !== L) box.style.setProperty('left', L, 'important');
        if (box.style.top !== T) box.style.setProperty('top', T, 'important');
        if (box.style.width !== w + 'px') box.style.setProperty('width', w + 'px', 'important');
      }
      try { dockTidy(d); } catch (e) { /* next frame */ }
      // Placed: it can be seen (it was hidden as it opened).
      if (document.documentElement.classList.contains('vt-exp-opening')) { clearTimeout(exp.openT); document.documentElement.classList.remove('vt-exp-opening'); }
      exp.dockRaf = requestAnimationFrame(dockPlace);
    }
    // Dragging an end or the band. Pointer events, so the viewer (which
    // listens for mouse presses) never sees the press.
    window.addEventListener('pointerdown', (e) => {
      const h = exp.on && e.button === 0 && e.target && e.target.closest && e.target.closest('.vt-exp-svg [data-exp]');
      if (!h || !exp.rng) return;
      const svg = h.closest('.vt-exp-svg'), o = svg && svg.__vtPerMm;
      if (!o || !(o[0] * o[0] + o[1] * o[1] > 1e-9)) return;
      const what = h.getAttribute('data-exp');
      if (what === 'rc0' || what === 'rc1') { if (expTurnStart(e, svg)) swallow(e); return; }
      if (what === 'w0' || what === 'w1') {
        const W = svg.__vtW, ref = exp.ref;
        if (!W || !ref || !svg.__vtTile) return;
        swallow(e);
        const B = expCentre(ref), o = dot(W.d, exp.fov.off);
        exp.drag = { what: 'width', t: svg.__vtTile, d: W.d, B, half: Math.abs(W.ext[what === 'w0' ? 0 : 1] - o) };
        document.documentElement.classList.add('vt-exp-drag');
        return;
      }
      swallow(e);
      const W = svg.__vtW;
      exp.drag = { what, x: e.clientX, y: e.clientY, c0: exp.rng.c0, c1: exp.rng.c1, o, W: W && W.perD && { d: W.d, q: W.perD, off: exp.fov.off.slice() } };
      document.documentElement.classList.add('vt-exp-drag');
    }, true);
    // Turning the range: about this view's axis, through the middle of the
    // range here. In the 2x2 the exported plane turns with the plane
    // perpendicular to it (as when its line is turned), so the three stay
    // square; the fourth view's own plane, or a view on its own, turns alone.
    function expTurnStart(e, svg) {
      const d = exp.dlg, t = svg.__vtTile, gv = t && geom(t), k = svg.__vtKnobs || {};
      const eg = d && geom(d.tvm);
      if (!gv || !eg || !(k.c0 || k.c1)) return false;
      // The range's middle in this view: from a knob, along the range.
      const key = k.c0 ? 'c0' : 'c1', o = svg.__vtPerMm, sh = (exp.rng.c0 + exp.rng.c1) / 2 - exp.rng[key];
      if (!o) return false;
      const rc = gv.div.getBoundingClientRect();
      const P0 = toPatient(gv.tr, k[key][0] + o[0] * sh, k[key][1] + o[1] * sh);
      const M0 = toPatient(gv.tr, e.clientX - rc.left, e.clientY - rc.top);
      const fvm = quiet(() => d.tvm.getParentFrame());
      const fg = fvm && frameGeom(fvm);
      const view = fg && NAMES.find((n) => fg[n].t === t), mine = fg && NAMES.find((n) => fg[n].t === d.tvm);
      const start = {};
      let mode;
      if (fg && view && mine) { mode = 'three'; for (const n of NAMES) if (n !== view) start[n] = { n: fg[n].n, u: fg[n].u, p: fg[n].p }; }
      else if (fg && fg.byObl === d.tvm) { mode = 'fourth'; start.x = { ...(oblOf.get(fvm) || { n: eg.n, u: eg.u, p: eg.p }) }; }
      else { mode = 'alone'; start.x = { n: eg.n, u: eg.u, p: eg.p }; }
      exp.turned = true;
      const W = svg.__vtW;
      exp.drag = { what: 'turn', mode, t, fvm, view, start, P0, M0, axis: gv.n, half: (exp.rng.c1 - exp.rng.c0) / 2, en: eg.n, keep: W && W.ext ? (W.ext[1] - W.ext[0]) / 2 : 0 };
      document.documentElement.classList.add('vt-exp-drag');
      return true;
    }
    function expTurn(e, final) {
      const dr = exp.drag, V = NS(), d = exp.dlg;
      const gv = geom(dr.t);
      if (!gv || !d) return;
      const rc = gv.div.getBoundingClientRect();
      const M = toPatient(gv.tr, e.clientX - rc.left, e.clientY - rc.top), A = dr.axis, P0 = dr.P0;
      const flat = (x) => sub(x, mul(A, dot(x, A)));
      const v0 = flat(sub(dr.M0, P0)), v1 = flat(sub(M, P0));
      const th = Math.atan2(dot(A, cross(v0, v1)), dot(v0, v1));
      if (!Number.isFinite(th)) return;
      const turn = (s) => {
        const n1 = unit(rot(s.n, A, th)), u1 = rot(s.u, A, th);
        // The view keeps its centre, dropped onto the turned plane.
        const p1 = add(P0, rot(sub(s.p, P0), A, th));
        return { n: n1, u: u1, p: sub(s.p, mul(n1, dot(sub(s.p, p1), n1))) };
      };
      if (dr.mode === 'three') {
        const tv = frameGeom(dr.fvm);
        if (!tv) return;
        for (const n of Object.keys(dr.start)) {
          const q = turn(dr.start[n]);
          tv[n].r.updateDirectionVectors(asV(q.n), asV(q.u), asP(q.p));
          clearAnnotations(tv[n].t);
        }
        const g2 = frameGeom(dr.fvm);
        if (g2) {
          const C = centreOf(g2);
          setCrosshair(g2, C);
          if (dr.start[sel] && !oblOf.get(dr.fvm)) quiet(() => setFourth(g2, dr.fvm, g2[sel].n, g2[sel].u, C, false));
        }
        quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(dr.fvm));
        quiet(() => dr.fvm.changedProperty(V.PropertyChangeType.Rotate, !!final));
      } else {
        const s = dr.start.x, n1 = unit(rot(s.n, A, th)), u1 = rot(s.u, A, th), p1 = add(P0, rot(sub(s.p, P0), A, th));
        if (dr.mode === 'fourth') {
          oblOf.set(dr.fvm, { n: n1, u: u1, p: p1 });
          const g = frameGeom(dr.fvm);
          if (g) quiet(() => setFourth(g, dr.fvm, n1, u1, p1, false, p1));
        } else {
          quiet(() => d.tvm.getTileModel().render.updateDirectionVectors(asV(n1), asV(u1), asP(p1)));
          if (dr.fvm) quiet(() => V.ActionIntNavi3d.updateObliqueLineInAllViews(dr.fvm));
        }
        quiet(() => d.tvm.changedProperty(V.PropertyChangeType.Rotate, !!final));
      }
      // The range keeps its width, centred where it was in this view.
      const en = unit(rot(dr.en, A, th)), mid = dot(en, P0);
      exp.rng = { t: d.tvm, n: en, c0: mid - dr.half, c1: mid + dr.half };
    }
    // A side dragged: the side follows the pointer (at least 10 mm either
    // side of the middle). It sets only the width this view sees, so the
    // other view's sides stay where they are. The views stay as they are
    // (without a preview view, the one exported from follows).
    function expWidth(e) {
      const dr = exp.drag, gv = geom(dr.t);
      if (!gv || !(dr.half > 0)) return;
      const rc = gv.div.getBoundingClientRect();
      const M = toPatient(gv.tr, e.clientX - rc.left, e.clientY - rc.top);
      // Only the width this view sees: across or down the images.
      const r = exp.ref, a = Math.abs(dot(dr.d, r.R)), b = Math.abs(dot(dr.d, r.D));
      const half = Math.max(10, Math.abs(dot(dr.d, sub(M, dr.B))));
      const f = exp.fov;
      if (a >= b) f.hR = Math.min(2000, Math.max(10 / a, (half - b * f.hD) / a));
      else f.hD = Math.min(2000, Math.max(10 / b, (half - a * f.hR) / b));
    }
    window.addEventListener('pointermove', (e) => {
      const dr = exp.drag;
      if (!dr) return;
      swallow(e);
      if (dr.what === 'turn') { try { expTurn(e, false); expRefTurn(); expTurnKeep(dr); } catch (err) { console.warn('Viewer tweaks: export turn', err); } return; }
      if (dr.what === 'width') { try { expWidth(e); } catch (err) { console.warn('Viewer tweaks: export width', err); } return; }
      const eg = exp.dlg && geom(exp.dlg.tvm);
      if (!eg || !exp.rng) return;
      const o = dr.o, dx = e.clientX - dr.x, dy = e.clientY - dr.y;
      let mm = (dx * o[0] + dy * o[1]) / (o[0] * o[0] + o[1] * o[1]);
      // The band moves both ways: across the slices (the range) and along
      // them (the middle of the exported images).
      if (dr.what === 'band' && dr.W) {
        const q = dr.W.q, det = o[0] * q[1] - o[1] * q[0];
        if (Math.abs(det) > 1e-9) {
          mm = (dx * q[1] - dy * q[0]) / det;
          const b = (o[0] * dy - o[1] * dx) / det;
          exp.fov.off = add(dr.W.off, mul(dr.W.d, b));
        }
      }
      let c0 = dr.c0, c1 = dr.c1;
      if (dr.what === 'c0') c0 = Math.min(dr.c0 + mm, dr.c1);
      else if (dr.what === 'c1') c1 = Math.max(dr.c1 + mm, dr.c0);
      else { c0 += mm; c1 += mm; }
      if (c0 > c1) [c0, c1] = [c1, c0];
      if (!expValid(eg, c0) || !expValid(eg, c1)) return;
      exp.rng.c0 = c0; exp.rng.c1 = c1;
      expBar();
    }, true);
    const expEnd = (e) => {
      if (!exp.drag) return;
      if (e) swallow(e);
      if (exp.drag.what === 'turn' && e) { try { expTurn(e, true); } catch (err) { console.warn('Viewer tweaks: export turn', err); } }
      if (exp.drag.what === 'turn') { try { expRefTurn(); expTurnKeep(exp.drag); } catch (err) { console.warn('Viewer tweaks: export turn', err); } }
      if (exp.drag.what === 'width') { if (e) { try { expWidth(e); } catch (err) { console.warn('Viewer tweaks: export width', err); } } exp.drag = null; document.documentElement.classList.remove('vt-exp-drag'); dropClickUntil = Date.now() + 400; return; }
      exp.drag = null;
      document.documentElement.classList.remove('vt-exp-drag');
      dropClickUntil = Date.now() + 400;
      // The far end onto the last whole slice.
      const eg = exp.dlg && geom(exp.dlg.tvm);
      if (eg && exp.rng) {
        const iv = expSpacing(eg.r), n = expCount(iv), dir = expDir(eg);
        if (dir > 0) exp.rng.c1 = exp.rng.c0 + (n - 1) * iv; else exp.rng.c0 = exp.rng.c1 - (n - 1) * iv;
      }
      expApply(true);
    };
    window.addEventListener('pointerup', expEnd, true);
    // The mouse wheel in the preview steps through the exported slices.
    const expWheel = (e) => {
      const pv = exp.on && exp.pv, div = pv && quiet(() => pv.t.getTileView().getTileViewportDiv());
      const te = div && (div.closest('.TileView_IV') || div);
      if (!te) return;
      // Anywhere over the preview view (whatever element the viewer put on
      // top), except the docked export panel.
      const R = te.getBoundingClientRect(), dl = exp.dlg && exp.dlg.dlgDiv;
      if (e.clientX < R.left || e.clientX > R.right || e.clientY < R.top || e.clientY > R.bottom) return;
      if (dl && e.target && dl.contains(e.target)) return;
      if (e.target && e.target.closest && e.target.closest('input, select, textarea, [role=listbox], [role=menu], [id*="dropList"], .vt-dock, .vt-four')) return;
      swallow(e);
      if (e.type !== 'wheel') return;
      exp.wheel += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      const step = Math.trunc(exp.wheel / 40);
      if (!step) return;
      exp.wheel -= step * 40;
      exp.pk += step;
    };
    window.addEventListener('wheel', expWheel, { capture: true, passive: false });
    window.addEventListener('mousewheel', expWheel, { capture: true, passive: false });
    window.addEventListener('pointercancel', expEnd, true);

    // On or off, from the avocado or its menu (or Alt+Shift+M).
    mprHooks.push((on) => {
      if (on === enabled) return;
      // (the export panel first, so the views go back as they were)
      if (enabled) { dockOff(); quiet(expSync); endDrag(); resetAll(); clearAll(); }
      enabled = on; failures = 0; pausedUntil = 0;
      // Off: the four tiles back to the viewer's equal layout.
      if (!enabled) { dropSplit(new Set()); for (const c of document.querySelectorAll('.vt-four')) c.remove(); exp.fileName = null; single = null; came = null; quiet(expTick); clearTimeout(exp.openT); document.documentElement.classList.remove('vt-exp-opening'); }
    });
    window.addEventListener('keydown', (e) => {
      if (!(e.altKey && e.shiftKey && (e.code === 'KeyM')) || e.repeat) return;
      e.preventDefault();
      toggleFeature('mpr');
    }, true);
  })();

  // ---- Look switch: toolbar button and Alt+Shift+L -------------------------
  // A small banana button at the far right of the toolbar row that holds
  // the viewer's settings button, after a divider (a banana, so it is never
  // taken for one of the viewer's own). It is the script's own element and
  // keeps its own plain style, so it looks the same in either look. Clicks
  // on it are not passed on to the toolbar.
  const AVOCADO = 'url("data:image/svg+xml,' + encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>" +
    "<path d='M12 3c4 0 6 6 6 11a6 6 0 0 1-12 0c0-5 2-11 6-11z' fill='#4C7A2E'/>" +
    "<path d='M12 6c3 0 4.5 5 4.5 8.5a4.5 4.5 0 0 1-9 0C7.5 11 9 6 12 6z' fill='#C9E08A'/>" +
    "<circle cx='12' cy='15' r='2.6' fill='#8A5A2B'/></svg>") + '")';
  addStyle(`
    #vt-skin-btn {
      all: unset; box-sizing: border-box; display: inline-flex; align-items: center;
      justify-content: center; align-self: center; width: 28px; height: 28px;
      margin: 0 4px; border-radius: 6px; cursor: pointer; color: inherit; opacity: 0.75;
    }
    #vt-skin-btn:hover { opacity: 1; background: rgba(255, 255, 255, 0.08); }
    #vt-skin-btn[aria-pressed="false"]::before { filter: grayscale(1); }
    #vt-skin-btn:focus-visible { outline: 1px solid currentColor; }
    #vt-skin-btn::before {
      content: ''; width: 16px; height: 16px; background: currentColor;
      -webkit-mask: ${svgUrl(I.contrast)} center / contain no-repeat;
      mask: ${svgUrl(I.contrast)} center / contain no-repeat;
    }
    #vt-skin-btn::before { -webkit-mask: none; mask: none; width: 20px; height: 20px; background: ${AVOCADO} center / contain no-repeat; }
    #vt-skin-btn { display: inline-flex; vertical-align: middle; position: relative; }
    #vt-skin-sep { display: inline-block; vertical-align: middle; position: relative; width: 1px; height: 18px;
      margin: 0 6px 0 8px; background: currentColor; opacity: 0.3; }
  `);
  addStyle(`
    #vt-skin-more { all: unset; box-sizing: border-box; display: inline-flex; vertical-align: middle; position: relative;
      align-items: center; justify-content: center; width: 14px; height: 28px; margin: 0 2px 0 -4px; border-radius: 5px;
      cursor: pointer; color: inherit; opacity: 0.6; }
    #vt-skin-more::before { content: ''; width: 10px; height: 10px; background: currentColor;
      -webkit-mask: ${svgUrl(I.chevD)} center / contain no-repeat; mask: ${svgUrl(I.chevD)} center / contain no-repeat; }
    #vt-skin-more:hover, #vt-skin-more[aria-expanded="true"] { opacity: 1; background: rgba(255, 255, 255, 0.08); }
    #vt-prefs { position: fixed; z-index: 2147483600; min-width: 250px; padding: 8px; border-radius: 12px;
      background: rgba(18, 25, 35, 0.97); border: 1px solid #243042; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      font: 13px/1.35 ${SANS}; color: #D3DCE8; display: none; animation: vt-menu-in 120ms ease-out; }
    #vt-prefs.vt-open { display: block; }
    #vt-prefs .vt-h { padding: 4px 8px 8px; font-size: 11px; letter-spacing: 0.04em; text-transform: uppercase; color: #7F8EA3; display: flex; justify-content: space-between; gap: 12px; }
    #vt-prefs .vt-v { text-transform: none; letter-spacing: 0; font-variant-numeric: tabular-nums; color: #5F6D80; }
    #vt-prefs label { display: flex; gap: 10px; align-items: flex-start; padding: 8px; border-radius: 8px; cursor: pointer; }
    #vt-prefs label:hover { background: #1F2A38; }
    /* The viewer's own styles hide checkboxes, so the box is drawn here
       (the real checkbox stays, out of sight, for the keyboard). */
    #vt-prefs label { position: relative; }
    #vt-prefs input { display: block !important; visibility: visible !important; position: absolute !important; opacity: 0 !important; width: 1px !important; height: 1px !important; margin: 0 !important; pointer-events: none; }
    #vt-prefs .vt-cb { flex: none !important; display: grid !important; place-content: center; box-sizing: border-box !important;
      width: 16px !important; height: 16px !important; margin: 1px 0 0 !important; visibility: visible !important; opacity: 1 !important;
      border-radius: 4px !important; border: 1.5px solid #8C9AAE !important; background: transparent !important; }
    #vt-prefs input:focus-visible + .vt-cb { box-shadow: 0 0 0 2px rgba(91, 155, 255, 0.5); }
    #vt-prefs input:checked + .vt-cb { background: #5B9BFF !important; border-color: #5B9BFF !important; }
    #vt-prefs input:checked + .vt-cb::after { content: '' !important; display: block !important; width: 10px !important; height: 10px !important; background: #0A0E13 !important;
      -webkit-mask: ${svgUrl('M5 12l5 5L20 7', 'black')} center / contain no-repeat; mask: ${svgUrl('M5 12l5 5L20 7', 'black')} center / contain no-repeat; }
    #vt-prefs .vt-t { color: #E3EAF3; }
    #vt-prefs .vt-d { display: block; font-size: 12px; color: #8C9AAE; }
    #vt-prefs label.vt-sub { padding-left: 34px; }
    #vt-prefs label.vt-dis { opacity: 0.4; pointer-events: none; }
    #vt-prefs { max-height: calc(100vh - 16px); overflow-y: auto; }
    #vt-prefs .vt-kbtn { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 8px; width: 100%;
      padding: 6px 8px 6px 34px; border-radius: 8px; cursor: pointer; color: #A9B6C6; font-size: 12px; }
    #vt-prefs .vt-kbtn:hover { background: #1F2A38; }
    #vt-prefs .vt-kbtn:focus-visible { box-shadow: 0 0 0 2px rgba(91, 155, 255, 0.5); }
    #vt-prefs .vt-kbtn::before { content: ''; width: 8px; height: 8px; background: currentColor; transition: rotate 120ms ease;
      -webkit-mask: ${svgUrl('M9 5l7 7-7 7', 'black')} center / contain no-repeat; mask: ${svgUrl('M9 5l7 7-7 7', 'black')} center / contain no-repeat; }
    #vt-prefs .vt-kbtn[aria-expanded="true"]::before { rotate: 90deg; }
    #vt-prefs .vt-kbtn .vt-kn { margin-left: auto; color: #7F8EA3; }
    #vt-prefs .vt-fs { margin-top: 4px; padding: 8px; border-top: 1px solid #1F2A38; }
    #vt-prefs .vt-fs.vt-dis { opacity: 0.4; pointer-events: none; }
    #vt-prefs .vt-seg { display: flex; align-items: center; gap: 4px; margin-top: 6px; font-size: 12px; color: #8C9AAE; }
    #vt-prefs .vt-seg span { width: 56px; flex: none; }
    #vt-prefs .vt-seg button { all: unset; box-sizing: border-box; padding: 3px 7px; border-radius: 6px; border: 1px solid #2A3646; color: #C9D3E0; cursor: pointer; font-size: 12px; }
    #vt-prefs .vt-seg button:hover { background: #1F2A38; }
    #vt-prefs .vt-seg button:focus-visible { box-shadow: 0 0 0 2px rgba(91, 155, 255, 0.5); }
    #vt-prefs .vt-seg button[aria-pressed="true"] { background: #5B9BFF; border-color: #5B9BFF; color: #0A0E13; }
    #vt-prefs .vt-klist { display: none; }
    #vt-prefs .vt-kbtn[aria-expanded="true"] + .vt-klist { display: block; }
    #vt-prefs .vt-klist label { padding: 5px 8px 5px 50px; }
    #vt-prefs .vt-klist .vt-t { font-size: 12.5px; }
    #vt-prefs .vt-klist .vt-d { font-size: 11.5px; }
    #vt-prefs .vt-kbtn.vt-dis, #vt-prefs .vt-klist.vt-dis { opacity: 0.4; pointer-events: none; }
    #vt-prefs .vt-f { margin-top: 6px; padding: 8px 8px 4px; border-top: 1px solid rgba(199, 210, 224, 0.10); font-size: 12px; color: #8C9AAE; }
    #vt-prefs .vt-f b { color: #E3EAF3; font-weight: 500; }
    #vt-toast { position: fixed; z-index: 2147483600; max-width: 260px; padding: 8px 12px; border-radius: 10px;
      background: #3A2A10; border: 1px solid #7A5A20; color: #F5DFAE; font: 13px/1.35 ${SANS};
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5); pointer-events: none; opacity: 0; transition: opacity 160ms ease; }
    #vt-toast.vt-open { opacity: 1; }
    #vt-ask { position: fixed; z-index: 2147483600; left: 50%; top: 50%; translate: -50% -50%; max-width: min(440px, 90vw);
      padding: 18px 24px 16px; background: #121923; border: 1px solid rgba(91, 155, 255, 0.6); border-radius: 12px;
      box-shadow: 0 0 0 1px rgba(91, 155, 255, 0.15), 0 24px 60px rgba(0, 0, 0, 0.6); color: ${C.bright};
      font: 14px/1.4 ${SANS}; text-align: center; }
    #vt-ask .vt-q { margin-top: 6px; color: ${C.text}; }
    #vt-ask .vt-row { display: flex; gap: 10px; justify-content: center; margin-top: 14px; }
    #vt-ask button { min-width: 88px; padding: 6px 14px; border-radius: 6px; border: 1px solid ${C.line}; background: ${C.bg1};
      color: ${C.bright}; font: 500 13px ${SANS}; cursor: pointer; }
    #vt-ask button:hover { background: ${C.bg2}; }
    #vt-ask button.vt-yes { background: ${C.accent}; border-color: ${C.accent}; color: #0A0E13; }
    #vt-ask button.vt-yes:hover { filter: brightness(1.1); }
    #vt-ask button:focus-visible { outline: 2px solid rgba(91, 155, 255, 0.6); outline-offset: 2px; }
    /* Messages about the whole viewer: in the middle of the screen, styled
       as a dialog with a blue edge (the viewer's own messages match it). */
    #vt-toast.vt-centre { max-width: 420px; padding: 16px 24px; background: #121923; border: 1px solid rgba(91, 155, 255, 0.6);
      border-radius: 12px; box-shadow: 0 0 0 1px rgba(91, 155, 255, 0.15), 0 24px 60px rgba(0, 0, 0, 0.6); color: ${C.bright};
      font-size: 14px; text-align: center; }
  `);
  const FEATURES = [
    ['skin', 'New look', 'Colours, fonts, icons, quieter image text'],
    ['mpr', 'MPR tools', 'Linked planes, oblique tumble, projection bar, resizable 2x2'],
    ['lock', 'Steady window, zoom and pan', 'The browser holds the cursor during these drags, so they cannot run away'],
    ['icons', 'Hide seldom used icons', 'Dictation, sign, skip, SR/PDF, comparison, chat, close, the dividers, each view\'s link icons and ruler'],
  ];
  // Options inside a feature: [key, parent, title, description].
  const SUBS = [['quiet', 'skin', 'Understated text', 'Image text small and dim until the mouse is near']];
  const anyTicked = () => FEATURES.some(([k]) => prefs[k]);
  const isOn = () => prefs.on && anyTicked();
  const block = (el) => {
    for (const t of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'dblclick', 'contextmenu', 'keydown', 'keyup', 'keypress', 'wheel']) {
      el.addEventListener(t, (e) => e.stopPropagation());
    }
  };
  let toastT = 0;
  function toast(msg, near) {
    let t = document.getElementById('vt-toast');
    if (!t) { t = document.createElement('div'); t.id = 'vt-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg;
    const mid = near === 'centre';
    t.classList.toggle('vt-centre', mid);
    // Measured at the corner, so its last place doesn't squeeze it.
    t.style.left = '0'; t.style.top = '0';
    t.classList.add('vt-open');
    if (mid) {
      t.style.top = Math.round((window.innerHeight - t.offsetHeight) / 2) + 'px';
      t.style.left = Math.round((window.innerWidth - t.offsetWidth) / 2) + 'px';
    } else {
      const r = near.getBoundingClientRect();
      t.style.top = Math.round(r.bottom + 8) + 'px';
      t.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - t.offsetWidth - 8, r.right - t.offsetWidth))) + 'px';
    }
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('vt-open'), 3200);
  }
  // A question in the middle of the screen, styled as the centred message,
  // with a button and Cancel. Enter on the button (focused at first)
  // answers yes; Escape or a click elsewhere cancels. No key reaches the
  // viewer while it is open; a new question replaces it.
  let closeAsk = null;
  function ask(msg, q, yes, onYes) {
    if (closeAsk) closeAsk(false);
    const a = document.createElement('div');
    a.id = 'vt-ask';
    a.setAttribute('role', 'alertdialog');
    a.setAttribute('aria-modal', 'true');
    const p1 = document.createElement('div'); p1.textContent = msg;
    const p2 = document.createElement('div'); p2.className = 'vt-q'; p2.textContent = q;
    const row = document.createElement('div'); row.className = 'vt-row';
    const by = document.createElement('button'); by.type = 'button'; by.className = 'vt-yes'; by.textContent = yes;
    const bn = document.createElement('button'); bn.type = 'button'; bn.textContent = 'Cancel';
    row.append(bn, by);
    a.append(p1, p2, row);
    block(a);
    const close = (go) => {
      if (closeAsk !== close) return;
      closeAsk = null;
      for (const t of ['keydown', 'keyup', 'keypress']) window.removeEventListener(t, key, true);
      window.removeEventListener('pointerdown', out, true);
      a.remove();
      if (go) { try { onYes(); } catch (e) { console.warn('Viewer tweaks: ask', e); } }
    };
    closeAsk = close;
    // Every key stays here (the buttons' own Space still works).
    const key = (e) => {
      e.stopPropagation();
      if (e.type !== 'keydown') return;
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      else if (e.key === 'Enter') { e.preventDefault(); close(document.activeElement === by); }
      else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === by ? bn : by).focus(); }
    };
    const out = (e) => { if (!a.contains(e.target)) close(false); };
    by.addEventListener('click', (e) => { e.preventDefault(); close(true); });
    bn.addEventListener('click', (e) => { e.preventDefault(); close(false); });
    for (const t of ['keydown', 'keyup', 'keypress']) window.addEventListener(t, key, true);
    window.addEventListener('pointerdown', out, true);
    const t = document.getElementById('vt-toast');
    if (t) t.classList.remove('vt-open');
    document.body.appendChild(a);
    by.focus();
  }
  // The avocado: the ticked features on or off together.
  function clickSwitch(b) {
    if (!anyTicked()) { openMenu(true); toast('Nothing to switch: tick a feature first.', document.getElementById('vt-prefs') || b); return; }
    prefs.on = !isOn();
    applyPrefs();
  }
  function toggleFeature(k) {
    prefs[k] = !(want(k));
    if (prefs[k]) prefs.on = true;
    applyPrefs();
  }
  function syncSwitch() {
    const b = document.getElementById('vt-skin-btn');
    if (b) {
      b.setAttribute('aria-pressed', isOn() ? 'true' : 'false');
      b.title = !anyTicked() ? 'Nothing ticked: open the menu to choose features'
        : isOn() ? 'Viewer tweaks on: click for the plain viewer' : 'Viewer tweaks off: click to turn them on';
    }
    const m = document.getElementById('vt-prefs');
    if (m) {
      for (const i of m.querySelectorAll('input[data-k]')) i.checked = !!prefs[i.dataset.k];
      for (const sb of m.querySelectorAll('.vt-seg button')) sb.setAttribute('aria-pressed', String(sb.dataset.up ? prefs.scroll.up === sb.dataset.up : prefs.scroll.speed === Number(sb.dataset.speed)));
      const sc = m.querySelector('.vt-fs');
      if (sc) sc.classList.toggle('vt-dis', !want('mpr'));
      // Kept clear: greyed while Understated text (or the new look) is off.
      const kOff = !prefs.skin || !prefs.quiet;
      for (const i of m.querySelectorAll('input[data-keep]')) { i.checked = !!prefs.keep[i.dataset.keep]; i.disabled = kOff; }
      for (const e of m.querySelectorAll('.vt-kbtn, .vt-klist')) e.classList.toggle('vt-dis', kOff);
      const kn = m.querySelector('.vt-kn');
      if (kn) kn.textContent = KEEP.filter((g) => prefs.keep[g[0]]).length + ' of ' + KEEP.length;
      // An option is greyed while its feature is unticked.
      for (const [sk, pk] of SUBS) {
        const i = m.querySelector(`input[data-k="${sk}"]`);
        if (i) { i.disabled = !prefs[pk]; i.closest('label').classList.toggle('vt-dis', !prefs[pk]); }
      }
      const f = m.querySelector('.vt-f');
      if (f) f.innerHTML = !anyTicked() ? 'Nothing ticked: the avocado does nothing.'
        : isOn() ? 'Now <b>on</b>. The avocado turns the ticked features off.' : 'Now <b>off</b>. The avocado turns the ticked features on.';
    }
  }
  function menuEl() {
    let m = document.getElementById('vt-prefs');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'vt-prefs';
    m.setAttribute('role', 'menu');
    const row = (k, t, d, cls) => `<label${cls}><input type="checkbox" data-k="${k}"><span class="vt-cb" aria-hidden="true"></span><span><span class="vt-t">${t}</span><span class="vt-d">${d}</span></span></label>`;
    m.innerHTML = '<div class="vt-h"><span>Viewer tweaks</span><span class="vt-v">' + VERSION + '</span></div>' +
      FEATURES.map(([k, t, d]) => row(k, t, d, '') + SUBS.filter((x) => x[1] === k).map(([sk, , st, sd]) => row(sk, st, sd, ' class="vt-sub"')).join('')).join('') +
      '<div class="vt-fs"><div class="vt-t">Fast scroll</div><div class="vt-d">Dragging in the bottom-left MPR view</div>' +
      '<div class="vt-seg" role="group" aria-label="Drag up"><span>Drag up</span><button type="button" data-up="wheel">as wheel up</button><button type="button" data-up="flip">as wheel down</button></div>' +
      '<div class="vt-seg" role="group" aria-label="Speed"><span>Speed</span>' + ['Slow', 'Medium', 'Fast', 'Fastest'].map((t, i) => `<button type="button" data-speed="${i + 1}">${t}</button>`).join('') + '</div></div>' +
      '<div class="vt-f"></div>';
    // Kept clear, folded under Understated text.
    const q = m.querySelector('input[data-k="quiet"]');
    if (q) {
      const wrap = document.createElement('div');
      wrap.innerHTML = '<button type="button" class="vt-kbtn" aria-expanded="false" aria-controls="vt-klist"><span>Keep clear</span><span class="vt-kn"></span></button>' +
        '<div class="vt-klist" id="vt-klist">' + KEEP.map(([k, t, d]) => `<label><input type="checkbox" data-keep="${k}"><span class="vt-cb" aria-hidden="true"></span><span><span class="vt-t">${t}</span>${d ? `<span class="vt-d">${d}</span>` : ''}</span></label>`).join('') + '</div>';
      q.closest('label').after(...wrap.childNodes);
      const kb = m.querySelector('.vt-kbtn');
      kb.title = 'Text that stays full size and bright while the rest is understated';
      kb.addEventListener('click', (e) => { e.preventDefault(); kb.setAttribute('aria-expanded', kb.getAttribute('aria-expanded') === 'true' ? 'false' : 'true'); });
    }
    block(m);
    m.addEventListener('click', (e) => {
      const sb = e.target.closest && e.target.closest('.vt-seg button');
      if (!sb) return;
      e.preventDefault();
      if (sb.dataset.up) prefs.scroll.up = sb.dataset.up;
      if (sb.dataset.speed) prefs.scroll.speed = Number(sb.dataset.speed);
      applyPrefs();
    });
    m.addEventListener('change', (e) => {
      const kp = e.target.closest('input[data-keep]');
      if (kp) { prefs.keep[kp.dataset.keep] = kp.checked; applyPrefs(); return; }
      const i = e.target.closest('input[data-k]');
      if (!i) return;
      prefs[i.dataset.k] = i.checked;
      // Ticking a feature while everything is off turns it on: you see it.
      // (An option inside one only changes how that feature looks.)
      if (i.checked && !SUBS.some((x) => x[0] === i.dataset.k)) prefs.on = true;
      applyPrefs();
    });
    document.body.appendChild(m);
    return m;
  }
  function openMenu(open) {
    const m = menuEl(), more = document.getElementById('vt-skin-more');
    const anchor = more || document.getElementById('vt-skin-btn');
    m.classList.toggle('vt-open', !!open);
    if (open && anchor) {
      // Under the button, its right edge lined up with it, kept on screen.
      const r = anchor.getBoundingClientRect(), w = m.offsetWidth;
      m.style.top = Math.round(r.bottom + 6) + 'px';
      m.style.left = Math.round(Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))) + 'px';
    }
    if (more) more.setAttribute('aria-expanded', open ? 'true' : 'false');
    syncSwitch();
  }
  // Closed by a click elsewhere or Escape.
  window.addEventListener('mousedown', (e) => {
    const m = document.getElementById('vt-prefs');
    if (m && m.classList.contains('vt-open') && !m.contains(e.target) && !(e.target.closest && e.target.closest('#vt-skin-more'))) openMenu(false);
  }, true);
  window.addEventListener('keydown', (e) => {
    const m = document.getElementById('vt-prefs');
    if (e.key === 'Escape' && m && m.classList.contains('vt-open')) { openMenu(false); e.stopPropagation(); }
  }, true);
  window.addEventListener('resize', () => { const m = document.getElementById('vt-prefs'); if (m && m.classList.contains('vt-open')) openMenu(false); });
  const placeSkinBtn = () => {
    const anchor = document.getElementById('Lm_OpenSettings');
    if (!anchor || !anchor.parentNode || !document.body) return;
    const row = anchor.parentNode;
    let b = document.getElementById('vt-skin-btn'), more = document.getElementById('vt-skin-more'), sp = document.getElementById('vt-skin-sep');
    if (b && more && sp && b.parentNode === row && row.lastElementChild === more && more.previousElementSibling === b) return;
    if (!sp) { sp = document.createElement('span'); sp.id = 'vt-skin-sep'; sp.setAttribute('aria-hidden', 'true'); }
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'vt-skin-btn';
      b.setAttribute('aria-label', 'Viewer tweaks on or off');
      block(b);
      b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); clickSwitch(b); });
    }
    if (!more) {
      more = document.createElement('button');
      more.type = 'button';
      more.id = 'vt-skin-more';
      more.title = 'Choose what the avocado switches';
      more.setAttribute('aria-label', 'Viewer tweaks options');
      more.setAttribute('aria-haspopup', 'menu');
      block(more);
      more.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); openMenu(!(document.getElementById('vt-prefs') || {}).classList?.contains('vt-open')); });
    }
    row.append(sp, b, more);
    syncSwitch();
  };
  // The toolbar is built (and may be rebuilt) by the viewer after load.
  // Line the button and divider up with the X next to them (the row is an
  // inline span, so they are nudged rather than centred).
  const alignSkinBtn = () => {
    const x = document.getElementById('Lm_Close') || document.getElementById('Lm_OpenSettings');
    const b = document.getElementById('vt-skin-btn'), sp = document.getElementById('vt-skin-sep'), more = document.getElementById('vt-skin-more');
    if (!x || !b) return;
    const mid = (el) => { const r = el.getBoundingClientRect(); return r.height ? r.top + r.height / 2 : null; };
    const target = mid(x);
    if (target == null) return;
    for (const el of [b, sp, more]) {
      if (!el) continue;
      const m = mid(el);
      if (m == null) continue;
      const cur = parseFloat(el.style.top) || 0, next = Math.round(cur + target - m);
      if (Math.abs(next - cur) >= 1) el.style.top = next + 'px';
    }
  };
  // The report window shows its page in a frame; when that page comes from
  // this site, give it the same dark page (style only, nothing is read).
  // The frame stays hidden until its page is styled, so it never flashes green.
  const REPORT_CSS = `html, body, #reportContent, .display_report, .printButton { background: ${C.bg0} !important; color: ${C.text} !important; }
          #btnPrint { background: ${C.bg1} !important; color: ${C.bright} !important; border: 1px solid ${C.line} !important; border-radius: 6px !important; box-shadow: none !important; padding: 2px 10px !important; }
          #btnPrint:is(:hover, :focus, :active) { background: ${C.sel} !important; border-color: ${C.edge} !important; outline: none !important; box-shadow: none !important; }`;
  // The study search window shows the worklist's search page in the same
  // kind of frame (Frank, 2026-12-15: restyle it to match). Its rules all
  // start from that page's own body class, so the report page is untouched.
  const SEARCH_CSS = `
          body.widget { font-family: ${SANS} !important; }
          body.widget .worklist-panel { border-radius: 0 !important; }
          body.widget .worklist-panel-header { background: ${C.bg1} !important; color: ${C.bright} !important; border-bottom: 1px solid ${C.line} !important; border-radius: 0 !important; }
          body.widget .headerRow { background: ${C.bar} !important; }
          body.widget .headerCell { background: ${C.bg1} !important; color: ${C.soft} !important; border-color: ${C.line} !important; }
          body.widget .headerCell :is(.header-title, .sort-link) { color: ${C.soft} !important; }
          body.widget .headerCell .syn-sort-order { color: ${C.accent} !important; }
          body.widget :is(input.qbe, .qbe-datetime) { background: ${C.bg0} !important; color: ${C.bright} !important; border: 1px solid ${C.line} !important; border-radius: 6px !important; box-shadow: none !important; }
          body.widget .qbe-datetime input { background: transparent !important; border: 0 !important; color: ${C.bright} !important; }
          body.widget :is(input.qbe, .qbe-datetime):focus-within, body.widget input.qbe:focus { border-color: ${C.accent} !important; outline: none !important; }
          body.widget .itemRow { background: ${C.bg0} !important; color: ${C.text} !important; border-bottom: 1px solid ${C.rule} !important; transition: background-color 120ms ease; }
          body.widget .itemRow:hover { background: ${C.hover} !important; }
          body.widget .itemRow:is([class*="elected"], [class*="ctive"]) { background: ${C.accentSoft} !important; box-shadow: inset 2px 0 ${C.accent} !important; }
          body.widget .itemCell, body.widget .itemCell .dataValue { color: inherit !important; }
          body.widget .allThumbnailContainer { background: ${C.deep} !important; }
          body.widget :is(.virtualscrollbar, .upBtnVerticalScrollBar, .downBtnVerticalScrollBar) { background: ${C.bg0} !important; color: ${C.muted} !important; }
          body.widget .virtualscrollbarthumb { background: ${C.bg3} !important; border-color: ${C.bg0} !important; }
          body.widget .divStudyInfo { background: ${C.bg1} !important; color: ${C.muted} !important; border-top: 1px solid ${C.line} !important; }
          body.widget :is(.custom-modal-dialog, .custom-modal-dialog-top, .columnSettings-dialog, .date-qbe-dialog, .concurrent-messagebox) { background-color: #121923 !important; color: ${C.text} !important; border-color: ${C.line} !important; border-radius: 12px !important; }
          body.widget ul.dropdown-context { background: rgba(18, 25, 35, 0.96) !important; color: #D3DCE8 !important; border: 1px solid ${C.line} !important; border-radius: 12px !important; padding: 6px !important; box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55) !important; }
          body.widget ul.dropdown-context > li:not(.divider) { border-radius: 6px; }
          body.widget ul.dropdown-context > li:not(.divider) a, body.widget ul.dropdown-context > li:not(.divider) span { color: #D3DCE8 !important; background: transparent !important; }
          body.widget ul.dropdown-context > li:not(.divider):not(.disabled):hover { background: ${C.menu} !important; }
          body.widget ul.dropdown-context > li:not(.divider):not(.disabled):hover :is(a, span) { color: #fff !important; }
          body.widget ul.dropdown-context > li.divider { background: rgba(199, 210, 224, 0.10) !important; height: 1px !important; margin: 4px 8px !important; border: 0 !important; }`;
  const reportPage = () => {
    for (const f of document.querySelectorAll('iframe.Report_View_IFrame_IV')) {
      if (!f.dataset.vtWatch) { f.dataset.vtWatch = '1'; f.addEventListener('load', reportPage); }
      const ok = () => { f.dataset.vtOk = '1'; f.vtWait = 0; };
      let d = null; try { d = f.contentDocument; } catch (e) { /* another site */ }
      if (!d) { ok(); continue; }
      // Still loading: stay hidden, but never for more than about a second.
      if (!d.head) { if ((f.vtWait = (f.vtWait || 0) + 1) > 10) ok(); continue; }
      let st = d.getElementById('vt-report');
      if (!st) {
        // A new page: hide the frame until it is styled.
        delete f.dataset.vtOk;
        st = d.createElement('style'); st.id = 'vt-report';
        st.textContent = REPORT_CSS + SEARCH_CSS;
        d.head.appendChild(st);
      }
      const want = skinOn ? 'all' : 'not all';
      if (st.media !== want) st.media = want;
      // An empty placeholder page stays hidden until the report arrives,
      // but never for more than about a second.
      if (d.URL !== 'about:blank' || (d.body && d.body.childNodes.length) || (f.vtWait = (f.vtWait || 0) + 1) > 10) ok();
    }
  };
  // Compare similar series (Alt+G): the viewer offers every study in the
  // history that isn't this one, and the same study held in a second
  // archive counts as another, so a series can be compared with itself.
  // Each study is now offered once (the picked series' own copy wins; the
  // first entry, this study, otherwise stays). Only the studies'
  // identifiers are looked at.
  // Body region and side of a study, from its procedure text (read in
  // memory only, never kept or shown). Brain matches head or skull base but
  // not shoulder; a left knee does not match a right knee. A study with no
  // region found is kept.
  const REGIONS = [
    ['head', /brain|\bhead\b|skull|\bcrani(al|um|otomy)|orbit|pituit|sella|\biam\b|auditory|cerebell|\bface\b|facial|paranasal|\bsinuses\b|nasophar|\btmj\b|temporal bone|\bneuro(?!foram|graph)|stroke|epilep/],
    ['neck', /neck|thyroid|laryn|parotid|salivary|brachial plexus|pharyn/],
    ['cspine', /cervical|\bc[- ]?spine/], ['tspine', /thoracic spine|\bt[- ]?spine|dorsal spine/],
    ['lspine', /lumbar|\bl[- ]?spine|lumbosacral|sacrum|sacral|coccyx/], ['spine', /\bspine\b|spinal|whole spine/],
    ['shoulder', /shoulder|rotator|glenohum|acromio|scapul|clavic/], ['arm', /humer|upper arm/],
    ['elbow', /elbow/], ['forearm', /forearm|radius|ulna/], ['hand', /wrist|\\bhands?\\b|finger|\\bthumb\\b|scaphoid|\\bcarp/],
    ['hip', /\bhips?\b|pelvi|sacroiliac|\bsij|groin|acetab/], ['thigh', /femur|femoral shaft|thigh/],
    ['knee', /knee|patell|menisc/], ['leg', /tibia|fibula|calf|lower leg/], ['foot', /ankle|foot|feet|\btoe|achilles|calcan|\btars/],
    ['chest', /chest|\bthorax\b|lung|cardiac|heart|mediast/], ['breast', /breast|mammo/],
    ['abdo', /abdo|\\bliver\\b|hepat|pancrea|mrcp|biliar|kidney|renal|adrenal|spleen|bowel|entero|gastr/],
    ['pelvis', /pelvi|\buter(us|ine)|ovar|prostat|rect(al|um)|perianal|(?<!gall)bladder|perine/]
  ];
  // (only text that reads like a description: no ids, codes or statuses)
  const DESC_KEY = /desc|name|text|meaning|display|label|proc|exam/i, SKIP_KEY = /id$|uid|code|system|ur[il]|status|modality|lang/i;
  function regionText(st) {
    let t = '';
    const add = (v, d) => {
      if (typeof v === 'string') { if (v.length < 300) t += ' ' + v; }
      else if (v && typeof v === 'object' && d < 3 && !(v instanceof Node))
        for (const k of Object.keys(v).slice(0, 40)) tryq(() => { if (SKIP_KEY.test(k)) return; const x = v[k]; if (typeof x !== 'string' || DESC_KEY.test(k) || d === 0) add(x, d + 1); });
    };
    tryq(() => {
      add(st.procedure, 0);
      for (const k of Object.keys(st)) if (/desc|proc/i.test(k) && k !== 'procedure' && typeof st[k] === 'string') add(st[k], 0);
    });
    return t;
  }
  function regionOf(st) {
    let t = st ? regionText(st) : '';
    t = t.toLowerCase().replace(/(femoral|humeral|radial|fibular) (head|neck)/g, '$1').replace(/renal pelvi\w*|pelvicalyc\w*/g, 'renal');
    const reg = new Set();
    for (const [n, rx] of REGIONS) if (rx.test(t)) reg.add(n);
    const L = /\b(left|lt)\b/.test(t), R = /\b(right|rt)\b/.test(t), B = /\b(bilat\w*|both)\b/.test(t);
    return { reg, side: B || (L && R) ? 'both' : L ? 'L' : R ? 'R' : '' };
  }
  function regionsFit(a, b) {
    if (!a.reg.size || !b.reg.size) return true;
    let fit = false;
    const spine = (x) => x === 'spine' || x === 'cspine' || x === 'tspine' || x === 'lspine';
    for (const x of a.reg) for (const y of b.reg) if (x === y || (spine(x) && spine(y) && (x === 'spine' || y === 'spine'))) fit = true;
    if (!fit) return false;
    return !(a.side && b.side && a.side !== 'both' && b.side !== 'both' && a.side !== b.side);
  }
  // When a study was done (read in memory only): only earlier studies are
  // compared with the current one.
  // { t, day } or null. Only plain shapes are read (a Date, a time number,
  // YYYYMMDD or ISO); anything else, or before 1990, counts as unknown.
  function stWhen(st) {
    if (!st) return null;
    for (const v of [tryq(() => st.dateTime), tryq(() => st.studyDate)]) {
      let d = null, day = false;
      if (v instanceof Date) d = new Date(+v);
      else if (typeof v === 'number') d = new Date(v);
      else if (typeof v === 'string') {
        const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(v.trim());
        if (m) { d = new Date(+m[1], m[2] - 1, +m[3]); day = true; }
        else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v.trim())) d = new Date(v.trim().replace(' ', 'T'));
      }
      if (d && !isNaN(d) && d.getFullYear() >= 1990) return { t: +d, day };
    }
    return null;
  }
  function stTime(st) { const w = stWhen(st); return w ? w.t : NaN; }
  // Later than the current study: by more than a minute, or on a later day
  // when either has a date only.
  function isLater(st, cur) {
    const a = stWhen(st), b = stWhen(cur);
    if (!a || !b) return false;
    if (a.day || b.day) { const da = new Date(a.t), db = new Date(b.t); return new Date(da.getFullYear(), da.getMonth(), da.getDate()) > new Date(db.getFullYear(), db.getMonth(), db.getDate()); }
    return a.t - b.t > 60000;
  }
  // The last compare asked for (its full list), and the priors dropped from
  // it, so a dropped prior's place can go to the next best one.
  let cmpLast = null, cmpDrop = null, cmpPass = false, cmpReopen = false, cmpGen = 0, cmpBlocked = false;
  // Later studies: only when asked for, after no earlier one was found
  // (for this comparison and its Drops; a new comparison starts without).
  let cmpLaterOk = false, cmpLaterNext = false;
  const cmpKey = (id) => id ? (id.studyInstanceId || '') + '|' + String(id.dataSource || '').toLowerCase() : '';
  function cmpStudy(V, id) {
    const SC = V.StudyContext, SI = V.StudyIdentifier;
    if (!id || !SC || !SI) return null;
    if (SC.currentStudy && tryq(() => SI.isMatching(SC.currentStudy.studyId, id))) return SC.currentStudy;
    const sv = tryq(() => SC.sameViewComparisons);
    const a = Array.isArray(sv) && sv.find((x) => x && tryq(() => SI.isMatching(x.studyId, id)));
    if (a) return a;
    const H = V.StudyService && V.StudyService.patientHistoryMap;
    if (H) for (const k of Object.keys(H)) { const h = Array.isArray(H[k]) && H[k].find((x) => x && tryq(() => SI.isMatching(x.studyId, id))); if (h) return h; }
    return tryq(() => SC.getStudy(id)) || null;
  }
  function patchCompare() {
    const V = findNS(), M = V && V.MainViewModel, P = M && M.prototype, E = V && V.ExtOperation;
    if (!P || typeof P.notifyContainer !== 'function' || !E || E.SameSeriesComparisons === undefined) return false;
    if (P.__vtCmp) return true;
    P.__vtCmp = true;
    const f = P.notifyContainer;
    P.notifyContainer = function (m) {
      try {
        const fresh = isOn() && !cmpPass && m && m.operation === E.SameSeriesComparisons && !tryq(() => compareOpen(V));
        // A comparison closing (not for a Drop's reopen): later studies off again.
        if (m && m.operation === E.SameSeriesComparisons && !cmpReopen && tryq(() => compareOpen(V))) cmpLaterOk = false;
        if (fresh) { cmpLast = null; cmpBlocked = false; if (!cmpReopen) { cmpDrop = null; cmpLaterOk = cmpLaterNext; } cmpLaterNext = false; }
        if (fresh && (m.mgLayoutStepId === undefined || m.mgLayoutStepId === null) && Array.isArray(m.studyIds) && m.studyIds.length > 1 && m.studyId) {
          const low = (x) => (x ? String(x).toLowerCase() : ''), pick = m.studyId, ds = low(pick.dataSource);
          const same = (id) => id && id.studyInstanceId === pick.studyInstanceId && low(id.dataSource) === ds;
          const hasPick = m.studyIds.some(same);
          if (!cmpDrop || cmpDrop.series !== m.seriesId) cmpDrop = { series: m.seriesId, keys: new Set() };
          cmpLast = Object.assign({}, m, { studyIds: m.studyIds.slice() });
          const pst = cmpStudy(V, pick), pr = regionOf(pst);
          // (each pass with its own record of studies already seen)
          const fits = (later, seen = new Set()) => (id, i) => {
            if (!id) return false;
            const uid = id.studyInstanceId;
            // (the picked series' own study wins over another copy of it)
            if (hasPick && uid && uid === pick.studyInstanceId && !same(id)) return false;
            if (uid) { if (seen.has(uid)) return false; seen.add(uid); }
            if (i === 0 || same(id) || tryq(() => V.StudyIdentifier.isMatching(V.StudyContext.currentStudyId, id))) return true;
            if (cmpDrop.keys.has(cmpKey(id))) return false;
            const st = cmpStudy(V, id);
            return !st || (regionsFit(pr, regionOf(st)) && (later || !isLater(st, pst)));
          };
          const keep = m.studyIds.filter(fits(cmpLaterOk));
          if (keep.length < 2) {
            cmpBlocked = true;
            if (cmpReopen) return undefined;
            if (!cmpLaterOk && m.studyIds.filter(fits(true)).length >= 2) {
              const again = cmpLast;
              ask('No earlier studies to compare with.', 'Compare with later studies?', 'Yes', () => {
                // (not if a comparison has opened meanwhile, or the avocado is off)
                if (!isOn() || tryq(() => compareOpen(V))) return;
                cmpLaterNext = true;
                try { cmpSend(V, again, false); } finally { cmpLaterNext = false; }
              });
            } else toast('No other studies to compare with.', 'centre');
            return undefined;
          }
          m.studyIds = keep;
        }
      } catch (e) { /* leave the viewer's list */ }
      return f.apply(this, arguments);
    };
    return true;
  }
  // Which series in each prior goes with the picked one. The viewer only
  // takes a prior series whose name is the same as the picked series' name
  // (ignoring spaces and case), so "T1 sag MPRAGE" misses "T1 sagittal
  // MPRAGE2" and most priors drop out. Instead each prior series is scored:
  // same modality and plane (from its slice direction), the same kind of
  // sequence, pre or post contrast and fat suppression read from the name,
  // the words in common, then the closest slice spacing. While the viewer
  // looks through a prior, the best one briefly carries the picked name
  // (and any other series with that name a marked one), and the real names
  // are put back before the viewer goes on, so nothing shown is renamed.
  // Series names are only compared here: never kept, shown or logged.
  const cmpNorm = (d) => ' ' + String(d || '').toLowerCase()
    .replace(/\b(pre|non|no|without|w\s*\/\s*o|wo)[\s-]*(contrast|gad\w*|gd)\b/g, ' pre ')
    .replace(/\+\s*c\b|\bc\s*\+|\bgad\w*|\bgd\b|\b(with|w\s*\/)\s*contrast\b|\bpost\b/g, ' post ')
    .replace(/[^a-z0-9*]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  const cmpFeat = (d) => {
    const n = cmpNorm(d), c = n.replace(/ /g, ''), has = (r) => r.test(n) || r.test(c);
    let w = '';
    if (has(/flair|darkfluid|tirm/)) w = 'flair';
    else if (has(/stir/)) w = 'stir';
    else if (has(/\badc\b|apparent|diffusion coeff/)) w = 'adc';
    else if (has(/dwi|diff|trace|\bb\d{3,4}\b/)) w = 'dwi';
    else if (has(/swi|swan|susc|venobold/)) w = 'swi';
    else if (has(/\btof\b|mra\b|angio/)) w = 'tof';
    else if (has(/perf|\bdsc\b|\basl\b|\bdce\b/)) w = 'perf';
    else if (has(/t2\*|t2star|hemo|medic|merge/)) w = 't2s';
    else if (has(/mprage|bravo|spgr|vibe|lava|thrive|\btfe\b|fspgr|t1/)) w = 't1';
    else if (/\bgre\b/.test(n) && !/t2/.test(c)) w = 't2s';
    else if (has(/t2|haste|ssfse|space|cube|vista/)) w = 't2';
    else if (has(/\bpd\b|proton/)) w = 'pd';
    const words = new Set(n.trim().split(' ').map((x) => x.replace(/\d+$/, '')).filter((x) => x.length > 1 &&
      !/^(sag|sagittal|ax|axial|tra|trans|transverse|cor|coronal|obl|oblique|mpr|reformat|se|tse|fse)$/.test(x)));
    return { w, post: has(/\bpost\b/), fs: has(/\bfs\b|fatsat|fat sat|spair|spir|\bfst\b|water/), d3: has(/3d|mprage|cube|space|vista|bravo|vibe/),
      loc: has(/\bloc\b|locali|scout|survey|plan\b|\bpos\b/), words };
  };
  // A series' plane: its own direction cosines where it has them (right
  // for reformats too), else its first image's, else its name. A reformat's
  // name may give its source plane first ("FLAIR sag FS MPR Tra"), so the
  // plane after MPR wins.
  const MPR_RX = /\b(mpr|reformat\w*|recon\w*|mip|minip)\b/;
  const namePlane = (n) => {
    const w = cmpNorm(n).trim().split(' '), of = (x) => /^sag(ittal)?$/.test(x) ? 'sag' : /^cor(onal)?$/.test(x) ? 'cor' : /^(ax|axial|tra|trans|transverse)$/.test(x) ? 'ax' : '';
    const m = w.findIndex((x) => MPR_RX.test(x));
    if (m >= 0) for (let i = m + 1; i < w.length; i++) if (of(w[i])) return of(w[i]);
    for (const x of w) if (of(x)) return of(x);
    return '';
  };
  const cosPlane = (u, v) => {
    if (!u.every(Number.isFinite) || !v.every(Number.isFinite)) return '';
    const nx = Math.abs(u[1] * v[2] - u[2] * v[1]), ny = Math.abs(u[2] * v[0] - u[0] * v[2]), nz = Math.abs(u[0] * v[1] - u[1] * v[0]);
    if (!(nx + ny + nz)) return '';
    return nx >= ny && nx >= nz ? 'sag' : ny >= nz ? 'cor' : 'ax';
  };
  const cmpPlane = (sr) => {
    const im = sr.images && sr.images[0];
    return cosPlane([sr.rdcX, sr.rdcY, sr.rdcZ], [sr.cdcX, sr.cdcY, sr.cdcZ]) ||
      (im ? cosPlane([im.rowCosX, im.rowCosY, im.rowCosZ], [im.colCosX, im.colCosY, im.colCosZ]) : '') || namePlane(cmpName(sr));
  };
  const cmpSpacing = (sr) => { const x = Number(Array.isArray(sr.imgSpacing) ? sr.imgSpacing[2] : sr.imgSpacing); return Number.isFinite(x) && x > 0 ? x : null; };
  const cmpName = (sr) => (typeof sr.dispName === 'string' ? sr.dispName : '');
  function cmpScore(ref, sr) {
    if (!sr || sr.isMammo || sr.isDynamic || !sr.images || !sr.images.length) return null;
    if (ref.mod && sr.modality && String(sr.modality).toUpperCase() !== ref.mod) return null;
    const f = cmpFeat(cmpName(sr)), pl = cmpPlane(sr);
    if (sr.images[0] && sr.images[0].localizer) f.loc = true;
    if (f.loc !== (ref.f.loc || ref.loc)) return null;
    if (ref.pl && pl && ref.pl !== pl) return null;
    // (a reformat whose plane is unknown could be any plane)
    if (ref.pl && !pl && /\b(mpr|reformat\w*|mip|minip)\b/.test(cmpNorm(cmpName(sr)))) return null;
    if (ref.f.w && f.w && ref.f.w !== f.w) return null;
    if (ref.f.post !== f.post) return null;
    let sc = 0;
    if (ref.f.w && ref.f.w === f.w) sc += 5; else if (ref.f.w || f.w) sc -= 3;
    if (!ref.pl || !pl) sc -= 2;
    if (ref.f.fs !== f.fs) sc -= 1.5;
    if (ref.f.d3 !== f.d3) sc -= 1;
    let both = 0; for (const x of f.words) if (ref.f.words.has(x)) both++;
    const all = new Set([...f.words, ...ref.f.words]).size;
    sc += all ? 4 * both / all : 0;
    if (cmpNorm(cmpName(sr)).replace(/ /g, '') === ref.flat) sc += 3;
    const sp = cmpSpacing(sr);
    if (ref.sp && sp) sc -= Math.min(Math.abs(ref.sp - sp), 5) * 0.2;
    return sc >= 2 ? sc : null;
  }
  const cmpPick = (ref, series) => {
    const R = { loc: !!(ref.images && ref.images[0] && ref.images[0].localizer), mod: String(ref.modality || '').toUpperCase(), pl: cmpPlane(ref), f: cmpFeat(cmpName(ref)), flat: cmpNorm(cmpName(ref)).replace(/ /g, ''), sp: cmpSpacing(ref) };
    let best = -1, bs = -Infinity;
    series.forEach((sr, k) => { const s2 = tryq(() => cmpScore(R, sr)); if (s2 !== null && s2 !== undefined && s2 > bs) { bs = s2; best = k; } });
    return best;
  };
  function patchCompareMatch() {
    const V = findNS(), C = V && V.LayoutController, P = C && C.prototype, SS = V && V.StudyService;
    if (!P || typeof P.compareSimilarSeries !== 'function' || !SS) return false;
    if (P.__vtMatch) return true;
    P.__vtMatch = true;
    const f = P.compareSimilarSeries;
    P.compareSimilarSeries = function (m) {
      let svc = null, had = false, orig = null;
      try {
        const desc = m && m.description, SI = V.StudyIdentifier, SC = V.StudyContext;
        svc = SS.instance;
        if (isOn() && desc && !m.mgLayoutStepId && svc && typeof svc.loadStudy === 'function' && SI && SC) {
          const pst = cmpStudy(V, m.studyId);
          const ref = pst && Array.isArray(pst.series) && pst.series.find((x) => x && x.uuid === m.seriesId);
          if (ref && !ref.isMammo) {
            const flat = String(desc).replace(/\s/g, '').toLowerCase(), cur = SC.currentStudyId, pr = regionOf(pst);
            had = Object.prototype.hasOwnProperty.call(svc, 'loadStudy'); orig = svc.loadStudy;
            const wrapped = function (params, cb) {
              const wrap = function (study) {
                const back = [];
                try {
                  if (study && Array.isArray(study.series) && !tryq(() => SI.isMatching(cur, study.studyId))) {
                    // (another region or side, or a later study unless asked for: no series of it matches)
                    // (a series picked by hand in this comparison before a Drop comes back)
                    const own = tryq(() => SI.isMatching(study.studyId, m.studyId));
                    const ch = own ? m.seriesId : cmpDrop && cmpDrop.chosen && cmpDrop.chosen.get(cmpKey(study.studyId));
                    const kc = ch ? study.series.findIndex((x) => x && x.uuid === ch) : -1;
                    const skip = kc < 0 && (!regionsFit(pr, regionOf(study)) || (!cmpLaterOk && isLater(study, pst)));
                    const k = kc >= 0 ? kc : skip ? -1 : cmpPick(ref, study.series);
                    study.series.forEach((sr, i) => {
                      if (!sr || sr.isMammo) return;
                      const d = Object.getOwnPropertyDescriptor(sr, 'dispName');
                      if (!d || !('value' in d) || !d.writable || typeof d.value !== 'string') return;
                      const same = d.value.replace(/\s/g, '').toLowerCase() === flat;
                      if (i === k && !same) { back.push([sr, d.value]); sr.dispName = desc; }
                      else if (i !== k && same && (k >= 0 || skip)) { back.push([sr, d.value]); sr.dispName = d.value + ' •'; }
                    });
                  }
                } catch (e) { /* leave the names */ }
                try { return cb.apply(this, arguments); } finally { for (const [sr, v] of back) tryq(() => { sr.dispName = v; }); }
              };
              return orig.call(this, params, typeof cb === 'function' ? wrap : cb);
            };
            try { svc.loadStudy = wrapped; } catch (e) { orig = null; }
          }
        }
      } catch (e) { /* leave the viewer's matching */ }
      try { return f.apply(this, arguments); }
      finally { if (orig) tryq(() => { if (had) svc.loadStudy = orig; else delete svc.loadStudy; }); }
    };
    return true;
  }
  let matchDone = false;
  let cmpDone = false;
  // The view-type icon by each view's flag (one slice or a slab: the slab
  // bar says that now) gives way to a Compare button, the same as Alt+G
  // for that view's series.
  addStyle(`
    html.vt-cmp-on [id^="FrameView"] .Vtype_FI_IV > :not(.vt-cmp) { display: none !important; }
    .Vtype_FI_IV > .vt-cmp { display: inline-flex !important; align-items: center; justify-content: center; width: 18px; height: 18px;
      margin: 0; padding: 0; border: 0; background: none; color: ${C.soft}; cursor: pointer; pointer-events: auto; vertical-align: middle; }
    .Vtype_FI_IV > .vt-cmp:hover { color: ${C.bright}; }
    html.vt-cmp-open [id^="FrameView"] .Vtype_FI_IV > .vt-cmp { display: none !important; }
    .Vtype_FI_IV > .vt-cmp svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  `);
  const CMP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4z M12 5v14"/></svg>';
  // A comparison is open while the layout shows the viewer's generated
  // compare step; pressing compare again then closes it (the viewer's own
  // toggle). Only the step's flag and whether its name holds the viewer's
  // compare label are checked.
  function compareOpen(V) {
    const lm = tryq(() => V.LayoutManager.instance || V.LayoutManager._instance), L = V.LayoutLocalText;
    const st = lm && tryq(() => lm.layoutModel.getStep());
    if (!st || !L || !L.G3087) return false;
    const gen = tryq(() => st.generated ?? st._generated), nm = tryq(() => st.name);
    return !!gen && typeof nm === 'string' && nm.indexOf(L.G3087) >= 0;
  }
  // The view the icon belongs to (the one in focus, if it is in that frame).
  function tileOfFrame(V, frame) {
    const mvm = tryq(() => V.MainViewModel.getInstance());
    if (!mvm) return null;
    const inFrame = (t) => tryq(() => frame.contains(t.getTileView().getTileViewportDiv()));
    const f = tryq(() => mvm.getTileInFocus());
    if (f && inFrame(f)) return f;
    for (const k of tryq(() => mvm.getFrameVMKeys()) || []) {
      for (const t of tryq(() => mvm.getFrameViewModel(k).getTileViewModelArray()) || []) {
        if (inFrame(t) && tryq(() => t.getTileView().getTileViewportDiv().getBoundingClientRect().width)) return t;
      }
    }
    return null;
  }
  function compareFrom(btn) {
    const V = findNS(), frame = btn.closest('[id^="FrameView"]'), t = V && frame && tileOfFrame(V, frame);
    const A = V && V.ActionMessageType, h = tryq(() => V.MainViewModel.getInstance().getEventHandler());
    if (!t || !A || A.CompareSimilarSeries === undefined || !h) return;
    // (that view in focus first, as a click on it would)
    tryq(() => V.MainViewModel.getInstance().focusTile(t, true));
    tryq(() => h.executeActionByType(A.CompareSimilarSeries, (V.ViewType && V.ViewType.Viewer) ?? 0, '', null, t));
    for (const ms of [300, 1200]) { setTimeout(compareIcons, ms); setTimeout(cmpBars, ms); }
  }
  function compareIcons() {
    const V = isOn() && findNS(), on = !!V, open = on && !!tryq(() => compareOpen(V));
    document.documentElement.classList.toggle('vt-cmp-on', on);
    // (while a comparison is open its bar's Close does this, so the icon goes)
    document.documentElement.classList.toggle('vt-cmp-open', open);
    for (const v of document.querySelectorAll('[id^="FrameView"] .Vtype_FI_IV')) {
      let b = v.querySelector(':scope > .vt-cmp');
      if (!on) { if (b) b.remove(); continue; }
      const look = () => { if (b.vtLook) return; b.vtLook = true; b.innerHTML = CMP_SVG; b.title = 'Compare with priors (Alt+G)'; };
      if (b) { look(); if (v.firstElementChild !== b) v.insertBefore(b, v.firstChild); continue; }
      b = document.createElement('span');
      b.className = 'vt-cmp'; b.setAttribute('role', 'button'); look();
      for (const ev of ['pointerdown', 'mousedown', 'dblclick', 'contextmenu']) b.addEventListener(ev, (e) => { e.stopPropagation(); if (ev !== 'contextmenu') e.preventDefault(); });
      b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); compareFrom(b); });
      v.insertBefore(b, v.firstChild);
    }
  }
  // A bar across the top of each view while a comparison is open: how long
  // before the current study each one was (the dates are read in memory
  // only), Drop on each prior (that prior goes and the next best one takes
  // its place). The current study's bar has Copy dates (the priors' dates, as
  // text for a report, put on the clipboard when pressed and nowhere else);
  // the view furthest right has Close all (the whole comparison).
  addStyle(`
    .vt-cmpbar { position: absolute; top: 0; left: 0; right: 0; height: 26px; z-index: 2147483001; display: flex; align-items: center; gap: 8px;
      padding: 0 6px 0 10px; box-sizing: border-box; background: linear-gradient(rgba(13, 18, 25, 0.96), rgba(13, 18, 25, 0.88));
      border-bottom: 1px solid ${C.line}; font: 500 12px/1 ${SANS}; color: ${C.text}; user-select: none; pointer-events: auto; }
    .vt-cmpbar .vt-cb-dot { width: 7px; height: 7px; border-radius: 50%; background: ${C.muted}; flex: none; }
    .vt-cmpbar.vt-cb-cur .vt-cb-dot { background: ${C.accent}; box-shadow: 0 0 0 3px ${C.accentSoft}; }
    .vt-cmpbar .vt-cb-mid { position: absolute; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 8px; pointer-events: none; }
    .vt-cmpbar .vt-cb-mid { max-width: calc(100% - 230px); }
    .vt-cmpbar .vt-cb-age { font-weight: 600; color: ${C.bright}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .vt-cmpbar .vt-cb-gap { flex: 1; }
    .vt-cmpbar button { all: unset; cursor: pointer; padding: 4px 9px; border-radius: 6px; color: ${C.soft}; font: 500 11.5px/1 ${SANS}; }
    .vt-cmpbar button:hover { background: ${C.hover}; color: ${C.bright}; }
    .vt-cmpbar button.vt-cb-close { color: ${C.dim}; }
    .vt-cmpbar button.vt-cb-done { color: ${C.accent}; }
    /* Co-register and Unlink: only while Shift is held, on priors. */
    .vt-cmpbar .vt-cb-reg, .vt-cmpbar .vt-cb-unlink { display: none; color: ${C.accent}; }
    html.vt-shift .vt-cmpbar:not(.vt-cb-cur) .vt-cb-reg, html.vt-shift .vt-cmpbar.vt-cb-linked .vt-cb-unlink { display: inline-block; }
    html.vt-creg [id^="FrameView"] { cursor: crosshair !important; }
    html.vt-creg [id^="FrameView"] * { cursor: crosshair !important; }
    [data-vt-cmpbar] .TLRegion_TO_IV, [data-vt-cmpbar] .TRRegion_TO_IV, [data-vt-cmpbar] .TCRegion_TO_IV { margin-top: 28px !important; }
    [data-vt-cmpbar] .vt-four { top: 40px; }
  `);
  function cmpAge(cur, st) {
    const a = new Date(stTime(cur)), b = new Date(stTime(st));
    if (isNaN(a) || isNaN(b)) return 'Prior';
    const d = (a - b) / 86400000, n = Math.abs(d), way = d >= 0 ? ' before' : ' after';
    if (n < 1) return 'Same day';
    if (n < 45) { const x = Math.round(n); return x + (x === 1 ? ' day' : ' days') + way; }
    if (n < 350) { const x = Math.round(n / 30.44); return x + (x === 1 ? ' month' : ' months') + way; }
    const y = n / 365.25, x = y < 10 ? Math.round(y * 2) / 2 : Math.round(y);
    return x + (x === 1 ? ' year' : ' years') + way;
  }
  // The priors shown, as text for a report: "MRIs from 23 Dec 2025,
  // 13 May 2024 and 5 Jan 2023" (newest first; one per study; grouped by
  // modality when they differ). Read when Copy dates is pressed; only the
  // text goes to the clipboard, nothing is kept or logged.
  const MOD_NAME = { MR: ['MRI', 'MRIs'], CT: ['CT', 'CTs'], CR: ['X-ray', 'X-rays'], DX: ['X-ray', 'X-rays'], DR: ['X-ray', 'X-rays'],
    US: ['Ultrasound', 'Ultrasounds'], PT: ['PET', 'PETs'], NM: ['Nuclear medicine study', 'Nuclear medicine studies'],
    MG: ['Mammogram', 'Mammograms'], XA: ['Angiogram', 'Angiograms'], RF: ['Fluoroscopy study', 'Fluoroscopy studies'] };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const NOT_IMAGES = /^(SR|PR|KO|OT|DOC|REG|SEG|RWV|AU|ECG)$/;
  function cmpModality(st, seriesKey) {
    const list = Array.isArray(st && st.series) ? st.series : [];
    const own = list.find((x) => x && x.uuid === seriesKey);
    const m = own && String(own.modality || '').toUpperCase();
    if (m && !NOT_IMAGES.test(m)) return m;
    const n = new Map();
    for (const x of list) { const k = x && String(x.modality || '').toUpperCase(); if (k && !NOT_IMAGES.test(k)) n.set(k, (n.get(k) || 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0] || '';
  }
  function cmpDatesText(V) {
    const mvm = tryq(() => V.MainViewModel.getInstance()), SI = V.StudyIdentifier, cur = tryq(() => V.StudyContext.currentStudy);
    if (!mvm || !SI) return '';
    const seen = new Map();
    for (const k of tryq(() => mvm.getFrameVMKeys()) || []) for (const t of tryq(() => mvm.getFrameViewModel(k).getTileViewModelArray()) || []) tryq(() => {
      const d = t.getTileModel().getImageData(), sid = d && d.imgInfo && d.imgInfo.studyId;
      const div = t.getTileView().getTileViewportDiv();
      if (!div || !div.getBoundingClientRect().width) return; // not on screen
      if (!sid || (cur && SI.isMatching(sid, cur.studyId)) || seen.has(cmpKey(sid))) return;
      const st = cmpStudy(V, sid), w = stWhen(st);
      if (w) seen.set(cmpKey(sid), { t: w.t, mod: cmpModality(st, d.seriesKey) });
    });
    const groups = new Map();
    const day = (t) => { const d = new Date(t); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); };
    for (const x of [...seen.values()].sort((a, b) => b.t - a.t)) {
      if (!groups.has(x.mod)) groups.set(x.mod, []);
      const g = groups.get(x.mod);
      if (!g.some((t) => day(t) === day(x.t))) g.push(x.t); // two studies on one day: the day once
    }
    const list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
    return [...groups].map(([mod, ts]) => {
      const nm = MOD_NAME[mod] || (mod ? [mod + ' study', mod + ' studies'] : ['Study', 'Studies']);
      return nm[ts.length > 1 ? 1 : 0] + ' from ' + list(ts.map(day));
    }).join('; ');
  }
  // Plain text to the clipboard (the page is https, so the clipboard is
  // there; an old browser gets a hidden text box copied instead).
  function copyText(text, done) {
    const old = () => {
      const was = document.activeElement, ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      if (was && was !== document.body && was.isConnected && typeof was.focus === 'function') try { was.focus(); } catch (e) { /* gone */ }
      done(ok);
    };
    try { navigator.clipboard.writeText(text).then(() => done(true), old); } catch (e) { old(); }
  }
  function cmpSend(V, m, pass) {
    const mvm = tryq(() => V.MainViewModel.getInstance());
    if (!mvm || !m) return;
    cmpPass = !!pass;
    try { mvm.notifyContainer(Object.assign({}, m, { studyIds: m.studyIds.slice() })); } catch (e) { /* the viewer said no */ }
    cmpPass = false;
  }
  function cmpClose(V) {
    if (cmpReopen || !tryq(() => compareOpen(V))) return;
    cmpDrop = null; cmpReopen = false; cmpGen++;
    if (cmpLast) cmpSend(V, cmpLast, true);
    for (const ms of [300, 1200]) setTimeout(cmpBars, ms);
  }
  // The series each view shows now (some may have been swapped by hand),
  // so the comparison reopens with them. Only series and study identifiers
  // are read; nothing is kept once the comparison is closed.
  function cmpRemember(V) {
    const mvm = tryq(() => V.MainViewModel.getInstance()), SI = V.StudyIdentifier, cur = tryq(() => V.StudyContext.currentStudy);
    if (!mvm || !SI || !cmpDrop || !cmpLast) return;
    const chosen = cmpDrop.chosen || (cmpDrop.chosen = new Map()), shown = new Map(), mine = new Set();
    for (const k of tryq(() => mvm.getFrameVMKeys()) || []) for (const t of tryq(() => mvm.getFrameViewModel(k).getTileViewModelArray()) || []) tryq(() => {
      const d = t.getTileModel().getImageData(), sid = d && d.imgInfo && d.imgInfo.studyId, uu = d && d.seriesKey;
      if (!sid || typeof uu !== 'string') return;
      if (SI.isMatching(sid, cmpLast.studyId)) { mine.add(uu); return; }
      if (cur && SI.isMatching(sid, cur.studyId)) return;
      const key = cmpKey(sid), was = shown.get(key);
      shown.set(key, was === undefined || was === uu ? uu : null);
    });
    // (a study showing two different series in two views is left to the matcher)
    for (const [key, uu] of shown) if (uu) chosen.set(key, uu);
    // The picked study's own view swapped to one other series: compare that
    // series from now on.
    if (mine.size === 1 && !mine.has(cmpLast.seriesId)) {
      const uu = [...mine][0], st = cmpStudy(V, cmpLast.studyId), sr = st && Array.isArray(st.series) && st.series.find((x) => x && x.uuid === uu);
      if (sr && typeof sr.dispName === 'string' && sr.dispName) { cmpLast.seriesId = uu; cmpLast.description = sr.dispName; cmpDrop.series = uu; }
    }
  }
  function cmpDropOne(V, id) {
    if (!cmpLast || !id || cmpReopen) return;
    if (!cmpDrop || cmpDrop.series !== cmpLast.seriesId) cmpDrop = { series: cmpLast.seriesId, keys: new Set() };
    cmpDrop.keys.add(cmpKey(id));
    // (the close goes as the comparison was opened; the reopen carries any swap)
    const shut = Object.assign({}, cmpLast, { studyIds: cmpLast.studyIds.slice() });
    cmpRemember(V);
    cmpReopen = true;
    const keepDrop = cmpDrop, last = cmpLast, gen = ++cmpGen;
    cmpSend(V, shut, true);
    setTimeout(cmpBars, 300);
    const t0 = Date.now();
    const fail = () => { cmpReopen = false; cmpDrop = null; cmpBars(); };
    let tries = 0;
    const again = () => {
      if (gen !== cmpGen) return;
      const H = V.LayoutHelper || {};
      if (!compareOpen(V) && H.viewerReady !== false && !H.isComparisonInProgress && !H.isSameSeriesComparisonInProgress) {
        cmpDrop = keepDrop; cmpSend(V, last, false); tries++;
        if (cmpBlocked) { fail(); toast('No other studies left to compare with.', 'centre'); return; }
        const t1 = Date.now();
        const check = () => {
          if (gen !== cmpGen) return;
          const H2 = V.LayoutHelper || {};
          if (compareOpen(V)) { cmpReopen = false; cmpBars(); return; }
          if (Date.now() - t1 < 2500) { setTimeout(check, 150); return; }
          if (H2.isComparisonInProgress || H2.isSameSeriesComparisonInProgress) setTimeout(() => { if (gen === cmpGen) { cmpReopen = false; cmpBars(); } }, 3000);
          else if (tries < 3) again();
          else fail();
        };
        setTimeout(check, 150);
        return;
      }
      if (Date.now() - t0 > 8000) { fail(); return; }
      setTimeout(again, 120);
    };
    setTimeout(again, 200);
  }
  let cmpWasOpen = false;
  // A frame given a bar back as it was (the position set only for the bar).
  const unbar = (f) => { f.removeAttribute('data-vt-cmpbar'); if (f.hasAttribute('data-vt-pos')) { f.removeAttribute('data-vt-pos'); f.style.removeProperty('position'); } };
  function cmpBars() {
    const V = isOn() && findNS(), open = !!V && !!tryq(() => compareOpen(V));
    // Off: a comparison opened meanwhile is the viewer's own.
    if (!V) cmpLast = null;
    if (!open) {
      if (creg) cregEnd('');
      for (const b of document.querySelectorAll('.vt-cmpbar')) b.remove();
      for (const f of document.querySelectorAll('[data-vt-cmpbar]')) unbar(f);
      if (cmpWasOpen && !cmpReopen) cmpDrop = null;
      cmpWasOpen = false;
      return;
    }
    cmpWasOpen = true;
    const mvm = tryq(() => V.MainViewModel.getInstance()), SC = V.StudyContext, SI = V.StudyIdentifier, cur = SC && SC.currentStudy;
    const live = new Set();
    let copyShown = false; // one Copy dates, on the current study's first view
    for (const k of tryq(() => mvm.getFrameVMKeys()) || []) for (const t of tryq(() => mvm.getFrameViewModel(k).getTileViewModelArray()) || []) {
      const div = tryq(() => t.getTileView().getTileViewportDiv()), fr = div && div.closest('[id^="FrameView"]');
      const id = tryq(() => t.getTileModel().getImageData().imgInfo.studyId);
      if (!fr || !id || !div.getBoundingClientRect().width || live.has(fr)) continue;
      live.add(fr);
      const isCur = !!(cur && tryq(() => SI.isMatching(cur.studyId, id)));
      const age = isCur ? 'Current study' : cmpAge(cur, cmpStudy(V, id));
      let b = fr.querySelector(':scope > .vt-cmpbar');
      if (!b) {
        b = document.createElement('div');
        b.className = 'vt-cmpbar';
        b.innerHTML = '<span class="vt-cb-mid"><span class="vt-cb-dot"></span><span class="vt-cb-age"></span></span><span class="vt-cb-gap"></span>' +
          '<button class="vt-cb-reg" title="Line this prior up with the current study: click a landmark in the current study, then the same landmark here">Co-register</button>' +
          '<button class="vt-cb-unlink" title="Stop scrolling this prior with the current study">Unlink</button>' +
          '<button class="vt-cb-drop" title="Drop this prior; the next best one takes its place">Drop</button>' +
          '<button class="vt-cb-copy" title="Copy the dates of the priors shown, as text for a report">Copy dates</button>' +
          '<button class="vt-cb-close" title="Close the comparison (Alt+G)">Close all</button>';
        for (const ev of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'pointermove', 'mousemove', 'touchstart', 'touchend', 'auxclick', 'dblclick', 'wheel', 'contextmenu']) b.addEventListener(ev, (e) => { e.stopPropagation(); if (!/contextmenu|wheel|move|touch/.test(ev)) e.preventDefault(); });
        b.addEventListener('click', (e) => {
          e.stopPropagation(); e.preventDefault();
          const W = findNS(); if (!W) return;
          if (e.target.closest('.vt-cb-close')) cmpClose(W);
          else if (e.target.closest('.vt-cb-drop') && b.vtId) cmpDropOne(W, b.vtId);
          else if (e.target.closest('.vt-cb-reg') && b.vtId) cregStart(W, b.vtId);
          else if (e.target.closest('.vt-cb-unlink') && b.vtId) { coreg.delete(cregKey(W, b.vtId)); cmpBars(); }
          else if (e.target.closest('.vt-cb-copy')) {
            const btn = b.querySelector('.vt-cb-copy'), text = cmpDatesText(W);
            const show = (msg) => { btn.textContent = msg; btn.classList.add('vt-cb-done'); clearTimeout(btn.vtT); btn.vtT = setTimeout(() => { btn.textContent = 'Copy dates'; btn.classList.remove('vt-cb-done'); }, 1500); };
            if (!text) show('No dates'); else copyText(text, (ok) => show(ok ? 'Copied' : 'Copy failed'));
          }
        });
        fr.appendChild(b);
      }
      b.vtId = isCur ? null : id;
      b.classList.toggle('vt-cb-cur', isCur);
      const linked = !isCur && coreg.has(cregKey(V, id));
      const ag = b.querySelector('.vt-cb-age'), agt = age + (linked ? ' · linked' : '');
      if (ag.textContent !== agt) ag.textContent = agt;
      b.classList.toggle('vt-cb-linked', linked);
      b.querySelector('.vt-cb-drop').style.display = isCur || !cmpLast ? 'none' : '';
      b.querySelector('.vt-cb-copy').style.display = isCur && !copyShown ? '' : 'none';
      if (isCur) copyShown = true;
      if (!fr.hasAttribute('data-vt-cmpbar')) { fr.setAttribute('data-vt-cmpbar', ''); if (getComputedStyle(fr).position === 'static') { fr.style.position = 'relative'; fr.setAttribute('data-vt-pos', ''); } }
    }
    for (const b of document.querySelectorAll('.vt-cmpbar')) if (!live.has(b.parentElement)) { b.parentElement && unbar(b.parentElement); b.remove(); }
    // Close all: on the view furthest right only (the top one if two are).
    let far = null, fr0 = null;
    for (const f of live) { const r = f.getBoundingClientRect(); if (!fr0 || r.right > fr0.right + 1 || (Math.abs(r.right - fr0.right) <= 1 && r.top < fr0.top)) { far = f; fr0 = r; } }
    for (const f of live) { const c = f.querySelector(':scope > .vt-cmpbar .vt-cb-close'); if (c) c.style.display = f === far ? '' : 'none'; }
  }
  // ---- Co-registration of priors: one landmark each ----------------------
  // Shift + Co-register on a prior's bar, then a click on a landmark in the
  // current study and a click on the same landmark in that prior. Each click
  // becomes a point in that study's patient coordinates (from where the
  // image's corners are on screen and the image's own position, direction
  // and pixel size, as in its header), and the difference between the two
  // is kept for that prior: every series of it then lines up with the
  // current study, in any plane. While a comparison is open, scrolling a
  // view moves each view of another linked study whose plane is the same
  // (within 30 degrees) to the slice through the same anatomy, a slice at a
  // time with the viewer's own next/previous slice. Views in other planes
  // are left alone. Links are kept in memory only (never stored), for this
  // current study, until the viewer window closes.
  const coreg = new Map();
  let creg = null;
  const cregKey = (V, priorId) => { const cur = tryq(() => V.StudyContext.currentStudy); return cmpKey(cur && cur.studyId) + '>' + cmpKey(priorId); };
  const nums = (v, n) => {
    let a = null;
    if (Array.isArray(v)) a = v.map(Number);
    else if (typeof v === 'string') a = v.split(/[\\,\s]+/).filter(Boolean).map(Number);
    else if (v && typeof v === 'object') a = [v.x, v.y, v.z].map(Number);
    return a && a.length >= n && a.slice(0, n).every(Number.isFinite) ? a.slice(0, n) : null;
  };
  // An image's place in its study: first pixel's centre, row and column
  // directions, pixel size (between rows, between columns), size, normal.
  function imgGeo(r) {
    if (!r) return null;
    const pos = nums(r.pos, 3), ps = nums(r.psize, 2), cos = nums(r.cos, 6);
    const rc = nums([r.rowCosX, r.rowCosY, r.rowCosZ], 3) || (cos && cos.slice(0, 3)), cc = nums([r.colCosX, r.colCosY, r.colCosZ], 3) || (cos && cos.slice(3, 6));
    const cols = +r.cols, rows = +r.rows;
    if (!pos || !ps || !rc || !cc || !(cols > 0) || !(rows > 0)) return null;
    const n = [rc[1] * cc[2] - rc[2] * cc[1], rc[2] * cc[0] - rc[0] * cc[2], rc[0] * cc[1] - rc[1] * cc[0]];
    const nl = Math.hypot(...n);
    if (!(nl > 0.5)) return null;
    return { pos, ps, rc, cc, cols, rows, n: n.map((x) => x / nl) };
  }
  const geoAt = (G, u, v) => [0, 1, 2].map((i) => G.pos[i] + G.rc[i] * u * G.ps[1] + G.cc[i] * v * G.ps[0]);
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // The views on screen: each with its study, image, slice index and the
  // series' images (only geometry and identifiers are read).
  function cregViews(V) {
    const mvm = tryq(() => V.MainViewModel.getInstance()), list = [];
    for (const k of tryq(() => mvm.getFrameVMKeys()) || []) for (const t of tryq(() => mvm.getFrameViewModel(k).getTileViewModelArray()) || []) tryq(() => {
      const div = t.getTileView().getTileViewportDiv();
      if (!div || !div.getBoundingClientRect().width) return;
      const d = t.getTileModel().getImageData(), info = d && d.imgInfo, sid = info && info.studyId;
      const G = imgGeo(info), j = t.getImageDataIndex();
      if (!sid || !G || typeof j !== 'number') return;
      list.push({ t, div, d, info, sid, G, j });
    });
    return list;
  }
  // The series' images in slice order, matched to the view's slice index.
  function cregStack(V, w) {
    const st = cmpStudy(V, w.sid), sr = st && Array.isArray(st.series) && st.series.find((x) => x && x.uuid === w.d.seriesKey);
    const ims = sr && Array.isArray(sr.images) ? sr.images : null;
    if (!ims || ims.length < 2) return null;
    const at = ims.findIndex((x) => x && x.iuid === w.info.iuid);
    if (at < 0) return null;
    // One plane only, positions in order along it (no mixed-plane localisers).
    const d = [];
    for (let k = 0; k < ims.length; k++) {
      const G = imgGeo(ims[k]);
      if (!G || Math.abs(dot3(G.n, w.G.n)) < 0.999) return null;
      d.push(dot3(G.pos, w.G.n));
    }
    const steps = d.slice(1).map((x, k) => x - d[k]);
    if (!(steps.every((x) => x > 0) || steps.every((x) => x < 0))) return null;
    const gap = steps.map(Math.abs).sort((a, b) => a - b)[steps.length >> 1];
    return { ims, shift: w.j - at, gap };
  }
  // A click in a view: its point in that study's patient coordinates.
  function cregPoint(w, clientX, clientY) {
    const tr = tryq(() => w.d.getTransformation());
    const L = nums(tr && tr.imageLeftTopInViewport, 2), R = nums(tr && tr.imageRightTopInViewport, 2), B = nums(tr && tr.imageLeftBottomInViewport, 2);
    if (!L || !R || !B) return null;
    const r = w.div.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
    const ax = R[0] - L[0], ay = R[1] - L[1], bx = B[0] - L[0], by = B[1] - L[1], det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return null;
    const a = ((x - L[0]) * by - (y - L[1]) * bx) / det, b = (ax * (y - L[1]) - ay * (x - L[0])) / det;
    if (a < -0.02 || a > 1.02 || b < -0.02 || b > 1.02) return null;
    return geoAt(w.G, a * w.G.cols - 0.5, b * w.G.rows - 0.5);
  }
  function cregStart(V, priorId) {
    creg = { priorId, step: 1, Xc: null };
    document.documentElement.classList.add('vt-creg');
    toast('Click a landmark in the current study (Esc to cancel)', 'centre');
  }
  function cregEnd(msg) {
    creg = null;
    document.documentElement.classList.remove('vt-creg');
    if (msg) toast(msg, 'centre');
    cmpBars();
  }
  // The landmark clicks are taken at the pointer press, before anything
  // else sees them: stopping it there also stops the mouse press and
  // release that would follow (so no window/level or measurement starts);
  // the click that still follows is dropped too.
  let cregEat = 0;
  window.addEventListener('pointerdown', (e) => {
    if (!creg || e.button !== 0) return;
    const V = isOn() && findNS();
    if (!V || !tryq(() => compareOpen(V))) { cregEnd(''); return; }
    const w = cregViews(V).find((x) => x.div.contains(e.target));
    if (!w) return; // the bars and the rest of the page work as usual
    e.preventDefault(); e.stopImmediatePropagation(); cregEat = Date.now() + 1000;
    const cur = tryq(() => V.StudyContext.currentStudy), SI = V.StudyIdentifier;
    const isCur = !!(cur && tryq(() => SI.isMatching(cur.studyId, w.sid))), isPrior = !!tryq(() => SI.isMatching(creg.priorId, w.sid));
    const X = cregPoint(w, e.clientX, e.clientY);
    if (creg.step === 1) {
      if (!isCur) { toast('First click the landmark in the current study', 'centre'); return; }
      if (!X) { toast('Click on the image itself', 'centre'); return; }
      creg.Xc = X; creg.step = 2;
      toast('Now click the same landmark in this prior', 'centre');
      return;
    }
    if (!isPrior) { toast(isCur ? 'Now click the same landmark in the prior' : 'Click the landmark in the prior you chose', 'centre'); return; }
    if (!X) { toast('Click on the image itself', 'centre'); return; }
    coreg.set(cregKey(V, creg.priorId), [0, 1, 2].map((i) => creg.Xc[i] - X[i]));
    cregLast = new WeakMap(); cregAim = null;
    cregEnd('Linked: this prior now scrolls with the current study');
  }, true);
  for (const ev of ['mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) window.addEventListener(ev, (e) => {
    if (Date.now() < cregEat && e.button === 0) { e.preventDefault(); e.stopImmediatePropagation(); if (ev === 'click' || ev === 'dblclick') cregEat = 0; }
  }, true);
  window.addEventListener('keydown', (e) => { if (creg && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); cregEnd('Co-registration cancelled'); } }, true);

  // Keeping linked views together. The view that moved is the one under
  // the mouse (wheel, drag or keys there); views moved by the script, or
  // by the viewer in step with it, are not followed back.
  let cregLast = new WeakMap(), cregHover = null, cregUserAt = 0, cregQuiet = 0, cregStepAt = 0;
  // What the sync did lately (counts and yes/no only), for vtCR() in the
  // console; and each view's recent step directions, to catch a fight.
  const cregLog = [], cregDirs = new WeakMap();
  const cregNote = (x) => { cregLog.push(new Date().toTimeString().slice(0, 8) + ' ' + x); if (cregLog.length > 60) cregLog.shift(); };
  try { window.vtCR = () => { console.log('co-registration sync, last ' + cregLog.length + ' events\n' + cregLog.join('\n')); return cregLog.length; }; } catch (e) { /* no console hook */ }
  // Per view: images crossed by one next-slice step (measured), the steps
  // just sent, and the place the views were last sent to (for up to three
  // corrections once the steps have landed).
  const cregGain = new WeakMap(), cregPend = new WeakMap();
  let cregAim = null;
  const cregMark = (e) => { const t = e.target; cregHover = t && t.closest ? t.closest('[id^="FrameView"]') : null; if (e.type !== 'mousemove' || e.buttons) cregUserAt = Date.now(); };
  for (const ev of ['mousemove', 'wheel', 'mousedown', 'keydown']) window.addEventListener(ev, cregMark, { capture: true, passive: true });
  function cregSync() {
    if (!coreg.size || creg) return;
    const V = isOn() && findNS();
    if (!V || !tryq(() => compareOpen(V))) { cregLast = new WeakMap(); cregAim = null; return; }
    const views = cregViews(V), SI = V.StudyIdentifier, cur = tryq(() => V.StudyContext.currentStudy);
    if (!cur) return;
    const offOf = (w) => tryq(() => SI.isMatching(cur.studyId, w.sid)) ? [0, 0, 0] : coreg.get(cregKey(V, w.sid)) || null;
    // Just after the script's own steps (the viewer may move linked views
    // in step): wait, and look at what changed once things have settled.
    if (Date.now() < cregQuiet) return;
    // Views the script stepped last time: how far did one step really go?
    // (On a thick-slice display one next-slice step may cross several
    // images of the series underneath.)
    // A move you made since the script's last steps (wheel, key or drag);
    // the viewer's own linked scrolling may also move views in answer to
    // the script's steps: those are not followed.
    const yours = cregUserAt > cregStepAt && Date.now() - cregUserAt < 1000;
    const pended = new Set();
    for (const w of views) {
      const pd = cregPend.get(w.t);
      if (!pd) continue;
      if (yours && cregHover && cregHover.contains(w.div)) { cregPend.delete(w.t); continue; } // yours wins
      cregPend.delete(w.t); pended.add(w.t);
      const moved = w.j - pd.from;
      if (moved && Math.sign(moved) === Math.sign(pd.steps)) {
        const g = Math.min(20, Math.max(0.2, Math.abs(moved) / Math.abs(pd.steps)));
        cregGain.set(w.t, g);
        cregNote('view ' + views.indexOf(w) + ': ' + Math.abs(pd.steps) + ' steps moved ' + Math.abs(moved) + ' images (' + g.toFixed(1) + ' a step)');
      } else cregNote('view ' + views.indexOf(w) + ': ' + Math.abs(pd.steps) + ' steps moved ' + moved + ' images');
    }
    let lead = null;
    for (const w of views) {
      const was = cregLast.get(w.t);
      if (was !== undefined && was !== w.j && !pended.has(w.t)) {
        if (yours && cregHover && cregHover.contains(w.div)) lead = w;
        else cregNote('view ' + views.indexOf(w) + ' moved ' + (w.j - was) + ' slices, not by you: not followed');
      }
    }
    for (const w of views) cregLast.set(w.t, w.j);
    if (lead) {
      const O = offOf(lead);
      if (!O) return;
      cregNote('you moved view ' + views.indexOf(lead));
      // The middle of the leading slice, in the current study's coordinates.
      cregAim = { Pc: geoAt(lead.G, lead.G.cols / 2, lead.G.rows / 2).map((x, i) => x + O[i]), n: lead.G.n, sid: lead.sid, tries: 0 };
    } else if (!cregAim || cregAim.tries >= 3 || yours) { if (yours && cregAim) cregAim.tries = 3; return; }
    else cregAim.tries++; // a correction, once the last steps have landed
    const aim = cregAim;
    const eh = tryq(() => V.MainViewModel.getInstance().getEventHandler()), A = V.ActionMessageType, VT = V.ViewType;
    if (!eh || !A || !VT) return;
    let stepped = false;
    for (const w of views) {
      if (tryq(() => SI.isMatching(w.sid, aim.sid))) continue;
      const Ow = offOf(w);
      if (!Ow || Math.abs(dot3(w.G.n, aim.n)) < 0.866) continue;
      const S = cregStack(V, w);
      if (!S) continue;
      const P = aim.Pc.map((x, i) => x - Ow[i]);
      let best = -1, bd = Infinity;
      S.ims.forEach((im, k) => { const p = nums(im && im.pos, 3); if (p) { const dd = Math.abs(dot3(w.G.n, [P[0] - p[0], P[1] - p[1], P[2] - p[2]])); if (dd < bd) { bd = dd; best = k; } } });
      if (best < 0 || bd > S.gap * 1.5) { if (lead) cregNote('view ' + views.indexOf(w) + ': outside its stack by ' + bd.toFixed(0) + ' mm'); continue; } // outside this stack
      const want = best + S.shift, diff = want - w.j, g = cregGain.get(w.t) || 1;
      // Close enough: within about half of one of its steps.
      if (Math.abs(diff) < Math.max(1, g * 0.6)) continue;
      const steps = Math.sign(diff) * Math.min(80, Math.max(1, Math.round(Math.abs(diff) / g)));
      cregNote('view ' + views.indexOf(w) + ': at ' + w.j + ', wants ' + want + (lead ? '' : ' (correction)') + ', ' + Math.abs(steps) + ' steps (nearest slice ' + bd.toFixed(1) + ' mm off, spacing ' + S.gap.toFixed(1) + ' mm)');
      // Pushed back and forth: stop, rather than scroll on and on.
      const dirs = (cregDirs.get(w.t) || []).filter((x) => Date.now() - x.at < 4000);
      dirs.push({ at: Date.now(), s: Math.sign(steps) });
      cregDirs.set(w.t, dirs);
      const flips = dirs.slice(1).filter((x, k) => x.s !== dirs[k].s).length;
      if (flips >= 5) {
        for (const k of [...coreg.keys()]) if (k.endsWith('>' + cmpKey(w.sid)) || k.endsWith('>' + cmpKey(aim.sid))) coreg.delete(k);
        cregAim = null;
        cregNote('view ' + views.indexOf(w) + ' kept being pushed back and forth: unlinked');
        toast('Co-registration stopped: the views kept pulling against each other. Is the viewer\'s own IntelliScroll on between them?', 'centre');
        cmpBars();
        return;
      }
      const act = steps > 0 ? A.NextSlice : A.PrevSlice;
      for (let i = 0; i < Math.abs(steps); i++) tryq(() => eh.executeActionByType(act, VT.Tile, null, null, w.t));
      cregPend.set(w.t, { from: w.j, steps });
      stepped = true;
    }
    if (stepped) { cregQuiet = Date.now() + 300; cregStepAt = Date.now(); }
  }
  setInterval(cregSync, 100);

  // The SR/PDF button does nothing for a study with no structured report or
  // PDF, so it looks switched off there. Only the series' type codes are
  // checked; nothing else about the study is read.
  const SR_PDF = /^1\.2\.840\.10008\.5\.1\.4\.1\.1\.(88|104)\./;
  const srIcon = () => {
    const b = document.getElementById('Lm_OpenDicomSR_PDF');
    if (!b) return;
    let none = false;
    try {
      // With more than one study open the button may act on another one.
      const many = document.querySelectorAll('.SP_StudyBox_L').length > 1 ||
        ((findNS().ReportViewModel || {}).selectedStudies || []).length > 1;
      const st = many ? null : findNS().StudyContext.currentStudy;
      if (st && Array.isArray(st.series) && Array.isArray(st.nonImageSeries) && st.series.length) {
        none = ![...st.series, ...st.nonImageSeries].some((x) => x && SR_PDF.test(String(x.sopClassUid || '')));
      }
    } catch (e) { /* viewer not ready */ }
    // The series lists can fill in over a few seconds, so it waits until the
    // answer has held for three checks in a row before switching it off.
    b.vtNoneTicks = none ? (b.vtNoneTicks || 0) + 1 : 0;
    if (b.vtNoneTicks >= 3) b.dataset.vtNone = '1'; else delete b.dataset.vtNone;
  };
  // The docked panel's study box ends level with the thumbnails beside it.
  const studyBoxFit = () => {
    for (const bx of document.querySelectorAll('#ThmPaneM_SP_LM .SP_StudyBox_SNA')) {
      if (!skinOn) { if (bx.dataset.vtFit) { bx.style.removeProperty('height'); delete bx.dataset.vtFit; } continue; }
      const b = bx.getBoundingClientRect();
      if (!b.height) continue;
      const row = bx.closest('.SP_StudyContainer_L');
      if (!row) continue;
      const w = [...row.querySelectorAll('.SP_ThumbnailWrapper')].map((e) => e.getBoundingClientRect()).find((r) => r.height && r.left >= b.right - 1);
      if (!w) continue;
      const h = Math.round(w.bottom - b.top);
      if (h > 40 && h < 400 && Math.abs(h - b.height) >= 1) { bx.style.setProperty('height', h + 'px', 'important'); bx.dataset.vtFit = '1'; }
    }
  };
  setInterval(() => { placeSkinBtn(); alignSkinBtn(); studyBoxFit(); srIcon(); if (!cmpDone) cmpDone = !!patchCompare(); if (!matchDone) matchDone = !!patchCompareMatch(); compareIcons(); cmpBars(); }, 1000);
  setInterval(reportPage, 100);
  // After a study is closed the viewer greys out nearly its whole toolbar.
  // Study search and Back stay usable then (Frank, 2026-12-15: search must
  // stay available; tested on the empty viewer). Only these two are
  // switched back on. There are two ways a study closes: the
  // viewer's own close sets a "study closed" mark; a close from another
  // window (authorising a report) sets no mark, but leaves a blank study
  // with no context. Both end as soon as the next study starts to load, so
  // nothing comes on during a load (or while the page starts or reloads).
  // Back with no study open reopens the last one in the history, so it
  // comes on when the history has any place set (only that number is read).
  // The viewer sets every button afresh when the next study loads.
  // History is left to the viewer, which greys it out when it cannot work
  // (its list opens in another window, which may not be there); it is
  // hidden then, not just dim (Frank, 2026-12-15).
  const NAV_IDS = ['Lm_Search_Studies', 'Lm_Back'];
  const histSheet = addStyle('#Base0_TB_LM #Lm_History:disabled { display: none !important; }');
  const studyClosed = (V) => tryq(() => {
    const L = V.LayoutManager.instance;
    if (L.isStudyClosed === true) return true;
    return L.initialized === true && V.LayoutManager.contextGuid === null &&
      V.Settings.IS_RELOADING !== true && L.studyId.studyInstanceId === V.StudyConstants.BLANK_STUDYID;
  }) === true;
  const keepNav = () => {
    const media = isOn() ? 'all' : 'not all';
    if (histSheet.media !== media) histSheet.media = media;
    const V = isOn() && findNS();
    if (!V || !studyClosed(V)) return;
    if (tryq(() => V.StudyContext.isCurrentStudyValid()) !== false) return;
    const backOk = tryq(() => parseInt(V.DCM.getValue(V.DCMKeys.TIME_WARP_INDEX), 10) >= 0) === true;
    for (const id of NAV_IDS) {
      if (id === 'Lm_Back' && !backOk) continue;
      const b = document.getElementById(id);
      if (!b || !(b.disabled || b.classList.contains('disabled'))) continue;
      b.disabled = false; b.classList.remove('disabled');
    }
  };
  setInterval(keepNav, 300);
  // ---- Steady window, zoom and pan ------------------------------------------
  // During these drags the viewer measures each step from where the button
  // was pressed, and relies on its helper to put the cursor back there
  // after every step. When the helper stops doing so, each step counts the
  // whole distance again and the drag runs away (probe 51, 2026-12-21:
  // 19 to 38 times the mouse's movement). The viewer can instead use the
  // browser's own pointer lock for them (its own option, off here), which
  // measures each step by itself; switching that on cured it (test 50).
  // Done by answering yes for these six drag modes in the viewer's own
  // check, and only while the feature is on; any other answer is the
  // viewer's. Speed: Frank found it fine as it is (2026-12-21).
  // The six mode numbers are taken when the answer is put in, so it does
  // not depend on finding the viewer during a drag. Taken off, the
  // viewer's own check is put back exactly as it was.
  let lockF = null, lockOrig = null, lockOwn = false, lockModes = [], lockReady = false;
  const lockMine = function (mode) {
    if (lockModes.includes(mode)) return true;
    return lockOrig.apply(this, arguments);
  };
  const lockOff = () => {
    if (lockF && lockF.shouldUseNativePtrLock === lockMine) {
      if (lockOwn) lockF.shouldUseNativePtrLock = lockOrig; else delete lockF.shouldUseNativePtrLock;
    }
    lockF = null;
  };
  function syncLock() {
    if (!lockReady) return;
    if (!want('lock')) { lockOff(); return; }
    const V = findNS();
    const F = V && tryq(() => V.EventFilter.getInstance());
    if (!F || typeof F.shouldUseNativePtrLock !== 'function' || F.shouldUseNativePtrLock === lockMine) return;
    const M = V.UIModeType;
    const modes = M ? [M.IntWL, M.IntZoom, M.IntPan, M.DMBwin, M.DMBzoom, M.DMBpan].filter((m) => typeof m === 'number') : [];
    if (modes.length !== 6) return;
    lockOff();
    lockModes = modes;
    lockOwn = Object.prototype.hasOwnProperty.call(F, 'shouldUseNativePtrLock');
    lockOrig = F.shouldUseNativePtrLock;
    F.shouldUseNativePtrLock = lockMine;
    lockF = F;
  }
  lockReady = true;
  setInterval(syncLock, 1000);
  syncLock();
  window.addEventListener('keydown', (e) => {
    if (!(e.altKey && e.shiftKey && e.code === 'KeyL') || e.repeat) return;
    e.preventDefault();
    toggleFeature('skin');
  }, true);
})();
