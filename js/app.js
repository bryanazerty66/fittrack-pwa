const DAYS_FR = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const DAYS_FULL = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MUSCLE_ICONS = {
  'Pectoraux': 'accessibility_new',
  'Dos': 'fitness_center',
  'Jambes': 'directions_run',
  'Bras': 'front_hand',
  'Épaules': 'self_improvement',
  'Abdos': 'sports_gymnastics',
  'Cardio': 'monitor_heart',
};
const SESSION_TYPE_LABELS = { muscu: 'Musculation', cardio: 'Cardio', mixte: 'Mixte' };
const DIFFICULTY_COLORS = {
  'Débutant': 'bg-blue-500/20 text-blue-400',
  'Intermédiaire': 'bg-green-500/20 text-green-400',
  'Avancé': 'bg-red-500/20 text-red-400',
};

let activeSession = null;
let sessionTimer = null;
let sessionElapsed = 0;
let restTimer = null;
let restSeconds = 0;

function $(sel, ctx = document) { return ctx.querySelector(sel); }
function $$(sel, ctx = document) { return [...ctx.querySelectorAll(sel)]; }

function showPage(pageId) {
  $$('.page-view').forEach((el) => el.classList.add('hidden'));
  const page = $(`#page-${pageId}`);
  if (page) page.classList.remove('hidden');

  $$('[data-nav]').forEach((el) => {
    const isActive = el.dataset.nav === pageId;
    el.classList.toggle('text-primary', isActive);
    el.classList.toggle('text-slate-500', !isActive);
    el.classList.toggle('dark:text-slate-400', !isActive);
    const icon = $('span.material-symbols-outlined', el);
    if (icon) {
      icon.style.fontVariationSettings = isActive ? "'FILL' 1" : "'FILL' 0";
    }
    const label = $('p', el);
    if (label) {
      label.classList.toggle('font-bold', isActive);
      label.classList.toggle('font-medium', !isActive);
    }
  });
}

// ── HOME PAGE ──

async function renderHome() {
  const user = await DB.getUser();
  if (!user) return;

  const xpInfo = XP.xpProgress(user.totalXP);
  const title = XP.getLevelTitle(xpInfo.currentLevel);

  $('#home-greeting').textContent = `Bonjour, ${user.name} !`;
  $('#home-subtitle').textContent = `Niveau ${xpInfo.currentLevel} — ${title}`;

  $('#home-xp-bar').style.width = `${xpInfo.percent}%`;
  $('#home-xp-text').textContent = `${user.totalXP} XP — ${xpInfo.percent}% vers Niv.${xpInfo.currentLevel + 1}`;

  const today = new Date().getDay();
  const sessions = await DB.getRecentSessions(7);
  const recentDates = new Set(sessions.map((s) => s.date));
  const weekContainer = $('#home-week');
  weekContainer.innerHTML = '';

  for (let i = 1; i <= 7; i++) {
    const dayIdx = i % 7;
    const d = new Date();
    d.setDate(d.getDate() - (today - dayIdx + 7) % 7 + (dayIdx >= today ? 0 : 0));

    const offset = dayIdx - today;
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const dateStr = date.toISOString().slice(0, 10);
    const done = recentDates.has(dateStr);
    const isToday = dayIdx === today;

    const col = document.createElement('div');
    col.className = 'flex flex-col items-center gap-2 flex-1';
    col.innerHTML = `
      <div class="w-full h-12 rounded-lg flex items-center justify-center ${done ? 'bg-primary text-white' : isToday ? 'bg-primary/20 border-2 border-primary' : 'bg-slate-200 dark:bg-slate-800 border-2 border-dashed border-slate-300 dark:border-slate-600'}">
        ${done ? '<span class="material-symbols-outlined text-sm">check</span>' : isToday ? '<span class="material-symbols-outlined text-primary text-sm">bolt</span>' : ''}
      </div>
      <span class="text-xs ${isToday ? 'font-bold text-slate-100' : 'text-slate-500'}">${DAYS_FR[dayIdx]}</span>
    `;
    weekContainer.appendChild(col);
  }

  const completedCount = recentDates.size;
  $('#home-week-count').textContent = `${completedCount}/7 jours`;

  const plan = await DB.getPlanForDay(today);
  if (plan && !plan.isRest) {
    $('#home-workout-label').textContent = plan.label;
    $('#home-workout-type').textContent = SESSION_TYPE_LABELS[plan.sessionType] || plan.sessionType;
    $('#home-start-btn').onclick = () => startWorkoutSession(plan);
  } else {
    $('#home-workout-label').textContent = 'Jour de repos';
    $('#home-workout-type').textContent = 'Récupération active';
    $('#home-start-btn').classList.add('opacity-50');
  }

  $('#home-weight').textContent = user.weight || '—';
  $('#home-streak').textContent = user.streakDays || 0;
}

