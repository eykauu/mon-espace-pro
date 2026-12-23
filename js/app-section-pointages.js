/* =========================================
   POINTAGES & HEURES (DOSSIERS PAR SEMAINE, FORMULAIRE, HISTORIQUE)
   ========================================= */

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
   N° CHANTIER (3 CHIFFRES) — PRÉ-REMPLISSAGE & SYNCHRO PLANNING
   ========================================= */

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
   NETTOYAGE DES DOUBLONS DE POINTAGES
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
