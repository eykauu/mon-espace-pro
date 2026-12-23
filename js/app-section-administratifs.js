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