// ── PLANNING PAGE ──

async function renderPlanning() {
  const container = $('#planning-list');
  container.innerHTML = '';
  const plans = await DB.getAll('workoutPlans');
  plans.sort((a, b) => {
    const order = [1, 2, 3, 4, 5, 6, 0];
    return order.indexOf(a.dayOfWeek) - order.indexOf(b.dayOfWeek);
  });

  const today = new Date().getDay();

  for (const plan of plans) {
    const isToday = plan.dayOfWeek === today;
    const div = document.createElement('div');
    div.className = `flex items-center gap-4 bg-white dark:bg-slate-900 rounded-xl p-3 shadow-sm border ${isToday ? 'border-primary' : 'border-slate-100 dark:border-slate-800'} relative overflow-hidden transition-all`;

    if (isToday) div.innerHTML += '<div class="absolute left-0 top-0 bottom-0 w-1 bg-primary"></div>';

    const icon = plan.isRest ? 'local_cafe' : (plan.sessionType === 'cardio' ? 'directions_run' : plan.sessionType === 'mixte' ? 'sports_gymnastics' : 'fitness_center');
    const iconBg = plan.isRest ? 'bg-slate-100 dark:bg-slate-800 text-slate-500' : 'bg-primary/10 text-primary';

    div.innerHTML += `
      <div class="flex items-center justify-center rounded-lg ${iconBg} shrink-0 size-12">
        <span class="material-symbols-outlined">${icon}</span>
      </div>
      <div class="flex flex-col justify-center flex-1">
        <p class="text-base ${isToday ? 'font-bold' : 'font-medium'} leading-normal line-clamp-1">
          ${DAYS_FULL[plan.dayOfWeek]}
          ${isToday ? '<span class="ml-2 text-[10px] bg-primary/20 text-primary px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Auj.</span>' : ''}
        </p>
        <p class="text-sm font-normal leading-normal text-slate-500 dark:text-slate-400 line-clamp-1">${plan.label}</p>
      </div>
      <button class="shrink-0 flex size-8 items-center justify-center text-slate-400 hover:text-primary transition-colors plan-edit-btn" data-day="${plan.dayOfWeek}">
        <span class="material-symbols-outlined text-[20px]">edit</span>
      </button>
    `;

    if (!plan.isRest && isToday) {
      div.classList.add('cursor-pointer');
      div.addEventListener('click', (e) => {
        if (e.target.closest('.plan-edit-btn')) return;
        startWorkoutSession(plan);
      });
    }

    container.appendChild(div);
  }

  $$('.plan-edit-btn').forEach((btn) => {
    btn.addEventListener('click', () => openPlanEditor(parseInt(btn.dataset.day)));
  });
}

async function openPlanEditor(dayOfWeek) {
  const plan = await DB.getPlanForDay(dayOfWeek);
  const modal = $('#plan-modal');
  modal.classList.remove('hidden');

  $('#plan-modal-title').textContent = `Modifier — ${DAYS_FULL[dayOfWeek]}`;
  $('#plan-label-input').value = plan ? plan.label : '';
  $('#plan-rest-toggle').checked = plan ? plan.isRest : false;

  const typeSelect = $('#plan-type-select');
  typeSelect.value = plan ? plan.sessionType || '' : '';

  $('#plan-save-btn').onclick = async () => {
    const updated = plan || { dayOfWeek, exerciseIds: [] };
    updated.label = $('#plan-label-input').value || 'Séance';
    updated.isRest = $('#plan-rest-toggle').checked;
    updated.sessionType = updated.isRest ? null : typeSelect.value || 'muscu';
    await DB.put('workoutPlans', updated);
    modal.classList.add('hidden');
    renderPlanning();
  };

  $('#plan-modal-close').onclick = () => modal.classList.add('hidden');
}

