/* =========================================
   LOGIQUE PRINCIPALE — ÉDITION ÉCLIPSE
   ========================================= */
if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

let items = [];
let sharedPlannings = [];
let sharedDocs = [];
let sharedDocsLoaded = false;
let sharedDocsLoadPromise = null;
let invites = [];
let userProfile = { uid: '', email: '', role: 'user' };
let settings = { ...DEFAULT_SETTINGS };
let isRegistering = false;
let isSavingTime = false;
let isSavingClaim = false;
let isSavingCibtp = false;
let isPlanViewerCollapsed = false;
let isReportAccessOpen = false;
let currentPlanId = null;
let editingTimeId = null;
let planZoomPct = 100;
let currentPayId = null;
let currentDocId = null;
let currentLocalModalId = null;
let planLoadSeq = 0;
let docLoadSeq = 0;
let payLoadSeq = 0;
let localModalSeq = 0;
let initAppSeq = 0;
let weekOffset = 0;
let annualOffset = 0;
let cibtpYearOffset = 0;
let travelYear = new Date().getFullYear();
let travelSiteSeq = 0;
const travelSaveQueues = new Map();
let calOffset = 0;
let calWeekMode = false;
let calWeekOffset = 0;
let selectedCalDate = '';
let currentPdfUrl = null;
let currentPdfPageUrl = null;
let currentPlanPdfUrl = null;
let currentPayPdfUrl = null;
let currentLocalModalUrl = null;
let currentLocalModalPageUrl = null;
let leaveMailText = '';
let sigDown = false;
let sigInk = false;
let uploadedSigDataUrl = '';
let sigSource = 'draw';
let draft30 = [];
let activeClaimId = null;
let cmpLoadSeq = 0;
let weekSiteSeq = 0;
let siteCodeAutoSeq = 0;
const planSiteCache = new Map();
const openArchiveFolders = new Set();

const REPORT_OK_BADGE = '<span class="report-ok" title="Rapport journalier enregistré"><svg class="report-ok-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.3 2.3 4.7-5.1"/></svg>Rapport enregistré</span>';
const NON_WORKED_TYPES = ['Congé', 'Congé payé', 'Congé sans solde', 'Absence non rémunérée'];
const BUG_REPORT_EMAIL = 'maxime.degraeve@fs-signaling.fr';
const EMAILJS_CONFIG = {
  publicKey: 'WWNXpQO3HVxyalmUg',
  serviceId: 'service_vhzhtvh',
  templateId: 'template_bbboe5f'
};

const $ = (id) => document.getElementById(id);
const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
const setVal = (id, val) => { const el = $(id); if (el) el.value = val; };
const isAdmin = () => userProfile?.role === 'admin';
const isValidSigDataUrl = (url) => typeof url === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url);

async function loadPdfDocument(file) {
  return pdfjsLib.getDocument({
    data: await file.arrayBuffer(),
    verbosity: pdfjsLib.VerbosityLevel?.ERRORS ?? 0
  }).promise;
}

function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function jsArg(val) {
  return esc(JSON.stringify(String(val ?? '')));
}

// §5.4 : arrondi au centime dès la production des montants (les totaux sont
// ensuite calculés sur des valeurs arrondies : plus d'écart d'1 centime
// entre la somme des lignes affichées et le total affiché).
function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// §5.3 : coefficient « net estimé » (part du brut) — réglable dans
// Paramètres (settings.netCoef), plus de 0,75 codé en dur.
function netCoef() {
  const n = Number(settings?.netCoef);
  return Number.isFinite(n) && n > 0 && n <= 1 ? n : (DEFAULT_SETTINGS.netCoef || 0.75);
}

// §10.2 : défaut unique pour les taux — DEFAULT_SETTINGS fait foi, et une
// valeur réglée à 0 reste 0 (les anciens `|| 84` / `|| 17` affichaient 84/17
// sur certains écrans et 0 dans le calcul de paie).
function settingOrDefault(key) {
  const v = Number(settings?.[key]);
  return Number.isFinite(v) ? v : DEFAULT_SETTINGS[key];
}

// §1.4 : assainissement du HTML de l'éditeur de rapport avant stockage et
// avant impression — liste blanche de balises, aucun script.
// Point 34 (B5) : l'éditeur riche produit sa mise en forme via
// styleWithCSS (spans stylés pour la couleur, le surlignage, le barré ;
// alignements en style="") — l'ancien filtre déroulait tout, et le PDF
// imprimé perdait couleurs, surlignage, barré et alignements. On conserve
// désormais un attribut style FILTRÉ (liste blanche stricte de propriétés
// et de valeurs ci-dessous) ; tout le reste — autres attributs, balises
// actives, url(), expression() — reste neutralisé.
const REPORT_ALLOWED_TAGS = new Set(['H2', 'H3', 'P', 'UL', 'OL', 'LI', 'B', 'I', 'U', 'BR', 'STRONG', 'EM', 'SPAN', 'S', 'STRIKE', 'DIV']);
const REPORT_DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'LINK', 'META', 'TITLE', 'NOSCRIPT', 'SVG', 'MATH', 'VIDEO', 'AUDIO', 'SOURCE', 'IMG']);
const REPORT_COLOR_VALUE = /^(?:#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)|hsla?\(\s*\d{1,3}(?:\.\d+)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/;
function sanitizeReportStyle(styleText) {
  const kept = [];
  for (const decl of String(styleText || '').split(';')) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim().toLowerCase();
    if (!value || /url\s*\(|expression\s*\(|javascript:|[<>{}\\]/.test(value)) continue;
    if ((prop === 'color' || prop === 'background-color') && REPORT_COLOR_VALUE.test(value)) {
      kept.push(`${prop}: ${value}`);
    } else if (prop === 'text-align' && /^(?:left|right|center|justify|start|end)$/.test(value)) {
      kept.push(`${prop}: ${value}`);
    } else if ((prop === 'text-decoration' || prop === 'text-decoration-line') && /^(?:none|underline|line-through|underline line-through|line-through underline)$/.test(value)) {
      kept.push(`text-decoration: ${value}`);
    } else if (prop === 'font-weight' && /^(?:normal|bold|bolder|lighter|[1-9]00)$/.test(value)) {
      kept.push(`${prop}: ${value}`);
    } else if (prop === 'font-style' && /^(?:normal|italic|oblique)$/.test(value)) {
      kept.push(`${prop}: ${value}`);
    }
  }
  return kept.join('; ');
}
function sanitizeReportHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');
  const walk = (node) => {
    let child = node.firstChild;
    while (child) {
      const next = child.nextSibling;
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (REPORT_DROP_TAGS.has(child.tagName)) {
          // Balise active : supprimée AVEC son contenu (un <script>
          // glissé dans une balise déroulée ne doit pas survivre).
          child.remove();
        } else if (!REPORT_ALLOWED_TAGS.has(child.tagName)) {
          walk(child);
          child.replaceWith(...child.childNodes);
        } else {
          const safeStyle = child.getAttribute('style') ? sanitizeReportStyle(child.getAttribute('style')) : '';
          for (const attr of [...child.attributes]) child.removeAttribute(attr.name);
          if (safeStyle) child.setAttribute('style', safeStyle);
          walk(child);
        }
      } else if (child.nodeType !== Node.TEXT_NODE) {
        child.remove();
      }
      child = next;
    }
  };
  walk(tpl.content);
  return tpl.innerHTML;
}

// §2.1 : après une écriture, ne relire que le kind touché.
async function refreshItemsKind(kind) {
  if (!kind) {
    items = await getAllItems();
    return;
  }
  const fresh = await getItemsByKind(kind);
  items = [...items.filter((x) => x.kind !== kind), ...fresh];
}

// §3.6 : échec cloud d'un fichier privé = message visible, uniforme pour
// les bulletins, documents administratifs et fichiers chantier.
function notifyPrivateCloudFailure(label, err) {
  console.warn(`Synchronisation cloud (${label}) impossible, copie locale conservée :`, err);
  alert(`⚠ ${label} : le fichier est conservé sur cet appareil, mais la synchronisation cloud a échoué (connexion ?). Il partira automatiquement lors d'un prochain envoi connecté — en attendant, ne vide pas le cache du navigateur sur cet appareil.`);
}

// §6.2 : corbeille des pointages dédupliqués (restauration possible).
function dedupTrashKey() {
  return `mep_dedup_trash_${currentUser?.uid || ''}`;
}
function readDedupTrash() {
  try {
    const list = JSON.parse(localStorage.getItem(dedupTrashKey()) || '[]');
    return Array.isArray(list) ? list : [];
  } catch (err) {
    return [];
  }
}
window.restoreDedupTrash = async () => {
  const trash = readDedupTrash();
  const entries = trash.flatMap((t) => t.entries || []);
  if (!entries.length) {
    alert('Aucun pointage en corbeille.');
    return;
  }
  if (!confirm(`Restaurer ${entries.length} pointage(s) supprimé(s) comme doublons ? Ils réapparaîtront avec de nouveaux identifiants.`)) return;
  try {
    await importItemsBatch(entries, false);
    localStorage.removeItem(dedupTrashKey());
    items = await getAllItems();
    renderAll();
    updateSyncStatusUI();
    alert(`${entries.length} pointage(s) restauré(s).`);
  } catch (err) {
    console.error(err);
    alert(`Restauration impossible : ${err.message || err}`);
  }
};

// §3.4/§4.3 : état de synchronisation visible dans Paramètres.
window.__MEP_SYNC_STATUS = window.__MEP_SYNC_STATUS || null;
async function updateSyncStatusUI() {
  const el = $('syncStatusBox');
  if (!el) return;
  const st = window.__MEP_SYNC_STATUS || {};
  const trashCount = readDedupTrash().reduce((n, t) => n + (t.entries?.length || 0), 0);
  let storageLine = '';
  try {
    const est = await getLocalStorageEstimate();
    if (est && est.quota) {
      storageLine = `<br>Stockage local de cet appareil : ${(est.usage / 1048576).toFixed(1)} Mo utilisés sur ${(est.quota / 1073741824).toFixed(1)} Go disponibles.`;
    }
  } catch (err) { /* estimation indisponible : ligne omise */ }
  const parts = [];
  parts.push(st.orphans ? `⚠ ${st.orphans} fichier(s) présent(s) sur cet appareil ne correspondent plus à un élément du site : ils ne sont PAS dans le cloud et disparaîtront si le cache du navigateur est vidé.` : '✓ Aucun fichier local orphelin détecté.');
  if (st.failed) parts.push(`⚠ ${st.failed} fichier(s) n'ont pas pu être envoyés dans le cloud au dernier contrôle (réessaie connecté).`);
  if (st.pendingDeletions) parts.push(`⚠ ${st.pendingDeletions} suppression(s) en ligne en attente de reconnexion.`);
  if (!st.orphans && !st.failed && !st.pendingDeletions) parts.push('✓ Tous les fichiers privés connus sont synchronisés dans le cloud.');
  if (trashCount) parts.push(`🗑 ${trashCount} pointage(s) supprimé(s) automatiquement comme doublons sont en corbeille : <button type="button" onclick="restoreDedupTrash()">Les restaurer</button>`);
  el.innerHTML = parts.join('<br>') + storageLine;
}
window.retryPrivateSync = async () => {
  try {
    await replayPendingPrivateDeletions();
    const mig = await migrateLocalPrivateFilesToCloud(items.map((x) => x.id));
    window.__MEP_SYNC_STATUS = {
      orphans: mig.orphans?.length || 0,
      failed: mig.failed?.length || 0,
      pendingDeletions: readPendingPrivateDeletions().length
    };
    updateSyncStatusUI();
    alert(mig.uploaded ? `${mig.uploaded} fichier(s) envoyé(s) dans le cloud.` : 'Contrôle terminé : rien de nouveau à envoyer.');
  } catch (err) {
    alert(`Synchronisation impossible pour le moment : ${err.message || err}`);
  }
};

function safeCmp(a, b) {
  return String(a || '').localeCompare(String(b || ''));
}

function capitalizeFirst(str) {
  const s = String(str ?? '').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

function normalizeText(text) {
  return String(text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function accentInsensitivePattern(term) {
  const map = {
    a: '[aàâä]', e: '[eéèêë]', i: '[iîï]', o: '[oôö]', u: '[uùûü]', c: '[cç]', y: '[yÿ]'
  };
  return normalizeText(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[aeioucy]/g, (ch) => map[ch] || ch);
}

function highlightExcerpt(rawText, terms) {
  const valid = [...new Set(terms.filter((t) => t.length >= 2))].sort((a, b) => b.length - a.length);
  if (!valid.length) return esc(rawText);
  const re = new RegExp(valid.map(accentInsensitivePattern).join('|'), 'gi');
  let out = '';
  let last = 0;
  for (const m of rawText.matchAll(re)) {
    const idx = m.index ?? 0;
    if (idx > last) out += esc(rawText.slice(last, idx));
    out += `<mark style="background:#f0be95;color:#1c140e;padding:0 3px;border-radius:4px;">${esc(m[0])}</mark>`;
    last = idx + m[0].length;
  }
  if (last < rawText.length) out += esc(rawText.slice(last));
  return out;
}

function parseDecimal(val, fallback = 0) {
  const n = Number(String(val ?? '').trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

function fixPdfEncoding(text) {
  const hasBrokenAccents = /[a-zA-Z][ÈËÍÓÙÁ‚]|[a-zA-Z]í[a-zA-Z]| ‡ /.test(text);
  if (!hasBrokenAccents) return text;
  const map = {
    '‡': 'à', '‚': 'â', 'È': 'é', 'Ë': 'è', 'Í': 'ê', 'Î': 'ë',
    'Ó': 'î', 'Ô': 'ï', 'Ù': 'ô', '˘': 'ù', '˚': 'û', '¸': 'ü',
    'Á': 'ç', '¿': 'À', '¬': 'Â', '…': 'É', '«': 'Ç', 'í': '’',
    'ì': '“', 'î': '”', '´': '«', 'ª': '»', '∞': '°', 'ñ': '–',
    'ó': '—', 'ú': 'œ', 'Ä': '€'
  };
  return text.replace(/[‡‚ÈËÍÓÙÁÎÔ˘˚¸¿¬…«íìî´ª∞ñóúÄ]/g, (c) => map[c] || c);
}

function money(val) {
  return (Number(val) || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}

function signedMoney(val) {
  const n = Math.abs(Number(val) || 0) < 0.005 ? 0 : Number(val);
  return `${n > 0 ? '+' : ''}${money(n)}`;
}

function hoursLabel(h) {
  const m = Math.round((Number(h) || 0) * 60);
  return `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`;
}

function calcDuration(a, b) {
  if (!a || !b) return 0;
  const [h1, m1] = a.split(':').map(Number);
  const [h2, m2] = b.split(':').map(Number);
  let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (diff < 0) diff += 1440;
  return Math.max(0, diff / 60);
}

function addMonths(ym, count) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + count, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function endOfMonthIso(ym) {
  if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return '';
  const [y, m] = ym.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function monthOf(d) { return (d || '').slice(0, 7); }

function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function plusDays(v, n) {
  const d = new Date(`${v}T12:00:00`);
  d.setDate(d.getDate() + n);
  return isoDate(d);
}

function mondayOf(v) {
  const d = new Date(`${v}T12:00:00`);
  return plusDays(v, -((d.getDay() + 6) % 7));
}

function formatDateSlash(iso) {
  if (!iso || !iso.includes('-')) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function getISOWeek(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T12:00:00`);
  if (isNaN(d)) return '';
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
  return `Semaine ${weekNo}`;
}

function dateFR(v) {
  return v ? new Date(`${v}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Date à renseigner';
}

function monthLabelFR(ym) {
  return ym ? capitalizeFirst(new Date(`${ym}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })) : '—';
}

function monthOnlyLabelFR(ym) {
  if (!ym || !ym.includes('-')) return '—';
  return capitalizeFirst(new Date(`${ym}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long' }));
}

function downloadBlob(name, blob) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  a.click();
  // §8.4 : délai long pour les gros fichiers (un iPhone lent pouvait voir
  // son téléchargement coupé par la révocation au bout de 1 500 ms).
  const delay = blob && blob.size > 5 * 1024 * 1024 ? 30000 : 1500;
  setTimeout(() => URL.revokeObjectURL(url), delay);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const tmp = document.createElement('textarea');
    tmp.value = text;
    document.body.appendChild(tmp);
    tmp.select();
    document.execCommand('copy');
    tmp.remove();
    return true;
  }
}

/* =========================================
   EMPILEMENT EN DOSSIERS
   ========================================= */
window.toggleArchiveFolder = (key) => {
  if (openArchiveFolders.has(key)) openArchiveFolders.delete(key);
  else openArchiveFolders.add(key);

  const scope = String(key || '').split(':')[0];
  const scopeRenderers = {
    plans: renderPlanPdfs,
    times: renderTimes,
    payslips: renderPayslips,
    claims_saved: claimRender,
    claims_history: claimRender,
    cibtp_leaves: renderCibtp,
    cibtp_payments: renderCibtp,
    sites: renderSites
  };
  if (scopeRenderers[scope]) scopeRenderers[scope]();
  else renderAll(true);
};

function renderChronoFolders(scopeKey, entries, getYm, renderItem, emptyHtml = '<div class="empty">Aucun élément enregistré.</div>', yearOnlyForPastYears = false) {
  if (!entries || !entries.length) return emptyHtml;

  const nowYm = isoDate().slice(0, 7);
  const curYear = nowYm.slice(0, 4);

  const currentItems = [];
  const curYearByMonth = new Map();
  const pastYearDirect = new Map();
  const pastYearByMonth = new Map();

  for (const entry of entries) {
    const rawYm = String(getYm(entry) || '').slice(0, 7);
    const ym = /^\d{4}-\d{2}$/.test(rawYm) ? rawYm : nowYm;
    const yr = ym.slice(0, 4);

    if (ym >= nowYm) {
      currentItems.push(entry);
    } else if (yr === curYear) {
      if (yearOnlyForPastYears) {
        currentItems.push(entry);
      } else {
        if (!curYearByMonth.has(ym)) curYearByMonth.set(ym, []);
        curYearByMonth.get(ym).push(entry);
      }
    } else if (yearOnlyForPastYears) {
      if (!pastYearDirect.has(yr)) pastYearDirect.set(yr, []);
      pastYearDirect.get(yr).push(entry);
    } else {
      if (!pastYearByMonth.has(yr)) pastYearByMonth.set(yr, new Map());
      const mMap = pastYearByMonth.get(yr);
      if (!mMap.has(ym)) mMap.set(ym, []);
      mMap.get(ym).push(entry);
    }
  }

  let html = '';

  if (currentItems.length) {
    html += currentItems.map(renderItem).join('');
  }

  if (!yearOnlyForPastYears) {
    const sortedMonths = [...curYearByMonth.keys()].sort((a, b) => safeCmp(b, a));
    for (const ym of sortedMonths) {
      const list = curYearByMonth.get(ym);
      const fKey = `${scopeKey}:m:${ym}`;
      const isOpen = openArchiveFolders.has(fKey);
      html += `
        <div class="result folder-box">
          <button type="button" class="folder-btn" onclick="toggleArchiveFolder(${jsArg(fKey)})">
            <span>📁 ${esc(monthLabelFR(ym))}</span>
            <span class="muted folder-meta">${list.length} élément(s) · ${isOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
          </button>
          <div class="${isOpen ? 'mt-12' : 'hidden'}">
            ${list.map(renderItem).join('')}
          </div>
        </div>`;
    }

    const sortedYears = [...pastYearByMonth.keys()].sort((a, b) => safeCmp(b, a));
    for (const yr of sortedYears) {
      const mMap = pastYearByMonth.get(yr);
      const yMonths = [...mMap.keys()].sort((a, b) => safeCmp(b, a));
      const yCount = yMonths.reduce((acc, k) => acc + mMap.get(k).length, 0);
      const yKey = `${scopeKey}:y:${yr}`;
      const yOpen = openArchiveFolders.has(yKey);

      const subHtml = yMonths.map((ym) => {
        const list = mMap.get(ym);
        const mKey = `${scopeKey}:ym:${ym}`;
        const mOpen = openArchiveFolders.has(mKey);
        return `
          <div class="result folder-box nested">
            <button type="button" class="folder-btn sub" onclick="toggleArchiveFolder(${jsArg(mKey)})">
              <span>📂 ${esc(monthOnlyLabelFR(ym))} ${esc(yr)}</span>
              <span class="muted folder-meta">${list.length} élément(s) · ${mOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
            </button>
            <div class="${mOpen ? 'mt-8' : 'hidden'}">
              ${list.map(renderItem).join('')}
            </div>
          </div>`;
      }).join('');

      html += `
        <div class="result folder-box year">
          <button type="button" class="folder-btn" onclick="toggleArchiveFolder(${jsArg(yKey)})">
            <span>🗂️ Année ${esc(yr)}</span>
            <span class="tag peach">${yCount} élément(s) · ${yOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
          </button>
          <div class="${yOpen ? 'mt-8' : 'hidden'}">
            ${subHtml}
          </div>
        </div>`;
    }
  } else {
    const sortedYears = [...pastYearDirect.keys()].sort((a, b) => safeCmp(b, a));
    for (const yr of sortedYears) {
      const list = pastYearDirect.get(yr);
      const yKey = `${scopeKey}:y:${yr}`;
      const yOpen = openArchiveFolders.has(yKey);

      html += `
        <div class="result folder-box year">
          <button type="button" class="folder-btn" onclick="toggleArchiveFolder(${jsArg(yKey)})">
            <span>🗂️ Année ${esc(yr)}</span>
            <span class="tag peach">${list.length} élément(s) · ${yOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
          </button>
          <div class="${yOpen ? 'mt-12' : 'hidden'}">
            ${list.map(renderItem).join('')}
          </div>
        </div>`;
    }
  }

  return html || emptyHtml;
}

function renderTimesByWeekFolders(entries, renderItem, emptyHtml = '<div class="empty">Aucun pointage enregistré.</div>') {
  if (!entries || !entries.length) return emptyHtml;

  const today = isoDate();
  const nowYm = today.slice(0, 7);
  const curYear = nowYm.slice(0, 4);
  const curWeekStart = mondayOf(today);
  const curWeekEnd = plusDays(curWeekStart, 6);

  const futureWeeks = new Map();
  const currentWeekItems = [];
  const curMonthPastWeeks = new Map();
  const curYearByMonth = new Map();
  const pastYearByMonth = new Map();

  for (const entry of entries) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(entry.date || '')) ? entry.date : today;
    const ym = d.slice(0, 7);
    const yr = ym.slice(0, 4);
    const wkStart = mondayOf(d);

    if (d > curWeekEnd) {
      if (!futureWeeks.has(wkStart)) futureWeeks.set(wkStart, []);
      futureWeeks.get(wkStart).push(entry);
    } else if (d >= curWeekStart) {
      currentWeekItems.push(entry);
    } else if (ym >= nowYm) {
      if (!curMonthPastWeeks.has(wkStart)) curMonthPastWeeks.set(wkStart, []);
      curMonthPastWeeks.get(wkStart).push(entry);
    } else if (yr === curYear) {
      if (!curYearByMonth.has(ym)) curYearByMonth.set(ym, new Map());
      const wMap = curYearByMonth.get(ym);
      if (!wMap.has(wkStart)) wMap.set(wkStart, []);
      wMap.get(wkStart).push(entry);
    } else {
      if (!pastYearByMonth.has(yr)) pastYearByMonth.set(yr, new Map());
      const mMap = pastYearByMonth.get(yr);
      if (!mMap.has(ym)) mMap.set(ym, new Map());
      const wMap = mMap.get(ym);
      if (!wMap.has(wkStart)) wMap.set(wkStart, []);
      wMap.get(wkStart).push(entry);
    }
  }

  const renderWeekGroup = (prefixKey, wMap, nested = false, ascending = false) => {
    const sortedWeeks = [...wMap.keys()].sort((a, b) => (ascending ? safeCmp(a, b) : safeCmp(b, a)));
    return sortedWeeks.map((wkStart) => {
      const list = wMap.get(wkStart);
      const wKey = `${prefixKey}:w:${wkStart}`;
      const isOpen = openArchiveFolders.has(wKey);
      const wLabel = getISOWeek(wkStart) || `Semaine du ${formatDateSlash(wkStart)}`;
      return `
        <div class="result folder-box${nested ? ' nested' : ''}">
          <button type="button" class="folder-btn sub" onclick="toggleArchiveFolder(${jsArg(wKey)})">
            <span>📅 ${esc(wLabel)} <small class="muted">(${esc(formatDateSlash(wkStart))})</small></span>
            <span class="muted folder-meta">${list.length} pointage(s) · ${isOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
          </button>
          <div class="${isOpen ? 'mt-8' : 'hidden'}">
            ${list.map(renderItem).join('')}
          </div>
        </div>`;
    }).join('');
  };

  let html = '';

  if (futureWeeks.size) {
    const fCount = [...futureWeeks.values()].reduce((acc, list) => acc + list.length, 0);
    const fKey = 'times:future';
    const fOpen = openArchiveFolders.has(fKey);
    html += `
      <div class="result folder-box future">
        <button type="button" class="folder-btn" onclick="toggleArchiveFolder(${jsArg(fKey)})">
          <span>📆 Semaines à venir</span>
          <span class="tag peach">${fCount} pointage(s) · ${fOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
        </button>
        <div class="${fOpen ? 'mt-8' : 'hidden'}">
          ${renderWeekGroup('times:future', futureWeeks, true, true)}
        </div>
      </div>`;
  }

  if (currentWeekItems.length) {
    html += currentWeekItems.map(renderItem).join('');
  }

  if (curMonthPastWeeks.size) {
    html += renderWeekGroup('times:cur', curMonthPastWeeks, false);
  }

  const sortedMonths = [...curYearByMonth.keys()].sort((a, b) => safeCmp(b, a));
  for (const ym of sortedMonths) {
    const wMap = curYearByMonth.get(ym);
    const mCount = [...wMap.values()].reduce((acc, list) => acc + list.length, 0);
    const mKey = `times:m:${ym}`;
    const isOpen = openArchiveFolders.has(mKey);
    html += `
      <div class="result folder-box">
        <button type="button" class="folder-btn" onclick="toggleArchiveFolder(${jsArg(mKey)})">
          <span>📁 ${esc(monthLabelFR(ym))}</span>
          <span class="muted folder-meta">${mCount} pointage(s) · ${isOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
        </button>
        <div class="${isOpen ? 'mt-8' : 'hidden'}">
          ${renderWeekGroup(`times:m:${ym}`, wMap, true)}
        </div>
      </div>`;
  }

  const sortedYears = [...pastYearByMonth.keys()].sort((a, b) => safeCmp(b, a));
  for (const yr of sortedYears) {
    const mMap = pastYearByMonth.get(yr);
    const yMonths = [...mMap.keys()].sort((a, b) => safeCmp(b, a));
    const yCount = yMonths.reduce((acc, ym) => acc + [...mMap.get(ym).values()].reduce((a, l) => a + l.length, 0), 0);
    const yKey = `times:y:${yr}`;
    const yOpen = openArchiveFolders.has(yKey);

    const subHtml = yMonths.map((ym) => {
      const wMap = mMap.get(ym);
      const mCount = [...wMap.values()].reduce((acc, list) => acc + list.length, 0);
      const mKey = `times:ym:${ym}`;
      const mOpen = openArchiveFolders.has(mKey);
      return `
        <div class="result folder-box nested">
          <button type="button" class="folder-btn sub" onclick="toggleArchiveFolder(${jsArg(mKey)})">
            <span>📂 ${esc(monthOnlyLabelFR(ym))} ${esc(yr)}</span>
            <span class="muted folder-meta">${mCount} pointage(s) · ${mOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
          </button>
          <div class="${mOpen ? 'mt-8' : 'hidden'}">
            ${renderWeekGroup(`times:ym:${ym}`, wMap, true)}
          </div>
        </div>`;
    }).join('');

    html += `
      <div class="result folder-box year">
        <button type="button" class="folder-btn" onclick="toggleArchiveFolder(${jsArg(yKey)})">
          <span>🗂️ Année ${esc(yr)}</span>
          <span class="tag peach">${yCount} pointage(s) · ${yOpen ? '▾ Fermer' : '▸ Ouvrir'}</span>
        </button>
        <div class="${yOpen ? 'mt-8' : 'hidden'}">
          ${subHtml}
        </div>
      </div>`;
  }

  return html || emptyHtml;
}

/* =========================================
   AUTHENTIFICATION, INSCRIPTION PAR INVITATION & RÔLES
   ========================================= */
function clearSessionState() {
  initAppSeq++;
  weekSiteSeq++;
  cmpLoadSeq++;
  siteCodeAutoSeq++;
  docLoadSeq++;
  payLoadSeq++;
  localModalSeq++;
  items = [];
  sharedPlannings = [];
  sharedDocs = [];
  sharedDocsLoaded = false;
  sharedDocsLoadPromise = null;
  invites = [];
  userProfile = { uid: '', email: '', role: 'user' };
  settings = { ...DEFAULT_SETTINGS };
  isRegistering = false;
  isSavingTime = false;
  isSavingClaim = false;
  isSavingCibtp = false;
  isPlanViewerCollapsed = false;
  isReportAccessOpen = false;
  editingTimeId = null;
  planZoomPct = 100;
  weekOffset = 0;
  annualOffset = 0;
  cibtpYearOffset = 0;
  travelYear = new Date().getFullYear();
  travelSiteSeq++;
  travelSaveQueues.clear();
  calOffset = 0;
  calWeekMode = false;
  calWeekOffset = 0;
  selectedCalDate = '';
  activeClaimId = null;
  leaveMailText = '';
  sigDown = false;
  sigInk = false;
  uploadedSigDataUrl = '';
  sigSource = 'draw';
  draft30 = [];
  planSiteCache.clear();
  // Point 34 (D14) : le cache d'analyses de bulletins appartient à la
  // session du compte — il ne doit pas survivre à un changement de compte
  // sur le même appareil.
  payslipParseCache.clear();
  openArchiveFolders.clear();
  setTimeEditMode(false);
  if ($('tSiteCode')) {
    $('tSiteCode').value = '';
    delete $('tSiteCode').dataset.manualEdited;
  }
  if ($('tripDate201')) {
    delete $('tripDate201').dataset.manualEdited;
  }
  if ($('leaveForm')) $('leaveForm').reset();
  if ($('leaveLastName')) $('leaveLastName').value = '';
  if ($('leaveFirstName')) $('leaveFirstName').value = '';
  if ($('leavePreview')) $('leavePreview').replaceChildren();
  if ($('leaveSigUpload')) $('leaveSigUpload').value = '';
  if ($('sigUploadStatus')) $('sigUploadStatus').textContent = '';
  if (typeof renderUploadedSignatureUI === 'function') renderUploadedSignatureUI();
  if ($('accountFirstName')) $('accountFirstName').textContent = '—';
  if ($('accountLastName')) $('accountLastName').textContent = '—';
  if ($('bugReportForm')) $('bugReportForm').reset();
  if ($('bugReportStatus')) $('bugReportStatus').textContent = '';
  const sigEl = $('leaveSignature');
  if (sigEl) {
    const ctx = sigEl.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, sigEl.width, sigEl.height);
  }
  if ($('reportAccessCard')) $('reportAccessCard').classList.add('hidden');
  if ($('toggleReportAccessBtn')) $('toggleReportAccessBtn').textContent = 'Afficher les accès voies';
  if ($('cpEnd')) $('cpEnd').min = '';
  if ($('leaveEnd')) $('leaveEnd').min = '';
  resetPlanViewer();
  closeDocViewer();
  closePayViewer();
  closeLocalFileModal();
}

// Point 38 (§3.2) : les boutons des .pay-tabs portent role="tab" —
// leur aria-selected suit la classe active à chaque bascule d'onglet.
function syncTabAria(btn, selected) {
  if (btn) btn.setAttribute('aria-selected', selected ? 'true' : 'false');
}

window.authTab = (tab) => {
  const isReg = tab === 'register';
  if ($('panel-auth-login')) $('panel-auth-login').classList.toggle('hidden', isReg);
  if ($('panel-auth-register')) $('panel-auth-register').classList.toggle('hidden', !isReg);
  if ($('tab-auth-login')) $('tab-auth-login').classList.toggle('active', !isReg);
  if ($('tab-auth-register')) $('tab-auth-register').classList.toggle('active', isReg);
  syncTabAria($('tab-auth-login'), !isReg);
  syncTabAria($('tab-auth-register'), isReg);
  if ($('authSub')) $('authSub').textContent = isReg ? 'INSCRIPTION' : 'CONNEXION';
  if ($('loginError')) $('loginError').textContent = '';
  if ($('registerError')) $('registerError').textContent = '';
};

function checkUrlInvite() {
  const params = new URLSearchParams(window.location.search);
  const code = (params.get('invite') || '').trim().toUpperCase();
  if (code) {
    authTab('register');
    if ($('regCode')) $('regCode').value = code;
  }
}
checkUrlInvite();

on('loginForm', 'submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  $('loginError').textContent = '';
  if (btn) btn.disabled = true;
  try {
    await auth.signInWithEmailAndPassword($('loginEmail').value.trim(), $('loginPass').value);
  } catch {
    $('loginError').textContent = 'E-mail ou mot de passe incorrect.';
  } finally {
    if (btn) btn.disabled = false;
  }
});

// §12.1 : récupération de mot de passe (message neutre, ne révèle pas si
// l'e-mail existe).
on('forgotPassBtn', 'click', async () => {
  const email = $('loginEmail')?.value.trim();
  const errEl = $('loginError');
  if (!email) {
    if (errEl) errEl.textContent = 'Saisis ton adresse e-mail ci-dessus, puis reclique sur « Mot de passe oublié ».';
    return;
  }
  try {
    await auth.sendPasswordResetEmail(email);
  } catch (err) {
    console.warn('Envoi du lien de réinitialisation en échec :', err);
  }
  if (errEl) errEl.textContent = 'Si un compte existe pour cet e-mail, un lien de réinitialisation vient de lui être envoyé.';
});

on('registerForm', 'submit', async (e) => {
  e.preventDefault();
  $('registerError').textContent = '';

  const rawCode = $('regCode').value.trim().toUpperCase();
  const email = $('regEmail').value.trim();
  const pass = $('regPass').value;
  const passConfirm = $('regPassConfirm').value;

  if (pass.length < 6) {
    $('registerError').textContent = 'Le mot de passe doit contenir au moins 6 caractères.';
    return;
  }
  if (pass !== passConfirm) {
    $('registerError').textContent = 'Les deux mots de passe ne correspondent pas.';
    return;
  }

  $('registerBtn').disabled = true;
  let createdUser = null;
  try {
    const check = await checkInviteCode(rawCode);
    if (!check.valid) {
      $('registerError').textContent = check.reason;
      return;
    }

    isRegistering = true;
    const cred = await auth.createUserWithEmailAndPassword(email, pass);
    createdUser = cred.user;
    currentUser = cred.user;
    await createUserProfileWithInvite(cred.user.uid, email, check.code);
    await consumeInviteCode(check.code, cred.user.uid, email);
    createdUser = null;

    if (window.location.search.includes('invite=')) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    e.target.reset();
    isRegistering = false;
    $('authScreen').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    await initApp();
  } catch (err) {
    if (createdUser) {
      await createdUser.delete().catch(() => auth.signOut().catch(() => {}));
      currentUser = null;
    }
    isRegistering = false;
    console.error(err);
    const code = err?.code || '';
    if (code === 'auth/email-already-in-use') {
      $('registerError').textContent = 'Cette adresse e-mail est déjà utilisée.';
    } else if (code === 'auth/invalid-email') {
      $('registerError').textContent = 'Adresse e-mail invalide.';
    } else if (code === 'auth/weak-password') {
      $('registerError').textContent = 'Mot de passe trop faible (6 caractères minimum).';
    } else {
      $('registerError').textContent = `Erreur lors de l'inscription : ${err.message || err}`;
    }
  } finally {
    $('registerBtn').disabled = false;
  }
});

on('logoutBtn', 'click', () => auth.signOut());

if (window.__MEP_FIREBASE_OK && auth) auth.onAuthStateChanged(async (user) => {
  if (isRegistering) return;
  currentUser = user;
  if (user) {
    $('authScreen').classList.add('hidden');
    $('appShell').classList.remove('hidden');
    await initApp();
  } else {
    clearSessionState();
    $('appShell').classList.add('hidden');
    $('authScreen').classList.remove('hidden');
    checkUrlInvite();
  }
});

function deriveIdentityFromEmail(emailStr) {
  const email = String(emailStr || '').trim();
  const local = (email.split('@')[0] || '').replace(/\d+/g, ' ').trim();
  const primaryParts = (local.includes('.') ? local.split(/\.+/) : local.split(/[_-]+/))
    .map((p) => p.trim())
    .filter(Boolean);
  const formatCompound = (part) => String(part || '')
    .split(/([-\s]+)/)
    .map((seg) => (/^[-\s]+$/.test(seg) ? seg : capitalizeFirst(seg.toLowerCase())))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  const firstName = primaryParts[0] ? formatCompound(primaryParts[0]) : '';
  const lastName = primaryParts.length > 1 ? primaryParts.slice(1).map(formatCompound).join(' ') : '';
  const tokens = normalizeText(local)
    .split(/[^a-z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  return { email, firstName, lastName, tokens };
}

function getAccountIdentity() {
  const email = String(userProfile?.email || currentUser?.email || '').trim();
  return deriveIdentityFromEmail(email);
}

function applyRoleUI() {
  const admin = isAdmin();
  const roleLabel = admin ? 'Administrateur' : 'Utilisateur';
  const id = getAccountIdentity();
  if ($('accountFirstName')) $('accountFirstName').textContent = id.firstName || '—';
  if ($('accountLastName')) $('accountLastName').textContent = id.lastName || '—';
  if ($('accountEmail')) $('accountEmail').textContent = userProfile.email || '—';
  if ($('accountRole')) $('accountRole').textContent = roleLabel;
  if ($('accountRoleBadge')) $('accountRoleBadge').textContent = roleLabel;
  if ($('accountUid')) $('accountUid').value = userProfile.uid || '';
  if ($('planImportCard')) $('planImportCard').classList.toggle('hidden', !admin);
  if ($('planMemberNotice')) $('planMemberNotice').classList.toggle('hidden', admin);
  if ($('docAdminCard')) $('docAdminCard').classList.toggle('hidden', !admin);
  if ($('deleteAllDocsBtn')) $('deleteAllDocsBtn').classList.toggle('hidden', !admin);
  if ($('adminInvitesCard')) $('adminInvitesCard').classList.toggle('hidden', !admin);
  if ($('backupCard')) $('backupCard').classList.toggle('hidden', !admin);
}

/* =========================================
   MON COMPTE : ONGLETS & MODIFICATION MOT DE PASSE
   ========================================= */
window.accountTab = (tab) => {
  ['profile', 'password'].forEach((k) => {
    const panel = $('panel-account-' + k);
    const btn = $('tab-account-' + k);
    if (panel) panel.classList.toggle('hidden', k !== tab);
    if (btn) btn.classList.toggle('active', k === tab);
    syncTabAria(btn, k === tab);
  });
  if ($('passwordMsg')) {
    $('passwordMsg').textContent = '';
    $('passwordMsg').style.color = '';
  }
};

on('passwordForm', 'submit', async (e) => {
  e.preventDefault();
  const msg = $('passwordMsg');
  msg.textContent = '';
  msg.style.color = 'var(--danger-txt)';

  const curPass = $('curPass').value;
  const newPass = $('newPass').value;
  const newPassConfirm = $('newPassConfirm').value;

  if (newPass.length < 6) {
    msg.textContent = 'Le nouveau mot de passe doit contenir au moins 6 caractères.';
    return;
  }
  if (newPass !== newPassConfirm) {
    msg.textContent = 'Les deux nouveaux mots de passe ne correspondent pas.';
    return;
  }
  if (curPass === newPass) {
    msg.textContent = 'Le nouveau mot de passe doit être différent de l’actuel.';
    return;
  }

  $('savePassBtn').disabled = true;
  try {
    const cred = firebase.auth.EmailAuthProvider.credential(currentUser.email, curPass);
    await currentUser.reauthenticateWithCredential(cred);
    await currentUser.updatePassword(newPass);
    e.target.reset();
    msg.style.color = 'var(--peach)';
    msg.textContent = '✓ Mot de passe mis à jour avec succès.';
  } catch (err) {
    console.error(err);
    const code = err?.code || '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') {
      msg.textContent = 'Le mot de passe actuel est incorrect.';
    } else if (code === 'auth/weak-password') {
      msg.textContent = 'Mot de passe trop faible (6 caractères minimum).';
    } else if (code === 'auth/too-many-requests') {
      msg.textContent = 'Trop de tentatives. Réessaie dans quelques instants.';
    } else if (code === 'auth/requires-recent-login') {
      msg.textContent = 'Déconnecte-toi puis reconnecte-toi avant de modifier ton mot de passe.';
    } else {
      msg.textContent = `Erreur : ${err.message || err}`;
    }
  } finally {
    $('savePassBtn').disabled = false;
  }
});

on('copyUidBtn', 'click', async () => {
  const uid = $('accountUid').value;
  if (!uid) return;
  await copyText(uid);
  $('copyUidBtn').textContent = '✓ UID copié';
  setTimeout(() => { $('copyUidBtn').textContent = "Copier l'UID"; }, 1800);
});

/* =========================================
   GESTION DES INVITATIONS (ADMINS)
   ========================================= */
function buildInviteUrl(code) {
  return `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(code)}`;
}

on('inviteForm', 'submit', async (e) => {
  e.preventDefault();
  if (!isAdmin()) return;
  $('createInviteBtn').disabled = true;
  $('inviteStatus').textContent = 'Génération du code en cours...';
  try {
    const created = await createInvite($('inviteNote').value);
    invites = await getInvites();
    e.target.reset();
    $('inviteStatus').textContent = `✓ Code ${created.code} créé.`;
    renderInvites();
  } catch (err) {
    console.error(err);
    $('inviteStatus').textContent = `Erreur : ${err.message || err}`;
  } finally {
    $('createInviteBtn').disabled = false;
  }
});

on('refreshInvitesBtn', 'click', async () => {
  if (!isAdmin()) return;
  $('refreshInvitesBtn').disabled = true;
  try {
    invites = await getInvites();
    renderInvites();
  } catch (err) {
    console.error(err);
    alert('Impossible de rafraîchir les invitations.');
  } finally {
    $('refreshInvitesBtn').disabled = false;
  }
});

window.copyInviteLink = async (code, btn) => {
  await copyText(buildInviteUrl(code));
  if (btn) {
    const old = btn.textContent;
    btn.textContent = '✓ Lien copié';
    setTimeout(() => { btn.textContent = old; }, 1800);
  }
};

window.copyInviteCode = async (code, btn) => {
  await copyText(code);
  if (btn) {
    const old = btn.textContent;
    btn.textContent = '✓ Code copié';
    setTimeout(() => { btn.textContent = old; }, 1800);
  }
};

window.revokeInvite = async (code) => {
  if (!isAdmin()) return;
  if (!confirm(`Supprimer le code d'invitation ${code} ?`)) return;
  try {
    await deleteInvite(code);
    invites = await getInvites();
    renderInvites();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la suppression : ${err.message || err}`);
  }
};

function renderInvites() {
  if (!$('inviteList')) return;
  if (!isAdmin()) {
    $('inviteList').innerHTML = '';
    return;
  }
  const activeCount = invites.filter((x) => !x.used).length;
  if ($('inviteCountBadge')) $('inviteCountBadge').textContent = `${activeCount} actif(s) / ${invites.length}`;
  $('inviteList').innerHTML = invites.length
    ? invites.map((inv) => {
        const usedInfo = inv.used
          ? `Utilisé par ${esc(inv.usedByEmail || inv.usedBy || 'un membre')}${inv.usedAt ? ' le ' + new Date(inv.usedAt).toLocaleDateString('fr-FR') : ''}`
          : `Créé le ${inv.createdAt ? new Date(inv.createdAt).toLocaleDateString('fr-FR') : '—'}`;
        return `
          <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <span class="tag ${inv.used ? '' : 'peach'}" style="margin-right:8px;">${inv.used ? 'Utilisé' : 'Disponible'}</span>
              <b style="font-family:monospace;letter-spacing:0.06em;">${esc(inv.code)}</b>
              ${inv.note ? ` · <span>${esc(inv.note)}</span>` : ''}
              <br><small class="muted">${usedInfo}</small>
            </div>
            <div class="actions">
              ${!inv.used ? `<button type="button" class="primary" onclick="copyInviteLink(${jsArg(inv.code)}, this)">Copier le lien</button>` : ''}
              ${!inv.used ? `<button type="button" onclick="copyInviteCode(${jsArg(inv.code)}, this)">Copier le code</button>` : ''}
              <button type="button" class="danger" onclick="revokeInvite(${jsArg(inv.code)})">${inv.used ? 'Supprimer' : 'Révoquer'}</button>
            </div>
          </div>`;
      }).join('')
    : '<div class="empty">Aucun code d’invitation généré pour le moment.</div>';
}

/* =========================================
   NAVIGATION
   ========================================= */
function renderPage(pageId) {
  switch (pageId) {
    case 'home':
      renderWeek();
      renderDashSalary();
      renderAnnual();
      renderPlanPdfs();
      renderCalendar();
      break;
    case 'times':
      renderTimes();
      syncPointage();
      break;
    case 'salary':
      renderSalary();
      renderPayslips();
      renderCibtp();
      claimRender();
      if ($('cmpMonth')?.value && !$('panel-compare')?.classList.contains('hidden')) {
        cmpLoad();
      }
      break;
    case 'travel':
      renderTravel();
      break;
    case 'docs':
      if (!sharedDocsLoaded) {
        if ($('docList')) $('docList').innerHTML = '<div class="empty">Chargement de la bible technique...</div>';
        ensureSharedDocsLoaded().then(() => renderDocs());
      } else {
        renderDocs();
      }
      break;
    case 'admin':
      fillLeaveIdentityIfEmpty();
      renderUploadedSignatureUI();
      renderAdminDocs();
      break;
    case 'reports':
      populateReportWeekSelect($('reportStart')?.value || isoDate());
      listDaily29();
      renderSites();
      break;
    case 'account':
      applyRoleUI();
      renderInvites();
      break;
    case 'settings':
      updateSettingsPreview();
      break;
    default:
      renderAll();
  }
}

function pageFromHash() {
  const pageId = decodeURIComponent(window.location.hash.replace(/^#/, ''));
  return pageId && document.querySelector(`.page#${CSS.escape(pageId)}`) ? pageId : null;
}

window.goToPage = (pageId, options = {}) => {
  if (!document.querySelector(`.page#${CSS.escape(pageId)}`)) pageId = 'home';
  document.querySelectorAll('.page').forEach((sec) => sec.classList.add('hidden'));
  const target = $(pageId);
  if (target) target.classList.remove('hidden');
  if (options.updateHash !== false && window.location.hash !== `#${pageId}`) {
    window.history.pushState(null, '', `#${pageId}`);
  }
  document.querySelectorAll('#nav button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.page === pageId);
  });
  const activeNavBtn = document.querySelector(`#nav button[data-page="${pageId}"]`);
  if (activeNavBtn && window.innerWidth <= 768) {
    activeNavBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }
  window.scrollTo({ top: 0, behavior: options.scroll === false ? 'auto' : 'smooth' });
  // §11.3 + point 34 (D13) : les boutons de #nav ne sont pas des onglets
  // ARIA (pas de role="tab") — aria-selected y était inopérant ; la bonne
  // propriété pour la page courante est aria-current="page".
  document.querySelectorAll('#nav button').forEach((btn) => {
    if (btn.dataset.page === pageId) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
    btn.removeAttribute('aria-selected');
  });
  // §13.1 : réessayer le chargement des communes à l'ouverture du planning.
  if (pageId === 'home' && typeof window.retryFrenchCitiesLoad === 'function') {
    window.retryFrenchCitiesLoad();
  }
  renderPage(pageId);
  // Point 19 : en création, relancer la recherche du N° chantier à
  // chaque arrivée sur la page Pointages — la tentative unique de
  // l'init pouvait n'avoir rien donné (planning publié ensuite,
  // lecture PDF différée…). En édition, editPointageInForm s'en charge.
  if (pageId === 'times' && !editingTimeId) {
    autofillSiteCodeFromPlanningIfNeeded(false);
  }
};

document.querySelectorAll('#nav button').forEach((b) => b.addEventListener('click', () => goToPage(b.dataset.page)));
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => goToPage(b.dataset.go)));

window.addEventListener('hashchange', () => {
  if (!currentUser || $('appShell')?.classList.contains('hidden')) return;
  const pageId = pageFromHash();
  if (pageId) goToPage(pageId, { updateHash: false });
});

function renderAll(skipCmp = false) {
  renderWeek();
  renderDashSalary();
  renderAnnual();
  renderPlanPdfs();
  renderCalendar();
  renderTimes();
  renderSalary();
  if (!$('travel')?.classList.contains('hidden')) renderTravel();
  if (sharedDocsLoaded || !$('docs')?.classList.contains('hidden')) renderDocs();
  renderUploadedSignatureUI();
  renderAdminDocs();
  renderSites();
  listDaily29();
  renderCibtp();
  renderPayslips();
  claimRender();
  applyRoleUI();
  renderInvites();
  syncPointage();
  updateSettingsPreview();
  if (!skipCmp && $('cmpMonth')?.value && !$('salary')?.classList.contains('hidden') && !$('panel-compare')?.classList.contains('hidden')) {
    cmpLoad();
  }
}

/* =========================================
   CALCULS PAIE & RÈGLES CONGÉS CIBTP
   ========================================= */
function findTimeByDate(dateStr, excludeId = null) {
  if (!dateStr) return null;
  return items.find((v) => v.kind === 'time' && v.date === dateStr && v.id !== excludeId) || null;
}

// Point 34 (A1) : un document peut être « déplacé » — son id vaut
// time_<ancienne date> alors que son champ date a changé (résidu
// d'anciennes versions, ou appareil pas encore synchronisé). Écrire sous
// l'id déterministe d'une date sans vérifier écraserait ce document en
// silence : on reloge d'abord l'occupant déplacé sous l'id de SA date.
//
// Point 40 (§2.1) : relogement réécrit — la version récursive pouvait
// ÉCRASER un occupant bien placé (id déjà égal à l'id de sa date) et,
// sur un échange croisé (A à la date de B, B à la date de A), boucler
// jusqu'à la borne de profondeur puis supprimer le document fraîchement
// écrit de l'autre. Désormais : on suit la chaîne des déplacements ;
// un occupant bien placé n'est JAMAIS écrasé ; en cas de blocage ou de
// cycle, l'occupant concerné est mis à l'abri sous un ID neuf (données
// intégralement conservées) ; et chaque déménagement se fait en
// écriture complète (replaceItem, sans fusion), donc sans champ
// résiduel de l'ancien document.
async function moveTimeEntryToId(entry, newId) {
  const data = { ...entry };
  delete data.id;
  await replaceItem(newId, data);
  const oldId = entry.id;
  if (oldId !== newId) await deleteItem(oldId);
  const idx = items.findIndex((v) => v.id === oldId);
  if (idx >= 0) items[idx] = { ...entry, id: newId };
  entry.id = newId;
}

// Met un pointage déplacé à l'abri sous un ID neuf (saveItem attribue
// un nouvel ID), supprime son ancien document et met la mémoire à
// jour. Utilisé quand sa place déterministe est occupée par un
// pointage bien placé, ou pour casser un cycle d'échanges croisés.
async function shelterTimeEntry(entry) {
  const oldId = entry.id;
  const data = { ...entry };
  delete data.id;
  const newId = await saveItem(data);
  await deleteItem(oldId);
  const idx = items.findIndex((v) => v.id === oldId);
  if (idx >= 0) items[idx] = { ...entry, id: newId };
  entry.id = newId;
}

async function relocateDisplacedTimeEntry(occupant) {
  if (!occupant || !occupant.date) return;
  if (occupant.id === `time_${occupant.date}`) return;
  // Chaîne des déplacements : occupant → occupant de sa cible → …
  // On s'arrête sur une place libre, sur un occupant BIEN PLACÉ
  // (bloqué : intouchable), ou sur un élément déjà vu (cycle).
  const chain = [occupant];
  const seen = new Set([occupant.id]);
  let cycleEntry = null;
  for (;;) {
    const last = chain[chain.length - 1];
    const tId = `time_${last.date}`;
    const next = items.find((v) => v.kind === 'time' && v.id === tId && v.id !== last.id);
    if (!next) break;
    if (seen.has(next.id)) { cycleEntry = next; break; }
    if (next.date && `time_${next.date}` === next.id) break; // bien placé : on ne le touchera pas
    seen.add(next.id);
    chain.push(next);
  }
  // Cycle : on met l'élément qui boucle à l'abri pour libérer sa place.
  if (cycleEntry) await shelterTimeEntry(cycleEntry);
  // Dépilement en ordre inverse : la cible de chacun s'est libérée
  // (son occupant a déménagé, ou a été mis à l'abri). Un élément dont
  // la cible reste occupée (occupant bien placé) n'est pas touché.
  const deferred = [];
  for (let i = chain.length - 1; i >= 0; i--) {
    const e = chain[i];
    if (cycleEntry && e === cycleEntry) { deferred.push(e); continue; }
    const tId = `time_${e.date}`;
    if (e.id === tId) continue;
    const holder = items.find((v) => v.kind === 'time' && v.id === tId && v.id !== e.id);
    if (!holder) await moveTimeEntryToId(e, tId);
  }
  for (const e of deferred) {
    const tId = `time_${e.date}`;
    if (e.id === tId) continue;
    const holder = items.find((v) => v.kind === 'time' && v.id === tId && v.id !== e.id);
    if (!holder) await moveTimeEntryToId(e, tId);
  }
  // Si l'occupant de départ n'a toujours pas pu rejoindre sa place
  // (un pointage bien placé est dessus), on le met à l'abri : son
  // ancien ID est libéré et ses données sont intégralement conservées.
  if (occupant.id !== `time_${occupant.date}`) {
    const holder = items.find((v) => v.kind === 'time' && v.id === `time_${occupant.date}` && v.id !== occupant.id);
    if (holder) await shelterTimeEntry(occupant);
  }
}

// Rend l'id déterministe time_<date> sûr à écrire : reloge un éventuel
// occupant déplacé, puis renvoie l'id à utiliser.
async function freeDeterministicTimeId(dateStr, exceptId = null) {
  const targetId = `time_${dateStr}`;
  const occupant = items.find((v) => v.kind === 'time' && v.id === targetId && v.id !== exceptId);
  if (occupant && occupant.date !== dateStr) {
    await relocateDisplacedTimeEntry(occupant);
  }
  return targetId;
}

function isPaidLeaveEntry(x) {
  return x?.type === 'Congé payé' || x?.type === 'Congé';
}

function isUnpaidLeaveEntry(x) {
  return x?.type === 'Congé sans solde';
}

function isUnpaidAbsenceOnly(x) {
  return x?.type === 'Absence non rémunérée';
}

function isDeductibleAbsence(x) {
  return NON_WORKED_TYPES.includes(x?.type) || Number(x?.absenceHours) > 0;
}

function canHaveIndemnities(x) {
  return Boolean(x) && !isPaidLeaveEntry(x) && !isUnpaidLeaveEntry(x);
}

function getAbsenceHours(x) {
  if (!isDeductibleAbsence(x)) return 0;
  if (x.absenceHours !== undefined && x.absenceHours !== null && x.absenceHours !== '') {
    const h = Number(x.absenceHours);
    return Number.isFinite(h) && h >= 0 ? h : 0;
  }
  return 7;
}

function nightHours15(x) {
  if (NON_WORKED_TYPES.includes(x.type)) return 0;
  const spans = ['Jour', 'Samedi', 'Dimanche / férié'].includes(x.type) && (x.amStart || x.pmStart)
    ? [[x.amStart, x.amEnd], [x.pmStart, x.pmEnd]]
    : [[x.start, x.end]];
  let mins = 0;
  for (const [a, b] of spans) {
    if (!a || !b) continue;
    const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    let u = toMin(a), z = toMin(b);
    if (z < u) z += 1440;
    for (let k = u; k < z; k++) {
      if (k % 1440 < 360 || k % 1440 >= 1320) mins++;
    }
  }
  return mins / 60;
}

function calcMonthHours(ym, excludeId = null) {
  const rows = items.filter((x) => x.kind === 'time' && x.id !== excludeId && monthOf(x.date) === ym);
  let workedHours = 0;
  let overtimeHours = 0;
  let nightHours = 0;
  let absenceHours = 0;
  let unpaidHours = 0;
  let paidLeaveHours = 0;
  const workedDates = new Set();

  for (const x of rows) {
    if (isDeductibleAbsence(x)) {
      const dh = getAbsenceHours(x);
      absenceHours += dh;
      if (isPaidLeaveEntry(x)) paidLeaveHours += dh;
      else unpaidHours += dh;
      continue;
    }
    const h = Number(x.hours) || 0;
    const ot = Math.min(h, Math.max(0, Number(x.overtimeHours) || 0));
    workedHours += h;
    overtimeHours += ot;
    nightHours += nightHours15(x);
    if (h > 0) workedDates.add(x.date);
  }

  const normalHours = Math.max(0, workedHours - overtimeHours);
  const paidHours = Math.max(0, 151.67 - absenceHours);

  return {
    workedDays: workedDates.size,
    normalHours,
    overtimeHours,
    nightHours,
    absenceHours,
    unpaidHours,
    paidLeaveHours,
    workedHours,
    paidHours
  };
}

function calcIndemnities(payMonth, excludeId = null) {
  const prev = addMonths(payMonth, -1);
  const t = items.filter((x) => x.kind === 'time' && x.id !== excludeId && monthOf(x.date) === prev && canHaveIndemnities(x));

  let days = 0, meals = 0;
  const byDate = new Map();
  for (const x of t) {
    const a = byDate.get(x.date) || [false, false];
    byDate.set(x.date, [a[0] || x.gd21 === true, a[1] || x.meal21 === true]);
  }
  for (const a of byDate.values()) { days += Number(a[0]); meals += Number(a[1]); }

  const gdRateVal = settingOrDefault('gdRate');
  const mealRateVal = settingOrDefault('mealRate');
  const gd = round2(days * gdRateVal);
  const meal = round2(meals * mealRateVal);
  return {
    workMonth: prev,
    payMonth,
    days,
    meals,
    gd,
    meal,
    total: round2(gd + meal)
  };
}

function calcPay(payMonth, excludeId = null) {
  const prev = addMonths(payMonth, -1);
  const tPrev = items.filter((x) => x.kind === 'time' && x.id !== excludeId && monthOf(x.date) === prev);
  const curHours = calcMonthHours(payMonth, excludeId);
  const rate = Number(settings.rate) || 0;

  const baseFull = 151.67 * rate;
  const absenceDeduction = curHours.absenceHours * rate;
  const base = Math.max(0, baseFull - absenceDeduction);
  const night = curHours.nightHours * rate * ((Number(settings.nightRate) || 0) / 100);
  const routeH = tPrev.reduce((n, x) => n + (isDeductibleAbsence(x) ? 0 : (Number(x.routeHours) || 0)), 0);
  const ind = calcIndemnities(payMonth, excludeId);

  // §5.4 : composantes arrondies au centime avant les totaux.
  const rBaseFull = round2(baseFull);
  const rAbsenceDeduction = round2(absenceDeduction);
  const rBase = round2(Math.max(0, rBaseFull - rAbsenceDeduction));
  const rNight = round2(night);
  return {
    prev,
    h: curHours.workedHours,
    curHours,
    baseFull: rBaseFull,
    absenceHours: curHours.absenceHours,
    unpaidHours: curHours.unpaidHours,
    paidLeaveHours: curHours.paidLeaveHours,
    absenceDeduction: rAbsenceDeduction,
    base: rBase,
    night: rNight,
    potentialRoute: round2(routeH * rate * 0.5),
    ind,
    gdTotal: round2(ind.gd + ind.meal),
    gross: round2(rBase + rNight)
  };
}

function dailyNetMap(rows) {
  const map = new Map();
  const rate = Number(settings.rate) || 0;
  const nr = (Number(settings.nightRate) || 0) / 100;
  for (const x of rows) {
    if (isDeductibleAbsence(x) || !(Number(x.hours) > 0)) continue;
    const d = map.get(x.date) || { hours: 0, night: 0, gd: false, meal: false };
    d.hours += Number(x.hours);
    d.night += nightHours15(x);
    d.gd = d.gd || x.gd21 === true;
    d.meal = d.meal || x.meal21 === true;
    map.set(x.date, d);
  }
  for (const d of map.values()) {
    d.fees = round2((d.gd ? settingOrDefault('gdRate') : 0) + (d.meal ? settingOrDefault('mealRate') : 0));
    d.extra = round2(d.night * rate * nr * netCoef()) + d.fees;
    d.net = round2(d.hours * rate * netCoef() + d.extra);
  }
  return map;
}

/* =========================================
   ACCUEIL : SALAIRES, ACTIVITÉ HEBDO & CHANTIER DU PLANNING
   ========================================= */
function renderDashSalary() {
  const now = new Date();
  const ym = isoDate(now).slice(0, 7);
  const mLabel = now.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  $('heroDate').textContent = `Suivi personnel • ${capitalizeFirst(mLabel)}`;
  $('timesMonthTag').textContent = capitalizeFirst(mLabel);

  [[ym, 'dashNights', 'payTitle24', 'payDetail24'],
   [addMonths(ym, 1), 'dashNext21', 'nextTitle24', 'nextDetail24']].forEach(([month, id, title, detail]) => {
    const p = calcPay(month);
    let absLabel = 'Retenue absences & congés payés';
    if (p.paidLeaveHours > 0 && p.unpaidHours === 0) absLabel = 'Retenue congés payés (indemnisés CIBTP)';
    else if (p.unpaidHours > 0 && p.paidLeaveHours === 0) absLabel = 'Retenue absences / sans solde';
    const absRow = p.absenceHours > 0
      ? `<div class="salary24line" style="color:var(--danger-txt);"><span>${absLabel} (${hoursLabel(p.absenceHours)})</span><b>− ${money(p.absenceDeduction * netCoef())}</b></div>`
      : '';
    $(title).textContent = `Paie de ${monthLabelFR(month)}`;
    $(id).textContent = money(p.gross * netCoef() + p.gdTotal);
    $(detail).innerHTML = `
      <div class="salary24line"><span>Salaire de base net estimé (${money(p.baseFull)} brut)</span><b>${money(p.baseFull * netCoef())}</b></div>
      ${absRow}
      <div class="salary24line"><span>Majoration de nuit M nette estimée (${money(p.night)} brut)</span><b>${money(p.night * netCoef())}</b></div>
      <div class="salary24line"><span>Grand déplacement M-1 (${p.ind.days} j) — hors brut</span><b>${money(p.ind.gd)}</b></div>
      <div class="salary24line"><span>Repas M-1 (${p.ind.meals}) — hors brut</span><b>${money(p.ind.meal)}</b></div>
    `;
  });
}

function annualYear() {
  const d = new Date();
  return d.getFullYear() - (d.getMonth() < 9 ? 1 : 0) + annualOffset;
}

function renderAnnual() {
  const y = annualYear();
  const start = `${y}-10-01`, end = `${y + 1}-09-30`;
  const a = (settings.annualPeriods || {})[y] || {};
  const goal = Number(settings.annualTarget) || 1607;
  const known = a.base != null && a.date >= start && a.date <= end;

  const t = items.filter((x) =>
    x.kind === 'time' &&
    x.date >= start &&
    x.date <= end &&
    (!known || x.date > a.date) &&
    x.type !== 'Maladie' &&
    !isDeductibleAbsence(x)
  );
  const h = (known ? Number(a.base) : 0) + t.reduce((n, x) => n + (Number(x.hours) || 0), 0);
  const pct = (h / goal) * 100;

  $('annualPeriod').textContent = `Oct. ${y} — Sept. ${y + 1}`;
  $('annualTotal').textContent = hoursLabel(h);
  $('annualGoal').textContent = hoursLabel(goal);
  $('annualPct').textContent = `${pct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
  $('annualArc').setAttribute('stroke-dasharray', `${Math.min(1, h / goal) * 320.44} 320.44`);
  $('annualExtra').textContent = known ? hoursLabel(Math.max(0, h - goal)) : '—';
  const sourceNote = String(a.source || '').startsWith('pdf:') ? ' (bulletin PDF)' : '';
  $('annualNote').textContent = known
    ? `Cumul de référence au ${a.date.split('-').reverse().join('/')}${sourceNote} + pointages ultérieurs.`
    : 'Suivi partiel : importe un bulletin PDF ou renseigne ton cumul officiel dans les réglages ci-dessous.';

  setVal('annualTarget', goal);
  setVal('annualBase', a.base ?? '');
  setVal('annualDate', a.date ?? '');

  const weeks = {};
  items.filter((x) => x.kind === 'time' && x.date && !isDeductibleAbsence(x)).forEach((x) => {
    const k = mondayOf(x.date);
    weeks[k] = (weeks[k] || 0) + (Number(x.hours) || 0);
  });
  const over = Object.entries(weeks).filter(([, wh]) => wh > 46).map(([k, wh]) => `${formatDateSlash(k)} : ${hoursLabel(wh)}`);
  $('v15Limits').textContent = over.length ? `⚠️ Dépassement > 46 h : ${over.join(' ; ')}` : '✓ Aucun dépassement de 46 h dans les pointages saisis.';
}

on('annualPrev', 'click', () => { annualOffset--; renderAnnual(); });
on('annualNext', 'click', () => { annualOffset++; renderAnnual(); });
on('annualNow', 'click', () => { annualOffset = 0; renderAnnual(); });
on('annualForm', 'submit', async (e) => {
  e.preventDefault();
  const y = annualYear();
  const b = $('annualBase').value, d = $('annualDate').value;
  if ((b !== '' && !d) || (d && b === '') || (d && (d < `${y}-10-01` || d > `${y + 1}-09-30`))) {
    alert('Renseigne un cumul et une date dans la période, ou laisse les deux vides.');
    return;
  }
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    settings.annualTarget = Number($('annualTarget').value) || 1607;
    settings.annualPeriods = {
      ...(settings.annualPeriods || {}),
      [y]: b === '' ? {} : { base: Number(b), date: d, source: 'manual', updatedAt: new Date().toISOString() }
    };
    await saveSettingsToStorage(settings);
    if (b === '') {
      // Point 34 (A4) : le merge profond ne supprime rien — sans ce
      // FieldValue.delete(), l'ancien cumul de la période revenait au
      // rechargement suivant malgré la réinitialisation.
      await deleteAnnualPeriodFromCloud(y);
    }
    renderAnnual();
    alert('Compteur annuel enregistré.');
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  } finally {
    if (btn) btn.disabled = false;
  }
});

function getUserNameTokens() {
  return [...new Set(getAccountIdentity().tokens)];
}

function getSelectedWeekBounds() {
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  base.setDate(base.getDate() - ((base.getDay() + 6) % 7) + weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    return d;
  });
  return {
    days,
    weekStartIso: isoDate(days[0]),
    weekEndIso: isoDate(days[6])
  };
}

function getPlanningForWeek(weekStartIso) {
  if (!weekStartIso || !sharedPlannings.length) return null;
  return sharedPlannings
    .filter((p) => p.weekStart && mondayOf(p.weekStart) === weekStartIso)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] || null;
}

function formatPlanningDaysShort(raw) {
  const clean = String(raw || '').replace(/\s*[-–—]\s*/g, '–').replace(/\s+/g, ' ').trim();
  return clean ? capitalizeFirst(clean) : '';
}

function getPlanSiteCacheKey(plan) {
  const uid = userProfile?.uid || currentUser?.uid || '';
  const tokens = getUserNameTokens();
  if (!plan || !tokens.length) return '';
  return `${uid}:${plan.id}:${tokens.join('_')}:v6`;
}

async function resolveUserSiteFromPlanning(plan) {
  const tokens = getUserNameTokens();
  const cacheKey = getPlanSiteCacheKey(plan);
  if (!cacheKey || typeof parseUserSitesFromPlanningFile !== 'function') return null;

  if (planSiteCache.has(cacheKey)) return planSiteCache.get(cacheKey);

  try {
    const file = await getSharedPlanningFile(plan.id, plan.fileName || 'planning.pdf');
    if (!file) {
      planSiteCache.set(cacheKey, null);
      return null;
    }

    const rawMatches = await parseUserSitesFromPlanningFile(file, tokens);
    if (!rawMatches || !rawMatches.length) {
      planSiteCache.set(cacheKey, null);
      return null;
    }

    const seen = new Set();
    const cleaned = [];
    for (const m of rawMatches) {
      const daysShort = formatPlanningDaysShort(m.daysLabel);
      const sig = `${m.label}|${daysShort}|${m.shift}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      cleaned.push({ ...m, daysShort });
    }

    planSiteCache.set(cacheKey, cleaned);
    return cleaned;
  } catch (err) {
    console.warn('Extraction chantier depuis le planning impossible :', err);
    return null;
  }
}

function renderWeekSiteDisplay(matches, wLabel, applyFallbackSites) {
  if (!matches || !matches.length) {
    applyFallbackSites(`${wLabel} (nom non trouvé sur le planning)`);
    return;
  }

  const hasSplitDays = matches.some((m) => Boolean(m.daysShort));
  const activeMatches = hasSplitDays ? matches : [matches[0]];
  const uniqueLabels = [...new Set(activeMatches.map((m) => m.label))];

  if (!hasSplitDays || uniqueLabels.length === 1) {
    const m = activeMatches[0];
    $('dashSite').textContent = m.label;
    // Point 17 du lot « calendrier » (2026-12-23) : le libellé de type de
    // semaine a été supprimé à la demande de Maxime — plus aucune mention
    // quand les jours ne sont pas découpés dans le planning.
    const meta = [
      hasSplitDays ? m.daysShort : '',
      m.city && m.code3 ? `Chantier ${m.code3}` : '',
      m.shift,
      wLabel
    ].filter(Boolean);
    $('dashSiteNote').textContent = meta.join(' · ');
  } else {
    $('dashSite').textContent = uniqueLabels.join(' · ');
    const splitParts = activeMatches.map((m) => {
      const siteTag = m.code3 ? `${m.label} · #${m.code3}` : m.label;
      return `${m.daysShort || 'Semaine'} : ${siteTag}${m.shift ? ' (' + m.shift + ')' : ''}`;
    });
    if (wLabel) splitParts.push(wLabel);
    $('dashSiteNote').textContent = splitParts.join(' · ');
  }
}

function renderWeek() {
  const { weekStartIso, weekEndIso } = getSelectedWeekBounds();

  const dStart = new Date(`${weekStartIso}T12:00:00`);
  const dEnd = new Date(`${weekEndIso}T12:00:00`);
  const sameMonth = dStart.getMonth() === dEnd.getMonth() && dStart.getFullYear() === dEnd.getFullYear();
  const startStr = dStart.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: sameMonth ? undefined : 'short'
  });
  const endStr = dEnd.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short'
  });
  const spanLabel = `${startStr}–${endStr}`;

  $('activityWeek').innerHTML = `${esc(getISOWeek(weekStartIso))} <small style="font-size:11px;font-weight:500;color:var(--muted);">(${esc(spanLabel)})</small>`;
  $('activityStatus').textContent = weekOffset === 0 ? 'Semaine actuelle' : 'Voir semaine actuelle';

  const t = items.filter((x) => x.kind === 'time' && x.date >= weekStartIso && x.date <= weekEndIso);
  const worked = t.filter((x) => !isDeductibleAbsence(x));
  const absences = t
    .filter((x) => isDeductibleAbsence(x) && getAbsenceHours(x) > 0)
    .sort((a, b) => safeCmp(a.date, b.date));

  const totalH = worked.reduce((a, x) => a + (Number(x.hours) || 0), 0);
  const count = new Set(worked.filter((x) => Number(x.hours) > 0).map((x) => x.date)).size;
  const nights = new Set(worked.filter((x) => x.type === 'Nuit').map((x) => x.date)).size;
  const dayShifts = new Set(worked.filter((x) => x.type === 'Jour').map((x) => x.date)).size;
  const fallbackSites = [...new Set(worked.map((x) => formatSiteDisplay(x)).filter((s) => s && s !== 'Chantier non précisé'))];

  const dMap = dailyNetMap(worked);
  const vals = [...dMap.values()];
  const feesByDate = new Map();
  for (const x of t) {
    if (!canHaveIndemnities(x)) continue;
    const prev = feesByDate.get(x.date) || [false, false];
    feesByDate.set(x.date, [prev[0] || x.gd21 === true, prev[1] || x.meal21 === true]);
  }
  let gdCount = 0;
  let mealCount = 0;
  for (const [hasGd, hasMeal] of feesByDate.values()) {
    gdCount += Number(hasGd);
    mealCount += Number(hasMeal);
  }
  const weekFeesTotal = gdCount * (settingOrDefault('gdRate')) + mealCount * (settingOrDefault('mealRate'));
  const workedFeesTotal = vals.reduce((n, x) => n + x.fees, 0);
  const extraAbsenceFees = Math.max(0, weekFeesTotal - workedFeesTotal);
  const weekNetTotal = vals.reduce((n, x) => n + x.net, 0) + extraAbsenceFees;

  $('dashHours').textContent = hoursLabel(totalH);
  if (absences.length) {
    const byReason = new Map();
    for (const x of absences) {
      const reason = isPaidLeaveEntry(x)
        ? 'Congé payé'
        : isUnpaidLeaveEntry(x)
          ? 'Congé sans solde'
          : 'Absence non rémunérée';
      byReason.set(reason, (byReason.get(reason) || 0) + getAbsenceHours(x));
    }
    const lostText = [...byReason.entries()]
      .map(([reason, h]) => `−${hoursLabel(h)} · ${reason}`)
      .join(' / ');
    $('lastHours').innerHTML = `<span style="color:var(--danger-txt);">${esc(lostText)}</span>`;
  } else {
    $('lastHours').textContent = t.length ? 'Cumul de la semaine' : 'Aucun pointage';
  }
  $('dashNightCount').textContent = `${count} jour${count > 1 ? 's' : ''}`;
  $('dashDayCount').textContent = `${dayShifts} de jour · ${nights} de nuit`;
  $('weekFees25').textContent = (vals.length || weekFeesTotal > 0) ? `${gdCount} GD · ${mealCount} repas · ${money(weekFeesTotal)}` : '';
  $('weekGain26').textContent = (vals.length || weekFeesTotal > 0) ? `Valeur nette estimée : ${money(weekNetTotal)}` : '';

  const applyFallbackSites = (notePrefix = '') => {
    $('dashSite').textContent = fallbackSites.length === 1 ? fallbackSites[0] : fallbackSites.length ? fallbackSites.join(' · ') : '—';
    $('dashSiteNote').textContent = fallbackSites.join(' · ') || notePrefix || 'Aucun planning publié pour cette semaine';
  };

  const plan = getPlanningForWeek(weekStartIso);
  if (!plan) {
    applyFallbackSites();
    return;
  }

  const wLabel = plan.weekLabel || getISOWeek(weekStartIso);
  const cacheKey = getPlanSiteCacheKey(plan);
  if (cacheKey && planSiteCache.has(cacheKey)) {
    renderWeekSiteDisplay(planSiteCache.get(cacheKey), wLabel, applyFallbackSites);
    return;
  }

  const seq = ++weekSiteSeq;
  $('dashSite').textContent = '…';
  $('dashSiteNote').textContent = `Lecture du ${wLabel}...`;

  resolveUserSiteFromPlanning(plan).then((matches) => {
    if (seq !== weekSiteSeq) return;
    renderWeekSiteDisplay(matches, wLabel, applyFallbackSites);
  });
}

on('activityPrev', 'click', () => { weekOffset--; renderWeek(); syncPlanViewerToSelectedWeek(); });
on('activityNext', 'click', () => { weekOffset++; renderWeek(); syncPlanViewerToSelectedWeek(); });
on('activityToday', 'click', () => { weekOffset = 0; renderWeek(); syncPlanViewerToSelectedWeek(); });

/* =========================================
   PLANNING COMMUN & AGENDA PERSONNALISÉ (UNIFIÉS SUR ACCUEIL)
   ========================================= */
function applyPlanZoom() {
  if ($('planZoomResetBtn')) $('planZoomResetBtn').textContent = `${planZoomPct} %`;
  if ($('planZoomOutBtn')) $('planZoomOutBtn').disabled = !currentPlanId || planZoomPct <= 75;
  if ($('planZoomInBtn')) $('planZoomInBtn').disabled = !currentPlanId || planZoomPct >= 200;
  document.querySelectorAll('#planViewerContent .plan-page-canvas').forEach((canvas) => {
    canvas.style.width = `${planZoomPct}%`;
  });
}

window.setPlanZoom = (delta) => {
  if (!currentPlanId) return;
  planZoomPct = Math.min(200, Math.max(75, planZoomPct + Number(delta || 0)));
  applyPlanZoom();
  schedulePlanRerender();
};

window.resetPlanZoom = () => {
  if (!currentPlanId) return;
  planZoomPct = 100;
  applyPlanZoom();
  schedulePlanRerender();
};

function cropCanvasWhiteSpace(sourceCanvas, pad = 16) {
  const { width, height } = sourceCanvas;
  if (!width || !height) return sourceCanvas;
  // Zone utile exprimée en fractions de la page pleine : permet de
  // réappliquer le même rognage lors des re-rendus HD (zoom) sans
  // rescanner les pixels à chaque fois.
  sourceCanvas.__cropFrac = { fx: 0, fy: 0, fw: 1, fh: 1 };
  const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  const { data } = srcCtx.getImageData(0, 0, width, height);

  const rowHasContent = new Uint8Array(height);
  const rowLeft = new Int32Array(height).fill(width);
  const rowRight = new Int32Array(height).fill(-1);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    let count = 0;
    let minX = width;
    let maxX = -1;
    for (let x = 0; x < width; x++) {
      const i = rowOffset + x * 4;
      const a = data[i + 3];
      if (a < 20) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (r < 238 || g < 238 || b < 238) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    if (count >= 2) {
      rowHasContent[y] = 1;
      rowLeft[y] = minX;
      rowRight[y] = maxX;
    }
  }

  let top = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    if (rowHasContent[y]) {
      if (top === -1) top = y;
      bottom = y;
    }
  }

  if (top === -1 || bottom < top) return sourceCanvas;

  const minGap = Math.max(36, Math.round(height * 0.055));
  const maxFooterHeight = Math.round(height * 0.06);
  let trimmed = true;
  while (trimmed) {
    trimmed = false;
    let footerStart = bottom;
    while (footerStart > top && rowHasContent[footerStart - 1]) {
      footerStart--;
    }
    const footerHeight = bottom - footerStart + 1;
    if (footerHeight <= maxFooterHeight && footerStart > top) {
      let prevContent = footerStart - 1;
      while (prevContent > top && !rowHasContent[prevContent]) {
        prevContent--;
      }
      const gap = footerStart - prevContent - 1;
      if (gap >= minGap && prevContent >= top) {
        bottom = prevContent;
        trimmed = true;
      }
    }
  }

  let left = width;
  let right = -1;
  for (let y = top; y <= bottom; y++) {
    if (!rowHasContent[y]) continue;
    if (rowLeft[y] < left) left = rowLeft[y];
    if (rowRight[y] > right) right = rowRight[y];
  }

  if (right < left) return sourceCanvas;

  const cropX = Math.max(0, left - pad);
  const cropY = Math.max(0, top - pad);
  const cropW = Math.min(width - cropX, right - left + pad * 2);
  const cropH = Math.min(height - cropY, bottom - top + pad * 2);

  if (cropW <= 0 || cropH <= 0 || (cropW === width && cropH === height)) {
    return sourceCanvas;
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const outCtx = outCanvas.getContext('2d');
  outCtx.drawImage(sourceCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  outCanvas.__cropFrac = { fx: cropX / width, fy: cropY / height, fw: cropW / width, fh: cropH / height };
  return outCanvas;
}

function getLatestUploadedPlanning() {
  if (!sharedPlannings.length) return null;
  return [...sharedPlannings].sort((a, b) => {
    const ca = String(a.createdAt || '');
    const cb = String(b.createdAt || '');
    if (cb !== ca) return cb.localeCompare(ca);
    return String(b.weekStart || '').localeCompare(String(a.weekStart || ''));
  })[0];
}

function resetPlanViewer() {
  planLoadSeq++;
  destroyPlanPdfDoc();
  currentPlanId = null;
  if ($('planViewer')) $('planViewer').classList.add('hidden');
  if ($('planViewerContent')) $('planViewerContent').innerHTML = '';
  if (currentPlanPdfUrl) {
    URL.revokeObjectURL(currentPlanPdfUrl);
    currentPlanPdfUrl = null;
  }
}

function showEmptyPlanViewerForWeek(weekStartIso) {
  planLoadSeq++;
  destroyPlanPdfDoc();
  currentPlanId = null;
  if (currentPlanPdfUrl) {
    URL.revokeObjectURL(currentPlanPdfUrl);
    currentPlanPdfUrl = null;
  }
  const viewer = $('planViewer');
  if (!viewer) return;
  const wLabel = getISOWeek(weekStartIso) || 'Semaine sélectionnée';
  if ($('planViewerKicker')) $('planViewerKicker').textContent = 'PLANNING DE LA SEMAINE';
  if ($('planViewerTitle')) $('planViewerTitle').textContent = `${wLabel} — Aucun planning publié`;
  if ($('planViewerContent')) {
    $('planViewerContent').innerHTML = `<div class="empty">Aucun planning PDF publié pour la ${esc(wLabel)} (semaine du ${esc(formatDateSlash(weekStartIso))}).</div>`;
  }
  applyPlanZoom();
  viewer.classList.remove('hidden');
}

function syncPlanViewerToSelectedWeek() {
  const { weekStartIso } = getSelectedWeekBounds();
  const plan = getPlanningForWeek(weekStartIso);
  if (plan) {
    if (currentPlanId !== plan.id || $('planViewer')?.classList.contains('hidden')) {
      openPlanPdf(plan.id, { scroll: false, fromWeekNav: true });
    }
  } else {
    showEmptyPlanViewerForWeek(weekStartIso);
  }
}

window.toggleCollapsePlanViewer = (forceState) => {
  const viewer = $('planViewer');
  const content = $('planViewerContent');
  const btn = $('toggleCollapsePlanBtn');
  if (!viewer || !content) return;
  const next = typeof forceState === 'boolean' ? forceState : !isPlanViewerCollapsed;
  isPlanViewerCollapsed = next;
  viewer.classList.toggle('collapsed', next);
  content.classList.toggle('hidden', next);
  if (btn) btn.textContent = next ? '▸ Afficher' : '▾ Réduire';
};

window.planTab = (tab) => {
  ['company', 'agenda'].forEach((k) => {
    const panel = $('panel-plan-' + k);
    const btn = $('tab-plan-' + k);
    if (panel) panel.classList.toggle('hidden', k !== tab);
    if (btn) btn.classList.toggle('active', k === tab);
    syncTabAria(btn, k === tab);
  });
  if (tab === 'agenda') renderCalendar();
};

function updatePlanWeekNum() {
  if ($('planWeekNum') && $('planWeek')) {
    $('planWeekNum').value = getISOWeek($('planWeek').value);
  }
}
on('planWeek', 'change', updatePlanWeekNum);

on('planForm', 'submit', async (e) => {
  e.preventDefault();
  if (!isAdmin()) {
    alert('Action réservée aux administrateurs.');
    return;
  }
  const f = $('planFile').files[0];
  if (!f) return;
  if (f.size > 15 * 1024 * 1024) {
    alert('Le fichier PDF dépasse 15 Mo. Compresse-le avant de le publier.');
    return;
  }

  $('addPlanBtn').disabled = true;
  $('planStatus').textContent = `Envoi de "${f.name}" sur Firestore en cours...`;

  let pages = 0;
  let metaPdf = null;
  try {
    if (window.pdfjsLib) {
      metaPdf = await loadPdfDocument(f);
      pages = metaPdf.numPages || 0;
    }
  } catch (pdfErr) {
    console.warn('Lecture du nombre de pages impossible :', pdfErr);
  } finally {
    if (metaPdf) await metaPdf.destroy().catch(() => {});
  }

  try {
    const weekStart = mondayOf($('planWeek').value);
    const weekLabel = getISOWeek(weekStart);

    const created = await publishSharedPlanning({
      weekStart,
      weekLabel,
      fileName: f.name,
      pages,
      file: f
    });

    sharedPlannings = await getSharedPlannings();
    planSiteCache.clear();
    await syncExistingPointagesWithPlanning();
    e.target.reset();
    $('planWeek').value = plusDays(mondayOf(isoDate()), 7);
    updatePlanWeekNum();
    $('planStatus').textContent = `✓ ${weekLabel} publiée pour toute l'équipe.`;
    if ($('planImportCard')) $('planImportCard').open = false;
    renderPlanPdfs();
    renderWeek();
    renderTimes();
    if (!$('travel')?.classList.contains('hidden')) renderTravel();
    await autofillSiteCodeFromPlanningIfNeeded(true);
    await openPlanPdf(created.id, { scroll: true });
  } catch (err) {
    console.error(err);
    $('planStatus').textContent = `Erreur de publication : ${err.message || err}`;
  } finally {
    $('addPlanBtn').disabled = false;
  }
});

on('refreshPlansBtn', 'click', async () => {
  $('refreshPlansBtn').disabled = true;
  try {
    sharedPlannings = await getSharedPlannings();
    planSiteCache.clear();
    await syncExistingPointagesWithPlanning();
    renderPlanPdfs();
    renderWeek();
    renderTimes();
    if (!$('travel')?.classList.contains('hidden')) renderTravel();
    await autofillSiteCodeFromPlanningIfNeeded(false);
    const targetPlan = getPlanningForWeek(getSelectedWeekBounds().weekStartIso) || getLatestUploadedPlanning();
    if (targetPlan && targetPlan.id !== currentPlanId) {
      await openPlanPdf(targetPlan.id, { scroll: false });
    } else if (!targetPlan) {
      resetPlanViewer();
    }
  } catch (err) {
    console.error(err);
    alert('Impossible de rafraîchir les plannings.');
  } finally {
    $('refreshPlansBtn').disabled = false;
  }
});

function enablePlanPan(wrap) {
  let isDown = false;
  let startX = 0;
  let startY = 0;
  let scrollLeft = 0;
  let scrollTop = 0;

  wrap.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0) return;
    isDown = true;
    wrap.classList.add('dragging');
    wrap.setPointerCapture(e.pointerId);
    startX = e.clientX;
    startY = e.clientY;
    scrollLeft = wrap.scrollLeft;
    scrollTop = wrap.scrollTop;
    e.preventDefault();
  });

  wrap.addEventListener('pointermove', (e) => {
    if (!isDown) return;
    wrap.scrollLeft = scrollLeft - (e.clientX - startX);
    wrap.scrollTop = scrollTop - (e.clientY - startY);
  });

  const stopDrag = (e) => {
    if (!isDown) return;
    isDown = false;
    wrap.classList.remove('dragging');
    if (e && wrap.hasPointerCapture?.(e.pointerId)) {
      wrap.releasePointerCapture(e.pointerId);
    }
  };

  wrap.addEventListener('pointerup', stopDrag);
  wrap.addEventListener('pointercancel', stopDrag);
  wrap.addEventListener('lostpointercapture', stopDrag);
}

/* =========================================
   RENDU PLANNING HD — chaque page est rendue à la résolution réelle
   d'affichage (largeur affichée × devicePixelRatio × zoom), sur tous
   les écrans, et re-rendue quand le zoom augmente, au lieu d'étirer
   un canvas basse résolution (cause de l'ancien flou : facteur
   plafonné à 1,5/2 quel que soit l'écran, et simple étirement CSS
   au zoom). Plafonds mémoire (iOS) : 4096 px par côté — limite dure
   des canvas Safari — et 6 Mpx par page (≈ 24 Mo par canvas) ; le
   besoin réel d'un planning A4 paysage reste très en dessous
   (≈ 0,9 Mpx sur iPhone à 100 %, ≈ 3,7 Mpx au zoom 200 %).
   ========================================= */
const PLAN_MAX_CANVAS_SIDE = 4096;
const PLAN_MAX_CANVAS_PIXELS = 6000000;
let planPdfDoc = null;      // document PDF conservé pour les re-rendus au zoom
let planPageCrops = [];     // zone utile de chaque page (fractions de la page pleine)
let planRenderFactor = 0;   // facteur de netteté du rendu actuellement affiché
let planRerenderTimer = null;

function planTargetFactor() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const zoom = Math.max(0.5, (planZoomPct || 100) / 100);
  return Math.max(1.25, dpr) * zoom;
}

function planViewportFor(page, containerWidth, factor) {
  const base = page.getViewport({ scale: 1 });
  let scale = (containerWidth / base.width) * factor;
  let viewport = page.getViewport({ scale });
  const over = Math.max(
    viewport.width / PLAN_MAX_CANVAS_SIDE,
    viewport.height / PLAN_MAX_CANVAS_SIDE,
    Math.sqrt((viewport.width * viewport.height) / PLAN_MAX_CANVAS_PIXELS)
  );
  if (over > 1) {
    scale /= over;
    viewport = page.getViewport({ scale });
  }
  return viewport;
}

function applyPlanCropFrac(sourceCanvas, frac) {
  if (!frac || (frac.fx === 0 && frac.fy === 0 && frac.fw === 1 && frac.fh === 1)) return sourceCanvas;
  const cropW = Math.max(1, Math.round(sourceCanvas.width * frac.fw));
  const cropH = Math.max(1, Math.round(sourceCanvas.height * frac.fh));
  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = cropH;
  out.getContext('2d').drawImage(
    sourceCanvas,
    Math.round(sourceCanvas.width * frac.fx), Math.round(sourceCanvas.height * frac.fy), cropW, cropH,
    0, 0, cropW, cropH
  );
  return out;
}

async function renderPlanPages(wrap, seq, withCrop) {
  const pdf = planPdfDoc;
  if (!pdf) return;
  const containerWidth = Math.max(320, ($('planViewerContent')?.clientWidth || 800) - 8);
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    if (seq !== planLoadSeq || planPdfDoc !== pdf) return;
    const viewport = planViewportFor(page, containerWidth, planRenderFactor);
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = Math.round(viewport.width);
    tempCanvas.height = Math.round(viewport.height);
    const ctx = tempCanvas.getContext('2d', { alpha: false });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    await page.render({ canvasContext: ctx, viewport, intent: 'display' }).promise;
    if (seq !== planLoadSeq || planPdfDoc !== pdf) return;
    let finalCanvas;
    if (withCrop) {
      finalCanvas = cropCanvasWhiteSpace(tempCanvas, 16);
      planPageCrops[p - 1] = finalCanvas.__cropFrac || { fx: 0, fy: 0, fw: 1, fh: 1 };
    } else {
      finalCanvas = applyPlanCropFrac(tempCanvas, planPageCrops[p - 1]);
    }
    finalCanvas.className = 'plan-page-canvas';
    wrap.appendChild(finalCanvas);
  }
}

function destroyPlanPdfDoc() {
  if (planRerenderTimer) { clearTimeout(planRerenderTimer); planRerenderTimer = null; }
  if (planPdfDoc) { planPdfDoc.destroy().catch(() => {}); planPdfDoc = null; }
  planPageCrops = [];
  planRenderFactor = 0;
}

// Après un changement de zoom, applyPlanZoom étire le canvas existant
// (retour visuel immédiat), puis on re-rend les pages à la résolution
// du nouveau niveau de zoom pour retrouver la netteté.
function schedulePlanRerender() {
  if (!planPdfDoc || !currentPlanId) return;
  if (planRerenderTimer) clearTimeout(planRerenderTimer);
  planRerenderTimer = setTimeout(async () => {
    planRerenderTimer = null;
    if (!planPdfDoc || !planRenderFactor) return;
    const target = planTargetFactor();
    if (Math.abs(target - planRenderFactor) / planRenderFactor < 0.05) return;
    const seq = planLoadSeq;
    const oldWrap = document.querySelector('#planViewerContent .plan-canvas-wrap');
    if (!oldWrap) return;
    const prevScrollTop = oldWrap.scrollTop;
    const prevScrollLeft = oldWrap.scrollLeft;
    planRenderFactor = target;
    const wrap = document.createElement('div');
    wrap.className = 'plan-canvas-wrap';
    enablePlanPan(wrap);
    try {
      await renderPlanPages(wrap, seq, false);
    } catch (err) {
      console.error(err);
      return;
    }
    if (seq !== planLoadSeq || !planPdfDoc) return;
    $('planViewerContent').replaceChildren(wrap);
    wrap.scrollTop = prevScrollTop;
    wrap.scrollLeft = prevScrollLeft;
    applyPlanZoom();
  }, 250);
}

window.openPlanPdf = async (id, options = {}) => {
  const { scroll = true, fromWeekNav = false } = options;
  const plan = sharedPlannings.find((x) => x.id === id);
  if (!plan) return;
  const seq = ++planLoadSeq;
  const label = plan.weekLabel || getISOWeek(plan.weekStart) || 'Planning';
  const latest = getLatestUploadedPlanning();
  currentPlanId = plan.id;

  if ($('planViewerKicker')) {
    $('planViewerKicker').textContent = fromWeekNav
      ? 'PLANNING DE LA SEMAINE'
      : latest && latest.id === plan.id
        ? 'DERNIER PLANNING PUBLIÉ'
        : 'PLANNING CONSULTÉ';
  }
  $('planViewerTitle').textContent = `${label} — ${plan.fileName || ''} (chargement...)`;
  $('planViewerContent').innerHTML = '<div class="empty">Chargement du planning en cours...</div>';
  $('planViewer').classList.remove('hidden');
  if (!fromWeekNav) {
    toggleCollapsePlanViewer(false);
  }
  if (scroll) {
    $('planViewer').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  try {
    const file = await getSharedPlanningFile(plan.id, plan.fileName || 'planning.pdf');
    if (seq !== planLoadSeq) return;
    if (!file) {
      $('planViewerContent').innerHTML = '<div class="empty">Fichier PDF introuvable sur le serveur.</div>';
      return;
    }

    if (!window.pdfjsLib) {
      if (currentPlanPdfUrl) URL.revokeObjectURL(currentPlanPdfUrl);
      currentPlanPdfUrl = URL.createObjectURL(file);
      $('planViewerTitle').textContent = `${label} — ${plan.fileName || ''}`;
      $('planViewerContent').innerHTML = `<iframe class="preview-pdf" src="${currentPlanPdfUrl}#toolbar=0&navpanes=0&view=FitH"></iframe>`;
      return;
    }

    destroyPlanPdfDoc();
    planPdfDoc = await loadPdfDocument(file);
    if (seq !== planLoadSeq) { destroyPlanPdfDoc(); return; }

    const wrap = document.createElement('div');
    wrap.className = 'plan-canvas-wrap';
    enablePlanPan(wrap);

    planRenderFactor = planTargetFactor();
    await renderPlanPages(wrap, seq, true);
    if (seq !== planLoadSeq) return;

    $('planViewerTitle').textContent = `${label} — ${plan.fileName || ''}`;
    $('planViewerContent').replaceChildren(wrap);
    applyPlanZoom();
  } catch (err) {
    if (seq !== planLoadSeq) return;
    destroyPlanPdfDoc();
    console.error(err);
    $('planViewerContent').innerHTML = `<div class="empty">Erreur lors du chargement : ${esc(err.message || err)}</div>`;
  }
};

window.downloadSharedPlan = async (id) => {
  const plan = sharedPlannings.find((x) => x.id === id);
  if (!plan) return;
  try {
    const file = await getSharedPlanningFile(plan.id, plan.fileName || 'planning.pdf');
    if (!file) {
      alert('Fichier PDF introuvable.');
      return;
    }
    downloadBlob(plan.fileName || 'planning.pdf', file);
  } catch (err) {
    console.error(err);
    alert(`Erreur lors du téléchargement : ${err.message || err}`);
  }
};

window.deleteSharedPlan = async (id) => {
  if (!isAdmin()) return;
  const plan = sharedPlannings.find((x) => x.id === id);
  if (!plan) return;
  if (!confirm(`Supprimer le planning "${plan.weekLabel || plan.fileName}" pour toute l'équipe ?`)) return;
  try {
    await deleteSharedPlanning(plan);
    sharedPlannings = await getSharedPlannings();
    planSiteCache.clear();
    renderPlanPdfs();
    renderWeek();
    if (!$('travel')?.classList.contains('hidden')) renderTravel();
    const targetPlan = getPlanningForWeek(getSelectedWeekBounds().weekStartIso) || getLatestUploadedPlanning();
    if (targetPlan) {
      await openPlanPdf(targetPlan.id, { scroll: false });
    } else {
      resetPlanViewer();
    }
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la suppression : ${err.message || err}`);
  }
};

function renderPlanPdfs() {
  const admin = isAdmin();
  $('planCountBadge').textContent = sharedPlannings.length;
  $('planPdfList').innerHTML = renderChronoFolders(
    'plans',
    sharedPlannings,
    (plan) => plan.weekStart || (plan.createdAt ? isoDate(new Date(plan.createdAt)) : ''),
    (plan) => {
      const wLabel = plan.weekLabel || getISOWeek(plan.weekStart) || 'Planning';
      return `
        <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:6px 0;">
          <div>
            <span class="tag peach" style="margin-right:8px;">${esc(wLabel)}</span>
            <b>Du ${esc(plan.weekStart ? plan.weekStart.split('-').reverse().join('/') : '—')}</b>
            <br><small class="muted">${esc(plan.fileName)}${plan.pages ? ' · ' + plan.pages + ' page(s)' : ''}${plan.publishedBy ? ' · Publié par ' + esc(plan.publishedBy) : ''}</small>
          </div>
          <div class="actions">
            <button type="button" class="primary" onclick="openPlanPdf(${jsArg(plan.id)})">Consulter</button>
            <button type="button" onclick="downloadSharedPlan(${jsArg(plan.id)})">Télécharger PDF</button>
            ${admin ? `<button type="button" class="danger" onclick="deleteSharedPlan(${jsArg(plan.id)})">Supprimer</button>` : ''}
          </div>
        </div>`;
    },
    '<div class="empty">Aucun planning publié pour le moment.</div>'
  );
}

/* Agenda personnalisé & Calendrier mensuel / hebdomadaire */
const AGENDA_CAT_LABELS = {
  jour: 'Chantier Jour',
  nuit: 'Chantier Nuit',
  repos: 'Repos',
  conge: 'Congé / RTT',
  formation: 'Formation',
  perso: 'Personnel'
};

function syncSelectedCalUI() {
  const activeDate = selectedCalDate || isoDate();
  if ($('agDate') && $('agDate').value !== activeDate) {
    $('agDate').value = activeDate;
  }
  if ($('calSelectedLabel')) {
    $('calSelectedLabel').textContent = dateFR(activeDate);
  }
  if ($('agendaDrawerDateHint')) {
    $('agendaDrawerDateHint').textContent = formatDateSlash(activeDate);
  }
  if ($('calModeMonth')) {
    $('calModeMonth').classList.toggle('active', !calWeekMode);
  }
  if ($('calModeWeek')) {
    $('calModeWeek').classList.toggle('active', calWeekMode);
  }
}

window.setCalViewMode = (isWeek) => {
  const next = Boolean(isWeek);
  if (calWeekMode === next) return;
  calWeekMode = next;
  if (calWeekMode) {
    const anchor = selectedCalDate || isoDate();
    const curMon = mondayOf(isoDate());
    const selMon = mondayOf(anchor);
    const diffDays = Math.round((new Date(`${selMon}T12:00:00`) - new Date(`${curMon}T12:00:00`)) / 86400000);
    calWeekOffset = Math.round(diffDays / 7);
  } else {
    calWeekOffset = 0;
  }
  renderCalendar();
};

function buildCalendarDayBadges(dayTimes, dayEvents, gdRateVal, mealRateVal) {
  const badges = [];
  if (dayTimes.length) {
    const hasPaidLeave = dayTimes.some((x) => isPaidLeaveEntry(x));
    const hasUnpaidLeave = dayTimes.some((x) => isUnpaidLeaveEntry(x));
    const hasUnpaidAbs = dayTimes.some((x) => isUnpaidAbsenceOnly(x));
    const workedH = dayTimes.filter((x) => !isDeductibleAbsence(x)).reduce((n, x) => n + (Number(x.hours) || 0), 0);
    const hasNight = dayTimes.some((x) => x.type === 'Nuit' && !isDeductibleAbsence(x));
    const hasGD = dayTimes.some((x) => x.gd21 === true && canHaveIndemnities(x));
    const hasMeal = dayTimes.some((x) => x.meal21 === true && canHaveIndemnities(x));

    if (hasPaidLeave) {
      const ch = dayTimes.filter((x) => isPaidLeaveEntry(x)).reduce((n, x) => n + getAbsenceHours(x), 0);
      badges.push(`<span class="cal-badge cat-conge">${ch > 0 ? `Congé payé · ${hoursLabel(ch)}` : 'Congé payé (sam.)'}</span>`);
    } else if (hasUnpaidLeave) {
      const uh = dayTimes.filter((x) => isUnpaidLeaveEntry(x)).reduce((n, x) => n + getAbsenceHours(x), 0);
      badges.push(`<span class="cal-badge" style="background:var(--danger-bg);color:var(--danger-txt);">Sans solde ${hoursLabel(uh)}</span>`);
    } else if (hasUnpaidAbs) {
      const ah = dayTimes.filter((x) => isUnpaidAbsenceOnly(x)).reduce((n, x) => n + getAbsenceHours(x), 0);
      badges.push(`<span class="cal-badge" style="background:var(--danger-bg);color:var(--danger-txt);">Abs. ${hoursLabel(ah)}</span>`);
    } else if (workedH > 0) {
      const cls = hasNight ? 'cat-nuit' : 'cat-jour';
      badges.push(`<span class="cal-badge ${cls}">${hasNight ? '☾' : '☀'} ${hoursLabel(workedH)}</span>`);
    }

    if (hasGD && hasMeal) {
      badges.push(`<span class="cal-badge" style="background:rgba(240,190,149,0.24);color:var(--peach);">GD + Repas</span>`);
    } else if (hasGD) {
      badges.push(`<span class="cal-badge" style="background:rgba(240,190,149,0.24);color:var(--peach);">GD · ${gdRateVal}€</span>`);
    } else if (hasMeal) {
      badges.push(`<span class="cal-badge" style="background:rgba(110,200,145,0.20);color:#9be8b8;">Repas · ${mealRateVal}€</span>`);
    }
  }

  dayEvents.forEach((ev) => {
    badges.push(`<span class="cal-badge cat-${esc(ev.cat || 'perso')}">${esc(ev.title)}</span>`);
  });

  return badges;
}

function renderCalendar() {
  const now = new Date();
  const todayStr = isoDate();
  if (!selectedCalDate) selectedCalDate = todayStr;

  const events = items.filter((x) => x.kind === 'agenda');
  const timesByDate = new Map();
  items.filter((x) => x.kind === 'time').forEach((x) => {
    const arr = timesByDate.get(x.date) || [];
    arr.push(x);
    timesByDate.set(x.date, arr);
  });

  const gdRateVal = settingOrDefault('gdRate');
  const mealRateVal = settingOrDefault('mealRate');

  const cells = [];
  let summaryYm = '';

  if (calWeekMode) {
    const baseMon = mondayOf(todayStr);
    const weekStartIso = plusDays(baseMon, calWeekOffset * 7);
    const weekEndIso = plusDays(weekStartIso, 6);
    summaryYm = weekStartIso.slice(0, 7);

    const dStart = new Date(`${weekStartIso}T12:00:00`);
    const dEnd = new Date(`${weekEndIso}T12:00:00`);
    const wNum = getISOWeek(weekStartIso);
    const spanLabel = `${dStart.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${dEnd.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    $('calLabel').textContent = `${spanLabel}${wNum ? ` · ${wNum}` : ''}`;

    for (let i = 0; i < 7; i++) {
      const key = plusDays(weekStartIso, i);
      const d = new Date(`${key}T12:00:00`);
      const dayEvents = events.filter((e) => e.date === key);
      const dayTimes = timesByDate.get(key) || [];
      const badges = buildCalendarDayBadges(dayTimes, dayEvents, gdRateVal, mealRateVal);

      cells.push(`
        <button type="button" class="cal-cell ${key === todayStr ? 'today' : ''} ${key === selectedCalDate ? 'selected' : ''}" onclick="selectCalDay('${key}')">
          <span class="cal-num"><span>${d.getDate()}</span>${dayTimes.length ? '<span class="cal-dot" title="Pointage enregistré"></span>' : ''}</span>
          ${badges.join('')}
        </button>
      `);
    }
  } else {
    const viewDate = new Date(now.getFullYear(), now.getMonth() + calOffset, 1, 12, 0, 0);
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const ym = `${year}-${String(month + 1).padStart(2, '0')}`;
    summaryYm = ym;
    $('calLabel').textContent = viewDate.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

    const firstDayIdx = (viewDate.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - firstDayIdx, 12, 0, 0);

    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      const key = isoDate(d);
      const other = d.getMonth() !== month;
      const dayEvents = events.filter((e) => e.date === key);
      const dayTimes = timesByDate.get(key) || [];
      const isMonday = i % 7 === 0;
      const wkMatch = isMonday ? getISOWeek(key).match(/\d+/) : null;
      const wkBadge = wkMatch ? `<span class="cal-wk" title="${esc(getISOWeek(key))}">S${wkMatch[0]}</span>` : '';
      const badges = buildCalendarDayBadges(dayTimes, dayEvents, gdRateVal, mealRateVal);

      cells.push(`
        <button type="button" class="cal-cell ${other ? 'other-month' : ''} ${key === todayStr ? 'today' : ''} ${key === selectedCalDate ? 'selected' : ''}" onclick="selectCalDay('${key}')">
          <span class="cal-num"><span style="display:inline-flex;align-items:center;gap:6px;">${d.getDate()}${wkBadge}</span>${dayTimes.length ? '<span class="cal-dot" title="Pointage enregistré"></span>' : ''}</span>
          ${badges.slice(0, 3).join('')}
          ${badges.length > 3 ? `<small style="font-size:10px;">+${badges.length - 3}</small>` : ''}
        </button>
      `);
    }
  }

  $('calGrid').innerHTML = cells.join('');
  $('calGrid').classList.toggle('cal-week-grid', calWeekMode);
  syncSelectedCalUI();

  if ($('calMonthSummary')) {
    const mh = calcMonthHours(summaryYm);
    const payMonth = addMonths(summaryYm, 1);
    const ind = calcIndemnities(payMonth);
    $('calMonthSummary').innerHTML = `
      <b>Bilan ${esc(monthLabelFR(summaryYm))}</b>
      <p class="muted" style="margin:6px 0 0;font-size:13.5px;">
        Heures (bulletin ${esc(summaryYm)}) : <b style="color:var(--txt);">${mh.workedDays} j</b> (${hoursLabel(mh.workedHours)} · nuit : ${hoursLabel(mh.nightHours)}${mh.overtimeHours > 0 ? ' · H. supp. : ' + hoursLabel(mh.overtimeHours) : ''}${mh.absenceHours > 0 ? ' · retenues : ' + hoursLabel(mh.absenceHours) : ''}) ·
        Déplacements (bulletin ${esc(payMonth)}) : <b class="bilan-dep-amount" style="color:var(--peach);">${ind.days} GD (${money(ind.gd)}) + ${ind.meals} repas (${money(ind.meal)}) = ${money(ind.total)}</b>
      </p>
    `;
  }

  const monthEvents = events.filter((e) => monthOf(e.date) === summaryYm).sort((a, b) => safeCmp(a.date, b.date));
  $('agendaList').innerHTML = monthEvents.length
    ? monthEvents.map((ev) => `
        <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <span class="cal-badge cat-${esc(ev.cat || 'perso')}" style="width:auto;display:inline-block;margin-right:6px;">${esc(AGENDA_CAT_LABELS[ev.cat] || 'Événement')}</span>
            <b style="text-transform:capitalize;">${esc(dateFR(ev.date))}</b> — <b>${esc(ev.title)}</b>
            <br><small class="muted">${ev.start && ev.end ? `${esc(ev.start)}–${esc(ev.end)} · ` : ''}${esc(ev.site || '')}${ev.note ? ' · ' + esc(ev.note) : ''}</small>
          </div>
          <div class="actions">
            <button type="button" onclick="agendaToPointage(${jsArg(ev.id)})">→ Pointage</button>
            <button type="button" class="danger" onclick="removeEntry(${jsArg(ev.id)})">Supprimer</button>
          </div>
        </div>`).join('')
    : '<div class="empty">Aucun événement personnalisé sur ce mois.</div>';
}

window.selectCalDay = (dateStr) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return;
  selectedCalDate = dateStr;
  if ($('agDate')) $('agDate').value = dateStr;
  renderCalendar();
  if ($('agendaDrawer')?.open && $('agTitle')) {
    $('agTitle').focus();
  }
};

window.pointSelectedCalDate = () => {
  const targetDate = selectedCalDate || $('agDate')?.value || isoDate();
  const existing = findTimeByDate(targetDate);
  if (existing) {
    editPointageInForm(existing.id);
    return;
  }
  editingTimeId = null;
  setTimeEditMode(false);
  goToPage('times');
  $('tDate').value = targetDate;
  if ($('tSiteCode')) {
    $('tSiteCode').value = '';
    delete $('tSiteCode').dataset.manualEdited;
  }
  routeDefaults19();
  autofillSiteCodeFromPlanningIfNeeded(true);
  syncPointage();
};

on('agDate', 'change', () => {
  const val = $('agDate').value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    selectedCalDate = val;
    renderCalendar();
  }
});

on('calPrev', 'click', () => {
  if (calWeekMode) calWeekOffset--;
  else calOffset--;
  renderCalendar();
});
on('calNext', 'click', () => {
  if (calWeekMode) calWeekOffset++;
  else calOffset++;
  renderCalendar();
});
on('calToday', 'click', () => {
  calOffset = 0;
  calWeekOffset = 0;
  selectedCalDate = isoDate();
  if ($('agDate')) $('agDate').value = selectedCalDate;
  renderCalendar();
});

on('agendaForm', 'submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    const chosenDate = $('agDate').value || selectedCalDate || isoDate();
    await saveItem({
      kind: 'agenda',
      date: chosenDate,
      title: $('agTitle').value.trim(),
      cat: $('agCat').value,
      start: $('agStart').value,
      end: $('agEnd').value,
      site: $('agSite').value.trim(),
      note: $('agNote').value.trim()
    });
    await refreshItemsKind('agenda');
    selectedCalDate = chosenDate;
    e.target.reset();
    $('agDate').value = selectedCalDate;
    if ($('agendaDrawer')) $('agendaDrawer').open = false;
    renderCalendar();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'ajout à l'agenda : ${err.message || err}`);
  } finally {
    if (btn) btn.disabled = false;
  }
});

window.agendaToPointage = (id) => {
  const ev = items.find((x) => x.id === id && x.kind === 'agenda');
  if (!ev) return;
  const existing = findTimeByDate(ev.date);
  if (existing) {
    editPointageInForm(existing.id);
    return;
  }
  editingTimeId = null;
  setTimeEditMode(false);
  goToPage('times');
  $('tDate').value = ev.date;
  if ($('tSiteCode')) {
    $('tSiteCode').value = '';
    delete $('tSiteCode').dataset.manualEdited;
  }
  const typeMap = { jour: 'Jour', nuit: 'Nuit', conge: 'Congé payé', formation: 'Jour', perso: 'Jour' };
  $('tType').value = typeMap[ev.cat] || 'Jour';
  if ($('absHours')) {
    const isSat = new Date(`${ev.date}T12:00:00`).getDay() === 6;
    $('absHours').value = typeMap[ev.cat] === 'Congé payé' && isSat ? 0 : 7;
  }
  routeDefaults19();
  autofillSiteCodeFromPlanningIfNeeded(true);
  if (ev.cat === 'nuit' && ev.start && ev.end) {
    $('tStart').value = ev.start;
    $('tEnd').value = ev.end;
    syncTripNightDate(true);
  }
  syncPointage();
};
/* =========================================
   N° CHANTIER (3 CHIFFRES) — PRÉ-REMPLISSAGE & SYNCHRO PLANNING
   ========================================= */
function normalizeSiteCode3(val) {
  return String(val ?? '').replace(/\D/g, '').slice(0, 3);
}

function extractExactCode3(val) {
  const m = String(val ?? '').match(/(?:^|[^0-9])(\d{3})(?=$|[^0-9])/);
  return m ? m[1] : '';
}

function formatSiteDisplay(x, preferReportRef = false) {
  const code3 = extractExactCode3(x?.siteCode) || extractExactCode3(x?.site);
  const reportRefs = preferReportRef && x
    ? [...new Set(installations30(x).map((r) => String(r?.ref || '').trim()).filter(Boolean))]
    : [];
  const rawSite = String(x?.site || '').trim();
  const isOnlyDigits = /^\d+$/.test(rawSite);
  const label = reportRefs.join(' / ') || (!isOnlyDigits ? rawSite : '');
  if (code3 && label) {
    return `#${code3} · ${label}`;
  }
  if (code3) {
    return `#${code3}`;
  }
  return label || 'Chantier non précisé';
}

async function resolvePlanningMatchForDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return null;
  const weekStartIso = mondayOf(dateStr);
  const plan = getPlanningForWeek(weekStartIso);
  if (!plan) return null;
  const matches = await resolveUserSiteFromPlanning(plan);
  if (!matches || !matches.length) return null;

  const jsDay = new Date(`${dateStr}T12:00:00`).getDay();
  const targetIdx = jsDay === 0 ? 7 : jsDay;
  const dayOrder = {
    lun: 1, lundi: 1,
    mar: 2, mardi: 2,
    mer: 3, mercredi: 3,
    jeu: 4, jeudi: 4,
    ven: 5, vendredi: 5,
    sam: 6, samedi: 6,
    dim: 7, dimanche: 7
  };
  const shortNames = ['', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
  const fullNames = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const rangeRe = /(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lun|mar|mer|jeu|ven|sam|dim)\s*(?:-|–|—|a|au)\s*(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lun|mar|mer|jeu|ven|sam|dim)/g;
  const singleRe = new RegExp(`\\b(?:${fullNames[targetIdx]}|${shortNames[targetIdx]})\\b`);

  const dayMatch = matches.find((m) => {
    const lbl = normalizeText(m.daysLabel || m.daysShort || '');
    if (!lbl) return false;
    for (const r of lbl.matchAll(rangeRe)) {
      const a = dayOrder[r[1]] || 0;
      const b = dayOrder[r[2]] || 0;
      if (a > 0 && b > 0 && a <= targetIdx && targetIdx <= b) return true;
    }
    return singleRe.test(lbl);
  });

  return dayMatch || matches.find((m) => !m.daysLabel && !m.daysShort) || matches[0];
}

async function autofillSiteCodeFromPlanningIfNeeded(force = false) {
  const codeInput = $('tSiteCode');
  const dateVal = $('tDate')?.value;
  if (!codeInput || !dateVal) return;
  if (editingTimeId && !force) {
    // Point 19 (2026-12-23) : en édition, la recherche planning reste
    // autorisée UNIQUEMENT pour combler un champ vide et non saisi à la
    // main — un code chantier enregistré ou tapé n'est jamais écrasé.
    if (codeInput.value.trim() || codeInput.dataset.manualEdited) return;
  }

  const curType = $('tType')?.value || '';
  if (curType === 'Congé payé' || curType === 'Congé sans solde' || curType === 'Congé') {
    if (force || !codeInput.dataset.manualEdited) {
      codeInput.value = '';
    }
    return;
  }

  const seq = ++siteCodeAutoSeq;
  const match = await resolvePlanningMatchForDate(dateVal);
  if (seq !== siteCodeAutoSeq) return;

  const code3 = extractExactCode3(match?.code3 || '');
  if (code3) {
    if (force || !codeInput.dataset.manualEdited || !codeInput.value.trim()) {
      codeInput.value = code3;
    }
  } else if (force || !codeInput.dataset.manualEdited) {
    codeInput.value = '';
  }
}

function readPlanSyncCache() {
  const uid = userProfile?.uid || currentUser?.uid || '';
  if (!uid) return {};
  try {
    return JSON.parse(localStorage.getItem(`mep_plan_sync_${uid}`) || '{}') || {};
  } catch {
    return {};
  }
}

function writePlanSyncCache(cacheObj) {
  const uid = userProfile?.uid || currentUser?.uid || '';
  if (!uid) return;
  try {
    localStorage.setItem(`mep_plan_sync_${uid}`, JSON.stringify(cacheObj));
  } catch {
    // Ignore si localStorage est indisponible
  }
}

async function syncExistingPointagesWithPlanning() {
  const timeRows = items.filter((x) => x.kind === 'time' && !isPaidLeaveEntry(x) && !isUnpaidLeaveEntry(x));
  if (!timeRows.length || !sharedPlannings.length) return;

  const syncedMap = readPlanSyncCache();
  let cacheDirty = false;
  let changed = false;

  for (const row of timeRows) {
    const existingCode = extractExactCode3(row.siteCode);
    if (existingCode && String(row.site || '').trim()) continue;

    const siteEmbeddedCode = extractExactCode3(row.site);
    if (existingCode || siteEmbeddedCode) {
      const resolvedCode = existingCode || siteEmbeddedCode;
      if (resolvedCode !== (row.siteCode || '')) {
        await updateItem(row.id, { siteCode: resolvedCode });
        changed = true;
      }
      continue;
    }

    const plan = row.date ? getPlanningForWeek(mondayOf(row.date)) : null;
    if (!plan) continue;
    // §6.4 : le marqueur vit aussi dans l'item lui-même (partagé entre
    // appareils), le cache localStorage n'est plus qu'un repli.
    if (syncedMap[row.id] === plan.id || row.planSyncedFor === plan.id) continue;

    const match = await resolvePlanningMatchForDate(row.date);
    syncedMap[row.id] = plan.id;
    cacheDirty = true;
    if (!match) continue;

    const planCode = extractExactCode3(match.code3);
    const nextSite = String(row.site || match.label || match.city || '').trim();
    if (planCode && (planCode !== (row.siteCode || '') || (nextSite && nextSite !== (row.site || '')))) {
      await updateItem(row.id, {
        siteCode: planCode,
        planSyncedFor: plan.id,
        ...(nextSite ? { site: nextSite } : {})
      });
      changed = true;
    } else if (planCode) {
      await updateItem(row.id, { planSyncedFor: plan.id }).catch(() => {});
    }
  }

  if (cacheDirty) writePlanSyncCache(syncedMap);
  if (changed) {
    await refreshItemsKind('time');
  }
}

/* =========================================
   POINTAGES, TRAJETS, ABSENCES, CONGÉS & HISTORIQUE
   ========================================= */
function setTimeEditMode(isEditing) {
  if ($('timeFormTitle')) $('timeFormTitle').textContent = isEditing ? 'Modifier le pointage' : 'Nouveau pointage';
  if ($('timeSubmitBtn')) $('timeSubmitBtn').textContent = isEditing ? '✓ Mettre à jour le pointage' : '✓ Enregistrer mon pointage';
  if ($('cancelTimeEditBtn')) $('cancelTimeEditBtn').classList.toggle('hidden', !isEditing);
}

function resetTimeForm() {
  editingTimeId = null;
  setTimeEditMode(false);
  $('tDate').value = isoDate();
  if (NON_WORKED_TYPES.includes($('tType').value)) {
    $('tType').value = 'Nuit';
  }
  $('tStart').value = '';
  $('tEnd').value = '';
  $('amStart').value = '';
  $('amEnd').value = '';
  $('pmStart').value = '';
  $('pmEnd').value = '';
  if ($('tSiteCode')) {
    $('tSiteCode').value = '';
    delete $('tSiteCode').dataset.manualEdited;
  }
  if ($('tripDate201')) {
    delete $('tripDate201').dataset.manualEdited;
  }
  if ($('tOvertime')) $('tOvertime').value = 0;
  if ($('routeKind')) $('routeKind').value = 'unknown';
  if ($('routeRole19')) $('routeRole19').value = 'Conducteur';
  applyDefaultAbsenceHours();
  routeDefaults19();
  syncPointage();
}

window.cancelTimeEdit = () => {
  resetTimeForm();
  autofillSiteCodeFromPlanningIfNeeded(true);
};

function tripDirectionLabel(mode) {
  if (mode === 'out') return 'Aller chantier';
  if (mode === 'back') return 'Retour domicile';
  if (mode === 'other') return 'Autre';
  return '';
}

function pointageData() {
  const type = $('tType').value;
  const paidLeave = type === 'Congé payé';
  const unpaidLeave = type === 'Congé sans solde';
  const unpaidAbsence = type === 'Absence non rémunérée';
  const absence = unpaidAbsence || unpaidLeave || paidLeave;
  const day = ['Jour', 'Samedi', 'Dimanche / férié'].includes(type);
  const off = NON_WORKED_TYPES.includes(type);
  const allowFees = !off || unpaidAbsence;
  const amStart = $('amStart').value, amEnd = $('amEnd').value, pmStart = $('pmStart').value, pmEnd = $('pmEnd').value;
  const hasAm = Boolean(amStart || amEnd);
  const hasPm = Boolean(pmStart || pmEnd);
  const amOk = !hasAm || Boolean(amStart && amEnd && amStart < amEnd);
  const pmOk = !hasPm || Boolean(pmStart && pmEnd && pmStart < pmEnd);
  const dayValid = (hasAm || hasPm) && amOk && pmOk && (!(hasAm && hasPm) || amEnd <= pmStart);
  const start = day ? (amStart || pmStart) : $('tStart').value;
  const end = day ? (pmEnd || amEnd) : $('tEnd').value;
  const rawAbs = parseDecimal($('absHours')?.value, NaN);
  const absenceHours = absence ? (Number.isFinite(rawAbs) && rawAbs >= 0 ? rawAbs : 0) : 0;
  const valid = paidLeave
    ? (Number.isFinite(rawAbs) && rawAbs >= 0 && rawAbs <= 24)
    : absence
      ? (Number.isFinite(rawAbs) && rawAbs > 0 && rawAbs <= 24)
      : (off || (day ? dayValid : Boolean(start && end)));
  const hours = off
    ? 0
    : day
      ? (amStart && amEnd ? calcDuration(amStart, amEnd) : 0) + (pmStart && pmEnd ? calcDuration(pmStart, pmEnd) : 0)
      : calcDuration(start, end);
  const rawOvertime = off ? 0 : Math.max(0, parseDecimal($('tOvertime')?.value, 0));
  const overtimeHours = Math.min(hours, rawOvertime);
  const routeHours = off || $('tripMode201').value === 'none' ? 0 : (Number($('routeH').value) || 0) + (Number($('routeM').value) || 0) / 60;
  return { type, paidLeave, unpaidLeave, unpaidAbsence, absence, absenceHours, allowFees, day, off, valid, hours, overtimeHours, start, end, amStart, amEnd, pmStart, pmEnd, routeHours };
}

function syncTripNightDate(force = false) {
  const mode = $('tripMode201').value;
  if (mode === 'none') return;
  const tripInput = $('tripDate201');
  if (!tripInput) return;
  if (!force && editingTimeId && tripInput.dataset.manualEdited === '1') {
    if ($('tripDay29')) $('tripDay29').textContent = dateFR(tripInput.value);
    return;
  }
  const baseDate = $('tDate').value;
  if (!baseDate) return;
  const d = new Date(`${baseDate}T12:00:00`);
  if (isNaN(d)) return;
  if (mode === 'back' && $('tType').value === 'Nuit' && $('tStart').value && $('tEnd').value && $('tEnd').value < $('tStart').value) {
    d.setDate(d.getDate() + 1);
  }
  tripInput.value = isoDate(d);
  if ($('tripDay29')) $('tripDay29').textContent = dateFR(tripInput.value);
}

function tripMode201() {
  const mode = $('tripMode201').value;
  const active = mode !== 'none';
  $('tripFields201').classList.toggle('hidden', !active);

  if (!active) {
    $('routeH').value = 0;
    $('routeM').value = 0;
    if ($('routeFrom')) $('routeFrom').value = '';
    if ($('routeTo19')) $('routeTo19').value = '';
    if ($('routeActualH19')) $('routeActualH19').value = '';
    if ($('routeActualM19')) $('routeActualM19').value = '';
    if ($('routeCrew19')) $('routeCrew19').checked = false;
    if ($('routeNote19')) $('routeNote19').value = '';
    if ($('tripDetails201')) $('tripDetails201').open = false;
    if ($('tripDate201')) delete $('tripDate201').dataset.manualEdited;
  } else {
    const d = new Date(`${$('tDate').value}T12:00:00`);
    if (mode === 'back' && $('tType').value === 'Nuit' && $('tStart').value && $('tEnd').value && $('tEnd').value < $('tStart').value) {
      d.setDate(d.getDate() + 1);
    }
    $('tripDate201').value = isNaN(d) ? '' : isoDate(d);
    if ($('tripDetails201')) $('tripDetails201').open = (mode === 'other');
  }

  if ($('tripDay29')) $('tripDay29').textContent = dateFR($('tripDate201').value);
  syncPointage();
}

function routeDefaults19() {
  const d = new Date(`${$('tDate').value}T12:00:00`).getDay();
  const t = $('tType').value;
  const off = NON_WORKED_TYPES.includes(t);
  $('gd21').checked = !off && d >= 1 && d <= 5 && (t === 'Nuit' || d < 5);
  $('meal21').checked = !off && t === 'Jour' && d === 5;
  $('tripMode201').value = off ? 'none' : d === 1 ? 'out' : d === 5 ? 'back' : 'none';
  if (off && $('tOvertime')) $('tOvertime').value = 0;
  tripMode201();
}

function live22() {
  const el = $('live22');
  if (!el) return;
  const x = pointageData(), date = $('tDate').value;
  const rate = Number(settings.rate) || 0;

  const shortMonth = (ym) => capitalizeFirst(
    new Date(`${ym}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })
  );

  const curMonth = monthOf(date || isoDate());
  const nextMonth = addMonths(curMonth, 1);
  const excludeId = editingTimeId || null;
  const pCur = calcPay(curMonth, excludeId);
  const pNext = calcPay(nextMonth, excludeId);
  const curBaseNet = pCur.gross * netCoef() + pCur.gdTotal;
  const nextBaseNet = pNext.gross * netCoef() + pNext.gdTotal;

  if (!date || !x.valid || (!x.off && x.hours <= 0)) {
    el.innerHTML = `
      <div class="grid-2" style="margin:8px 0;">
        <div><small>Gain net estimé</small><div class="metric peach">${money(0)}</div></div>
        <div><small>Primes & indemnités</small><div class="metric">${money(0)}</div></div>
      </div>
      <p class="muted" style="margin:6px 0 0;font-size:13.5px;">
        ${esc(shortMonth(curMonth))} : <b style="color:var(--txt);">${money(curBaseNet)}</b> ·
        ${esc(shortMonth(nextMonth))} : <b style="color:var(--txt);">${money(nextBaseNet)}</b>
      </p>
    `;
    return;
  }

  if (x.absence) {
    const dedBrut = x.absenceHours * rate;
    const dedNet = dedBrut * netCoef();
    const afterCur = Math.max(0, pCur.gross - dedBrut) * netCoef() + pCur.gdTotal;

    if (x.allowFees) {
      const gd = $('gd21').checked;
      const meal = $('meal21').checked;
      const fees = (gd ? settingOrDefault('gdRate') : 0) + (meal ? settingOrDefault('mealRate') : 0);
      const same = items.filter((a) => a.kind === 'time' && a.id !== excludeId && a.date === date && canHaveIndemnities(a));
      const hasGD = same.some((a) => a.gd21), hasMeal = same.some((a) => a.meal21);
      const deltaFeesNext = (gd && !hasGD ? settingOrDefault('gdRate') : 0) + (meal && !hasMeal ? settingOrDefault('mealRate') : 0);
      const afterNext = nextBaseNet + deltaFeesNext;
      const nextDelta = deltaFeesNext > 0 ? ` <span style="color:var(--peach);">(+${money(deltaFeesNext)})</span>` : '';
      el.innerHTML = `
        <div class="grid-2" style="margin:8px 0;">
          <div><small>Retenue nette estimée</small><div class="metric" style="color:var(--danger-txt);">− ${money(dedNet)}</div></div>
          <div><small>Indemnités déplacement (M+1)</small><div class="metric peach">${fees > 0 ? '+ ' : ''}${money(fees)}</div></div>
        </div>
        <p class="muted" style="margin:6px 0 0;font-size:13.5px;">
          ${esc(shortMonth(curMonth))} : <b style="color:var(--danger-txt);">${money(afterCur)}</b> (− ${money(dedNet)}) ·
          ${esc(shortMonth(nextMonth))} : <b style="color:var(--txt);">${money(afterNext)}</b>${nextDelta}
        </p>
      `;
    } else {
      el.innerHTML = `
        <div class="grid-2" style="margin:8px 0;">
          <div><small>Retenue employeur nette</small><div class="metric" style="color:var(--danger-txt);">− ${money(dedNet)}</div></div>
          <div><small>Retenue brute</small><div class="metric" style="color:var(--danger-txt);">− ${money(dedBrut)}</div></div>
        </div>
        <p class="muted" style="margin:6px 0 0;font-size:13.5px;">
          ${esc(shortMonth(curMonth))} : <b style="color:var(--danger-txt);">${money(afterCur)}</b> (− ${money(dedNet)})
        </p>
      `;
    }
    return;
  }

  const night = x.off ? 0 : nightHours15({ ...x, amStart: x.day ? x.amStart : '', pmStart: x.day ? x.pmStart : '' });
  const bonus = night * rate * ((Number(settings.nightRate) || 0) / 100);
  const bonusNet = bonus * netCoef();
  const gd = x.allowFees && $('gd21').checked;
  const meal = x.allowFees && $('meal21').checked;
  const fees = (gd ? settingOrDefault('gdRate') : 0) + (meal ? settingOrDefault('mealRate') : 0);
  const extra = bonusNet + fees;

  const same = items.filter((a) => a.kind === 'time' && a.id !== excludeId && a.date === date && canHaveIndemnities(a));
  const hasGD = same.some((a) => a.gd21), hasMeal = same.some((a) => a.meal21);
  const deltaFeesNext = (gd && !hasGD ? settingOrDefault('gdRate') : 0) + (meal && !hasMeal ? settingOrDefault('mealRate') : 0);

  const curAfter = curBaseNet + bonusNet;
  const nextAfter = nextBaseNet + deltaFeesNext;

  const curDelta = bonusNet > 0 ? ` <span style="color:var(--peach);">(+${money(bonusNet)})</span>` : '';
  const nextDelta = deltaFeesNext > 0 ? ` <span style="color:var(--peach);">(+${money(deltaFeesNext)})</span>` : '';

  el.innerHTML = `
    <div class="grid-2" style="margin:8px 0;">
      <div><small>Gain net estimé</small><div class="metric peach">${money(x.hours * rate * netCoef() + extra)}</div></div>
      <div><small>Primes & indemnités</small><div class="metric">${extra > 0 ? '+ ' : ''}${money(extra)}</div></div>
    </div>
    <p class="muted" style="margin:6px 0 0;font-size:13.5px;">
      ${esc(shortMonth(curMonth))} : <b style="color:var(--txt);">${money(curAfter)}</b>${curDelta} ·
      ${esc(shortMonth(nextMonth))} : <b style="color:var(--txt);">${money(nextAfter)}</b>${nextDelta}
    </p>
  `;
}

window.fillClassicDay = () => {
  $('tType').value = 'Jour';
  $('amStart').value = '08:00';
  $('amEnd').value = '12:00';
  $('pmStart').value = '13:00';
  $('pmEnd').value = '17:00';
  syncPointage();
};

window.fillFridayShift = () => {
  const refDate = /^\d{4}-\d{2}-\d{2}$/.test($('tDate')?.value || '') ? $('tDate').value : isoDate();
  const fridayDate = plusDays(mondayOf(refDate), 4);
  $('tDate').value = fridayDate;
  $('tType').value = 'Jour';
  $('amStart').value = '08:00';
  $('amEnd').value = '11:00';
  $('pmStart').value = '';
  $('pmEnd').value = '';
  $('gd21').checked = false;
  $('meal21').checked = true;
  $('tripMode201').value = 'back';
  tripMode201();
  autofillSiteCodeFromPlanningIfNeeded(false);
  syncPointage();
};

window.fillClassicWeek = async () => {
  if (isSavingTime) return;
  if (editingTimeId) {
    if (!confirm('Annuler la modification du pointage en cours pour enregistrer une semaine classique ?')) return;
    editingTimeId = null;
    setTimeEditMode(false);
  }
  const btn = $('fillClassicWeekBtn');
  const refDate = /^\d{4}-\d{2}-\d{2}$/.test($('tDate')?.value || '') ? $('tDate').value : isoDate();
  const weekStart = mondayOf(refDate);
  const days = [0, 1, 2, 3, 4].map((offset) => plusDays(weekStart, offset));

  // Positionne le formulaire sur le lundi de la semaine concernée
  $('tDate').value = weekStart;
  $('tType').value = 'Jour';
  $('amStart').value = '08:00';
  $('amEnd').value = '12:00';
  $('pmStart').value = '13:00';
  $('pmEnd').value = '17:00';
  $('gd21').checked = true;
  $('meal21').checked = false;
  $('tripMode201').value = 'out';
  tripMode201();
  await autofillSiteCodeFromPlanningIfNeeded(false);
  syncPointage();

  const conflicts = days.filter((d) => Boolean(findTimeByDate(d)));

  if (conflicts.length === 5) {
    alert(`Tous les jours de la semaine du ${formatDateSlash(weekStart)} ont déjà un pointage.`);
    return;
  }

  const msg = conflicts.length
    ? `Enregistrer la semaine classique du ${formatDateSlash(weekStart)} au ${formatDateSlash(days[4])} (4 GD Lun–Jeu + 1 repas Ven) ?\n\n${conflicts.length} date(s) déjà pointée(s) seront ignorées (${conflicts.map(formatDateSlash).join(', ')}).`
    : `Enregistrer la semaine classique du ${formatDateSlash(weekStart)} au ${formatDateSlash(days[4])} : 4 journées (08:00–12:00 / 13:00–17:00, GD, aller lundi) + 1 vendredi (08:00–11:00, repas + retour domicile) ?`;

  if (!confirm(msg)) return;

  isSavingTime = true;
  if (btn) btn.disabled = true;
  try {
    const manualCode3 = $('tSiteCode')?.dataset.manualEdited === '1'
      ? normalizeSiteCode3($('tSiteCode')?.value || '')
      : '';

    const entries = [];
    for (let i = 0; i < days.length; i++) {
      const date = days[i];
      if (findTimeByDate(date)) continue;

      const isMonday = i === 0;
      const isFriday = i === 4;
      const tripDir = isMonday ? 'Aller chantier' : isFriday ? 'Retour domicile' : '';
      const planMatch = await resolvePlanningMatchForDate(date);
      const planCode3 = extractExactCode3(planMatch?.code3 || '');
      const siteCode = manualCode3 || planCode3 || '';
      const site = String(planMatch?.label || planMatch?.city || '').trim();

      entries.push({
        id: `time_${date}`,
        kind: 'time',
        date,
        type: 'Jour',
        start: '08:00',
        end: isFriday ? '11:00' : '17:00',
        amStart: '08:00',
        amEnd: isFriday ? '11:00' : '12:00',
        pmStart: isFriday ? '' : '13:00',
        pmEnd: isFriday ? '' : '17:00',
        hours: isFriday ? 3 : 8,
        overtimeHours: 0,
        absenceHours: 0,
        site,
        siteCode,
        gd21: !isFriday,
        meal21: isFriday,
        routeHours: 0,
        routeDate201: tripDir ? date : '',
        routeKind: 'unknown',
        routeFrom: '',
        routeTo19: '',
        routeDirection19: tripDir,
        routeActual19: null,
        routeRole19: tripDir ? 'Conducteur' : '',
        routeCrew19: false,
        routeNote19: ''
      });
    }

    if (!entries.length) return;

    // Point 34 (A1) : ids déterministes par date (preserveIds), comme la
    // création unitaire — avant, des ids aléatoires pouvaient créer des
    // doublons en multi-appareils.
    for (const entry of entries) await freeDeterministicTimeId(entry.date);
    await importItemsBatch(entries, true);
    await refreshItemsKind('time');
    resetTimeForm();
    await autofillSiteCodeFromPlanningIfNeeded(true);
    renderAll();
    alert(`✓ ${entries.length} pointage(s) de semaine classique enregistré(s) (4 GD + 1 repas).`);
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement de la semaine classique : ${err.message || err}`);
  } finally {
    isSavingTime = false;
    if (btn) btn.disabled = false;
  }
};

function syncPointage() {
  const x = pointageData();
  const rate = Number(settings.rate) || 0;
  $('gdAmount28').textContent = money(settingOrDefault('gdRate'));
  $('mealAmount28').textContent = money(settingOrDefault('mealRate'));
  $('dayHours').classList.toggle('hidden', !x.day || x.off);
  $('nightHours').classList.toggle('hidden', x.day || x.off);
  if ($('absenceHours')) $('absenceHours').classList.toggle('hidden', !x.absence);
  if ($('overtimeField')) $('overtimeField').classList.toggle('hidden', x.off);
  if ($('tripModeField')) $('tripModeField').classList.toggle('hidden', x.off);
  if ($('indemnitiesCard')) $('indemnitiesCard').classList.toggle('hidden', !x.allowFees);
  if (!x.allowFees) {
    $('gd21').checked = false;
    $('meal21').checked = false;
  }
  if ($('timePreviewLabel')) {
    $('timePreviewLabel').textContent = x.paidLeave
      ? 'Heures de congé payé (retenue employeur)'
      : x.unpaidLeave
        ? 'Heures de congé sans solde'
        : x.unpaidAbsence
          ? 'Heures d’absence non rémunérée'
          : 'Total des heures travaillées';
  }
  $('timePreview').textContent = x.absence
    ? (x.valid ? (x.absenceHours > 0 ? `− ${hoursLabel(x.absenceHours)}` : '0 h (samedi)') : '0 h')
    : (x.valid ? hoursLabel(x.hours) : '0 h');
  $('routePreview').textContent = money(x.routeHours * rate * 0.5);
  if ($('tripDay29')) $('tripDay29').textContent = dateFR($('tripDate201').value);
  document.querySelectorAll('[data-shift]').forEach((b) => b.classList.toggle('selected', b.dataset.shift === x.type));
  live22();
}

function applyDefaultAbsenceHours() {
  const t = $('tType').value;
  if (!$('absHours')) return;
  if (t === 'Congé payé') {
    const isSat = $('tDate').value ? new Date(`${$('tDate').value}T12:00:00`).getDay() === 6 : false;
    $('absHours').value = isSat ? 0 : 7;
  } else if (['Absence non rémunérée', 'Congé sans solde'].includes(t)) {
    $('absHours').value = 7;
  }
}

on('tSiteCode', 'input', () => {
  const cleaned = normalizeSiteCode3($('tSiteCode').value);
  if ($('tSiteCode').value !== cleaned) $('tSiteCode').value = cleaned;
  $('tSiteCode').dataset.manualEdited = cleaned ? '1' : '';
});

document.querySelectorAll('[data-shift]').forEach((b) => b.addEventListener('click', () => {
  $('tType').value = b.dataset.shift;
  if (!editingTimeId) routeDefaults19();
  else syncPointage();
  autofillSiteCodeFromPlanningIfNeeded(false);
}));
on('tripDate201', 'change', () => {
  if ($('tripDate201')) $('tripDate201').dataset.manualEdited = $('tripDate201').value ? '1' : '';
});
on('tripMode201', 'change', tripMode201);
on('tDate', 'change', () => {
  if ($('tType').value === 'Congé payé') applyDefaultAbsenceHours();
  if (!editingTimeId) {
    routeDefaults19();
  } else {
    syncTripNightDate();
    syncPointage();
  }
  autofillSiteCodeFromPlanningIfNeeded(false);
});
on('tType', 'change', () => {
  applyDefaultAbsenceHours();
  if (!editingTimeId) {
    routeDefaults19();
  } else {
    if (NON_WORKED_TYPES.includes($('tType').value)) {
      $('tripMode201').value = 'none';
      tripMode201();
    } else {
      syncPointage();
    }
  }
  autofillSiteCodeFromPlanningIfNeeded(false);
});
on('tStart', 'change', () => syncTripNightDate());
on('tEnd', 'change', () => syncTripNightDate());
on('timeForm', 'input', syncPointage);
on('timeForm', 'change', syncPointage);

on('timeForm', 'submit', async (e) => {
  e.preventDefault();
  if (isSavingTime) return;

  const x = pointageData();
  if (!x.valid || (!x.off && x.hours <= 0)) {
    alert(x.absence ? 'Indique un nombre d’heures valide (entre 0 et 24 h).' : 'Vérifie les horaires.');
    return;
  }
  const siteCode3 = normalizeSiteCode3($('tSiteCode')?.value || '');
  if (siteCode3 && siteCode3.length !== 3) {
    alert('Le numéro de chantier doit contenir exactement 3 chiffres (ou être laissé vide).');
    return;
  }

  // §5.1 : une durée calculée > 14 h hors service de nuit = faute de frappe
  // probable (le +24 h automatique de calcDuration créditerait ~23 h).
  if (!x.off && !x.absence && x.type !== 'Nuit' && x.hours > 14) {
    if (!confirm(`Ce pointage donne ${hoursLabel(x.hours)} de travail, ce qui est inhabituel hors service de nuit (erreur d'horaire possible : une fin avant le début ajoute 24 h).

Enregistrer quand même ?`)) return;
  }
  // §5.2 : service « Jour » avec une seule demi-journée renseignée — la
  // pause ou la demi-journée manquante serait ignorée en silence.
  if (!x.off && x.day && Boolean(x.amStart && x.amEnd) !== Boolean(x.pmStart && x.pmEnd)) {
    if (!confirm(`Tu n'as renseigné qu'une demi-journée (matin ou après-midi). L'autre demi-journée ne sera pas comptée.

Enregistrer quand même ?`)) return;
  }

  const targetDate = $('tDate').value;
  if (!targetDate) {
    alert('Sélectionne une date.');
    return;
  }

  const duplicate = findTimeByDate(targetDate, editingTimeId);
  if (duplicate) {
    if (confirm(`Un pointage existe déjà pour le ${formatDateSlash(targetDate)} (${duplicate.type}).\n\nCliquer sur « OK » pour ouvrir et modifier le pointage existant.`)) {
      editPointageInForm(duplicate.id);
    }
    return;
  }

  isSavingTime = true;
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    const hasTrip = !x.off && $('tripMode201').value !== 'none';
    const actualHStr = $('routeActualH19')?.value ?? '';
    const actualMStr = $('routeActualM19')?.value ?? '';
    const prevEntry = editingTimeId ? items.find((v) => v.id === editingTimeId && v.kind === 'time') : null;

    let finalSiteCode = siteCode3;
    let resolvedSiteName = '';

    if (x.paidLeave || x.unpaidLeave) {
      if (!finalSiteCode) {
        resolvedSiteName = prevEntry?.site || (x.paidLeave ? 'Congés payés' : 'Congé sans solde');
      }
    } else {
      const planMatch = await resolvePlanningMatchForDate(targetDate);
      const planCode3 = extractExactCode3(planMatch?.code3);
      const prevCode3 = extractExactCode3(prevEntry?.siteCode) || extractExactCode3(prevEntry?.site);
      const planSiteName = String(planMatch?.label || planMatch?.city || '').trim();

      if (finalSiteCode) {
        if (planCode3 && finalSiteCode === planCode3 && planSiteName) {
          resolvedSiteName = planSiteName;
        } else if (prevEntry && prevCode3 && finalSiteCode === prevCode3) {
          resolvedSiteName = String(prevEntry.site || '').trim();
        }
      } else {
        resolvedSiteName = String(prevEntry?.site || planSiteName || '').trim();
      }
    }

    if (findTimeByDate(targetDate, editingTimeId)) {
      alert(`Un pointage existe déjà pour le ${formatDateSlash(targetDate)}.`);
      return;
    }

    const payload = {
      kind: 'time',
      date: targetDate,
      type: x.type,
      start: x.off ? '' : x.start,
      end: x.off ? '' : x.end,
      amStart: x.day ? x.amStart : '',
      amEnd: x.day ? x.amEnd : '',
      pmStart: x.day ? x.pmStart : '',
      pmEnd: x.day ? x.pmEnd : '',
      hours: x.off ? 0 : x.hours,
      overtimeHours: x.off ? 0 : x.overtimeHours,
      absenceHours: x.absence ? x.absenceHours : 0,
      site: resolvedSiteName,
      siteCode: finalSiteCode,
      gd21: x.allowFees && $('gd21').checked,
      meal21: x.allowFees && $('meal21').checked,
      routeHours: x.routeHours,
      routeDate201: hasTrip ? ($('tripDate201').value || targetDate) : '',
      routeKind: hasTrip ? ($('routeKind')?.value || 'unknown') : 'unknown',
      routeFrom: hasTrip ? ($('routeFrom')?.value.trim() || '') : '',
      routeTo19: hasTrip ? ($('routeTo19')?.value.trim() || '') : '',
      routeDirection19: x.off ? '' : tripDirectionLabel($('tripMode201').value),
      routeActual19: !hasTrip || (actualHStr === '' && actualMStr === '')
        ? null
        : (Number(actualHStr) || 0) + (Number(actualMStr) || 0) / 60,
      routeRole19: hasTrip ? ($('routeRole19')?.value || '') : '',
      routeCrew19: hasTrip && Boolean($('routeCrew19')?.checked),
      routeNote19: hasTrip ? ($('routeNote19')?.value.trim() || '') : ''
    };
    if (prevEntry?.cibtpId && !x.paidLeave) {
      payload.cibtpId = '';
      if (String(prevEntry.note || '').startsWith('Congés payés (')) {
        payload.note = '';
      }
    }
    const wasEditing = Boolean(editingTimeId);
    if (editingTimeId) {
      const targetId = `time_${targetDate}`;
      if (targetId !== editingTimeId) {
        // Point 34 (A1) : la date a changé (ou ancien id aléatoire) — le
        // pointage MIGRE vers l'id déterministe de sa nouvelle date.
        // Avant, le document gardait l'ancien id avec la nouvelle date,
        // et recréer un pointage à l'ancienne date l'écrasait en silence.
        await freeDeterministicTimeId(targetDate, editingTimeId);
        // Données complètes : le payload du formulaire ne porte pas tout
        // (rapport journalier report29, lien CIBTP, date de création…) —
        // on fusionne avec l'entrée existante pour ne rien perdre dans
        // la migration d'identifiant.
        const fullData = { ...(prevEntry || {}), ...payload };
        delete fullData.id;
        await updateItem(targetId, fullData);
        await deleteItem(editingTimeId);
      } else {
        await updateItem(editingTimeId, payload);
      }
      editingTimeId = null;
    } else {
      // §6.3 : identifiant déterministe par date — un même jour pointé sur
      // deux appareils donne UN document, pas deux pointages doublés.
      // Point 34 (A1) : on reloge d'abord un éventuel occupant déplacé.
      const targetId = await freeDeterministicTimeId(targetDate);
      await updateItem(targetId, payload);
    }
    await refreshItemsKind('time');
    resetTimeForm();
    await autofillSiteCodeFromPlanningIfNeeded(true);
    renderAll();
    alert(
      wasEditing
        ? 'Pointage mis à jour.'
        : x.paidLeave
          ? 'Congé payé enregistré.'
          : x.unpaidLeave
            ? 'Congé sans solde enregistré.'
            : x.unpaidAbsence
              ? 'Absence non rémunérée enregistrée.'
              : 'Pointage enregistré.'
    );
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement du pointage : ${err.message || err}`);
  } finally {
    isSavingTime = false;
    if (btn) btn.disabled = false;
  }
});

window.editPointageInForm = (id) => {
  const x = items.find((v) => v.id === id && v.kind === 'time');
  if (!x) return;

  editingTimeId = x.id;
  setTimeEditMode(true);
  goToPage('times');

  $('tDate').value = x.date || isoDate();
  $('tType').value = x.type || 'Nuit';
  if ($('tSiteCode')) {
    const code3 = extractExactCode3(x.siteCode) || extractExactCode3(x.site);
    $('tSiteCode').value = code3;
    $('tSiteCode').dataset.manualEdited = code3 ? '1' : '';
  }

  const isDay = ['Jour', 'Samedi', 'Dimanche / férié'].includes(x.type);
  if (isDay) {
    const hasSplit = Boolean(x.amStart || x.amEnd || x.pmStart || x.pmEnd);
    $('amStart').value = hasSplit ? (x.amStart || '') : (x.start || '');
    $('amEnd').value = hasSplit ? (x.amEnd || '') : (x.end || '');
    $('pmStart').value = hasSplit ? (x.pmStart || '') : '';
    $('pmEnd').value = hasSplit ? (x.pmEnd || '') : '';
    $('tStart').value = '';
    $('tEnd').value = '';
  } else {
    $('tStart').value = x.start || '';
    $('tEnd').value = x.end || '';
    $('amStart').value = '';
    $('amEnd').value = '';
    $('pmStart').value = '';
    $('pmEnd').value = '';
  }

  if (isDeductibleAbsence(x) && $('absHours')) {
    $('absHours').value = getAbsenceHours(x);
  }
  if ($('tOvertime')) {
    $('tOvertime').value = Number(x.overtimeHours) || 0;
  }

  $('gd21').checked = Boolean(x.gd21);
  $('meal21').checked = Boolean(x.meal21);

  if (x.routeDirection19 || Number(x.routeHours) > 0) {
    const mode = x.routeDirection19 === 'Aller chantier'
      ? 'out'
      : x.routeDirection19 === 'Retour domicile'
        ? 'back'
        : 'other';
    $('tripMode201').value = mode;
    $('tripFields201').classList.remove('hidden');
    $('tripDate201').value = x.routeDate201 || x.date || '';
    $('tripDate201').dataset.manualEdited = (x.routeDate201 && x.routeDate201 !== x.date) ? '1' : '';
    if ($('routeFrom')) $('routeFrom').value = x.routeFrom || '';
    if ($('routeTo19')) $('routeTo19').value = x.routeTo19 || '';

    const rMins = Math.round((Number(x.routeHours) || 0) * 60);
    $('routeH').value = Math.floor(rMins / 60);
    $('routeM').value = rMins % 60;

    if (x.routeActual19 != null && Number.isFinite(Number(x.routeActual19))) {
      const aMins = Math.round(Number(x.routeActual19) * 60);
      if ($('routeActualH19')) $('routeActualH19').value = Math.floor(aMins / 60);
      if ($('routeActualM19')) $('routeActualM19').value = aMins % 60;
    } else {
      if ($('routeActualH19')) $('routeActualH19').value = '';
      if ($('routeActualM19')) $('routeActualM19').value = '';
    }

    if ($('routeKind')) $('routeKind').value = x.routeKind || 'unknown';
    if ($('routeRole19')) $('routeRole19').value = x.routeRole19 || 'Conducteur';
    if ($('routeCrew19')) $('routeCrew19').checked = Boolean(x.routeCrew19);
    if ($('routeNote19')) $('routeNote19').value = x.routeNote19 || '';

    const hasDetails = mode === 'other'
      || Boolean(x.routeFrom || x.routeTo19 || x.routeCrew19 || x.routeNote19)
      || (x.routeActual19 != null)
      || Boolean(x.routeKind && x.routeKind !== 'unknown');
    if ($('tripDetails201')) $('tripDetails201').open = hasDetails;
  } else {
    $('tripMode201').value = 'none';
    $('tripFields201').classList.add('hidden');
    $('routeH').value = 0;
    $('routeM').value = 0;
    if ($('routeFrom')) $('routeFrom').value = '';
    if ($('routeTo19')) $('routeTo19').value = '';
    if ($('routeActualH19')) $('routeActualH19').value = '';
    if ($('routeActualM19')) $('routeActualM19').value = '';
    if ($('routeCrew19')) $('routeCrew19').checked = false;
    if ($('routeNote19')) $('routeNote19').value = '';
    if ($('tripDetails201')) $('tripDetails201').open = false;
    if ($('tripDate201')) delete $('tripDate201').dataset.manualEdited;
  }

  syncPointage();
  // Point 19 : si le pointage n'a aucun code chantier enregistré, on
  // tente le pré-remplissage depuis le planning PDF de la semaine de
  // sa date (la garde de la fonction protège tout code présent/manuel).
  autofillSiteCodeFromPlanningIfNeeded(false);
  $('timeForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
};

function renderTimes() {
  if ($('timesMonthTag')) {
    $('timesMonthTag').textContent = capitalizeFirst(
      new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
    );
  }
  const rows = items.filter((x) => x.kind === 'time').sort((a, b) => safeCmp(b.date, a.date));
  const map = dailyNetMap(rows);
  const seen = new Set();
  const rate = Number(settings.rate) || 0;

  $('timeRows').innerHTML = renderTimesByWeekFolders(
    rows,
    (x) => {
      if (isDeductibleAbsence(x)) {
        const paidLeave = isPaidLeaveEntry(x);
        const unpaidLeave = isUnpaidLeaveEntry(x);
        const titleLabel = paidLeave ? 'Congé payé' : unpaidLeave ? 'Congé sans solde' : 'Absence non rémunérée';
        const ah = getAbsenceHours(x);
        const dedBrut = ah * rate;
        const fees = isUnpaidAbsenceOnly(x)
          ? (x.gd21 ? settingOrDefault('gdRate') : 0) + (x.meal21 ? settingOrDefault('mealRate') : 0)
          : 0;
        const borderStyle = paidLeave ? 'border-color:rgba(240,190,149,0.38);' : 'border-color:var(--danger-border);';
        const iconStyle = paidLeave ? 'background:var(--peach-soft);color:var(--peach);' : 'background:var(--danger-bg);color:var(--danger-txt);';
        const subColor = paidLeave ? 'var(--peach)' : 'var(--danger-txt)';

        return `
          <article class="entry27" style="${borderStyle}">
            <div class="head27">
              <span class="symbol27" style="${iconStyle}">${paidLeave ? '☀' : '!'}</span>
              <div class="identity27">
                <strong>${esc(dateFR(x.date))}</strong>
                <small style="color:${subColor};">${titleLabel} · ${ah > 0 ? hoursLabel(ah) : 'Samedi ouvrable CIBTP'}${fees > 0 ? ` · Indemnité M+1 : ${money(fees)}` : ''}</small>
              </div>
              <div class="actions" style="gap:6px;flex-wrap:nowrap;">
                <button type="button" title="Modifier" aria-label="Modifier le pointage" onclick="editPointageInForm(${jsArg(x.id)})">✎</button>
                <button type="button" class="danger" title="Supprimer" aria-label="Supprimer le pointage" onclick="removeEntry(${jsArg(x.id)})">✕</button>
              </div>
            </div>
            <div class="details27">
              <div><small>Heures déduites</small><strong>${hoursLabel(ah)}</strong></div>
              ${paidLeave || unpaidLeave
                ? `<div><small>Retenue employeur brute</small><strong style="color:${subColor};">− ${money(dedBrut)}</strong></div>`
                : `<div><small>Indemnités (M+1)</small><strong style="color:${fees > 0 ? 'var(--peach)' : 'inherit'};">${money(fees)}</strong><small>${x.gd21 ? 'GD ' : ''}${x.meal21 ? 'Repas' : ''}</small></div>`}
              <div><small>Impact net employeur</small><strong style="color:${subColor};">− ${money(dedBrut * netCoef())}</strong></div>
            </div>
            ${x.note ? `<small style="display:block;">${esc(x.note)}</small>` : ''}
          </article>`;
      }

      const d = map.get(x.date);
      const first = !seen.has(x.date);
      seen.add(x.date);
      const allowFees = canHaveIndemnities(x);
      const fees = allowFees ? (x.gd21 ? settingOrDefault('gdRate') : 0) + (x.meal21 ? settingOrDefault('mealRate') : 0) : 0;
      const ot = Number(x.overtimeHours) || 0;
      return `
        <article class="entry27">
          <div class="head27">
            <span class="symbol27">${x.type === 'Nuit' ? '☾' : x.type === 'Jour' ? '☀' : '–'}</span>
            <div class="identity27">
              <strong>${esc(dateFR(x.date))}</strong>
              <small>${esc(formatSiteDisplay(x, true))} · ${esc(x.type)} · ${hoursLabel(Number(x.hours) || 0)}${ot > 0 ? ` (dont ${hoursLabel(ot)} supp.)` : ''}</small>
            </div>
            <div class="actions" style="gap:6px;flex-wrap:nowrap;">
              <button type="button" title="Modifier" aria-label="Modifier le pointage" onclick="editPointageInForm(${jsArg(x.id)})">✎</button>
              <button type="button" class="danger" title="Supprimer" aria-label="Supprimer le pointage" onclick="removeEntry(${jsArg(x.id)})">✕</button>
            </div>
          </div>
          <div class="details27">
            <div><small>Indemnités (M+1)</small><strong>${money(fees)}</strong><small>${x.gd21 && allowFees ? 'Grand déplacement ' : ''}${x.meal21 && allowFees ? 'Repas' : ''}${!fees ? 'Aucune' : ''}</small></div>
            <div><small>Route déclarée</small><strong>${hoursLabel(Number(x.routeHours) || 0)}</strong><small>${esc(x.routeDirection19 || '—')}</small></div>
            <div class="gain27"><small>Gain net estimé du jour</small><strong>${d && first ? money(d.net) : d ? 'Inclus dans le jour' : '—'}</strong></div>
          </div>
          ${x.note ? `<small style="display:block;margin-bottom:6px;">${esc(x.note)}</small>` : ''}
          ${x.routeDirection19 ? `<small style="display:block;margin-bottom:8px;">${esc(formatDateSlash(x.routeDate201))}${x.routeFrom || x.routeTo19 ? ` · ${esc(x.routeFrom || '')} → ${esc(x.routeTo19 || '')}` : ''}${x.routeActual19 != null ? ` · Réel : ${hoursLabel(x.routeActual19)}` : ''}${x.routeRole19 ? ` · ${esc(x.routeRole19)}` : ''}${x.routeCrew19 ? ' · Collègues' : ''}${x.routeNote19 ? ' · ' + esc(x.routeNote19) : ''}</small>` : ''}
          <div class="actions">
            <button type="button" onclick="openDaily29(${jsArg(x.id)})">${x.report29 ? 'Modifier le rapport' : '＋ Ajouter mon rapport'}</button>
            ${x.report29 ? REPORT_OK_BADGE : ''}
          </div>
        </article>`;
    },
    '<div class="empty">Aucun pointage enregistré.</div>'
  );
}

/* =========================================
   SALAIRE (4 ONGLETS, DÉTAIL HEURES & IMPORT PDF AUTOMATIQUE)
   ========================================= */
window.payTab = (tab) => {
  ['forecast', 'compare', 'archive', 'cibtp'].forEach((k) => {
    const panel = $('panel-' + k);
    const btn = $('tab-' + k);
    if (panel) panel.classList.toggle('hidden', k !== tab);
    if (btn) btn.classList.toggle('active', k === tab);
    syncTabAria(btn, k === tab);
  });
  if (tab === 'compare') { cmpLoad(); claimRender(); }
  if (tab === 'cibtp') renderCibtp();
};

function ensurePayViewer() {
  let viewer = $('payViewer');
  if (!viewer) {
    viewer = document.createElement('div');
    viewer.id = 'payViewer';
    viewer.className = 'card hidden';
    viewer.style.marginTop = '16px';
    viewer.innerHTML = `
      <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:12px;">
        <h3 id="payViewerTitle" style="margin:0;">Bulletin de paie</h3>
        <div class="actions">
          <button type="button" id="openPayTabBtn">Ouvrir dans un onglet ↗</button>
          <button type="button" onclick="closePayViewer()">Fermer</button>
        </div>
      </div>
      <div id="payViewerContent"></div>
    `;
  }
  if ($('payList')) {
    $('payList').insertAdjacentElement('afterend', viewer);
  } else if ($('panel-archive')) {
    $('panel-archive').appendChild(viewer);
  }
  return viewer;
}

window.openPayslipPdf = async (id) => {
  const seq = ++payLoadSeq;
  const slip = items.find((x) => x.id === id);
  const file = await getPrivateFile(id).catch(() => null);
  if (seq !== payLoadSeq) return;
  if (!file) {
    alert('Fichier PDF introuvable (ni sur cet appareil, ni dans le cloud). Ré-importe-le une fois pour le consulter directement.');
    return;
  }
  if ($('panel-archive')?.classList.contains('hidden')) {
    payTab('archive');
  }
  if (currentPayPdfUrl) URL.revokeObjectURL(currentPayPdfUrl);
  currentPayPdfUrl = URL.createObjectURL(file);
  currentPayId = id;
  const pageUrl = file.type === 'application/pdf'
    ? `${currentPayPdfUrl}#page=1&navpanes=0&view=FitH`
    : currentPayPdfUrl;

  const viewer = ensurePayViewer();
  const titleParts = [slip?.month ? `Bulletin ${slip.month}` : 'Bulletin de paie', slip?.fileName || file.name].filter(Boolean);
  $('payViewerTitle').textContent = titleParts.join(' — ');
  $('payViewerContent').innerHTML = file.type.startsWith('image/')
    ? `<img src="${currentPayPdfUrl}" style="max-width:100%;border-radius:12px;">`
    : `<iframe class="preview-pdf" src="${pageUrl}"></iframe>`;
  $('openPayTabBtn').onclick = () => window.open(pageUrl, '_blank');
  viewer.classList.remove('hidden');
  viewer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

window.closePayViewer = () => {
  payLoadSeq++;
  currentPayId = null;
  const viewer = $('payViewer');
  if (viewer) {
    viewer.classList.add('hidden');
    $('payViewerContent').innerHTML = '';
  }
  if (currentPayPdfUrl) {
    URL.revokeObjectURL(currentPayPdfUrl);
    currentPayPdfUrl = null;
  }
};

on('salaryMonth', 'change', renderSalary);

function renderSalary() {
  const rateVal = Number(settings.rate) || 0;
  const gdRateVal = settingOrDefault('gdRate');
  const mealRateVal = settingOrDefault('mealRate');

  $('refRate').textContent = `${rateVal.toFixed(4).replace('.', ',')} €`;
  $('refNight').textContent = `+${settings.nightRate} %`;
  $('refGd').textContent = `${gdRateVal.toLocaleString('fr-FR')} €`;
  $('refMeal').textContent = `${mealRateVal.toLocaleString('fr-FR')} €`;

  const m = $('salaryMonth').value;
  if (!m) return;
  const p = calcPay(m);
  const ch = p.curHours;

  $('salaryHours').textContent = hoursLabel(p.h);
  $('salaryBase').textContent = money(p.base);
  $('salaryNight').textContent = money(p.night);
  $('salaryRoute').textContent = money(p.potentialRoute);
  $('salaryNext').textContent = money(p.gdTotal);
  if ($('salaryNextDetail')) {
    $('salaryNextDetail').textContent = `${p.ind.days} GD · ${p.ind.meals} R (${p.prev})`;
  }

  let absSub = 'Aucune retenue ce mois';
  if (ch.absenceHours > 0) {
    const parts = [];
    if (ch.unpaidHours > 0) parts.push(`absences/sans solde : ${hoursLabel(ch.unpaidHours)}`);
    if (ch.paidLeaveHours > 0) parts.push(`congés payés : ${hoursLabel(ch.paidLeaveHours)}`);
    absSub = `− ${money(p.absenceDeduction)} brut (${parts.join(', ')})`;
  }

  if ($('hoursBreakdown')) {
    $('hoursBreakdown').innerHTML = `
      <div class="hero-kicker" style="margin-bottom:8px;">DÉTAIL DES HEURES & DÉPLACEMENTS — ${esc(monthLabelFR(m)).toUpperCase()}</div>
      <div class="grid-4" style="margin-bottom:0;">
        <div class="result" style="margin:0;"><small>Heures normales</small><div class="metric" style="font-size:22px;">${hoursLabel(ch.normalHours)}</div><small class="muted">Travaillées hors H. supp.</small></div>
        <div class="result" style="margin:0;"><small>Heures supplémentaires</small><div class="metric" style="font-size:22px;">${hoursLabel(ch.overtimeHours)}</div><small class="muted">Calendrier paiement à confirmer</small></div>
        <div class="result" style="margin:0;"><small>Heures de nuit (22 h–06 h)</small><div class="metric" style="font-size:22px;">${hoursLabel(ch.nightHours)}</div><small class="muted">Majoration payée sur ${esc(m)}</small></div>
        <div class="result" style="margin:0;"><small>Retenues (absences & CP)</small><div class="metric" style="font-size:22px;">${hoursLabel(ch.absenceHours)}</div><small class="muted">${esc(absSub)}</small></div>
        <div class="result" style="margin:0;"><small>Heures réellement travaillées</small><div class="metric" style="font-size:22px;">${hoursLabel(ch.workedHours)}</div><small class="muted">${ch.workedDays} jour(s) pointé(s) sur ${esc(m)}</small></div>
        <div class="result" style="margin:0;"><small>Heures payées (mensualisées)</small><div class="metric" style="font-size:22px;">${hoursLabel(ch.paidHours)}</div><small class="muted">151,67 h − retenues</small></div>
        <div class="result" style="margin:0;"><small>Grands déplacements (M-1)</small><div class="metric peach" style="font-size:22px;">${p.ind.days} j</div><small class="muted">${money(p.ind.gd)} · acquis en ${esc(p.prev)}</small></div>
        <div class="result" style="margin:0;"><small>Repas (M-1)</small><div class="metric peach" style="font-size:22px;">${p.ind.meals}</div><small class="muted">${money(p.ind.meal)} · acquis en ${esc(p.prev)}</small></div>
      </div>
    `;
  }

  $('v15PayDetail').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
      <span><span class="v15-pair">Brut : <b>${money(p.gross)}</b> · Net employeur estimé : <b>${money(p.gross * netCoef())}</b></span><span class="v15-sep"> · </span><span class="v15-ind">Indemnités : <b style="color:var(--peach);">${money(p.gdTotal)}</b></span></span>
      <b style="color:var(--peach);font-size:16px;">Total employeur estimé : ${money(p.gross * netCoef() + p.gdTotal)}</b>
    </div>
    <p class="muted" style="margin:6px 0 0;font-size:13px;">Estimation à ${Math.round(netCoef() * 100)} % du brut (hors trajets et versements CIBTP).</p>
  `;
}

function getLatestPayslipForMonth(payMonth) {
  const matches = items.filter((x) => x.kind === 'payslip' && x.month === payMonth);
  if (!matches.length) return null;
  matches.sort((a, b) => String(b.importedAt || b.createdAt || '').localeCompare(String(a.importedAt || a.createdAt || '')));
  return matches[0];
}

on('payImport', 'submit', async (e) => {
  e.preventDefault();
  const f = $('payFile').files[0];
  if (!f) return;

  const payMonth = $('payMonth').value;
  const manualNetRaw = $('payNet').value.trim();
  const statusEl = $('payImportStatus');
  if ($('payImportBtn')) $('payImportBtn').disabled = true;
  if (statusEl) statusEl.textContent = 'Analyse automatique du bulletin PDF en cours...';

  let parsed = {};
  let extractedLineCount = 0;
  try {
    if (window.pdfjsLib) {
      const lines = await extractPdfLines(f);
      extractedLineCount = lines.length;
      if (lines.length) parsed = parseBulletinLinesValues(lines, payMonth);
    }
  } catch (err) {
    console.warn('Extraction PDF automatique partielle ou impossible :', err);
  }

  try {
    const finalNet = manualNetRaw !== ''
      ? parseDecimal(manualNetRaw, 0)
      : (parsed.net != null && Number.isFinite(parsed.net) ? parsed.net : 0);

    const payload = {
      kind: 'payslip',
      month: payMonth,
      net: finalNet,
      fileName: f.name,
      extractedCumul: parsed.cumHours ?? null,
      extractedCutoff: parsed.cumCutoff || '',
      // §8.2 : statut de lecture durable (un PDF scanné sans texte reste
      // repérable dans la liste, pas seulement dans le statut éphémère).
      parseStatus: extractedLineCount === 0 ? 'no-text' : (parsed.net != null && Number.isFinite(parsed.net) ? 'ok' : 'partial'),
      importedAt: new Date().toISOString()
    };

    const existingSlip = getLatestPayslipForMonth(payMonth);
    let targetId;
    if (existingSlip && confirm(`Un bulletin existe déjà pour ${payMonth} (${existingSlip.fileName}).\n\nCliquer sur « OK » pour le remplacer, ou « Annuler » pour conserver les deux.`)) {
      targetId = existingSlip.id;
      await updateItem(targetId, payload);
    } else {
      targetId = await saveItem(payload);
    }

    const notes = [];
    try {
      await savePrivateFile(targetId, f);
      notes.push('Bulletin synchronisé dans le cloud');
    } catch (pdfErr) {
      console.warn('Synchronisation cloud du bulletin impossible, copie locale conservée :', pdfErr);
      notes.push('bulletin conservé sur cet appareil (synchronisation cloud à retenter)');
    }

    if (manualNetRaw === '') {
      if (parsed.net != null && Number.isFinite(parsed.net)) {
        notes.push(`Net payé détecté : ${money(parsed.net)}`);
      } else if (extractedLineCount === 0) {
        notes.push('PDF scanné sans texte sélectionnable : net payé non détecté');
      } else {
        notes.push('Net payé non détecté automatiquement');
      }
    }

    if (parsed.cumHours != null && parsed.cumCutoff) {
      const res = await saveAnnualCumulIfNewer(settings, {
        base: parsed.cumHours,
        date: parsed.cumCutoff,
        source: `pdf:${f.name}`
      });
      if (res.updated) {
        settings = res.settings;
        notes.push(`Compteur annuel mis à jour (${hoursLabel(res.entry.base)} au ${formatDateSlash(res.entry.date)})`);
      } else if (res.reason === 'older') {
        // §5.5 : proposer de forcer plutôt que de bloquer la correction.
        if (confirm(`Le compteur annuel a déjà une référence plus récente (au ${formatDateSlash(res.existing.date)}).

Ce bulletin indique ${hoursLabel(parsed.cumHours)} au ${formatDateSlash(parsed.cumCutoff)}. Forcer quand même ce cumul ?`)) {
          const forced = await saveAnnualCumulIfNewer(settings, {
            base: parsed.cumHours,
            date: parsed.cumCutoff,
            source: `pdf:${f.name}`,
            force: true
          });
          if (forced.updated) {
            settings = forced.settings;
            notes.push(`Compteur annuel forcé (${hoursLabel(forced.entry.base)} au ${formatDateSlash(forced.entry.date)})`);
          } else {
            notes.push('Compteur annuel conservé (forçage impossible)');
          }
        } else {
          notes.push(`Compteur annuel conservé (référence plus récente au ${formatDateSlash(res.existing.date)})`);
        }
      }
    }

    if (parsed.rate != null && parsed.rate > 0 && Math.abs(parsed.rate - Number(settings.rate)) >= 0.0005) {
      const latestPayslipMonth = items
        .filter((x) => x.kind === 'payslip' && /^\d{4}-\d{2}$/.test(String(x.month || '')))
        .map((x) => x.month)
        .sort()
        .at(-1) || '';
      const isOlderThanLatestSlip = Boolean(latestPayslipMonth && payMonth < latestPayslipMonth);
      const isOlderLowerRate = payMonth < addMonths(isoDate().slice(0, 7), -1) && parsed.rate < Number(settings.rate);

      if (!isOlderThanLatestSlip && !isOlderLowerRate) {
        const currentStr = Number(settings.rate).toFixed(4).replace('.', ',');
        const newStr = parsed.rate.toFixed(4).replace('.', ',');
        if (confirm(`Le bulletin indique un taux horaire brut de ${newStr} € (actuellement ${currentStr} € dans tes paramètres).\n\nSouhaites-tu actualiser ton taux horaire de référence ?`)) {
          settings = { ...settings, rate: parsed.rate };
          await saveSettingsToStorage(settings);
          setVal('rate', settings.rate);
          notes.push(`Taux horaire actualisé à ${newStr} €`);
        }
      }
    }

    if (finalNet > 0) {
      const existingDepMonths = items.filter((x) => x.kind === 'dep_month' && x.month === payMonth);
      for (const depM of existingDepMonths) {
        await deleteItem(depM.id).catch(() => {});
      }
    }

    await refreshItemsKind('payslip');
    // Point 34 (B6) : les dep_month supprimés ci-dessus doivent aussi
    // disparaître de la mémoire — sinon l'ancien salaire manuel reste
    // affiché dans Déplacements jusqu'au rechargement de la page.
    await refreshItemsKind('dep_month');
    e.target.reset();
    setVal('payMonth', isoDate().slice(0, 7));
    renderAll();

    const summary = notes.length ? `✓ Bulletin importé — ${notes.join(' · ')}.` : '✓ Bulletin importé.';
    if (statusEl) statusEl.textContent = summary;
  } catch (err) {
    console.error(err);
    if (statusEl) statusEl.textContent = `Erreur lors de l'import : ${err.message || err}`;
  } finally {
    if ($('payImportBtn')) $('payImportBtn').disabled = false;
  }
});

function renderPayslips() {
  const list = items.filter((x) => x.kind === 'payslip').sort((a, b) => {
    const cmp = safeCmp(b.month, a.month);
    if (cmp !== 0) return cmp;
    return safeCmp(b.importedAt, a.importedAt);
  });
  $('payList').innerHTML = renderChronoFolders(
    'payslips',
    list,
    (x) => x.month,
    (x) => `
      <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:6px 0;">
        <div><b>${esc(monthLabelFR(x.month))}</b>${x.net ? ' · <b style="color:var(--peach);">' + money(x.net) + '</b>' : ''}${x.parseStatus === 'no-text' ? ' · <span class="tag" title="PDF scanné sans texte sélectionnable : valeurs non détectées automatiquement">PDF scanné — texte non détecté</span>' : ''}</div>
        <div class="actions">
          <button type="button" onclick="openPayslipPdf(${jsArg(x.id)})">Consulter</button>
          <button type="button" onclick="exportLocalFile(${jsArg(x.id)})">Exporter PDF</button>
          <button type="button" class="danger" onclick="removeEntry(${jsArg(x.id)})">Supprimer</button>
        </div>
      </div>`,
    '<p class="muted">Aucun bulletin importé.</p>',
    true
  );
}

/* =========================================
   ANALYSE DE PAIE : EXTRACTION AUTO BULLETIN
   ========================================= */
async function extractPdfLines(file) {
  if (!window.pdfjsLib) throw new Error('Lecteur PDF indisponible.');
  const pdf = await loadPdfDocument(file);
  const allLines = [];
  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const rows = [];
      for (const item of content.items) {
        const str = fixPdfEncoding(String(item.str || '')).replace(/\u00a0|\u202f/g, ' ').replace(/\s+/g, ' ').trim();
        if (!str) continue;
        const x = item.transform ? item.transform[4] : 0;
        const y = item.transform ? item.transform[5] : 0;
        const w = Number(item.width) || 0;
        let row = rows.find((r) => Math.abs(r.y - y) <= 4.5);
        if (!row) {
          row = { y, items: [] };
          rows.push(row);
        }
        row.items.push({ x, w, str });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);
        let line = '';
        for (let i = 0; i < row.items.length; i++) {
          const cur = row.items[i];
          if (i === 0) {
            line = cur.str;
          } else {
            const prev = row.items[i - 1];
            const gap = cur.x - (prev.x + prev.w);
            line += (gap > 12 ? ' | ' : ' ') + cur.str;
          }
        }
        if (line.trim()) allLines.push(line.trim());
      }
    }
  } finally {
    await pdf.destroy().catch(() => {});
  }
  return allLines;
}

function parseBulletinLinesValues(lines, fallbackMonth = '') {
  const numRe = /-?(?:\d{1,3}(?: \d{3})+|\d+)[.,]\d{2,4}\b/g;
  const parseNum = (s) => Number(String(s).replace(/\s/g, '').replace(',', '.'));

  const stripDatesAndPct = (str) => String(str || '')
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, ' ')
    .replace(/-?(?:\d{1,3}(?: \d{3})+|\d+)[.,]\d+\s*%/g, ' ');

  const numsInLine = (line) => {
    const vals = [];
    for (const cell of String(line || '').split('|')) {
      for (const m of stripDatesAndPct(cell).matchAll(numRe)) {
        vals.push(parseNum(m[0]));
      }
    }
    return vals;
  };

  const extractMoneyNums = (str) => {
    const vals = [];
    for (const m of stripDatesAndPct(str).matchAll(/-?(?:\d{1,3}(?: \d{3})+|\d+)[.,]\d{2}(?!\d)/g)) {
      const v = parseNum(m[0]);
      if (Number.isFinite(v)) vals.push(v);
    }
    return vals;
  };

  function findFirstValue(re) {
    for (const line of lines) {
      if (!re.test(line)) continue;
      const vals = numsInLine(line);
      if (vals.length) return vals.at(-1);
    }
    return undefined;
  }

  function findNetPaid() {
    const tiers = [
      { re: /\bnet\s+paye\b/i, forbid: /\b(?:cumul|imposable|social)\b/i },
      { re: /\bnet\s+a\s+payer\s+(?:au\s+salarie|en\s+euros?|\(en\s+euros?\))/i, forbid: /\b(?:avant\s+impot|cumul|imposable|social)\b/i },
      { re: /\b(?:montant\s+net\s+paye|net\s+verse|total\s+net\s+paye|paye\s+par\s+virement|net\s+a\s+payer\s+par\s+virement)\b/i, forbid: /\b(?:avant\s+impot|cumul|imposable|social)\b/i },
      { re: /\bnet\s+a\s+payer\b/i, forbid: /\b(?:avant\s+impot|cumul|imposable|social)\b/i }
    ];

    for (const { re, forbid } of tiers) {
      for (let i = lines.length - 1; i >= 0; i--) {
        const cells = String(lines[i] || '').split('|').map((c) => c.trim());
        for (let c = cells.length - 1; c >= 0; c--) {
          const cellNorm = normalizeText(cells[c]);
          const m = cellNorm.match(re);
          if (!m) continue;
          const beforeLabel = cellNorm.slice(0, m.index ?? 0).replace(/^.*\d\s*/, '').trim();
          const afterLabel = cellNorm.slice((m.index ?? 0) + m[0].length);
          const afterLabelWords = afterLabel.split(/\d/)[0] || '';
          if (forbid.test(`${beforeLabel} ${m[0]} ${afterLabelWords}`)) continue;

          const sameCellNums = extractMoneyNums(afterLabel).filter((n) => n > 0);
          if (sameCellNums.length) return sameCellNums[0];

          for (let k = c + 1; k < cells.length; k++) {
            const rightNums = extractMoneyNums(cells[k]).filter((n) => n > 0);
            if (rightNums.length) return rightNums[0];
          }

          for (let offset = 1; offset <= 2 && i + offset < lines.length; offset++) {
            const nextCells = String(lines[i + offset] || '').split('|').map((s) => s.trim());
            const nextAllNums = nextCells.flatMap((s) => extractMoneyNums(s)).filter((n) => n > 0);
            if (!nextAllNums.length) continue;

            if (nextCells.length === cells.length) {
              const aligned = extractMoneyNums(nextCells[c]).filter((n) => n > 0);
              if (aligned.length) return aligned[0];
            }
            if (c === cells.length - 1) return nextAllNums.at(-1);
            if (c === 0) return nextAllNums[0];
            if (c < nextCells.length) {
              const aligned = extractMoneyNums(nextCells[c]).filter((n) => n > 0);
              if (aligned.length) return aligned[0];
            }
            return nextAllNums.at(-1);
          }
        }
      }
    }
    return undefined;
  }

  function sumMatchingRows(re, unitRate = 0, forbidRe = null) {
    const matched = lines.filter((l) => re.test(l) && (!forbidRe || !forbidRe.test(normalizeText(l))));
    if (!matched.length) return { amount: undefined, qty: undefined };
    let totalAmount = 0;
    let totalQty = 0;
    let found = false;
    for (const l of matched) {
      const vals = numsInLine(l);
      if (!vals.length) continue;
      const amount = vals.at(-1);
      totalAmount += amount;
      if (unitRate > 0) {
        const qty = (vals.length >= 2 && Math.abs(vals[0] * unitRate - amount) <= 0.5)
          ? vals[0]
          : Math.round(amount / unitRate);
        totalQty += qty;
      }
      found = true;
    }
    if (!found) return { amount: undefined, qty: undefined };
    return {
      amount: Math.round(totalAmount * 100) / 100,
      qty: unitRate > 0 ? Math.round(totalQty * 100) / 100 : undefined
    };
  }

  let base;
  let rate;
  const baseLine = lines.find((l) => /^\s*Salaire\s+de\s+base\b/i.test(l));
  if (baseLine) {
    const baseVals = numsInLine(baseLine);
    if (baseVals.length) base = baseVals.at(-1);
    if (baseVals.length >= 3 && baseVals[1] > 5 && baseVals[1] < 200) {
      rate = baseVals[1];
    }
  }

  const cumHours =
    findFirstValue(/Cumul\s+des\s+heures\s+travaill[ée]es\s+depuis\s+octobre/i) ??
    findFirstValue(/Cumul\s+des\s+heures\s+travaill[ée]es/i);

  let cumCutoff = '';
  for (const line of lines) {
    const mFin = line.match(/Heures\s+travaill[ée]es\s+[àa]\s+fin\s+(\d{1,2})\s*\/\s*(\d{4})/i);
    if (mFin) {
      cumCutoff = endOfMonthIso(`${mFin[2]}-${mFin[1].padStart(2, '0')}`);
      break;
    }
  }
  if (!cumCutoff) {
    for (const line of lines) {
      const mCumDate = line.match(/Cumul.*(?:au|fin)\s+(\d{1,2})\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})/i);
      if (mCumDate) {
        cumCutoff = `${mCumDate[3]}-${mCumDate[2].padStart(2, '0')}-${mCumDate[1].padStart(2, '0')}`;
        break;
      }
    }
  }
  if (!cumCutoff) {
    for (const line of lines) {
      const mPer = line.match(/P[ée]riode\s+du\s+\d{1,2}\/\d{1,2}\/\d{4}\s+au\s+(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
      if (mPer) {
        cumCutoff = `${mPer[3]}-${mPer[2].padStart(2, '0')}-${mPer[1].padStart(2, '0')}`;
        break;
      }
    }
  }
  if (!cumCutoff && cumHours != null && fallbackMonth) {
    cumCutoff = endOfMonthIso(fallbackMonth);
  }

  const gdRateVal = settingOrDefault('gdRate');
  const mealRateVal = settingOrDefault('mealRate');
  const indForbid = /\b(?:cumul|cotisation|retenue|total|part\s+pat|patronal|avantage\s+en\s+nature)\b/i;

  const gdRes = sumMatchingRows(/\b(?:indemnit[ée]\s+)?grand\s+d[ée]placement\b/i, gdRateVal, indForbid);
  const mealRes = sumMatchingRows(/\b(?:indemnit[ée]\s+(?:de\s+)?)?repas\b/i, mealRateVal, indForbid);
  const nightRes = sumMatchingRows(/\b(?:heures?\s+(?:de\s+)?nuit|majoration\s+(?:de\s+|heures?\s+(?:de\s+)?)?nuit|prime\s+(?:de\s+)?nuit)\b/i);
  const routeRes = sumMatchingRows(/\b(?:indemnit[ée]\s+(?:de\s+)?trajet|temps\s+de\s+trajet|heures?\s+de\s+trajet|indemnit[ée]\s+(?:de\s+)?voyage|heures?\s+de\s+voyage)\b/i);

  return {
    base,
    rate,
    gross: findFirstValue(/^\s*Salaire\s+brut\b/i),
    net: findNetPaid(),
    cumHours,
    cumCutoff,
    night: nightRes.amount,
    route: routeRes.amount,
    gd: gdRes.amount,
    gdQty: gdRes.qty,
    meal: mealRes.amount,
    mealQty: mealRes.qty
  };
}

const payslipParseCache = new Map();
async function extractAutoFromPayslipMonth(payMonth) {
  const slip = getLatestPayslipForMonth(payMonth);
  if (!slip || !window.pdfjsLib) return null;
  // §6.1 : le parsing PDF d'un bulletin est mis en cache (clé = bulletin +
  // date d'import) au lieu d'être refait à chaque rendu du panneau.
  const cacheKey = `${slip.id}|${slip.importedAt || ''}|${payMonth}`;
  if (payslipParseCache.has(cacheKey)) return payslipParseCache.get(cacheKey);
  const file = await getPrivateFile(slip.id).catch(() => null);
  if (!file) return null;
  const lines = await extractPdfLines(file).catch(() => []);
  if (!lines.length) return null;
  const result = { slip, parsed: parseBulletinLinesValues(lines, payMonth) };
  payslipParseCache.set(cacheKey, result);
  return result;
}

/* Analyse de paie & réclamations */
const cmpLabels = ['Base brute lissée', 'Majoration nuit', 'Trajets (hors prévision)', 'Grand déplacement', 'Repas'];

window.cmpLoad = async () => {
  const payMonth = $('cmpMonth')?.value;
  if (!payMonth || !$('cmpRows')) return;
  const prevMonth = addMonths(payMonth, -1);
  const seq = ++cmpLoadSeq;
  const p = calcPay(payMonth);
  const autoSlip = await extractAutoFromPayslipMonth(payMonth);
  if (seq !== cmpLoadSeq) return;
  const parsed = autoSlip?.parsed || {};

  const gdRateVal = settingOrDefault('gdRate');
  const mealRateVal = settingOrDefault('mealRate');

  const pickVal = (val) => (val != null && Number.isFinite(val) ? val : '');
  const pickQty = (qty) => (qty != null && Number.isFinite(qty) ? Math.round(qty) : '');

  if (autoSlip?.slip) {
    const parts = [];
    if (parsed.gross != null) parts.push(`Brut : ${money(parsed.gross)}`);
    if (parsed.net != null) parts.push(`Net payé : ${money(parsed.net)}`);
    parts.push(`GD : ${parsed.gdQty != null ? `${parsed.gdQty} j (${money(parsed.gd ?? parsed.gdQty * gdRateVal)})` : '0 j'}`);
    parts.push(`Repas : ${parsed.mealQty != null ? `${parsed.mealQty} (${money(parsed.meal ?? parsed.mealQty * mealRateVal)})` : '0'}`);
    if (parsed.night != null) parts.push(`Nuit : ${money(parsed.night)}`);
    if (parsed.route != null) parts.push(`Trajets : ${money(parsed.route)}`);
    if (parsed.cumHours != null) parts.push(`Cumul annuel : ${hoursLabel(parsed.cumHours)}`);
    $('cmpInfo').innerHTML = `<b>Bulletin ${esc(payMonth)} (${esc(autoSlip.slip.fileName)})</b> <span class="muted">· heures & nuit : ${esc(monthLabelFR(payMonth))} · déplacements : ${esc(monthLabelFR(prevMonth))}</span><br><span class="muted">${parts.map((p) => '<span class="cmp-seg">' + esc(p) + '</span>').join(' · ')}</span>`;
  } else {
    $('cmpInfo').innerHTML = `<b>Bulletin ${esc(payMonth)}</b> <span class="muted">· heures & nuit : ${esc(monthLabelFR(payMonth))} · déplacements : ${esc(monthLabelFR(prevMonth))}</span><br><span class="muted">Aucun bulletin PDF importé pour ${esc(payMonth)}. Importe-le dans « Mes bulletins de paie » pour remplir automatiquement les données.</span>`;
  }

  const fixedBase = Math.round(p.base * 100) / 100;
  const fVals = [fixedBase, p.night, 0, p.ind.days, p.ind.meals];
  const aVals = [
    pickVal(parsed.base),
    pickVal(parsed.night),
    pickVal(parsed.route),
    pickQty(parsed.gdQty),
    pickQty(parsed.mealQty)
  ];

  $('cmpRows').innerHTML = cmpLabels.map((l, i) => {
    const isQty = i === 3 || i === 4;
    const unitRate = i === 3 ? gdRateVal : mealRateVal;
    const unitTag = i === 3 ? `j de ${monthLabelFR(prevMonth)} (× ${gdRateVal} €)` : `repas de ${monthLabelFR(prevMonth)} (× ${mealRateVal} €)`;
    const fValStr = isQty
      ? String(Math.round(Number(fVals[i]) || 0))
      : (i === 2 ? '0.00' : Number(fVals[i]).toFixed(2));
    const aValStr = aVals[i] === ''
      ? ''
      : (isQty ? String(Math.round(Number(aVals[i]))) : Number(aVals[i]).toFixed(2));

    let subNote = '';
    if (i === 0 && p.absenceHours > 0) {
      subNote = `<small style="display:block;margin-top:4px;color:var(--danger-txt);">Retenues (absences & congés payés) de ${esc(payMonth)} : − ${hoursLabel(p.absenceHours)} (− ${money(p.absenceDeduction)})</small>`;
    } else if (i === 1) {
      subNote = `<small class="muted" style="display:block;margin-top:4px;">Heures de nuit de ${esc(monthLabelFR(payMonth))} (${hoursLabel(p.curHours.nightHours)})</small>`;
    } else if (isQty) {
      subNote = `<small class="muted" style="display:block;margin-top:4px;">Nombre de ${esc(unitTag)}</small>`;
    }

    return `
      <tr>
        <td>
          <label class="select31" style="min-height:36px;padding:6px 12px;">
            <input type="checkbox" id="cmpCheck${i}">${l}
          </label>
          ${subNote}
        </td>
        <td>
          <input type="number" step="${isQty ? '1' : '0.01'}" ${isQty ? 'min="0"' : ''} ${i === 0 || i === 2 ? 'readonly' : ''} id="cmpF${i}" value="${fValStr}" oninput="cmpDiff()">
          ${isQty ? `<small id="cmpFEur${i}" class="muted" style="display:block;margin-top:4px;">${money((Number(fValStr) || 0) * unitRate)}</small>` : ''}
        </td>
        <td>
          <input type="number" step="${isQty ? '1' : '0.01'}" ${isQty ? 'min="0"' : ''} id="cmpA${i}" value="${aValStr}" placeholder="${isQty ? 'Nb' : '€'}" oninput="cmpDiff()">
          ${isQty ? `<small id="cmpAEur${i}" class="muted" style="display:block;margin-top:4px;">${aValStr === '' ? '—' : money(Number(aValStr) * unitRate)}</small>` : ''}
        </td>
        <td id="cmpD${i}">—</td>
      </tr>`;
  }).join('');
  cmpDiff();
};

window.cmpDiff = () => {
  const gdRateVal = settingOrDefault('gdRate');
  const mealRateVal = settingOrDefault('mealRate');

  for (let i = 0; i < 5; i++) {
    const a = $('cmpA' + i)?.value ?? '';
    const f = $('cmpF' + i)?.value ?? '';
    const isQty = i === 3 || i === 4;
    const unitRate = i === 3 ? gdRateVal : mealRateVal;
    const cell = $('cmpD' + i);

    if (isQty) {
      if ($('cmpFEur' + i)) $('cmpFEur' + i).textContent = f === '' ? '—' : money(Number(f) * unitRate);
      if ($('cmpAEur' + i)) $('cmpAEur' + i).textContent = a === '' ? '—' : money(Number(a) * unitRate);
    }

    if (!cell) continue;
    cell.style.color = '';

    if (i === 2) {
      cell.textContent = a === '' ? 'Hors prévision' : `Bulletin : ${money(Number(a))}`;
      continue;
    }
    if (a === '' || f === '') {
      cell.textContent = '—';
      continue;
    }

    if (isQty) {
      const rawDiff = Number(a) - Number(f);
      const diffQty = Math.abs(rawDiff) < 0.0001 ? 0 : Math.round(rawDiff * 100) / 100;
      const diffEur = diffQty * unitRate;
      const unitLabel = i === 3 ? ' j' : '';
      const signQ = diffQty > 0 ? '+' : '';
      cell.textContent = `${signQ}${diffQty}${unitLabel} (${signedMoney(diffEur)})`;
      if (diffQty < 0) cell.style.color = 'var(--danger-txt)';
      else if (diffQty > 0) cell.style.color = 'var(--peach)';
    } else {
      const rawDiff = Number(a) - Number(f);
      const diffEur = Math.abs(rawDiff) < 0.005 ? 0 : rawDiff;
      cell.textContent = signedMoney(diffEur);
      if (diffEur < 0) cell.style.color = 'var(--danger-txt)';
      else if (diffEur > 0) cell.style.color = 'var(--peach)';
    }
  }
};

window.cmpDraft = () => {
  const payMonth = $('cmpMonth').value;
  if (!payMonth) { alert('Choisis d’abord le mois du bulletin.'); return; }
  const gdRateVal = settingOrDefault('gdRate');
  const mealRateVal = settingOrDefault('mealRate');

  const lines = cmpLabels.flatMap((l, i) => {
    if (!$('cmpCheck' + i)?.checked) return [];
    const a = $('cmpA' + i)?.value ?? '';
    const f = $('cmpF' + i)?.value ?? '';
    if (i === 2) {
      return a !== '' ? [`${l} : bulletin ${money(a)} (à vérifier)`] : [];
    }
    if (a === '' || f === '') return [];
    if (i === 3) {
      const rawQ = Number(a) - Number(f);
      const diffQ = Math.abs(rawQ) < 0.0001 ? 0 : Math.round(rawQ * 100) / 100;
      const signQ = diffQ > 0 ? '+' : '';
      return [`${l} : prévu ${f} j (${money(Number(f) * gdRateVal)}), bulletin ${a} j (${money(Number(a) * gdRateVal)}), écart ${signQ}${diffQ} j (${signedMoney(diffQ * gdRateVal)})`];
    }
    if (i === 4) {
      const rawQ = Number(a) - Number(f);
      const diffQ = Math.abs(rawQ) < 0.0001 ? 0 : Math.round(rawQ * 100) / 100;
      const signQ = diffQ > 0 ? '+' : '';
      return [`${l} : prévu ${f} (${money(Number(f) * mealRateVal)}), bulletin ${a} (${money(Number(a) * mealRateVal)}), écart ${signQ}${diffQ} (${signedMoney(diffQ * mealRateVal)})`];
    }
    return [`${l} : prévu ${money(f)}, bulletin ${money(a)}, écart ${signedMoney(Number(a) - Number(f))}`];
  });
  if (!lines.length) { alert('Sélectionne au moins une ligne renseignée à vérifier.'); return; }
  activeClaimId = null;
  $('cmpMail').value = `Bonjour,\n\nPourriez-vous vérifier les écarts suivants sur mon bulletin de ${payMonth} ?\n\n${lines.join('\n')}\n\nMerci d'avance,\nCordialement,`;
  $('cmpMail').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

window.cmpClaim = async () => {
  if (isSavingClaim) return;
  const body = $('cmpMail').value.trim();
  const payMonth = $('cmpMonth').value;
  if (!payMonth) { alert('Choisis d’abord le mois du bulletin.'); return; }
  if (!body) { alert('Prépare ou rédige d’abord la demande de vérification.'); return; }

  isSavingClaim = true;
  try {
    if (activeClaimId) {
      await updateItem(activeClaimId, { month: payMonth, body, date: isoDate(), sentByMail: false, status: 'Enregistrée' });
    } else {
      activeClaimId = await saveItem({ kind: 'claim16', month: payMonth, body, status: 'Enregistrée', sentByMail: false, date: isoDate() });
    }
    await refreshItemsKind('claim16');
    claimRender();
    alert('Vérification enregistrée dans « Demandes de réclamation enregistrées ».');
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  } finally {
    isSavingClaim = false;
  }
};

window.cmpEmail = async () => {
  if (isSavingClaim) return;
  const body = $('cmpMail').value.trim();
  const payMonth = $('cmpMonth').value;
  if (!payMonth) { alert('Choisis d’abord le mois du bulletin.'); return; }
  if (!body) { alert('Remplis entièrement ta demande de vérification avant d’ouvrir ta messagerie.'); return; }

  isSavingClaim = true;
  try {
    const existing = activeClaimId
      ? items.find((x) => x.id === activeClaimId && x.kind === 'claim16')
      : items.find((x) => x.kind === 'claim16' && !isSentClaim(x) && x.month === payMonth && (x.body || '').trim() === body);

    if (existing) {
      await updateItem(existing.id, {
        month: payMonth,
        body,
        status: 'Envoyée',
        sentByMail: true,
        sentAt: new Date().toISOString()
      });
    } else {
      await saveItem({
        kind: 'claim16',
        month: payMonth,
        body,
        status: 'Envoyée',
        sentByMail: true,
        date: isoDate(),
        sentAt: new Date().toISOString()
      });
    }
    activeClaimId = null;
    await refreshItemsKind('claim16');
    claimRender();
    location.href = `mailto:?subject=${encodeURIComponent('Vérification de paie – ' + payMonth)}&body=${encodeURIComponent(body)}`;
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement de la réclamation : ${err.message || err}`);
  } finally {
    isSavingClaim = false;
  }
};

window.loadSavedClaim = (id) => {
  const x = items.find((c) => c.id === id && c.kind === 'claim16');
  if (!x) return;
  activeClaimId = x.id;
  if (x.month) $('cmpMonth').value = x.month;
  $('cmpMail').value = x.body || '';
  cmpLoad();
  $('cmpMail').scrollIntoView({ behavior: 'smooth', block: 'center' });
};

window.sendSavedClaim = async (id) => {
  if (isSavingClaim) return;
  const x = items.find((c) => c.id === id && c.kind === 'claim16');
  if (!x || !(x.body || '').trim()) { alert('Cette demande est vide.'); return; }

  isSavingClaim = true;
  try {
    await updateItem(x.id, {
      status: 'Envoyée',
      sentByMail: true,
      sentAt: new Date().toISOString()
    });
    if (activeClaimId === id) activeClaimId = null;
    await refreshItemsKind('claim16');
    claimRender();
    location.href = `mailto:?subject=${encodeURIComponent('Vérification de paie – ' + (x.month || ''))}&body=${encodeURIComponent(x.body)}`;
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la mise à jour : ${err.message || err}`);
  } finally {
    isSavingClaim = false;
  }
};

window.claimStatus = async (id, status) => {
  try {
    await updateItem(id, { status });
    await refreshItemsKind('claim16');
    claimRender();
  } catch (err) {
    console.error(err);
    alert(`Impossible de modifier le statut : ${err.message || err}`);
  }
};

function isSentClaim(x) {
  if (x.sentByMail === true) return true;
  if (x.sentByMail === false) return false;
  return ['Envoyée', 'En attente', 'Régularisée', 'Écart justifié'].includes(x.status);
}

function claimRender() {
  const allClaims = items.filter((x) => x.kind === 'claim16').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const savedList = allClaims.filter((x) => !isSentClaim(x));
  const historyList = allClaims.filter((x) => isSentClaim(x));

  if ($('savedClaimList')) {
    $('savedClaimList').innerHTML = renderChronoFolders(
      'claims_saved',
      savedList,
      (x) => x.month || monthOf(x.date),
      (x) => `
        <div class="result" style="margin:6px 0;">
          <div class="row" style="justify-content:space-between;align-items:center;">
            <b>Bulletin ${esc(x.month)} · ${esc(formatDateSlash(x.date))}</b>
            <div class="actions">
              <button type="button" onclick="loadSavedClaim(${jsArg(x.id)})">Modifier</button>
              <button type="button" class="primary" onclick="sendSavedClaim(${jsArg(x.id)})">Ouvrir par mail</button>
              <button type="button" class="danger" onclick="removeEntry(${jsArg(x.id)})">Supprimer</button>
            </div>
          </div>
          <p style="white-space:pre-wrap;margin:10px 0 0;font-size:13.5px;">${esc(x.body)}</p>
        </div>`,
      '<p class="muted">Aucune demande de réclamation enregistrée.</p>'
    );
  }

  if ($('claimList')) {
    $('claimList').innerHTML = renderChronoFolders(
      'claims_history',
      historyList,
      (x) => x.month || monthOf(x.date),
      (x) => `
        <div class="result" style="margin:6px 0;">
          <div class="row" style="justify-content:space-between;align-items:center;">
            <b>Bulletin ${esc(x.month)} · ${esc(formatDateSlash(x.date))}</b>
            <div class="actions">
              <select style="width:auto;min-height:36px;" onchange="claimStatus(${jsArg(x.id)}, this.value)">
                ${['Envoyée', 'En attente', 'Régularisée', 'Écart justifié'].map((k) => `<option ${k === x.status ? 'selected' : ''}>${k}</option>`).join('')}
              </select>
              <button type="button" class="danger" onclick="removeEntry(${jsArg(x.id)})">Supprimer</button>
            </div>
          </div>
          <p style="white-space:pre-wrap;margin:10px 0 0;font-size:13.5px;">${esc(x.body)}</p>
        </div>`,
      '<p class="muted">Aucune vérification envoyée par mail pour le moment.</p>'
    );
  }
}
on('cmpMonth', 'change', cmpLoad);

/* =========================================
   CONGÉS CIBTP (EXERCICE 1ER MAI — 30 AVRIL, 30 JOURS, MODIFICATION, REDIRECTION & SIMULATEUR)
   ========================================= */
function cibtpExerciseYearForDate(isoStr) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(isoStr || '')) ? isoStr : isoDate();
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7));
  return m < 5 ? y - 1 : y;
}

function cibtpExerciseYear() {
  return cibtpExerciseYearForDate(isoDate()) + cibtpYearOffset;
}

function countCibtpDaysInExercise(leave, exStart, exEnd) {
  const s = String(leave?.start || '');
  const e = String(leave?.end || s);
  if (!s || !e || e < exStart || s > exEnd) return 0;
  const clampedStart = s < exStart ? exStart : s;
  const clampedEnd = e > exEnd ? exEnd : e;
  // §5.6 : toujours recalculer depuis l'expansion des dates — le champ
  // `days` saisi à la main peut différer et fausser la répartition entre
  // exercices à cheval sur le 30 avril / 1er mai.
  return expandCibtpDates(clampedStart, clampedEnd).length;
}

function expandCibtpDates(startIso, endIso) {
  if (!startIso || !endIso || startIso > endIso) return [];
  const hol = new Map();
  const days = [];
  for (let d = new Date(`${startIso}T12:00:00`), end = new Date(`${endIso}T12:00:00`); d <= end; d.setDate(d.getDate() + 1)) {
    const key = isoDate(d);
    const dow = d.getDay();
    if (dow === 0) continue; // dimanche exclu
    const y = d.getFullYear();
    if (!hol.has(y)) hol.set(y, leaveHolidays(y));
    if (hol.get(y).has(key)) continue; // jour férié exclu
    const isSaturday = dow === 6;
    days.push({
      date: key,
      month: monthOf(key),
      isSaturday,
      hours: isSaturday ? 0 : 7
    });
  }
  return days;
}

function updateCibtpPreview() {
  const s = $('cpStart')?.value;
  const e = $('cpEnd')?.value;
  const el = $('cpFormPreview');
  if (!s || !e || s > e) {
    if (el) el.textContent = '';
    return;
  }
  const expanded = expandCibtpDates(s, e);
  const ouvrables = expanded.length;
  const ouvres = expanded.filter((d) => !d.isSaturday).length;
  if ($('cpDays')) $('cpDays').value = ouvrables;

  const byMonth = new Map();
  for (const d of expanded) {
    if (d.hours > 0) byMonth.set(d.month, (byMonth.get(d.month) || 0) + d.hours);
  }
  const split = [...byMonth.entries()].map(([ym, h]) => `${monthLabelFR(ym)} : −${hoursLabel(h)}`).join(' · ');
  if (el) {
    el.innerHTML = ouvrables
      ? `<b style="color:var(--peach);">${ouvrables} jour(s) ouvrable(s) CIBTP</b> · <b>${ouvres} jour(s) ouvré(s)</b> = <b>− ${hoursLabel(ouvres * 7)}</b> sur le brut employeur${split ? ` (${esc(split)})` : ''}.`
      : 'Aucun jour ouvrable sur cette période.';
  }
}

['cpStart', 'cpEnd'].forEach((id) => {
  on(id, 'change', () => {
    if ($('cpStart')?.value && $('cpEnd')) $('cpEnd').min = $('cpStart').value;
    updateCibtpPreview();
  });
});

on('cpYearPrev', 'click', () => { cibtpYearOffset--; renderCibtp(); });
on('cpYearNext', 'click', () => { cibtpYearOffset++; renderCibtp(); });
on('cpYearNow', 'click', () => { cibtpYearOffset = 0; renderCibtp(); });

on('cpAllowanceForm', 'submit', async (e) => {
  e.preventDefault();
  const y = cibtpExerciseYear();
  const val = parseDecimal($('cpAllowanceInput')?.value, NaN);
  if (!Number.isFinite(val) || val < 0 || val > 90) {
    alert('Indique un nombre de jours ouvrables valide (entre 0 et 90).');
    return;
  }
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    settings.cibtpAllowances = {
      ...(settings.cibtpAllowances || {}),
      [y]: val
    };
    await saveSettingsToStorage(settings);
    renderCibtp();
    alert('Droits de l’exercice CIBTP mis à jour.');
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  } finally {
    if (btn) btn.disabled = false;
  }
});

async function syncLinkedPaidLeaveEntries(leaveId, start, end, expanded) {
  const existingLinked = items.filter((x) => x.kind === 'time' && x.cibtpId === leaveId);
  if (existingLinked.length) {
    await deleteItemsBatch(existingLinked.map((x) => x.id));
  }

  const remainingTimes = items.filter((x) => x.kind === 'time' && x.cibtpId !== leaveId);
  const occupiedDates = new Set(remainingTimes.map((x) => x.date).filter(Boolean));
  const newEntries = [];
  const skippedDates = [];

  for (const d of expanded) {
    if (occupiedDates.has(d.date)) {
      skippedDates.push(d.date);
      continue;
    }
    occupiedDates.add(d.date);

    newEntries.push({
      id: `time_${d.date}`,
      kind: 'time',
      cibtpId: leaveId,
      date: d.date,
      type: 'Congé payé',
      start: '',
      end: '',
      amStart: '',
      amEnd: '',
      pmStart: '',
      pmEnd: '',
      hours: 0,
      overtimeHours: 0,
      absenceHours: d.hours,
      site: 'Congés payés CIBTP',
      siteCode: '',
      note: `Congés payés (${formatDateSlash(start)} → ${formatDateSlash(end)})`,
      gd21: false,
      meal21: false,
      routeHours: 0
    });
  }

  if (newEntries.length) {
    // Point 34 (A1) : ids déterministes par date (preserveIds), comme la
    // création unitaire — avant, des ids aléatoires pouvaient créer des
    // doublons en multi-appareils.
    for (const entry of newEntries) await freeDeterministicTimeId(entry.date);
    await importItemsBatch(newEntries, true);
  }
  return skippedDates;
}

function fillLeaveIdentityIfEmpty(force = false) {
  const lastEl = $('leaveLastName');
  const firstEl = $('leaveFirstName');
  if (!lastEl || !firstEl) return;

  const id = getAccountIdentity();
  if ((force || !lastEl.value.trim()) && id.lastName) {
    lastEl.value = id.lastName;
  }
  if ((force || !firstEl.value.trim()) && id.firstName) {
    firstEl.value = id.firstName;
  }
}

function goToLeaveSheetAfterCibtp(start, end, days) {
  goToPage('admin');
  fillLeaveIdentityIfEmpty(true);

  if ($('leaveType')) $('leaveType').value = 'Congé payé*';
  if ($('leaveStart')) $('leaveStart').value = start || '';
  if ($('leaveEnd')) {
    $('leaveEnd').min = start || '';
    $('leaveEnd').value = end || '';
  }
  if ($('leaveMode')) $('leaveMode').value = 'legal';
  if ($('leaveDays')) {
    $('leaveDays').value = Number(days) || countBusinessDays(start, end, 'legal');
  }

  invalidateLeave();

  const sigZone = $('leaveSignature') || $('leaveForm');
  if (sigZone) {
    sigZone.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

on('cpForm', 'submit', async (e) => {
  e.preventDefault();
  if (isSavingCibtp) return;
  const start = $('cpStart').value;
  const end = $('cpEnd').value;
  if (!start || !end || start > end) { alert('Dates invalides.'); return; }

  const expanded = expandCibtpDates(start, end);
  if (!expanded.length) {
    alert('Aucun jour ouvrable (hors dimanches et jours fériés) sur cette période.');
    return;
  }

  const days = Number($('cpDays').value) || expanded.length;
  isSavingCibtp = true;
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;

  try {
    const leaveId = await saveItem({
      kind: 'cibtp',
      start,
      end,
      days,
      workDays: expanded.filter((d) => !d.isSaturday).length,
      deductedHours: expanded.reduce((n, d) => n + d.hours, 0)
    });

    const skippedDates = await syncLinkedPaidLeaveEntries(leaveId, start, end, expanded);

    items = await getAllItems();
    e.target.reset();
    if ($('cpEnd')) $('cpEnd').min = '';
    if ($('cpFormPreview')) $('cpFormPreview').textContent = '';
    renderAll();
    if (skippedDates.length) {
      alert(`Note : ${skippedDates.length} date(s) avaient déjà un pointage et n'ont pas été remplacées (${skippedDates.map(formatDateSlash).join(', ')}).`);
    }
    goToLeaveSheetAfterCibtp(start, end, days);
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement des congés : ${err.message || err}`);
  } finally {
    isSavingCibtp = false;
    if (btn) btn.disabled = false;
  }
});

window.onEditCibtpDatesChange = (id) => {
  const s = $('cpEditStart_' + id)?.value;
  const e = $('cpEditEnd_' + id)?.value;
  if (!s || !e || s > e) return;
  const exp = expandCibtpDates(s, e);
  if ($('cpEditDays_' + id)) $('cpEditDays_' + id).value = exp.length;
};

window.saveCibtpLeaveEdit = async (id) => {
  if (isSavingCibtp) return;
  const start = $('cpEditStart_' + id)?.value;
  const end = $('cpEditEnd_' + id)?.value;
  if (!start || !end || start > end) {
    alert('Dates invalides.');
    return;
  }
  const expanded = expandCibtpDates(start, end);
  if (!expanded.length) {
    alert('Aucun jour ouvrable (hors dimanches et jours fériés) sur cette période.');
    return;
  }
  const days = Number($('cpEditDays_' + id)?.value) || expanded.length;

  isSavingCibtp = true;
  try {
    await updateItem(id, {
      start,
      end,
      days,
      workDays: expanded.filter((d) => !d.isSaturday).length,
      deductedHours: expanded.reduce((n, d) => n + d.hours, 0)
    });

    const skippedDates = await syncLinkedPaidLeaveEntries(id, start, end, expanded);
    items = await getAllItems();
    renderAll();
    if (skippedDates.length) {
      alert(`Note : ${skippedDates.length} date(s) avaient déjà un pointage et n'ont pas été remplacées (${skippedDates.map(formatDateSlash).join(', ')}).`);
    }
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la modification des congés : ${err.message || err}`);
  } finally {
    isSavingCibtp = false;
  }
};

window.removeCibtpLeave = async (id) => {
  if (isSavingCibtp) return;
  const linkedTimes = items.filter((x) => x.kind === 'time' && x.cibtpId === id);
  const msg = linkedTimes.length
    ? `Supprimer cette période de congés payés ainsi que les ${linkedTimes.length} pointage(s) générés automatiquement ?`
    : 'Supprimer cette période de congés payés ?';
  if (!confirm(msg)) return;

  isSavingCibtp = true;
  try {
    await deleteItem(id);
    if (linkedTimes.length) {
      await deleteItemsBatch(linkedTimes.map((x) => x.id));
    }
    items = await getAllItems();
    renderAll();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la suppression : ${err.message || err}`);
  } finally {
    isSavingCibtp = false;
  }
};

on('cpPayForm', 'submit', async (e) => {
  e.preventDefault();
  if (isSavingCibtp) return;
  isSavingCibtp = true;
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    await saveItem({ kind: 'cppay16', date: $('cpPayDate').value, net: Number($('cpPayNet').value) });
    await refreshItemsKind('cppay16');
    e.target.reset();
    renderCibtp();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'ajout du versement : ${err.message || err}`);
  } finally {
    isSavingCibtp = false;
    if (btn) btn.disabled = false;
  }
});

window.simRemainingCibtp = () => {
  const y = cibtpExerciseYear();
  const exStart = `${y}-05-01`;
  const exEnd = `${y + 1}-04-30`;
  const allowance = Number((settings.cibtpAllowances || {})[y] ?? 30);
  const taken = items
    .filter((x) => x.kind === 'cibtp')
    .reduce((n, x) => n + countCibtpDaysInExercise(x, exStart, exEnd), 0);
  const remaining = Math.max(0, allowance - taken);
  if ($('cpSim')) {
    $('cpSim').value = remaining;
    renderCibtp();
  }
};

function renderCibtp() {
  const y = cibtpExerciseYear();
  const exStart = `${y}-05-01`;
  const exEnd = `${y + 1}-04-30`;
  const allowance = Number((settings.cibtpAllowances || {})[y] ?? 30);

  if ($('cpPeriodLabel')) $('cpPeriodLabel').textContent = `1er mai ${y} — 30 avr. ${y + 1}`;
  if ($('cpAllowanceInput')) $('cpAllowanceInput').value = allowance;

  const allLeaves = items.filter((x) => x.kind === 'cibtp').sort((a, b) => safeCmp(b.start, a.start));
  const exLeaves = allLeaves.filter((x) => countCibtpDaysInExercise(x, exStart, exEnd) > 0);

  const taken = exLeaves.reduce((n, x) => n + countCibtpDaysInExercise(x, exStart, exEnd), 0);
  const remaining = allowance - taken;

  if ($('cpSimRemainingBtn')) {
    $('cpSimRemainingBtn').textContent = `Simuler mes ${Math.max(0, remaining)} j restants`;
  }

  $('cpSummary').innerHTML = `
    <div class="grid-3" style="margin-bottom:0;">
      <div class="result" style="margin:0;"><small>Droits de l'exercice</small><div class="metric">${allowance} j</div><small class="muted">Réinitialisé au 01/05/${y}</small></div>
      <div class="result" style="margin:0;"><small>Jours ouvrables posés</small><div class="metric">${taken} j</div><small class="muted">Décomptés CIBTP</small></div>
      <div class="result" style="margin:0;"><small>Congés restants</small><div class="metric ${remaining < 0 ? '' : 'peach'}" style="${remaining < 0 ? 'color:var(--danger-txt);' : ''}">${remaining} j</div><small class="muted">Avant le 30/04/${y + 1}</small></div>
    </div>`;

  $('cpList').innerHTML = renderChronoFolders(
    'cibtp_leaves',
    exLeaves,
    (x) => monthOf(x.start < exStart ? exStart : x.start),
    (x) => {
      const exp = expandCibtpDates(x.start, x.end);
      const dedH = x.deductedHours != null ? Number(x.deductedHours) : exp.reduce((n, d) => n + d.hours, 0);
      const linkedCount = items.filter((t) => t.kind === 'time' && t.cibtpId === x.id).length;
      const inExDays = countCibtpDaysInExercise(x, exStart, exEnd);
      // Point 34 (D10) : l'affichage suit le recalcul (§5.6), pas le champ
      // saisi — le total affiché est le nombre de jours ouvrables
      // recalculé depuis les dates (cohérent avec les totaux
      // d'exercice), et la mention « dont X j sur cet exercice »
      // n'apparaît que si le congé chevauche réellement la frontière
      // du 1er mai (avant, le moindre écart avec le champ `days`
      // l'affichait, même sans aucun chevauchement).
      // Point 40 (§2.4) : le champ « Jours CIBTP » de l'éditeur
      // ci-dessous est en lecture seule et initialisé avec CE total
      // recalculé — avant, il affichait la valeur stockée
      // (Number(x.days) || 1), laissait l'utilisateur la modifier,
      // et l'enregistrement ne changeait rien nulle part (le champ
      // est ignoré des affichages et des totaux).
      const totalDays = exp.length;
      const straddlesExercise = String(x.start || '') < exStart || String(x.end || '') > exEnd;
      const splitNote = straddlesExercise && inExDays !== totalDays ? ` (dont ${inExDays} j sur cet exercice)` : '';
      return `
        <div class="result" style="margin:6px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
            <div>
              <b>${esc(formatDateSlash(x.start))} → ${esc(formatDateSlash(x.end))}</b> · <b style="color:var(--peach);">${totalDays} j ouvrables${esc(splitNote)}</b>
              <br><small class="muted">Retenue employeur : −${hoursLabel(dedH)}${linkedCount ? ` · ${linkedCount} pointage(s) liés` : ''}</small>
            </div>
            <div class="actions">
              <button type="button" onclick="document.getElementById(${jsArg('cpEdit_' + x.id)}).classList.toggle('hidden')">✎ Modifier</button>
              <button type="button" class="danger" onclick="removeCibtpLeave(${jsArg(x.id)})">Supprimer</button>
            </div>
          </div>
          <div id="cpEdit_${esc(x.id)}" class="hidden editor27 mt-12">
            <div class="field" style="max-width:170px;"><label>Du</label><input type="date" id="cpEditStart_${esc(x.id)}" value="${esc(x.start)}" onchange="onEditCibtpDatesChange(${jsArg(x.id)})"></div>
            <div class="field" style="max-width:170px;"><label>Au (inclus)</label><input type="date" id="cpEditEnd_${esc(x.id)}" value="${esc(x.end)}" onchange="onEditCibtpDatesChange(${jsArg(x.id)})"></div>
            <div class="field" style="max-width:140px;"><label>Jours CIBTP</label><input type="number" id="cpEditDays_${esc(x.id)}" min="1" max="365" value="${totalDays}" readonly></div>
            <button type="button" class="primary" onclick="saveCibtpLeaveEdit(${jsArg(x.id)})">Enregistrer</button>
            <button type="button" onclick="document.getElementById(${jsArg('cpEdit_' + x.id)}).classList.add('hidden')">Annuler</button>
          </div>
        </div>`;
    },
    `<p class="muted">Aucun congé payé enregistré sur l'exercice 1er mai ${y} — 30 avr. ${y + 1}.</p>`
  );

  const payments = items.filter((x) => x.kind === 'cppay16').sort((a, b) => safeCmp(b.date, a.date));
  const payTotalFooter = payments.length
    ? `<p class="muted mt-8">Total des versements : <b>${money(payments.reduce((n, x) => n + Number(x.net), 0))}</b></p>`
    : '';
  $('cpPayments').innerHTML = renderChronoFolders(
    'cibtp_payments',
    payments,
    (x) => monthOf(x.date),
    (x) => `<div class="result" style="display:flex;justify-content:space-between;align-items:center;margin:6px 0;"><span>${esc(formatDateSlash(x.date))} · <b style="color:var(--peach);">${money(x.net)}</b></span><button type="button" class="danger" onclick="removeEntry(${jsArg(x.id)})">Supprimer</button></div>`,
    '<p class="muted">Aucun versement enregistré.</p>'
  ) + payTotalFooter;

  const simDays = parseDecimal($('cpSim')?.value, 0);
  const simRate = parseDecimal($('cpRate')?.value, 109.45);
  const simRatio = parseDecimal($('cpRatio')?.value, 77.02);
  const simPas = parseDecimal($('cpPas')?.value, 2);

  const brut = simDays * simRate;
  const netSocial = brut * (simRatio / 100);
  const pasAmount = netSocial * (simPas / 100);
  const netVire = Math.max(0, netSocial - pasAmount);

  $('cpEstimate').innerHTML = `
    <div class="grid-4" style="margin-bottom:0;">
      <div><small>Montant brut</small><div class="metric" style="font-size:21px;">${money(brut)}</div><small class="muted">${simDays} j × ${money(simRate)}</small></div>
      <div><small>Net social / avant impôt</small><div class="metric" style="font-size:21px;">${money(netSocial)}</div><small class="muted">${simRatio.toLocaleString('fr-FR')} % du brut</small></div>
      <div><small>Prélèvement à la source</small><div class="metric" style="font-size:21px;color:var(--danger-txt);">− ${money(pasAmount)}</div><small class="muted">Taux : ${simPas.toLocaleString('fr-FR')} %</small></div>
      <div><small>Net viré estimé</small><div class="metric peach" style="font-size:21px;">${money(netVire)}</div><small class="muted">${simDays > 0 ? `${money(netVire / simDays)} / j` : '—'}</small></div>
    </div>`;
}
['cpSim', 'cpRate', 'cpRatio', 'cpPas'].forEach((id) => {
  on(id, 'input', renderCibtp);
});
/* =========================================
   DÉPLACEMENT (GÎTES, STATUTS, CHANTIERS DU PLANNING & BILAN GD)
   ========================================= */
const DEP_STATUSES = [
  { id: 'dep', label: 'Déplacement', short: 'Dépl.' },
  { id: 'cp', label: 'Congé payé', short: 'Congé payé' },
  { id: 'conge', label: 'Congé', short: 'Congé' },
  { id: 'maladie', label: 'Maladie', short: 'Maladie' },
  { id: 'regional', label: 'Régional', short: 'Régional' },
  { id: 'mad', label: 'MAD', short: 'MAD' }
];
const DEP_ZERO_COST_STATUSES = new Set(['cp', 'conge', 'maladie', 'regional', 'mad']);

function getIsoWeekNumber(isoStr) {
  const d = new Date(`${isoStr}T12:00:00`);
  if (isNaN(d)) return 0;
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
}

function getIsoYearForDate(isoStr) {
  const d = new Date(`${isoStr}T12:00:00`);
  if (isNaN(d)) return 0;
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  return target.getUTCFullYear();
}

function getYearMonthsWithIsoWeeks(year) {
  const months = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx,
    ym: `${year}-${String(idx + 1).padStart(2, '0')}`,
    label: monthOnlyLabelFR(`${year}-${String(idx + 1).padStart(2, '0')}`),
    weeks: []
  }));

  let mon = mondayOf(`${year}-01-04`);
  for (let guard = 0; guard < 56; guard++) {
    const thu = plusDays(mon, 3);
    const isoY = getIsoYearForDate(thu);
    if (isoY > year) break;
    if (isoY === year) {
      const mIdx = Number(thu.slice(5, 7)) - 1;
      months[mIdx].weeks.push({
        weekNum: getIsoWeekNumber(thu),
        weekStart: mon,
        weekEnd: plusDays(mon, 6)
      });
    }
    mon = plusDays(mon, 7);
  }
  return months;
}

function queueTravelSave(key, task) {
  const prev = travelSaveQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  travelSaveQueues.set(key, next);
  next.finally(() => {
    if (travelSaveQueues.get(key) === next) travelSaveQueues.delete(key);
  });
  return next;
}

// Point 38 (§2.2) : les semaines/mois Déplacements s'écrivent désormais
// sous un ID DÉTERMINISTE (dep_week_<weekStart> / dep_month_<ym>) pour
// éviter les doublons multi-appareils. Coexistence avec les anciens
// documents à ID aléatoire (créés avant ce point) : le déterministe fait
// foi champ par champ, et les champs qu'il n'a pas encore (une écriture
// partielle — statut seul ou coût seul — crée le document avec les seuls
// champs touchés) sont complétés depuis l'hérité. Ni doublon affiché,
// ni perte : la première écriture reprend les valeurs affichées.
function mergeDepLegacy(det, legacy) {
  if (legacy) {
    for (const k of Object.keys(legacy)) {
      if (!(k in det)) det[k] = legacy[k];
    }
  }
  return det;
}
// Point 40 (§1.2) : après l'écriture réussie sous l'ID déterministe,
// les ANCIENS documents hérités (ID aléatoire) du même élément doivent
// être supprimés de Firestore et retirés de la mémoire — sinon ils
// ressuscitent au rechargement : après le renommage en mémoire, ni le
// vidage du salaire ni payImport ne connaissent plus leur ID, donc
// personne ne les supprime jamais, et getDepWeekItem/getDepMonthItem
// les retrouvent. Les champs hérités ont été fusionnés dans l'objet
// écrit AVANT cette purge (lecture fusionnée + écriture de l'objet
// complet dans les handlers), donc rien n'est perdu.
async function purgeDepLegacyDocs(kind, keyField, keyVal, detId, keepObj) {
  const others = items.filter((x) => x.kind === kind && x[keyField] === keyVal && x.id !== detId && x !== keepObj && !String(x.id).startsWith('__pending_dep_'));
  for (const o of others) await deleteItem(o.id).catch(() => {});
  if (others.length) {
    const ids = new Set(others.map((o) => o.id));
    items = items.filter((x) => !ids.has(x.id));
  }
}

function getDepWeekItem(weekStart) {
  const all = items.filter((x) => x.kind === 'dep_week' && x.weekStart === weekStart);
  if (!all.length) return null;
  const det = all.find((x) => x.id === `dep_week_${weekStart}`);
  if (!det) return all[0];
  return mergeDepLegacy(det, all.find((x) => x !== det));
}

function getDepMonthItem(ym) {
  const all = items.filter((x) => x.kind === 'dep_month' && x.month === ym);
  if (!all.length) return null;
  const det = all.find((x) => x.id === `dep_month_${ym}`);
  if (!det) return all[0];
  return mergeDepLegacy(det, all.find((x) => x !== det));
}

function countWeekGdDays(weekStart, weekEnd) {
  const dates = new Set();
  for (const x of items) {
    if (x.kind !== 'time' || !x.date || x.date < weekStart || x.date > weekEnd) continue;
    if (canHaveIndemnities(x) && x.gd21 === true) dates.add(x.date);
  }
  return dates.size;
}

function detectAutoWeekStatus(weekStart, weekEnd) {
  const hasCibtp = items.some((x) => {
    if (x.kind !== 'cibtp' || !x.start || !x.end) return false;
    const s = x.start > weekStart ? x.start : weekStart;
    const e = x.end < weekEnd ? x.end : weekEnd;
    if (s > e) return false;
    return expandCibtpDates(s, e).length >= 3;
  });
  if (hasCibtp) return 'cp';

  const weekTimes = items.filter((x) => x.kind === 'time' && x.date >= weekStart && x.date <= weekEnd);
  if (!weekTimes.length) return 'dep';

  if (weekTimes.every((x) => isPaidLeaveEntry(x))) return 'cp';
  if (weekTimes.every((x) => isUnpaidLeaveEntry(x))) return 'conge';
  if (weekTimes.every((x) => x.type === 'Maladie')) return 'maladie';

  const worked = weekTimes.filter((x) => !isDeductibleAbsence(x) && Number(x.hours) > 0);
  if (worked.length && worked.every((x) => x.gd21 !== true)) return 'regional';
  return 'dep';
}

function resolveWeekState(week) {
  const saved = getDepWeekItem(week.weekStart);
  const status = saved?.status || detectAutoWeekStatus(week.weekStart, week.weekEnd);
  const cost = saved && saved.cost != null && Number.isFinite(Number(saved.cost)) ? Number(saved.cost) : 0;
  const hasExplicitCost = saved != null && saved.cost != null && saved.cost !== '';
  const gdDays = countWeekGdDays(week.weekStart, week.weekEnd);
  return { saved, status, cost, hasExplicitCost, gdDays };
}

function resolveMonthSalary(ym) {
  const manual = getDepMonthItem(ym);
  const hasManual = manual && manual.salary != null && manual.salary !== '' && Number.isFinite(Number(manual.salary));
  const manualVal = hasManual ? Number(manual.salary) : 0;

  const slips = items
    .filter((x) => x.kind === 'payslip' && x.month === ym && Number(x.net) > 0)
    .sort((a, b) => String(b.importedAt || b.createdAt || '').localeCompare(String(a.importedAt || a.createdAt || '')));
  const slip = slips[0] || null;

  if (hasManual && (manualVal > 0 || !slip)) {
    return { amount: manualVal, source: 'manual', hasValue: true };
  }
  if (slip) {
    return { amount: Number(slip.net), source: 'pdf', hasValue: true };
  }
  return { amount: 0, source: 'none', hasValue: false };
}

function resolveYearCp(year) {
  const prefix = `${year}-`;
  const payments = items
    .filter((x) => x.kind === 'cppay16' && String(x.date || '').startsWith(prefix))
    .sort((a, b) => safeCmp(b.date, a.date));
  const autoSum = payments.reduce((n, x) => n + (Number(x.net) || 0), 0);
  return {
    amount: Math.round(autoSum * 100) / 100,
    source: payments.length ? 'cibtp' : 'none',
    hasValue: payments.length > 0,
    payments
  };
}

function formatPlanningMatchesCompact(matches) {
  if (!matches || !matches.length) return '';
  const seen = new Set();
  const parts = [];
  for (const m of matches) {
    const city = String(m.city || '').trim();
    const code3 = extractExactCode3(m.code3);
    let label = '';
    if (city && code3) label = `${city} · #${code3}`;
    else if (city) label = city;
    else if (code3) label = `#${code3}`;
    if (!label) continue;
    const key = normalizeText(label);
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(label);
  }
  return parts.join(' / ');
}

function formatFallbackWeekSiteFromPointages(weekStart, weekEnd) {
  const seen = new Set();
  const parts = [];
  const rows = items.filter((x) => x.kind === 'time' && !isDeductibleAbsence(x) && x.date >= weekStart && x.date <= weekEnd);
  for (const x of rows) {
    const code3 = extractExactCode3(x.siteCode) || extractExactCode3(x.site);
    const rawSite = String(x.site || '').trim();
    const city = /^\d+$/.test(rawSite) ? '' : rawSite;
    let label = '';
    if (city && code3) label = `${city} · #${code3}`;
    else if (city) label = city;
    else if (code3) label = `#${code3}`;
    if (!label) continue;
    const key = normalizeText(label);
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(label);
  }
  return parts.join(' / ');
}

function getCachedOrFallbackWeekSite(weekStart, weekEnd) {
  const plan = getPlanningForWeek(weekStart);
  if (plan) {
    const cacheKey = getPlanSiteCacheKey(plan);
    if (cacheKey && planSiteCache.has(cacheKey)) {
      const fromPlan = formatPlanningMatchesCompact(planSiteCache.get(cacheKey));
      if (fromPlan) return fromPlan;
    }
  }
  return formatFallbackWeekSiteFromPointages(weekStart, weekEnd);
}

async function hydrateTravelPlanningSites(year, seq) {
  const months = getYearMonthsWithIsoWeeks(year);
  for (const m of months) {
    for (const w of m.weeks) {
      if (seq !== travelSiteSeq) return;
      const plan = getPlanningForWeek(w.weekStart);
      if (!plan) continue;
      const cacheKey = getPlanSiteCacheKey(plan);
      if (cacheKey && planSiteCache.has(cacheKey)) continue;

      const matches = await resolveUserSiteFromPlanning(plan);
      if (seq !== travelSiteSeq) return;
      const siteText = formatPlanningMatchesCompact(matches) || formatFallbackWeekSiteFromPointages(w.weekStart, w.weekEnd);
      const el = document.querySelector(`[data-dep-site="${w.weekStart}"]`);
      if (el) {
        el.textContent = siteText;
        el.title = siteText;
      }
    }
  }
}

function updateTravelSummaries(year) {
  const months = getYearMonthsWithIsoWeeks(year);
  const gdRateVal = settingOrDefault('gdRate');
  const statusCounts = Object.fromEntries(DEP_STATUSES.map((s) => [s.id, 0]));

  let yearGites = 0;
  let yearSalaries = 0;
  let yearGdDays = 0;

  for (const m of months) {
    let mGites = 0;
    let mGdDays = 0;
    for (const w of m.weeks) {
      const st = resolveWeekState(w);
      mGites += st.cost;
      mGdDays += st.gdDays;
      statusCounts[st.status] = (statusCounts[st.status] || 0) + 1;
    }
    const sal = resolveMonthSalary(m.ym);
    const mGdAmount = mGdDays * gdRateVal;
    const mGdBalance = mGdAmount - mGites;
    const mPct = sal.amount > 0 ? (mGites / sal.amount) * 100 : null;

    yearGites += mGites;
    yearSalaries += sal.amount;
    yearGdDays += mGdDays;

    const badgeEl = $(`depMonthPctBadge_${m.ym}`);
    if (badgeEl) {
      badgeEl.textContent = mPct != null ? `${mPct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %` : '—';
    }
    const totEl = $(`depMonthTotal_${m.ym}`);
    if (totEl) totEl.textContent = money(mGites);

    const gdEl = $(`depMonthGd_${m.ym}`);
    if (gdEl) {
      if (mGdDays > 0 || mGites > 0) {
        gdEl.textContent = `${signedMoney(mGdBalance)} · ${mGdDays} GD`;
        gdEl.style.color = mGdBalance < 0 ? 'var(--danger-txt)' : 'var(--peach)';
      } else {
        gdEl.textContent = '—';
        gdEl.style.color = 'var(--muted)';
      }
    }
  }

  const cp = resolveYearCp(year);
  const totalRev = yearSalaries + cp.amount;
  const netAfterGites = totalRev - yearGites;
  const yearPct = yearSalaries > 0 ? (yearGites / yearSalaries) * 100 : null;
  const yearGdAmount = yearGdDays * gdRateVal;
  const yearGdBalance = yearGdAmount - yearGites;

  if ($('depCpHistorySummary')) {
    $('depCpHistorySummary').textContent = `Historique CP (${cp.payments.length}) : ${money(cp.amount)}`;
  }
  if ($('depCpHistoryList')) {
    $('depCpHistoryList').innerHTML = cp.payments.length
      ? cp.payments.map((p) => `
          <span class="dep-cp-chip">${esc(formatDateSlash(p.date))} · ${money(p.net)}</span>
        `).join('')
      : '<span class="muted" style="font-size:12px;">Aucun versement</span>';
  }

  if ($('travelYearLabel')) $('travelYearLabel').textContent = String(year);
  if ($('depKpiGites')) $('depKpiGites').textContent = money(yearGites);
  if ($('depKpiGitesSub')) {
    const depWeeks = statusCounts.dep || 0;
    $('depKpiGitesSub').textContent = `${depWeeks} semaine${depWeeks > 1 ? 's' : ''} en déplacement`;
  }
  if ($('depKpiRev')) $('depKpiRev').textContent = money(totalRev);
  if ($('depKpiRevSub')) {
    $('depKpiRevSub').textContent = `Salaires : ${money(yearSalaries)} · CP : ${money(cp.amount)}`;
  }
  if ($('depKpiNet')) $('depKpiNet').textContent = money(netAfterGites);
  if ($('depKpiPctSub')) {
    $('depKpiPctSub').textContent = yearPct != null
      ? `Part des gîtes : ${yearPct.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % des salaires`
      : 'Part des gîtes : —';
  }
  if ($('depKpiGd')) {
    $('depKpiGd').textContent = (yearGdDays > 0 || yearGites > 0) ? signedMoney(yearGdBalance) : money(0);
    $('depKpiGd').style.color = yearGdBalance < 0 ? 'var(--danger-txt)' : '';
  }
  if ($('depKpiGdSub')) {
    $('depKpiGdSub').textContent = `${yearGdDays} GD · ${money(yearGdAmount)} − Gîtes`;
  }

  if ($('depLegend')) {
    $('depLegend').innerHTML = DEP_STATUSES.map((s) => `
      <span class="dep-pill">
        <span class="dep-dot dep-dot-${s.id}"></span>
        ${esc(s.label)} <small class="muted">${statusCounts[s.id] || 0}</small>
      </span>
    `).join('');
  }
}

function renderTravel() {
  const grid = $('depMonthsGrid');
  if (!grid) return;

  const year = travelYear;
  const todayIso = isoDate();
  const months = getYearMonthsWithIsoWeeks(year);

  grid.innerHTML = months.map((m) => {
    const sal = resolveMonthSalary(m.ym);
    const salInputVal = sal.hasValue ? String(sal.amount) : '';
    const weeksHtml = m.weeks.map((w) => {
      const st = resolveWeekState(w);
      const isCurrentWeek = todayIso >= w.weekStart && todayIso <= w.weekEnd;
      const siteText = getCachedOrFallbackWeekSite(w.weekStart, w.weekEnd);
      const costVal = st.hasExplicitCost ? String(st.cost) : (st.cost > 0 ? String(st.cost) : '');
      return `
        <div class="dep-week-row dep-status-${esc(st.status)}${isCurrentWeek ? ' dep-week-current' : ''}" data-dep-row="${esc(w.weekStart)}">
          <div class="dep-week-meta">
            <span class="dep-week-num">S${w.weekNum}</span>
            <span class="dep-week-site" data-dep-site="${esc(w.weekStart)}" title="${esc(siteText)}">${esc(siteText)}</span>
          </div>
          <div class="dep-week-controls">
            <select class="dep-status-select" aria-label="Statut semaine ${w.weekNum}" onchange="onDepWeekStatusChange(${jsArg(w.weekStart)}, this.value)">
              ${DEP_STATUSES.map((opt) => `<option value="${opt.id}" ${opt.id === st.status ? 'selected' : ''}>${esc(opt.short)}</option>`).join('')}
            </select>
            <div class="dep-cost-wrap">
              <input type="number" class="dep-cost-input" data-dep-cost="${esc(w.weekStart)}" step="0.01" min="0" value="${esc(costVal)}" placeholder="0" aria-label="Prix gîte semaine ${w.weekNum}" onchange="onDepWeekCostChange(${jsArg(w.weekStart)}, this.value)">
              <span class="dep-cost-unit">€</span>
            </div>
          </div>
        </div>`;
    }).join('');

    return `
      <article class="card dep-month-card">
        <div class="dep-month-head">
          <h3>${esc(m.label)}</h3>
          <span class="tag peach" id="depMonthPctBadge_${esc(m.ym)}">—</span>
        </div>
        <div class="dep-weeks-list">${weeksHtml}</div>
        <div class="dep-month-foot">
          <div class="dep-foot-line">
            <span class="muted">Total gîtes</span>
            <strong id="depMonthTotal_${esc(m.ym)}">0,00 €</strong>
          </div>
          <div class="dep-foot-line">
            <span class="muted">Salaire net</span>
            <span class="dep-sal-wrap">
              <span class="dep-pdf-tag${sal.source === 'pdf' ? '' : ' hidden'}" id="depMonthPdfTag_${esc(m.ym)}" title="Issu du bulletin PDF">PDF</span>
              <input type="number" class="dep-sal-input" data-dep-sal="${esc(m.ym)}" step="0.01" min="0" value="${esc(salInputVal)}" placeholder="Bulletin / €" aria-label="Salaire net ${esc(m.label)}" onchange="onDepMonthSalaryChange(${jsArg(m.ym)}, this.value)">
            </span>
          </div>
          <div class="dep-foot-line">
            <span class="muted">Indemnités GD − Gîtes</span>
            <strong id="depMonthGd_${esc(m.ym)}" class="muted">—</strong>
          </div>
        </div>
      </article>`;
  }).join('');

  updateTravelSummaries(year);

  const seq = ++travelSiteSeq;
  hydrateTravelPlanningSites(year, seq);
}

window.onDepWeekStatusChange = (weekStart, newStatus) => {
  const rowEl = document.querySelector(`[data-dep-row="${weekStart}"]`);
  if (rowEl) {
    DEP_STATUSES.forEach((s) => rowEl.classList.remove(`dep-status-${s.id}`));
    rowEl.classList.add(`dep-status-${newStatus}`);
  }
  const costInput = document.querySelector(`[data-dep-cost="${weekStart}"]`);
  const existing = getDepWeekItem(weekStart);
  let nextCost = existing && existing.cost != null ? Number(existing.cost) : 0;

  if (DEP_ZERO_COST_STATUSES.has(newStatus)) {
    nextCost = 0;
    if (costInput) costInput.value = '0';
  }

  const payload = { kind: 'dep_week', weekStart, status: newStatus, cost: nextCost };
  if (existing) {
    Object.assign(existing, payload);
  } else {
    items.push({ id: `__pending_dep_${weekStart}`, ...payload });
  }
  updateTravelSummaries(travelYear);

  queueTravelSave(`week:${weekStart}`, async () => {
    // Point 38 (§2.2) : écriture sous l'ID déterministe — updateItem
    // crée le document s'il n'existe pas encore (set + merge).
    // Point 40 (§1.2) : on écrit l'objet COMPLET fusionné (hérité +
    // nouvelles valeurs), puis on supprime l'ancien document hérité —
    // avant, seul le payload partait et l'hérité restait en base,
    // prêt à ressusciter au rechargement.
    const detId = `dep_week_${weekStart}`;
    const cur = getDepWeekItem(weekStart);
    const legacyId = cur && cur.id !== detId && !String(cur.id).startsWith('__pending_dep_') ? cur.id : null;
    const full = cur ? { ...cur } : { ...payload };
    delete full.id;
    await updateItem(detId, full);
    if (cur) cur.id = detId;
    if (legacyId) await deleteItem(legacyId).catch(() => {});
    await purgeDepLegacyDocs('dep_week', 'weekStart', weekStart, detId, cur);
  }).catch((err) => {
    console.error(err);
    // Point 40 (§1.2) : si l'écriture a échoué, l'entrée optimiste
    // __pending_dep_* ne doit pas rester affichée comme enregistrée
    // alors qu'elle n'existe pas en base.
    items = items.filter((x) => x.id !== `__pending_dep_${weekStart}`);
    updateTravelSummaries(travelYear);
    alert(`Erreur lors de l'enregistrement de la semaine : ${err.message || err}`);
  });
};

window.onDepWeekCostChange = (weekStart, rawVal) => {
  const trimmed = String(rawVal ?? '').trim();
  const parsed = trimmed === '' ? null : Math.max(0, parseDecimal(trimmed, 0));
  const existing = getDepWeekItem(weekStart);
  const weekEnd = plusDays(weekStart, 6);
  const curStatus = existing?.status || detectAutoWeekStatus(weekStart, weekEnd);
  const payload = { kind: 'dep_week', weekStart, status: curStatus, cost: parsed };

  if (existing) {
    Object.assign(existing, payload);
  } else {
    items.push({ id: `__pending_dep_${weekStart}`, ...payload });
  }
  updateTravelSummaries(travelYear);

  queueTravelSave(`week:${weekStart}`, async () => {
    // Point 38 (§2.2) : ID déterministe, comme pour le statut.
    // Point 40 (§1.2) : objet complet fusionné + suppression de
    // l'ancien document hérité (voir onDepWeekStatusChange).
    const detId = `dep_week_${weekStart}`;
    const cur = getDepWeekItem(weekStart);
    const legacyId = cur && cur.id !== detId && !String(cur.id).startsWith('__pending_dep_') ? cur.id : null;
    const full = cur ? { ...cur } : { ...payload };
    delete full.id;
    await updateItem(detId, full);
    if (cur) cur.id = detId;
    if (legacyId) await deleteItem(legacyId).catch(() => {});
    await purgeDepLegacyDocs('dep_week', 'weekStart', weekStart, detId, cur);
  }).catch((err) => {
    console.error(err);
    items = items.filter((x) => x.id !== `__pending_dep_${weekStart}`);
    updateTravelSummaries(travelYear);
    alert(`Erreur lors de l'enregistrement du gîte : ${err.message || err}`);
  });
};

window.onDepMonthSalaryChange = (ym, rawVal) => {
  const trimmed = String(rawVal ?? '').trim();
  const existing = getDepMonthItem(ym);
  const pdfTag = $(`depMonthPdfTag_${ym}`);
  const salInput = document.querySelector(`[data-dep-sal="${ym}"]`);

  if (trimmed === '') {
    const monthItems = items.filter((x) => x.kind === 'dep_month' && x.month === ym);
    if (monthItems.length) {
      items = items.filter((x) => !(x.kind === 'dep_month' && x.month === ym));
      queueTravelSave(`month:${ym}`, async () => {
        // Point 38 (§2.2) : on supprime le document déterministe ET tout
        // ancien document hérité du même mois — sinon l'hérité referait
        // surface au prochain chargement et le salaire reviendrait.
        const ids = new Set(monthItems.map((mi) => mi.id).filter((id) => id && !String(id).startsWith('__pending_dep_')));
        ids.add(`dep_month_${ym}`);
        for (const id of ids) await deleteItem(id).catch(() => {});
      }).catch(console.error);
    }
    const resolved = resolveMonthSalary(ym);
    if (pdfTag) pdfTag.classList.toggle('hidden', resolved.source !== 'pdf');
    if (salInput) salInput.value = resolved.source === 'pdf' ? String(resolved.amount) : '';
    updateTravelSummaries(travelYear);
    return;
  }

  const salary = Math.max(0, parseDecimal(trimmed, 0));
  const payload = { kind: 'dep_month', month: ym, salary };
  const target = existing || { id: `__pending_dep_m_${ym}`, ...payload };
  if (existing) {
    Object.assign(existing, payload);
  } else {
    items.push(target);
  }
  if (pdfTag) pdfTag.classList.add('hidden');
  updateTravelSummaries(travelYear);

  queueTravelSave(`month:${ym}`, async () => {
    // Point 38 (§2.2) : écriture sous l'ID déterministe dep_month_<ym>.
    // Point 40 (§1.2) : objet complet fusionné + suppression de
    // l'ancien document hérité (voir onDepWeekStatusChange).
    const detId = `dep_month_${ym}`;
    const legacyId = target.id !== detId && !String(target.id).startsWith('__pending_dep_') ? target.id : null;
    const full = { ...target };
    delete full.id;
    await updateItem(detId, full);
    target.id = detId;
    if (legacyId) await deleteItem(legacyId).catch(() => {});
    await purgeDepLegacyDocs('dep_month', 'month', ym, detId, target);
  }).catch((err) => {
    console.error(err);
    items = items.filter((x) => x.id !== `__pending_dep_m_${ym}`);
    updateTravelSummaries(travelYear);
    alert(`Erreur lors de l'enregistrement du salaire : ${err.message || err}`);
  });
};

on('travelYearPrev', 'click', () => { travelYear--; renderTravel(); });
on('travelYearNext', 'click', () => { travelYear++; renderTravel(); });
on('travelYearNow', 'click', () => { travelYear = new Date().getFullYear(); renderTravel(); });
on('depMonthsGrid', 'wheel', (e) => {
  if (e.target.matches('input[type="number"]') && document.activeElement === e.target) {
    e.target.blur();
  }
});

/* =========================================
   BIBLE TECHNIQUE COMMUNE (ADMINS PUBLIENT, TOUS CONSULTENT)
   ========================================= */
async function ensureSharedDocsLoaded(force = false) {
  if (sharedDocsLoaded && !force) return sharedDocs;
  if (sharedDocsLoadPromise && !force) return sharedDocsLoadPromise;
  const reqSeq = initAppSeq;
  sharedDocsLoadPromise = (async () => {
    try {
      const list = await getSharedDocs();
      if (reqSeq !== initAppSeq) return sharedDocs;
      sharedDocs = list;
      sharedDocsLoaded = true;
      return sharedDocs;
    } catch (err) {
      console.warn('Impossible de charger la bible technique commune :', err);
      if (reqSeq === initAppSeq && !sharedDocsLoaded) sharedDocs = [];
      return sharedDocs;
    } finally {
      sharedDocsLoadPromise = null;
    }
  })();
  return sharedDocsLoadPromise;
}

async function extractPdfText(file) {
  if (!window.pdfjsLib) throw new Error('Lecteur PDF indisponible.');
  const pdf = await loadPdfDocument(file);
  try {
    let fullText = '';
    for (let p = 1; p <= pdf.numPages; p++) {
      const content = await (await pdf.getPage(p)).getTextContent();
      const clean = fixPdfEncoding(content.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim());
      if (clean) fullText += `[Page ${p}] ${clean}\n`;
    }
    // Point 38 (§1.4) : normalisation NFC dès l'extraction — les index
    // de recherche sont calculés sur le texte normalisé puis appliqués
    // au texte stocké ; en NFC, un caractère accentué compte pour 1 des
    // deux côtés (en NFD, il en compterait 2 côté brut) : les décalages
    // d'extraits et de pages disparaissent.
    return { text: fullText.trim().normalize('NFC'), pages: pdf.numPages };
  } finally {
    await pdf.destroy().catch(() => {});
  }
}

let docAutofillSeq = 0;

function extractKeywordsFromPdfText(text, refStr = '', titleStr = '') {
  const stopWords = new Set([
    'avec', 'sans', 'pour', 'dans', 'sur', 'sous', 'par', 'les', 'des', 'une', 'aux',
    'que', 'qui', 'quoi', 'dont', 'ou', 'et', 'est', 'sont', 'être', 'avoir', 'faire',
    'page', 'pages', 'document', 'article', 'chapitre', 'partie', 'notice', 'fiche',
    'dts', 'isf', 'autre', 'voir', 'selon', 'entre', 'vers', 'plus', 'moins', 'tout',
    'tous', 'toute', 'toutes', 'cette', 'ces', 'cet', 'leur', 'leurs', 'vous', 'nous'
  ]);
  const baseWords = new Set(
    normalizeText(`${refStr} ${titleStr}`)
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3)
  );
  const counts = new Map();
  const clean = normalizeText(text).replace(/\[page \d+\]/g, ' ');

  for (const m of clean.matchAll(/[a-z0-9]{3,24}/g)) {
    const w = m[0];
    if (/^\d+$/.test(w) || stopWords.has(w) || baseWords.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([w]) => w)
    .join(', ');
}

const DTS_CATALOG = {
  'DTS 1': "Déroulage et pose de câble et de signalisation d'énergie",
  'DTS 3': 'Jonction des câbles de signalisation',
  'DTS 4': 'Raccordement des extrémités de câbles de signalisation',
  'DTS 5': 'Raccordement des câbles de signalisation et de RCT par perçage-chevillage-inserts',
  'DTS 6': 'Câblage des connecteurs',
  'DTS 7': 'Conformité de câblage des installations',
  'DTS 8': 'Sertissage',
  'DTS 9': "Jonction/Raccordement des câbles d'énergie et des CDTE",
  'DTS 10': 'Plage des éléments de protection contre les surtensions et les perturbations électromagnétiques',
  'DTS 11': 'Desserte, raccordement et câblage des masses métalliques',
  'DTS 13': 'Contrôle de vitesse par balise (analogique)',
  'DTS 14': 'Contrôle de vitesse par balise numérique',
  'DTS 15': 'Positionnement - desserte et câblage des appareils à la voie',
  'DTS 16A': 'Repérage des installations de signalisation: conducteurs électriques',
  'DTS 16B': 'Repérage des installations de signalisation: matériel, appareil, équipement',
  'DTS 18': 'Eurobalise et LEU ansaldo STS',
  'DTS T': 'Génie civil'
};

function findKnownDtsInSource(rawSource) {
  const norm = normalizeText(rawSource)
    .replace(/\bn\s*[°o]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const m = norm.match(/\bdts\s*[-–—:/]?\s*(16\s*[ab]|18|15|14|13|11|10|[13456789t])(?:\b|(?=[a-z0-9]))/i);
  if (!m) return null;
  const code = `DTS ${m[1].replace(/\s+/g, '').toUpperCase()}`;
  const officialTitle = DTS_CATALOG[code];
  if (!officialTitle) return null;
  return { ref: code, title: officialTitle };
}

function findKnownDtsCatalogEntry(fileName, lines) {
  const fromFile = findKnownDtsInSource(fileName);
  if (fromFile) return fromFile;

  const topHeader = (lines || []).slice(0, 12).join(' ');
  const fromHeader = findKnownDtsInSource(topHeader);
  if (fromHeader) return fromHeader;

  return findKnownDtsInSource((lines || []).join(' '));
}

function detectHabilitationInfo(rawSource, lines = []) {
  const normSource = normalizeText(rawSource);
  const normTop = normalizeText((lines || []).slice(0, 12).join(' '));
  const combined = `${normSource} ${normTop}`;

  const hasHabWord = /\b(?:habilitation(?:s)?|h0v?|b0v?|b1v?|b2v?|br|bc|h1v?|h2v?|hc|he|caces|aipr|sst)\b/i.test(combined);
  if (!hasHabWord) return null;

  const codes = [...new Set(
    [...combined.matchAll(/\b(?:h0v?|b0v?|b1v?|b2v?|br|bc|h1v?|h2v?|hc|he|caces\s*r?\d+|aipr|sst)\b/gi)]
      .map((m) => m[0].replace(/\s+/g, ' ').toUpperCase().trim())
  )];

  const candidateLine = (lines || [])
    .slice(0, 15)
    .find((l) => /\b(?:habilitation|electrique|niveau|indice|titre|autorisation)\b/i.test(normalizeText(l)) && l.length >= 6 && l.length <= 110);

  const baseTitle = candidateLine
    ? candidateLine.replace(/\s+/g, ' ').trim()
    : (codes.length ? `Habilitation ${codes.join(' / ')}` : 'Habilitation');

  return {
    type: 'Autre',
    title: codes.length && !normalizeText(baseTitle).includes(normalizeText(codes[0]))
      ? `${baseTitle} (${codes.join(', ')})`
      : baseTitle
  };
}

function parseDocMetadataFromPdf(file, extractedText) {
  const cleanName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const lines = String(extractedText || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\[Page \d+\]\s*/i, '').trim())
    .filter(Boolean);

  const joinedTop = lines.slice(0, 25).join(' ');
  const combined = `${cleanName} ${joinedTop}`;

  let type = '';
  let ref = '';
  let title = '';
  const dtsMatch = findKnownDtsCatalogEntry(cleanName, lines);
  const habMatch = !dtsMatch ? detectHabilitationInfo(cleanName, lines) : null;
  if (dtsMatch) {
    type = 'DTS';
    ref = dtsMatch.ref;
    title = dtsMatch.title;
  } else if (habMatch) {
    type = habMatch.type;
    title = habMatch.title;
    const codeMatch = cleanName.match(/\b(\d{3,6}(?:[-./]\d+)*)\b/);
    ref = codeMatch ? codeMatch[1] : cleanName;
  } else {
    const typeMatch = combined.match(/\b(DTS|ISF)\b/i);
    if (typeMatch) {
      type = typeMatch[1].toUpperCase();
    } else if ($('dType')?.value) {
      type = $('dType').value;
    }

    const refMatch = combined.match(/\b((?:DTS|ISF)\s*[-–—:/]?\s*[A-Z0-9]+(?:[.\-/][A-Z0-9]+)*)\b/i);
    if (refMatch) {
      ref = refMatch[1].replace(/\s+/g, ' ').trim();
    } else {
      const codeMatch = cleanName.match(/\b(\d{3,6}(?:[-./]\d+)*)\b/);
      ref = codeMatch ? codeMatch[1] : cleanName;
    }

    const candidateLines = lines
      .filter((l) => l.length >= 6 && l.length <= 120 && !/^(?:page\s*\d+|dts\s*\d+|isf\s*\d+)$/i.test(l));
    if (candidateLines.length) {
      title = candidateLines[0];
    } else {
      title = cleanName;
    }
  }

  const keys = extractKeywordsFromPdfText(extractedText, ref, title);
  return { type, ref, title, keys };
}

on('dFile', 'change', async () => {
  const f = $('dFile').files[0];
  if (!f) return;

  const cleanName = f.name.replace(/\.pdf$/i, '');
  if (!$('dRef').value.trim()) $('dRef').value = cleanName;
  if (!$('dTitle').value.trim()) $('dTitle').value = cleanName;

  if (!window.pdfjsLib) return;
  const seq = ++docAutofillSeq;
  try {
    const { text } = await extractPdfText(f);
    if (seq !== docAutofillSeq || $('dFile').files[0] !== f || !text) return;

    const meta = parseDocMetadataFromPdf(f, text);
    if (meta.type && $('dType')) $('dType').value = meta.type;
    if (meta.ref) $('dRef').value = meta.ref;
    if (meta.title) $('dTitle').value = meta.title;
    if (meta.keys && !$('dKeys').value.trim()) $('dKeys').value = meta.keys;
  } catch (err) {
    console.warn('Pré-remplissage automatique du document impossible :', err);
  }
});

on('docForm', 'submit', async (e) => {
  e.preventDefault();
  if (!isAdmin()) {
    alert('Action réservée aux administrateurs.');
    return;
  }
  const f = $('dFile').files[0];
  if (!f) {
    alert('Sélectionne un fichier PDF à publier.');
    return;
  }
  if (f.size > 15 * 1024 * 1024) {
    alert('Le fichier PDF dépasse 15 Mo. Compresse-le avant de le publier.');
    return;
  }

  $('addDocBtn').disabled = true;
  let text = '';
  let pages = 0;

  try {
    $('pdfStatus').textContent = `Analyse du PDF "${f.name}" en cours...`;
    const extracted = await extractPdfText(f);
    pages = extracted.pages || 0;
    // Point 40 (§4.2) : plus de tranche à 400 000 — publishSharedDoc
    // tronque déjà le texte à 300 000 (db.js), elle était sans effet.
    text = extracted.text;

    $('pdfStatus').textContent = 'Publication dans la bibliothèque commune...';
    await publishSharedDoc({
      type: $('dType').value,
      ref: $('dRef').value.trim(),
      title: $('dTitle').value.trim(),
      keys: $('dKeys').value.trim(),
      text,
      pages,
      file: f
    });

    await ensureSharedDocsLoaded(true);
    e.target.reset();
    $('pdfStatus').textContent = '✓ Document publié pour toute l’équipe.';
    renderAll();
  } catch (err) {
    console.error(err);
    $('pdfStatus').textContent = `Erreur lors de la publication : ${err.message || err}`;
  } finally {
    $('addDocBtn').disabled = false;
  }
});

on('importPdfBtn', 'click', async () => {
  if (!isAdmin()) {
    alert('Action réservée aux administrateurs.');
    return;
  }
  const files = Array.from($('pdfBulkInput').files || []);
  if (!files.length) { $('pdfStatus').textContent = 'Sélectionne au moins un fichier PDF.'; return; }
  $('importPdfBtn').disabled = true;
  const fallbackType = $('pdfType').value;
  let ok = 0;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (f.size > 15 * 1024 * 1024) {
      console.warn(`Ignoré (> 15 Mo) : ${f.name}`);
      continue;
    }
    $('pdfStatus').textContent = `Analyse et publication de "${f.name}" (${i + 1}/${files.length})...`;
    try {
      const { text, pages } = await extractPdfText(f);
      const cleanName = f.name.replace(/\.pdf$/i, '');
      const meta = text ? parseDocMetadataFromPdf(f, text) : null;
      await publishSharedDoc({
        type: meta?.type || fallbackType,
        ref: meta?.ref || cleanName,
        title: meta?.title || `${cleanName}${pages ? ' (' + pages + ' pages)' : ''}`,
        keys: meta?.keys || '',
        text: text || '', // Point 40 (§4.2) : publishSharedDoc tronque déjà à 300 000.
        pages,
        file: f
      });
      ok++;
    } catch (err) { console.error(err); }
  }

  await ensureSharedDocsLoaded(true);
  $('pdfBulkInput').value = '';
  $('importPdfBtn').disabled = false;
  $('pdfStatus').textContent = `✓ ${ok} fichier(s) PDF publié(s) dans la bibliothèque commune.`;
  renderAll();
});

on('refreshDocsBtn', 'click', async () => {
  $('refreshDocsBtn').disabled = true;
  try {
    await ensureSharedDocsLoaded(true);
    renderDocs();
  } catch (err) {
    console.error(err);
    alert('Impossible de rafraîchir la bibliothèque.');
  } finally {
    $('refreshDocsBtn').disabled = false;
  }
});

on('toggleDocListBtn', 'click', () => {
  const hidden = $('docListBody').classList.toggle('hidden');
  $('toggleDocListBtn').textContent = hidden ? 'Afficher tout' : 'Masquer tout';
});

on('clearDocSearchBtn', 'click', () => {
  $('docSearch').value = '';
  searchDocs();
  $('docSearch').focus();
});

on('deleteAllDocsBtn', 'click', async () => {
  if (!isAdmin()) return;
  if (!sharedDocs.length || !confirm(`Supprimer les ${sharedDocs.length} document(s) de la bible technique pour toute l'équipe ?`)) return;
  const btn = $('deleteAllDocsBtn');
  btn.disabled = true;
  try {
    for (const doc of sharedDocs) await deleteSharedDoc(doc);
    closeDocViewer();
    await ensureSharedDocsLoaded(true);
    renderAll();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la suppression : ${err.message || err}`);
  } finally {
    btn.disabled = false;
  }
});

window.deleteSharedDocEntry = async (docId) => {
  if (!isAdmin()) return;
  const doc = sharedDocs.find((x) => x.id === docId);
  if (!doc) return;
  if (!confirm(`Supprimer "${doc.ref || doc.title}" de la bible technique pour toute l'équipe ?`)) return;
  try {
    await deleteSharedDoc(doc);
    if (currentDocId === docId) closeDocViewer();
    await ensureSharedDocsLoaded(true);
    renderAll();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la suppression : ${err.message || err}`);
  }
};

window.openSharedDocAtPage = async (docId, pageNum = 1) => {
  const doc = sharedDocs.find((x) => x.id === docId);
  if (!doc) return;
  const seq = ++docLoadSeq;
  currentDocId = docId;
  $('docViewerTitle').textContent = `${doc.ref || doc.title || doc.fileName} — Chargement...`;
  $('docViewerHint').textContent = '';
  $('docViewerContent').innerHTML = '<div class="empty">Chargement du PDF en cours...</div>';
  $('docViewer').classList.remove('hidden');
  goToPage('docs');
  $('docViewer').scrollIntoView({ behavior: 'smooth' });

  try {
    const file = await getSharedDocFile(doc.id, doc.fileName || 'document.pdf');
    if (seq !== docLoadSeq) return;
    if (!file) {
      $('docViewerContent').innerHTML = '<div class="empty">Fichier PDF introuvable sur le serveur.</div>';
      return;
    }
    if (currentPdfUrl) URL.revokeObjectURL(currentPdfUrl);
    currentPdfUrl = URL.createObjectURL(file);
    currentPdfPageUrl = `${currentPdfUrl}#page=${pageNum}&navpanes=0&view=FitH`;
    $('docViewerTitle').textContent = `${doc.ref || doc.title || doc.fileName} — Page ${pageNum}`;

    // Point 22 (2026-12-23) : les lecteurs PDF natifs (iOS Safari, et
    // Brave/Chrome en iframe blob) ignorent le fragment #page=N — le
    // document s'ouvrait toujours à la page 1, alors que la recherche avait
    // trouvé la bonne page. On affiche donc le PDF avec le lecteur PDF.js
    // de l'appli (même moteur que la visionneuse de plannings), qui défile
    // jusqu'à la page demandée. Repli sur l'iframe historique si PDF.js est
    // absent ou si le rendu échoue. Vaut pour tous les écrans (demande
    // explicite de Maxime, iPhone ET PC).
    if (window.pdfjsLib && await renderSharedDocWithPdfJs(file, pageNum, seq)) return;
    if (seq !== docLoadSeq) return;
    $('docViewerHint').textContent = $('docSearch').value.trim() ? `Astuce : Ctrl + F dans le PDF pour surligner « ${$('docSearch').value.trim()} ».` : '';
    $('docViewerContent').innerHTML = `<iframe class="preview-pdf" src="${currentPdfPageUrl}"></iframe>`;
  } catch (err) {
    if (seq !== docLoadSeq) return;
    console.error(err);
    $('docViewerContent').innerHTML = `<div class="empty">Erreur lors du chargement : ${esc(err.message || err)}</div>`;
  }
};

// Point 22 : rendu PDF.js en canvas de la visionneuse de documents —
// les lecteurs natifs ignorant le fragment #page=N, on affiche le PDF
// avec le moteur de l'appli et on défile jusqu'à la page demandée.
// Chaque page est précédée d'un libellé « Page N / M » et son canvas
// porte l'id docPage-N. Retourne true si l'affichage canvas a pris en
// charge le document, false pour laisser l'appelant retomber sur
// l'iframe historique.
// Point 34 (C7) : rendu FENÊTRÉ — l'ossature (libellés + emplacements
// réservés aux hauteurs exactes) est posée pour toutes les pages dès
// l'ouverture, mais seuls les canvas proches de la page visée sont
// rendus tout de suite ; les autres le sont à l'approche du défilement,
// et leur nombre simultané est borné (mémoire canvas de Safari iOS).
// Arrêt propre : closeDocViewer() et toute nouvelle ouverture
// incrémentent docLoadSeq et libèrent le rendu via
// teardownDocViewerRender().
let docViewerPdf = null;
let docViewerObserver = null;
function teardownDocViewerRender() {
  if (docViewerObserver) {
    docViewerObserver.disconnect();
    docViewerObserver = null;
  }
  if (docViewerPdf) {
    const pdf = docViewerPdf;
    docViewerPdf = null;
    pdf.destroy().catch(() => {});
  }
}

async function renderSharedDocWithPdfJs(file, pageNum, seq) {
  teardownDocViewerRender();
  let pdf = null;
  try {
    pdf = await loadPdfDocument(file);
    if (seq !== docLoadSeq) {
      await pdf.destroy().catch(() => {});
      return true;
    }
    docViewerPdf = pdf;
    const totalPages = pdf.numPages;
    const targetPage = Math.min(Math.max(1, Number(pageNum) || 1), totalPages);

    const wrap = document.createElement('div');
    wrap.className = 'plan-canvas-wrap doc-canvas-wrap';
    $('docViewerContent').replaceChildren(wrap);
    $('docViewerHint').textContent = `Page ${targetPage} sur ${totalPages}`;
    let targetLabelEl = null;
    // Défile le conteneur seul (pas la fenêtre) jusqu'au libellé de la page
    // visée, pour que la page s'affiche avec son numéro en haut du cadre.
    const scrollToTargetLabel = () => {
      if (!targetLabelEl) return;
      const wrapRect = wrap.getBoundingClientRect();
      const labelRect = targetLabelEl.getBoundingClientRect();
      wrap.scrollTop += labelRect.top - wrapRect.top - 4;
    };

    const containerWidth = Math.max(320, ($('docViewerContent')?.clientWidth || 800) - 8);
    // Même plafond mémoire que la visionneuse de plannings (§8.3).
    const scaleFactor = Math.min(totalPages > 4 ? 1.5 : 2, Math.max(1.25, (window.devicePixelRatio || 1) * 1.25));

    // Ossature complète d'emblée : pour CHAQUE page, un libellé et un
    // emplacement réservé aux proportions exactes de la page affichée.
    // Le défilement et les ancres « Page N / M » sont donc corrects dès
    // l'ouverture, sans rendre toutes les pages en canvas.
    const slots = new Map();
    // Point 40 (§3.4) : chargement des objets page en parallèle
    // (Promise.all) plutôt qu'en allers-retours séquentiels — sur une
    // DTS de 73 pages, l'ossature n'attend plus 73 await successifs
    // avant le premier affichage. Le dimensionnement reste EXACT page
    // par page ; la variante « ratio de la page 1 appliqué à tous les
    // emplacements » est écartée : moins exacte sur les PDF mixtes
    // portrait/paysage.
    const pageObjs = await Promise.all(Array.from({ length: totalPages }, (_, i) => pdf.getPage(i + 1)));
    if (seq !== docLoadSeq) return true;
    for (let p = 1; p <= totalPages; p++) {
      const page = pageObjs[p - 1];
      const baseViewport = page.getViewport({ scale: 1 });
      const fitScale = (containerWidth / baseViewport.width) * scaleFactor;
      const label = document.createElement('div');
      label.className = 'doc-page-label';
      label.textContent = `Page ${p} / ${totalPages}`;
      const slot = document.createElement('div');
      slot.className = 'doc-page-slot';
      slot.dataset.slotPage = String(p);
      // Point 40 (§2.3) : aspect-ratio plutôt qu'une hauteur figée en
      // pixels — à la rotation de l'iPhone ou au redimensionnement
      // de la fenêtre, la hauteur de l'emplacement suit sa largeur
      // au lieu d'étirer la page.
      slot.style.aspectRatio = `${baseViewport.width} / ${baseViewport.height}`;
      wrap.appendChild(label);
      wrap.appendChild(slot);
      slots.set(p, { page, fitScale, slot, canvas: null });
      if (p === targetPage) targetLabelEl = label;
    }
    if (targetPage > 1) scrollToTargetLabel();

    // Rendu fenêtré : le nombre de canvas vivants est borné — au-delà,
    // les pages les plus éloignées de la dernière page rendue sont
    // dé-rendues (leur emplacement garde sa hauteur, le défilement ne
    // bouge pas).
    const MAX_LIVE_CANVAS = 12;
    const renderedPages = new Set();
    const renderingPages = new Set();
    const unrenderPage = (p) => {
      const s = slots.get(p);
      if (!s || !s.canvas) return;
      s.canvas.width = 0;
      s.canvas.height = 0;
      s.canvas.remove();
      s.canvas = null;
      renderedPages.delete(p);
    };
    const evictFarPages = (around) => {
      while (renderedPages.size > MAX_LIVE_CANVAS) {
        let farthest = null;
        let farDist = -1;
        for (const p of renderedPages) {
          if (Math.abs(p - around) <= 1) continue;
          const d = Math.abs(p - around);
          if (d > farDist) { farDist = d; farthest = p; }
        }
        if (farthest == null) break;
        unrenderPage(farthest);
      }
    };
    const renderPage = async (p) => {
      const s = slots.get(p);
      if (!s || s.canvas || renderingPages.has(p) || seq !== docLoadSeq) return;
      renderingPages.add(p);
      try {
        const viewport = s.page.getViewport({ scale: s.fitScale });
        const canvas = document.createElement('canvas');
        canvas.className = 'plan-page-canvas';
        canvas.id = `docPage-${p}`;
        canvas.dataset.page = String(p);
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        await s.page.render({ canvasContext: ctx, viewport, intent: 'display' }).promise;
        if (seq !== docLoadSeq) {
          canvas.width = 0;
          canvas.height = 0;
          return;
        }
        s.slot.replaceChildren(canvas);
        s.canvas = canvas;
        renderedPages.add(p);
        evictFarPages(p);
      } catch (err) {
        console.warn(`Rendu de la page ${p} du document impossible :`, err);
      } finally {
        renderingPages.delete(p);
      }
    };

    if ('IntersectionObserver' in window) {
      docViewerObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const p = Number(entry.target.dataset.slotPage || 0);
          if (p) renderPage(p);
        }
      }, { root: wrap, rootMargin: '900px 0px', threshold: 0 });
      for (const s of slots.values()) docViewerObserver.observe(s.slot);
    }

    // Fenêtre initiale : la page visée d'abord (elle s'affiche en haut
    // du cadre), puis ses voisines immédiates en tâche de fond.
    await renderPage(targetPage);
    if (seq !== docLoadSeq) return true;
    if (targetPage > 1) scrollToTargetLabel();
    for (const p of [targetPage - 2, targetPage - 1, targetPage + 1, targetPage + 2, targetPage + 3]) {
      if (p >= 1 && p <= totalPages) renderPage(p);
    }
    return true;
  } catch (err) {
    console.error(err);
    teardownDocViewerRender();
    return false;
  }
}

window.downloadSharedDoc = async (docId) => {
  const doc = sharedDocs.find((x) => x.id === docId);
  if (!doc) return;
  try {
    const file = await getSharedDocFile(doc.id, doc.fileName || 'document.pdf');
    if (!file) {
      alert('Fichier PDF introuvable.');
      return;
    }
    downloadBlob(doc.fileName || `${doc.ref || 'document'}.pdf`, file);
  } catch (err) {
    console.error(err);
    alert(`Erreur lors du téléchargement : ${err.message || err}`);
  }
};

function closeLocalFileModal() {
  localModalSeq++;
  currentLocalModalId = null;
  if ($('localFileModal')) $('localFileModal').classList.add('hidden');
  if ($('localFileModalContent')) $('localFileModalContent').innerHTML = '';
  if (currentLocalModalUrl) {
    URL.revokeObjectURL(currentLocalModalUrl);
    currentLocalModalUrl = null;
  }
  currentLocalModalPageUrl = null;
}

on('closeLocalModalBtn', 'click', closeLocalFileModal);
on('openLocalModalTabBtn', 'click', () => {
  if (currentLocalModalPageUrl) window.open(currentLocalModalPageUrl, '_blank');
});
on('localFileModal', 'click', (e) => {
  if (e.target === $('localFileModal')) closeLocalFileModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('localFileModal') && !$('localFileModal').classList.contains('hidden')) {
    closeLocalFileModal();
  }
});

window.openPdfAtPage = async (docId, pageNum = 1) => {
  const doc = items.find((x) => x.id === docId);
  const seq = ++localModalSeq;
  const file = await getPrivateFile(docId).catch(() => null);
  if (seq !== localModalSeq) return;
  if (!file) { alert('Fichier introuvable (ni sur cet appareil, ni dans le cloud). Ré-importe-le une fois pour activer l’ouverture directe.'); return; }
  currentLocalModalId = docId;
  if (currentLocalModalUrl) URL.revokeObjectURL(currentLocalModalUrl);
  currentLocalModalUrl = URL.createObjectURL(file);
  currentLocalModalPageUrl = file.type === 'application/pdf'
    ? `${currentLocalModalUrl}#page=${pageNum}&navpanes=0&view=FitH`
    : currentLocalModalUrl;
  const title = doc ? (doc.ref || doc.title || doc.fileName || doc.name) : 'Document';
  $('localFileModalTitle').textContent = `${title}${file.type === 'application/pdf' ? ' — Page ' + pageNum : ''}`;
  $('localFileModalContent').innerHTML = file.type.startsWith('image/')
    ? `<img src="${currentLocalModalUrl}" alt="${esc(title)}">`
    : `<iframe class="preview-pdf" src="${currentLocalModalPageUrl}"></iframe>`;
  $('localFileModal').classList.remove('hidden');
};

window.exportLocalFile = async (docId) => {
  const doc = items.find((x) => x.id === docId);
  const file = await getPrivateFile(docId).catch(() => null);
  if (!file) { alert('Fichier introuvable (ni sur cet appareil, ni dans le cloud).'); return; }
  downloadBlob(file.name || doc?.fileName || 'document', file);
};

function closeDocViewer() {
  docLoadSeq++;
  teardownDocViewerRender();
  currentDocId = null;
  if ($('docViewer')) $('docViewer').classList.add('hidden');
  if ($('docViewerContent')) $('docViewerContent').innerHTML = '';
  if (currentPdfUrl) { URL.revokeObjectURL(currentPdfUrl); currentPdfUrl = null; }
  currentPdfPageUrl = null;
}
on('closeDocViewerBtn', 'click', closeDocViewer);
on('openPdfTabBtn', 'click', () => { if (currentPdfPageUrl) window.open(currentPdfPageUrl, '_blank'); });

// Point 30 : un extrait qui contient des lignes de sommaire (titre +
// pointillés + numéro de page imprimé) est reformaté en entrées propres :
// le titre à gauche, le numéro toujours en fin de ligne, aligné à droite
// dans une colonne commune à toutes les entrées de l'extrait. Les suites
// de pointillés brutes disparaissent (remplacées par le filet pointillé
// souple des règles .toc-*), ce qui supprime à la racine les débordements
// du point 28 sur ce type d'extrait. Renvoie null si l'extrait ne contient
// aucune ligne de sommaire reconnue (affichage habituel inchangé).
function renderSommaireExcerpt(rawText, terms) {
  const leaderRe = /(?:\.\s*){3,}\s*(\d{1,3})\b/g;
  const cleanFragment = (s) => s.replace(/\s+/g, ' ').trim()
    .replace(/^\[Page \d+\]\s*/, '')
    .replace(/^\d{1,3}\s+(?=\d+(?:\.\d+)*\.?\s)/, '');
  const entries = [];
  let last = 0, m;
  while ((m = leaderRe.exec(rawText)) !== null) {
    entries.push({ title: cleanFragment(rawText.slice(last, m.index)), page: m[1] });
    last = m.index + m[0].length;
  }
  const rows = entries.filter((e) => e.title).map((e) => `
    <span class="toc-row"><span class="toc-title">${highlightExcerpt(e.title, terms)}</span><span class="toc-dots" aria-hidden="true"></span><span class="toc-page">${esc(e.page)}</span></span>`);
  if (!rows.length) return null;
  // Queue éventuelle : début de l'entrée suivante, coupée avant ses
  // pointillés — affichée telle quelle, sans la suite de points.
  const tail = cleanFragment(rawText.slice(last).replace(/(?:\.\s*){3,}[\s\S]*$/, ''));
  // Point 33 : une queue qui est le DÉBUT d'une autre entrée de sommaire
  // (n° de section ou « ANNEXE ») sans son numéro n'est plus affichée —
  // chaque entrée affichée doit se terminer par sa page (quand ses
  // pointillés commencent dans la fenêtre, searchDocs prolonge l'extrait
  // jusqu'à son numéro : voir completeSommaireEntryEnd).
  const tailIsEntryStart = /^\s*(\d+(\.\d+)*\.?\s+|annexe\b)/i.test(tail);
  if (tail && /[a-zà-ÿ]/i.test(tail) && !tailIsEntryStart) rows.push(`<span class="toc-tail">${highlightExcerpt(tail, terms)}</span>`);
  return rows.join('');
}
// Point 33 : la fenêtre d'extrait (±80/+220 autour du match) peut couper
// une entrée de sommaire en plein pointillés — l'entrée affichée perdait
// alors son numéro (capture de Maxime : « 7.6.1. Pose des détecteurs »
// sans numéro, alors que le texte porte « ......12 » juste au-delà de la
// fenêtre). Si l'extrait contient au moins une entrée complète et qu'une
// entrée suivante y est commencée (pointillés entamés dans la fenêtre),
// on prolonge la fenêtre jusqu'à la fin du numéro de cette entrée ; si
// seul son titre est visible mais que ses pointillés + numéro se
// terminent près (≤ 160 caractères), on la complète aussi — une seule
// fois, pour ne pas dérouler tout le sommaire. L'attribution des
// numéros a été revérifiée sur le texte réel de la DTS 15 : le numéro
// suit toujours les pointillés de SON entrée (37 entrées, suite
// croissante).
function completeSommaireEntryEnd(text, start, end) {
  const leaderRe = /(?:\.\s*){3,}\s*\d{1,3}\b/g;
  const probe = text.slice(start, Math.min(text.length, end + 400));
  let m, anyLeader = false, lastStarted = null;
  while ((m = leaderRe.exec(probe)) !== null) {
    anyLeader = true;
    if (start + m.index >= end) break;
    lastStarted = m;
  }
  if (!anyLeader || !lastStarted) return end;
  let newEnd = Math.max(end, start + lastStarted.index + lastStarted[0].length);
  if (newEnd === end) {
    const tail = text.slice(end, Math.min(text.length, end + 160));
    const tm = tail.match(/^\s*\S[^]{0,140}?(?:\.\s*){3,}\s*\d{1,3}\b/);
    if (tm && /[a-zà-ÿ]/i.test(tm[0])) newEnd = end + tm[0].length;
  }
  return newEnd;
}
function getPageNumber(text, idx) {
  const m = (text || '').slice(0, Math.max(0, idx)).match(/\[Page (\d+)\]/g);
  return m ? Number(m[m.length - 1].match(/\d+/)[0]) : 1;
}

function findBestMatch(doc, q, terms) {
  const text = doc.text || '', norm = normalizeText(text);
  const exact = norm.indexOf(q);
  if (exact !== -1) return { score: 3, index: exact, page: getPageNumber(text, exact), inText: true };

  const anchor = terms.find((t) => /\d/.test(t)) || terms.slice().sort((a, b) => b.length - a.length)[0];
  let pos = 0;
  while (anchor && (pos = norm.indexOf(anchor, pos)) !== -1) {
    const win = norm.slice(Math.max(0, pos - 150), pos + anchor.length + 150);
    if (terms.every((t) => win.includes(t))) return { score: 2, index: pos, page: getPageNumber(text, pos), inText: true };
    pos += anchor.length;
  }

  const meta = normalizeText([doc.type, doc.ref, doc.title, doc.keys, doc.fileName].join(' '));
  if (terms.every((t) => meta.includes(t))) return { score: 1, index: 0, page: 1, inText: false };
  return null;
}

// Point 27 : second passage du même document, sur une page DIFFÉRENTE du match
// principal — pour qu'une recherche propose le sommaire ET le passage direct
// dans le corps du texte (avant, seul le meilleur match était affiché).
// Point 29 : cette deuxième proposition doit viser le DÉBUT DU CHAPITRE, pas
// une simple mention au passage. Le sommaire donne la cible : sa ligne se
// termine par des pointillés suivis du numéro de page IMPRIMÉ du chapitre.
// Point 33 (retour réel de Maxime sur la DTS 15, texte intégral relu dans sa
// sauvegarde du 2026-12-21) : le point 29 échouait encore — la 2e proposition
// tombait sur le sommaire des ANNEXES (page 4). Trois causes, trois correctifs :
//  1. une page ENTIÈRE peut être un sommaire (principal ou annexes) : on
//     repère les pages « sommaire » à leur densité d'entrées (pointillés +
//     numéro) et on exclut TOUTES leurs occurrences comme candidates
//     chapitre. Sur la DTS 15 réelle, seules les pages 3 et 4 portent de
//     telles entrées (37 et 16) ; toutes les pages de corps en ont 0.
//  2. la fenêtre de détection « ligne de sommaire » (60 caractères) était
//     plus courte que les pointillés réels (~90 caractères) : portée à 300.
//  3. le test « titre = début de page » échouait sur les vraies pages, qui
//     commencent par un en-tête courant (« … Page 12 Retour Sommaire »)
//     avant l'intitulé. Le vrai repère du chapitre : le numéro de section
//     de l'entrée du sommaire (« 7.6. ») repris juste avant l'intitulé
//     dans le corps (« … Retour Sommaire 7.6. Pédales électroniques
//     7.6.1. … »). Priorités : (1) occurrence précédée du même numéro de
//     section, hors sommaires et hors segments « annexe » ; (2) occurrence
//     dans la fenêtre imprimé..imprimé+6 ; (3) repli point 27 (première
//     autre occurrence) — toujours hors pages sommaire ; (4) le reste.
function findAdditionalMatch(doc, q, terms, first) {
  if (!first || !first.inText) return null;
  const text = doc.text || '', norm = normalizeText(text);

  // Segments de page ([Page N] …) et pages « sommaire » (≥ 3 entrées
  // pointillés + numéro sur la page).
  const pageSegs = [];
  {
    const marks = [...text.matchAll(/\[Page (\d+)\]/g)];
    for (let i = 0; i < marks.length; i++) {
      pageSegs.push({
        page: Number(marks[i][1]),
        start: marks[i].index,
        end: i + 1 < marks.length ? marks[i + 1].index : text.length
      });
    }
    if (!pageSegs.length) pageSegs.push({ page: 1, start: 0, end: text.length });
  }
  const segOf = (idx) => pageSegs.find((s) => idx >= s.start && idx < s.end) || pageSegs[pageSegs.length - 1];
  const sommairePages = new Set(pageSegs
    .filter((s) => (norm.slice(s.start, s.end).match(/(?:\.\s*){3,}\s*\d{1,3}\b/g) || []).length >= 3)
    .map((s) => s.page));

  // Cible lue dans l'entrée de sommaire du match principal : numéro de
  // page imprimé (pointillés + numéro juste après l'occurrence) et numéro
  // de section (« 7.6. » juste avant l'occurrence dans son entrée).
  let printed = null, section = null;
  {
    const rest = norm.slice(first.index + q.length, first.index + q.length + 300);
    const m = rest.match(/^\s*(?:\.\s*){3,}\s*(\d{1,3})\b/);
    if (m) printed = Number(m[1]);
    const seg = segOf(first.index);
    const before = norm.slice(Math.max(seg.start, first.index - 40), first.index);
    const sm = before.match(/(\d+(?:\.\d+)*)\.?\s*$/);
    if (sm) section = sm[1];
  }

  // L'occurrence est-elle suivie de pointillés + numéro (ligne de
  // sommaire) ? Fenêtre large : les pointillés réels font ~90 caractères.
  const isSommaireSpot = (idx) => {
    const rest = norm.slice(idx + q.length, idx + q.length + 300);
    return /^\s*(?:\.\s*){3,}\s*\d{1,3}\b/.test(rest);
  };
  // L'occurrence est-elle l'intitulé du chapitre : juste précédée du
  // numéro de section de l'entrée du sommaire ?
  const isSectionHeading = (c) => {
    if (!section) return false;
    const seg = segOf(c.start);
    const before = norm.slice(Math.max(seg.start, c.start - 48), c.start);
    const m = before.match(/(\d+(?:\.\d+)*)\.?\s*$/);
    return !!m && m[1] === section;
  };
  // L'occurrence appartient-elle à un intitulé d'annexe (« Annexe 10 … »
  // juste avant elle sur sa page) ?
  const isAnnexeSpot = (c) => {
    const seg = segOf(c.start);
    return /annexe/.test(norm.slice(Math.max(seg.start, c.start - 200), c.start));
  };

  // Toutes les occurrences pertinentes situées sur une autre page.
  const cands = [];
  let pos = 0;
  while ((pos = norm.indexOf(q, pos)) !== -1) {
    const page = getPageNumber(text, pos);
    if (page !== first.page) cands.push({ score: 3, index: pos, start: pos, page });
    pos += Math.max(1, q.length);
  }
  const anchor = terms.find((t) => /\d/.test(t)) || terms.slice().sort((a, b) => b.length - a.length)[0];
  pos = 0;
  while (anchor && (pos = norm.indexOf(anchor, pos)) !== -1) {
    const winStart = Math.max(0, pos - 150), winEnd = pos + anchor.length + 150;
    const win = norm.slice(winStart, winEnd);
    if (terms.every((t) => win.includes(t))) {
      const page = getPageNumber(text, pos);
      if (page !== first.page && !cands.some((c) => c.index === pos)) {
        // Début estimé de l'expression dans la fenêtre : premier terme venu.
        let start = pos;
        for (const t of terms) {
          const ti = norm.indexOf(t, winStart);
          if (ti !== -1 && ti < winEnd && ti < start) start = ti;
        }
        cands.push({ score: 2, index: pos, start, page });
      }
    }
    pos += anchor.length;
  }

  const usable = cands.filter((c) => !sommairePages.has(c.page) && !isSommaireSpot(c.start));
  const inWindow = (c) => printed === null || (c.page >= printed && c.page <= printed + 6);
  const tiers = [
    usable.filter((c) => isSectionHeading(c) && !isAnnexeSpot(c)),
    usable.filter((c) => !isAnnexeSpot(c) && inWindow(c)),
    usable.filter((c) => !isAnnexeSpot(c)),
    usable
  ];
  for (let t = 0; t < tiers.length; t++) {
    const pool = tiers[t];
    if (!pool.length) continue;
    if (t === 0) {
      pool.sort((a, b) => (Number(inWindow(b)) - Number(inWindow(a))) || (a.page - b.page) || (b.score - a.score) || (a.index - b.index));
    } else {
      pool.sort((a, b) => (b.score - a.score) || (a.index - b.index));
    }
    const c = pool[0];
    // Point 36 : le palier 0 est l'intitulé du chapitre — searchDocs le
    // présente comme un titre (voir renderChapterHeadingExcerpt).
    return { score: c.score, index: c.index, page: c.page, inText: true, ...(t === 0 ? { heading: true, section, phraseStart: c.start } : {}) };
  }
  return null;
}

function docSortKey(doc) {
  const raw = `${doc.ref || ''} ${doc.title || ''}`.trim();
  const m = raw.match(/\b(?:DTS|ISF)\s*[-–—:/]?\s*(16\s*[ab]|18|15|14|13|11|10|[13456789t]|\d+[a-z]?)\b/i);
  if (!m) {
    return { group: 2, num: 9999, suffix: normalizeText(raw) };
  }
  const token = m[1].replace(/\s+/g, '').toUpperCase();
  if (token === 'T') {
    return { group: 1, num: 0, suffix: '' };
  }
  const parts = token.match(/^(\d+)([A-Z]*)$/);
  return {
    group: 0,
    num: parts ? Number(parts[1]) : 9999,
    suffix: parts ? parts[2] : token
  };
}

function compareDocsNatural(a, b) {
  const ka = docSortKey(a);
  const kb = docSortKey(b);
  if (ka.group !== kb.group) return ka.group - kb.group;
  if (ka.num !== kb.num) return ka.num - kb.num;
  if (ka.suffix !== kb.suffix) return ka.suffix.localeCompare(kb.suffix, 'fr');
  return String(a.ref || a.title || '').localeCompare(String(b.ref || b.title || ''), 'fr', { numeric: true });
}

function renderDocs() {
  const admin = isAdmin();
  $('docCountBadge').textContent = sharedDocs.length;
  const sortedDocs = [...sharedDocs].sort(compareDocsNatural);
  $('docList').innerHTML = sortedDocs.length
    ? sortedDocs.map((x) => {
        const refClean = String(x.ref || '').trim();
        const prefix = (!x.type || new RegExp(`^${x.type}\\b`, 'i').test(refClean))
          ? refClean
          : `${x.type} · ${refClean}`;
        return `
        <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <b>${esc(prefix)}</b> — ${esc(x.title)}
            ${x.keys ? `<br><small class="muted">${esc(x.keys)}</small>` : ''}
            ${x.publishedBy ? `<br><small class="muted">Publié par ${esc(x.publishedBy)}</small>` : ''}
          </div>
          <div class="actions">
            ${x.hasPdf || x.fileName ? `<button type="button" class="primary" onclick="openSharedDocAtPage(${jsArg(x.id)}, 1)">Ouvrir le PDF</button>` : ''}
            ${x.hasPdf || x.fileName ? `<button type="button" onclick="downloadSharedDoc(${jsArg(x.id)})">Télécharger</button>` : ''}
            ${admin ? `<button type="button" class="danger" onclick="deleteSharedDocEntry(${jsArg(x.id)})">Supprimer</button>` : ''}
          </div>
        </div>`;
      }).join('')
    : '<div class="empty">Aucun document publié dans la bible technique pour le moment.</div>';
  searchDocs();
}

// Point 36 : les extraits doivent refléter le contenu réel de la page.
// (a) Glyphes parasites d'extraction PDF (zone privée des polices symbole,
// formes géométriques, dingbats) : deux glyphes fréquents et porteurs de
// sens sont convertis (F0B1 → ±, F0B7 → •), les autres sont supprimés.
function cleanPdfGlyphs(s) {
  return String(s ?? '')
    .replace(/\uf0b1/g, '±')
    .replace(/\uf0b7/g, '•')
    .replace(/[\ue000-\uf8ff\u2500-\u25ff\u2600-\u27bf]/g, '');
}

// (b) En-tête/pied courant qui précède le passage en tête d'extrait :
// motifs génériques observés sur les DTS réelles (société, référence du
// document, version datée, page imprimée du pied, « Retour Sommaire »,
// ligne de classification).
const EXCERPT_BOILERPLATE_RES = [
  /SNCF\s+Réseau\s+SA/gi,
  /\b[A-Z]{2}\d{4,}\s*-\s*/g,
  /Version\s+\d+\s+du\s+\d{2}[-/]\d{2}[-/]\d{4}/gi,
  /\bPage\s+(?:\d+|[ivx]+)\b/gi,
  /Retour\s+Sommaire/gi,
  /Référentiel\s+Ingénierie/gi,
  /Document\s+opérationnel\s+Interne/gi
];

// Nettoie la tête d'un extrait ordinaire (tout ce qui précède le passage,
// à l'offset matchOffset dans rawExcerpt) : retire le boilerplate
// d'en-tête/pied et le marqueur [Page N] en toute tête (la carte affiche
// déjà la page), puis garantit un début à une frontière de mot — si la
// fenêtre a coupé le texte au milieu d'un mot (caractère précédent dans
// le texte complet), le premier mot tronqué est abandonné. Les glyphes
// sont nettoyés par l'appelant après coup (cleanPdfGlyphs), pour ne pas
// décaler l'offset du passage.
function cleanExcerptHead(rawExcerpt, matchOffset, fullText, absStart) {
  let head = rawExcerpt.slice(0, matchOffset);
  const tail = rawExcerpt.slice(matchOffset);
  head = head.replace(/^\s*\[Page \d+\]\s*/, ' ');
  // Point 40 (§2.2c) : le mot tronqué se juge et se coupe AVANT le
  // retrait du boilerplate, sur la tête BRUTE. Après nettoyage, le
  // premier mot restant pouvait être complet (ex. « 7.6. », juste
  // après un en-tête supprimé) et se faisait effacer à tort, parce
  // que le caractère précédent — lu dans le texte brut — appartenait
  // au mot d'avant l'en-tête.
  const headLead = head.replace(/^\s+/, '');
  const truncated = absStart > 0 && /[\p{L}\p{N}]/u.test(fullText.charAt(absStart - 1)) && /^[\p{L}\p{N}]/u.test(headLead);
  if (truncated) head = headLead.replace(/^\S+\s*/, ' ');
  for (const re of EXCERPT_BOILERPLATE_RES) head = head.replace(re, ' ');
  head = head.replace(/\s+/g, ' ');
  return (head + tail).replace(/^\s+/, '');
}

// Point 36 : quand le passage est l'intitulé du chapitre (match « heading »
// de findAdditionalMatch, points 29/33), la carte le présente comme un
// titre — numéro de section + intitulé, en exergue sobre — suivi des
// premières lignes propres du texte du chapitre, comme la page se lit
// réellement (aucun en-tête courant, aucun glyphe parasite).
function renderChapterHeadingExcerpt(doc, match, q, terms) {
  const text = doc.text || '';
  const pIdx = match.phraseStart ?? match.index;
  const before = text.slice(Math.max(0, pIdx - 14), pIdx);
  const sm = before.match(/(\d+(?:\.\d+)*)\.?\s*$/);
  const titleStart = sm ? pIdx - sm[0].length : pIdx;
  const pm = text.slice(pIdx, pIdx + q.length + 12).match(new RegExp('^' + accentInsensitivePattern(q), 'i'));
  // Point 40 (§2.2b) : la fin de l'intitulé n'est plus la fin de la
  // REQUÊTE — un seul mot cherché (« pédales ») tronquait le titre
  // (« 7.6. Pédales »), et un match score 2 (pm null) pouvait couper
  // en plein mot. On part de la fin du match, on la prolonge jusqu'à
  // la fin du mot en cours, puis mot à mot jusqu'à une frontière
  // propre : ponctuation forte, début de la sous-section suivante
  // (« 7.6.1. »…), marqueur de page, ou plafond de longueur.
  let titleEnd;
  if (pm) {
    titleEnd = pIdx + pm[0].length;
  } else {
    // Match score 2 : la phrase exacte n'est pas à pIdx — on ancre
    // la fin sur le terme effectivement présent à pIdx (le plus
    // long), plutôt que sur la longueur de la requête, qui découpait
    // le texte à une position arbitraire, possiblement en plein mot.
    let anchorLen = 0;
    for (const t of terms) {
      const tm = text.slice(pIdx, pIdx + t.length + 12).match(new RegExp('^' + accentInsensitivePattern(t), 'i'));
      if (tm) anchorLen = Math.max(anchorLen, tm[0].length);
    }
    titleEnd = pIdx + (anchorLen || q.length);
  }
  const wordTail = text.slice(titleEnd, titleEnd + 40).match(/^[\p{L}\p{N}'’-]+/u);
  if (wordTail) titleEnd += wordTail[0].length;
  if (/[.!?…]/.test(text.charAt(titleEnd))) {
    titleEnd += 1;
  } else {
    const tokenRe = /\s+(\S+)/g;
    tokenRe.lastIndex = titleEnd;
    let m;
    let guard = 0;
    while ((m = tokenRe.exec(text)) && guard++ < 12) {
      const tok = m[1];
      if (tok === '[Page') break;
      // Point 41 (audit Gemini v4 §2) : ne s'arrêter que sur un vrai
      // numéro de section (7.6.1, 7.6.1., 8.) — plus sur un nombre isolé
      // (« Balise 27 MHz » ne doit pas couper le titre avant 27).
      if (/^\d+(?:\.\d+)+\.?$|^\d+\.$/.test(tok)) break;
      titleEnd = tokenRe.lastIndex;
      if (/[.!?…:;]$/.test(tok)) break;
      if (titleEnd - titleStart > 90) break;
    }
  }
  const title = cleanPdfGlyphs(text.slice(titleStart, titleEnd)).replace(/\s+/g, ' ').trim();
  const body = cleanPdfGlyphs(text.slice(titleEnd, titleEnd + 300)).split('[Page ')[0].replace(/\s+/g, ' ').trim();
  return `<div style="margin:8px 0 0;font-size:14px;"><strong style="color:var(--peach);">[Page ${match.page}]</strong>`
    + `<div class="doc-hit-title">${highlightExcerpt(title, terms)}</div>`
    + (body ? `<p style="margin:4px 0 0;">${highlightExcerpt(body, terms)}…</p>` : '')
    + `</div>`;
}

function searchDocs() {
  const q = normalizeText($('docSearch').value).trim();
  if (!q) { $('docResults').innerHTML = '<p class="muted" style="margin:0;">Tape un mot-clé pour rechercher dans les DTS/ISF publiés.</p>'; return; }
  const terms = q.split(/\s+/);

  // Point 27 : jusqu'à 2 passages par document, sur des pages distinctes —
  // le match principal d'abord (souvent le sommaire), puis le passage direct.
  const ranked = sharedDocs
    .map((doc) => {
      const match = findBestMatch(doc, q, terms);
      if (!match) return null;
      const matches = [match];
      const extra = findAdditionalMatch(doc, q, terms, match);
      if (extra) matches.push(extra);
      return { doc, match, matches };
    })
    .filter((r) => r)
    .sort((a, b) => b.match.score - a.match.score);

  $('docResults').innerHTML = ranked.length
    ? ranked.map(({ doc, matches }) => matches.map((match) => {
        let excerptHtml = '';
        if (match.inText && doc.text && match.heading) {
          // Point 36 : intitulé de chapitre — présenté comme un titre,
          // suivi du début du texte du chapitre (fonction dédiée).
          excerptHtml = renderChapterHeadingExcerpt(doc, match, q, terms);
        } else if (match.inText && doc.text) {
          const start = Math.max(0, match.index - 80);
          let end = Math.min(doc.text.length, match.index + 220);
          // Point 33 : compléter l'entrée de sommaire coupée par la fenêtre.
          end = completeSommaireEntryEnd(doc.text, start, end);
          const rawExcerpt = doc.text.slice(start, end);
          const tocHtml = renderSommaireExcerpt(cleanPdfGlyphs(rawExcerpt), terms);
          excerptHtml = tocHtml
            ? `<div style="margin:8px 0 0;font-size:14px;"><strong style="color:var(--peach);">[Page ${match.page}]</strong>${tocHtml}</div>`
            : `<p style="margin:8px 0 0;font-size:14px;"><strong style="color:var(--peach);">[Page ${match.page}]</strong> …${highlightExcerpt(cleanPdfGlyphs(cleanExcerptHead(rawExcerpt, match.index - start, doc.text, start)), terms)}…</p>`;
        } else if (doc.keys) {
          excerptHtml = `<p class="muted" style="margin:6px 0 0;font-size:13.5px;">Mots-clés : ${esc(doc.keys)}</p>`;
        }
        return `
          <div class="result">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <b>${esc(doc.type)} · ${esc(doc.ref)} — ${esc(doc.title)}</b>
              ${doc.hasPdf || doc.fileName ? `<button type="button" class="primary" onclick="openSharedDocAtPage(${jsArg(doc.id)}, ${match.page})">Ouvrir page ${match.page} ↗</button>` : ''}
            </div>
            ${excerptHtml}
          </div>`;
      }).join('')).join('')
    : '<div class="empty">Aucun passage précis trouvé.</div>';
}

on('docSearch', 'input', searchDocs);

/* =========================================
   ADMINISTRATIF : CONGÉS FS SIGNALING (SVG A4 EXACT), SIGNATURE (DESSIN + PHOTO) & DOCS
   ========================================= */
const sigCanvas = $('leaveSignature');
const sigCtx = sigCanvas ? sigCanvas.getContext('2d') : null;
if (sigCtx) {
  sigCtx.strokeStyle = '#172334';
  sigCtx.fillStyle = '#172334';
  sigCtx.lineWidth = 4;
  sigCtx.lineCap = 'round';
  sigCtx.lineJoin = 'round';
}

const sigPt = (e) => {
  const r = sigCanvas.getBoundingClientRect();
  return [(e.clientX - r.left) * sigCanvas.width / r.width, (e.clientY - r.top) * sigCanvas.height / r.height];
};

function invalidateLeave() {
  if ($('leavePreview')) $('leavePreview').replaceChildren();
  leaveMailText = '';
}

function renderUploadedSignatureUI() {
  const safeSig = isValidSigDataUrl(uploadedSigDataUrl) ? uploadedSigDataUrl : '';
  const hasUpload = Boolean(safeSig);
  const usingUpload = sigSource === 'upload' && hasUpload;
  const usingDraw = sigSource === 'draw' && sigInk;

  // Point 34 (D13) : la classe active-sig n'a aucune règle CSS — la
  // bascule est retirée (l'état visible passe par les badges ci-dessous).
  if ($('sigDrawBadge')) $('sigDrawBadge').classList.toggle('hidden', !usingDraw);
  if ($('useUploadedSigBtn')) $('useUploadedSigBtn').classList.toggle('hidden', !hasUpload || usingUpload);
  if ($('removeUploadedSigBtn')) $('removeUploadedSigBtn').classList.toggle('hidden', !hasUpload);

  const prev = $('sigUploadPreview');
  if (prev) {
    prev.innerHTML = hasUpload
      ? `<img src="${safeSig}" alt="Signature importée">`
      : '<span>Aucune signature importée</span>';
  }
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Impossible de lire l'image."));
    };
    img.src = url;
  });
}

async function processUploadedSignatureFile(file) {
  const img = await loadImageFromFile(file);
  const maxDim = 900;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // Estime la luminosité du fond papier à partir des bordures (robuste aux ombres / photos)
  const borderLums = [];
  const stepX = Math.max(1, Math.floor(w / 60));
  const stepY = Math.max(1, Math.floor(h / 60));
  for (let x = 0; x < w; x += stepX) {
    for (const y of [0, Math.min(h - 1, 2), Math.max(0, h - 3), h - 1]) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] > 20) {
        borderLums.push(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      }
    }
  }
  for (let y = 0; y < h; y += stepY) {
    for (const x of [0, Math.min(w - 1, 2), Math.max(0, w - 3), w - 1]) {
      const idx = (y * w + x) * 4;
      if (data[idx + 3] > 20) {
        borderLums.push(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
      }
    }
  }
  borderLums.sort((a, b) => a - b);
  const bgLum = borderLums.length ? borderLums[Math.floor(borderLums.length * 0.5)] : 240;
  const whiteCut = Math.max(115, bgLum - 22);
  const inkCut = Math.max(40, whiteCut - 75);

  let minX = w, minY = h, maxX = -1, maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a < 15) {
        data[idx + 3] = 0;
        continue;
      }
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      if (lum >= whiteCut) {
        data[idx + 3] = 0;
      } else {
        const strength = lum <= inkCut ? 1 : (whiteCut - lum) / Math.max(1, whiteCut - inkCut);
        const newAlpha = Math.round(Math.min(255, Math.max(0, strength * a)));
        data[idx] = 23;
        data[idx + 1] = 35;
        data[idx + 2] = 52;
        data[idx + 3] = newAlpha;
        if (newAlpha > 35) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);

  if (maxX < minX || maxY < minY) {
    throw new Error("Aucun trait de signature détecté. Prends une photo bien contrastée sur feuille blanche.");
  }

  const cropX = minX;
  const cropY = minY;
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  // Cadre au même ratio que le canvas de dessin (900x240) avec marges naturelles
  const outW = 640;
  const outH = 171;
  const scaleFill = 0.55; // Ajuste entre 0.45 (plus petit) et 0.65 (plus grand)
  const fit = Math.min((outW * scaleFill) / cropW, (outH * scaleFill) / cropH);
  const drawW = Math.max(1, Math.round(cropW * fit));
  const drawH = Math.max(1, Math.round(cropH * fit));
  const drawX = Math.round((outW - drawW) / 2);
  const drawY = Math.round((outH - drawH) / 2);

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const outCtx = out.getContext('2d');
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';
  outCtx.drawImage(work, cropX, cropY, cropW, cropH, drawX, drawY, drawW, drawH);

  return out.toDataURL('image/png');
}

if (sigCanvas && sigCtx) {
  sigCanvas.addEventListener('pointerdown', (e) => {
    if (sigDown) return;
    e.preventDefault();
    sigCanvas.setPointerCapture(e.pointerId);
    sigDown = true;
    sigInk = true;
    sigSource = 'draw';
    renderUploadedSignatureUI();
    invalidateLeave();
    const [x, y] = sigPt(e);
    sigCtx.beginPath();
    sigCtx.arc(x, y, 2, 0, Math.PI * 2);
    sigCtx.fill();
    sigCtx.beginPath();
    sigCtx.moveTo(x, y);
  });
  sigCanvas.addEventListener('pointermove', (e) => {
    if (!sigDown) return;
    sigCtx.lineTo(...sigPt(e));
    sigCtx.stroke();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => sigCanvas.addEventListener(ev, () => { sigDown = false; }));
}

on('clearLeaveSignature', 'click', () => {
  if (sigCanvas && sigCtx) sigCtx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
  sigInk = false;
  if (uploadedSigDataUrl) sigSource = 'upload';
  renderUploadedSignatureUI();
  invalidateLeave();
});

on('leaveSigUpload', 'change', async (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const statusEl = $('sigUploadStatus');
  if (statusEl) {
    statusEl.style.color = 'var(--muted)';
    statusEl.textContent = 'Nettoyage du fond papier et enregistrement...';
  }
  try {
    if (!/^image\/(png|jpeg)$/i.test(f.type) && !/\.(png|jpe?g)$/i.test(f.name)) {
      throw new Error('Format non supporté : utilise un fichier PNG ou JPG.');
    }
    const dataUrl = await processUploadedSignatureFile(f);
    uploadedSigDataUrl = dataUrl;
    sigSource = 'upload';
    settings = { ...settings, savedSignatureDataUrl: dataUrl };
    await saveSettingsToStorage(settings);
    renderUploadedSignatureUI();
    invalidateLeave();
    if (statusEl) {
      statusEl.style.color = 'var(--peach)';
      statusEl.textContent = '✓ Signature nettoyée et mémorisée sur ton compte.';
    }
  } catch (err) {
    console.error(err);
    if (statusEl) {
      statusEl.style.color = 'var(--danger-txt)';
      statusEl.textContent = err.message || "Erreur lors de l'import de la signature.";
    }
  } finally {
    e.target.value = '';
  }
});

on('useUploadedSigBtn', 'click', () => {
  if (!uploadedSigDataUrl) return;
  sigSource = 'upload';
  renderUploadedSignatureUI();
  invalidateLeave();
});

on('removeUploadedSigBtn', 'click', async () => {
  if (!uploadedSigDataUrl || !confirm('Supprimer ta signature importée ?')) return;
  const statusEl = $('sigUploadStatus');
  try {
    uploadedSigDataUrl = '';
    if (sigSource === 'upload') sigSource = 'draw';
    settings = { ...settings, savedSignatureDataUrl: '' };
    await saveSettingsToStorage(settings);
    renderUploadedSignatureUI();
    invalidateLeave();
    if (statusEl) {
      statusEl.style.color = 'var(--muted)';
      statusEl.textContent = 'Signature importée supprimée.';
    }
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la suppression : ${err.message || err}`);
  }
});

on('leaveForm', 'input', invalidateLeave);

function leaveEaster(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1));
}
function leaveHolidays(y) {
  const dates = ['01-01', '05-01', '05-08', '07-14', '08-15', '11-01', '11-11', '12-25'].map((d) => `${y}-${d}`);
  [1, 39, 50].forEach((off) => { const d = leaveEaster(y); d.setUTCDate(d.getUTCDate() + off); dates.push(d.toISOString().slice(0, 10)); });
  return new Set(dates);
}
function countBusinessDays(a, b, mode = 'work') {
  if (!a || !b || a > b) return '';
  let n = 0; const hol = new Map();
  for (let d = new Date(`${a}T00:00:00Z`), end = new Date(`${b}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const y = d.getUTCFullYear();
    if (!hol.has(y)) hol.set(y, leaveHolidays(y));
    if (d.getUTCDay() !== 0 && (mode === 'legal' || d.getUTCDay() !== 6) && !hol.get(y).has(d.toISOString().slice(0, 10))) n++;
  }
  return n;
}
function updateLeaveDays() {
  if (!$('leaveEnd') || !$('leaveStart') || !$('leaveDays') || !$('leaveMode')) return;
  $('leaveEnd').min = $('leaveStart').value;
  $('leaveDays').value = countBusinessDays($('leaveStart').value, $('leaveEnd').value, $('leaveMode').value);
  invalidateLeave();
}
['leaveStart', 'leaveEnd', 'leaveMode'].forEach((id) => {
  on(id, 'change', updateLeaveDays);
});

on('cancelLeave', 'click', () => {
  if (!confirm('Annuler cette demande ?')) return;
  $('leaveForm').reset();
  if ($('leaveEnd')) $('leaveEnd').min = '';
  fillLeaveIdentityIfEmpty(true);
  $('clearLeaveSignature').click();
});

function buildFsLeaveSvg({ lastName, firstName, leaveType, startSlash, endSlash, todaySlash, note, sigDataUrl }) {
  const normType = normalizeText(leaveType);
  let checkX = 367;
  if (normType.includes('non paye')) checkX = 155;
  else if (normType.includes('paye')) checkX = 71;
  else if (normType.includes('rtt')) checkX = 258;

  const fields = [
    [104, 196, lastName, 12],
    [317, 196, firstName, 12],
    [checkX, 253, '×', 16],
    [88, 313, startSlash, 12],
    [240, 313, endSlash, 12],
    [385, 375, todaySlash, 12]
  ];
  if (note) fields.push([72, 278, note, 9]);

  let svg = '<svg id="fsLeaveSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 595.32 841.92" style="display:block;width:100%;max-width:780px;height:auto;margin:0 auto;background:#fff;border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,0.35);">';
  svg += '<image href="img/demande-absence-fs.png" width="595.32" height="841.92"/>';
  for (const [x, y, text, size] of fields) {
    svg += `<text x="${x}" y="${y}" dominant-baseline="hanging" font-family="Arial, Helvetica, sans-serif" font-size="${size}" fill="#172334">${esc(text)}</text>`;
  }
  if (isValidSigDataUrl(sigDataUrl)) {
    svg += `<image href="${sigDataUrl}" x="130" y="373" width="190" height="55" preserveAspectRatio="xMidYMid meet"/>`;
  }
  svg += '</svg>';
  return svg;
}

on('leaveForm', 'submit', (e) => {
  e.preventDefault();
  try {
    if ($('leaveEnd').value < $('leaveStart').value) { alert('Dates invalides.'); return; }
    const activeSigDataUrl = (sigSource === 'upload' && uploadedSigDataUrl)
      ? uploadedSigDataUrl
      : (sigInk && sigCanvas ? sigCanvas.toDataURL('image/png') : (uploadedSigDataUrl || ''));
    if (!isValidSigDataUrl(activeSigDataUrl)) {
      alert('Dessine ta signature ou importe une image (PNG / JPG) avant de préparer la demande.');
      return;
    }

    const lastName = $('leaveLastName') ? $('leaveLastName').value.trim() : '';
    const firstName = $('leaveFirstName') ? $('leaveFirstName').value.trim() : '';
    const leaveType = $('leaveType').value;
    const startSlash = formatDateSlash($('leaveStart').value);
    const endSlash = formatDateSlash($('leaveEnd').value);
    const todaySlash = formatDateSlash(isoDate());
    const note = $('leaveNote').value.trim();
    if (note.length > 100) {
      alert('Précisions trop longues pour le formulaire : limite de 100 caractères.');
      return;
    }

    leaveMailText = `Demande d'absence (${leaveType}) pour ${lastName} ${firstName} du ${startSlash} au ${endSlash} inclus.${note ? '\n' + note : ''}`;
    $('leavePreview').innerHTML = buildFsLeaveSvg({
      lastName, firstName, leaveType, startSlash, endSlash, todaySlash, note, sigDataUrl: activeSigDataUrl
    }) + '<p class="muted mt-8" style="text-align:center;font-size:12px;">Formulaire FS original complété, à vérifier et joindre au mail.</p>';
    $('leavePreview').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    alert('Erreur lors de la préparation de la demande : ' + (err.message || err));
  }
});

window.printLeave = () => {
  const svg = $('fsLeaveSvg');
  if (!svg) { alert('Prépare et signe la demande avant de l’imprimer.'); return; }
  const w = window.open('', '_blank');
  if (!w) { alert('Autorise les fenêtres pop-up pour imprimer.'); return; }
  const printScript = '<scr' + 'ipt>(function(){var done=false;function go(){if(done)return;done=true;requestAnimationFrame(function(){requestAnimationFrame(function(){window.focus();window.print();});});}var img=new Image();img.onload=go;img.onerror=go;img.src="img/demande-absence-fs.png";if(img.complete)go();setTimeout(go,2500);})();</scr' + 'ipt>';
  w.document.write(`<html lang="fr"><head><meta charset="utf-8"><base href="${esc(location.href)}"><title>Demande d'absence — FS SIGNALING</title><style>@page{size:A4 portrait;margin:0;}body{margin:0;background:#fff;}svg{max-width:none!important;border-radius:0!important;box-shadow:none!important;}</style></head><body>${svg.outerHTML}${printScript}</body></html>`);
  w.document.close();
};

window.draftLeaveMail = () => {
  if (!leaveMailText) { alert('Prépare d’abord la demande.'); return; }
  location.href = `mailto:?subject=${encodeURIComponent("Demande d'absence — FS SIGNALING")}&body=${encodeURIComponent('Bonjour,\n\n' + leaveMailText + '\n\nVeuillez trouver ma demande signée en pièce jointe.\n\nCordialement,')}`;
};

let adminDocAutofillSeq = 0;

on('adminDocFile', 'change', async () => {
  const f = $('adminDocFile').files[0];
  if (!f) return;

  const cleanName = f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if ($('adminDocTitle') && !$('adminDocTitle').value.trim()) {
    $('adminDocTitle').value = cleanName;
  }

  if (!window.pdfjsLib || typeof extractPdfText !== 'function') return;
  const seq = ++adminDocAutofillSeq;

  try {
    const { text } = await extractPdfText(f);
    if (seq !== adminDocAutofillSeq || $('adminDocFile').files[0] !== f) return;

    const lines = String(text || '')
      .split(/\r?\n/)
      .map((l) => l.replace(/^\[Page \d+\]\s*/i, '').trim())
      .filter(Boolean);

    const habMatch = detectHabilitationInfo(cleanName, lines);
    if (habMatch) {
      if ($('adminDocTitle')) $('adminDocTitle').value = habMatch.title;
      if ($('adminDocCat')) {
        const opts = [...$('adminDocCat').options];
        const matchOpt = opts.find((o) => /habilit|certif|secu|form|autre/i.test(normalizeText(o.value || o.textContent)));
        if (matchOpt) $('adminDocCat').value = matchOpt.value;
      }
      return;
    }

    const firstTitle = lines.find((l) => l.length >= 6 && l.length <= 110);
    if (firstTitle && $('adminDocTitle')) {
      $('adminDocTitle').value = firstTitle;
    }
  } catch (err) {
    console.warn('Détection auto document administratif impossible :', err);
  }
});

on('adminDocForm', 'submit', async (e) => {
  e.preventDefault();
  const f = $('adminDocFile').files[0];
  if (!f) return;
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    const newId = await saveItem({ kind: 'admindoc', title: $('adminDocTitle').value.trim(), cat: $('adminDocCat').value, fileName: f.name, date: isoDate() });
    await savePrivateFile(newId, f).catch((err) => notifyPrivateCloudFailure('Document administratif', err));
    await refreshItemsKind('admindoc');
    e.target.reset();
    renderAdminDocs();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'ajout du document : ${err.message || err}`);
  } finally {
    if (btn) btn.disabled = false;
  }
});

function renderAdminDocs() {
  const list = items.filter((x) => x.kind === 'admindoc').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  $('adminDocList').innerHTML = list.length
    ? list.map((x) => `
        <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div><span class="tag">${esc(x.cat)}</span> <b>${esc(x.title)}</b> <small class="muted">· ${esc(x.fileName)}</small></div>
          <div class="actions">
            <button type="button" onclick="openPdfAtPage(${jsArg(x.id)}, 1)">Consulter</button>
            <button type="button" onclick="exportLocalFile(${jsArg(x.id)})">Exporter</button>
            <button type="button" class="danger" onclick="removeEntry(${jsArg(x.id)})">Supprimer</button>
          </div>
        </div>`).join('')
    : '<p class="muted">Aucun document administratif enregistré.</p>';
}

/* =========================================
   RAPPORTS MULTI-INSTALLATIONS & ARF
   ========================================= */
const baseTasks = ['Câblage', 'GC — Génie civil', 'Finition', 'Cossage', 'Pose de macarons', 'Fils isolés', 'Raccordement', 'Déroulage de câbles', 'Essais', 'Dépose', 'Maintenance'];
function allTaskNames() { return [...new Set([...baseTasks, ...(settings.customTasks30 || [])])]; }
function installations30(x) { const r = x.report29; return !r ? [] : Array.isArray(r.installations) ? r.installations : [r]; }

window.loadReportAccess = () => {
  const card = $('reportAccessCard');
  const box = $('reportAccess');
  const btn = $('toggleReportAccessBtn');
  if (!card || !box) return;

  if (isReportAccessOpen && box.innerHTML.trim() !== '') {
    isReportAccessOpen = false;
    card.classList.add('hidden');
    if (btn) btn.textContent = 'Afficher les accès voies';
    return;
  }

  const a = $('reportStart').value, b = $('reportEnd').value;
  if (!a || !b || a > b) { alert('Sélectionne une période valide.'); return; }
  const t = items.filter((x) => x.kind === 'time' && !isDeductibleAbsence(x) && x.date >= a && x.date <= b).sort((x, y) => safeCmp(x.date, y.date));
  box.innerHTML = t.length
    ? t.map((x) => `
        <div class="result">
          <b>${esc(formatDateSlash(x.date))} · ${esc(formatSiteDisplay(x))}</b>
          <div class="row mt-8">
            <div class="field"><label>Début accès</label><input type="time" id="raS_${esc(x.id)}" value="${esc(x.trackStart || '')}"></div>
            <div class="field"><label>Fin accès</label><input type="time" id="raE_${esc(x.id)}" value="${esc(x.trackEnd || '')}"></div>
            <button type="button" onclick="saveTrackAccess(${jsArg(x.id)})">Enregistrer</button>
          </div>
        </div>`).join('')
    : '<p class="muted">Aucun pointage sur cette période.</p>';

  isReportAccessOpen = true;
  card.classList.remove('hidden');
  if (btn) btn.textContent = 'Masquer les accès voies';
};

window.saveTrackAccess = async (id) => {
  const s = $('raS_' + id).value, e = $('raE_' + id).value;
  if (Boolean(s) !== Boolean(e)) { alert('Renseigne les deux horaires ou laisse les deux vides.'); return; }
  try {
    await updateItem(id, { trackStart: s, trackEnd: e, trackHours: calcDuration(s, e) });
    await refreshItemsKind('time');
    alert('Accès aux voies enregistré.');
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  }
};

function getIsoWeekKey(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T12:00:00`);
  if (isNaN(d)) return '';
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const isoYear = target.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

function collectKnownReportWeekStarts() {
  const set = new Set([mondayOf(isoDate())]);
  items.forEach((x) => {
    if (x.kind === 'time' && x.date) set.add(mondayOf(x.date));
    if (x.kind === 'site' && x.date) set.add(mondayOf(x.date));
  });
  sharedPlannings.forEach((p) => {
    if (p.weekStart) set.add(mondayOf(p.weekStart));
  });
  return [...set].sort((a, b) => safeCmp(b, a));
}

function populateReportWeekSelect(selectedStart) {
  const sel = $('reportWeekSelect');
  if (!sel) return;
  const mon = mondayOf(selectedStart || isoDate());
  const weeks = collectKnownReportWeekStarts();
  if (!weeks.includes(mon)) weeks.unshift(mon);
  weeks.sort((a, b) => safeCmp(b, a));

  sel.innerHTML = weeks.map((wkStart) => {
    const wkEnd = plusDays(wkStart, 6);
    const key = getIsoWeekKey(plusDays(wkStart, 3));
    const num = key.split('-W')[1] || '';
    const yr = key.split('-')[0] || '';
    return `<option value="${esc(wkStart)}" ${wkStart === mon ? 'selected' : ''}>Semaine ${esc(num)} (${esc(yr)}) · ${esc(formatDateSlash(wkStart))} – ${esc(formatDateSlash(wkEnd))}</option>`;
  }).join('');
}

function applyReportWeek(weekStartIso, syncSelect = true) {
  const mon = mondayOf(weekStartIso || isoDate());
  const sun = plusDays(mon, 6);
  if ($('reportStart')) $('reportStart').value = mon;
  if ($('reportEnd')) $('reportEnd').value = sun;
  if (syncSelect) populateReportWeekSelect(mon);
  isReportAccessOpen = false;
  if ($('reportAccessCard')) $('reportAccessCard').classList.add('hidden');
  if ($('toggleReportAccessBtn')) $('toggleReportAccessBtn').textContent = 'Afficher les accès voies';
  if ($('dailyEditor29')) $('dailyEditor29').replaceChildren();
  if ($('reportEditorWrap')) $('reportEditorWrap').classList.add('hidden');
  if ($('mailPanel31')) $('mailPanel31').classList.add('hidden');
  reportEditedManually31 = false;
  listDaily29();
}

function listDaily29() {
  const a = $('reportStart').value, b = $('reportEnd').value;
  const t = items.filter((x) =>
    x.kind === 'time' &&
    (!isDeductibleAbsence(x) || isUnpaidAbsenceOnly(x)) &&
    (!a || x.date >= a) &&
    (!b || x.date <= b) &&
    (isUnpaidAbsenceOnly(x) || Number(x.hours) > 0)
  ).sort((x, y) => safeCmp(y.date, x.date));

  $('dailyList29').innerHTML = t.length
    ? t.map((x) => {
        if (isUnpaidAbsenceOnly(x)) {
          return `
            <div class="dailyLine29">
              <span><b style="text-transform:capitalize;">${esc(dateFR(x.date))}</b><br><small style="color:var(--danger-txt);">${esc(formatSiteDisplay(x))} · Absent (${hoursLabel(getAbsenceHours(x))}) · Inclus auto</small></span>
              <span class="tag" style="background:var(--danger-bg);color:var(--danger-txt);">Absent</span>
            </div>`;
        }
        const ot = Number(x.overtimeHours) || 0;
        return `
          <div class="dailyLine29">
            <span><b style="text-transform:capitalize;">${esc(dateFR(x.date))}</b><br><small class="muted">${esc(formatSiteDisplay(x, true))} · ${esc(x.type)} · ${hoursLabel(Number(x.hours) || 0)}${ot > 0 ? ` (dont ${hoursLabel(ot)} supp.)` : ''} · ${x.report29 ? REPORT_OK_BADGE : 'À compléter'}</small></span>
            <button type="button" onclick="openDaily29(${jsArg(x.id)})">${x.report29 ? 'Modifier' : 'Ajouter'}</button>
          </div>`;
      }).join('')
    : '<p class="muted">Aucun pointage travaillé sur cette période.</p>';
}
on('reportWeekSelect', 'change', (e) => applyReportWeek(e.target.value, false));
on('reportWeekPrev', 'click', () => applyReportWeek(plusDays($('reportStart')?.value || isoDate(), -7)));
on('reportWeekNext', 'click', () => applyReportWeek(plusDays($('reportStart')?.value || isoDate(), 7)));
on('reportWeekNow', 'click', () => applyReportWeek(isoDate()));

function collect30() {
  return [...$('dailyEditor29').querySelectorAll('.inst30')].map((el) => ({
    scope: el.querySelector('.scope30').value,
    ref: el.querySelector('.ref30').value.trim(),
    tasks: [...el.querySelectorAll('.task29 button[aria-pressed="true"]')].map((b) => b.textContent),
    pct: el.querySelector('.unknown30').checked ? null : Number(el.querySelector('.pct30').value),
    note: el.querySelector('.note30').value.trim()
  }));
}

window.gauge30 = (el) => {
  const p = el.querySelector('.pct30').value, u = el.querySelector('.unknown30').checked;
  el.querySelector('.value30').textContent = u ? 'Non renseigné' : `${p} %`;
  el.querySelector('.bar30 i').style.width = `${u ? 0 : p}%`;
};

function paint30() {
  $('instList30').innerHTML = draft30.map((r, i) => `
    <section class="inst30">
      <div class="row" style="justify-content:space-between;align-items:center;">
        <h3 style="margin:0;">Installation ${i + 1}</h3>
        ${draft30.length > 1 ? `<button type="button" class="danger" onclick="remove30(${i})">Retirer</button>` : ''}
      </div>
      <div class="row mt-12">
        <div class="field"><label>Installation</label><select class="scope30">${['Guérite', 'Poste', 'Signal', 'Centre', 'Armoire', 'Chantier complet', 'Autre'].map((v) => `<option ${r.scope === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label>Référence / nom</label><input class="ref30" value="${esc(r.ref || '')}" placeholder="Ex. Centre K, Signal 12..."></div>
      </div>
      <details open>
        <summary>Travaux effectués</summary>
        <div class="task29">${allTaskNames().map((v) => `<button type="button" aria-pressed="${(r.tasks || []).includes(v)}" onclick="this.setAttribute('aria-pressed', this.getAttribute('aria-pressed') !== 'true')">${esc(v)}</button>`).join('')}</div>
        <button type="button" onclick="custom30(${i})">＋ Ajouter un type de travaux</button>
      </details>
      <div class="gauge30">
        <div class="row" style="justify-content:space-between;"><b>Avancement global</b><strong class="value30" style="color:var(--peach);">${r.pct == null ? 'Non renseigné' : r.pct + ' %'}</strong></div>
        <input class="pct30" type="range" min="0" max="100" step="1" value="${r.pct ?? 0}" oninput="this.closest('.inst30').querySelector('.unknown30').checked=false; gauge30(this.closest('.inst30'))">
        <div class="bar30"><i style="width:${r.pct ?? 0}%"></i></div>
        <label class="select31 mt-8" style="min-height:38px;padding:6px 12px;"><input class="unknown30" type="checkbox" ${r.pct == null ? 'checked' : ''} onchange="gauge30(this.closest('.inst30'))">Non renseigné</label>
      </div>
      <div class="field mt-12"><label>Observations / travaux restants</label><textarea class="note30">${esc(r.note || '')}</textarea></div>
    </section>`).join('');
}

window.add30 = () => { draft30 = collect30(); draft30.push({ scope: 'Guérite', ref: '', tasks: [], pct: null, note: '' }); paint30(); };
window.remove30 = (i) => { draft30 = collect30(); draft30.splice(i, 1); paint30(); };
window.custom30 = async (i) => {
  let v = prompt('Nom du nouveau type de travaux');
  if (!v || !v.trim()) return;
  v = v.trim().slice(0, 80);
  draft30 = collect30();
  settings.customTasks30 = [...new Set([...(settings.customTasks30 || []), v])];
  try {
    await saveSettingsToStorage(settings);
    draft30[i].tasks = [...new Set([...draft30[i].tasks, v])];
    paint30();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  }
};

window.openDaily29 = (id) => {
  const x = items.find((v) => v.id === id && v.kind === 'time');
  if (!x) return;
  goToPage('reports');
  draft30 = installations30(x).map((r) => ({ ...r }));
  if (!draft30.length) draft30 = [{ scope: 'Guérite', ref: '', tasks: [], pct: null, note: '' }];
  $('dailyEditor29').innerHTML = `
    <div class="card">
      <h3 style="text-transform:capitalize;">${esc(dateFR(x.date))} · ${esc(formatSiteDisplay(x, true))}</h3>
      <div id="instList30"></div>
      <button type="button" onclick="add30()">＋ Ajouter une installation</button>
      <div class="row mt-16">
        <div class="field"><label>Début accès voies</label><input id="trackA29" type="time" value="${esc(x.trackStart || '')}"></div>
        <div class="field"><label>Fin accès voies</label><input id="trackB29" type="time" value="${esc(x.trackEnd || '')}"></div>
      </div>
      <div class="actions mt-16">
        <button type="button" class="primary" onclick="saveDaily29(${jsArg(id)})">Enregistrer le rapport</button>
        <button type="button" onclick="$('dailyEditor29').replaceChildren()">Fermer</button>
      </div>
    </div>`;
  paint30();
  $('dailyEditor29').scrollIntoView({ behavior: 'smooth' });
};

window.saveDaily29 = async (id) => {
  const a = $('trackA29').value, b = $('trackB29').value, rs = collect30();
  if (Boolean(a) !== Boolean(b)) { alert('Renseigne les deux horaires d’accès.'); return; }
  try {
    await updateItem(id, { trackStart: a, trackEnd: b, trackHours: calcDuration(a, b), report29: { ...rs[0], installations: rs } });
    await refreshItemsKind('time');
    $('dailyEditor29').replaceChildren();
    renderAll();
    alert('Rapport enregistré.');
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement du rapport : ${err.message || err}`);
  }
};

let reportEditedManually31 = false;

window.rteCmd = (cmd, val = null) => {
  const ed = $('reportPreview');
  if (!ed) return;
  ed.focus();
  try {
    document.execCommand('styleWithCSS', false, true);
  } catch {}
  document.execCommand(cmd, false, val);
  reportEditedManually31 = true;
};

window.rteBlock = (tag) => {
  if (!tag) return;
  rteCmd('formatBlock', tag);
};

on('reportPreview', 'input', () => {
  reportEditedManually31 = true;
});

function build31(forceRegenerate = false) {
  const a = $('reportStart').value, b = $('reportEnd').value;
  if (!a || !b || a > b) { alert('Sélectionne une période valide.'); return null; }

  const wrap = $('reportEditorWrap') || $('reportPreview');
  const ed = $('reportPreview');
  const filesBox = $('reportFiles');

  const t = items.filter((x) =>
    x.kind === 'time' &&
    (!isDeductibleAbsence(x) || isUnpaidAbsenceOnly(x)) &&
    x.date >= a &&
    x.date <= b &&
    (isUnpaidAbsenceOnly(x) || Number(x.hours) > 0 || Number(x.routeHours) > 0)
  ).sort((x, y) => safeCmp(x.date, y.date));

  const f = items.filter((x) => x.kind === 'site' && x.date >= a && x.date <= b && ['ARF', 'Photo chantier'].includes(x.type));

  if (filesBox) {
    filesBox.innerHTML = f.length
      ? f.map((x) => `<div class="result" style="display:flex;justify-content:space-between;align-items:center;"><span>${esc(formatDateSlash(x.date))} · ${esc(x.fileName || x.name)}</span>${x.fileName ? `<button type="button" onclick="exportLocalFile(${jsArg(x.id)})">Exporter</button>` : ''}</div>`).join('')
      : '<p class="muted">Aucune ARF datée sur cette période.</p>';
  }

  const periodKey = `${a}|${b}`;
  const shouldBuildHtml = forceRegenerate || !reportEditedManually31 || ed?.dataset.periodKey !== periodKey || !ed?.innerHTML.trim();

  if (shouldBuildHtml && ed) {
    const days = new Set(t.filter((x) => !isUnpaidAbsenceOnly(x) && Number(x.hours) > 0).map((x) => x.date)).size;
    const absentCount = new Set(t.filter((x) => isUnpaidAbsenceOnly(x)).map((x) => x.date)).size;
    const totalWork = hoursLabel(t.filter((x) => !isUnpaidAbsenceOnly(x)).reduce((n, x) => n + (Number(x.hours) || 0), 0));
    const totalRoute = hoursLabel(t.filter((x) => !isUnpaidAbsenceOnly(x)).reduce((n, x) => n + (Number(x.routeHours) || 0), 0));

    const pointageLines = t.map((x) => {
      const siteLbl = formatSiteDisplay(x);
      if (isUnpaidAbsenceOnly(x)) {
        const ah = getAbsenceHours(x);
        return `<li><b>${esc(dateFR(x.date))}</b> — ${esc(siteLbl)} — Absent (${esc(hoursLabel(ah))})${x.note ? ' — ' + esc(x.note) : ''}</li>`;
      }
      const slots = (x.amStart || x.pmStart) ? [[x.amStart, x.amEnd], [x.pmStart, x.pmEnd]] : [[x.start, x.end]];
      const slotStr = slots.filter((z) => z[0] && z[1]).map((z) => z.join('–')).join(' / ');
      return `<li><b>${esc(dateFR(x.date))}</b> — ${esc(siteLbl)} — ${esc(x.type)} | ${esc(slotStr)} | Travail : ${esc(hoursLabel(Number(x.hours) || 0))} | Route : ${esc(hoursLabel(Number(x.routeHours) || 0))}</li>`;
    }).join('');

    const latest = new Map();
    const interBlocks = t.filter((x) => isUnpaidAbsenceOnly(x) || Number(x.hours) > 0).map((x) => {
      const siteLbl = formatSiteDisplay(x);
      if (isUnpaidAbsenceOnly(x)) {
        return `<h3>${esc(dateFR(x.date))} — ${esc(siteLbl)} — Absent (${esc(hoursLabel(getAbsenceHours(x)))})</h3>${x.note ? `<p>Observations : ${esc(x.note)}</p>` : ''}`;
      }
      const rs = installations30(x);
      const instHtml = rs.length
        ? rs.map((r) => {
            if (r.pct != null) latest.set(`${siteLbl}|${r.scope}|${r.ref}`, { siteLbl, x, r });
            return `<ul>
              <li>Installation : ${esc(r.scope)}${r.ref ? ' — ' + esc(r.ref) : ''}</li>
              <li>Travaux : ${esc((r.tasks || []).join(', ') || 'Non renseignés')}</li>
              ${r.pct != null ? `<li>Avancement global : ${esc(r.pct)} %</li>` : ''}
              ${r.note ? `<li>Observations : ${esc(r.note)}</li>` : ''}
            </ul>`;
          }).join('')
        : '<p>Rapport non renseigné.</p>';
      return `<h3>${esc(dateFR(x.date))} — ${esc(siteLbl)}</h3>${instHtml}${x.trackStart && x.trackEnd ? `<p>Accès voies : ${esc(x.trackStart)}–${esc(x.trackEnd)}</p>` : ''}`;
    }).join('');

    const lastAdv = latest.size
      ? `<h2>3. Derniers avancements</h2><ul>${[...latest.values()].map(({ siteLbl, x, r }) => `<li>${esc(siteLbl)} — ${esc(r.scope)} ${esc(r.ref || '')} : ${esc(r.pct)} % (${esc(formatDateSlash(x.date))})</li>`).join('')}</ul>`
      : '';

    const filesLine = f.length
      ? f.map((x) => `${formatDateSlash(x.date)} — ${x.fileName || x.name}`).join('; ')
      : 'Aucune pièce enregistrée';

    ed.innerHTML = `
      <h2>Rapport d'intervention</h2>
      <p><b>Période :</b> ${esc(dateFR(a))} au ${esc(dateFR(b))}<br><b>Jours travaillés :</b> ${days}${absentCount ? ` · <b>Absents :</b> ${absentCount} j` : ''}</p>
      <h2>1. Pointages</h2>
      <ul>${pointageLines}</ul>
      <p><b>Total travail :</b> ${esc(totalWork)} · <b>Total route :</b> ${esc(totalRoute)}</p>
      <h2>2. Rapports d'intervention</h2>
      ${interBlocks}
      ${lastAdv}
      <p><b>Pièces à joindre :</b> ${esc(filesLine)}</p>
    `;
    ed.dataset.periodKey = periodKey;
    reportEditedManually31 = false;
  }

  if (wrap) wrap.classList.remove('hidden');
  const html = ed ? sanitizeReportHtml(ed.innerHTML) : '';
  const body = ed ? (ed.innerText || '').trim() : '';
  return { html, body, a, b };
}

window.resetReportEditor31 = () => {
  if (reportEditedManually31 && !confirm('Écraser tes modifications manuelles par le rapport généré depuis les pointages ?')) return;
  const r = build31(true);
  if (r) $('reportPreview')?.focus();
};

window.preview31 = () => {
  const r = build31(false);
  if (r) ($('reportEditorWrap') || $('reportPreview')).scrollIntoView({ behavior: 'smooth' });
  return r;
};

window.print31 = () => {
  const r = build31(false); if (!r) return;
  const w = window.open('', '_blank');
  if (!w) { alert('Autorise les fenêtres pop-up pour imprimer.'); return; }
  const printScript = '<scr' + 'ipt>requestAnimationFrame(function(){requestAnimationFrame(function(){window.focus();window.print();});});</scr' + 'ipt>';
  w.document.write(`<html lang="fr"><head><meta charset="utf-8"><title>Rapport de chantier</title><style>body{font-family:Arial,sans-serif;padding:30px;color:#172334;line-height:1.6;}h2{margin:18px 0 6px;font-size:18px;}h3{margin:14px 0 4px;font-size:15px;}ul,ol{margin:6px 0 10px 22px;}</style></head><body>${r.html}${printScript}</body></html>`);
  w.document.close();
};

window.mail31 = () => {
  const r = preview31(); if (!r) return;
  $('mailSubject31').value = `Pointages et rapport — ${formatDateSlash(r.a)} au ${formatDateSlash(r.b)}`;
  $('mailBody31').value = `Bonjour,\n\nVeuillez trouver mes pointages et mon rapport d'intervention.\n\n${r.body}\n\nCordialement,\n`;
  $('mailPanel31').classList.remove('hidden');
  $('mailPanel31').scrollIntoView({ behavior: 'smooth' });
};
window.send31 = () => {
  location.href = `mailto:?subject=${encodeURIComponent($('mailSubject31').value)}&body=${encodeURIComponent($('mailBody31').value)}`;
};
window.copyReportMail31 = async () => {
  const text = $('mailBody31')?.value || '';
  if (!text.trim()) return;
  await copyText(text);
  const btn = $('copyMail31Btn');
  if (btn) {
    const old = btn.textContent;
    btn.textContent = '✓ Message copié';
    setTimeout(() => { btn.textContent = old; }, 1800);
  }
};

on('siteForm', 'submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    const f = $('sFile').files[0];
    const newId = await saveItem({ kind: 'site', date: $('sDate').value, name: $('sName').value.trim(), type: $('sType').value, note: $('sNote').value.trim(), fileName: f ? f.name : '' });
    if (f) {
      await savePrivateFile(newId, f).catch((err) => notifyPrivateCloudFailure('Fichier chantier', err));
    }
    await refreshItemsKind('site');
    e.target.reset();
    $('sDate').value = isoDate();
    renderSites();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  } finally {
    if (btn) btn.disabled = false;
  }
});

function renderSites() {
  const list = items.filter((x) => x.kind === 'site').sort((a, b) => safeCmp(b.date, a.date));
  $('siteList').innerHTML = renderChronoFolders(
    'sites',
    list,
    (x) => monthOf(x.date),
    (x) => `
      <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:6px 0;">
        <div>
          <b>${esc(formatDateSlash(x.date))} · <span class="tag">${esc(x.type)}</span> · ${esc(x.name)}</b>
          ${x.note ? `<p class="muted" style="margin:6px 0 0;">${esc(x.note)}</p>` : ''}
        </div>
        <div class="actions">
          ${x.fileName ? `<button type="button" onclick="openPdfAtPage(${jsArg(x.id)}, 1)">Voir</button>` : ''}
          <button type="button" class="danger" onclick="removeEntry(${jsArg(x.id)})">Supprimer</button>
        </div>
      </div>`,
    '<p class="muted">Aucun document de chantier enregistré.</p>'
  );
}

/* =========================================
   SUPPRESSION, NETTOYAGE DOUBLONS, PARAMÈTRES & EXPORT JSON
   ========================================= */
function timeEntrySignature(x) {
  return JSON.stringify([
    x.date || '',
    x.type || '',
    Number(x.hours) || 0,
    Number(x.overtimeHours) || 0,
    Number(x.absenceHours) || 0,
    x.start || '',
    x.end || '',
    x.amStart || '',
    x.amEnd || '',
    x.pmStart || '',
    x.pmEnd || '',
    extractExactCode3(x.siteCode) || '',
    String(x.site || '').trim(),
    String(x.cibtpId || ''),
    // Point 34 (A2) : report29 est un OBJET — String() donnait
    // « [object Object] », donc deux rapports différents ne se
    // distinguaient jamais. Sérialisation JSON complète, et ajout des
    // champs d'accès voies et de trajet : deux pointages qui ne
    // diffèrent que par le rapport ou le trajet ne sont plus jugés
    // « doublons ».
    JSON.stringify(x.report29 || null),
    Boolean(x.gd21),
    Boolean(x.meal21),
    Number(x.routeHours) || 0,
    String(x.trackStart || ''),
    String(x.trackEnd || ''),
    Number(x.trackHours) || 0,
    String(x.routeDate201 || ''),
    String(x.routeKind || ''),
    String(x.routeFrom || ''),
    String(x.routeTo19 || ''),
    String(x.routeDirection19 || ''),
    x.routeActual19 == null ? '' : String(x.routeActual19),
    String(x.routeRole19 || ''),
    Boolean(x.routeCrew19),
    String(x.routeNote19 || ''),
    String(x.note || '').trim()
  ]);
}

async function deduplicateIdenticalTimeEntries() {
  const timeRows = items.filter((x) => x.kind === 'time');
  if (timeRows.length < 2) return;

  const groups = new Map();
  for (const row of timeRows) {
    const sig = timeEntrySignature(row);
    if (!groups.has(sig)) groups.set(sig, []);
    groups.get(sig).push(row);
  }

  const toDelete = [];
  for (const list of groups.values()) {
    if (list.length <= 1) continue;
    list.sort((a, b) => {
      // Point 40 (§3.3) : à signature égale, le survivant doit être
      // l'entrée à l'ID déterministe time_<date> — avant, la
      // comparaison createdAt || id pouvait garder un vieil ID
      // aléatoire (un ID commençant par un chiffre passe avant une
      // date ISO) et envoyer l'entrée déterministe en corbeille.
      const detDiff = Number(b.id === `time_${b.date}`) - Number(a.id === `time_${a.date}`);
      if (detDiff !== 0) return detDiff;
      const repDiff = Number(Boolean(b.report29)) - Number(Boolean(a.report29));
      if (repDiff !== 0) return repDiff;
      return String(a.createdAt || a.id || '').localeCompare(String(b.createdAt || b.id || ''));
    });
    for (let i = 1; i < list.length; i++) {
      toDelete.push(list[i].id);
    }
  }

  if (toDelete.length) {
    // §6.2 : plus de suppression silencieuse — les doublons partent en
    // corbeille locale (restaurables depuis Paramètres) et l'utilisateur
    // est prévenu au démarrage.
    const removed = timeRows.filter((x) => toDelete.includes(x.id));
    try {
      const trash = readDedupTrash();
      trash.push({ deletedAt: new Date().toISOString(), entries: removed });
      localStorage.setItem(dedupTrashKey(), JSON.stringify(trash.slice(-5)));
    } catch (err) {
      console.warn('Corbeille des doublons indisponible :', err);
    }
    await deleteItemsBatch(toDelete);
    await refreshItemsKind('time');
    return removed.length;
  }
  return 0;
}

function updateSettingsPreview() {
  const el = $('settingsBasePreview');
  if (!el) return;
  const r = parseDecimal($('rate')?.value, Number(settings.rate) || 0);
  const nr = parseDecimal($('nightRate')?.value, Number(settings.nightRate) || 0);
  // Point 34 (D11) : l'aperçu utilise aussi le coefficient net saisi.
  const nc = parseDecimal($('netCoef')?.value, netCoef());
  const baseBrut = 151.67 * r;
  const dayBrut = 7 * r;
  const nightBonusH = r * (nr / 100);
  el.innerHTML = `Base brute mensuelle (151,67 h) : <b style="color:var(--peach);">${money(baseBrut)}</b> · Brut journalier (7 h) : <b>${money(dayBrut)}</b> · Majoration nuit (+${nr} %) : <b>+${money(nightBonusH)} / h</b> · Net estimé (${Math.round(nc * 100)} % du brut) : <b>${money(baseBrut * nc)}</b>`;
}

['rate', 'nightRate', 'gdRate', 'mealRate', 'netCoef'].forEach((id) => {
  on(id, 'input', updateSettingsPreview);
});

window.removeEntry = async (id) => {
  const target = items.find((x) => x.id === id);
  const confirmMsg = target?.kind === 'time' && target?.cibtpId
    ? 'Ce jour est lié à une période de congés payés CIBTP. Le supprimer ici ne modifie pas le compteur CIBTP (modifiable dans Salaire → Congés CIBTP). Continuer ?'
    : 'Supprimer cet élément ?';
  if (!confirm(confirmMsg)) return;
  try {
    await deleteItem(id);
    const delRes = await deletePrivateFile(id).catch(() => ({ cloudDeleted: false }));
    if (delRes && delRes.cloudDeleted === false) {
      alert('Élément supprimé sur cet appareil, mais la suppression du fichier en ligne a échoué (connexion ?). Elle sera retentée automatiquement au prochain démarrage connecté.');
    }
    if (editingTimeId === id) {
      resetTimeForm();
    }
    if (activeClaimId === id) activeClaimId = null;
    if (currentPayId === id) closePayViewer();
    if (currentLocalModalId === id) closeLocalFileModal();
    items = await getAllItems();
    renderAll();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de la suppression : ${err.message || err}`);
  }
};

on('saveSettings', 'click', async () => {
  const rate = parseDecimal($('rate').value, NaN);
  const nightRate = parseDecimal($('nightRate').value, NaN);
  const gdRate = parseDecimal($('gdRate').value, NaN);
  const mealRate = parseDecimal($('mealRate').value, NaN);

  if (!Number.isFinite(rate) || rate <= 0) {
    alert('Renseigne un taux horaire brut valide (supérieur à 0).');
    return;
  }
  if (!Number.isFinite(nightRate) || nightRate < 0 || !Number.isFinite(gdRate) || gdRate < 0 || !Number.isFinite(mealRate) || mealRate < 0) {
    alert('Vérifie les valeurs saisies dans les réglages.');
    return;
  }

  const netCoefVal = $('netCoef') ? parseDecimal($('netCoef').value, NaN) : Number(settings.netCoef);
  if (!Number.isFinite(netCoefVal) || netCoefVal <= 0 || netCoefVal > 1) {
    alert('Le coefficient « net estimé » doit être un nombre entre 0 et 1 (ex. 0,75 pour 75 % du brut).');
    return;
  }
  const nextSettings = {
    ...settings,
    rate,
    nightRate,
    gdRate,
    mealRate,
    netCoef: netCoefVal,
    netCoefSince: netCoefVal !== Number(settings.netCoef) ? isoDate() : (settings.netCoefSince || '')
  };
  try {
    await saveSettingsToStorage(nextSettings);
    settings = nextSettings;
    renderAll();
    alert(`Réglages enregistrés. Nouvelle base brute mensuelle (151,67 h) : ${money(151.67 * settings.rate)}.`);
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement des réglages : ${err.message || err}`);
  }
});

// §1.6 : chiffrement optionnel de la sauvegarde (WebCrypto AES-GCM,
// mot de passe → PBKDF2). Le fichier chiffré est illisible sans le mot de
// passe ; l'import le reconnaît tout seul.
function bytesToB64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return btoa(bin);
}
async function deriveBackupKey(password, salt, iterations, usages) {
  const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}
async function encryptBackupJson(plainText, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 150000;
  const key = await deriveBackupKey(password, salt, iterations, ['encrypt']);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plainText));
  return {
    app: 'MON ESPACE PRO',
    version: 4,
    encrypted: true,
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToB64(salt),
    iv: bytesToB64(iv),
    data: bytesToB64(cipher)
  };
}
async function decryptBackupJson(pkg, password) {
  const key = await deriveBackupKey(password, decodeBase64Block(pkg.salt), Number(pkg.iterations) || 150000, ['decrypt']);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decodeBase64Block(pkg.iv) },
    key,
    decodeBase64Block(pkg.data)
  );
  return new TextDecoder().decode(plain);
}

on('exportBtn', 'click', async () => {
  if (!isAdmin()) { alert('Réservé à l’administrateur.'); return; }
  const btn = $('exportBtn');
  const oldLabel = btn ? btn.textContent : '';
  try {
    if (btn) { btn.disabled = true; btn.textContent = 'Préparation de la sauvegarde…'; }
    const uid = currentUser?.uid || '';
    // §6.5 : chaque source en échec est NOMMÉE — fini la sauvegarde
    // partielle étiquetée « complète ».
    const failedSources = [];
    const [freshItems, freshSettings, localEntries, plannings, docs] = await Promise.all([
      getAllItems().catch(() => { failedSources.push('les données'); return items; }),
      loadSettings().catch(() => { failedSources.push('les réglages'); return settings; }),
      listLocalFiles().catch(() => { failedSources.push('les fichiers locaux'); return []; }),
      getSharedPlannings().catch(() => { failedSources.push('les plannings communs'); return []; }),
      getSharedDocs().catch(() => { failedSources.push('les documents communs'); return []; })
    ]);
    // §7.1 : au-delà de ~20 Mo de fichiers, proposer les « données seules »
    // (l'assemblage en mémoire du JSON géant peut tuer l'onglet iPhone).
    // Point 34 (C8) : le total doit couvrir TOUT ce qui sera assemblé —
    // pas seulement les fichiers locaux : les plannings et documents
    // partagés (souvent l'essentiel du poids ; la sauvegarde réelle fait
    // ~87 Mo) et les fichiers privés présents seulement dans le cloud.
    const totalLocalBytes = localEntries.reduce((n, e) => n + (Number(e.file?.size) || 0), 0);
    const cloudMetas = await listPrivateFilesMeta().catch(() => null);
    const localRawIds = new Set(localEntries.map((e) => String(e?.id || '')));
    let cloudOnlyBytes = 0;
    if (cloudMetas) {
      for (const meta of cloudMetas) {
        if (!meta?.id) continue;
        const id = String(meta.id);
        if (localRawIds.has(id) || localRawIds.has(`u_${uid}_${id}`)) continue;
        cloudOnlyBytes += Number(meta.size) || 0;
      }
    }
    let sharedBytes = 0;
    for (const p of plannings) sharedBytes += Number(p.size) || (Number(p.chunkCount) || 0) * 375000;
    for (const d of docs) sharedBytes += (Number(d.size) || (Number(d.chunkCount) || 0) * 375000) + String(d.text || '').length;
    const totalBytes = totalLocalBytes + sharedBytes + cloudOnlyBytes;
    let includeFiles = true;
    if (totalBytes > 20 * 1024 * 1024) {
      includeFiles = confirm(`Ta sauvegarde contient environ ${Math.round(totalBytes / 1048576)} Mo de fichiers (locaux, partagés et cloud) : sur iPhone, l'export complet peut échouer par manque de mémoire.\n\nOK = tenter quand même la sauvegarde complète (avec fichiers).\nAnnuler = sauvegarde « données seules » (sans les fichiers — ils restent dans le cloud).`);
    }
    const localFiles = [];
    for (const entry of includeFiles ? localEntries : []) {
      const rawKey = String(entry?.id || '');
      if (!rawKey || rawKey.startsWith('shared_') || !entry.file) continue;
      let key = rawKey;
      if (uid && rawKey.startsWith(`u_${uid}_`)) key = rawKey.slice(uid.length + 3);
      else if (rawKey.startsWith('u_')) continue;
      localFiles.push({
        key,
        name: entry.name || entry.file.name || 'fichier',
        type: entry.file.type || 'application/octet-stream',
        size: Number(entry.file.size) || 0,
        dataBase64: await fileToBase64(entry.file)
      });
    }
    if (includeFiles) {
      try {
        const localKeys = new Set(localFiles.map((lf) => String(lf.key)));
        for (const meta of cloudMetas ?? await listPrivateFilesMeta()) {
          if (!meta || !meta.id || localKeys.has(String(meta.id))) continue;
          const dataBase64 = await getPrivateFileBase64(meta.id).catch(() => '');
          if (!dataBase64) {
            if (!failedSources.includes('certains fichiers privés du cloud')) failedSources.push('certains fichiers privés du cloud');
            continue;
          }
          localFiles.push({
            key: String(meta.id),
            name: meta.fileName || 'fichier',
            type: meta.type || 'application/octet-stream',
            size: Number(meta.size) || 0,
            dataBase64
          });
        }
      } catch (err) {
        console.warn('Récupération des fichiers privés cloud pour la sauvegarde incomplète :', err);
        failedSources.push('les fichiers privés du cloud');
      }
    }
    const sharedPlanningsBackup = [];
    for (const plan of plannings) {
      sharedPlanningsBackup.push({ ...plan, dataBase64: includeFiles ? await getChunksBase64(sharedPlanningsRef(), plan.id).catch(() => { if (!failedSources.includes('le contenu PDF des plannings communs')) failedSources.push('le contenu PDF des plannings communs'); return ''; }) : '' });
    }
    const sharedDocsBackup = [];
    for (const doc of docs) {
      sharedDocsBackup.push({ ...doc, dataBase64: doc.hasPdf && includeFiles ? await getChunksBase64(sharedDocsRef(), doc.id).catch(() => { if (!failedSources.includes('le contenu PDF des documents communs')) failedSources.push('le contenu PDF des documents communs'); return ''; }) : '' });
    }
    let invitesBackup = [];
    if (typeof isAdmin === 'function' && isAdmin()) {
      invitesBackup = await getInvites().catch(() => { failedSources.push('les invitations'); return []; });
    }
    const isComplete = failedSources.length === 0 && includeFiles;
    const payload = {
      app: 'MON ESPACE PRO',
      version: 4,
      complete: isComplete,
      missingSources: failedSources,
      filesIncluded: includeFiles,
      exportedAt: new Date().toISOString(),
      profile: userProfile || null,
      settings: freshSettings,
      items: freshItems,
      localFiles,
      sharedPlannings: sharedPlanningsBackup,
      sharedDocs: sharedDocsBackup,
      invites: invitesBackup
    };
    let outText = JSON.stringify(payload);
    let encrypted = false;
    if (window.crypto?.subtle && confirm('Chiffrer cette sauvegarde avec un mot de passe ?\n\nChiffrée, elle est illisible sans le mot de passe (à ne pas perdre : sans lui, la sauvegarde est irrécupérable).')) {
      const pwd = prompt('Mot de passe de la sauvegarde (6 caractères minimum) :');
      if (pwd && pwd.length >= 6) {
        outText = JSON.stringify(await encryptBackupJson(outText, pwd));
        encrypted = true;
      } else if (pwd) {
        alert('Mot de passe trop court : la sauvegarde part sans chiffrement.');
      }
    }
    const blob = new Blob([outText], { type: 'application/json' });
    downloadBlob(`mon-espace-pro-sauvegarde-${isComplete ? 'complete' : 'partielle'}-${isoDate()}.json`, blob);
    if (isComplete) {
      alert(`Sauvegarde complète exportée${encrypted ? ' (chiffrée)' : ''} : ${freshItems.length} données, ${localFiles.length} fichiers privés, ${sharedPlanningsBackup.length} plannings communs, ${sharedDocsBackup.length} documents communs. Garde ce fichier en lieu sûr, il contient ta signature et tes documents.`);
    } else {
      alert(`⚠ Sauvegarde PARTIELLE exportée : ${failedSources.length ? `sources en échec : ${failedSources.join(', ')}.` : ''}${includeFiles ? '' : ' Fichiers non inclus (sauvegarde « données seules »).'} Ne la considère pas comme une sauvegarde complète — réessaie connecté pour les sources manquantes.`);
    }
  } catch (err) {
    console.error(err);
    alert(`Export impossible : ${err.message || err}`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = oldLabel; }
  }
});

// §7.3 : validation d'une entrée importée (kind, formats de dates et de
// mois, champs numériques) — une entrée invalide est rejetée et comptée,
// jamais écrite telle quelle dans Firestore.
function validateImportEntry(entry) {
  if (!entry || typeof entry !== 'object' || typeof entry.kind !== 'string' || !entry.kind) return null;
  const e = { ...entry };
  // Format ET existence réelle de la date (2026-13-40 doit être rejeté,
  // pas seulement mal formé).
  const isRealDate = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v));
    if (!m) return false;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return dt.getFullYear() === Number(m[1]) && dt.getMonth() === Number(m[2]) - 1 && dt.getDate() === Number(m[3]);
  };
  for (const f of ['date', 'start', 'end']) {
    if (e[f] != null && e[f] !== '' && !isRealDate(e[f])) return null;
  }
  if (e.month != null && e.month !== '' && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(e.month))) return null;
  for (const f of ['hours', 'overtimeHours', 'absenceHours', 'net', 'routeHours', 'days']) {
    if (e[f] != null && e[f] !== '' && !Number.isFinite(Number(e[f]))) return null;
  }
  return e;
}

// Point 40 (§3.2) : ID déterministe attendu pour un kind donné, ou ''
// si le kind n'en a pas — sert à normaliser les IDs à l'import : un
// ancien ID aléatoire restauré redeviendrait un « hérité » que les
// lectures tolèrent mais qui fausse les écritures suivantes.
function normalizedImportId(entry) {
  if (!entry || typeof entry !== 'object') return '';
  if (entry.kind === 'time' && entry.date) return `time_${entry.date}`;
  if (entry.kind === 'dep_week' && entry.weekStart) return `dep_week_${entry.weekStart}`;
  if (entry.kind === 'dep_month' && entry.month) return `dep_month_${entry.month}`;
  return '';
}

// Point 40 (§3.2) : les réglages numériques d'une sauvegarde sont
// validés avant usage — un fichier corrompu ou modifié à la main ne
// doit pas injecter un taux « abc » ou un coefficient absurde dans
// les calculs. Hors bornes ou non numérique → valeur par défaut
// (mêmes bornes que le formulaire Paramètres ; pour netCoef, celles
// de netCoef() : strictement positif et au plus 1).
function sanitizeImportedSettings(raw) {
  const out = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
  for (const k of ['rate', 'nightRate', 'gdRate', 'mealRate']) {
    // Point 41 (audit Gemini v4 §1) : Number('') et Number(null) valent 0 —
    // sans garde, un champ vide ou null d'un JSON modifié passait le test
    // « >= 0 » et écrasait le taux par 0. Valeur présente exigée, et
    // n > 0 pour rate (comme saveSettings).
    const v = out[k];
    const n = v !== '' && v != null ? Number(v) : NaN;
    out[k] = Number.isFinite(n) && (k === 'rate' ? n > 0 : n >= 0) && n <= 1000000 ? n : DEFAULT_SETTINGS[k];
  }
  const ncRaw = out.netCoef;
  const nc = ncRaw !== '' && ncRaw != null ? Number(ncRaw) : NaN;
  out.netCoef = Number.isFinite(nc) && nc > 0 && nc <= 1 ? nc : DEFAULT_SETTINGS.netCoef;
  return out;
}

function importEntryDedupKey(x) {
  if (!x || typeof x !== 'object' || !x.kind) return '';
  switch (x.kind) {
    case 'time': return x.date ? `time:${x.date}` : '';
    case 'agenda': return `agenda:${x.date || ''}|${x.title || ''}|${x.cat || ''}|${x.start || ''}`;
    case 'cibtp': return `cibtp:${x.start || ''}|${x.end || ''}|${x.days || ''}`;
    case 'cppay16': return `cppay16:${x.date || ''}|${x.net || ''}`;
    case 'payslip': return `payslip:${x.month || ''}|${x.fileName || ''}|${x.net || ''}`;
    case 'claim16': return `claim16:${x.month || ''}|${x.date || ''}|${String(x.body || '').trim()}`;
    case 'admindoc': return `admindoc:${x.date || ''}|${x.title || ''}|${x.fileName || ''}`;
    case 'site': return `site:${x.date || ''}|${x.name || ''}|${x.type || ''}|${x.fileName || ''}`;
    case 'dep_week': return x.weekStart ? `dep_week:${x.weekStart}` : '';
    case 'dep_month': return x.month ? `dep_month:${x.month}` : '';
    case 'dep_year': return x.year ? `dep_year:${x.year}` : '';
    // §7.4 : clé de repli pour les kinds inconnus/futurs (avant : aucune
    // clé → doublons à chaque réimport).
    default: return `auto:${x.kind}:${x.date || x.month || ''}|${x.title || x.name || ''}|${x.fileName || ''}|${x.start || ''}`;
  }
}

on('importFile', 'change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (!isAdmin()) { alert('Réservé à l’administrateur.'); e.target.value = ''; return; }
  try {
    let data = JSON.parse(await f.text());
    // §1.6 : sauvegarde chiffrée → demander le mot de passe.
    if (data && data.encrypted) {
      const pwd = prompt('Cette sauvegarde est chiffrée. Mot de passe :');
      if (!pwd) throw new Error('Import annulé (mot de passe requis).');
      data = JSON.parse(await decryptBackupJson(data, pwd));
    }
    if (!data || typeof data !== 'object' || (data.items !== undefined && !Array.isArray(data.items))) {
      throw new Error('Format JSON invalide');
    }
    // §7.3 : en-tête vérifié — provenance et version du format.
    if (data.app !== 'MON ESPACE PRO') {
      throw new Error("Ce fichier n'est pas une sauvegarde MON ESPACE PRO.");
    }
    if (Number(data.version) > 4) {
      throw new Error('Cette sauvegarde vient d’une version plus récente du site : mets d’abord le site à jour, puis réimporte.');
    }
    if (data.complete === false) {
      if (!confirm('⚠ Cette sauvegarde est marquée PARTIELLE (des sources avaient échoué à l’export). L’importer quand même ?')) return;
    }
    const existingByKey = new Map();
    for (const entry of items) {
      const key = importEntryDedupKey(entry);
      if (key && !existingByKey.has(key)) existingByKey.set(key, entry);
    }
    const idMap = new Map();
    const filteredItems = [];
    let rejectedEntries = 0;
    for (const rawEntry of (data.items || [])) {
      const entry = validateImportEntry(rawEntry);
      if (!entry) { rejectedEntries++; continue; }
      // Point 40 (§3.2) : normalisation de l'ID déterministe AVANT la
      // déduplication — la clé métier ne change pas, mais l'entrée
      // restaurée portera directement le bon ID, et idMap fera suivre
      // les fichiers privés rattachés à l'ancien ID.
      const rawId = entry.id ? String(entry.id) : '';
      const detId = normalizedImportId(entry);
      if (detId) entry.id = detId;
      const key = importEntryDedupKey(entry);
      const existing = key ? existingByKey.get(key) : null;
      if (existing) {
        if (rawId) idMap.set(rawId, String(existing.id));
        continue;
      }
      if (key) existingByKey.set(key, entry);
      filteredItems.push(entry);
      if (rawId) idMap.set(rawId, String(entry.id));
      else if (entry.id) idMap.set(String(entry.id), String(entry.id));
    }
    if (filteredItems.length) {
      await importItemsBatch(filteredItems, true);
    }
    // §7.2 : compteurs honnêtes — un fichier en échec n'est pas compté
    // comme restauré, et l'utilisateur sait qu'il peut relancer le même
    // fichier sans créer de doublons.
    let restoredFiles = 0;
    let failedFiles = 0;
    for (const lf of (Array.isArray(data.localFiles) ? data.localFiles : [])) {
      if (!lf || !lf.key || !lf.dataBase64) continue;
      const targetKey = idMap.get(String(lf.key)) || String(lf.key);
      if (targetKey.startsWith('shared_')) continue;
      try {
        await savePrivateFile(targetKey, base64ToFile(lf.dataBase64, lf.name, lf.type));
        restoredFiles++;
      } catch (err) {
        console.warn('Restauration du fichier privé impossible :', lf.key, err);
        failedFiles++;
      }
    }
    let restoredPlannings = 0;
    if (Array.isArray(data.sharedPlannings) && data.sharedPlannings.length) {
      const existingPlans = await getSharedPlannings().catch(() => []);
      const planKeys = new Set(existingPlans.map((pl) => `${pl.weekStart || ''}|${pl.fileName || ''}`));
      const planIds = new Set(existingPlans.map((pl) => String(pl.id)));
      for (const plan of data.sharedPlannings) {
        if (!plan || planIds.has(String(plan.id))) continue;
        const key = `${plan.weekStart || ''}|${plan.fileName || ''}`;
        if (planKeys.has(key)) continue;
        await restoreSharedEntry(sharedPlanningsRef(), plan, plan.dataBase64 || '');
        planKeys.add(key);
        restoredPlannings++;
      }
      sharedPlannings = await getSharedPlannings().catch(() => sharedPlannings);
    }
    let restoredDocs = 0;
    if (Array.isArray(data.sharedDocs) && data.sharedDocs.length) {
      const existingDocs = await getSharedDocs().catch(() => []);
      const docKeys = new Set(existingDocs.map((d) => `${d.type || ''}|${d.ref || ''}|${d.title || ''}|${d.fileName || ''}`));
      const docIds = new Set(existingDocs.map((d) => String(d.id)));
      for (const doc of data.sharedDocs) {
        if (!doc || docIds.has(String(doc.id))) continue;
        const key = `${doc.type || ''}|${doc.ref || ''}|${doc.title || ''}|${doc.fileName || ''}`;
        if (docKeys.has(key)) continue;
        await restoreSharedEntry(sharedDocsRef(), doc, doc.dataBase64 || '');
        docKeys.add(key);
        restoredDocs++;
      }
      sharedDocs = await getSharedDocs().catch(() => sharedDocs);
      sharedDocsLoaded = true;
    }
    if (Array.isArray(data.invites) && data.invites.length && typeof isAdmin === 'function' && isAdmin()) {
      const existingInvites = await getInvites().catch(() => []);
      const codes = new Set(existingInvites.map((inv) => String(inv.code || inv.id || '')));
      for (const inv of data.invites) {
        const code = String(inv?.code || inv?.id || '');
        if (!code || codes.has(code)) continue;
        const payload = { ...inv };
        delete payload.id;
        await invitesRef().doc(code).set(payload).catch(() => {});
        codes.add(code);
      }
      invites = await getInvites().catch(() => invites);
    }
    if (data.settings && typeof data.settings === 'object') {
      settings = sanitizeImportedSettings(data.settings);
      await saveSettingsToStorage(settings);
      uploadedSigDataUrl = isValidSigDataUrl(settings.savedSignatureDataUrl) ? settings.savedSignatureDataUrl : '';
      sigSource = uploadedSigDataUrl ? 'upload' : 'draw';
      setVal('rate', settings.rate);
      setVal('nightRate', settings.nightRate);
      setVal('gdRate', settings.gdRate);
      setVal('mealRate', settings.mealRate);
      // Point 34 (D11) : le champ netCoef de Paramètres doit aussi être
      // rafraîchi après un import (il l'était à l'initialisation, pas ici).
      setVal('netCoef', settings.netCoef);
    }
    items = await getAllItems();
    await deduplicateIdenticalTimeEntries().catch((err) => console.warn('Nettoyage doublons impossible :', err));
    await syncExistingPointagesWithPlanning();
    renderAll();
    alert(`Import terminé : ${filteredItems.length} données restaurées, ${restoredFiles} fichiers privés, ${restoredPlannings} plannings communs, ${restoredDocs} documents communs.${rejectedEntries ? `\n⚠ ${rejectedEntries} entrée(s) invalide(s) rejetée(s) (format non reconnu).` : ''}${failedFiles ? `\n⚠ ${failedFiles} fichier(s) privé(s) en échec : tu peux relancer le même fichier de sauvegarde, aucun doublon ne sera créé.` : ''}`);
  } catch (err) {
    console.error(err);
    alert('Fichier de sauvegarde invalide ou import impossible.');
  } finally {
    e.target.value = '';
  }
});

on('bugReportForm', 'submit', async (e) => {
  e.preventDefault();
  const type = $('bugType')?.value || 'Bug';
  const subject = $('bugSubject').value.trim();
  const desc = $('bugDescription').value.trim();
  const statusEl = $('bugReportStatus');
  const submitBtn = $('bugSubmitBtn');
  if (!subject || !desc) return;

  const setBugStatus = (msg, isErr = false) => {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.style.color = isErr ? 'var(--danger-txt)' : 'var(--peach)';
  };

  if (!window.emailjs) {
    setBugStatus("Service d'envoi indisponible (vérifie ta connexion).", true);
    return;
  }
  if (
    !EMAILJS_CONFIG.publicKey || EMAILJS_CONFIG.publicKey.startsWith('TA_') ||
    !EMAILJS_CONFIG.serviceId || EMAILJS_CONFIG.serviceId.startsWith('TON_') ||
    !EMAILJS_CONFIG.templateId || EMAILJS_CONFIG.templateId.startsWith('TON_')
  ) {
    setBugStatus('EmailJS non configuré : renseigne tes identifiants dans app.js.', true);
    return;
  }

  const isImprovement = type === 'Amélioration';
  const id = getAccountIdentity();
  const reporterEmail = userProfile?.email || currentUser?.email || 'Inconnu';
  const reporterName = [id.firstName, id.lastName].filter(Boolean).join(' ').trim();
  const reporterUid = userProfile?.uid || currentUser?.uid || '—';

  const mailSubject = `[MON ESPACE PRO — ${type}] ${subject}`;
  const mailBody = [
    isImprovement
      ? "Proposition d'amélioration envoyée depuis MON ESPACE PRO."
      : 'Signalement de bug envoyé depuis MON ESPACE PRO.',
    '',
    `Type : ${type}`,
    `Envoyé par : ${reporterName ? `${reporterName} (${reporterEmail})` : reporterEmail}`,
    `Identifiant (UID) : ${reporterUid}`,
    `Date : ${new Date().toLocaleString('fr-FR')}`,
    `URL : ${location.href}`,
    '',
    'Description :',
    desc
  ].join('\n');

  if (submitBtn) submitBtn.disabled = true;
  setBugStatus('Envoi en cours...');

  try {
    await emailjs.send(
      EMAILJS_CONFIG.serviceId,
      EMAILJS_CONFIG.templateId,
      {
        to_email: BUG_REPORT_EMAIL,
        reply_to: reporterEmail,
        subject: mailSubject,
        type,
        reporter_name: reporterName || reporterEmail,
        reporter_email: reporterEmail,
        reporter_uid: reporterUid,
        message: mailBody
      },
      { publicKey: EMAILJS_CONFIG.publicKey }
    );
    e.target.reset();
    setBugStatus('✓ Signalement envoyé ! Merci pour ton retour.');
  } catch (err) {
    console.error('Erreur EmailJS :', err);
    setBugStatus("Impossible d'envoyer le signalement pour le moment. Réessaie plus tard.", true);
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
});

/* =========================================
   INITIALISATION
   ========================================= */
async function initApp() {
  const seq = ++initAppSeq;
  try {
    // §9.1 : si Firebase n'a pas pu démarrer (CDN injoignable), message
    // explicite au lieu d'un écran figé.
    if (!window.__MEP_FIREBASE_OK) {
      alert('Le site n’a pas pu charger ses bibliothèques (connexion réseau ou service temporairement indisponible). Tes données sont intactes : vérifie ta connexion puis recharge la page.');
      return;
    }
    // §4.1 : demander un stockage local persistant (anti-purge iOS).
    requestPersistentStorage().catch(() => {});
    userProfile = await loadUserProfile();
    if (seq !== initAppSeq) return;
    applyRoleUI();
    accountTab('profile');

    settings = await loadSettings();
    if (seq !== initAppSeq) return;
    uploadedSigDataUrl = isValidSigDataUrl(settings.savedSignatureDataUrl) ? settings.savedSignatureDataUrl : '';
    sigSource = uploadedSigDataUrl ? 'upload' : 'draw';
    renderUploadedSignatureUI();
    fillLeaveIdentityIfEmpty(true);
    items = await getAllItems();
    if (seq !== initAppSeq) return;

    let dedupRemoved = 0;
    try {
      dedupRemoved = await deduplicateIdenticalTimeEntries() || 0;
    } catch (err) {
      console.warn('Nettoyage automatique des doublons impossible :', err);
    }
    if (seq !== initAppSeq) return;

    // §3.5 : rejouer les suppressions cloud en attente avant tout le reste.
    try {
      await replayPendingPrivateDeletions();
    } catch (err) {
      console.warn('Rejeu des suppressions cloud en attente impossible :', err);
    }
    if (seq !== initAppSeq) return;

    try {
      const mig = await migrateLocalPrivateFilesToCloud(items.map((x) => x.id));
      if (mig.uploaded) console.info(`Migration cloud : ${mig.uploaded} fichier(s) privé(s) local(aux) remonté(s) vers le cloud.`);
      // §3.4 : état de synchro visible dans Paramètres.
      window.__MEP_SYNC_STATUS = {
        orphans: mig.orphans?.length || 0,
        failed: mig.failed?.length || 0,
        pendingDeletions: readPendingPrivateDeletions().length
      };
    } catch (err) {
      console.warn('Migration cloud des fichiers privés locaux impossible pour le moment :', err);
    }
    if (seq !== initAppSeq) return;

    try {
      sharedPlannings = await getSharedPlannings();
    } catch (err) {
      console.warn('Impossible de charger les plannings communs :', err);
      sharedPlannings = [];
    }
    if (seq !== initAppSeq) return;

    sharedDocs = [];
    sharedDocsLoaded = false;
    sharedDocsLoadPromise = null;

    if (isAdmin()) {
      try {
        invites = await getInvites();
      } catch (err) {
        console.warn('Impossible de charger les invitations :', err);
        invites = [];
      }
    } else {
      invites = [];
    }
    if (seq !== initAppSeq) return;

    try {
      await syncExistingPointagesWithPlanning();
    } catch (err) {
      console.warn('Synchronisation des pointages avec le planning différée :', err);
    }
    if (seq !== initAppSeq) return;

    setVal('rate', settings.rate);
    setVal('nightRate', settings.nightRate);
    setVal('gdRate', settings.gdRate);
    setVal('mealRate', settings.mealRate);
    setVal('netCoef', settings.netCoef);
    updateSettingsPreview();

    const today = isoDate();
    const ym = today.slice(0, 7);
    selectedCalDate = today;
    setVal('agDate', today);
    setVal('planWeek', plusDays(mondayOf(today), 7));
    updatePlanWeekNum();
    setVal('tDate', today);
    setVal('sDate', today);
    applyReportWeek(today);
    setVal('salaryMonth', ym);
    setVal('cmpMonth', ym);
    setVal('payMonth', ym);

    setTimeEditMode(false);
    routeDefaults19();
    await autofillSiteCodeFromPlanningIfNeeded(true);
    if (seq !== initAppSeq) return;
    planTab('company');
    payTab('forecast');
    renderAll();

    const initialPlan = getPlanningForWeek(getSelectedWeekBounds().weekStartIso) || getLatestUploadedPlanning();
    if (initialPlan) {
      openPlanPdf(initialPlan.id, { scroll: false });
    } else {
      resetPlanViewer();
    }

    updateSyncStatusUI();
    // §6.2 : prévenir quand des doublons ont été mis en corbeille.
    if (dedupRemoved > 0) {
      alert(`${dedupRemoved} pointage(s) en double exact ont été retirés automatiquement. Ils sont conservés en corbeille et restaurables depuis Paramètres → État de synchronisation.`);
    }

    const initialPage = pageFromHash();
    if (initialPage) {
      goToPage(initialPage, { updateHash: false, scroll: false });
    } else {
      window.history.replaceState(null, '', '#home');
    }
  } catch (err) {
    if (seq !== initAppSeq) return;
    console.error('Erreur lors du chargement de la session :', err);
    alert(`Impossible de charger tes données pour le moment : ${err.message || err}`);
  }
}