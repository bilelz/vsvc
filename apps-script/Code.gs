/**
 * Synchro FSGT VB 93 -> Google Agenda pour les équipes VSVC
 *
 * - Lit les pages calendriers.php?g=... des poules où joue le VSVC
 * - Crée / met à jour un événement par match dans un agenda partagé
 * - Ne touche PAS à la date d'un match déplacé à la main par un capitaine
 *   (la date FSGT est seulement notée dans la description)
 * - Ne recrée pas un match supprimé à la main (annulation)
 *
 * Installation : voir la fonction setup() en bas du fichier.
 */

// ===================== CONFIG =====================
const CONFIG = {
  CALENDAR_ID: '1c7781feee5df1e7ad61dc94fa35f02438bbd057958188e7f15007ed6450088a@group.calendar.google.com',
  INDEX_URL: 'https://www.volleyfsgtidf.org/index.php',
  BASE_URL: 'https://www.volleyfsgtidf.org/calendriers.php?g=',
  // Les poules sont trouvées automatiquement (menu du site, une fois par jour) :
  // on garde celles où une équipe VSVC a un match pendant la saison.
  // Nom tiré du lien du menu : "Poule 2", puis "(Mixte)" si "MR", "(Féminin)" si "4x4 F".
  POOLS_REFRESH_HOURS: 24,
  // Forçage manuel, normalement vide. Ex. : { 7830: { poule: 'Poule 2', cat: 'Mixte' } }
  EXTRA_POOLS: {},
  CLUB_REGEX: /\bVSVC\b/i,
  HOME_GYMS: [                   // keys = mots cherchés dans le lieu FSGT
    { name: 'Grosmaire',  keys: ['grosmaire'] },
    { name: 'Jean Colin', keys: ['jean colin', 'jean corlin', 'coubron'] },
  ],
  DEFAULT_TIME: '20h',
  MATCH_HOURS: 2,
  SEASON_START: new Date(2026, 8, 1),   // 1er sept. 2026
  SEASON_END:   new Date(2027, 6, 1),   // 1er juil. 2027
  HOME_COLOR: CalendarApp.EventColor.YELLOW,
  AWAY_COLOR: CalendarApp.EventColor.GRAY,
};

const AUTO_MARK = '──── Synchro FSGT (ne pas modifier sous cette ligne) ────'; // anciennes versions
const MOVED_PREFIX = '⚠️ Match décalé'; // seule ligne ajoutée par le script dans la description
const PROP_PREFIX = 'ev:';   // propriété du script par match : {id, start} = événement + heure posée par le script