// ── EXERCISES PAGE ──

let currentMuscleFilter = null;

async function renderExercises() {
  const exercises = await DB.getAll('exercises');
  const groups = [...new Set(exercises.map((e) => e.muscleGroup))];

  const filtersContainer = $('#exercises-filters');
  filtersContainer.innerHTML = '';

  const allBtn = document.createElement('button');
  allBtn.className = 'snap-start shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition-colors ' +
    (!currentMuscleFilter ? 'bg-primary text-white' : 'bg-black/5 dark:bg-white/5 text-slate-700 dark:text-slate-300');
  allBtn.textContent = 'Tous';
  allBtn.onclick = () => { currentMuscleFilter = null; renderExercises(); };
  filtersContainer.appendChild(allBtn);

  for (const group of groups) {
    const btn = document.createElement('button');
    btn.className = 'snap-start shrink-0 px-4 py-2 rounded-full text-sm font-semibold transition-colors ' +
      (currentMuscleFilter === group ? 'bg-primary text-white' : 'bg-black/5 dark:bg-white/5 text-slate-700 dark:text-slate-300');
    btn.textContent = group;
    btn.onclick = () => { currentMuscleFilter = group; renderExercises(); };
    filtersContainer.appendChild(btn);
  }

  const filtered = currentMuscleFilter ? exercises.filter((e) => e.muscleGroup === currentMuscleFilter) : exercises;

  const listContainer = $('#exercises-list');
  listContainer.innerHTML = '';

  for (const ex of filtered) {
    const div = document.createElement('div');
    div.className = 'flex items-center gap-4 p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 active:scale-[0.98] transition-transform cursor-pointer';

    const icon = MUSCLE_ICONS[ex.muscleGroup] || 'fitness_center';
    const diffClass = DIFFICULTY_COLORS[ex.difficulty] || 'bg-slate-500/20 text-slate-400';

    div.innerHTML = `
      <div class="w-14 h-14 rounded-lg overflow-hidden shrink-0 bg-primary/10 flex items-center justify-center">
        <span class="material-symbols-outlined text-primary text-2xl">${icon}</span>
      </div>
      <div class="flex-1 min-w-0">
        <h3 class="font-bold text-base truncate mb-1">${ex.name}</h3>
        <p class="text-sm text-slate-500 dark:text-slate-400 mb-1 truncate">${ex.equipment} • ${ex.muscleGroup}</p>
        <span class="px-2 py-0.5 rounded text-xs font-semibold ${diffClass}">${ex.difficulty}</span>
      </div>
      <span class="text-xs text-slate-400 uppercase font-bold">${ex.type}</span>
    `;

    listContainer.appendChild(div);
  }
}

function setupExerciseSearch() {
  const input = $('#exercise-search');
  if (!input) return;
  input.addEventListener('input', async () => {
    const query = input.value.toLowerCase().trim();
    const all = await DB.getAll('exercises');
    const filtered = query
      ? all.filter((e) => e.name.toLowerCase().includes(query) || e.muscleGroup.toLowerCase().includes(query))
      : (currentMuscleFilter ? all.filter((e) => e.muscleGroup === currentMuscleFilter) : all);

    const listContainer = $('#exercises-list');
    listContainer.innerHTML = '';

    for (const ex of filtered) {
      const icon = MUSCLE_ICONS[ex.muscleGroup] || 'fitness_center';
      const diffClass = DIFFICULTY_COLORS[ex.difficulty] || 'bg-slate-500/20 text-slate-400';
      const div = document.createElement('div');
      div.className = 'flex items-center gap-4 p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10';
      div.innerHTML = `
        <div class="w-14 h-14 rounded-lg shrink-0 bg-primary/10 flex items-center justify-center">
          <span class="material-symbols-outlined text-primary text-2xl">${icon}</span>
        </div>
        <div class="flex-1 min-w-0">
          <h3 class="font-bold text-base truncate mb-1">${ex.name}</h3>
          <p class="text-sm text-slate-500 dark:text-slate-400 mb-1 truncate">${ex.equipment} • ${ex.muscleGroup}</p>
          <span class="px-2 py-0.5 rounded text-xs font-semibold ${diffClass}">${ex.difficulty}</span>
        </div>
        <span class="text-xs text-slate-400 uppercase font-bold">${ex.type}</span>
      `;
      listContainer.appendChild(div);
    }
  });
}

