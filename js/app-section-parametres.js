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
   SUPPRESSION, NETTOYAGE DOUBLONS, PARAMÈTRES & EXPORT JSON
   ========================================= */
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
