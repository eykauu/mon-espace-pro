/* =========================================
   COUCHE DONNÉES & FICHIERS (100 % FIRESTORE)
   ========================================= */
const firebaseConfig = {
  apiKey: "AIzaSyAPneqFnm1-el3SB3FBjFFETYqLkJavsSE",
  authDomain: "monespacepro-7d60b.firebaseapp.com",
  projectId: "monespacepro-7d60b",
  storageBucket: "monespacepro-7d60b.firebasestorage.app",
  messagingSenderId: "633229817507",
  appId: "1:633229817507:web:40774c49cbc84e7cb17116"
};

// §9.1 (rapport 2026-12-23) : garde d'amorçage. Si le CDN Firebase ne charge
// pas, on ne laisse pas tout le code mourir sans message : on pose un drapeau
// que l'écran d'accueil transforme en message explicite avec bouton Réessayer.
let auth = null;
let firestore = null;
window.__MEP_FIREBASE_OK = false;
try {
  if (!window.firebase || typeof firebase.initializeApp !== 'function') {
    throw new Error('Bibliothèque Firebase introuvable (CDN injoignable).');
  }
  firebase.initializeApp(firebaseConfig);
  auth = firebase.auth();
  firestore = firebase.firestore();
  window.__MEP_FIREBASE_OK = true;
  // §2.4 : persistance hors-ligne Firestore (cache local + file d'écriture).
  // Échec toléré (Safari privé, multi-onglets…) : l'app continue en ligne.
  try {
    firestore
      .enablePersistence({ synchronizeTabs: true })
      .then(() => true)
      .catch((err) => {
        console.warn('Persistance hors-ligne Firestore non activée :', err && err.code);
        return false;
      });
  } catch (err) {
    console.warn('Persistance hors-ligne Firestore indisponible :', err);
  }
} catch (err) {
  console.error('Démarrage Firebase impossible :', err);
}

const DEFAULT_SETTINGS = {
  rate: 14.4884,
  nightRate: 50,
  gdRate: 84,
  mealRate: 17,
  annualTarget: 1607,
  netCoef: 0.75,
  netCoefSince: '',
  annualPeriods: {},
  cibtpAllowances: {},
  customTasks30: [],
  savedSignatureDataUrl: ''
};

// CONTRAT (découpe) : currentUser est déclaré ici, dans db.js, mais il est
// ASSIGNÉ depuis js/app.js (gestionnaire auth.onAuthStateChanged). Ne pas
// supprimer ni renommer cette déclaration : sans elle, l'assignation dans
// app.js lèverait une ReferenceError et l'authentification casserait.
let currentUser = null;

function requireCurrentUser() {
  if (!currentUser || !currentUser.uid) {
    throw new Error('Session expirée. Reconnecte-toi pour continuer.');
  }
  return currentUser;
}

/* =========================================
   PROFIL & RÔLES UTILISATEUR (users/{uid})
   ========================================= */
function userProfileRef(uid) {
  const resolvedUid = uid || requireCurrentUser().uid;
  return firestore.collection('users').doc(resolvedUid);
}

async function loadUserProfile() {
  const user = requireCurrentUser();
  const ref = userProfileRef(user.uid);
  const snap = await ref.get();
  if (snap.exists) {
    const data = snap.data();
    return {
      uid: user.uid,
      email: user.email || data.email || '',
      role: data.role || 'user',
      inviteCode: data.inviteCode || '',
      createdAt: data.createdAt || null
    };
  }
  const initialProfile = {
    email: user.email || '',
    role: 'user',
    createdAt: new Date().toISOString()
  };
  await ref.set(initialProfile);
  return { uid: user.uid, ...initialProfile };
}

async function createUserProfileWithInvite(uid, email, inviteCode) {
  const profile = {
    email: email || '',
    role: 'user',
    inviteCode: String(inviteCode || '').trim().toUpperCase(),
    createdAt: new Date().toISOString()
  };
  await userProfileRef(uid).set(profile);
  return { uid, ...profile };
}

/* =========================================
   CODES & LIENS D'INVITATION (invites/{code})
   ========================================= */
function invitesRef() {
  return firestore.collection('invites');
}

function generateInviteCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let part = '';
  for (let i = 0; i < bytes.length; i++) {
    part += chars.charAt(bytes[i] % chars.length);
  }
  return `MEP-${part}`;
}

async function createInvite(note = '') {
  const user = requireCurrentUser();
  const code = generateInviteCode();
  const payload = {
    code,
    note: String(note || '').trim().slice(0, 80),
    used: false,
    createdBy: user.email || '',
    createdByUid: user.uid,
    createdAt: new Date().toISOString()
  };
  await invitesRef().doc(code).set(payload);
  return payload;
}

async function getInvites() {
  const snap = await invitesRef().orderBy('createdAt', 'desc').get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

async function checkInviteCode(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return { valid: false, reason: "Saisis un code d'invitation." };
  const snap = await invitesRef().doc(code).get();
  if (!snap.exists) return { valid: false, reason: "Code d'invitation introuvable." };
  const data = snap.data();
  if (data.used) return { valid: false, reason: "Ce code d'invitation a déjà été utilisé." };
  return { valid: true, code, invite: data };
}

async function consumeInviteCode(rawCode, uid, email) {
  const code = String(rawCode || '').trim().toUpperCase();
  const ref = invitesRef().doc(code);
  await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new Error("Code d'invitation introuvable.");
    }
    if (snap.data().used) {
      throw new Error("Ce code d'invitation a déjà été utilisé.");
    }
    tx.update(ref, {
      used: true,
      usedBy: uid,
      usedByEmail: email || '',
      usedAt: new Date().toISOString()
    });
  });
}

