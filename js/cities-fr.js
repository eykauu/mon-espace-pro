/* =========================================
   BASE COMPLÈTE DES ~35 000 COMMUNES DE FRANCE (CACHE INDEXEDDB + API OFFICIELLE)
   & EXTRACTION DES CHANTIERS DEPUIS LE PLANNING PDF
   ========================================= */
const CITIES_DB_NAME = 'monEspaceProCities_v1';
const CITIES_STORE = 'communes';
const CITIES_CACHE_KEY = 'fr_all_communes_v1';
const CITIES_CACHE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const BUILTIN_FRENCH_CITIES = [
  'Troyes', 'Saint-Dizier', 'Sermaize-les-Bains', 'Gretz-Armainvilliers', 'Gretz',
  'Calais', 'Lille', 'Armentières', "La Chapelle-d'Armentières", 'Strasbourg',
  'Reims', 'Châlons-en-Champagne', 'Épernay', 'Vitry-le-François', 'Bar-le-Duc',
  'Chaumont', 'Langres', 'Culmont', 'Chalindrey', 'Belfort', 'Mulhouse', 'Colmar',
  'Metz', 'Nancy', 'Thionville', 'Forbach', 'Sarreguemines', 'Haguenau', 'Saverne',
  'Sélestat', 'Saint-Louis', 'Vesoul', 'Besançon', 'Dijon', 'Beaune', 'Mâcon',
  'Chalon-sur-Saône', 'Sens', 'Auxerre', 'Laroche-Migennes', 'Migennes', 'Joigny',
  'Montereau-Fault-Yonne', 'Montereau', 'Melun', 'Fontainebleau', 'Provins',
  'Nangis', 'Mormant', 'Tournan-en-Brie', 'Tournan', 'Ozoir-la-Ferrière',
  'Roissy-en-Brie', 'Émerainville', 'Noisy-le-Sec', 'Pantin', 'Bobigny',
  'Chelles', 'Lagny-sur-Marne', 'Meaux', 'Coulommiers', 'La Ferté-sous-Jouarre',
  'Château-Thierry', 'Dormans', 'Sézanne', 'Romilly-sur-Seine', 'Nogent-sur-Seine',
  'Bar-sur-Aube', 'Bar-sur-Seine', 'Vendeuvre-sur-Barse', 'Brienne-le-Château',
  'Arcis-sur-Aube', 'Saint-Florentin', 'Tonnerre', 'Montbard', 'Nuits-Saint-Georges',
  'Is-sur-Tille', 'Auxonne', 'Dole', 'Lons-le-Saunier', 'Pontarlier', 'Morteau',
  'Montbéliard', 'Audincourt', 'Héricourt', 'Lure', 'Luxeuil-les-Bains', 'Épinal',
  'Saint-Dié-des-Vosges', 'Remiremont', 'Gérardmer', 'Lunéville', 'Toul', 'Commercy',
  'Verdun', 'Longwy', 'Longuyon', 'Montmédy', 'Sedan', 'Charleville-Mézières',
  'Rethel', 'Vouziers', 'Givet', 'Revigny-sur-Ornain', 'Ligny-en-Barrois',
  'Dunkerque', 'Hazebrouck', 'Bailleul', 'Roubaix', 'Tourcoing', "Villeneuve-d'Ascq",
  'Douai', 'Valenciennes', 'Maubeuge', 'Aulnoye-Aymeries', 'Cambrai', 'Caudry',
  'Lens', 'Liévin', 'Hénin-Beaumont', 'Béthune', 'Bruay-la-Buissière', 'Arras',
  'Saint-Omer', 'Boulogne-sur-Mer', 'Étaples', 'Montreuil', 'Berck', 'Abbeville',
  'Amiens', 'Albert', 'Péronne', 'Ham', 'Tergnier', 'Saint-Quentin', 'Laon',
  'Soissons', 'Hirson', 'Vervins', 'Chauny', 'Noyon', 'Compiègne', 'Creil',
  'Senlis', 'Chantilly', 'Beauvais', 'Clermont', 'Méru', 'Persan', 'Beaumont-sur-Oise',
  'Paris', 'Saint-Denis', 'Aubervilliers', 'Aulnay-sous-Bois', 'Le Bourget',
  'Drancy', 'Bondy', 'Villemomble', 'Le Raincy', 'Gagny', 'Neuilly-sur-Marne',
  'Vincennes', 'Fontenay-sous-Bois', 'Nogent-sur-Marne', 'Champigny-sur-Marne',
  'Saint-Maur-des-Fossés', 'Créteil', 'Maisons-Alfort', 'Alfortville', 'Ivry-sur-Seine',
  'Vitry-sur-Seine', 'Choisy-le-Roi', 'Villeneuve-Saint-Georges', 'Juvisy-sur-Orge',
  'Savigny-sur-Orge', 'Évry-Courcouronnes', 'Évry', 'Corbeil-Essonnes', 'Brétigny-sur-Orge',
  'Étampes', 'Dourdan', 'Massy', 'Palaiseau', 'Longjumeau', 'Antony', 'Bourg-la-Reine',
  'Bagneux', 'Montrouge', 'Malakoff', 'Vanves', 'Issy-les-Moulineaux', 'Boulogne-Billancourt',
  'Clamart', 'Meudon', 'Sèvres', 'Saint-Cloud', 'Suresnes', 'Puteaux', 'Nanterre',
  'Courbevoie', 'Colombes', 'Asnières-sur-Seine', 'Gennevilliers',
  'Clichy', 'Levallois-Perret', 'Neuilly-sur-Seine', 'Argenteuil', 'Bezons',
  'Sartrouville', 'Maisons-Laffitte', 'Houilles', 'Achères', 'Poissy', 'Conflans-Sainte-Honorine',
  'Cergy', 'Pontoise', "Saint-Ouen-l'Aumône", 'Herblay', 'Taverny', 'Franconville',
  'Ermont', 'Eaubonne', 'Enghien-les-Bains', 'Sarcelles', 'Garges-lès-Gonesse',
  'Gonesse', 'Villiers-le-Bel', 'Goussainville', 'Louvres', 'Survilliers', 'Fosses',
  'Versailles', "Saint-Cyr-l'École", 'Trappes', 'Rambouillet', 'Mantes-la-Jolie',
  'Les Mureaux', 'Aubergenville', 'Saint-Germain-en-Laye', 'Marne-la-Vallée', 'Chessy',
  'Torcy', 'Bussy-Saint-Georges', 'Lieusaint', 'Moissy-Cramayel', 'Combs-la-Ville',
  'Rouen', 'Sotteville-lès-Rouen', 'Elbeuf', 'Oissel', 'Dieppe', 'Le Havre',
  'Harfleur', 'Fécamp', 'Yvetot', 'Malaunay', 'Barentin', 'Gisors', 'Vernon',
  'Évreux', 'Louviers', 'Val-de-Reuil', 'Bernay', 'Pont-Audemer', 'Conches-en-Ouche',
  'Caen', 'Hérouville-Saint-Clair', 'Lisieux', 'Mézidon-Canon', 'Bayeux', 'Vire',
  'Falaise', 'Honfleur', 'Deauville', 'Trouville-sur-Mer', 'Cherbourg-en-Cotentin',
  'Cherbourg', 'Saint-Lô', 'Coutances', 'Granville', 'Avranches', 'Valognes',
  'Carentan', 'Alençon', 'Argentan', 'Flers', "L'Aigle", 'Mortagne-au-Perche',
  'Rennes', 'Saint-Malo', 'Fougères', 'Vitré', 'Redon', 'Bruz', 'Cesson-Sévigné',
  'Saint-Brieuc', 'Lannion', 'Guingamp', 'Dinan', 'Lamballe', 'Loudéac', 'Paimpol',
  'Brest', 'Quimper', 'Morlaix', 'Concarneau', 'Douarnenez', 'Landerneau', 'Quimperlé',
  'Vannes', 'Lorient', 'Lanester', 'Ploemeur', 'Hennebont', 'Pontivy', 'Auray',
  'Nantes', 'Saint-Nazaire', 'Rezé', 'Saint-Herblain', 'Orvault', 'Vertou',
  'Couëron', 'Carquefou', 'La Baule-Escoublac', 'Guérande', 'Pornic', 'Châteaubriant',
  'Ancenis', 'Clisson', 'Savenay', 'Angers', 'Cholet', 'Saumur', 'Avrillé',
  'Trélazé', 'Segré', 'Le Mans', 'La Flèche', 'Sablé-sur-Sarthe', 'Allonnes',
  'Laval', 'Mayenne', 'Château-Gontier', 'La Roche-sur-Yon', "Les Sables-d'Olonne",
  'Challans', 'Fontenay-le-Comte', 'Les Herbiers', 'Luçon', 'Montaigu',
  'Orléans', 'Fleury-les-Aubrais', 'Olivet', 'Saint-Jean-de-Braye', 'Montargis',
  'Gien', 'Pithiviers', 'Tours', 'Joué-lès-Tours', 'Saint-Pierre-des-Corps',
  'Amboise', 'Chinon', 'Loches', 'Bourges', 'Vierzon', 'Saint-Amand-Montrond',
  'Mehun-sur-Yèvre', 'Blois', 'Vendôme', 'Romorantin-Lanthenay', 'Chartres',
  'Dreux', 'Lucé', 'Châteaudun', 'Nogent-le-Rotrou', 'Châteauroux', 'Issoudun',
  'Argenton-sur-Creuse', 'Le Blanc', 'Bordeaux', 'Mérignac', 'Pessac', 'Talence',
  'Bègles', "Villenave-d'Ornon", 'Cenon', 'Lormont', 'Libourne', 'Arcachon',
  'La Teste-de-Buch', 'Gujan-Mestras', 'Langon', 'Lesparre-Médoc', 'Blaye',
  'Poitiers', 'Châtellerault', 'Buxerolles', 'La Rochelle', 'Rochefort', 'Saintes',
  'Royan', "Saint-Jean-d'Angély", 'Surgères', 'Angoulême', 'Cognac', 'Ruffec',
  'Niort', 'Bressuire', 'Parthenay', 'Thouars', 'Limoges', 'Saint-Junien', 'Bellac',
  'Guéret', 'La Souterraine', 'Aubusson', 'Brive-la-Gaillarde', 'Tulle', 'Ussel',
  'Périgueux', 'Bergerac', 'Sarlat-la-Canéda', 'Agen', 'Villeneuve-sur-Lot',
  'Marmande', 'Nérac', 'Pau', 'Bayonne', 'Anglet', 'Biarritz', 'Hendaye',
  'Saint-Jean-de-Luz', 'Orthez', 'Oloron-Sainte-Marie', 'Mont-de-Marsan', 'Dax',
  'Biscarrosse', 'Tarnos', 'Morcenx', 'Toulouse', 'Colomiers', 'Tournefeuille',
  'Blagnac', 'Muret', 'Cugnaux', 'Plaisance-du-Touch', 'Balma', 'Ramonville-Saint-Agne',
  'Saint-Gaudens', 'Montpellier', 'Béziers', 'Sète', 'Lunel', 'Agde', 'Frontignan',
  'Castelnau-le-Lez', 'Nîmes', 'Alès', 'Bagnols-sur-Cèze', 'Beaucaire', 'Saint-Gilles',
  'Vauvert', 'Perpignan', 'Canet-en-Roussillon', 'Saint-Estève', 'Argelès-sur-Mer',
  'Cerbère', 'Narbonne', 'Carcassonne', 'Castelnaudary', 'Lézignan-Corbières', 'Limoux',
  'Albi', 'Castres', 'Gaillac', 'Graulhet', 'Mazamet', 'Carmaux', 'Montauban',
  'Castelsarrasin', 'Moissac', 'Rodez', 'Millau', 'Villefranche-de-Rouergue',
  'Decazeville', 'Capdenac', 'Cahors', 'Figeac', 'Gourdon', 'Tarbes', 'Lourdes',
  'Bagnères-de-Bigorre', 'Auch', 'Condom', 'Mirande', 'Foix', 'Pamiers', 'Saint-Girons',
  'Mende', 'Marvejols', 'Lyon', 'Villeurbanne', 'Vénissieux', 'Vaulx-en-Velin',
  'Saint-Priest', 'Caluire-et-Cuire', 'Bron', 'Oullins', 'Givors', 'Rillieux-la-Pape',
  'Meyzieu', 'Décines-Charpieu', 'Villefranche-sur-Saône', 'Tarare', 'Saint-Étienne',
  'Roanne', 'Saint-Chamond', 'Firminy', 'Montbrison', 'Rive-de-Gier', 'Grenoble',
  "Saint-Martin-d'Hères", 'Échirolles', 'Fontaine', 'Voiron', 'Bourgoin-Jallieu',
  'Vienne', "L'Isle-d'Abeau", 'Clermont-Ferrand', "Cournon-d'Auvergne", 'Riom',
  'Chamalières', 'Issoire', 'Thiers', 'Annecy', 'Thonon-les-Bains', 'Annemasse',
  'Cluses', 'Sallanches', 'Bonneville', 'Chamonix-Mont-Blanc', 'Chambéry',
  'Aix-les-Bains', 'Albertville', 'Saint-Jean-de-Maurienne', 'Modane', 'Valence',
  'Montélimar', 'Romans-sur-Isère', 'Bourg-en-Bresse', 'Oyonnax', 'Ambérieu-en-Bugey',
  'Bellegarde-sur-Valserine', 'Valserhône', 'Culoz', 'Moulins', 'Montluçon', 'Vichy',
  'Cusset', 'Gannat', 'Aurillac', 'Saint-Flour', 'Mauriac', 'Le Puy-en-Velay',
  'Brioude', 'Yssingeaux', 'Privas', 'Aubenas', 'Guilherand-Granges',
  'Tournon-sur-Rhône', 'Annonay', 'Marseille', 'Aix-en-Provence', 'Arles', 'Martigues',
  'Aubagne', 'Istres', 'Salon-de-Provence', 'Vitrolles', 'Marignane', 'La Ciotat',
  'Miramas', 'Gardanne', 'Nice', 'Antibes', 'Cannes', 'Grasse', 'Cagnes-sur-Mer',
  'Le Cannet', 'Menton', 'Saint-Laurent-du-Var', 'Vallauris', 'Vence', 'Toulon',
  'La Seyne-sur-Mer', 'Hyères', 'Fréjus', 'Draguignan', 'Saint-Raphaël',
  'Six-Fours-les-Plages', 'La Garde', 'Brignoles', 'Les Arcs', 'Avignon', 'Orange',
  'Carpentras', 'Cavaillon', 'Pertuis', "L'Isle-sur-la-Sorgue", 'Bollène', 'Gap',
  'Briançon', 'Embrun', 'Digne-les-Bains', 'Manosque', 'Sisteron', 'Ajaccio',
  'Bastia', 'Porto-Vecchio', 'Corte', 'Calvi', 'Nevers', 'Cosne-Cours-sur-Loire',
  'Decize', 'Clamecy', 'Le Creusot', 'Montceau-les-Mines', 'Autun', 'Paray-le-Monial',
  'Louhans', 'Saint-Claude', 'Champagnole'
];

