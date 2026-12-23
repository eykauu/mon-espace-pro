/* =========================================
   BASE COMPLÈTE DES ~35 000 COMMUNES DE FRANCE (CACHE INDEXEDDB + API OFFICIELLE)
   & EXTRACTION DES CHANTIERS DEPUIS LE PLANNING PDF (EN-TÊTES EN BIAIS & COLONNES)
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
  'bains', 'bain', 'les', 'des', 'aux', 'vers', 'par', 'sur', 'sous', 'entre', 'dans',
  'sans', 'avec', 'pour', 'jour', 'nuit', 'lundi', 'mardi', 'mercredi', 'jeudi',
  'vendredi', 'samedi', 'dimanche', 'phase', 'troncon', 'base', 'lot', 'zone', 'gare',
  'voie', 'ligne', 'poste', 'centre', 'signal', 'travaux', 'divers', 'finition', 'fin',
  'controle', 'cont', 'essais', 'depose', 'cablage', 'arriere', 'avant', 'grand',
  'petit', 'neuf', 'vieux', 'saint', 'sainte', 'la', 'le', 'du', 'de', 'en', 'au',
  'et', 'ou', 'un', 'une', 'contact', 'semaine', 'planning', 'hebdomadaire', 'maladie',
  'guerite', 'armoire', 'chantier', 'complet', 'autre', 'matin', 'soir', 'midi',
  'ferie', 'repos', 'conge', 'moso', 'electrification', 'catenaire', 'catenaires',
  'poteau', 'poteaux', 'ge', 'gc', 'cp', 'rc', 'rtt', 'at', 'pk', 'ln6', 'pn', 'pn95'
]);

const WEEKDAY_ORDER = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const WEEKDAY_SHORT = {
  lundi: 'Lun',
  mardi: 'Mar',
  mercredi: 'Mer',
  jeudi: 'Jeu',
  vendredi: 'Ven',
  samedi: 'Sam'
};
const WEEKDAY_REGEXES = WEEKDAY_ORDER.map((w) => ({ day: w, re: new RegExp(`\\b${w}\\b`, 'i') }));

const FRENCH_CITIES_MAP = new Map();
let citiesDbPromise = null;
let citiesLoadPromise = null;
let allCommunesLoaded = false;
let citiesFetchFailedThisSession = false;
let citiesFetchFailedAt = 0;

function citiesNormalizeText(text) {
  if (typeof normalizeText === 'function') return normalizeText(text);
  return String(text ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function citiesCapitalizeFirst(str) {
  if (typeof capitalizeFirst === 'function') return capitalizeFirst(str);
  const s = String(str ?? '').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}

function citiesFixPdfEncoding(text) {
  if (typeof fixPdfEncoding === 'function') return fixPdfEncoding(text);
  return String(text ?? '');
}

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

// §13.2 : formes normalisées partagées par PLUSIEURS communes distinctes
// (« Saint-Martin », « Villeneuve »…) — un match ambigu ne doit pas être
// attribué au hasard à la première commune enregistrée.
const AMBIGUOUS_CITY_NORMS = new Set();
function registerCityName(officialName, override = false) {
  const clean = String(officialName || '').trim();
  if (!clean) return;
  const norm = normCityStr(clean);
  if (!norm || norm.length < 2) return;
  const existing = FRENCH_CITIES_MAP.get(norm);
  if (existing && existing !== clean && !override && !BUILTIN_CITY_NORMS.has(norm)) {
    AMBIGUOUS_CITY_NORMS.add(norm);
  }
  if (override || !FRENCH_CITIES_MAP.has(norm)) {
    FRENCH_CITIES_MAP.set(norm, clean);
  }
}

// Point 38 (§1.2) : les vrais homonymes portent EXACTEMENT le même nom
// officiel (« Saint-Martin » revient des dizaines de fois) — le test
// existing !== clean de registerCityName ne les voyait jamais. On compte
// donc les occurrences normalisées de la LISTE OFFICIELLE (API ou
// cache) : dès qu'une forme normalisée y apparaît au moins 2 fois, elle
// est marquée ambiguë, quel que soit l'ordre d'enregistrement.
// Point 40 (§1.1) : les formes normalisées des villes de la liste
// prioritaire intégrée (BUILTIN_FRENCH_CITIES — les villes
// ferroviaires de Maxime) ne doivent JAMAIS être marquées ambiguës.
// Le comptage des homonymes du point 38 marquait aussi Valence,
// Saint-Denis, Bailleul, Saint-Omer… (qui partagent leur nom avec
// des villages), et matchFrenchCityInText les rejetait ensuite :
// les noms de chantier de ces villes disparaissaient.
const BUILTIN_CITY_NORMS = new Set(
  BUILTIN_FRENCH_CITIES.map((c) => normCityStr(String(c || '').trim())).filter((n) => n && n.length >= 2)
);

function registerOfficialCityNames(names) {
  const seenInApi = new Set();
  for (const nom of names) {
    const norm = normCityStr(String(nom || '').trim());
    if (norm && norm.length >= 2) {
      if (seenInApi.has(norm) && !BUILTIN_CITY_NORMS.has(norm)) AMBIGUOUS_CITY_NORMS.add(norm);
      else seenInApi.add(norm);
    }
    registerCityName(nom, false);
  }
}

for (const c of BUILTIN_FRENCH_CITIES) {
  registerCityName(c, true);
}

function openCitiesCacheDB() {
  if (citiesDbPromise) return citiesDbPromise;
  citiesDbPromise = new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      citiesDbPromise = null;
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(CITIES_DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(CITIES_STORE)) {
        req.result.createObjectStore(CITIES_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => { citiesDbPromise = null; };
      db.onversionchange = () => {
        db.close();
        citiesDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      citiesDbPromise = null;
      reject(req.error);
    };
  });
  return citiesDbPromise;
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
      registerOfficialCityNames(cached.list);
      allCommunesLoaded = true;
      if (!cached.updatedAt || Date.now() - cached.updatedAt > CITIES_CACHE_TTL_MS) {
        fetchAndCacheAllFrenchCommunes().catch(() => {});
      }
      return true;
    }
    // §13.1 : un échec au démarrage (zone blanche) ne condamne plus toute
    // la session — nouvel essai après 60 s, et réessai explicite possible
    // via window.retryFrenchCitiesLoad (ouverture de l'écran Planning).
    if (citiesFetchFailedThisSession && Date.now() - citiesFetchFailedAt < 60000) return false;
    citiesFetchFailedThisSession = false;
    return await fetchAndCacheAllFrenchCommunes();
  })();

  try {
    return await citiesLoadPromise;
  } finally {
    citiesLoadPromise = null;
  }
}

async function fetchAndCacheAllFrenchCommunes() {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 4000) : null;
  try {
    const res = await fetch(
      'https://geo.api.gouv.fr/communes?fields=nom&format=json',
      controller ? { signal: controller.signal } : undefined
    );
    if (!res.ok) {
      citiesFetchFailedThisSession = true;
      citiesFetchFailedAt = Date.now();
      return false;
    }
    const data = await res.json();
    if (!Array.isArray(data) || !data.length) return false;

    const names = [];
    for (const item of data) {
      if (item && item.nom) names.push(item.nom);
    }
    registerOfficialCityNames(names);
    allCommunesLoaded = true;
    citiesFetchFailedThisSession = false;
    await writeCachedCommunes(names);
    return true;
  } catch (err) {
    citiesFetchFailedThisSession = true;
    citiesFetchFailedAt = Date.now();
    console.warn('Synchronisation des communes françaises différée (mode hors-ligne) :', err);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

if (typeof window !== 'undefined') {
  setTimeout(() => { ensureFrenchCitiesLoaded().catch(() => {}); }, 400);
  window.retryFrenchCitiesLoad = () => {
    citiesFetchFailedThisSession = false;
    citiesFetchFailedAt = 0;
    return ensureFrenchCitiesLoaded().catch(() => false);
  };
}

function matchFrenchCityInText(rawText) {
  const sanitized = String(rawText ?? '')
    .replace(/\bnord[\s-]+pas[\s-]+de[\s-]+calais\b/gi, ' ')
    .replace(/\bpas[\s-]+de[\s-]+calais\b/gi, ' ');
  const norm = normCityStr(sanitized);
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
        // §13.2 : forme ambiguë (plusieurs communes) et tranche courte →
        // mieux vaut aucun libellé qu'un nom de chantier faux. Les formes
        // longues (>= 3 mots) restent acceptées : elles sont spécifiques.
        if (AMBIGUOUS_CITY_NORMS.has(cand) && len < 3) continue;
        return FRENCH_CITIES_MAP.get(cand);
      }
    }
  }
  return '';
}

function extractSiteCode3(lines) {
  const joined = lines.join(' ');
  const stripNoise = (str) => String(str || '')
    .replace(/\bpk\s*[-–—]?\s*\d+(?:\s*[-–—/]\s*\d+)?\b/gi, ' ')
    .replace(/\b\d{1,3}\s*[-–—]\s*\d{1,3}\s+tron[cç]on\b/gi, ' ')
    .replace(/\b[A-Z]{2}\s*[-–—]?\s*\d{3}\s*[-–—]?\s*[A-Z]{2}\b/gi, ' ')
    .replace(/\b0[1-9](?:[.\s-]?\d{2}){4}\b/g, ' ');

  const hasPkContext = /\b(?:pk|tron[cç]on)\b/i.test(joined);
  const candidates = [...lines, joined];

  for (const raw of candidates) {
    const cleaned = stripNoise(raw);
    const matches = [...cleaned.matchAll(/(?:^|[^0-9-])(\d{3})(?:-\d{2,4})?(?=$|[^0-9])/g)];
    for (const m of matches) {
      if (hasPkContext && (m[1] === '110' || m[1] === '160')) continue;
      return m[1];
    }
  }
  return '';
}

function extractSpecialStatus(lines) {
  const joined = citiesNormalizeText(lines.join(' '));
  if (/\bcp\b.*\brtt\b|\bcp\s*[-/]\s*rc/i.test(joined)) return 'CP / RC / RTT';
  if (/\bmaladie\b/i.test(joined)) return 'Maladie / AT';
  return '';
}

function applyAffine2D(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
  ];
}

function medianOf(arr, fallback = 75) {
  if (!arr.length) return fallback;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function isPlateText(str) {
  const s = String(str || '').trim().toUpperCase();
  return /^[A-Z]{2}[- ]?\d{3}[- ]?[A-Z]{2}-?$/.test(s);
}

function formatWeekdaysShort(daysSet) {
  const ordered = WEEKDAY_ORDER.filter((d) => daysSet.has(d));
  if (!ordered.length) return '';
  if (ordered.length === 1) return WEEKDAY_SHORT[ordered[0]];

  const indices = ordered.map((d) => WEEKDAY_ORDER.indexOf(d));
  const contiguous = indices[indices.length - 1] - indices[0] === indices.length - 1;
  if (contiguous) {
    return `${WEEKDAY_SHORT[ordered[0]]}–${WEEKDAY_SHORT[ordered[ordered.length - 1]]}`;
  }
  return ordered.map((d) => WEEKDAY_SHORT[d]).join(', ');
}

function extractDaysForHit(colRows, hitY, contactY) {
  const dayRows = [];
  for (const row of colRows) {
    if (contactY && row.y >= contactY - 4) continue;
    const norm = citiesNormalizeText(row.str);
    if (norm.includes('planning')) continue;
    const found = WEEKDAY_REGEXES.filter(({ re }) => re.test(norm)).map(({ day }) => day);
    if (found.length) {
      dayRows.push({ y: row.y, days: found });
    }
  }
  if (!dayRows.length) return '';

  dayRows.sort((a, b) => a.y - b.y);
  const clusters = [];
  for (const dr of dayRows) {
    const prev = clusters[clusters.length - 1];
    if (prev && dr.y - prev.maxY <= 26) {
      prev.maxY = dr.y;
      dr.days.forEach((d) => prev.days.add(d));
    } else {
      clusters.push({ minY: dr.y, maxY: dr.y, days: new Set(dr.days) });
    }
  }

  const below = clusters.filter((c) => c.minY >= hitY - 4);
  const chosen = below.length
    ? below[0]
    : [...clusters].sort((a, b) => Math.abs(a.minY - hitY) - Math.abs(b.minY - hitY))[0];

  return formatWeekdaysShort(chosen.days);
}

function groupHorizItemsTight(horizItems, maxGap = 10) {
  const rows = [];
  for (const it of horizItems) {
    let row = rows.find((r) => Math.abs(r.y - it.y) <= 5);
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
        cur = { str: it.str, x: it.x, endX: it.endX, y: row.y, fontSize: it.fontSize };
      } else if (it.x - cur.endX <= maxGap) {
        cur.str += ' ' + it.str;
        cur.endX = Math.max(cur.endX, it.endX);
      } else {
        cells.push({ ...cur, cx: (cur.x + cur.endX) / 2 });
        cur = { str: it.str, x: it.x, endX: it.endX, y: row.y, fontSize: it.fontSize };
      }
    }
    if (cur) {
      cells.push({ ...cur, cx: (cur.x + cur.endX) / 2 });
    }
  }
  return cells;
}

function buildColumnsFromAnchors(tightCells) {
  const contactCells = tightCells.filter((c) => /^contact\s*:?$/i.test(c.str.trim()));
  const shiftCells = tightCells.filter((c) => /^travaux\s*de\s*:/i.test(citiesNormalizeText(c.str)));
  const rawAnchors = contactCells.length >= 2 ? contactCells : shiftCells;

  if (!rawAnchors.length) {
    return { columns: [], medianWidth: 75, contactY: 0 };
  }

  const contactY = medianOf(rawAnchors.map((c) => c.y), 0);
  const sorted = [...rawAnchors].sort((a, b) => a.cx - b.cx);

  const centers = [];
  for (const a of sorted) {
    const prev = centers[centers.length - 1];
    if (prev && a.cx - prev.cx < 20) {
      prev.cx = (prev.cx + a.cx) / 2;
      prev.y = Math.min(prev.y, a.y);
    } else {
      centers.push({ cx: a.cx, y: a.y });
    }
  }

  const gaps = [];
  for (let i = 1; i < centers.length; i++) {
    const g = centers[i].cx - centers[i - 1].cx;
    if (g >= 25 && g <= 220) gaps.push(g);
  }
  const medianWidth = medianOf(gaps, 75);

  const columns = centers.map((c, i) => {
    const hasLeftNeighbor = i > 0 && (c.cx - centers[i - 1].cx) <= medianWidth * 1.45;
    const hasRightNeighbor = i < centers.length - 1 && (centers[i + 1].cx - c.cx) <= medianWidth * 1.45;
    const left = hasLeftNeighbor ? (centers[i - 1].cx + c.cx) / 2 : c.cx - medianWidth / 2;
    const right = hasRightNeighbor ? (c.cx + centers[i + 1].cx) / 2 : c.cx + medianWidth / 2;
    return { index: i, cx: c.cx, left, right, contactY: c.y };
  });

  return { columns, medianWidth, contactY };
}

function reconstructSlantedLines(slantedItems) {
  if (!slantedItems.length) return [];
  const sorted = [...slantedItems].sort((a, b) => a.xBase - b.xBase);
  const lineGroups = [];

  for (const it of sorted) {
    const prev = lineGroups[lineGroups.length - 1];
    if (prev && Math.abs(it.xBase - prev.avgXBase) <= 12) {
      prev.items.push(it);
      prev.avgXBase = prev.items.reduce((s, x) => s + x.xBase, 0) / prev.items.length;
    } else {
      lineGroups.push({ avgXBase: it.xBase, items: [it] });
    }
  }

  return lineGroups.map((g) => {
    g.items.sort((a, b) => a.along - b.along);
    return g.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim();
  }).filter(Boolean);
}

// Spécificité des plannings (Maxime, 2026-12-23) : sur les plannings de
// l'entreprise, le chantier libellé « Gretz » est en réalité le chantier
// de Troyes — pour toutes les personnes concernées. Cet alias ne
// s'applique QU'aux noms de chantier extraits d'un planning (fonction
// parseUserSitesFromPlanningFile ci-dessous) : la correspondance
// générale des communes n'est pas modifiée, Gretz et
// Gretz-Armainvilliers restent des communes reconnues partout ailleurs.
// Clé = nom résolu normalisé (normCityStr), valeur = nom à afficher.
const PLANNING_SITE_CITY_ALIASES = new Map([
  ['gretz', 'Troyes'],
  ['gretz armainvilliers', 'Troyes']
]);

function planningSiteCityAlias(city) {
  if (!city) return '';
  return PLANNING_SITE_CITY_ALIASES.get(normCityStr(city)) || city;
}

async function parseUserSitesFromPlanningFile(file, userTokens) {
  if (!file || !userTokens || !userTokens.length || !window.pdfjsLib) return null;

  await ensureFrenchCitiesLoaded();

  const normalizedTokens = [...new Set(
    userTokens
      .flatMap((t) => citiesNormalizeText(t).split(/[^a-z0-9]+/))
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
  )];
  if (!normalizedTokens.length) return null;
  const userTokenSet = new Set(normalizedTokens);

  const extractNameWords = (text) => citiesNormalizeText(text)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  const matchesTokens = (text) => {
    const words = extractNameWords(text);
    if (!words.length) return false;
    const wordSet = new Set(words);
    return normalizedTokens.length >= 2
      ? normalizedTokens.every((t) => wordSet.has(t))
      : wordSet.has(normalizedTokens[0]);
  };

  const pdf = await pdfjsLib.getDocument({
    data: await file.arrayBuffer(),
    verbosity: pdfjsLib.VerbosityLevel?.ERRORS ?? 0
  }).promise;
  const results = [];

  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();

      const horizItems = [];
      const slantedItems = [];

      for (const it of content.items) {
        const str = citiesFixPdfEncoding(String(it.str || ''))
          .replace(/\u00a0|\u202f/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        if (!str) continue;

        const m = applyAffine2D(viewport.transform, it.transform || [1, 0, 0, 1, 0, 0]);
        const [ta, tb, tc, td, tx, ty] = m;
        const len = Math.hypot(ta, tb) || 1;
        const fontSize = Math.hypot(tc, td) || len;
        const rawWidth = Math.max(4, Math.abs(Number(it.width) || str.length * fontSize * 0.5));

        if (Math.abs(tb) > 0.15 * len) {
          const ux = ta / len;
          const uy = tb / len;
          const px = tx + 0.35 * tc;
          const py = ty + 0.35 * td;
          slantedItems.push({
            str,
            ta,
            tb,
            ty,
            px,
            py,
            along: px * ux + py * uy
          });
        } else {
          const x0 = ta >= 0 ? tx : tx - rawWidth;
          const x1 = x0 + rawWidth;
          horizItems.push({
            str,
            x: x0,
            endX: x1,
            cx: (x0 + x1) / 2,
            y: ty,
            fontSize
          });
        }
      }

      if (!horizItems.length) continue;

      const tightCells = groupHorizItemsTight(horizItems, 10);
      const { columns, medianWidth, contactY } = buildColumnsFromAnchors(tightCells);

      const headerSlanted = slantedItems.filter((s) => s.py < viewport.height * 0.65);

      let headerBottomY = 0;
      if (headerSlanted.length) {
        const maxSlantedY = Math.max(...headerSlanted.map((s) => Math.max(s.ty, s.py)));
        const bodyTopCandidates = tightCells
          .filter((c) => c.y > maxSlantedY - 4 && (!contactY || c.y < contactY - 20))
          .map((c) => c.y - Math.min(12, c.fontSize || 9));
        const minBodyTopY = bodyTopCandidates.length
          ? Math.min(...bodyTopCandidates)
          : maxSlantedY + 10;
        headerBottomY = (maxSlantedY + minBodyTopY) / 2;

        for (const s of headerSlanted) {
          s.xBase = Math.abs(s.tb) > 0.01
            ? s.px + (headerBottomY - s.py) * (s.ta / s.tb)
            : s.px;
        }
      }

      const colBuckets = new Map();
      const getOrCreateColForX = (cx) => {
        for (const col of columns) {
          if (cx >= col.left && cx <= col.right) return col;
        }
        for (const col of colBuckets.keys()) {
          if (col.virtual && cx >= col.left && cx <= col.right) return col;
        }
        let left = cx - medianWidth / 2;
        let right = cx + medianWidth / 2;
        for (const col of columns) {
          if (col.right <= cx && col.right > left) left = col.right;
          if (col.left >= cx && col.left < right) right = col.left;
        }
        const vCol = { index: 1000 + colBuckets.size, cx, left, right, contactY, virtual: true };
        colBuckets.set(vCol, []);
        return vCol;
      };

      for (const col of columns) colBuckets.set(col, []);
      for (const it of horizItems) {
        if (it.y > viewport.height - 26 && /planning\s+hebdomadaire/i.test(citiesNormalizeText(it.str))) continue;
        const col = getOrCreateColForX(it.cx);
        colBuckets.get(col).push(it);
      }

      for (const [col, colHorizItems] of colBuckets.entries()) {
        if (!colHorizItems.length) continue;

        const rowMap = [];
        for (const it of colHorizItems) {
          let r = rowMap.find((x) => Math.abs(x.y - it.y) <= 5);
          if (!r) {
            r = { y: it.y, items: [] };
            rowMap.push(r);
          }
          r.items.push(it);
        }
        const colRows = rowMap
          .map((r) => {
            r.items.sort((a, b) => a.x - b.x);
            return {
              y: r.y,
              str: r.items.map((x) => x.str).join(' ').replace(/\s+/g, ' ').trim()
            };
          })
          .sort((a, b) => a.y - b.y);

        const hits = [];
        for (let i = 0; i < colRows.length; i++) {
          const row = colRows[i];
          if (col.contactY && row.y >= col.contactY - 4) continue;
          if (matchesTokens(row.str)) {
            hits.push({ y: row.y });
          } else if (
            normalizedTokens.length >= 2 &&
            i + 1 < colRows.length &&
            colRows[i + 1].y - row.y <= 16 &&
            (!col.contactY || colRows[i + 1].y < col.contactY - 4)
          ) {
            // N'associe deux lignes consécutives que si elles correspondent à un même nom coupé sur 2 lignes
            const w1 = extractNameWords(row.str);
            const w2 = extractNameWords(colRows[i + 1].str);
            const line1Fits = w1.length > 0 && w1.some((w) => userTokenSet.has(w)) && w1.every((w) => userTokenSet.has(w) || w.length <= 2);
            const line2Fits = w2.length > 0 && w2.some((w) => userTokenSet.has(w)) && w2.every((w) => userTokenSet.has(w) || w.length <= 2);
            if (line1Fits && line2Fits && matchesTokens(`${row.str} ${colRows[i + 1].str}`)) {
              hits.push({ y: row.y });
              i++;
            }
          }
        }

        if (!hits.length) continue;

        const colSlanted = headerSlanted.filter((s) => s.xBase >= col.left - 4 && s.xBase <= col.right + 4);
        const slantedLines = reconstructSlantedLines(colSlanted);

        // 1. Ville dans l'en-tête en biais recomposé (gère aussi les noms multi-lignes et exclut Nord-Pas-de-Calais)
        let city = slantedLines.length ? matchFrenchCityInText(slantedLines.join(' ')) : '';

        // 2. Si aucune ville dans l'en-tête en biais, vérifie la sous-ligne horizontale dédiée (ex. "GRETZ") par correspondance exacte
        if (!city) {
          for (let i = 0; i < colRows.length; i++) {
            const r = colRows[i];
            if (r.y >= hits[0].y - 4) break;
            if (headerBottomY && r.y > headerBottomY + 42) break;
            const next = colRows[i + 1];
            const followedByPlate = next && (next.y - r.y <= 18) && isPlateText(next.str);
            if (followedByPlate || isPlateText(r.str)) continue;
            if (/\b(?:lundi|mardi|mercredi|jeudi|vendredi|samedi)\b/i.test(citiesNormalizeText(r.str))) continue;
            const exactNorm = normCityStr(r.str);
            if (exactNorm && !AMBIGUOUS_SINGLE_WORDS.has(exactNorm) && FRENCH_CITIES_MAP.has(exactNorm)) {
              city = FRENCH_CITIES_MAP.get(exactNorm);
              break;
            }
          }
        }

        // Spécificité planning « Gretz » → Troyes (Maxime, 2026-12-23) :
        // appliquée ici, sur la ville issue du planning, avant le calcul
        // du libellé — elle couvre donc tous les affichages alimentés
        // par cette extraction (accueil, déplacements, pointages).
        city = planningSiteCityAlias(city);

        // 3. Numéro de chantier à 3 chiffres (repli si aucune ville n'est écrite)
        const code3 = extractSiteCode3(slantedLines);

        // 4. Régime Jour / Nuit de cette colonne
        const shiftRow = colRows.find((r) => /travaux\s*de\s*:\s*(jour|nuit)/i.test(citiesNormalizeText(r.str)))
          || colRows.find((r) => col.contactY && r.y >= col.contactY && /\b(jour|nuit)\b/i.test(citiesNormalizeText(r.str)));
        const shiftMatch = shiftRow ? citiesNormalizeText(shiftRow.str).match(/\b(jour|nuit)\b/i) : null;
        const shift = shiftMatch ? citiesCapitalizeFirst(shiftMatch[1].toLowerCase()) : '';

        const label = city || code3 || extractSpecialStatus(slantedLines);
        if (!label) continue;

        for (const hit of hits) {
          const daysLabel = extractDaysForHit(colRows, hit.y, col.contactY);
          results.push({
            label,
            city,
            code3,
            shift,
            daysLabel,
            orderX: col.cx
          });
        }
      }
    }
  } finally {
    await pdf.destroy().catch(() => {});
  }

  if (!results.length) return null;

  const dayWeight = (txt) => {
    const n = normCityStr(txt);
    if (!n) return 0;
    if (n.includes('lun')) return 1;
    if (n.includes('mar')) return 2;
    if (n.includes('mer')) return 3;
    if (n.includes('jeu')) return 4;
    if (n.includes('ven')) return 5;
    if (n.includes('sam')) return 6;
    return 10;
  };
  results.sort((a, b) => {
    const wa = dayWeight(a.daysLabel);
    const wb = dayWeight(b.daysLabel);
    return wa !== wb ? wa - wb : a.orderX - b.orderX;
  });

  return results;
}