// ── WORKOUT SESSION ──

async function startWorkoutSession(plan) {
  const exercises = await DB.getAll('exercises');
  const sessionExercises = plan.exerciseIds && plan.exerciseIds.length > 0
    ? exercises.filter((e) => plan.exerciseIds.includes(e.id))
    : exercises.filter((e) => {
      if (plan.sessionType === 'cardio') return e.type === 'cardio';
      if (plan.sessionType === 'muscu') return e.type === 'muscu' && e.muscleGroup !== 'Cardio';
      return true;
    }).slice(0, 6);

  activeSession = {
    planLabel: plan.label,
    sessionType: plan.sessionType,
    exercises: sessionExercises,
    sets: {},
    startTime: Date.now(),
    date: new Date().toISOString().slice(0, 10),
  };

  for (const ex of sessionExercises) {
    activeSession.sets[ex.id] = ex.type === 'cardio'
      ? [{ duration: 0, intensity: 5, completed: false }]
      : [
        { weight: 0, reps: 10, completed: false },
        { weight: 0, reps: 10, completed: false },
        { weight: 0, reps: 10, completed: false },
      ];
  }

  sessionElapsed = 0;
  sessionTimer = setInterval(() => {
    sessionElapsed++;
    const h = String(Math.floor(sessionElapsed / 3600)).padStart(2, '0');
    const m = String(Math.floor((sessionElapsed % 3600) / 60)).padStart(2, '0');
    const s = String(sessionElapsed % 60).padStart(2, '0');
    const timerEl = $('#session-timer');
    if (timerEl) timerEl.textContent = `${h}:${m}:${s}`;
  }, 1000);

  Router.navigate('session');
}