const AMBIGUOUS_SINGLE_WORDS = new Set([
  'nord', 'sud', 'est', 'ouest', 'pas', 'haut', 'bas', 'mont', 'val', 'pont', 'port',
  'bains', 'les', 'des', 'aux', 'vers', 'par', 'sur', 'sous', 'entre', 'dans', 'sans',
  'avec', 'pour', 'jour', 'nuit', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi',
  'samedi', 'dimanche', 'phase', 'troncon', 'base', 'lot', 'zone', 'gare', 'voie',
  'ligne', 'poste', 'centre', 'signal', 'travaux', 'divers', 'finition', 'controle',
  'essais', 'depose', 'cablage', 'arriere', 'avant', 'grand', 'petit', 'neuf', 'vieux',
  'saint', 'sainte', 'la', 'le', 'du', 'de', 'en', 'au', 'et', 'ou', 'un', 'une',
  'contact', 'semaine', 'planning', 'hebdomadaire', 'maladie', 'guerite', 'armoire',
  'chantier', 'complet', 'autre', 'matin', 'soir', 'midi', 'ferie', 'repos', 'conge'
]);

const FRENCH_CITIES_MAP = new Map();
let citiesLoadPromise = null;
let allCommunesLoaded = false;

function normCityStr(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bst\b/g, 'saint')
    .replace(/\bste\b/g, 'sainte')
    .replace(/['’`-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function registerCityName(officialName, override = false) {
  const clean = String(officialName || '').trim();
  if (!clean) return;
  const norm = normCityStr(clean);
  if (!norm || norm.length < 2) return;
  if (override || !FRENCH_CITIES_MAP.has(norm)) {
    FRENCH_CITIES_MAP.set(norm, clean);
  }
}

for (const c of BUILTIN_FRENCH_CITIES) {
  registerCityName(c, true);
}
registerCityName('Gretz', true);

function openCitiesCacheDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(CITIES_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(CITIES_STORE)) {
        req.result.createObjectStore(CITIES_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readCachedCommunes() {
  try {
    const db = await openCitiesCacheDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(CITIES_STORE, 'readonly');
      const req = tx.objectStore(CITIES_STORE).get(CITIES_CACHE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeCachedCommunes(list) {
  try {
    const db = await openCitiesCacheDB();
    await new Promise((resolve) => {
      const tx = db.transaction(CITIES_STORE, 'readwrite');
      tx.objectStore(CITIES_STORE).put({
        id: CITIES_CACHE_KEY,
        updatedAt: Date.now(),
        list
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore si le stockage local est bloqué
  }
}

async function ensureFrenchCitiesLoaded() {
  if (allCommunesLoaded) return true;
  if (citiesLoadPromise) return citiesLoadPromise;

  citiesLoadPromise = (async () => {
    const cached = await readCachedCommunes();
    if (cached && Array.isArray(cached.list) && cached.list.length > 30000) {
      for (const nom of cached.list) {
        registerCityName(nom, false);
      }
      allCommunesLoaded = true;
      if (!cached.updatedAt || Date.now() - cached.updatedAt > CITIES_CACHE_TTL_MS) {
        fetchAndCacheAllFrenchCommunes().catch(() => {});
      }
      return true;
    }
    return await fetchAndCacheAllFrenchCommunes();
  })();

  try {
    return await citiesLoadPromise;
  } finally {
    citiesLoadPromise = null;
  }
}

async function fetchAndCacheAllFrenchCommunes() {
  try {
    const res = await fetch('https://geo.api.gouv.fr/communes?fields=nom&format=json');
    if (!res.ok) return false;
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) return false;

    const names = [];
    for (const item of data) {
      if (item && item.nom) {
        names.push(item.nom);
        registerCityName(item.nom, false);
      }
    }
    allCommunesLoaded = true;
    await writeCachedCommunes(names);
    return true;
  } catch (err) {
    console.warn('Synchronisation des communes françaises différée (mode hors-ligne) :', err);
    return false;
  }
}

if (typeof window !== 'undefined') {
  setTimeout(() => { ensureFrenchCitiesLoaded().catch(() => {}); }, 400);
}

function matchFrenchCityInText(rawText) {
  const norm = normCityStr(rawText);
  if (!norm || norm.length < 3) return '';
  const words = norm.split(' ').filter(Boolean);
  if (!words.length) return '';

  const maxLen = Math.min(6, words.length);
  for (let len = maxLen; len >= 1; len--) {
    for (let i = 0; i <= words.length - len; i++) {
      const slice = words.slice(i, i + len);
      if (len === 1) {
        const w = slice[0];
        if (w.length < 3 || /^\d+$/.test(w) || AMBIGUOUS_SINGLE_WORDS.has(w)) continue;
      }
      const cand = slice.join(' ');
      if (FRENCH_CITIES_MAP.has(cand)) {
        return FRENCH_CITIES_MAP.get(cand);
      }
    }
  }
  return '';
}

function extractFallbackHeaderLabel(headerTexts) {
  const stopRe = /\b(electrification|phase|troncon|controle|finition|catenaires?|poteaux?|travaux|divers|base|arriere|lot|pk|pn\d*|cp\s*rc\s*rtt|maladie|at|contact|jour|nuit|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|semaine|planning|hebdomadaire)\b/gi;
  for (const raw of headerTexts) {
    const cleaned = String(raw || '')
      .replace(/\b\d{3}(?:-\d+)?\b/g, ' ')
      .replace(/\b[A-Z]{2}-\d{3}-[A-Z]{2}\b/g, ' ')
      .replace(stopRe, ' ')
      .replace(/[^a-zA-ZÀ-ÿ\s'-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 3 && !/^(?:GE|GC)$/i.test(cleaned)) {
      return cleaned
        .replace(/\bst\b/gi, 'Saint')
        .replace(/\bste\b/gi, 'Sainte')
        .trim();
    }
  }
  return '';
}

function isPersonNameCell(cell) {
  const tokens = normCityStr(cell.str).split(' ').filter((w) => w.length >= 2);
  if (tokens.length < 2 || tokens.length > 4) return false;
  if (/\b(?:travaux|jour|nuit|contact|planning|semaine|pk|lot|phase|troncon|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|maladie|rtt)\b/i.test(normalizeText(cell.str))) {
    return false;
  }
  const hasLower = /[a-zà-ÿ]/.test(cell.str);
  const hasUpper = /[A-ZÀ-Ÿ]/.test(cell.str);
  return hasLower && hasUpper;
}

function extractDaysRangeText(text) {
  const raw = String(text || '');
  const m = raw.match(/\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi)(?:\s*(?:[-–—et/]|à|au)\s*(?:lundi|mardi|mercredi|jeudi|vendredi|samedi))+/i);
  return m ? m[0].replace(/\s+/g, ' ').trim() : '';
}

async function parseUserSitesFromPlanningFile(file, userTokens) {
  if (!file || !userTokens || !userTokens.length || !window.pdfjsLib) return null;

  await ensureFrenchCitiesLoaded();

  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const results = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const rot = ((viewport.rotation % 360) + 360) % 360;
    const content = await page.getTextContent();

    const items2d = [];
    for (const it of content.items) {
      const str = fixPdfEncoding(String(it.str || ''))
        .replace(/\u00a0|\u202f/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!str) continue;

      const rawX = it.transform ? it.transform[4] : 0;
      const rawY = it.transform ? it.transform[5] : 0;
      const w = Math.max(4, Number(it.width) || str.length * 4);

      let vx = rawX;
      let vy = viewport.height - rawY;
      let vw = w;

      if (rot === 90) {
        vx = rawY;
        vy = rawX;
      } else if (rot === 270) {
        vx = viewport.height - rawY;
        vy = viewport.width - rawX;
      } else if (rot === 180) {
        vx = viewport.width - rawX;
        vy = rawY;
      }

      items2d.push({ str, x: vx, y: vy, w: vw, cx: vx + vw / 2 });
    }

    if (!items2d.length) continue;

    const rows = [];
    for (const it of items2d) {
      let row = rows.find((r) => Math.abs(r.y - it.y) <= 7);
      if (!row) {
        row = { y: it.y, items: [] };
        rows.push(row);
      }
      row.items.push(it);
    }

    const cells = [];
    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      let cur = null;
      for (const it of row.items) {
        if (!cur) {
          cur = { str: it.str, x: it.x, endX: it.x + it.w, y: row.y };
        } else if (it.x - cur.endX <= 24) {
          cur.str += ' ' + it.str;
          cur.endX = Math.max(cur.endX, it.x + it.w);
        } else {
          cells.push({ str: cur.str, x: cur.x, endX: cur.endX, cx: (cur.x + cur.endX) / 2, y: row.y });
          cur = { str: it.str, x: it.x, endX: it.x + it.w, y: row.y };
        }
      }
      if (cur) {
        cells.push({ str: cur.str, x: cur.x, endX: cur.endX, cx: (cur.x + cur.endX) / 2, y: row.y });
      }
    }

    const userHits = cells.filter((c) => {
      const norm = normalizeText(c.str);
      return userTokens.length >= 2
        ? userTokens.every((t) => norm.includes(t))
        : norm.includes(userTokens[0]);
    });

    if (!userHits.length) continue;

    const personCells = cells.filter(isPersonNameCell);
    const minPersonY = personCells.length
      ? Math.min(...personCells.map((c) => c.y))
      : Math.min(...userHits.map((h) => h.y));

    const headerCeilingY = Math.min(...userHits.map((h) => h.y)) - 8;
    const headerZoneMaxY = Math.max(minPersonY - 4, headerCeilingY);
    const allHeaderCells = cells.filter((c) => c.y <= headerZoneMaxY);

    for (const hit of userHits) {
      const colCells = cells.filter((c) => Math.abs(c.cx - hit.cx) <= 110);

      const headerCandidates = allHeaderCells
        .filter((c) => {
          const nearCenter = Math.abs(c.cx - hit.cx) <= 140;
          const spansHitX = hit.cx >= c.x - 35 && hit.cx <= c.endX + 35;
          return nearCenter || spansHitX;
        })
        .sort((a, b) => Math.abs(a.cx - hit.cx) - Math.abs(b.cx - hit.cx) || a.y - b.y);

      let city = '';
      for (const hCell of headerCandidates) {
        city = matchFrenchCityInText(hCell.str);
        if (city) break;
      }
      if (!city) {
        city = matchFrenchCityInText(headerCandidates.map((c) => c.str).join(' '));
      }
      if (!city) {
        city = extractFallbackHeaderLabel(headerCandidates.map((c) => c.str));
      }

      let code3 = '';
      for (const hCell of headerCandidates) {
        const mCode = hCell.str.match(/\b(\d{3})(?:-\d+)?\b/);
        if (mCode && !['110', '160'].includes(mCode[1])) {
          code3 = mCode[1];
          break;
        }
      }

      const shiftCell = colCells.find((c) => /travaux\s*de\s*:\s*(jour|nuit)/i.test(c.str))
        || cells.filter((c) => Math.abs(c.cx - hit.cx) <= 150).find((c) => /\b(travaux\s*de\s*:\s*)?(jour|nuit)\b/i.test(c.str));
      const shiftMatch = shiftCell?.str.match(/\b(jour|nuit)\b/i);
      const shift = shiftMatch ? capitalizeFirst(shiftMatch[1].toLowerCase()) : '';

      let daysLabel = '';
      const dayCandidates = cells
        .filter((c) => Math.abs(c.cx - hit.cx) <= 120 && !/planning\s+hebdomadaire/i.test(c.str))
        .sort((a, b) => Math.abs(a.cx - hit.cx) - Math.abs(b.cx - hit.cx) || Math.abs(a.y - hit.y));
      for (const c of dayCandidates) {
        const dTxt = extractDaysRangeText(c.str);
        if (dTxt) {
          daysLabel = dTxt;
          break;
        }
      }

      const label = city || code3;
      if (label) {
        results.push({
          label,
          city,
          code3,
          shift,
          daysLabel,
          orderX: hit.cx
        });
      }
    }
  }

  if (!results.length) return null;

  const dayWeight = (txt) => {
    const n = normCityStr(txt);
    if (!n) return 0;
    if (n.includes('lundi')) return 1;
    if (n.includes('mardi')) return 2;
    if (n.includes('mercredi')) return 3;
    if (n.includes('jeudi')) return 4;
    if (n.includes('vendredi')) return 5;
    if (n.includes('samedi')) return 6;
    return 10;
  };
  results.sort((a, b) => {
    const wa = dayWeight(a.daysLabel);
    const wb = dayWeight(b.daysLabel);
    return wa !== wb ? wa - wb : a.orderX - b.orderX;
  });

  return results;
}