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
    const renderDocPage = async (p) => {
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
          if (p) renderDocPage(p);
        }
      }, { root: wrap, rootMargin: '900px 0px', threshold: 0 });
      for (const s of slots.values()) docViewerObserver.observe(s.slot);
    }

    // Fenêtre initiale : la page visée d'abord (elle s'affiche en haut
    // du cadre), puis ses voisines immédiates en tâche de fond.
    await renderDocPage(targetPage);
    if (seq !== docLoadSeq) return true;
    if (targetPage > 1) scrollToTargetLabel();
    for (const p of [targetPage - 2, targetPage - 1, targetPage + 1, targetPage + 2, targetPage + 3]) {
      if (p >= 1 && p <= totalPages) renderDocPage(p);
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