// ===================== POINT D'ENTRÉE =====================
function syncFsgt() {
  const cal = CalendarApp.getCalendarById(CONFIG.CALENDAR_ID);
  if (!cal) throw new Error('Agenda introuvable : vérifiez CONFIG.CALENDAR_ID');

  // 1. Lire la FSGT
  const matches = [];
  for (const [g, pc] of Object.entries(getPools_(true))) { // relit toujours le menu : nouvelle phase = nouvelles poules
    const label = poolLabel_(pc);
    try {
      const html = fetchPage_(CONFIG.BASE_URL + g);
      const rows = parsePool_(html).filter(m => CONFIG.CLUB_REGEX.test(m.home + ' ' + m.away));
      rows.forEach(m => { m.pool = pc.poule; m.cat = pc.cat || ''; m.poolId = g; m.key = keyOf_(g, m.home, m.away); });
      matches.push(...rows);
      Logger.log(`Poule ${g} (${label}) : ${rows.length} match(s) VSVC`);
    } catch (e) {
      Logger.log(`Poule ${g} illisible, ignorée cette fois : ${e}`); // on ne supprime rien si une page plante
    }
  }

  // 2. Retrouver les événements déjà créés : par leur ID mémorisé, sinon par leur description
  const props = PropertiesService.getScriptProperties();
  ['knownKeys', 'deletedKeys'].forEach(k => props.deleteProperty(k)); // anciennes versions
  const all = props.getProperties();
  const scriptEvents = cal.getEvents(CONFIG.SEASON_START, CONFIG.SEASON_END)
    .filter(e => descText_(e).includes(AUTO_MARK));

  let created = 0, updated = 0, kept = 0, skipped = 0, same = 0, adopted = 0;
  for (const m of matches) {
    const pk = PROP_PREFIX + m.key;
    const rec = all[pk] ? JSON.parse(all[pk]) : null;
    let ev = rec ? safeGetEvent_(cal, rec.id) : null;
    if (rec && !ev) { skipped++; continue; } // créé puis supprimé à la main : on ne recrée pas

    if (!ev) { // pas encore mémorisé : on cherche un événement existant pour éviter un doublon
      const sig = AUTO_MARK + '\n' + m.home + ' / ' + m.away + '\n';
      ev = scriptEvents.find(e => descText_(e).includes(sig) && descText_(e).includes('g=' + m.poolId));
      if (ev) adopted++;
    }

    const { start, end } = times_(m.date, m.time);
    const gym = homeGym_(m.place);
    const title = titleOf_(m, gym);
    const color = isHomeTitle_(title) ? CONFIG.HOME_COLOR : CONFIG.AWAY_COLOR;
    let synced = start;

    if (!ev) {
      ev = cal.createEvent(title, start, end, { location: m.place || (gym ? gym.name : ''), description: describe_('', m, false) });
      ev.setColor(color);
      created++;
    } else {
      const cur = ev.getStartTime();
      // Événement retrouvé sans mémoire : la dernière date posée par le script est la "Date FSGT" de sa description
      const lastSynced = rec ? rec.start : (fsgtDateInDesc_(ev) || cur).toISOString();
      const movedByHand = cur.toISOString() !== lastSynced && cur.getTime() !== start.getTime();

      if (!movedByHand) {
        if (cur.getTime() !== start.getTime()) { ev.setTime(start, end); updated++; }
        else same++;
        if (m.place && ev.getLocation() !== m.place) ev.setLocation(m.place);
      } else {
        kept++; // décalé par un capitaine : on garde sa date
        synced = new Date(lastSynced);
      }
      if (ev.getTitle() !== title) ev.setTitle(title);
      const userPart = userPart_(ev);
      const desc = describe_(userPart, m, movedByHand);
      if (descText_(ev) !== desc) ev.setDescription(desc);
      ev.setColor(color);
    }
    props.setProperty(pk, JSON.stringify({ id: ev.getId(), start: synced.toISOString() }));
  }
  Logger.log(`Créés ${created}, déplacés (FSGT) ${updated}, décalés à la main conservés ${kept}, inchangés ${same}, retrouvés ${adopted}, ignorés car supprimés à la main ${skipped}`);
  if (skipped) Logger.log('→ Pour recréer les matchs supprimés : lancez resetDeleted() puis syncFsgt().');

  // Nettoyage des anciens récapitulatifs "terrains libres" (versions précédentes du script)
  cal.getEvents(CONFIG.SEASON_START, CONFIG.SEASON_END)
    .filter(e => e.isAllDayEvent() && /^🏐 /u.test(e.getTitle()) && /terrain/i.test(e.getTitle()))
    .forEach(e => e.deleteEvent());
}

function safeGetEvent_(cal, id) {
  try { return cal.getEventById(id); } catch (e) { return null; }
}

/** Description en texte brut (Google Agenda la convertit parfois en HTML quand on l'édite) */
function descText_(ev) {
  return String(ev.getDescription() || '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
}

function fsgtDateInDesc_(ev) {
  const m = descText_(ev).match(/Date FSGT : (\d{2})\/(\d{2})\/(\d{4})\s*(\S*)/);
  return m ? times_(`${m[3]}-${m[2]}-${m[1]}`, m[4]).start : null;
}

function isHomeTitle_(t) { return /^🏠/u.test(t); }

// ===================== LECTURE DU SITE =====================
function fetchPage_(url) {
  return decode_(UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true }));
}

function decode_(res) {
  if (res.getResponseCode() !== 200) throw new Error('HTTP ' + res.getResponseCode());
  let txt = res.getContentText('UTF-8');
  if (txt.indexOf('\uFFFD') !== -1) txt = res.getContentText('ISO-8859-1');
  return txt;
}