function renderSession() {
  if (!activeSession) {
    Router.navigate('home');
    return;
  }

  $('#session-title').textContent = activeSession.planLabel;
  const type = SESSION_TYPE_LABELS[activeSession.sessionType] || '';
  $('#session-type-badge').textContent = type;

  const container = $('#session-exercises');
  container.innerHTML = '';

  for (const ex of activeSession.exercises) {
    const sets = activeSession.sets[ex.id];
    const isCardio = ex.type === 'cardio';
    const icon = MUSCLE_ICONS[ex.muscleGroup] || 'fitness_center';

    let setsHTML = '';

    if (isCardio) {
      setsHTML = `
        <div class="flex gap-3 items-center px-2 py-2">
          <label class="flex flex-col gap-1 flex-1">
            <span class="text-xs text-slate-500 uppercase">Durée (min)</span>
            <input type="number" class="w-full text-center bg-background-light dark:bg-background-dark border border-slate-600 rounded-lg py-2 text-base font-medium focus:ring-primary focus:border-primary cardio-duration" data-exid="${ex.id}" value="${sets[0].duration}" min="0">
          </label>
          <label class="flex flex-col gap-1 flex-1">
            <span class="text-xs text-slate-500 uppercase">Intensité (1-10)</span>
            <input type="number" class="w-full text-center bg-background-light dark:bg-background-dark border border-slate-600 rounded-lg py-2 text-base font-medium focus:ring-primary focus:border-primary cardio-intensity" data-exid="${ex.id}" value="${sets[0].intensity}" min="1" max="10">
          </label>
          <button class="session-validate-cardio mt-4 p-2 rounded-full transition-colors ${sets[0].completed ? 'text-primary' : 'text-slate-500 hover:text-primary'}" data-exid="${ex.id}">
            <span class="material-symbols-outlined text-2xl">check_circle</span>
          </button>
        </div>
      `;
    } else {
      setsHTML = sets.map((s, idx) => `
        <div class="flex items-center px-2 py-2 ${s.completed ? 'bg-primary/5' : ''} ${idx > 0 ? 'border-t border-slate-800/30' : ''}">
          <div class="w-10 flex justify-center">
            <div class="flex h-7 w-7 items-center justify-center rounded-full ${s.completed ? 'bg-primary text-white' : 'border border-slate-600 text-slate-500'} font-bold text-xs">
              ${idx + 1}
            </div>
          </div>
          <div class="flex-1 flex gap-2 justify-center">
            <input type="number" class="w-16 text-center bg-background-light dark:bg-background-dark border border-slate-600 rounded-lg py-1.5 text-sm font-medium focus:ring-primary focus:border-primary set-weight" data-exid="${ex.id}" data-set="${idx}" value="${s.weight}" placeholder="kg" min="0">
            <span class="text-slate-500 self-center">×</span>
            <input type="number" class="w-16 text-center bg-background-light dark:bg-background-dark border border-slate-600 rounded-lg py-1.5 text-sm font-medium focus:ring-primary focus:border-primary set-reps" data-exid="${ex.id}" data-set="${idx}" value="${s.reps}" placeholder="reps" min="0">
          </div>
          <button class="session-validate-set p-1 rounded-full transition-colors ${s.completed ? 'text-primary' : 'text-slate-500 hover:text-primary'}" data-exid="${ex.id}" data-set="${idx}">
            <span class="material-symbols-outlined text-xl">check_circle</span>
          </button>
        </div>
      `).join('');

      setsHTML += `
        <button class="w-full py-2 text-primary text-sm font-medium hover:bg-primary/5 transition-colors session-add-set flex items-center justify-center gap-1" data-exid="${ex.id}">
          <span class="material-symbols-outlined text-sm">add</span> Ajouter série
        </button>
      `;
    }

    const allDone = sets.every((s) => s.completed);

    const exDiv = document.createElement('div');
    exDiv.className = `rounded-xl border ${allDone ? 'border-primary/30 bg-primary/5' : 'border-slate-700'} overflow-hidden`;
    exDiv.innerHTML = `
      <div class="flex items-center gap-3 p-3 ${allDone ? 'bg-primary/10' : 'bg-slate-800/50'}">
        <div class="size-10 rounded-lg bg-primary/20 flex items-center justify-center">
          <span class="material-symbols-outlined text-primary">${icon}</span>
        </div>
        <div class="flex-1">
          <h4 class="font-bold text-sm">${ex.name}</h4>
          <p class="text-xs text-slate-500">${ex.equipment} ${allDone ? '✓ Terminé' : ''}</p>
        </div>
      </div>
      ${setsHTML}
    `;

    container.appendChild(exDiv);
  }

  $$('.session-validate-set').forEach((btn) => {
    btn.addEventListener('click', () => validateSet(parseInt(btn.dataset.exid), parseInt(btn.dataset.set)));
  });

  $$('.session-validate-cardio').forEach((btn) => {
    btn.addEventListener('click', () => validateCardio(parseInt(btn.dataset.exid)));
  });

  $$('.session-add-set').forEach((btn) => {
    btn.addEventListener('click', () => {
      const exId = parseInt(btn.dataset.exid);
      activeSession.sets[exId].push({ weight: 0, reps: 10, completed: false });
      renderSession();
    });
  });

  $$('.set-weight').forEach((input) => {
    input.addEventListener('change', () => {
      const exId = parseInt(input.dataset.exid);
      const setIdx = parseInt(input.dataset.set);
      activeSession.sets[exId][setIdx].weight = parseFloat(input.value) || 0;
    });
  });

  $$('.set-reps').forEach((input) => {
    input.addEventListener('change', () => {
      const exId = parseInt(input.dataset.exid);
      const setIdx = parseInt(input.dataset.set);
      activeSession.sets[exId][setIdx].reps = parseInt(input.value) || 0;
    });
  });

  $$('.cardio-duration').forEach((input) => {
    input.addEventListener('change', () => {
      const exId = parseInt(input.dataset.exid);
      activeSession.sets[exId][0].duration = parseInt(input.value) || 0;
    });
  });

  $$('.cardio-intensity').forEach((input) => {
    input.addEventListener('change', () => {
      const exId = parseInt(input.dataset.exid);
      activeSession.sets[exId][0].intensity = parseInt(input.value) || 5;
    });
  });

  $('#session-rest-btn').onclick = startRestTimer;
}

