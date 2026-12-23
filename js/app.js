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

/* =========================================
   SOCLE PARTAGÉ (TOUTES PAGES)
   ========================================= */
const payslipParseCache = new Map();

let reportEditedManually31 = false;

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

function installations30(x) { const r = x.report29; return !r ? [] : Array.isArray(r.installations) ? r.installations : [r]; }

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

// Garde de présence des fichiers sections (point 44) : la découpe charge
// 8 fichiers js/app-section-*.js après le socle. Chacun doit avoir défini sa
// fonction représentative avant l'initialisation ; si un fichier manque
// (déploiement incomplet), on affiche l'écran d'erreur d'amorçage avec son
// nom plutôt que de casser silencieusement au premier usage de sa page.
const MEP_SECTION_PROBES = [
  ['js/app-section-accueil.js', 'renderDashSalary'],
  ['js/app-section-pointages.js', 'renderTimesByWeekFolders'],
  ['js/app-section-salaires.js', 'renderSalary'],
  ['js/app-section-deplacements.js', 'renderTravel'],
  ['js/app-section-bibliotheque.js', 'renderDocs'],
  ['js/app-section-administratifs.js', 'renderAdminDocs'],
  ['js/app-section-rapports.js', 'sanitizeReportHtml'],
  ['js/app-section-parametres.js', 'renderInvites']
];
function mepMissingSectionFiles() {
  return MEP_SECTION_PROBES
    .filter(([, fnName]) => typeof window[fnName] !== 'function')
    .map(([fileName]) => fileName);
}
function showBootError(detail) {
  const el = $('bootError');
  if (!el) return;
  if (detail) {
    const detailEl = $('bootErrorDetail');
    if (detailEl) detailEl.textContent = detail;
  }
  el.classList.remove('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
  const missingSections = mepMissingSectionFiles();
  if (missingSections.length) {
    showBootError(`Fichier manquant : ${missingSections.join(', ')}. Le site ne peut pas démarrer complètement — réessaie, et si le problème persiste, signale-le.`);
    return;
  }
  checkUrlInvite();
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
