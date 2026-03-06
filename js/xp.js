const XP_REWARDS = {
  SET_COMPLETED: 10,
  EXERCISE_COMPLETED: 25,
  WORKOUT_COMPLETED: 50,
  PERSONAL_RECORD: 100,
};

const MAX_STREAK_BONUS_DAYS = 7;
const STREAK_BONUS_PER_DAY = 0.1;

const XP = {
  levelFromXP(totalXP) {
    return Math.floor(Math.sqrt(totalXP / 100));
  },

  xpForLevel(level) {
    return level * level * 100;
  },

  xpProgress(totalXP) {
    const currentLevel = this.levelFromXP(totalXP);
    const currentLevelXP = this.xpForLevel(currentLevel);
    const nextLevelXP = this.xpForLevel(currentLevel + 1);
    const progress = totalXP - currentLevelXP;
    const needed = nextLevelXP - currentLevelXP;
    return { currentLevel, currentLevelXP, nextLevelXP, progress, needed, percent: Math.round((progress / needed) * 100) };
  },

  streakMultiplier(streakDays) {
    const capped = Math.min(streakDays, MAX_STREAK_BONUS_DAYS);
    return 1 + (capped * STREAK_BONUS_PER_DAY);
  },

  async rewardSet(streakDays) {
    const base = XP_REWARDS.SET_COMPLETED;
    const mult = this.streakMultiplier(streakDays);
    const earned = Math.floor(base * mult);
    await this._addXPEvent('set', earned, 'Série complétée');
    return earned;
  },

  async rewardExercise(streakDays) {
    const base = XP_REWARDS.EXERCISE_COMPLETED;
    const mult = this.streakMultiplier(streakDays);
    const earned = Math.floor(base * mult);
    await this._addXPEvent('exercise', earned, 'Exercice terminé');
    return earned;
  },

  async rewardWorkout(streakDays) {
    const base = XP_REWARDS.WORKOUT_COMPLETED;
    const mult = this.streakMultiplier(streakDays);
    const earned = Math.floor(base * mult);
    await this._addXPEvent('workout', earned, 'Séance terminée');
    return earned;
  },

  async rewardPR(exerciseName) {
    const earned = XP_REWARDS.PERSONAL_RECORD;
    await this._addXPEvent('pr', earned, `Nouveau record : ${exerciseName}`);
    return earned;
  },

  async _addXPEvent(type, amount, description) {
    await DB.put('xpEvents', {
      type,
      amount,
      description,
      timestamp: new Date().toISOString(),
    });
  },

  async addXPToUser(amount) {
    const user = await DB.getUser();
    if (!user) return;

    const oldLevel = this.levelFromXP(user.totalXP);
    user.totalXP += amount;
    const newLevel = this.levelFromXP(user.totalXP);
    user.level = newLevel;
    await DB.saveUser(user);

    if (newLevel > oldLevel) {
      return { leveledUp: true, oldLevel, newLevel, totalXP: user.totalXP };
    }
    return { leveledUp: false, totalXP: user.totalXP };
  },

  async updateStreak() {
    const user = await DB.getUser();
    if (!user) return 0;

    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);

    if (user.lastWorkoutDate === today) {
      return user.streakDays;
    }

    if (user.lastWorkoutDate === yesterday) {
      user.streakDays += 1;
    } else {
      user.streakDays = 1;
    }

    user.lastWorkoutDate = today;
    await DB.saveUser(user);
    return user.streakDays;
  },

  async checkPersonalRecord(exerciseId, weight) {
    const logs = await DB.getExerciseLogsForExercise(exerciseId);
    const maxWeight = logs.reduce((max, log) => Math.max(max, log.weight || 0), 0);
    return weight > maxWeight;
  },

  getLevelTitle(level) {
    if (level < 3) return 'Débutant';
    if (level < 7) return 'Régulier';
    if (level < 12) return 'Confirmé';
    if (level < 20) return 'Expert';
    if (level < 30) return 'Athlète';
    if (level < 50) return 'Champion';
    return 'Légende';
  },
};

window.XP = XP;