/** Retourne [{date:'2026-12-14', journee, home, away, time, place, score}] */
function parsePool_(html) {
  const out = [];
  let journee = '';
  const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  for (const row of rows) {
    const cells = (row.match(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/gi) || []).map(c => clean_(c));
    const flat = cells.join(' ');
    const j = flat.match(/Journ[ée]e\s*(\d+)/i);
    if (j && !/\d{2}\/\d{2}\/\d{4}/.test(flat)) { journee = j[1]; continue; }

    const di = cells.findIndex(c => /\d{2}\/\d{2}\/\d{4}/.test(c));
    if (di < 0) continue;
    const dm = cells[di].match(/(\d{2})\/(\d{2})\/(\d{4})/);
    const rest = cells.slice(di + 1).filter(c => c && c !== '/');
    if (rest.length < 2) continue;
    const home = rest[0].replace(/\(arb\)/ig, '').trim();
    const away = rest[1].replace(/\(arb\)/ig, '').trim();
    if (/exempt/i.test(home + away)) continue;

    const info = rest.slice(2).join(' ').trim();
    const sc = info.match(/^(\d)\s*[-|]\s*(\d)/);
    let time = '', place = '', score = '';
    if (sc && !(sc[1] === '0' && sc[2] === '0')) {
      score = sc[1] + '-' + sc[2];
    } else if (info && !sc) {
      // "Grosmaire - 20h - Vaujours" ou "VSVC - Grosmaire - 20h"
      const t = info.match(/\b(\d{1,2})\s*[hH]\s*(\d{2})?\b/);
      if (t) time = t[0];
      place = info.split(/\s+-\s+/).map(s => s.trim())
        .filter(s => s && !/^\d{1,2}\s*[hH]\s*\d{0,2}$/.test(s) && !CONFIG.CLUB_REGEX.test(s)).join(' - ');
    }
    out.push({ date: `${dm[3]}-${dm[2]}-${dm[1]}`, journee, home, away, time, place, score });
  }
  return out;
}

// ===================== DÉCOUVERTE DES POULES =====================
/** Poules VSVC de la saison : depuis le cache (24 h), sinon redécouvertes sur le site. */
function getPools_(force) {
  const props = PropertiesService.getScriptProperties();
  const cache = JSON.parse(props.getProperty('poolsCache') || 'null');
  const fresh = cache && Date.now() - cache.at < CONFIG.POOLS_REFRESH_HOURS * 3600e3;
  let pools = !force && fresh ? cache.pools : null;
  if (!pools) {
    try {
      pools = discoverPools_();
      if (Object.keys(pools).length) props.setProperty('poolsCache', JSON.stringify({ at: Date.now(), pools }));
      else { Logger.log('Aucune poule VSVC trouvée : on garde la dernière liste connue.'); pools = cache ? cache.pools : {}; }
    } catch (e) {
      Logger.log('Découverte des poules impossible (' + e + ') : on garde la dernière liste connue.');
      pools = cache ? cache.pools : {};
    }
  }
  return Object.assign({}, pools, CONFIG.EXTRA_POOLS);
}

