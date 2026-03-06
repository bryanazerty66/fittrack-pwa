const DB_NAME = 'fittrack';
const DB_VERSION = 2;

const STORES = {
  user: { keyPath: 'id', autoIncrement: true },
  exercises: { keyPath: 'id', autoIncrement: true, indexes: [['muscleGroup', 'muscleGroup'], ['type', 'type']] },
  workoutPlans: { keyPath: 'id', autoIncrement: true, indexes: [['dayOfWeek', 'dayOfWeek']] },
  workoutSessions: { keyPath: 'id', autoIncrement: true, indexes: [['date', 'date']] },
  exerciseLogs: { keyPath: 'id', autoIncrement: true, indexes: [['sessionId', 'sessionId'], ['exerciseId', 'exerciseId'], ['timestamp', 'timestamp']] },
  xpEvents: { keyPath: 'id', autoIncrement: true, indexes: [['timestamp', 'timestamp'], ['type', 'type']] },
  weightHistory: { keyPath: 'id', autoIncrement: true, indexes: [['date', 'date']] },
};

let _db = null;

function openDB() {
  if (_db) return Promise.resolve(_db);

  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      for (const [name, cfg] of Object.entries(STORES)) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: cfg.keyPath, autoIncrement: cfg.autoIncrement });
          if (cfg.indexes) {
            for (const [idxName, idxKey] of cfg.indexes) {
              store.createIndex(idxName, idxKey, { unique: false });
            }
          }
        }
      }
    };

    req.onsuccess = (e) => {
      _db = e.target.result;
      resolve(_db);
    };

    req.onerror = (e) => reject(e.target.error);
  });
}

function tx(storeName, mode = 'readonly') {
  return openDB().then((db) => {
    const transaction = db.transaction(storeName, mode);
    return transaction.objectStore(storeName);
  });
}

function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const DB = {
  async put(storeName, data) {
    const store = await tx(storeName, 'readwrite');
    return reqToPromise(store.put(data));
  },

  async get(storeName, id) {
    const store = await tx(storeName, 'readonly');
    return reqToPromise(store.get(id));
  },

  async getAll(storeName) {
    const store = await tx(storeName, 'readonly');
    return reqToPromise(store.getAll());
  },

  async getAllByIndex(storeName, indexName, value) {
    const store = await tx(storeName, 'readonly');
    const index = store.index(indexName);
    return reqToPromise(index.getAll(value));
  },

  async delete(storeName, id) {
    const store = await tx(storeName, 'readwrite');
    return reqToPromise(store.delete(id));
  },

  async clear(storeName) {
    const store = await tx(storeName, 'readwrite');
    return reqToPromise(store.clear());
  },

  async count(storeName) {
    const store = await tx(storeName, 'readonly');
    return reqToPromise(store.count());
  },

  async getUser() {
    const users = await this.getAll('user');
    return users[0] || null;
  },

  async saveUser(userData) {
    const existing = await this.getUser();
    if (existing) userData.id = existing.id;
    return this.put('user', userData);
  },

  async getExerciseLogsForExercise(exerciseId) {
    return this.getAllByIndex('exerciseLogs', 'exerciseId', exerciseId);
  },

  async getSessionsByDate(dateStr) {
    return this.getAllByIndex('workoutSessions', 'date', dateStr);
  },

  async getPlanForDay(dayOfWeek) {
    const plans = await this.getAllByIndex('workoutPlans', 'dayOfWeek', dayOfWeek);
    return plans[0] || null;
  },

  async getRecentSessions(limit = 30) {
    const all = await this.getAll('workoutSessions');
    return all.sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, limit);
  },

  async getMaxWeightHistory(exerciseId) {
    const logs = await this.getExerciseLogsForExercise(exerciseId);
    const byDate = {};
    for (const log of logs) {
      if (!log.weight) continue;
      const date = new Date(log.timestamp).toISOString().slice(0, 10);
      if (!byDate[date] || log.weight > byDate[date]) {
        byDate[date] = log.weight;
      }
    }
    return Object.entries(byDate)
      .map(([date, weight]) => ({ date, weight }))
      .sort((a, b) => a.date.localeCompare(b.date));
  },

  async logWeight(weightKg, note = '') {
    const dateStr = new Date().toISOString().slice(0, 10);
    const existing = await this.getAllByIndex('weightHistory', 'date', dateStr);
    const entry = existing[0] || { date: dateStr };
    entry.weight = weightKg;
    entry.note = note;
    entry.timestamp = new Date().toISOString();
    await this.put('weightHistory', entry);

    const user = await this.getUser();
    if (user) {
      user.weight = weightKg;
      await this.saveUser(user);
    }
    return entry;
  },

  async getWeightHistory(limit = 90) {
    const all = await this.getAll('weightHistory');
    return all.sort((a, b) => a.date.localeCompare(b.date)).slice(-limit);
  },
};

