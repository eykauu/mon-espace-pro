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
