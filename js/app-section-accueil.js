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