async function validateSet(exId, setIdx) {
  const sets = activeSession.sets[exId];
  if (sets[setIdx].completed) return;

  const weightInput = $(`.set-weight[data-exid="${exId}"][data-set="${setIdx}"]`);
  const repsInput = $(`.set-reps[data-exid="${exId}"][data-set="${setIdx}"]`);
  sets[setIdx].weight = parseFloat(weightInput.value) || 0;
  sets[setIdx].reps = parseInt(repsInput.value) || 0;
  sets[setIdx].completed = true;

  const user = await DB.getUser();
  const xpEarned = await XP.rewardSet(user.streakDays);
  await XP.addXPToUser(xpEarned);

  const isPR = await XP.checkPersonalRecord(exId, sets[setIdx].weight);
  if (isPR && sets[setIdx].weight > 0) {
    const ex = activeSession.exercises.find((e) => e.id === exId);
    const prXP = await XP.rewardPR(ex.name);
    await XP.addXPToUser(prXP);
    showToast(`🏆 Nouveau record ! +${prXP} XP`, 'pr');
  }

  showToast(`+${xpEarned} XP`, 'xp');

  const allSetsDone = sets.every((s) => s.completed);
  if (allSetsDone) {
    const bonusXP = await XP.rewardExercise(user.streakDays);
    await XP.addXPToUser(bonusXP);
    showToast(`Exercice terminé ! +${bonusXP} XP bonus`, 'exercise');
  }

  renderSession();
}

async function validateCardio(exId) {
  const sets = activeSession.sets[exId];
  if (sets[0].completed) return;

  const durInput = $(`.cardio-duration[data-exid="${exId}"]`);
  const intInput = $(`.cardio-intensity[data-exid="${exId}"]`);
  sets[0].duration = parseInt(durInput.value) || 0;
  sets[0].intensity = parseInt(intInput.value) || 5;
  sets[0].completed = true;

  const user = await DB.getUser();
  const xpEarned = await XP.rewardExercise(user.streakDays);
  await XP.addXPToUser(xpEarned);
  showToast(`Cardio validé ! +${xpEarned} XP`, 'exercise');

  renderSession();
}

function startRestTimer() {
  if (restTimer) { clearInterval(restTimer); restTimer = null; }

  restSeconds = 90;
  const btn = $('#session-rest-btn');
  btn.classList.add('bg-primary', 'text-white');
  btn.classList.remove('bg-primary/20', 'text-primary');

  restTimer = setInterval(() => {
    restSeconds--;
    const m = String(Math.floor(restSeconds / 60)).padStart(2, '0');
    const s = String(restSeconds % 60).padStart(2, '0');
    btn.innerHTML = `<span class="material-symbols-outlined text-sm">timer</span> Repos : ${m}:${s}`;

    if (restSeconds <= 0) {
      clearInterval(restTimer);
      restTimer = null;
      btn.classList.remove('bg-primary', 'text-white');
      btn.classList.add('bg-primary/20', 'text-primary');
      btn.innerHTML = '<span class="material-symbols-outlined text-sm">timer</span> Repos : 01:30';
      showToast('⏰ Repos terminé !', 'info');
    }
  }, 1000);
}

