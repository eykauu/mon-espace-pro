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

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const firestore = firebase.firestore();

const DEFAULT_SETTINGS = {
  rate: 14.4884,
  nightRate: 50,
  gdRate: 84,
  mealRate: 17,
  annualTarget: 1607,
  annualPeriods: {},
  cibtpAllowances: {},
  customTasks30: [],
  savedSignatureDataUrl: ''
};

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
  await userSettingsRef().set(newSettings);
}

function annualPeriodYearForDate(isoDateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDateStr || ''))) return null;
  const y = Number(isoDateStr.slice(0, 4));
  const m = Number(isoDateStr.slice(5, 7));
  return m < 10 ? y - 1 : y;
}

async function saveAnnualCumulIfNewer(currentSettings, { base, date, source = 'pdf' }) {
  const numBase = Number(base);
  const periodYear = annualPeriodYearForDate(date);
  if (!Number.isFinite(numBase) || numBase < 0 || periodYear === null) {
    return { updated: false, reason: 'invalid', settings: currentSettings };
  }

  const periods = { ...(currentSettings.annualPeriods || {}) };
  const existing = periods[periodYear];

  if (existing && existing.date && existing.date > date) {
    return {
      updated: false,
      reason: 'older',
      periodYear,
      existing,
      settings: currentSettings
    };
  }

  const entry = {
    base: Math.round(numBase * 100) / 100,
    date,
    source,
    updatedAt: new Date().toISOString()
  };
  periods[periodYear] = entry;

  const nextSettings = {
    ...currentSettings,
    annualPeriods: periods
  };
  await saveSettingsToStorage(nextSettings);

  return {
    updated: true,
    reason: 'saved',
    periodYear,
    entry,
    settings: nextSettings
  };
}

/* =========================================
   OUTILS PDF / BASE64 (FIRESTORE CHUNKS)
   ========================================= */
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