function discoverPools_() {
  const html = fetchPage_(CONFIG.INDEX_URL);
  const links = {};
  const re = /<a[^>]+href=["'][^"']*calendriers\.php\?g=(\d+)[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
  let a;
  while ((a = re.exec(html))) {
    const txt = clean_(a[2]);
    if (!links[a[1]] || txt.length > links[a[1]].length) links[a[1]] = txt;
  }
  const ids = Object.keys(links);
  if (!ids.length) throw new Error('aucun lien de poule dans le menu');

  const pools = {};
  for (let i = 0; i < ids.length; i += 20) { // par paquets de 20, pour rester poli avec le site
    const batch = ids.slice(i, i + 20);
    const res = UrlFetchApp.fetchAll(batch.map(g => ({ url: CONFIG.BASE_URL + g, muteHttpExceptions: true, followRedirects: true })));
    res.forEach((r, j) => {
      const g = batch[j];
      let page;
      try { page = decode_(r); } catch (e) { return; }
      const ours = parsePool_(page)
        .filter(m => CONFIG.CLUB_REGEX.test(m.home + ' ' + m.away))
        .filter(m => { const d = times_(m.date).start; return d >= CONFIG.SEASON_START && d < CONFIG.SEASON_END; }); // exclut les archives
      if (!ours.length) return;
      const teams = [...new Set(ours.flatMap(m => [m.home, m.away]).filter(t => CONFIG.CLUB_REGEX.test(t)))].sort();
      pools[g] = Object.assign(poolNameFrom_(links[g] || pageTitle_(page)), { teams });
    });
  }
  Logger.log('Poules VSVC trouvées : ' + Object.entries(pools)
    .map(([g, p]) => `${g} = ${poolLabel_(p)} (${p.teams.join(', ')})`).join(' ; '));
  return pools;
}

/** "VOLLEY 4x4 - Poule 2 - 4x4 MR" -> { poule: 'Poule 2', cat: 'Mixte' } */
function poolNameFrom_(text) {
  const p = String(text).match(/poule\s*([\w-]+)/i);
  const cat = /\bMR\b|mixte/i.test(text) ? 'Mixte' : /\b4x4\s*F\b|f[ée]minin/i.test(text) ? 'Féminin' : '';
  return { poule: p ? 'Poule ' + p[1] : clean_(text), cat };
}

function pageTitle_(html) {
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return t ? clean_(t[1]) : '';
}

function poolLabel_(pc) { return pc.poule + (pc.cat ? ' - ' + pc.cat : ''); }

/** À lancer à la main quand une équipe change de poule, pour ne pas attendre 24 h. */
function refreshPools() { getPools_(true); }

// ===================== UTILITAIRES =====================
function clean_(s) {
  return String(s)
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&eacute;/g, 'é').replace(/&egrave;/g, 'è').replace(/&agrave;/g, 'à').replace(/&ccedil;/g, 'ç')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/\s+/g, ' ').trim();
}

function norm_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function keyOf_(pool, home, away) {
  return pool + ':' + norm_(home) + '|' + norm_(away);
}

function homeGym_(text) {
  const n = norm_(text);
  return CONFIG.HOME_GYMS.find(g => g.keys.some(k => n.includes(norm_(k)))) || null;
}

function times_(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const t = String(time || CONFIG.DEFAULT_TIME).match(/(\d{1,2})\s*[hH]\s*(\d{2})?/) || [0, 20, 0];
  const start = new Date(y, m - 1, d, +t[1], +(t[2] || 0));
  const end = new Date(start.getTime() + CONFIG.MATCH_HOURS * 3600e3);
  return { start, end };
}

function titleOf_(m, gym) {
  const us = [m.home, m.away].filter(t => CONFIG.CLUB_REGEX.test(t));
  const them = [m.home, m.away].filter(t => !CONFIG.CLUB_REGEX.test(t));
  const vs = them.length ? them[0] : us[1]; // match interne VSVC x VSVC
  const tag = t => CONFIG.CLUB_REGEX.test(t) && m.cat ? `${t} (${m.cat})` : t;
  // Sans lieu (match déjà joué) : l'équipe citée en premier sur la FSGT reçoit
  const home = gym ? true : m.place ? false : CONFIG.CLUB_REGEX.test(m.home);
  const base = home ? `🏠 ${tag(us[0])} – ${vs}` : `✈️ ${tag(us[0])} – ${vs}`;
  return base;
}

/** Description = texte des capitaines, puis (si décalé) une ligne d'alerte, puis les infos FSGT. */
function describe_(userPart, m, moved) {
  const info = [
    `${m.pool}${m.journee ? ' — journée ' + m.journee : ''}`,
    `Date FSGT : ${m.date.split('-').reverse().join('/')} ${m.time || ''}`.trim(),
    `Source : ${CONFIG.BASE_URL}${m.poolId}`,
  ].join('\n');
  return [userPart, moved ? MOVED_PREFIX + ' par rapport au site FSGT' : '', info].filter(Boolean).join('\n\n');
}