async function deleteInvite(code) {
  await invitesRef().doc(String(code)).delete();
}

/* =========================================
   DONNÉES PRIVÉES UTILISATEUR
   ========================================= */
function userItemsRef() {
  return firestore.collection('users').doc(requireCurrentUser().uid).collection('items');
}

function userSettingsRef() {
  return firestore.collection('users').doc(requireCurrentUser().uid).collection('config').doc('settings');
}

async function getAllItems() {
  const snap = await userItemsRef().get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

// §2.1 : relecture ciblée — après une écriture, on ne relit que le kind
// touché au lieu de toute la collection (coût et lenteur croissants sinon).
async function getItemsByKind(kind) {
  const snap = await userItemsRef().where('kind', '==', String(kind)).get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

async function saveItem(item) {
  const data = { ...item };
  delete data.id;
  const docRef = await userItemsRef().add(data);
  return docRef.id;
}

async function updateItem(id, partial) {
  const data = { ...partial };
  delete data.id;
  await userItemsRef().doc(String(id)).set(data, { merge: true });
}

// Point 40 (§2.1) : écriture COMPLÈTE sans fusion — lors d'une
// migration d'ID (relogement d'un pointage déplacé), le document
// cible ne doit conserver aucun champ résiduel de l'ancien occupant.
async function replaceItem(id, data) {
  const payload = { ...data };
  delete payload.id;
  await userItemsRef().doc(String(id)).set(payload);
}

async function deleteItem(id) {
  await userItemsRef().doc(String(id)).delete();
}

async function deleteItemsBatch(ids) {
  const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
  for (let i = 0; i < list.length; i += 400) {
    const batch = firestore.batch();
    for (const id of list.slice(i, i + 400)) {
      batch.delete(userItemsRef().doc(String(id)));
    }
    await batch.commit();
  }
}

async function importItemsBatch(entries, preserveIds = false) {
  const list = Array.isArray(entries) ? entries : [];
  for (let i = 0; i < list.length; i += 400) {
    const batch = firestore.batch();
    for (const raw of list.slice(i, i + 400)) {
      const data = { ...raw };
      const id = preserveIds ? data.id : null;
      delete data.id;
      if (id) {
        batch.set(userItemsRef().doc(String(id)), data, { merge: true });
      } else {
        batch.set(userItemsRef().doc(), data);
      }
    }
    await batch.commit();
  }
}

async function loadSettings() {
  const doc = await userSettingsRef().get();
  if (doc.exists) return { ...DEFAULT_SETTINGS, ...doc.data() };
  return { ...DEFAULT_SETTINGS };
}

async function saveSettingsToStorage(newSettings) {
  // §2.6 : merge pour ne pas écraser les champs écrits depuis un autre
  // appareil (cumul annuel mis à jour sur l'iPhone, réglage changé sur PC…).
  await userSettingsRef().set(newSettings, { merge: true });
}

// Point 34 (A4) : réinitialiser une période du compteur annuel exige un
// FieldValue.delete() explicite — avec le merge profond de
// saveSettingsToStorage, fusionner {} dans annualPeriods.<année> ne
// supprime ni base, ni date, ni source : l'ancien cumul revenait au
// rechargement suivant.
async function deleteAnnualPeriodFromCloud(year) {
  await userSettingsRef().set(
    { annualPeriods: { [String(year)]: firebase.firestore.FieldValue.delete() } },
    { merge: true }
  );
}

function annualPeriodYearForDate(isoDateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDateStr || ''))) return null;
  const y = Number(isoDateStr.slice(0, 4));
  const m = Number(isoDateStr.slice(5, 7));
  return m < 10 ? y - 1 : y;
}

async function saveAnnualCumulIfNewer(currentSettings, { base, date, source = 'pdf', force = false }) {
  const numBase = Number(base);
  const periodYear = annualPeriodYearForDate(date);
  if (!Number.isFinite(numBase) || numBase < 0 || periodYear === null) {
    return { updated: false, reason: 'invalid', settings: currentSettings };
  }

  const entry = {
    base: Math.round(numBase * 100) / 100,
    date,
    source,
    updatedAt: new Date().toISOString()
  };

  // §2.6 : transaction sur le document réglages — on relit la version cloud
  // la plus fraîche au lieu de repartir de l'objet en mémoire (périmé si un
  // autre appareil a écrit entre-temps). §5.5 : `force` permet d'écraser un
  // cumul plus récent après confirmation explicite de l'utilisateur.
  let outcome = null;
  await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(userSettingsRef());
    const cloud = snap.exists ? snap.data() : {};
    const periods = { ...(cloud.annualPeriods || {}) };
    const existing = periods[periodYear];
    if (!force && existing && existing.date && existing.date > date) {
      outcome = { updated: false, reason: 'older', periodYear, existing };
      return;
    }
    periods[periodYear] = entry;
    tx.set(userSettingsRef(), { annualPeriods: periods }, { merge: true });
    outcome = { updated: true, reason: 'saved', periodYear, entry };
  });

  if (!outcome || !outcome.updated) {
    return { ...(outcome || { updated: false, reason: 'invalid' }), settings: currentSettings };
  }
  const nextSettings = {
    ...currentSettings,
    annualPeriods: { ...(currentSettings.annualPeriods || {}), [periodYear]: entry }
  };
  return { ...outcome, settings: nextSettings };
}

/* =========================================
   OUTILS PDF / BASE64 (FIRESTORE CHUNKS)
   ========================================= */
