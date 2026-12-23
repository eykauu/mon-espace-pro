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

