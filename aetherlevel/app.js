(function() {
  'use strict';

  // --- Web Audio API Synth Effects ---
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

  function playSynthSound(type) {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    const now = audioCtx.currentTime;

    if (type === 'click') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.1);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === 'success') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(880, now + 0.1);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === 'level_up') {
      // Celestial fan-fare bleep
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(261.63, now); // C4
      osc.frequency.setValueAtTime(329.63, now + 0.08); // E4
      osc.frequency.setValueAtTime(392.00, now + 0.16); // G4
      osc.frequency.setValueAtTime(523.25, now + 0.24); // C5
      osc.frequency.exponentialRampToValueAtTime(1046.50, now + 0.6); // C6
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
      osc.start(now);
      osc.stop(now + 0.75);
    } else if (type === 'penalty') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.45);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.5);
    }
  }

  // --- Initial Mock Data ---
  const MOCK_GOALS = [
    {
      id: "mock_goal_01",
      title: "Awaken Rust Skills",
      category: "academic",
      timeCommitment: 45,
      preferences: "Prefer visual explanations and quick code exercises.",
      isCompleted: false,
      nodes: [
        {
          id: "node_rust_1",
          title: "Install & Setup Cargo Cargo",
          description: "Initialize a new project and understand directory structure.",
          importance: 2,
          xpValue: 120,
          isCompleted: true,
          resources: [
            { name: "Rust Installation Guide", url: "https://www.rust-lang.org/tools/install" }
          ]
        },
        {
          id: "node_rust_2",
          title: "The Borrow Checker Arena",
          description: "Understand ownership, references, and how compiler prevents data races.",
          importance: 5,
          xpValue: 350,
          isCompleted: false,
          resources: [
            { name: "Rust Book Chapter 4: Ownership", url: "https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html" }
          ]
        },
        {
          id: "node_rust_3",
          title: "Structs & Traits Integration",
          description: "Define object-like schemas and implement shareable behaviors via Traits.",
          importance: 4,
          xpValue: 240,
          isCompleted: false,
          resources: [
            { name: "Rust Traits Walkthrough", url: "https://doc.rust-lang.org/book/ch10-02-traits.html" }
          ]
        }
      ]
    },
    {
      id: "mock_goal_02",
      title: "Physical Re-Awakening (GYM)",
      category: "gym",
      timeCommitment: 60,
      preferences: "Weight lifting, muscle hypertrophy.",
      isCompleted: false,
      nodes: [
        {
          id: "node_gym_1",
          title: "Baseline Assessment",
          description: "Establish 1-rep maximum weights for squat, bench, and deadlift.",
          importance: 3,
          xpValue: 150,
          isCompleted: true,
          resources: [
            { name: "Calculate Your 1RM Safely", url: "https://www.bodybuilding.com/fun/other7.htm" }
          ]
        },
        {
          id: "node_gym_2",
          title: "Push-Pull-Legs Routine Split",
          description: "Execute a structured 3-day muscle hypertrophy split program.",
          importance: 4,
          xpValue: 220,
          isCompleted: false,
          resources: [
            { name: "PPL Program Outline", url: "https://www.muscleandstrength.com/workouts/6-day-power-hypertrophy-split" }
          ]
        }
      ]
    }
  ];

  const MOCK_SKILLS = [
    { id: "sk_01", name: "Early Riser [Lvl 1]", desc: "Awaken early to boost health. +5% HP XP rewards.", levelReq: 3, unlocked: false },
    { id: "sk_02", name: "Deep Focus [Lvl 1]", desc: "Activate pomodoro state. +10% SP XP rewards.", levelReq: 5, unlocked: false },
    { id: "sk_03", name: "Monarch Aura [Lvl 1]", desc: "Consistency king. Unlocks custom titles.", levelReq: 8, unlocked: false }
  ];

  // --- Application State ---
  let state = {
    onboardingCompleted: false,
    selectedStarterClass: "academic",
    level: 1,
    xp: 0,
    sp: 5,   // Skill Power
    maxHp: 100,
    currentHp: 100, // Dynamic current integrity
    pwr: 5,  // Power
    streak: 0,
    lastCheckInDate: "",
    activeGoals: [],
    selectedGoalId: null,
    compulsoryQuests: {
      sleep: false,
      hydration: false,
      exercise: false
    }
  };

  // --- Timer Variables ---
  let timerInterval = null;
  let timerDurationSeconds = 25 * 60;
  let timerRemainingSeconds = 25 * 60;
  let timerIsRunning = false;

  // --- Cache DOM selectors ---
  const dom = {
    levelDisplay: document.getElementById('level-display'),
    xpFillBar: document.getElementById('xp-fill-bar'),
    xpTextDisplay: document.getElementById('xp-text-display'),
    hpPercentage: document.getElementById('hp-percentage'),
    streakDisplay: document.getElementById('streak-display'),
    spVal: document.getElementById('sp-val'),
    hpVal: document.getElementById('hp-val'),
    pwrVal: document.getElementById('pwr-val'),
    jobTitleDisplay: document.getElementById('job-title-display'),
    skillsList: document.getElementById('skills-inventory-list'),
    activeGoalsList: document.getElementById('active-goals-list'),
    pathTitle: document.getElementById('active-path-title'),
    pathNodesList: document.getElementById('learning-path-nodes'),
    timerDigits: document.getElementById('timer-time'),
    timerRing: document.getElementById('timer-ring-fill'),
    timerToggleBtn: document.getElementById('timer-toggle-btn'),
    goalModal: document.getElementById('goal-modal'),
    levelUpOverlay: document.getElementById('level-up-overlay'),
    levelUpNumber: document.getElementById('level-up-number'),
    lvlSpBoost: document.getElementById('lvl-up-sp-boost'),
    lvlHpBoost: document.getElementById('lvl-up-hp-boost'),
    lvlPwrBoost: document.getElementById('lvl-up-pwr-boost'),
    lvlUnlocks: document.getElementById('lvl-up-unlocks'),
    threatBadge: document.getElementById('threat-badge-display'),
    toastContainer: document.getElementById('toast-container'),
    
    // Onboarding Elements
    loadingScreen: document.getElementById('loading-screen'),
    onboardingProgressBar: document.getElementById('onboarding-progress-bar'),
    loadingStatusText: document.getElementById('loading-status-text'),
    introScreen: document.getElementById('intro-screen'),
    skillSelectScreen: document.getElementById('skill-select-screen'),
    systemHud: document.getElementById('system-hud'),
    starterPrefs: document.getElementById('starter-prefs')
  };

  // --- Core Methods ---

  function init() {
    loadState();
    checkDailyReset();
    runLoadingSequence();
    setupMobileTabListeners();
  }

  function loadState() {
    const raw = localStorage.getItem('aetherlevel_state');
    if (raw) {
      try {
        state = JSON.parse(raw);
      } catch (e) {
        console.error("State parse error, fallback to defaults.", e);
      }
    } else {
      // First launch
      state.onboardingCompleted = false;
      state.activeGoals = [];
      state.selectedGoalId = null;
      state.lastCheckInDate = new Date().toLocaleDateString();
      saveState();
    }
  }

  function runLoadingSequence() {
    let progress = 0;
    dom.loadingScreen.classList.add('active');
    dom.systemHud.style.display = 'none';
    dom.introScreen.classList.remove('active');
    dom.skillSelectScreen.classList.remove('active');

    const statuses = [
      "INITIALIZING AWAKENING ARCHITECTURE...",
      "TUNING GRAVITATIONAL METRIC ORBITS...",
      "CALIBRATING USER ATTRIBUTE MATRICES...",
      "DOWNLOADING LATEST SYSTEM CONTRACTS...",
      "ACCESS ESTABLISHED."
    ];

    const interval = setInterval(() => {
      progress += Math.floor(Math.random() * 8) + 4;
      if (progress >= 100) {
        progress = 100;
        clearInterval(interval);
        
        dom.onboardingProgressBar.style.width = '100%';
        dom.loadingStatusText.textContent = statuses[statuses.length - 1];
        
        setTimeout(() => {
          dom.loadingScreen.classList.remove('active');
          playSynthSound('success');
          
          if (!state.onboardingCompleted) {
            dom.introScreen.classList.add('active');
          } else {
            dom.systemHud.style.display = 'flex';
            renderAll();
          }
        }, 600);
      } else {
        dom.onboardingProgressBar.style.width = `${progress}%`;
        const statusIdx = Math.min(statuses.length - 2, Math.floor((progress / 100) * (statuses.length - 1)));
        dom.loadingStatusText.textContent = statuses[statusIdx];
      }
    }, 60);
  }

  function saveState() {
    localStorage.setItem('aetherlevel_state', JSON.stringify(state));
  }

  function checkDailyReset() {
    const todayStr = new Date().toLocaleDateString();
    if (state.lastCheckInDate !== todayStr) {
      // Check if compulsory daily quests were completed
      let missedCount = 0;
      if (!state.compulsoryQuests.sleep) missedCount++;
      if (!state.compulsoryQuests.hydration) missedCount++;
      if (!state.compulsoryQuests.exercise) missedCount++;

      if (missedCount > 0) {
        // Health penalty
        const hpLost = missedCount * 10;
        state.currentHp = Math.max(20, state.currentHp - hpLost);
        state.streak = 0; // Break alignment streak
        
        setTimeout(() => {
          showNotification(
            "[SYSTEM ALERT: HEALTH DRAINING]",
            `Failing daily Life Support quests resulted in -${hpLost} HP integrity decay.`,
            'penalty'
          );
          playSynthSound('penalty');
        }, 1200);
      } else {
        // Kept streak alive
        state.streak += 1;
        // Restore dynamic HP to full capacity
        state.currentHp = state.maxHp;
        
        setTimeout(() => {
          showNotification(
            "[SYSTEM: STREAK STABILIZED]",
            `Daily alignment maintained. Streamlining gravity control.`,
            'success'
          );
          playSynthSound('success');
        }, 1200);
      }

      // Reset quests states
      state.compulsoryQuests = {
        sleep: false,
        hydration: false,
        exercise: false
      };

      state.lastCheckInDate = todayStr;
      saveState();
    }
  }

  // XP progression system thresholds
  function getXpThreshold(lvl) {
    return Math.floor(100 * Math.pow(lvl, 1.5));
  }

  function addXP(amount) {
    let xpAdded = amount;
    // Check if any skill boosts are active
    if (state.level >= 3) {
      xpAdded = Math.floor(xpAdded * 1.05); // Early Riser bonus
    }
    if (state.level >= 5) {
      xpAdded = Math.floor(xpAdded * 1.1); // Deep Focus bonus
    }

    state.xp += xpAdded;
    showNotification("[SYSTEM: XP GAINED]", `Received +${xpAdded} XP propulsion.`, 'success');

    let threshold = getXpThreshold(state.level);
    if (state.xp >= threshold) {
      // Level Up awakening!
      state.xp -= threshold;
      state.level += 1;
      
      // Calculate random attributes growth
      const spGrow = Math.floor(Math.random() * 3) + 1;
      const hpGrow = 10;
      const pwrGrow = Math.floor(Math.random() * 2) + 1;

      state.sp += spGrow;
      state.maxHp += hpGrow;
      state.pwr += pwrGrow;
      state.currentHp = state.maxHp; // Refill HP

      // Trigger Level-Up HUD modal Overlay
      triggerLevelUpScreen(spGrow, hpGrow, pwrGrow);
    }

    saveState();
    renderAll();
  }

  function triggerLevelUpScreen(sp, hp, pwr) {
    playSynthSound('level_up');
    
    dom.levelUpNumber.textContent = state.level;
    dom.lvlSpBoost.textContent = `+${sp} SP`;
    dom.lvlHpBoost.textContent = `+${hp} HP`;
    dom.lvlPwrBoost.textContent = `+${pwr} PWR`;

    // Skills updates
    let unlockMsg = "STATUS AWAKENED - CAPACITIES BUILT";
    if (state.level === 3) {
      unlockMsg = "NEW PASSIVE AWAKENED: [Early Riser Lvl 1] (+5% XP)";
    } else if (state.level === 5) {
      unlockMsg = "NEW PASSIVE AWAKENED: [Deep Focus Lvl 1] (+10% SP XP)";
    } else if (state.level === 8) {
      unlockMsg = "NEW PASSIVE AWAKENED: [Monarch Aura Lvl 1]";
    }
    dom.lvlUnlocks.textContent = unlockMsg;

    dom.levelUpOverlay.classList.add('active');
  }

  function dismissLevelUp() {
    playSynthSound('click');
    dom.levelUpOverlay.classList.remove('active');
  }

  // --- Dynamic System Layout Rendering ---

  function renderAll() {
    // 1. Level & XP
    const threshold = getXpThreshold(state.level);
    dom.levelDisplay.textContent = `LV. ${state.level}`;
    const percent = Math.min(100, Math.floor((state.xp / threshold) * 100));
    dom.xpFillBar.style.width = `${percent}%`;
    dom.xpTextDisplay.textContent = `${state.xp} / ${threshold} XP`;

    // 2. Health & Streak Status
    dom.hpPercentage.textContent = `${state.currentHp}% HP`;
    dom.streakDisplay.textContent = `${state.streak} Days`;
    
    // Threat badge colors
    if (state.currentHp <= 50) {
      dom.threatBadge.textContent = "LIFE DECAY WARNING";
      dom.threatBadge.className = "threat-badge danger";
    } else {
      dom.threatBadge.textContent = "STABLE";
      dom.threatBadge.className = "threat-badge";
    }

    // Compulsory Tasks checkboxes UI toggle
    updateCompulsoryUI('sleep', state.compulsoryQuests.sleep);
    updateCompulsoryUI('hydration', state.compulsoryQuests.hydration);
    updateCompulsoryUI('exercise', state.compulsoryQuests.exercise);

    // 3. Stats Inventory values
    dom.spVal.textContent = state.sp;
    dom.hpVal.textContent = state.maxHp;
    dom.pwrVal.textContent = state.pwr;

    // Set job title based on level
    let titleStr = "NOVICE PIONEER";
    if (state.level >= 10) titleStr = "CELESTIAL SCOUT";
    if (state.level >= 20) titleStr = "ZERO-G EXPLORER";
    if (state.level >= 50) titleStr = "CELESTIAL MONARCH";
    dom.jobTitleDisplay.textContent = titleStr;

    // 4. Render Active Skills
    renderSkills();

    // 5. Render Active Goals list
    renderGoals();

    // 6. Render Current selected Path Tree
    renderSelectedPath();
  }

  function updateCompulsoryUI(type, completed) {
    const el = document.getElementById(`task-${type}`);
    const lbl = document.getElementById(`${type}-status-lbl`);
    if (completed) {
      el.classList.add('completed');
      lbl.textContent = "STABILIZED";
    } else {
      el.classList.remove('completed');
      lbl.textContent = "PENDING";
    }
  }

  function toggleCompulsory(type) {
    playSynthSound('click');
    state.compulsoryQuests[type] = !state.compulsoryQuests[type];
    
    if (state.compulsoryQuests[type]) {
      // Completed, give dynamic status booster reward
      if (type === 'sleep') {
        state.maxHp += 15;
        state.currentHp = Math.min(state.maxHp, state.currentHp + 30);
      } else if (type === 'hydration') {
        state.maxHp += 10;
      } else if (type === 'exercise') {
        state.pwr += 10;
        state.maxHp += 15;
      }
      addXP(50);
      showNotification("[SYSTEM: QUEST COMPLETED]", `Daily quest ${type} checked off. Core attributes expanded.`, 'success');
    } else {
      // Deducting status back
      if (type === 'sleep') {
        state.maxHp = Math.max(10, state.maxHp - 15);
        state.currentHp = Math.max(1, state.currentHp - 30);
      } else if (type === 'hydration') {
        state.maxHp = Math.max(10, state.maxHp - 10);
      } else if (type === 'exercise') {
        state.pwr = Math.max(1, state.pwr - 10);
        state.maxHp = Math.max(10, state.maxHp - 15);
      }
    }
    saveState();
    renderAll();
  }

  function renderSkills() {
    dom.skillsList.innerHTML = "";
    let unlockedAny = false;

    MOCK_SKILLS.forEach(sk => {
      const unlocked = state.level >= sk.levelReq;
      if (unlocked) {
        unlockedAny = true;
        const div = document.createElement('div');
        div.className = "skill-item";
        div.innerHTML = `
          <div class="skill-icon-box">
            <i class="fa-solid fa-sparkles"></i>
          </div>
          <div class="skill-item-info">
            <span class="skill-name">${sk.name}</span>
            <span class="skill-desc">${sk.desc}</span>
          </div>
        `;
        dom.skillsList.appendChild(div);
      }
    });

    if (!unlockedAny) {
      dom.skillsList.innerHTML = `<div class="empty-state">Reach Level 3 to awaken skills.</div>`;
    }
  }

  function renderGoals() {
    dom.activeGoalsList.innerHTML = "";
    if (state.activeGoals.length === 0) {
      dom.activeGoalsList.innerHTML = `<div class="empty-state">No active goals. Propel yourself by creating one.</div>`;
      return;
    }

    state.activeGoals.forEach(g => {
      const isActive = state.selectedGoalId === g.id;
      const completedNodesCount = g.nodes.filter(n => n.isCompleted).length;
      const totalNodes = g.nodes.length;
      
      const div = document.createElement('div');
      div.className = `goal-item-box ${isActive ? 'active' : ''}`;
      div.onclick = () => selectGoal(g.id);

      div.innerHTML = `
        <div class="goal-top">
          <span class="goal-title-lbl">${escapeHTML(g.title)}</span>
          <span class="goal-category-tag tag-${g.category}">${g.category.toUpperCase()}</span>
        </div>
        <div class="goal-metrics">
          <span><i class="fa-solid fa-hourglass"></i> ${g.timeCommitment} mins/day</span>
          <span><i class="fa-solid fa-diagram-project"></i> ${completedNodesCount}/${totalNodes} Nodes</span>
        </div>
      `;
      dom.activeGoalsList.appendChild(div);
    });
  }

  function selectGoal(id) {
    playSynthSound('click');
    state.selectedGoalId = id;
    saveState();
    renderAll();
  }

  function renderSelectedPath() {
    dom.pathNodesList.innerHTML = "";
    const goal = state.activeGoals.find(g => g.id === state.selectedGoalId);
    
    if (!goal) {
      dom.pathTitle.textContent = "No path active";
      dom.pathNodesList.innerHTML = `<div class="empty-state">Select an active goal to display the learning path tree.</div>`;
      return;
    }

    dom.pathTitle.textContent = goal.title;

    goal.nodes.forEach((node, index) => {
      const div = document.createElement('div');
      
      // Node execution state classes
      let statusClass = "";
      if (node.isCompleted) statusClass = "completed";
      else if (index === 0 || goal.nodes[index - 1].isCompleted) statusClass = "active-node";

      div.className = `node-item ${statusClass}`;
      
      // Resources template
      let resourcesHtml = "";
      if (node.resources && node.resources.length > 0) {
        resourcesHtml = `
          <div class="node-resources-list">
            ${node.resources.map(r => `
              <a href="${r.url}" target="_blank" class="resource-link" onclick="event.stopPropagation()">
                <i class="fa-solid fa-arrow-up-right-from-square"></i> ${escapeHTML(r.name)}
              </a>
            `).join('')}
          </div>
        `;
      }

      // Action button
      let actionBtn = "";
      if (!node.isCompleted) {
        const disabledAttr = (statusClass === "active-node") ? "" : "disabled style='opacity: 0.5; cursor: not-allowed;'";
        actionBtn = `
          <button class="btn-node-complete" ${disabledAttr} onclick="app.completeNode('${node.id}')">
            CLAIM XP
          </button>
        `;
      } else {
        actionBtn = `<span class="task-status-lbl" style="background: rgba(6,182,212,0.15); color: var(--color-neon-cyan);">COMPLETED</span>`;
      }

      div.innerHTML = `
        <div class="node-bullet">${index + 1}</div>
        <div class="node-body">
          <div class="node-header">
            <span class="node-title">${escapeHTML(node.title)}</span>
            <span class="node-xp">+${node.xpValue} SP XP</span>
          </div>
          <p class="node-desc">${escapeHTML(node.description)}</p>
          ${resourcesHtml}
          <div class="node-footer">
            <span>Importance: ${"★".repeat(node.importance)}${"☆".repeat(5-node.importance)}</span>
            ${actionBtn}
          </div>
        </div>
      `;
      dom.pathNodesList.appendChild(div);
    });
  }

  function completeNode(nodeId) {
    playSynthSound('success');
    const goal = state.activeGoals.find(g => g.id === state.selectedGoalId);
    if (!goal) return;

    const node = goal.nodes.find(n => n.id === nodeId);
    if (!node || node.isCompleted) return;

    node.isCompleted = true;
    
    // Spark particles for supernova completion visual reward
    createSupernovaSparkles();

    // Reward core XP propulsion
    addXP(node.xpValue);

    // Boost Core parameters depending on category
    if (goal.category === 'academic') {
      state.sp += node.importance;
    } else if (goal.category === 'gym') {
      state.maxHp += (node.importance * 3);
      state.currentHp = Math.min(state.maxHp, state.currentHp + (node.importance * 3));
    } else {
      state.pwr += node.importance;
    }

    saveState();
    renderAll();
  }

  // --- Particle Supernova Bleep ---
  function createSupernovaSparkles() {
    const particlesCount = 20;
    const body = document.body;
    
    for (let i = 0; i < particlesCount; i++) {
      const spark = document.createElement('div');
      spark.style.position = 'fixed';
      spark.style.width = '6px';
      spark.style.height = '6px';
      spark.style.borderRadius = '50%';
      spark.style.backgroundColor = 'var(--color-neon-cyan)';
      spark.style.boxShadow = '0 0 10px var(--color-neon-cyan)';
      spark.style.pointerEvents = 'none';
      spark.style.zIndex = '9999';
      
      // Spawn at cursor position or center of page
      const x = window.innerWidth / 2;
      const y = window.innerHeight / 2;
      spark.style.left = `${x}px`;
      spark.style.top = `${y}px`;
      
      body.appendChild(spark);
      
      // Calculate random trajectory directions
      const angle = Math.random() * Math.PI * 2;
      const velocity = Math.random() * 200 + 50; // pixels
      const dx = Math.cos(angle) * velocity;
      const dy = Math.sin(angle) * velocity;
      
      spark.animate([
        { transform: 'translate(0, 0) scale(1)', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(0)`, opacity: 0 }
      ], {
        duration: 800 + Math.random() * 400,
        easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)',
        fill: 'forwards'
      });
      
      setTimeout(() => spark.remove(), 1200);
    }
  }

  // --- Dynamic New Goal AI-Path Scaffolder (Simulating LLM engine client-side) ---

  function openNewGoalModal() {
    playSynthSound('click');
    dom.goalModal.classList.add('open');
  }

  function closeNewGoalModal() {
    playSynthSound('click');
    dom.goalModal.classList.remove('open');
  }

  function submitNewGoal() {
    playSynthSound('success');
    const title = document.getElementById('goal-title-input').value.trim();
    const category = document.getElementById('goal-category-select').value;
    const timeCommit = parseInt(document.getElementById('goal-time-input').value) || 30;
    const prefs = document.getElementById('goal-preferences-input').value.trim();

    if (!title) {
      alert("Please provide a Goal Title.");
      return;
    }

    // Generate path custom nodes using simulated AI engine
    const nodes = generateAIPathMock(title, category, prefs);
    const newGoal = {
      id: "goal_" + Date.now(),
      title,
      category,
      timeCommitment: timeCommit,
      preferences: prefs,
      isCompleted: false,
      nodes
    };

    state.activeGoals.push(newGoal);
    state.selectedGoalId = newGoal.id;
    saveState();
    
    // Clear modal fields
    document.getElementById('goal-title-input').value = "";
    document.getElementById('goal-preferences-input').value = "";
    
    closeNewGoalModal();
    renderAll();
    
    showNotification("[SYSTEM: PATHWAY CONSTRUCTED]", `AI generated custom orbit nodes for: "${title}".`, 'success');
  }

  function generateAIPathMock(title, category, prefs) {
    const isVideosPreferred = prefs.toLowerCase().includes('video') || prefs.toLowerCase().includes('youtube');
    
    // Custom nodes mock structures based on category & input tuning
    if (category === 'academic') {
      return [
        {
          id: "node_" + Math.random().toString(36).substr(2, 9),
          title: `Core Fundamentals of ${title}`,
          description: `Acquire conceptual fundamentals with custom resource pathways.`,
          importance: 3,
          xpValue: 150,
          isCompleted: false,
          resources: [
            { name: "Visual Core Guide", url: isVideosPreferred ? "https://www.youtube.com" : "https://medium.com" }
          ]
        },
        {
          id: "node_" + Math.random().toString(36).substr(2, 9),
          title: `Applied Exercises: ${title}`,
          description: `Execute hands-on exercises to lock in the fundamentals.`,
          importance: 4,
          xpValue: 250,
          isCompleted: false,
          resources: [
            { name: "Applied Practice Sandbox", url: "https://github.com" }
          ]
        },
        {
          id: "node_" + Math.random().toString(36).substr(2, 9),
          title: `Capstone Challenge: Master ${title}`,
          description: `Deploy a project proving competence and complete compliance with standards.`,
          importance: 5,
          xpValue: 400,
          isCompleted: false,
          resources: [
            { name: "Milestone Criteria", url: "https://stackoverflow.com" }
          ]
        }
      ];
    } else if (category === 'gym') {
      return [
        {
          id: "node_" + Math.random().toString(36).substr(2, 9),
          title: "Warmup Routine & Flexibility",
          description: "Initialize joint lubrication and warm core body temperature.",
          importance: 2,
          xpValue: 100,
          isCompleted: false,
          resources: [
            { name: "Dynamic Warmup Video Tutorial", url: "https://www.youtube.com" }
          ]
        },
        {
          id: "node_" + Math.random().toString(36).substr(2, 9),
          title: "Primary Working Sets Split",
          description: "Complete compound compound movements targeting key groups.",
          importance: 5,
          xpValue: 300,
          isCompleted: false,
          resources: [
            { name: "Lifting Form & Progression Guide", url: "https://www.bodybuilding.com" }
          ]
        }
      ];
    } else { // Skills
      return [
        {
          id: "node_" + Math.random().toString(36).substr(2, 9),
          title: `Tooling & Equipment for ${title}`,
          description: `Gather equipment or setup digital workstation for optimization.`,
          importance: 3,
          xpValue: 120,
          isCompleted: false,
          resources: [
            { name: "Required Equipment List", url: "https://wikipedia.org" }
          ]
        },
        {
          id: "node_" + Math.random().toString(36).substr(2, 9),
          title: `First Milestone Project`,
          description: `Complete a simple draft, track, or creative output.`,
          importance: 4,
          xpValue: 220,
          isCompleted: false,
          resources: [
            { name: "Inspirational Designs & Reference", url: "https://dribbble.com" }
          ]
        }
      ];
    }
  }

  // --- Gravity Control Timer (Pomodoro) ---

  function toggleTimer() {
    playSynthSound('click');
    if (timerIsRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  }

  function startTimer() {
    timerIsRunning = true;
    dom.timerToggleBtn.innerHTML = `<i class="fa-solid fa-pause"></i> PAUSE`;
    dom.timerToggleBtn.style.borderColor = "var(--color-neon-magenta)";
    dom.timerToggleBtn.style.boxShadow = "0 0 10px rgba(236,72,153,0.3)";
    
    timerInterval = setInterval(() => {
      timerRemainingSeconds--;
      updateTimerDisplay();
      
      if (timerRemainingSeconds <= 0) {
        clearInterval(timerInterval);
        timerIsRunning = false;
        playSynthSound('success');
        showNotification("[SYSTEM: FOCUS CYCLE COMPLETE]", "Reward: +50 Power (PWR) | +100 XP propulsion.", 'success');
        
        // Boost attribute & reward XP
        state.pwr += 5;
        addXP(100);
        
        resetTimer();
        saveState();
        renderAll();
      }
    }, 1000);
  }

  function pauseTimer() {
    clearInterval(timerInterval);
    timerIsRunning = false;
    dom.timerToggleBtn.innerHTML = `<i class="fa-solid fa-play"></i> START`;
    dom.timerToggleBtn.style.borderColor = "var(--color-neon-cyan)";
    dom.timerToggleBtn.style.boxShadow = "none";
  }

  function resetTimer() {
    playSynthSound('click');
    pauseTimer();
    timerRemainingSeconds = timerDurationSeconds;
    updateTimerDisplay();
  }

  function updateTimerDisplay() {
    const mins = Math.floor(timerRemainingSeconds / 60);
    const secs = timerRemainingSeconds % 60;
    dom.timerDigits.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    
    // Ring progress calculation
    const offset = 314.16 - (314.16 * (timerRemainingSeconds / timerDurationSeconds));
    dom.timerRing.style.strokeDashoffset = offset;
  }

  // --- Mobile Tabs Navigation Router ---

  function setupMobileTabListeners() {
    // Standard event binding is handled in index.html attributes
  }

  function switchMobileTab(tabName) {
    playSynthSound('click');
    // Remove all classes
    document.body.classList.remove('tab-dashboard', 'tab-status', 'tab-path', 'tab-timer');
    // Add current class
    document.body.classList.add(`tab-${tabName}`);

    // Update bottom items active classes
    const navItems = document.querySelectorAll('.mobile-nav-item');
    navItems.forEach(item => item.classList.remove('active'));

    let tabIndex = 0;
    if (tabName === 'dashboard') tabIndex = 0;
    else if (tabName === 'status') tabIndex = 1;
    else if (tabName === 'path') tabIndex = 2;
    else if (tabName === 'timer') tabIndex = 3;

    navItems[tabIndex].classList.add('active');
  }

  // --- Toasts Notifications Helper ---

  function showNotification(title, message, type) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    
    let iconClass = "fa-satellite";
    if (type === 'success') iconClass = "fa-check-double text-cyan";
    if (type === 'penalty') iconClass = "fa-triangle-exclamation text-pink";

    toast.innerHTML = `
      <div class="toast-icon">
        <i class="fa-solid ${iconClass}"></i>
      </div>
      <div class="toast-body">
        <span class="toast-title">${title}</span>
        <span class="toast-desc">${message}</span>
      </div>
    `;

    dom.toastContainer.appendChild(toast);

    // Auto cleanup Toast item after 4 seconds
    setTimeout(() => {
      toast.classList.add('removing');
      setTimeout(() => toast.remove(), 400);
    }, 4000);
  }

  // Helper sanitization
  function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
      tag => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
      }[tag] || tag)
    );
  }

  // --- Onboarding Action Methods ---

  function transitionIntroToSelection() {
    playSynthSound('click');
    dom.introScreen.classList.remove('active');
    dom.skillSelectScreen.classList.add('active');
  }

  function selectStarterClass(className) {
    playSynthSound('click');
    state.selectedStarterClass = className;
    
    // Highlight active card
    document.getElementById('class-academic').classList.remove('active');
    document.getElementById('class-gym').classList.remove('active');
    document.getElementById('class-skills').classList.remove('active');
    
    document.getElementById(`class-${className}`).classList.add('active');
  }

  function completeAwakeningOnboarding() {
    playSynthSound('level_up');
    const prefs = dom.starterPrefs.value.trim();

    // Reset initial stats based on starter class choice
    if (state.selectedStarterClass === 'academic') {
      state.sp = 15;
      state.maxHp = 100;
      state.pwr = 5;
      state.activeGoals = [
        {
          id: "goal_starter_acad_1",
          title: "Master Quantum Mechanics (SP Focus)",
          category: "academic",
          timeCommitment: 45,
          preferences: prefs || "Default academic pathway.",
          isCompleted: false,
          nodes: [
            {
              id: "node_starter_1",
              title: "Double-Slit Experiment Paradox",
              description: "Review particle-wave duality and core equations.",
              importance: 3,
              xpValue: 150,
              isCompleted: false,
              resources: [{ name: "Quantum Duality Crash Course", url: "https://youtube.com" }]
            },
            {
              id: "node_starter_2",
              title: "Schrödinger Equation Resolution",
              description: "Solve wave functions for simple potential wells.",
              importance: 5,
              xpValue: 350,
              isCompleted: false,
              resources: [{ name: "Quantum Sandbox Calculator", url: "https://wikipedia.org" }]
            }
          ]
        },
        {
          id: "goal_starter_acad_2",
          title: "Introduction to Rust Systems",
          category: "academic",
          timeCommitment: 30,
          preferences: prefs || "Interactive visual exercises.",
          isCompleted: false,
          nodes: [
            {
              id: "node_starter_3",
              title: "Rust Core Tooling & Setup",
              description: "Configure compiler and run a 'Hello Orbit' test program.",
              importance: 2,
              xpValue: 100,
              isCompleted: false,
              resources: [{ name: "Rustup Tool Setup", url: "https://rust-lang.org" }]
            }
          ]
        }
      ];
    } else if (state.selectedStarterClass === 'gym') {
      state.sp = 5;
      state.maxHp = 150;
      state.pwr = 10;
      state.activeGoals = [
        {
          id: "goal_starter_gym_1",
          title: "Zero-G Core Adaptation (GYM)",
          category: "gym",
          timeCommitment: 60,
          preferences: prefs || "Calisthenics, functional core fitness.",
          isCompleted: false,
          nodes: [
            {
              id: "node_starter_4",
              title: "Plank Hold Alignment",
              description: "Perform 3 working sets of 2-minute standard planks.",
              importance: 3,
              xpValue: 150,
              isCompleted: false,
              resources: [{ name: "Form Guide: Perfect Planks", url: "https://youtube.com" }]
            },
            {
              id: "node_starter_5",
              title: "Hanging Leg Raises",
              description: "Perform 4 sets of 12 controlled straight-leg raises.",
              importance: 4,
              xpValue: 250,
              isCompleted: false,
              resources: [{ name: "Leg Raise Progressions", url: "https://bodybuilding.com" }]
            }
          ]
        }
      ];
    } else { // creative/practical skills
      state.sp = 8;
      state.maxHp = 100;
      state.pwr = 15;
      state.activeGoals = [
        {
          id: "goal_starter_skill_1",
          title: "Concept Art Drafting (PWR Focus)",
          category: "skills",
          timeCommitment: 30,
          preferences: prefs || "Digital painting, quick iterations.",
          isCompleted: false,
          nodes: [
            {
              id: "node_starter_6",
              title: "Perspective Grid Drawing",
              description: "Sketch a 2-point perspective space-station layout.",
              importance: 4,
              xpValue: 200,
              isCompleted: false,
              resources: [{ name: "Perspective Drawing Guide", url: "https://dribbble.com" }]
            }
          ]
        }
      ];
    }

    state.selectedGoalId = state.activeGoals[0].id;
    state.onboardingCompleted = true;
    state.currentHp = state.maxHp;
    saveState();

    // Brief transition loading overlay to simulate system boot
    dom.skillSelectScreen.classList.remove('active');
    dom.loadingScreen.classList.add('active');
    dom.loadingStatusText.textContent = "SYNCHRONIZING ORBIT DATA...";
    dom.onboardingProgressBar.style.width = '0%';

    setTimeout(() => {
      let progress = 0;
      const subInterval = setInterval(() => {
        progress += 25;
        dom.onboardingProgressBar.style.width = `${progress}%`;
        if (progress >= 100) {
          clearInterval(subInterval);
          setTimeout(() => {
            dom.loadingScreen.classList.remove('active');
            dom.systemHud.style.display = 'flex';
            renderAll();
            showNotification("[SYSTEM AWAKENED]", "Welcome Pioneer. System parameters successfully initialized.", 'success');
          }, 400);
        }
      }, 150);
    }, 400);
  }

  // --- Expose App Actions to HTML Globally ---
  window.app = {
    init,
    toggleCompulsory,
    openNewGoalModal,
    closeNewGoalModal,
    submitNewGoal,
    completeNode,
    toggleTimer,
    resetTimer,
    switchMobileTab,
    dismissLevelUp,
    
    // New Onboarding Actions
    transitionIntroToSelection,
    selectStarterClass,
    completeAwakeningOnboarding
  };

  // Run initializations
  document.addEventListener('DOMContentLoaded', init);

})();
