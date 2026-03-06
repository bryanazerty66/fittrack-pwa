const DB_NAME = 'fittrack';
const DB_VERSION = 1;

const STORES = {
  user: { keyPath: 'id', autoIncrement: true },
  exercises: { keyPath: 'id', autoIncrement: true, indexes: [['muscleGroup', 'muscleGroup'], ['type', 'type']] },
  workoutPlans: { keyPath: 'id', autoIncrement: true, indexes: [['dayOfWeek', 'dayOfWeek']] },
  workoutSessions: { keyPath: 'id', autoIncrement: true, indexes: [['date', 'date']] },
  exerciseLogs: { keyPath: 'id', autoIncrement: true, indexes: [['sessionId', 'sessionId'], ['exerciseId', 'exerciseId'], ['timestamp', 'timestamp']] },
  xpEvents: { keyPath: 'id', autoIncrement: true, indexes: [['timestamp', 'timestamp'], ['type', 'type']] },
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
};

async function seedDefaultData() {
  const exerciseCount = await DB.count('exercises');
  if (exerciseCount > 0) return;

  const defaultExercises = [
    { name: 'Développé Couché', type: 'muscu', muscleGroup: 'Pectoraux', equipment: 'Barre', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Pompes', type: 'muscu', muscleGroup: 'Pectoraux', equipment: 'Poids du corps', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Écarté Couché', type: 'muscu', muscleGroup: 'Pectoraux', equipment: 'Haltères', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Dips Pectoraux', type: 'muscu', muscleGroup: 'Pectoraux', equipment: 'Machine', difficulty: 'Avancé', imageUrl: '' },
    { name: 'Squat', type: 'muscu', muscleGroup: 'Jambes', equipment: 'Barre', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Presse à Cuisses', type: 'muscu', muscleGroup: 'Jambes', equipment: 'Machine', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Fentes', type: 'muscu', muscleGroup: 'Jambes', equipment: 'Haltères', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Leg Curl', type: 'muscu', muscleGroup: 'Jambes', equipment: 'Machine', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Tractions', type: 'muscu', muscleGroup: 'Dos', equipment: 'Barre fixe', difficulty: 'Avancé', imageUrl: '' },
    { name: 'Rowing Barre', type: 'muscu', muscleGroup: 'Dos', equipment: 'Barre', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Tirage Vertical', type: 'muscu', muscleGroup: 'Dos', equipment: 'Machine', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Soulevé de Terre', type: 'muscu', muscleGroup: 'Dos', equipment: 'Barre', difficulty: 'Avancé', imageUrl: '' },
    { name: 'Curl Biceps', type: 'muscu', muscleGroup: 'Bras', equipment: 'Haltères', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Extension Triceps', type: 'muscu', muscleGroup: 'Bras', equipment: 'Poulie', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Développé Militaire', type: 'muscu', muscleGroup: 'Épaules', equipment: 'Barre', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Élévations Latérales', type: 'muscu', muscleGroup: 'Épaules', equipment: 'Haltères', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Course (Tapis)', type: 'cardio', muscleGroup: 'Cardio', equipment: 'Tapis', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Vélo Elliptique', type: 'cardio', muscleGroup: 'Cardio', equipment: 'Machine', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Rameur', type: 'cardio', muscleGroup: 'Cardio', equipment: 'Machine', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Corde à Sauter', type: 'cardio', muscleGroup: 'Cardio', equipment: 'Corde', difficulty: 'Intermédiaire', imageUrl: '' },
    { name: 'Crunch', type: 'muscu', muscleGroup: 'Abdos', equipment: 'Poids du corps', difficulty: 'Débutant', imageUrl: '' },
    { name: 'Planche', type: 'muscu', muscleGroup: 'Abdos', equipment: 'Poids du corps', difficulty: 'Débutant', imageUrl: '' },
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
    { dayOfWeek: 6, sessionType: 'mixte', label: 'Full Body & Cardio', exerciseIds: [], isRest: false },
    { dayOfWeek: 0, sessionType: null, label: 'Repos / Récupération', exerciseIds: [], isRest: true },
  ];

  for (const plan of defaultPlans) {
    await DB.put('workoutPlans', plan);
  }
}

window.DB = DB;
window.seedDefaultData = seedDefaultData;