/** Lignes écrites par le script (reconnues pour ne garder que le texte des capitaines). */
const SCRIPT_LINE_ = /^(⚠️ Match décalé|Date FSGT : |Source : https?:\/\/www\.volleyfsgtidf|Poule [^\n]*( — journée \d+)?$)/u;

/** Texte écrit par les capitaines, sans les lignes du script (ni le bloc des anciennes versions). */
function userPart_(ev) {
  return descText_(ev).split(AUTO_MARK)[0]
    .split('\n').filter(l => !SCRIPT_LINE_.test(l.trim())).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ===================== INSTALLATION =====================
/** Pas de synchro automatique : la FSGT ne publie que le calendrier de chaque phase,
 *  les décalages se gèrent entre capitaines dans l'agenda.
 *  Au début de chaque phase (aller, retour) : lancez syncFsgt() à la main.
 *  setup() supprime les déclencheurs automatiques des anciennes versions et fait une synchro. */
function setup() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'syncFsgt' || t.getHandlerFunction() === 'mailWeek')
    .forEach(t => ScriptApp.deleteTrigger(t));
  syncFsgt();
}

/** Test sans écrire dans l'agenda : affiche ce que le script lit. */
function dryRun() {
  for (const [g, pc] of Object.entries(getPools_(true))) {
    const label = poolLabel_(pc);
    const rows = parsePool_(fetchPage_(CONFIG.BASE_URL + g))
      .filter(m => CONFIG.CLUB_REGEX.test(m.home + ' ' + m.away));
    Logger.log(`== ${label} (${rows.length})`);
    rows.forEach(r => Logger.log(`${r.date} ${r.time || '—'} | ${r.home} / ${r.away} | ${r.place || r.score} | ${homeGym_(r.place) ? 'DOMICILE' : ''}`));
  }
}

/** Remise à zéro manuelle : supprime de l'agenda tous les matchs créés par le script
 *  (ceux dont la description contient la ligne "Synchro FSGT") et vide sa mémoire.
 *  Les événements ajoutés à la main par les capitaines, sans cette ligne, ne sont pas touchés.
 *  ⚠️ Les décalages faits à la main sont perdus : la synchro suivante remet les dates FSGT. */
function deleteAll() {
  const cal = CalendarApp.getCalendarById(CONFIG.CALENDAR_ID);
  if (!cal) throw new Error('Agenda introuvable : vérifiez CONFIG.CALENDAR_ID');
  const props = PropertiesService.getScriptProperties().getProperties();
  const ids = new Set(Object.keys(props).filter(k => k.startsWith(PROP_PREFIX)).map(k => JSON.parse(props[k]).id));
  const evs = cal.getEvents(CONFIG.SEASON_START, CONFIG.SEASON_END)
    .filter(e => ids.has(e.getId()) || descText_(e).includes(AUTO_MARK)
      || (e.isAllDayEvent() && /^🏐 /u.test(e.getTitle()) && /terrain/i.test(e.getTitle())));
  evs.forEach((e, i) => {
    e.deleteEvent();
    if (i % 10 === 9) Utilities.sleep(500); // évite la limite "trop d'opérations agenda"
  });
  forgetAll_();
  Logger.log(`${evs.length} événement(s) supprimé(s). Lancez syncFsgt() pour réimporter.`);
}

/** Oublie les matchs supprimés à la main : ils seront recréés à la prochaine synchro
 *  (les matchs encore présents dans l'agenda sont retrouvés, pas dupliqués). */
function resetDeleted() {
  const cal = CalendarApp.getCalendarById(CONFIG.CALENDAR_ID);
  const props = PropertiesService.getScriptProperties();
  const all = props.getProperties();
  Object.keys(all).filter(k => k.startsWith(PROP_PREFIX))
    .filter(k => !safeGetEvent_(cal, JSON.parse(all[k]).id)) // on n'oublie que les matchs absents de l'agenda
    .forEach(k => props.deleteProperty(k));
}

/** Utilisé par deleteAll : oublie tout. */
function forgetAll_() {
  const props = PropertiesService.getScriptProperties();
  Object.keys(props.getProperties()).filter(k => k.startsWith(PROP_PREFIX) || /Keys$/.test(k))
    .forEach(k => props.deleteProperty(k));
}