async function finishWorkout() {
  if (!activeSession) return;

  clearInterval(sessionTimer);
  sessionTimer = null;

  const user = await DB.getUser();
  const streak = await XP.updateStreak();
  const workoutXP = await XP.rewardWorkout(streak);
  const result = await XP.addXPToUser(workoutXP);

  const session = {
    date: activeSession.date,
    dayOfWeek: new Date().getDay(),
    sessionType: activeSession.sessionType,
    durationMs: sessionElapsed * 1000,
    xpEarned: workoutXP,
    completed: true,
    notes: '',
  };
  const sessionId = await DB.put('workoutSessions', session);

  for (const ex of activeSession.exercises) {
    const sets = activeSession.sets[ex.id];
    for (let i = 0; i < sets.length; i++) {
      const s = sets[i];
      if (!s.completed) continue;
      await DB.put('exerciseLogs', {
        sessionId,
        exerciseId: ex.id,
        setNumber: i + 1,
        weight: s.weight || null,
        reps: s.reps || null,
        duration: s.duration || null,
        intensity: s.intensity || null,
        completed: true,
        timestamp: new Date().toISOString(),
      });
    }
  }

  const totalSets = Object.values(activeSession.sets).flat().filter((s) => s.completed).length;
  const minutes = Math.floor(sessionElapsed / 60);

  showWorkoutSummary(minutes, totalSets, workoutXP, result);

  activeSession = null;
  sessionElapsed = 0;
}

function showWorkoutSummary(minutes, totalSets, xpEarned, xpResult) {
  const modal = $('#summary-modal');
  modal.classList.remove('hidden');

  $('#summary-duration').textContent = `${minutes} min`;
  $('#summary-sets').textContent = totalSets;
  $('#summary-xp').textContent = `+${xpEarned}`;

  if (xpResult.leveledUp) {
    $('#summary-levelup').classList.remove('hidden');
    $('#summary-new-level').textContent = xpResult.newLevel;
  } else {
    $('#summary-levelup').classList.add('hidden');
  }

  $('#summary-close').onclick = () => {
    modal.classList.add('hidden');
    Router.navigate('home');
  };
}

// ── PROFILE PAGE ──

async function renderProfile() {
  const user = await DB.getUser();
  if (!user) return;

  const xpInfo = XP.xpProgress(user.totalXP);
  const title = XP.getLevelTitle(xpInfo.currentLevel);

  $('#profile-name').textContent = user.name;
  $('#profile-level').textContent = `Niveau ${xpInfo.currentLevel} — ${title}`;
  $('#profile-weight').textContent = user.weight || '—';
  $('#profile-streak').textContent = user.streakDays || 0;

  const sessions = await DB.getRecentSessions(90);
  const thisMonth = new Date().toISOString().slice(0, 7);
  const monthSessions = sessions.filter((s) => s.date.startsWith(thisMonth));
  $('#profile-month-sessions').textContent = monthSessions.length;

  $('#profile-xp-bar').style.width = `${xpInfo.percent}%`;
  $('#profile-xp-text').textContent = `${user.totalXP} / ${xpInfo.nextLevelXP} XP`;

  await renderPRs();
  await renderProgressChart();

  $('#profile-edit-btn').onclick = () => {
    const modal = $('#profile-edit-modal');
    modal.classList.remove('hidden');
    $('#edit-name').value = user.name;
    $('#edit-weight').value = user.weight;
    $('#edit-height').value = user.height;

    $('#profile-edit-save').onclick = async () => {
      user.name = $('#edit-name').value || 'Athlète';
      user.weight = parseFloat($('#edit-weight').value) || 75;
      user.height = parseFloat($('#edit-height').value) || 175;
      await DB.saveUser(user);
      modal.classList.add('hidden');
      renderProfile();
      renderHome();
    };

    $('#profile-edit-close').onclick = () => modal.classList.add('hidden');
  };
}