async function uploadPdfChunks(docRef, chunks) {
  for (let i = 0; i < chunks.length; i += 4) {
    await Promise.all(
      chunks.slice(i, i + 4).map((data, offset) => {
        const idx = i + offset;
        return docRef.collection('chunks').doc(String(idx).padStart(4, '0')).set({
          index: idx,
          data
        });
      })
    );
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
  return snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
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
    text: String(text || '').slice(0, 400000),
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
   users/{uid}/private_files/{itemId} + sous-collection chunks
   Le navigateur ne garde qu'un cache local (IndexedDB ci-dessous).
   ========================================= */
function userPrivateFilesRef() {
  return firestore.collection('users').doc(requireCurrentUser().uid).collection('private_files');
}

function privateFileRef(itemId) {
  return userPrivateFilesRef().doc(String(itemId));
}

const inFlightPrivateFiles = new Map();

async function uploadPrivateFileToCloud(itemId, file) {
  const base64 = await fileToBase64(file);
  const chunks = [];
  for (let i = 0; i < base64.length; i += PDF_CHUNK_SIZE) {
    chunks.push(base64.slice(i, i + PDF_CHUNK_SIZE));
  }
  const docRef = privateFileRef(itemId);
  const payload = {
    fileName: file.name || 'fichier',
    type: file.type || 'application/octet-stream',
    size: Number(file.size) || 0,
    chunkCount: chunks.length,
    updatedAt: new Date().toISOString()
  };
  try {
    // Remplacement : purger les anciens chunks avant d'écrire les nouveaux
    const oldSnap = await docRef.collection('chunks').get();
    if (!oldSnap.empty) {
      const refs = oldSnap.docs.map((d) => d.ref);
      for (let i = 0; i < refs.length; i += 450) {
        const batch = firestore.batch();
        refs.slice(i, i + 450).forEach((r) => batch.delete(r));
        await batch.commit();
      }
    }
    if (chunks.length) await uploadPdfChunks(docRef, chunks);
    await docRef.set(payload);
  } catch (err) {
    await deleteDocWithChunks(docRef).catch(() => {});
    throw err;
  }
  return { id: String(itemId), ...payload };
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
  return getChunksBase64(userPrivateFilesRef(), itemId);
}

async function downloadPrivateFileFromCloud(itemId, meta) {
  const info = meta || (await getPrivateFileMeta(itemId));
  if (!info) return null;
  const snap = await privateFileRef(itemId)
    .collection('chunks')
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
// utilisé que s'il correspond aux métadonnées cloud (nom + taille), ou
// si le fichier n'existe pas encore dans le cloud (ancien fichier local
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
  if (cached && cached.name === meta.fileName && Number(cached.size) === Number(meta.size)) {
    return cached;
  }
  const key = String(itemId);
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

async function deletePrivateFile(itemId) {
  await deleteDocWithChunks(privateFileRef(itemId)).catch(() => {});
  await deleteLocalPdf(itemId).catch(() => {});
}

// Migration automatique (premier lancement après la bascule cloud) :
// remonte chaque fichier privé encore uniquement local vers Firestore.
// Idempotent : l'identifiant du document cloud est l'identifiant de
// l'élément (item), et un fichier déjà présent dans le cloud avec le
// même nom et la même taille n'est pas ré-envoyé (aucun doublon).
async function migrateLocalPrivateFilesToCloud(validItemIds = null) {
  const valid = validItemIds ? new Set([...validItemIds].map(String)) : null;
  const entries = await listLocalFiles();
  const uid = currentUser?.uid || '';
  let uploaded = 0;
  let already = 0;
  let skipped = 0;
  for (const entry of entries) {
    const rawKey = String(entry?.id || '');
    if (!rawKey || rawKey.startsWith('shared_') || !entry.file) { skipped++; continue; }
    let key = rawKey;
    if (uid && rawKey.startsWith(`u_${uid}_`)) key = rawKey.slice(uid.length + 3);
    else if (rawKey.startsWith('u_')) { skipped++; continue; }
    if (valid && !valid.has(key)) { skipped++; continue; }
    try {
      const meta = await getPrivateFileMeta(key).catch(() => null);
      if (meta && meta.fileName === (entry.file.name || entry.name) && Number(meta.size) === Number(entry.file.size)) {
        already++;
        continue;
      }
      await uploadPrivateFileToCloud(key, entry.file);
      uploaded++;
    } catch (err) {
      console.warn(`Migration cloud du fichier privé ${key} impossible pour le moment :`, err);
      skipped++;
    }
  }
  return { uploaded, already, skipped, total: entries.length };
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

async function saveLocalPdf(docId, file) {
  const db = await openLocalPdfDB();
  const { primary } = resolveLocalPdfKeys(docId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readwrite');
    tx.objectStore(PDF_STORE).put({ id: primary, file, name: file.name });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getLocalPdf(docId) {
  const db = await openLocalPdfDB();
  const { primary, legacy } = resolveLocalPdfKeys(docId);
  const readKey = (key) => new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readonly');
    const req = tx.objectStore(PDF_STORE).get(key);
    req.onsuccess = () => resolve(req.result ? req.result.file : null);
    req.onerror = () => reject(req.error);
  });
  const found = await readKey(primary);
  if (found || !legacy) return found;
  return await readKey(legacy);
}

async function deleteLocalPdf(docId) {
  const db = await openLocalPdfDB();
  const { primary, legacy } = resolveLocalPdfKeys(docId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readwrite');
    const store = tx.objectStore(PDF_STORE);
    store.delete(primary);
    if (legacy) store.delete(legacy);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/* =========================================
   SAUVEGARDE COMPLÈTE (EXPORT / IMPORT)
   ========================================= */
async function listLocalFiles() {
  const db = await openLocalPdfDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PDF_STORE, 'readonly');
    const req = tx.objectStore(PDF_STORE).getAll();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error);
  });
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
