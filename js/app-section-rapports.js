// §1.4 : assainissement du HTML de l'éditeur de rapport avant stockage et
// avant impression — liste blanche de balises, aucun script.
// Point 34 (B5) : l'éditeur riche produit sa mise en forme via
// styleWithCSS (spans stylés pour la couleur, le surlignage, le barré ;
// alignements en style="") — l'ancien filtre déroulait tout, et le PDF
// imprimé perdait couleurs, surlignage, barré et alignements. On conserve
// désormais un attribut style FILTRÉ (liste blanche stricte de propriétés
// et de valeurs ci-dessous) ; tout le reste — autres attributs, balises
// actives, url(), expression() — reste neutralisé.
const REPORT_ALLOWED_TAGS = new Set(['H2', 'H3', 'P', 'UL', 'OL', 'LI', 'B', 'I', 'U', 'BR', 'STRONG', 'EM', 'SPAN', 'S', 'STRIKE', 'DIV']);
const REPORT_DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'LINK', 'META', 'TITLE', 'NOSCRIPT', 'SVG', 'MATH', 'VIDEO', 'AUDIO', 'SOURCE', 'IMG']);
const REPORT_COLOR_VALUE = /^(?:#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)|hsla?\(\s*\d{1,3}(?:\.\d+)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/;
function sanitizeReportStyle(styleText) {
  const kept = [];
  for (const decl of String(styleText || '').split(';')) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim().toLowerCase();
    if (!value || /url\s*\(|expression\s*\(|javascript:|[<>{}\\]/.test(value)) continue;
    if ((prop === 'color' || prop === 'background-color') && REPORT_COLOR_VALUE.test(value)) {
      kept.push(`${prop}: ${value}`);
    } else if (prop === 'text-align' && /^(?:left|right|center|justify|start|end)$/.test(value)) {
      kept.push(`${prop}: ${value}`);
    } else if ((prop === 'text-decoration' || prop === 'text-decoration-line') && /^(?:none|underline|line-through|underline line-through|line-through underline)$/.test(value)) {
      kept.push(`text-decoration: ${value}`);
    } else if (prop === 'font-weight' && /^(?:normal|bold|bolder|lighter|[1-9]00)$/.test(value)) {
      kept.push(`${prop}: ${value}`);
    } else if (prop === 'font-style' && /^(?:normal|italic|oblique)$/.test(value)) {
      kept.push(`${prop}: ${value}`);
    }
  }
  return kept.join('; ');
}
function sanitizeReportHtml(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');
  const walk = (node) => {
    let child = node.firstChild;
    while (child) {
      const next = child.nextSibling;
      if (child.nodeType === Node.ELEMENT_NODE) {
        if (REPORT_DROP_TAGS.has(child.tagName)) {
          // Balise active : supprimée AVEC son contenu (un <script>
          // glissé dans une balise déroulée ne doit pas survivre).
          child.remove();
        } else if (!REPORT_ALLOWED_TAGS.has(child.tagName)) {
          walk(child);
          child.replaceWith(...child.childNodes);
        } else {
          const safeStyle = child.getAttribute('style') ? sanitizeReportStyle(child.getAttribute('style')) : '';
          for (const attr of [...child.attributes]) child.removeAttribute(attr.name);
          if (safeStyle) child.setAttribute('style', safeStyle);
          walk(child);
        }
      } else if (child.nodeType !== Node.TEXT_NODE) {
        child.remove();
      }
      child = next;
    }
  };
  walk(tpl.content);
  return tpl.innerHTML;
}

/* =========================================
   RAPPORTS MULTI-INSTALLATIONS & ARF
   ========================================= */
const baseTasks = ['Câblage', 'GC — Génie civil', 'Finition', 'Cossage', 'Pose de macarons', 'Fils isolés', 'Raccordement', 'Déroulage de câbles', 'Essais', 'Dépose', 'Maintenance'];
function allTaskNames() { return [...new Set([...baseTasks, ...(settings.customTasks30 || [])])]; }

window.loadReportAccess = () => {
  const card = $('reportAccessCard');
  const box = $('reportAccess');
  const btn = $('toggleReportAccessBtn');
  if (!card || !box) return;

  if (isReportAccessOpen && box.innerHTML.trim() !== '') {
    isReportAccessOpen = false;
    card.classList.add('hidden');
    if (btn) btn.textContent = 'Afficher les accès voies';
    return;
  }

  const a = $('reportStart').value, b = $('reportEnd').value;
  if (!a || !b || a > b) { alert('Sélectionne une période valide.'); return; }
  const t = items.filter((x) => x.kind === 'time' && !isDeductibleAbsence(x) && x.date >= a && x.date <= b).sort((x, y) => safeCmp(x.date, y.date));
  box.innerHTML = t.length
    ? t.map((x) => `
        <div class="result">
          <b>${esc(formatDateSlash(x.date))} · ${esc(formatSiteDisplay(x))}</b>
          <div class="row mt-8">
            <div class="field"><label>Début accès</label><input type="time" id="raS_${esc(x.id)}" value="${esc(x.trackStart || '')}"></div>
            <div class="field"><label>Fin accès</label><input type="time" id="raE_${esc(x.id)}" value="${esc(x.trackEnd || '')}"></div>
            <button type="button" onclick="saveTrackAccess(${jsArg(x.id)})">Enregistrer</button>
          </div>
        </div>`).join('')
    : '<p class="muted">Aucun pointage sur cette période.</p>';

  isReportAccessOpen = true;
  card.classList.remove('hidden');
  if (btn) btn.textContent = 'Masquer les accès voies';
};

window.saveTrackAccess = async (id) => {
  const s = $('raS_' + id).value, e = $('raE_' + id).value;
  if (Boolean(s) !== Boolean(e)) { alert('Renseigne les deux horaires ou laisse les deux vides.'); return; }
  try {
    await updateItem(id, { trackStart: s, trackEnd: e, trackHours: calcDuration(s, e) });
    await refreshItemsKind('time');
    alert('Accès aux voies enregistré.');
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  }
};

function getIsoWeekKey(dateStr) {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T12:00:00`);
  if (isNaN(d)) return '';
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const isoYear = target.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil((((target - yearStart) / 86400000) + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

function collectKnownReportWeekStarts() {
  const set = new Set([mondayOf(isoDate())]);
  items.forEach((x) => {
    if (x.kind === 'time' && x.date) set.add(mondayOf(x.date));
    if (x.kind === 'site' && x.date) set.add(mondayOf(x.date));
  });
  sharedPlannings.forEach((p) => {
    if (p.weekStart) set.add(mondayOf(p.weekStart));
  });
  return [...set].sort((a, b) => safeCmp(b, a));
}

function populateReportWeekSelect(selectedStart) {
  const sel = $('reportWeekSelect');
  if (!sel) return;
  const mon = mondayOf(selectedStart || isoDate());
  const weeks = collectKnownReportWeekStarts();
  if (!weeks.includes(mon)) weeks.unshift(mon);
  weeks.sort((a, b) => safeCmp(b, a));

  sel.innerHTML = weeks.map((wkStart) => {
    const wkEnd = plusDays(wkStart, 6);
    const key = getIsoWeekKey(plusDays(wkStart, 3));
    const num = key.split('-W')[1] || '';
    const yr = key.split('-')[0] || '';
    return `<option value="${esc(wkStart)}" ${wkStart === mon ? 'selected' : ''}>Semaine ${esc(num)} (${esc(yr)}) · ${esc(formatDateSlash(wkStart))} – ${esc(formatDateSlash(wkEnd))}</option>`;
  }).join('');
}

function applyReportWeek(weekStartIso, syncSelect = true) {
  const mon = mondayOf(weekStartIso || isoDate());
  const sun = plusDays(mon, 6);
  if ($('reportStart')) $('reportStart').value = mon;
  if ($('reportEnd')) $('reportEnd').value = sun;
  if (syncSelect) populateReportWeekSelect(mon);
  isReportAccessOpen = false;
  if ($('reportAccessCard')) $('reportAccessCard').classList.add('hidden');
  if ($('toggleReportAccessBtn')) $('toggleReportAccessBtn').textContent = 'Afficher les accès voies';
  if ($('dailyEditor29')) $('dailyEditor29').replaceChildren();
  if ($('reportEditorWrap')) $('reportEditorWrap').classList.add('hidden');
  if ($('mailPanel31')) $('mailPanel31').classList.add('hidden');
  reportEditedManually31 = false;
  listDaily29();
}

function listDaily29() {
  const a = $('reportStart').value, b = $('reportEnd').value;
  const t = items.filter((x) =>
    x.kind === 'time' &&
    (!isDeductibleAbsence(x) || isUnpaidAbsenceOnly(x)) &&
    (!a || x.date >= a) &&
    (!b || x.date <= b) &&
    (isUnpaidAbsenceOnly(x) || Number(x.hours) > 0)
  ).sort((x, y) => safeCmp(y.date, x.date));

  $('dailyList29').innerHTML = t.length
    ? t.map((x) => {
        if (isUnpaidAbsenceOnly(x)) {
          return `
            <div class="dailyLine29">
              <span><b style="text-transform:capitalize;">${esc(dateFR(x.date))}</b><br><small style="color:var(--danger-txt);">${esc(formatSiteDisplay(x))} · Absent (${hoursLabel(getAbsenceHours(x))}) · Inclus auto</small></span>
              <span class="tag" style="background:var(--danger-bg);color:var(--danger-txt);">Absent</span>
            </div>`;
        }
        const ot = Number(x.overtimeHours) || 0;
        return `
          <div class="dailyLine29">
            <span><b style="text-transform:capitalize;">${esc(dateFR(x.date))}</b><br><small class="muted">${esc(formatSiteDisplay(x, true))} · ${esc(x.type)} · ${hoursLabel(Number(x.hours) || 0)}${ot > 0 ? ` (dont ${hoursLabel(ot)} supp.)` : ''} · ${x.report29 ? REPORT_OK_BADGE : 'À compléter'}</small></span>
            <button type="button" onclick="openDaily29(${jsArg(x.id)})">${x.report29 ? 'Modifier' : 'Ajouter'}</button>
          </div>`;
      }).join('')
    : '<p class="muted">Aucun pointage travaillé sur cette période.</p>';
}
on('reportWeekSelect', 'change', (e) => applyReportWeek(e.target.value, false));
on('reportWeekPrev', 'click', () => applyReportWeek(plusDays($('reportStart')?.value || isoDate(), -7)));
on('reportWeekNext', 'click', () => applyReportWeek(plusDays($('reportStart')?.value || isoDate(), 7)));
on('reportWeekNow', 'click', () => applyReportWeek(isoDate()));

function collect30() {
  return [...$('dailyEditor29').querySelectorAll('.inst30')].map((el) => ({
    scope: el.querySelector('.scope30').value,
    ref: el.querySelector('.ref30').value.trim(),
    tasks: [...el.querySelectorAll('.task29 button[aria-pressed="true"]')].map((b) => b.textContent),
    pct: el.querySelector('.unknown30').checked ? null : Number(el.querySelector('.pct30').value),
    note: el.querySelector('.note30').value.trim()
  }));
}

window.gauge30 = (el) => {
  const p = el.querySelector('.pct30').value, u = el.querySelector('.unknown30').checked;
  el.querySelector('.value30').textContent = u ? 'Non renseigné' : `${p} %`;
  el.querySelector('.bar30 i').style.width = `${u ? 0 : p}%`;
};

function paint30() {
  $('instList30').innerHTML = draft30.map((r, i) => `
    <section class="inst30">
      <div class="row" style="justify-content:space-between;align-items:center;">
        <h3 style="margin:0;">Installation ${i + 1}</h3>
        ${draft30.length > 1 ? `<button type="button" class="danger" onclick="remove30(${i})">Retirer</button>` : ''}
      </div>
      <div class="row mt-12">
        <div class="field"><label>Installation</label><select class="scope30">${['Guérite', 'Poste', 'Signal', 'Centre', 'Armoire', 'Chantier complet', 'Autre'].map((v) => `<option ${r.scope === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label>Référence / nom</label><input class="ref30" value="${esc(r.ref || '')}" placeholder="Ex. Centre K, Signal 12..."></div>
      </div>
      <details open>
        <summary>Travaux effectués</summary>
        <div class="task29">${allTaskNames().map((v) => `<button type="button" aria-pressed="${(r.tasks || []).includes(v)}" onclick="this.setAttribute('aria-pressed', this.getAttribute('aria-pressed') !== 'true')">${esc(v)}</button>`).join('')}</div>
        <button type="button" onclick="custom30(${i})">＋ Ajouter un type de travaux</button>
      </details>
      <div class="gauge30">
        <div class="row" style="justify-content:space-between;"><b>Avancement global</b><strong class="value30" style="color:var(--peach);">${r.pct == null ? 'Non renseigné' : r.pct + ' %'}</strong></div>
        <input class="pct30" type="range" min="0" max="100" step="1" value="${r.pct ?? 0}" oninput="this.closest('.inst30').querySelector('.unknown30').checked=false; gauge30(this.closest('.inst30'))">
        <div class="bar30"><i style="width:${r.pct ?? 0}%"></i></div>
        <label class="select31 mt-8" style="min-height:38px;padding:6px 12px;"><input class="unknown30" type="checkbox" ${r.pct == null ? 'checked' : ''} onchange="gauge30(this.closest('.inst30'))">Non renseigné</label>
      </div>
      <div class="field mt-12"><label>Observations / travaux restants</label><textarea class="note30">${esc(r.note || '')}</textarea></div>
    </section>`).join('');
}

window.add30 = () => { draft30 = collect30(); draft30.push({ scope: 'Guérite', ref: '', tasks: [], pct: null, note: '' }); paint30(); };
window.remove30 = (i) => { draft30 = collect30(); draft30.splice(i, 1); paint30(); };
window.custom30 = async (i) => {
  let v = prompt('Nom du nouveau type de travaux');
  if (!v || !v.trim()) return;
  v = v.trim().slice(0, 80);
  draft30 = collect30();
  settings.customTasks30 = [...new Set([...(settings.customTasks30 || []), v])];
  try {
    await saveSettingsToStorage(settings);
    draft30[i].tasks = [...new Set([...draft30[i].tasks, v])];
    paint30();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  }
};

window.openDaily29 = (id) => {
  const x = items.find((v) => v.id === id && v.kind === 'time');
  if (!x) return;
  goToPage('reports');
  draft30 = installations30(x).map((r) => ({ ...r }));
  if (!draft30.length) draft30 = [{ scope: 'Guérite', ref: '', tasks: [], pct: null, note: '' }];
  $('dailyEditor29').innerHTML = `
    <div class="card">
      <h3 style="text-transform:capitalize;">${esc(dateFR(x.date))} · ${esc(formatSiteDisplay(x, true))}</h3>
      <div id="instList30"></div>
      <button type="button" onclick="add30()">＋ Ajouter une installation</button>
      <div class="row mt-16">
        <div class="field"><label>Début accès voies</label><input id="trackA29" type="time" value="${esc(x.trackStart || '')}"></div>
        <div class="field"><label>Fin accès voies</label><input id="trackB29" type="time" value="${esc(x.trackEnd || '')}"></div>
      </div>
      <div class="actions mt-16">
        <button type="button" class="primary" onclick="saveDaily29(${jsArg(id)})">Enregistrer le rapport</button>
        <button type="button" onclick="$('dailyEditor29').replaceChildren()">Fermer</button>
      </div>
    </div>`;
  paint30();
  $('dailyEditor29').scrollIntoView({ behavior: 'smooth' });
};

window.saveDaily29 = async (id) => {
  const a = $('trackA29').value, b = $('trackB29').value, rs = collect30();
  if (Boolean(a) !== Boolean(b)) { alert('Renseigne les deux horaires d’accès.'); return; }
  try {
    await updateItem(id, { trackStart: a, trackEnd: b, trackHours: calcDuration(a, b), report29: { ...rs[0], installations: rs } });
    await refreshItemsKind('time');
    $('dailyEditor29').replaceChildren();
    renderAll();
    alert('Rapport enregistré.');
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement du rapport : ${err.message || err}`);
  }
};


window.rteCmd = (cmd, val = null) => {
  const ed = $('reportPreview');
  if (!ed) return;
  ed.focus();
  try {
    document.execCommand('styleWithCSS', false, true);
  } catch {}
  document.execCommand(cmd, false, val);
  reportEditedManually31 = true;
};

window.rteBlock = (tag) => {
  if (!tag) return;
  rteCmd('formatBlock', tag);
};

on('reportPreview', 'input', () => {
  reportEditedManually31 = true;
});

function build31(forceRegenerate = false) {
  const a = $('reportStart').value, b = $('reportEnd').value;
  if (!a || !b || a > b) { alert('Sélectionne une période valide.'); return null; }

  const wrap = $('reportEditorWrap') || $('reportPreview');
  const ed = $('reportPreview');
  const filesBox = $('reportFiles');

  const t = items.filter((x) =>
    x.kind === 'time' &&
    (!isDeductibleAbsence(x) || isUnpaidAbsenceOnly(x)) &&
    x.date >= a &&
    x.date <= b &&
    (isUnpaidAbsenceOnly(x) || Number(x.hours) > 0 || Number(x.routeHours) > 0)
  ).sort((x, y) => safeCmp(x.date, y.date));

  const f = items.filter((x) => x.kind === 'site' && x.date >= a && x.date <= b && ['ARF', 'Photo chantier'].includes(x.type));

  if (filesBox) {
    filesBox.innerHTML = f.length
      ? f.map((x) => `<div class="result" style="display:flex;justify-content:space-between;align-items:center;"><span>${esc(formatDateSlash(x.date))} · ${esc(x.fileName || x.name)}</span>${x.fileName ? `<button type="button" onclick="exportLocalFile(${jsArg(x.id)})">Exporter</button>` : ''}</div>`).join('')
      : '<p class="muted">Aucune ARF datée sur cette période.</p>';
  }

  const periodKey = `${a}|${b}`;
  const shouldBuildHtml = forceRegenerate || !reportEditedManually31 || ed?.dataset.periodKey !== periodKey || !ed?.innerHTML.trim();

  if (shouldBuildHtml && ed) {
    const days = new Set(t.filter((x) => !isUnpaidAbsenceOnly(x) && Number(x.hours) > 0).map((x) => x.date)).size;
    const absentCount = new Set(t.filter((x) => isUnpaidAbsenceOnly(x)).map((x) => x.date)).size;
    const totalWork = hoursLabel(t.filter((x) => !isUnpaidAbsenceOnly(x)).reduce((n, x) => n + (Number(x.hours) || 0), 0));
    const totalRoute = hoursLabel(t.filter((x) => !isUnpaidAbsenceOnly(x)).reduce((n, x) => n + (Number(x.routeHours) || 0), 0));

    const pointageLines = t.map((x) => {
      const siteLbl = formatSiteDisplay(x);
      if (isUnpaidAbsenceOnly(x)) {
        const ah = getAbsenceHours(x);
        return `<li><b>${esc(dateFR(x.date))}</b> — ${esc(siteLbl)} — Absent (${esc(hoursLabel(ah))})${x.note ? ' — ' + esc(x.note) : ''}</li>`;
      }
      const slots = (x.amStart || x.pmStart) ? [[x.amStart, x.amEnd], [x.pmStart, x.pmEnd]] : [[x.start, x.end]];
      const slotStr = slots.filter((z) => z[0] && z[1]).map((z) => z.join('–')).join(' / ');
      return `<li><b>${esc(dateFR(x.date))}</b> — ${esc(siteLbl)} — ${esc(x.type)} | ${esc(slotStr)} | Travail : ${esc(hoursLabel(Number(x.hours) || 0))} | Route : ${esc(hoursLabel(Number(x.routeHours) || 0))}</li>`;
    }).join('');

    const latest = new Map();
    const interBlocks = t.filter((x) => isUnpaidAbsenceOnly(x) || Number(x.hours) > 0).map((x) => {
      const siteLbl = formatSiteDisplay(x);
      if (isUnpaidAbsenceOnly(x)) {
        return `<h3>${esc(dateFR(x.date))} — ${esc(siteLbl)} — Absent (${esc(hoursLabel(getAbsenceHours(x)))})</h3>${x.note ? `<p>Observations : ${esc(x.note)}</p>` : ''}`;
      }
      const rs = installations30(x);
      const instHtml = rs.length
        ? rs.map((r) => {
            if (r.pct != null) latest.set(`${siteLbl}|${r.scope}|${r.ref}`, { siteLbl, x, r });
            return `<ul>
              <li>Installation : ${esc(r.scope)}${r.ref ? ' — ' + esc(r.ref) : ''}</li>
              <li>Travaux : ${esc((r.tasks || []).join(', ') || 'Non renseignés')}</li>
              ${r.pct != null ? `<li>Avancement global : ${esc(r.pct)} %</li>` : ''}
              ${r.note ? `<li>Observations : ${esc(r.note)}</li>` : ''}
            </ul>`;
          }).join('')
        : '<p>Rapport non renseigné.</p>';
      return `<h3>${esc(dateFR(x.date))} — ${esc(siteLbl)}</h3>${instHtml}${x.trackStart && x.trackEnd ? `<p>Accès voies : ${esc(x.trackStart)}–${esc(x.trackEnd)}</p>` : ''}`;
    }).join('');

    const lastAdv = latest.size
      ? `<h2>3. Derniers avancements</h2><ul>${[...latest.values()].map(({ siteLbl, x, r }) => `<li>${esc(siteLbl)} — ${esc(r.scope)} ${esc(r.ref || '')} : ${esc(r.pct)} % (${esc(formatDateSlash(x.date))})</li>`).join('')}</ul>`
      : '';

    const filesLine = f.length
      ? f.map((x) => `${formatDateSlash(x.date)} — ${x.fileName || x.name}`).join('; ')
      : 'Aucune pièce enregistrée';

    ed.innerHTML = `
      <h2>Rapport d'intervention</h2>
      <p><b>Période :</b> ${esc(dateFR(a))} au ${esc(dateFR(b))}<br><b>Jours travaillés :</b> ${days}${absentCount ? ` · <b>Absents :</b> ${absentCount} j` : ''}</p>
      <h2>1. Pointages</h2>
      <ul>${pointageLines}</ul>
      <p><b>Total travail :</b> ${esc(totalWork)} · <b>Total route :</b> ${esc(totalRoute)}</p>
      <h2>2. Rapports d'intervention</h2>
      ${interBlocks}
      ${lastAdv}
      <p><b>Pièces à joindre :</b> ${esc(filesLine)}</p>
    `;
    ed.dataset.periodKey = periodKey;
    reportEditedManually31 = false;
  }

  if (wrap) wrap.classList.remove('hidden');
  const html = ed ? sanitizeReportHtml(ed.innerHTML) : '';
  const body = ed ? (ed.innerText || '').trim() : '';
  return { html, body, a, b };
}

window.resetReportEditor31 = () => {
  if (reportEditedManually31 && !confirm('Écraser tes modifications manuelles par le rapport généré depuis les pointages ?')) return;
  const r = build31(true);
  if (r) $('reportPreview')?.focus();
};

window.preview31 = () => {
  const r = build31(false);
  if (r) ($('reportEditorWrap') || $('reportPreview')).scrollIntoView({ behavior: 'smooth' });
  return r;
};

window.print31 = () => {
  const r = build31(false); if (!r) return;
  const w = window.open('', '_blank');
  if (!w) { alert('Autorise les fenêtres pop-up pour imprimer.'); return; }
  const printScript = '<scr' + 'ipt>requestAnimationFrame(function(){requestAnimationFrame(function(){window.focus();window.print();});});</scr' + 'ipt>';
  w.document.write(`<html lang="fr"><head><meta charset="utf-8"><title>Rapport de chantier</title><style>body{font-family:Arial,sans-serif;padding:30px;color:#172334;line-height:1.6;}h2{margin:18px 0 6px;font-size:18px;}h3{margin:14px 0 4px;font-size:15px;}ul,ol{margin:6px 0 10px 22px;}</style></head><body>${r.html}${printScript}</body></html>`);
  w.document.close();
};

window.mail31 = () => {
  const r = preview31(); if (!r) return;
  $('mailSubject31').value = `Pointages et rapport — ${formatDateSlash(r.a)} au ${formatDateSlash(r.b)}`;
  $('mailBody31').value = `Bonjour,\n\nVeuillez trouver mes pointages et mon rapport d'intervention.\n\n${r.body}\n\nCordialement,\n`;
  $('mailPanel31').classList.remove('hidden');
  $('mailPanel31').scrollIntoView({ behavior: 'smooth' });
};
window.send31 = () => {
  location.href = `mailto:?subject=${encodeURIComponent($('mailSubject31').value)}&body=${encodeURIComponent($('mailBody31').value)}`;
};
window.copyReportMail31 = async () => {
  const text = $('mailBody31')?.value || '';
  if (!text.trim()) return;
  await copyText(text);
  const btn = $('copyMail31Btn');
  if (btn) {
    const old = btn.textContent;
    btn.textContent = '✓ Message copié';
    setTimeout(() => { btn.textContent = old; }, 1800);
  }
};

on('siteForm', 'submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  if (btn) btn.disabled = true;
  try {
    const f = $('sFile').files[0];
    const newId = await saveItem({ kind: 'site', date: $('sDate').value, name: $('sName').value.trim(), type: $('sType').value, note: $('sNote').value.trim(), fileName: f ? f.name : '' });
    if (f) {
      await savePrivateFile(newId, f).catch((err) => notifyPrivateCloudFailure('Fichier chantier', err));
    }
    await refreshItemsKind('site');
    e.target.reset();
    $('sDate').value = isoDate();
    renderSites();
  } catch (err) {
    console.error(err);
    alert(`Erreur lors de l'enregistrement : ${err.message || err}`);
  } finally {
    if (btn) btn.disabled = false;
  }
});

function renderSites() {
  const list = items.filter((x) => x.kind === 'site').sort((a, b) => safeCmp(b.date, a.date));
  $('siteList').innerHTML = renderChronoFolders(
    'sites',
    list,
    (x) => monthOf(x.date),
    (x) => `
      <div class="result" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:6px 0;">
        <div>
          <b>${esc(formatDateSlash(x.date))} · <span class="tag">${esc(x.type)}</span> · ${esc(x.name)}</b>
          ${x.note ? `<p class="muted" style="margin:6px 0 0;">${esc(x.note)}</p>` : ''}
        </div>
        <div class="actions">
          ${x.fileName ? `<button type="button" onclick="openPdfAtPage(${jsArg(x.id)}, 1)">Voir</button>` : ''}
          <button type="button" class="danger" onclick="removeEntry(${jsArg(x.id)})">Supprimer</button>
        </div>
      </div>`,
    '<p class="muted">Aucun document de chantier enregistré.</p>'
  );
}