async function renderPRs() {
  const exercises = await DB.getAll('exercises');
  const muscuExercises = exercises.filter((e) => e.type === 'muscu');
  const container = $('#profile-prs');
  container.innerHTML = '';

  const prs = [];
  for (const ex of muscuExercises) {
    const logs = await DB.getExerciseLogsForExercise(ex.id);
    if (logs.length === 0) continue;
    const maxLog = logs.reduce((best, log) => (log.weight || 0) > (best.weight || 0) ? log : best, logs[0]);
    if (maxLog.weight > 0) {
      prs.push({ exercise: ex, weight: maxLog.weight, date: maxLog.timestamp });
    }
  }

  prs.sort((a, b) => b.weight - a.weight);

  for (const pr of prs.slice(0, 5)) {
    const icon = MUSCLE_ICONS[pr.exercise.muscleGroup] || 'fitness_center';
    const dateStr = new Date(pr.date).toLocaleDateString('fr-FR');
    const div = document.createElement('div');
    div.className = 'flex items-center justify-between p-4 rounded-xl bg-white/5 dark:bg-black/20 border border-slate-800';
    div.innerHTML = `
      <div class="flex items-center gap-4">
        <div class="h-10 w-10 rounded-full bg-primary/20 text-primary flex items-center justify-center">
          <span class="material-symbols-outlined">${icon}</span>
        </div>
        <div>
          <p class="font-bold">${pr.exercise.name}</p>
          <p class="text-xs text-slate-500">${dateStr}</p>
        </div>
      </div>
      <p class="text-xl font-bold text-primary">${pr.weight} kg</p>
    `;
    container.appendChild(div);
  }

  if (prs.length === 0) {
    container.innerHTML = '<p class="text-center text-slate-500 py-4">Aucun record encore. Commence à t\'entraîner !</p>';
  }
}

async function renderProgressChart() {
  const exercises = await DB.getAll('exercises');
  const muscuExercises = exercises.filter((e) => e.type === 'muscu');

  const select = $('#chart-exercise-select');
  select.innerHTML = '<option value="">Choisis un exercice</option>';
  for (const ex of muscuExercises) {
    select.innerHTML += `<option value="${ex.id}">${ex.name}</option>`;
  }

  select.onchange = async () => {
    const exId = parseInt(select.value);
    if (!exId) return;
    const history = await DB.getMaxWeightHistory(exId);

    const ctx = $('#progress-chart');
    if (window._chartInstance) window._chartInstance.destroy();

    if (history.length === 0) {
      ctx.parentElement.querySelector('.chart-placeholder')?.classList.remove('hidden');
      return;
    }
    ctx.parentElement.querySelector('.chart-placeholder')?.classList.add('hidden');

    window._chartInstance = new Chart(ctx, {
      type: 'line',
      data: {
        labels: history.map((h) => h.date),
        datasets: [{
          label: 'Poids max (kg)',
          data: history.map((h) => h.weight),
          borderColor: '#ec7f13',
          backgroundColor: 'rgba(236, 127, 19, 0.1)',
          fill: true,
          tension: 0.3,
          pointRadius: 4,
          pointBackgroundColor: '#ec7f13',
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: '#64748b', maxTicksLimit: 6 },
            grid: { color: 'rgba(100,116,139,0.1)' },
          },
          y: {
            ticks: { color: '#64748b' },
            grid: { color: 'rgba(100,116,139,0.1)' },
          },
        },
      },
    });
  };
}

// ── TOAST NOTIFICATION ──

function showToast(message, type = 'xp') {
  const container = $('#toast-container');
  const toast = document.createElement('div');
  const colors = {
    xp: 'bg-primary/90',
    exercise: 'bg-green-600/90',
    pr: 'bg-yellow-500/90 text-black',
    info: 'bg-blue-600/90',
  };
  toast.className = `${colors[type] || colors.xp} text-white px-4 py-2 rounded-xl font-bold text-sm shadow-lg backdrop-blur-sm transform transition-all duration-300 translate-y-2 opacity-0`;
  toast.textContent = message;
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  setTimeout(() => {
    toast.classList.add('translate-y-2', 'opacity-0');
    setTimeout(() => toast.remove(), 300);
  }, 2000);
}

// ── INIT ──

async function initApp() {
  await seedDefaultData();

  Router.init(async (page) => {
    showPage(page);
    switch (page) {
      case 'home': await renderHome(); break;
      case 'planning': await renderPlanning(); break;
      case 'exercises': await renderExercises(); break;
      case 'session': renderSession(); break;
      case 'profile': await renderProfile(); break;
    }
  });

  setupExerciseSearch();

  $('#finish-workout-btn')?.addEventListener('click', finishWorkout);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', initApp);