// §2.2 : un champ texte Firestore est limité à 1 048 487 octets. Un chunk de
// 500 000 caractères base64 (ASCII = 1 octet/car.) reste à ~50 % de la limite.
// NE JAMAIS dépasser ~700 000 ici : au-delà, les écritures des gros fichiers
// échoueraient avec INVALID_ARGUMENT, uniquement sur les gros fichiers.
const PDF_CHUNK_SIZE = 500000; // Multiple de 4 pour décodage indépendant par bloc
const inFlightSharedFiles = new Map();

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function decodeBase64Block(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function base64ChunksToFile(chunks, fileName = 'document', fileType = 'application/pdf') {
  const list = Array.isArray(chunks) ? chunks.filter(Boolean) : [String(chunks || '')];
  const canDecodeIndividually = list.length > 1 && list.every((c, i) => i === list.length - 1 || c.length % 4 === 0);
  const parts = canDecodeIndividually
    ? list.map(decodeBase64Block)
    : [decodeBase64Block(list.join(''))];
  return new File(parts, fileName, { type: fileType || 'application/octet-stream' });
}

function base64ChunksToPdfFile(chunks, fileName = 'document.pdf') {
  return base64ChunksToFile(chunks, fileName, 'application/pdf');
}

async function uploadPdfChunks(docRef, chunks, collName = 'chunks') {
  for (let i = 0; i < chunks.length; i += 4) {
    await Promise.all(
      chunks.slice(i, i + 4).map((data, offset) => {
        const idx = i + offset;
        return docRef.collection(collName).doc(String(idx).padStart(4, '0')).set({
          index: idx,
          data
        });
      })
    );
  }
}

async function deleteChunkCollection(docRef, collName) {
  const snap = await docRef.collection(collName).get();
  const refs = snap.docs.map((d) => d.ref);
  for (let i = 0; i < refs.length; i += 450) {
    const batch = firestore.batch();
    refs.slice(i, i + 450).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

// §3.2 : empreinte de contenu (SHA-256 si disponible, repli FNV-1a 64 bits).
// C'est elle — et plus le couple nom+taille — qui identifie un fichier.
async function computeFileHash(file) {
  try {
    const buf = await file.arrayBuffer();
    if (window.crypto?.subtle?.digest) {
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return 'sha256:' + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x1000193;
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i++) {
      h1 = Math.imul(h1 ^ bytes[i], 0x01000193) >>> 0;
      h2 = Math.imul(h2 + bytes[i], 0x85ebca6b) >>> 0;
    }
    return `fnv:${h1.toString(16)}-${h2.toString(16)}-${bytes.length}`;
  } catch (err) {
    return null;
  }
}

async function deleteDocWithChunks(docRef) {
  const chunksSnap = await docRef.collection('chunks').get();
  const refs = chunksSnap.docs.map((d) => d.ref);
  refs.push(docRef);
  for (let i = 0; i < refs.length; i += 450) {
    const batch = firestore.batch();
    refs.slice(i, i + 450).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

async function getSharedFileCached(collectionRef, cacheKey, docId, fileName) {
  const cached = await getLocalPdf(cacheKey).catch(() => null);
  if (cached) return cached;
  if (inFlightSharedFiles.has(cacheKey)) return inFlightSharedFiles.get(cacheKey);

  const req = (async () => {
    const snap = await collectionRef
      .doc(String(docId))
      .collection('chunks')
      .orderBy('index', 'asc')
      .get();

    if (snap.empty) return null;

    const chunks = snap.docs.map((d) => d.data().data || '');
    const pdfFile = base64ChunksToPdfFile(chunks, fileName);
    await saveLocalPdf(cacheKey, pdfFile).catch(() => {});
    return pdfFile;
  })().finally(() => {
    inFlightSharedFiles.delete(cacheKey);
  });

  inFlightSharedFiles.set(cacheKey, req);
  return req;
}

/* =========================================
   ESPACE COMMUN : PLANNINGS (FIRESTORE CHUNKS)
   ========================================= */
function sharedPlanningsRef() {
  return firestore.collection('shared_plannings');
}

async function getSharedPlannings() {
  const snap = await sharedPlanningsRef().orderBy('weekStart', 'desc').get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

async function publishSharedPlanning({ weekStart, weekLabel, fileName, pages, file }) {
  const user = requireCurrentUser();
  const base64 = await fileToBase64(file);
  const chunks = [];
  for (let i = 0; i < base64.length; i += PDF_CHUNK_SIZE) {
    chunks.push(base64.slice(i, i + PDF_CHUNK_SIZE));
  }

  const payload = {
    weekStart,
    weekLabel,
    fileName,
    pages: Number(pages) || 0,
    size: Number(file.size) || 0,
    chunkCount: chunks.length,
    publishedBy: user.email || '',
    publishedByUid: user.uid,
    createdAt: new Date().toISOString()
  };

  const docRef = sharedPlanningsRef().doc();
  try {
    await uploadPdfChunks(docRef, chunks);
    await docRef.set(payload);
  } catch (err) {
    await deleteDocWithChunks(docRef).catch(() => {});
    throw err;
  }

  await saveLocalPdf(`shared_${docRef.id}`, file).catch(() => {});
  return { id: docRef.id, ...payload };
}

async function getSharedPlanningFile(planId, fileName = 'planning.pdf') {
  return getSharedFileCached(sharedPlanningsRef(), `shared_${planId}`, planId, fileName);
}

async function deleteSharedPlanning(plan) {
  await deleteDocWithChunks(sharedPlanningsRef().doc(String(plan.id)));
  await deleteLocalPdf(`shared_${plan.id}`).catch(() => {});
}

/* =========================================
   ESPACE COMMUN : BIBLE TECHNIQUE (FIRESTORE CHUNKS)
   ========================================= */
function sharedDocsRef() {
  return firestore.collection('shared_docs');
}

async function getSharedDocs() {
  const snap = await sharedDocsRef().orderBy('createdAt', 'desc').get();
  // Point 40 (§2.2a) : les documents publiés avant le point 38 peuvent
  // encore stocker un texte en NFD — normalisation NFC à la lecture,
  // pour que les index de recherche restent alignés sur le texte
  // découpé (même protection que la NFC à l'extraction, point 38).
  return snap.docs.map((doc) => {
    const data = { id: doc.id, ...doc.data() };
    if (typeof data.text === 'string') data.text = data.text.normalize('NFC');
    return data;
  });
}

async function publishSharedDoc({ type, ref, title, keys, text, pages, file }) {
  const user = requireCurrentUser();
  const chunks = [];
  if (file) {
    const base64 = await fileToBase64(file);
    for (let i = 0; i < base64.length; i += PDF_CHUNK_SIZE) {
      chunks.push(base64.slice(i, i + PDF_CHUNK_SIZE));
    }
  }

  const payload = {
    type,
    ref,
    title,
    keys: keys || '',
    // §2.2 : troncature à 300 000 caractères (le texte accentué coûte 2-3
    // octets/caractère en UTF-8 ; 400 000 caractères pouvaient dépasser 1 Mo).
    text: String(text || '').slice(0, 300000),
    fileName: file ? file.name : '',
    pages: Number(pages) || 0,
    size: file ? (Number(file.size) || 0) : 0,
    chunkCount: chunks.length,
    hasPdf: Boolean(file),
    publishedBy: user.email || '',
    publishedByUid: user.uid,
    createdAt: new Date().toISOString()
  };

  const docRef = sharedDocsRef().doc();
  try {
    if (chunks.length) {
      await uploadPdfChunks(docRef, chunks);
    }
    await docRef.set(payload);
  } catch (err) {
    await deleteDocWithChunks(docRef).catch(() => {});
    throw err;
  }

  if (file) {
    await saveLocalPdf(`shared_doc_${docRef.id}`, file).catch(() => {});
  }
  return { id: docRef.id, ...payload };
}

async function getSharedDocFile(docId, fileName = 'document.pdf') {
  return getSharedFileCached(sharedDocsRef(), `shared_doc_${docId}`, docId, fileName);
}

async function deleteSharedDoc(doc) {
  await deleteDocWithChunks(sharedDocsRef().doc(String(doc.id)));
  await deleteLocalPdf(`shared_doc_${doc.id}`).catch(() => {});
}

/* =========================================
   FICHIERS PRIVÉS UTILISATEUR (CLOUD FIRESTORE CHUNKS)
   users/{uid}/private_files/{itemId} + sous-collections de chunks.
   §3.1 : chaque envoi écrit ses chunks sous une NOUVELLE sous-collection
   versionnée (chunks_v{n}) ; les métadonnées ne basculent qu'après succès
   complet, puis l'ancienne version est supprimée. Un échec réseau ne peut
   donc plus détruire la copie cloud saine. Les anciennes données (chunks
   dans la sous-collection 'chunks', sans champ version) restent lisibles.
   Le navigateur ne garde qu'un cache local (IndexedDB ci-dessous).
   ========================================= */
function userPrivateFilesRef() {
  return firestore.collection('users').doc(requireCurrentUser().uid).collection('private_files');
}

function privateFileRef(itemId) {
  return userPrivateFilesRef().doc(String(itemId));
}

const inFlightPrivateFiles = new Map();
// §3.7 : verrou d'envoi par item — deux envois concurrents du même fichier
// ne peuvent plus s'entrelacer chunk à chunk.
const privateUploadChains = new Map();

// Point 38 (§2.3) : verrous d'envoi et téléchargements en vol sont isolés
// par utilisateur — deux comptes sur le même appareil ne doivent pas se
// renvoyer le fichier privé l'un de l'autre pour un même itemId.
function privateFileScopedKey(itemId) {
  return `${currentUser?.uid || ''}:${String(itemId)}`;
}
function withPrivateUploadLock(itemId, fn) {
  const key = privateFileScopedKey(itemId);
  const prev = privateUploadChains.get(key) || Promise.resolve();
  const run = prev.catch(() => {}).then(fn);
  privateUploadChains.set(key, run);
  run.finally(() => {
    if (privateUploadChains.get(key) === run) privateUploadChains.delete(key);
  });
  return run;
}

async function uploadPrivateFileToCloud(itemId, file) {
  return withPrivateUploadLock(itemId, async () => {
    const base64 = await fileToBase64(file);
    const chunks = [];
    for (let i = 0; i < base64.length; i += PDF_CHUNK_SIZE) {
      chunks.push(base64.slice(i, i + PDF_CHUNK_SIZE));
    }
    const hash = await computeFileHash(file);
    const docRef = privateFileRef(itemId);
    const existing = await getPrivateFileMeta(itemId).catch(() => null);
    const version = (Number(existing?.version) || 0) + 1;
    const collName = `chunks_v${version}`;
    const payload = {
      fileName: file.name || 'fichier',
      type: file.type || 'application/octet-stream',
      size: Number(file.size) || 0,
      chunkCount: chunks.length,
      chunkColl: collName,
      version,
      hash: hash || '',
      updatedAt: new Date().toISOString()
    };
    try {
      if (chunks.length) await uploadPdfChunks(docRef, chunks, collName);
      // Bascule seulement une fois les nouveaux chunks complets.
      await docRef.set(payload);
    } catch (err) {
      // On nettoie UNIQUEMENT la nouvelle version partielle ; l'ancienne
      // copie cloud reste intacte (§3.1).
      await deleteChunkCollection(docRef, collName).catch(() => {});
      throw err;
    }
    // Succès : supprimer les anciennes versions de chunks.
    const oldColls = new Set(['chunks']);
    if (existing?.chunkColl) oldColls.add(existing.chunkColl);
    oldColls.delete(collName);
    for (const old of oldColls) {
      await deleteChunkCollection(docRef, old).catch(() => {});
    }
    return { id: String(itemId), ...payload };
  });
}

async function getPrivateFileMeta(itemId) {
  const snap = await privateFileRef(itemId).get();
  return snap.exists ? { id: snap.id, ...snap.data() } : null;
}

async function listPrivateFilesMeta() {
  const snap = await userPrivateFilesRef().get();
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

async function getPrivateFileBase64(itemId) {
  const meta = await getPrivateFileMeta(itemId).catch(() => null);
  const collName = meta?.chunkColl || 'chunks';
  const snap = await privateFileRef(itemId)
    .collection(collName)
    .orderBy('index', 'asc')
    .get();
  return snap.docs.map((d) => d.data().data || '').join('');
}

async function downloadPrivateFileFromCloud(itemId, meta) {
  const info = meta || (await getPrivateFileMeta(itemId));
  if (!info) return null;
  const snap = await privateFileRef(itemId)
    .collection(info.chunkColl || 'chunks')
    .orderBy('index', 'asc')
    .get();
  if (snap.empty) return null;
  const chunks = snap.docs.map((d) => d.data().data || '');
  return base64ChunksToFile(chunks, info.fileName || 'fichier', info.type || 'application/octet-stream');
}

// Enregistrement complet d'un fichier privé : cache local d'abord (aucune
// perte si le cloud échoue), puis envoi cloud. Lève l'erreur cloud seulement
// après avoir sécurisé la copie locale.
async function savePrivateFile(itemId, file) {
  await saveLocalPdf(itemId, file);
  await uploadPrivateFileToCloud(itemId, file);
}

// Lecture d'un fichier privé : le cloud fait foi. Le cache local n'est
// utilisé que si son empreinte (§3.2) correspond aux métadonnées cloud,
// ou si le fichier n'existe pas encore dans le cloud (ancien fichier local
// en attente de migration).
async function getPrivateFile(itemId) {
  const cached = await getLocalPdf(itemId).catch(() => null);
  let meta = null;
  try {
    meta = await getPrivateFileMeta(itemId);
  } catch (err) {
    console.warn('Métadonnées cloud du fichier privé inaccessibles :', err);
  }
  if (!meta) return cached;
  if (cached) {
    if (meta.hash) {
      const cachedMeta = await getLocalFileMeta(itemId).catch(() => null);
      if (cachedMeta?.hash && cachedMeta.hash === meta.hash) return cached;
      const cachedHash = await computeFileHash(cached);
      if (cachedHash && cachedHash === meta.hash) return cached;
    } else if (cached.name === meta.fileName && Number(cached.size) === Number(meta.size)) {
      return cached; // métadonnées anciennes, sans empreinte : repli nom+taille
    }
  }
  const key = privateFileScopedKey(itemId);
  if (inFlightPrivateFiles.has(key)) return inFlightPrivateFiles.get(key);
  const req = (async () => {
    const file = await downloadPrivateFileFromCloud(itemId, meta);
    if (file) await saveLocalPdf(itemId, file).catch(() => {});
    return file || cached;
  })().finally(() => {
    inFlightPrivateFiles.delete(key);
  });
  inFlightPrivateFiles.set(key, req);
  return req;
}

// §3.5 : la suppression cloud n'est plus avalée en silence. Si elle échoue,
// l'item est mis en file de suppressions à rejouer au prochain démarrage
// connecté, et l'appelant est prévenu (cloudDeleted: false).
function pendingPrivateDeletionsKey() {
  return `mep_pending_privdel_${currentUser?.uid || ''}`;
}
function readPendingPrivateDeletions() {
  try {
    const list = JSON.parse(localStorage.getItem(pendingPrivateDeletionsKey()) || '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch (err) {
    return [];
  }
}
function writePendingPrivateDeletions(list) {
  try {
    localStorage.setItem(pendingPrivateDeletionsKey(), JSON.stringify([...new Set(list)]));
  } catch (err) { /* stockage plein : la suppression locale reste faite */ }
}

async function deletePrivateCloudFile(itemId) {
  const docRef = privateFileRef(itemId);
  const meta = await getPrivateFileMeta(itemId).catch(() => null);
  const colls = new Set(['chunks']);
  if (meta?.chunkColl) colls.add(meta.chunkColl);
  // Point 34 (D9) : si la collection versionnée réellement utilisée est
  // inconnue (métadonnées illisibles ou anciennes, sans chunkColl), on
  // sonde chunks_v1, chunks_v2, … — les versions sont contiguës par
  // construction (chaque envoi incrémente d'une unité) — et on purge
  // aussi celles qui contiennent encore des blocs, pour ne pas laisser
  // de chunks orphelins dans Firestore. Arrêt après 2 versions vides
  // au-delà de la plus haute version connue ou trouvée (plafond 60).
  let highest = Number(meta?.version) || 0;
  let emptyBeyond = 0;
  for (let v = 1; v <= 60 && emptyBeyond < 2; v++) {
    const name = `chunks_v${v}`;
    if (colls.has(name)) { highest = Math.max(highest, v); continue; }
    const probe = await docRef.collection(name).limit(1).get().catch(() => null);
    if (probe && !probe.empty) {
      colls.add(name);
      highest = v;
      emptyBeyond = 0;
    } else if (v > highest) {
      emptyBeyond++;
    }
  }
  for (const coll of colls) {
    await deleteChunkCollection(docRef, coll);
  }
  await docRef.delete();
}

async function deletePrivateFile(itemId) {
  let cloudDeleted = true;
  try {
    await deletePrivateCloudFile(itemId);
    writePendingPrivateDeletions(readPendingPrivateDeletions().filter((x) => x !== String(itemId)));
  } catch (err) {
    cloudDeleted = false;
    console.warn('Suppression cloud du fichier privé à retenter :', err);
    writePendingPrivateDeletions([...readPendingPrivateDeletions(), String(itemId)]);
  }
  await deleteLocalPdf(itemId).catch(() => {});
  return { cloudDeleted };
}

async function replayPendingPrivateDeletions() {
  const pending = readPendingPrivateDeletions();
  if (!pending.length) return { resolved: 0, remaining: 0 };
  const remaining = [];
  for (const itemId of pending) {
    try {
      await deletePrivateCloudFile(itemId);
    } catch (err) {
      remaining.push(itemId);
    }
  }
  writePendingPrivateDeletions(remaining);
  return { resolved: pending.length - remaining.length, remaining: remaining.length };
}

// Migration des anciens fichiers locaux vers le cloud (§3.3/§3.4) :
// - marqueur persistant « migration v1 faite » par compte ;
// - contrôle léger via l'index local (nom/taille/empreinte, sans relire
//   les Blob) : après la première passe, un démarrage ne relit plus les
//   contenus, il compare seulement les empreintes connues ;
// - les fichiers dont l'élément n'existe plus sont signalés (orphans),
//   jamais supprimés en silence.
async function migrateLocalPrivateFilesToCloud(validItemIds = null) {
  const valid = validItemIds ? new Set([...validItemIds].map(String)) : null;
  const uid = currentUser?.uid || '';
  const markerKey = `mep_privmig_v1_${uid}`;
  const cloudStateKey = `mep_privmig_cloud_${uid}`;
  let cloudState = {};
  try { cloudState = JSON.parse(localStorage.getItem(cloudStateKey) || '{}') || {}; } catch (err) { cloudState = {}; }
  const markerDone = (() => { try { return localStorage.getItem(markerKey) === '1'; } catch (err) { return false; } })();

  let scan = listLocalFileIndexEntries();
  let legacyFiles = null;
  // Point 34 (A3) : l'index léger ne doit plus court-circuiter le balayage
  // complet. Avant, un index non vide — ne serait-ce qu'avec un seul
  // fichier partagé shared_* — empêchait tout recours à listLocalFiles(),
  // et les anciens fichiers privés enregistrés avant l'index (donc absents
  // de l'index) n'étaient jamais vus, donc jamais migrés. On compare
  // désormais les clés réellement présentes en IndexedDB (getAllKeys,
  // sans charger les Blob) à celles de l'index, et on complète le scan
  // avec les fichiers manquants.
  let idbKeys = [];
  try { idbKeys = await listLocalFileKeys(); } catch (err) { idbKeys = []; }
  const indexKeys = new Set(scan.map((e) => String(e?.key || '')));
  // Point 40 (§3.1) : les clés d'un AUTRE compte (u_<autreUid>_*) et
  // les clés partagées (shared_*) ne doivent pas déclencher la
  // relecture complète des Blob à chaque démarrage — elles ne seront
  // jamais dans l'index du compte actif, donc « manquantes » en
  // permanence, et listLocalFiles() rechargeait tout, pour rien.
  const missingKeys = idbKeys.filter((k) => {
    if (!k || indexKeys.has(k)) return false;
    if (k.startsWith('shared_')) return false;
    if (k.startsWith('u_') && !(uid && k.startsWith(`u_${uid}_`))) return false;
    return true;
  });
  if (!scan.length || missingKeys.length) {
    legacyFiles = await listLocalFiles();
    const known = new Set(indexKeys);
    for (const e of legacyFiles) {
      const k = String(e?.id || '');
      if (!k || known.has(k)) continue;
      known.add(k);
      scan.push({
        key: k,
        meta: { name: e?.file?.name || e?.name || '', size: e?.file?.size || 0, hash: e?.hash || null }
      });
    }
  }

  let uploaded = 0;
  let already = 0;
  let skipped = 0;
  const orphans = [];
  const failed = [];
  for (const entry of scan) {
    const rawKey = String(entry?.key || '');
    if (!rawKey || rawKey.startsWith('shared_')) continue;
    let key = rawKey;
    if (uid && rawKey.startsWith(`u_${uid}_`)) key = rawKey.slice(uid.length + 3);
    else if (rawKey.startsWith('u_')) { skipped++; continue; }
    if (valid && !valid.has(key)) { orphans.push(key); continue; }
    const localHash = entry.meta?.hash || null;
    if (markerDone && localHash && cloudState[key] === localHash) { already++; continue; }
    try {
      const meta = await getPrivateFileMeta(key).catch(() => null);
      if (meta?.hash && localHash && meta.hash === localHash) {
        cloudState[key] = localHash;
        already++;
        continue;
      }
      if (meta && !meta.hash && meta.fileName === entry.meta?.name && Number(meta.size) === Number(entry.meta?.size)) {
        cloudState[key] = localHash || 'legacy';
        already++;
        continue;
      }
      const file = legacyFiles
        ? (legacyFiles.find((e) => String(e?.id || '') === rawKey)?.file || null)
        : await getLocalPdf(key);
      if (!file) { skipped++; continue; }
      const up = await uploadPrivateFileToCloud(key, file);
      cloudState[key] = up.hash || localHash;
      uploaded++;
    } catch (err) {
      console.warn(`Migration cloud du fichier privé ${key} impossible pour le moment :`, err);
      failed.push(key);
      skipped++;
    }
  }
  try {
    localStorage.setItem(cloudStateKey, JSON.stringify(cloudState));
    if (!failed.length) localStorage.setItem(markerKey, '1');
  } catch (err) { /* index seulement : la passe suivante refera le contrôle */ }
  return { uploaded, already, skipped, orphans, failed, total: scan.length };
}

// §4.1 : demander un stockage persistant (limite la purge iOS/Safari) et
// permettre d'afficher l'occupation locale dans Paramètres.
async function requestPersistentStorage() {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch (err) { /* navigateur sans API : on continue */ }
  return false;
}

async function getLocalStorageEstimate() {
  try {
    if (navigator.storage?.estimate) return await navigator.storage.estimate();
  } catch (err) { /* idem */ }
  return null;
}

/* =========================================
   STOCKAGE LOCAL DES FICHIERS PRIVÉS & CACHE (PDF / PHOTOS)
   ========================================= */
const PDF_DB_NAME = 'monEspaceProPdfs_v1';
const PDF_STORE = 'pdfs';
let localPdfDbPromise = null;

function resolveLocalPdfKeys(docId) {
  const raw = String(docId || '');
  if (raw.startsWith('shared_')) {
    return { primary: raw, legacy: null };
  }
  const uid = currentUser?.uid || '';
  if (!uid) return { primary: raw, legacy: null };
  return { primary: `u_${uid}_${raw}`, legacy: raw };
}

function openLocalPdfDB() {
  if (localPdfDbPromise) return localPdfDbPromise;
  localPdfDbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      localPdfDbPromise = null;
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(PDF_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(PDF_STORE)) {
        req.result.createObjectStore(PDF_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => { localPdfDbPromise = null; };
      db.onversionchange = () => {
        db.close();
        localPdfDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      localPdfDbPromise = null;
      reject(req.error);
    };
  });
  return localPdfDbPromise;
}

// §3.3/§4.2 : index léger des fichiers locaux (nom, taille, empreinte,
// date) en localStorage — il permet les contrôles de migration/synchro
// SANS relire les Blob depuis IndexedDB à chaque démarrage.
function localFileIndexStorageKey() {
  return `mep_local_file_index_${currentUser?.uid || ''}`;
}

// Point 38 (§2.3) : les fichiers partagés (clés shared_*) sont communs à
// tous les comptes de l'appareil (même cache IndexedDB) — leur index
// léger vit donc dans une clé localStorage DÉDIÉE, commune aux comptes,
// et non plus dans l'index par utilisateur : pruneSharedLocalCache ne
// dépend plus du compte connecté. Les entrées shared_* déjà présentes
// dans un index de compte sont migrées à la première écriture et restent
// lues en attendant (comportement mono-compte inchangé).
const SHARED_FILE_INDEX_KEY = 'mep_shared_file_index';
function readSharedFileIndex() {
  try {
    const raw = JSON.parse(localStorage.getItem(SHARED_FILE_INDEX_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (err) {
    return {};
  }
}
function writeSharedFileIndex(index) {
  try {
    localStorage.setItem(SHARED_FILE_INDEX_KEY, JSON.stringify(index));
  } catch (err) { /* index perdu = simple re-contrôle au prochain passage */ }
}
function isSharedFileKey(storageKey) {
  return String(storageKey || '').startsWith('shared_');
}
function readLocalFileIndex() {
  try {
    const raw = JSON.parse(localStorage.getItem(localFileIndexStorageKey()) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch (err) {
    return {};
  }
}
function writeLocalFileIndex(index) {
  try {
    localStorage.setItem(localFileIndexStorageKey(), JSON.stringify(index));
  } catch (err) { /* index perdu = simple re-contrôle au prochain passage */ }
}
function indexLocalFile(storageKey, meta) {
  if (isSharedFileKey(storageKey)) {
    const shared = readSharedFileIndex();
    shared[storageKey] = meta;
    writeSharedFileIndex(shared);
    // Migration douce : l'entrée héritée quitte l'index du compte.
    const own = readLocalFileIndex();
    if (storageKey in own) {
      delete own[storageKey];
      writeLocalFileIndex(own);
    }
    return;
  }
  const index = readLocalFileIndex();
  index[storageKey] = meta;
  writeLocalFileIndex(index);
}
function unindexLocalFile(storageKey) {
  if (isSharedFileKey(storageKey)) {
    const shared = readSharedFileIndex();
    if (storageKey in shared) {
      delete shared[storageKey];
      writeSharedFileIndex(shared);
    }
  }
  const index = readLocalFileIndex();
  if (storageKey in index) {
    delete index[storageKey];
    writeLocalFileIndex(index);
  }
}
function listLocalFileIndexEntries() {
  // Fusion index du compte + index partagé dédié (point 38, §2.3) : les
  // consommateurs (migration, synchro) voient toujours tout, comme avant.
  const merged = new Map();
  for (const [key, meta] of Object.entries(readLocalFileIndex())) merged.set(key, meta);
  for (const [key, meta] of Object.entries(readSharedFileIndex())) merged.set(key, meta);
  return [...merged.entries()].map(([key, meta]) => ({ key, meta }));
}

// Entrées shared_* uniquement : index dédié + éventuelles entrées
// héritées encore présentes dans l'index du compte connecté.
function listSharedFileIndexEntries() {
  const merged = new Map();
  for (const [key, meta] of Object.entries(readLocalFileIndex())) {
    if (isSharedFileKey(key)) merged.set(key, meta);
  }
  for (const [key, meta] of Object.entries(readSharedFileIndex())) merged.set(key, meta);
  return [...merged.entries()].map(([key, meta]) => ({ key, meta }));
}

// Point 34 (A3) : liste des seules clés présentes en IndexedDB (getAllKeys,
// sans charger les Blob) — permet de repérer les fichiers absents de
// l'index léger, par exemple ceux enregistrés avant son existence.
async function listLocalFileKeys() {
  const db = await openLocalPdfDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readonly');
    const req = tx.objectStore(PDF_STORE).getAllKeys();
    req.onsuccess = () => resolve((req.result || []).map(String));
    req.onerror = () => reject(req.error);
  });
}

// §4.2 : on stocke le Blob + nom/type/taille/empreinte EXPLICITES plutôt
// que l'objet File (Safari peut perdre nom/type au clonage structuré).
// Les anciens enregistrements { file } restent lisibles.
async function saveLocalPdf(docId, file) {
  const db = await openLocalPdfDB();
  const { primary } = resolveLocalPdfKeys(docId);
  const hash = await computeFileHash(file).catch(() => null);
  const record = {
    id: primary,
    v: 1,
    blob: file,
    name: file.name || 'fichier',
    type: file.type || 'application/octet-stream',
    size: Number(file.size) || 0,
    hash: hash || '',
    updatedAt: Date.now()
  };
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readwrite');
    tx.objectStore(PDF_STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  indexLocalFile(primary, {
    name: record.name,
    type: record.type,
    size: record.size,
    hash: record.hash,
    updatedAt: record.updatedAt
  });
  if (primary.startsWith('shared_')) {
    await pruneSharedLocalCache().catch(() => {});
  }
}

function localRecordToFile(rec) {
  if (!rec) return null;
  if (rec.file) return rec.file; // ancien format { file }
  if (rec.blob) {
    return new File([rec.blob], rec.name || 'fichier', {
      type: rec.type || rec.blob.type || 'application/octet-stream'
    });
  }
  return null;
}

async function readLocalRecord(docId) {
  const db = await openLocalPdfDB();
  const { primary, legacy } = resolveLocalPdfKeys(docId);
  const readKey = (key) => new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readonly');
    const req = tx.objectStore(PDF_STORE).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
  const found = await readKey(primary);
  if (found || !legacy) return found;
  return await readKey(legacy);
}

async function getLocalPdf(docId) {
  const rec = await readLocalRecord(docId);
  return localRecordToFile(rec);
}

async function getLocalFileMeta(docId) {
  const rec = await readLocalRecord(docId);
  if (!rec) return null;
  const file = rec.file || null;
  return {
    name: rec.name || file?.name || '',
    type: rec.type || file?.type || '',
    size: Number(rec.size ?? file?.size) || 0,
    hash: rec.hash || '',
    updatedAt: rec.updatedAt || 0
  };
}

async function deleteLocalPdf(docId) {
  const db = await openLocalPdfDB();
  const { primary, legacy } = resolveLocalPdfKeys(docId);
  await new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readwrite');
    const store = tx.objectStore(PDF_STORE);
    store.delete(primary);
    if (legacy) store.delete(legacy);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  unindexLocalFile(primary);
  if (legacy) unindexLocalFile(legacy);
}

// §4.3 : éviction du cache des fichiers partagés — on ne garde que les
// 10 plus récemment ouverts, le reste sera re-téléchargé depuis le cloud.
async function pruneSharedLocalCache(keep = 10) {
  const entries = listSharedFileIndexEntries()
    .sort((a, b) => (b.meta?.updatedAt || 0) - (a.meta?.updatedAt || 0));
  for (const entry of entries.slice(keep)) {
    await deleteLocalPdf(entry.key).catch(() => {});
  }
}

/* =========================================
   SAUVEGARDE COMPLÈTE (EXPORT / IMPORT)
   ========================================= */
async function listLocalFiles() {
  const db = await openLocalPdfDB();
  const records = await new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readonly');
    const req = tx.objectStore(PDF_STORE).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error);
  });
  // Normalise les deux formats d'enregistrement vers { id, file, name, … }
  return records.map((rec) => ({
    id: rec.id,
    file: localRecordToFile(rec),
    name: rec.name || rec.file?.name || '',
    hash: rec.hash || '',
    updatedAt: rec.updatedAt || 0
  })).filter((e) => e.file);
}

async function getChunksBase64(collectionRef, docId) {
  const snap = await collectionRef
    .doc(String(docId))
    .collection('chunks')
    .orderBy('index', 'asc')
    .get();
  return snap.docs.map((d) => d.data().data || '').join('');
}

async function restoreSharedEntry(collectionRef, payload, base64) {
  const data = { ...payload };
  delete data.id;
  delete data.dataBase64;
  const chunks = [];
  if (base64) {
    for (let i = 0; i < base64.length; i += PDF_CHUNK_SIZE) {
      chunks.push(base64.slice(i, i + PDF_CHUNK_SIZE));
    }
  }
  data.chunkCount = chunks.length;
  const docRef = collectionRef.doc();
  try {
    if (chunks.length) await uploadPdfChunks(docRef, chunks);
    await docRef.set(data);
  } catch (err) {
    await deleteDocWithChunks(docRef).catch(() => {});
    throw err;
  }
  return docRef.id;
}

function base64ToFile(base64, fileName, type) {
  const bytes = decodeBase64Block(String(base64 || ''));
  return new File([bytes], fileName || 'fichier', { type: type || 'application/octet-stream' });
}