async function seedDefaultData() {
  const exerciseCount = await DB.count('exercises');
  if (exerciseCount > 0) return;

  const defaultExercises = [
    // ── PECTORAUX ──
    { name: 'Développé Couché Barre', type: 'muscu', muscleGroup: 'Pectoraux', secondaryMuscles: 'Triceps, Épaules ant.', equipment: 'Barre', difficulty: 'Intermédiaire', description: 'Allongé sur un banc plat, descendre la barre au niveau des pectoraux puis pousser.' },
    { name: 'Développé Incliné Haltères', type: 'muscu', muscleGroup: 'Pectoraux', secondaryMuscles: 'Triceps, Épaules ant.', equipment: 'Haltères', difficulty: 'Intermédiaire', description: 'Banc incliné 30-45°. Cible le haut des pectoraux.' },
    { name: 'Développé Couché Haltères', type: 'muscu', muscleGroup: 'Pectoraux', secondaryMuscles: 'Triceps, Épaules ant.', equipment: 'Haltères', difficulty: 'Intermédiaire', description: 'Comme le développé barre mais avec haltères pour plus d\'amplitude.' },
    { name: 'Pompes', type: 'muscu', muscleGroup: 'Pectoraux', secondaryMuscles: 'Triceps, Abdos', equipment: 'Poids du corps', difficulty: 'Débutant', description: 'Corps gainé, descendre la poitrine au sol et pousser.' },
    { name: 'Dips Pectoraux', type: 'muscu', muscleGroup: 'Pectoraux', secondaryMuscles: 'Triceps, Épaules ant.', equipment: 'Barres parallèles', difficulty: 'Avancé', description: 'Se pencher légèrement en avant pour cibler les pectoraux.' },
    { name: 'Écarté Poulie Vis-à-vis', type: 'muscu', muscleGroup: 'Pectoraux', secondaryMuscles: 'Épaules ant.', equipment: 'Poulie', difficulty: 'Intermédiaire', description: 'Debout entre deux poulies, ramener les mains devant soi en arc de cercle.' },
    { name: 'Écarté Couché Haltères', type: 'muscu', muscleGroup: 'Pectoraux', secondaryMuscles: 'Épaules ant.', equipment: 'Haltères', difficulty: 'Intermédiaire', description: 'Allongé, ouvrir les bras en arc puis ramener. Isolation pectorale.' },

    // ── DOS ──
    { name: 'Tractions Pronation', type: 'muscu', muscleGroup: 'Dos', secondaryMuscles: 'Biceps, Avant-bras', equipment: 'Barre fixe', difficulty: 'Avancé', description: 'Prise large paumes vers l\'avant. Tirer le menton au-dessus de la barre.' },
    { name: 'Tractions Supination', type: 'muscu', muscleGroup: 'Dos', secondaryMuscles: 'Biceps', equipment: 'Barre fixe', difficulty: 'Intermédiaire', description: 'Prise serrée paumes vers soi. Recrute davantage les biceps.' },
    { name: 'Rowing Barre', type: 'muscu', muscleGroup: 'Dos', secondaryMuscles: 'Biceps, Lombaires', equipment: 'Barre', difficulty: 'Intermédiaire', description: 'Penché en avant, tirer la barre vers le nombril. Dos plat.' },
    { name: 'Rowing Haltère Un Bras', type: 'muscu', muscleGroup: 'Dos', secondaryMuscles: 'Biceps, Rhomboïdes', equipment: 'Haltère', difficulty: 'Débutant', description: 'Un genou sur le banc, tirer l\'haltère vers la hanche.' },
    { name: 'Tirage Vertical Poulie', type: 'muscu', muscleGroup: 'Dos', secondaryMuscles: 'Biceps', equipment: 'Poulie haute', difficulty: 'Débutant', description: 'Tirer la barre vers la poitrine, serrer les omoplates.' },
    { name: 'Tirage Horizontal Poulie', type: 'muscu', muscleGroup: 'Dos', secondaryMuscles: 'Biceps, Rhomboïdes', equipment: 'Poulie basse', difficulty: 'Débutant', description: 'Assis, tirer la poignée vers l\'abdomen.' },
    { name: 'Soulevé de Terre', type: 'muscu', muscleGroup: 'Dos', secondaryMuscles: 'Ischio-jambiers, Fessiers, Lombaires', equipment: 'Barre', difficulty: 'Avancé', description: 'Mouvement complet : soulever la barre du sol jusqu\'aux hanches.' },

    // ── ÉPAULES ──
    { name: 'Développé Militaire Barre', type: 'muscu', muscleGroup: 'Épaules', secondaryMuscles: 'Triceps, Trapèzes', equipment: 'Barre', difficulty: 'Intermédiaire', description: 'Debout, pousser la barre au-dessus de la tête.' },
    { name: 'Développé Haltères Assis', type: 'muscu', muscleGroup: 'Épaules', secondaryMuscles: 'Triceps', equipment: 'Haltères', difficulty: 'Intermédiaire', description: 'Assis sur banc, pousser les haltères au-dessus de la tête.' },
    { name: 'Élévations Latérales', type: 'muscu', muscleGroup: 'Épaules', secondaryMuscles: 'Trapèzes', equipment: 'Haltères', difficulty: 'Débutant', description: 'Lever les bras sur les côtés jusqu\'à l\'horizontale. Cible le deltoïde moyen.' },
    { name: 'Élévations Frontales', type: 'muscu', muscleGroup: 'Épaules', secondaryMuscles: 'Pectoraux sup.', equipment: 'Haltères', difficulty: 'Débutant', description: 'Lever les bras devant soi. Cible le deltoïde antérieur.' },
    { name: 'Oiseau (Élévations Post.)', type: 'muscu', muscleGroup: 'Épaules', secondaryMuscles: 'Rhomboïdes, Trapèzes', equipment: 'Haltères', difficulty: 'Intermédiaire', description: 'Penché en avant, lever les bras sur les côtés. Deltoïde postérieur.' },
    { name: 'Face Pull', type: 'muscu', muscleGroup: 'Épaules', secondaryMuscles: 'Trapèzes, Rotateurs ext.', equipment: 'Poulie haute', difficulty: 'Débutant', description: 'Tirer la corde vers le visage, coudes hauts. Santé de l\'épaule.' },

    // ── JAMBES (Quadriceps) ──
    { name: 'Squat Barre', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Fessiers, Lombaires, Abdos', equipment: 'Barre', difficulty: 'Intermédiaire', description: 'Barre sur les trapèzes, descendre cuisses parallèles au sol.' },
    { name: 'Front Squat', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Fessiers, Abdos', equipment: 'Barre', difficulty: 'Avancé', description: 'Barre sur les clavicules. Plus de recrutement des quadriceps.' },
    { name: 'Presse à Cuisses', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Fessiers', equipment: 'Machine', difficulty: 'Débutant', description: 'Pousser la plateforme avec les pieds. Réglage pieds pour cibler quads ou fessiers.' },
    { name: 'Fentes Marchées', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Fessiers, Ischio-jambiers', equipment: 'Haltères', difficulty: 'Intermédiaire', description: 'Un pas en avant, genou arrière vers le sol, alterner.' },
    { name: 'Hack Squat', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Fessiers', equipment: 'Machine', difficulty: 'Intermédiaire', description: 'Machine inclinée. Isolation quadriceps sans stress lombaire.' },
    { name: 'Leg Extension', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: '', equipment: 'Machine', difficulty: 'Débutant', description: 'Assis, extension des jambes. Isolation pure des quadriceps.' },
    { name: 'Leg Curl Allongé', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Mollets', equipment: 'Machine', difficulty: 'Débutant', description: 'Allongé sur le ventre, ramener les talons vers les fesses. Ischio-jambiers.' },
    { name: 'Soulevé de Terre Roumain', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Fessiers, Lombaires', equipment: 'Barre', difficulty: 'Intermédiaire', description: 'Jambes quasi-tendues, pencher le buste en gardant le dos droit. Ischio-jambiers.' },
    { name: 'Hip Thrust', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: 'Ischio-jambiers', equipment: 'Barre', difficulty: 'Intermédiaire', description: 'Dos sur un banc, pousser les hanches vers le haut. Roi des fessiers.' },
    { name: 'Mollets Debout', type: 'muscu', muscleGroup: 'Jambes', secondaryMuscles: '', equipment: 'Machine', difficulty: 'Débutant', description: 'Monter sur la pointe des pieds. Cible les mollets (gastrocnémien).' },

    // ── BICEPS ──
    { name: 'Curl Barre Debout', type: 'muscu', muscleGroup: 'Biceps', secondaryMuscles: 'Avant-bras', equipment: 'Barre', difficulty: 'Débutant', description: 'Debout, fléchir les coudes pour monter la barre. Coudes fixes au corps.' },
    { name: 'Curl Haltères Alternés', type: 'muscu', muscleGroup: 'Biceps', secondaryMuscles: 'Avant-bras', equipment: 'Haltères', difficulty: 'Débutant', description: 'Un bras après l\'autre, avec rotation du poignet (supination).' },
    { name: 'Curl Marteau', type: 'muscu', muscleGroup: 'Biceps', secondaryMuscles: 'Brachial, Avant-bras', equipment: 'Haltères', difficulty: 'Débutant', description: 'Paumes face à face. Cible le brachial et le brachio-radial.' },
    { name: 'Curl Pupitre (Larry Scott)', type: 'muscu', muscleGroup: 'Biceps', secondaryMuscles: '', equipment: 'Barre EZ', difficulty: 'Intermédiaire', description: 'Coudes sur le pupitre. Isolation stricte du biceps, pas de triche.' },
    { name: 'Curl Incliné Haltères', type: 'muscu', muscleGroup: 'Biceps', secondaryMuscles: '', equipment: 'Haltères', difficulty: 'Intermédiaire', description: 'Banc incliné 45°. Étirement maximal du biceps.' },

    // ── TRICEPS ──
    { name: 'Dips Triceps', type: 'muscu', muscleGroup: 'Triceps', secondaryMuscles: 'Pectoraux, Épaules', equipment: 'Barres parallèles', difficulty: 'Intermédiaire', description: 'Corps droit vertical pour cibler les triceps.' },
    { name: 'Extension Poulie Haute', type: 'muscu', muscleGroup: 'Triceps', secondaryMuscles: '', equipment: 'Poulie', difficulty: 'Débutant', description: 'Pousser la barre ou corde vers le bas, coudes fixes au corps.' },
    { name: 'Barre au Front (Skull Crusher)', type: 'muscu', muscleGroup: 'Triceps', secondaryMuscles: '', equipment: 'Barre EZ', difficulty: 'Intermédiaire', description: 'Allongé, descendre la barre vers le front puis extension.' },
    { name: 'Extension Au-dessus de la Tête', type: 'muscu', muscleGroup: 'Triceps', secondaryMuscles: '', equipment: 'Haltère', difficulty: 'Débutant', description: 'Un haltère à deux mains au-dessus de la tête, fléchir puis tendre.' },
    { name: 'Kickback Haltère', type: 'muscu', muscleGroup: 'Triceps', secondaryMuscles: '', equipment: 'Haltère', difficulty: 'Débutant', description: 'Penché en avant, tendre le bras vers l\'arrière. Contraction au sommet.' },

    // ── ABDOS ──
    { name: 'Crunch', type: 'muscu', muscleGroup: 'Abdos', secondaryMuscles: '', equipment: 'Poids du corps', difficulty: 'Débutant', description: 'Allongé, enrouler le buste vers les genoux. Grand droit supérieur.' },
    { name: 'Planche (Gainage)', type: 'muscu', muscleGroup: 'Abdos', secondaryMuscles: 'Lombaires, Épaules', equipment: 'Poids du corps', difficulty: 'Débutant', description: 'Sur les avant-bras, corps aligné. Maintenir la position.' },
    { name: 'Relevé de Jambes Suspendu', type: 'muscu', muscleGroup: 'Abdos', secondaryMuscles: 'Fléchisseurs hanches', equipment: 'Barre fixe', difficulty: 'Avancé', description: 'Suspendu à la barre, monter les jambes tendues.' },
    { name: 'Russian Twist', type: 'muscu', muscleGroup: 'Abdos', secondaryMuscles: 'Obliques', equipment: 'Poids du corps', difficulty: 'Intermédiaire', description: 'Assis incliné, rotation du buste gauche-droite. Cible les obliques.' },
    { name: 'Ab Wheel Rollout', type: 'muscu', muscleGroup: 'Abdos', secondaryMuscles: 'Épaules, Lombaires', equipment: 'Roue abdominale', difficulty: 'Avancé', description: 'Rouler vers l\'avant en gardant le dos plat, puis revenir.' },
    { name: 'Crunch Poulie Haute', type: 'muscu', muscleGroup: 'Abdos', secondaryMuscles: '', equipment: 'Poulie', difficulty: 'Intermédiaire', description: 'À genoux, tirer la corde en enroulant le buste. Permet de charger.' },

    // ── CARDIO ──
    { name: 'Course sur Tapis', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Jambes, Cardio-vasculaire', equipment: 'Tapis de course', difficulty: 'Débutant', description: 'Course continue ou intervalles. Régler vitesse et inclinaison.' },
    { name: 'Vélo Elliptique', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Jambes, Bras', equipment: 'Elliptique', difficulty: 'Débutant', description: 'Mouvement fluide, faible impact articulaire. Cardio complet.' },
    { name: 'Rameur (Ergomètre)', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Dos, Jambes, Bras', equipment: 'Rameur', difficulty: 'Intermédiaire', description: 'Pousser avec les jambes, tirer avec le dos. Mouvement complet.' },
    { name: 'Vélo Stationnaire', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Quadriceps, Mollets', equipment: 'Vélo', difficulty: 'Débutant', description: 'Pédalage assis ou debout. Ajuster la résistance.' },
    { name: 'Corde à Sauter', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Mollets, Épaules, Coordination', equipment: 'Corde', difficulty: 'Intermédiaire', description: 'Sauts légers sur la pointe des pieds. Excellent pour l\'endurance.' },
    { name: 'HIIT Burpees', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Full body', equipment: 'Poids du corps', difficulty: 'Avancé', description: 'Squat → planche → pompe → saut. Le brûleur de calories ultime.' },
    { name: 'Marche Inclinée (Tapis)', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Fessiers, Mollets', equipment: 'Tapis de course', difficulty: 'Débutant', description: 'Marche rapide avec forte inclinaison (10-15%). Brûle les graisses.' },
    { name: 'Stairmaster', type: 'cardio', muscleGroup: 'Cardio', secondaryMuscles: 'Fessiers, Quadriceps', equipment: 'Machine escalier', difficulty: 'Intermédiaire', description: 'Simulateur d\'escaliers. Intense pour le bas du corps.' },
  ];

  for (const ex of defaultExercises) {
    await DB.put('exercises', ex);
  }

  const userCount = await DB.count('user');
  if (userCount === 0) {
    await DB.put('user', {
      name: 'Athlète',
      weight: 75,
      height: 175,
      totalXP: 0,
      level: 0,
      createdAt: new Date().toISOString(),
      streakDays: 0,
      lastWorkoutDate: null,
    });
  }

  const defaultPlans = [
    { dayOfWeek: 1, sessionType: 'muscu', label: 'Pectoraux & Triceps', exerciseIds: [], isRest: false },
    { dayOfWeek: 2, sessionType: 'muscu', label: 'Dos & Biceps', exerciseIds: [], isRest: false },
    { dayOfWeek: 3, sessionType: 'cardio', label: 'Cardio & Abdos', exerciseIds: [], isRest: false },
    { dayOfWeek: 4, sessionType: null, label: 'Repos', exerciseIds: [], isRest: true },
    { dayOfWeek: 5, sessionType: 'muscu', label: 'Jambes', exerciseIds: [], isRest: false },
    { dayOfWeek: 6, sessionType: 'muscu', label: 'Épaules & Abdos', exerciseIds: [], isRest: false },
    { dayOfWeek: 0, sessionType: null, label: 'Repos / Récupération', exerciseIds: [], isRest: true },
  ];

  const planCount = await DB.count('workoutPlans');
  if (planCount === 0) {
    for (const plan of defaultPlans) {
      await DB.put('workoutPlans', plan);
    }
  }
}

window.DB = DB;
window.seedDefaultData = seedDefaultData;
