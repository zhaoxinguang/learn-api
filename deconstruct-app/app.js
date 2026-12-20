(function () {
  const DATA = window.LEARN_API_DATA;
  if (!DATA) return;

  /* ==================== 1. Theme Toggle & Scroll Progress ==================== */
  const htmlEl = document.documentElement;
  const themeToggle = document.getElementById("themeToggle");
  const themeIcon = document.getElementById("themeIcon");

  function setTheme(theme, redraw = true) {
    htmlEl.setAttribute("data-theme", theme);
    themeIcon.textContent = theme === "dark" ? "☀" : "☾";
    try { localStorage.setItem("learn-api-theme", theme); } catch (_) {}
    if (redraw) drawPaginationChart();
  }

  const savedTheme = (() => {
    try { return localStorage.getItem("learn-api-theme"); } catch (_) { return null; }
  })();
  setTheme(savedTheme || "dark", false);

  themeToggle.addEventListener("click", () => {
    const next = htmlEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
    setTheme(next);
  });

  const scrollProgress = document.getElementById("scrollProgress");
  const navLinks = Array.from(document.querySelectorAll(".nav-links a"));
  const sections = navLinks.map((a) => document.getElementById(a.dataset.section)).filter(Boolean);

  function onScroll() {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const pct = maxScroll > 0 ? Math.min(100, (window.scrollY / maxScroll) * 100) : 0;
    scrollProgress.style.width = `${pct}%`;

    const offset = window.scrollY + 140;
    let currentId = sections[0]?.id;
    for (const sec of sections) {
      if (sec.offsetTop <= offset) currentId = sec.id;
    }
    navLinks.forEach((a) => a.classList.toggle("active", a.dataset.section === currentId));
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ==================== 2. Reveal & Metric Counter Animation ==================== */
  const revealEls = document.querySelectorAll(".reveal");
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 }
  );
  revealEls.forEach((el) => revealObserver.observe(el));

  let countersAnimated = false;
  const metricsStrip = document.getElementById("metricsStrip");
  const counterObserver = new IntersectionObserver(
    (entries) => {
      if (countersAnimated || !entries[0]?.isIntersecting) return;
      countersAnimated = true;
      document.querySelectorAll(".metric-value[data-count]").forEach((el) => {
        const target = Number(el.dataset.count);
        const start = performance.now();
        const duration = 850;
        function tick(now) {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          el.textContent = String(Math.round(target * eased));
          if (t < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      });
    },
    { threshold: 0.2 }
  );
  if (metricsStrip) counterObserver.observe(metricsStrip);

  /* ==================== 3. Hero Animated Network Canvas ==================== */
  const heroCanvas = document.getElementById("heroCanvas");
  if (heroCanvas) {
    const ctx = heroCanvas.getContext("2d");
    let width = 0;
    let height = 0;
    const nodes = [];
    const packets = [];

    function resizeHero() {
      const rect = heroCanvas.parentElement.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      heroCanvas.width = width * dpr;
      heroCanvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      nodes.length = 0;
      packets.length = 0;
      const count = width < 768 ? 14 : 24;
      for (let i = 0; i < count; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
          r: 2 + Math.random() * 2
        });
      }
    }

    function spawnPacket() {
      if (nodes.length < 2) return;
      const a = Math.floor(Math.random() * nodes.length);
      let b = Math.floor(Math.random() * nodes.length);
      if (a === b) b = (b + 1) % nodes.length;
      packets.push({ a, b, t: 0, speed: 0.012 + Math.random() * 0.014 });
    }

    function animateHero() {
      ctx.clearRect(0, 0, width, height);
      const isDark = htmlEl.getAttribute("data-theme") !== "light";
      const lineBase = isDark ? "56, 189, 248" : "2, 132, 199";
      const packetColor = isDark ? "#10b981" : "#059669";

      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < 0 || n.x > width) n.vx *= -1;
        if (n.y < 0 || n.y > height) n.vy *= -1;
      }

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const dist = Math.hypot(dx, dy);
          if (dist < 175) {
            const alpha = (1 - dist / 175) * 0.22;
            ctx.strokeStyle = `rgba(${lineBase}, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(nodes[i].x, nodes[i].y);
            ctx.lineTo(nodes[j].x, nodes[j].y);
            ctx.stroke();
          }
        }
      }

      for (const n of nodes) {
        ctx.fillStyle = `rgba(${lineBase}, 0.55)`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (packets.length < 6 && Math.random() < 0.06) spawnPacket();
      for (let i = packets.length - 1; i >= 0; i--) {
        const p = packets[i];
        p.t += p.speed;
        if (p.t >= 1) {
          packets.splice(i, 1);
          continue;
        }
        const na = nodes[p.a];
        const nb = nodes[p.b];
        if (!na || !nb) {
          packets.splice(i, 1);
          continue;
        }
        const px = na.x + (nb.x - na.x) * p.t;
        const py = na.y + (nb.y - na.y) * p.t;
        ctx.fillStyle = packetColor;
        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(animateHero);
    }

    resizeHero();
    window.addEventListener("resize", resizeHero);
    requestAnimationFrame(animateHero);
  }

  /* ==================== 4. Chapter 01: Evolution Timeline & QAs ==================== */
  const evolutionTrack = document.getElementById("evolutionTrack");
  const evolutionDetail = document.getElementById("evolutionDetail");
  const playEvolutionBtn = document.getElementById("playEvolutionBtn");
  let activePhaseIdx = 0;
  let evolutionTimer = null;

  function renderEvolution(index) {
    activePhaseIdx = index;
    const phase = DATA.evolutionPhases[index];

    evolutionTrack.innerHTML = DATA.evolutionPhases
      .map(
        (p, idx) => `
      <button type="button" class="timeline-node ${idx === index ? "active" : ""}" data-idx="${idx}" role="tab" aria-selected="${idx === index}">
        <div class="timeline-step">PHASE ${p.step}</div>
        <div class="timeline-title">${p.title}</div>
      </button>`
      )
      .join("");

    evolutionDetail.innerHTML = `
      <div>
        <div class="commit-chips">
          ${phase.commits.map((c) => `<span class="commit-chip">git ${c}</span>`).join("")}
        </div>
        <h4>阶段 ${phase.step} · ${phase.title}</h4>
        <p>${phase.summary}</p>
        <div class="tag-row">
          ${phase.files.map((f) => `<span class="tag">${f}</span>`).join("")}
        </div>
      </div>
      <div>
        <strong style="display:block;margin-bottom:10px;font-size:0.86rem;color:var(--accent-cyan);">核心架构落地</strong>
        <ul class="evolution-bullets">
          ${phase.highlights.map((h) => `<li>${h}</li>`).join("")}
        </ul>
      </div>
    `;

    evolutionTrack.querySelectorAll(".timeline-node").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopEvolutionAuto();
        renderEvolution(Number(btn.dataset.idx));
      });
    });
  }

  function stopEvolutionAuto() {
    if (evolutionTimer) {
      clearInterval(evolutionTimer);
      evolutionTimer = null;
      playEvolutionBtn.textContent = "▶ 自动播放演进";
    }
  }

  playEvolutionBtn.addEventListener("click", () => {
    if (evolutionTimer) {
      stopEvolutionAuto();
      return;
    }
    playEvolutionBtn.textContent = "⏸ 暂停演进";
    evolutionTimer = setInterval(() => {
      renderEvolution((activePhaseIdx + 1) % DATA.evolutionPhases.length);
    }, 2400);
  });

  renderEvolution(0);

  // Render 8 QAs from questions.txt
  const qaGrid = document.getElementById("qaGrid");
  qaGrid.innerHTML = DATA.interviewQAs
    .map(
      (item, idx) => `
    <div class="qa-item ${idx === 0 ? "open" : ""}">
      <button type="button" class="qa-trigger" aria-expanded="${idx === 0}">
        <span>${item.q}</span>
        <span class="qa-arrow">▸</span>
      </button>
      <div class="qa-answer">
        <span class="badge-pill" style="margin-bottom:8px;">${item.tag}</span>
        <div>${item.a}</div>
      </div>
    </div>`
    )
    .join("");

  qaGrid.querySelectorAll(".qa-trigger").forEach((btn) => {
    btn.addEventListener("click", () => {
      const parent = btn.closest(".qa-item");
      const willOpen = !parent.classList.contains("open");
      parent.classList.toggle("open", willOpen);
      btn.setAttribute("aria-expanded", String(willOpen));
    });
  });

  /* ==================== 5. Chapter 02: Interactive SVG Architecture Simulator ==================== */
  const archScenarioBtns = document.getElementById("archScenarioBtns");
  const replayArchBtn = document.getElementById("replayArchBtn");
  const archPacket = document.getElementById("archPacket");
  const traceTitle = document.getElementById("traceTitle");
  const traceStatus = document.getElementById("traceStatus");
  const traceSteps = document.getElementById("traceSteps");
  const tracePayload = document.getElementById("tracePayload");
  const traceLatency = document.getElementById("traceLatency");

  const inspectorFile = document.getElementById("inspectorFile");
  const inspectorTitle = document.getElementById("inspectorTitle");
  const inspectorDesc = document.getElementById("inspectorDesc");
  const inspectorFacts = document.getElementById("inspectorFacts");

  let currentScenarioKey = "create_todo";
  let archRunId = 0;

  function inspectArchNode(nodeKey) {
    const info = DATA.archNodes[nodeKey];
    if (!info) return;
    document.querySelectorAll(".arch-node").forEach((el) => {
      el.classList.toggle("node-selected", el.dataset.node === nodeKey);
    });
    inspectorFile.textContent = info.file;
    inspectorTitle.textContent = info.title;
    inspectorDesc.textContent = info.desc;
    inspectorFacts.innerHTML = info.facts.map((f) => `<li>${f}</li>`).join("");
  }

  document.querySelectorAll(".arch-node").forEach((nodeEl) => {
    nodeEl.addEventListener("click", () => inspectArchNode(nodeEl.dataset.node));
    nodeEl.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        inspectArchNode(nodeEl.dataset.node);
      }
    });
  });

  function animateAlongPath(pathEl, color, duration, runId) {
    return new Promise((resolve) => {
      if (!pathEl) {
        setTimeout(resolve, 260);
        return;
      }
      const totalLength = pathEl.getTotalLength();
      const start = performance.now();
      archPacket.setAttribute("opacity", "1");
      archPacket.querySelector(".packet-core").style.fill = color;
      archPacket.querySelector(".packet-halo").style.fill = color;

      function frame(now) {
        if (runId !== archRunId) return resolve();
        const t = Math.min(1, (now - start) / duration);
        const pt = pathEl.getPointAtLength(totalLength * t);
        archPacket.setAttribute("transform", `translate(${pt.x}, ${pt.y})`);
        if (t < 1) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      }
      requestAnimationFrame(frame);
    });
  }

  async function runArchScenario(key) {
    currentScenarioKey = key;
    const runId = ++archRunId;
    const sc = DATA.archScenarios[key];
    if (!sc) return;

    archScenarioBtns.querySelectorAll(".scenario-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.scenario === key);
    });

    traceTitle.textContent = sc.title;
    traceStatus.textContent = sc.status;
    traceStatus.className = `http-badge ${sc.badgeClass}`;
    traceLatency.textContent = sc.latency;
    tracePayload.textContent = sc.payload;

    traceSteps.innerHTML = sc.steps.map((s) => `<li>${s.text}</li>`).join("");
    const stepLis = Array.from(traceSteps.querySelectorAll("li"));

    document.querySelectorAll(".arch-node").forEach((n) => n.classList.remove("node-active"));
    document.querySelectorAll(".arch-edges path").forEach((e) => e.classList.remove("edge-active"));

    for (let i = 0; i < sc.steps.length; i++) {
      if (runId !== archRunId) return;
      const step = sc.steps[i];
      stepLis.forEach((li, idx) => {
        li.classList.toggle("step-current", idx === i);
        li.classList.toggle("step-done", idx < i);
      });

      const nodeEl = document.querySelector(`.arch-node[data-node="${step.node}"]`);
      if (nodeEl) nodeEl.classList.add("node-active");

      if (step.edge) {
        const edgeEl = document.getElementById(step.edge);
        if (edgeEl) {
          edgeEl.classList.add("edge-active");
          await animateAlongPath(edgeEl, sc.color, 520, runId);
        }
      } else {
        await new Promise((r) => setTimeout(r, 380));
      }
    }

    if (runId === archRunId) {
      stepLis.forEach((li) => {
        li.classList.remove("step-current");
        li.classList.add("step-done");
      });
      archPacket.setAttribute("opacity", "0");
    }
  }

  archScenarioBtns.querySelectorAll(".scenario-btn").forEach((btn) => {
    btn.addEventListener("click", () => runArchScenario(btn.dataset.scenario));
  });
  replayArchBtn.addEventListener("click", () => runArchScenario(currentScenarioKey));

  inspectArchNode("postgres");
  runArchScenario("create_todo");

  /* ==================== 6. Chapter 03: Dual-Token & Redis State Machine Lab ==================== */
  const tokenControls = document.getElementById("tokenControls");
  const resetTokenLab = document.getElementById("resetTokenLab");
  const clientTokenCards = document.getElementById("clientTokenCards");
  const redisLiveStore = document.getElementById("redisLiveStore");
  const tokenAuditLog = document.getElementById("tokenAuditLog");
  const tokenGenCounter = document.getElementById("tokenGenCounter");

  const tokenState = {
    gen: 0,
    access: null,
    refresh: null,
    oldRefresh: null,
    redis: {}
  };

  function randHex(len = 10) {
    const chars = "0123456789abcdef";
    let out = "";
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * 16)];
    return out;
  }

  function addAuditLog(msg, level = "info") {
    const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
    const div = document.createElement("div");
    div.className = `log-entry ${level}`;
    div.innerHTML = `<span class="mono-xs">[${time}]</span> ${msg}`;
    tokenAuditLog.prepend(div);
  }

  function renderTokenLab() {
    tokenGenCounter.textContent = `Generation #${tokenState.gen}`;

    if (!tokenState.access && !tokenState.refresh) {
      clientTokenCards.innerHTML = `<div class="empty-state">尚未登录 — 点击「1. 登录签发双 Token」开始实验</div>`;
    } else {
      const accessRevoked = tokenState.access && Boolean(tokenState.redis[`blacklist:${tokenState.access.jti}`]);
      const refreshValid = tokenState.refresh && Boolean(tokenState.redis[`refresh:${tokenState.refresh.jti}`]);

      clientTokenCards.innerHTML = `
        <div class="token-pill-card ${accessRevoked ? "revoked" : "access"}">
          <div class="token-meta-row">
            <span>Access Token (60m)</span>
            <span class="badge-pill ${accessRevoked ? "rose" : ""}">${accessRevoked ? "已进黑名单" : "有效"}</span>
          </div>
          <div class="token-kv">type: "access" · sub: "1" (alice)<br/>jti: ${tokenState.access.jti}</div>
        </div>
        <div class="token-pill-card ${refreshValid ? "refresh" : "revoked"}">
          <div class="token-meta-row">
            <span>Refresh Token (7d)</span>
            <span class="badge-pill ${refreshValid ? "emerald" : "rose"}">${refreshValid ? "白名单有效" : "已消费/吊销"}</span>
          </div>
          <div class="token-kv">type: "refresh" · sub: "1" (alice)<br/>jti: ${tokenState.refresh.jti}</div>
        </div>
        ${
          tokenState.oldRefresh
            ? `<div class="token-pill-card revoked">
                <div class="token-meta-row">
                  <span>已轮换的旧 Refresh Token</span>
                  <span class="badge-pill rose">已 DEL</span>
                </div>
                <div class="token-kv">jti: ${tokenState.oldRefresh.jti}（可用于测试重放攻击）</div>
              </div>`
            : ""
        }
      `;
    }

    const keys = Object.keys(tokenState.redis);
    if (keys.length === 0) {
      redisLiveStore.innerHTML = `<div class="empty-state">Redis 当前为空（0 keys）</div>`;
    } else {
      redisLiveStore.innerHTML = keys
        .map((k) => {
          const entry = tokenState.redis[k];
          const isBl = k.startsWith("blacklist:");
          const pct = Math.max(8, Math.round((entry.ttl / entry.maxTtl) * 100));
          return `
            <div class="redis-item ${isBl ? "blacklist" : "whitelist"}">
              <div><strong>${k}</strong> = "${entry.val}"</div>
              <div class="mono-xs">EX TTL: ${entry.ttl}s ${isBl ? "(到期自动销毁)" : "(7 天滚动白名单)"}</div>
              <div class="ttl-bar"><div class="ttl-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        })
        .join("");
    }
  }

  // Subtle TTL countdown ticker for visual aliveness
  setInterval(() => {
    let changed = false;
    for (const k of Object.keys(tokenState.redis)) {
      if (tokenState.redis[k].ttl > 1) {
        tokenState.redis[k].ttl -= 1;
        changed = true;
      }
    }
    if (changed) renderTokenLab();
  }, 1000);

  tokenControls.querySelectorAll("button[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;

      if (action === "login") {
        tokenState.gen += 1;
        const aJti = randHex(12);
        const rJti = randHex(12);
        tokenState.oldRefresh = null;
        tokenState.access = { jti: aJti, type: "access" };
        tokenState.refresh = { jti: rJti, type: "refresh" };
        tokenState.redis[`refresh:${rJti}`] = { val: "1", ttl: 604800, maxTtl: 604800 };
        addAuditLog(`<strong>POST /users/login → 200 OK</strong>：Argon2 校验通过，签发 Access(${aJti.slice(0, 6)}) &amp; Refresh(${rJti.slice(0, 6)})，写入 Redis <code>refresh:${rJti.slice(0, 6)}...</code>`, "ok");
      } else if (action === "access") {
        if (!tokenState.access) {
          addAuditLog(`<strong>GET /todos → 401</strong>：未携带 Bearer Token，OAuth2PasswordBearer 拒签。`, "err");
        } else if (tokenState.redis[`blacklist:${tokenState.access.jti}`]) {
          addAuditLog(`<strong>GET /todos → 401 拦截！</strong>：<code>r.exists("blacklist:${tokenState.access.jti.slice(0, 6)}...") == 1</code>，已登出令牌即时失效，未查 PostgreSQL。`, "err");
        } else {
          addAuditLog(`<strong>GET /todos → 200 OK</strong>：JWT 签名与 <code>type=="access"</code> 校验通过，Redis 黑名单未命中，返回 Alice 的 Todo 列表。`, "ok");
        }
      } else if (action === "refresh") {
        if (!tokenState.refresh) {
          addAuditLog(`<strong>POST /users/refresh → 401</strong>：请先执行登录获取 Refresh Token。`, "warn");
        } else if (!tokenState.redis[`refresh:${tokenState.refresh.jti}`]) {
          addAuditLog(`<strong>POST /users/refresh → 401</strong>：当前 Refresh Token 不在 Redis 白名单中（已被登出或轮换销毁）。`, "err");
        } else {
          const prev = tokenState.refresh;
          delete tokenState.redis[`refresh:${prev.jti}`];
          tokenState.oldRefresh = prev;
          tokenState.gen += 1;
          const aJti = randHex(12);
          const rJti = randHex(12);
          tokenState.access = { jti: aJti, type: "access" };
          tokenState.refresh = { jti: rJti, type: "refresh" };
          tokenState.redis[`refresh:${rJti}`] = { val: "1", ttl: 604800, maxTtl: 604800 };
          addAuditLog(`<strong>POST /users/refresh → 200 OK (Token Rotation)</strong>：已 <code>DEL refresh:${prev.jti.slice(0, 6)}...</code>，签发新令牌对 Generation #${tokenState.gen}！`, "ok");
        }
      } else if (action === "replay_old_refresh") {
        if (!tokenState.oldRefresh) {
          addAuditLog(`<strong>重放模拟提示</strong>：请先依次点击「1. 登录」和「3. Refresh 轮换」，产生旧 Refresh Token 后再模拟重放。`, "warn");
        } else {
          addAuditLog(`<strong>⚡ 重放攻击被拦下 → 401</strong>：攻击者尝试重放旧 Refresh(${tokenState.oldRefresh.jti.slice(0, 6)})，Redis <code>GET refresh:...</code> 返回 <code>None</code>，拒绝签发！`, "err");
        }
      } else if (action === "misuse_refresh") {
        if (!tokenState.refresh) {
          addAuditLog(`<strong>混用模拟提示</strong>：请先登录获取 Refresh Token。`, "warn");
        } else {
          addAuditLog(`<strong>⚡ 令牌混用被拦下 → 401</strong>：尝试拿 <code>type="refresh"</code> 充当 Bearer Access Token，被 <code>decode_token(expected_type="access")</code> 当场拒签！`, "err");
        }
      } else if (action === "logout") {
        if (!tokenState.access) {
          addAuditLog(`<strong>POST /users/logout → 401</strong>：当前无登录会话。`, "warn");
        } else {
          const remaining = 1800 + Math.floor(Math.random() * 1700);
          tokenState.redis[`blacklist:${tokenState.access.jti}`] = { val: "1", ttl: remaining, maxTtl: 3600 };
          if (tokenState.refresh) {
            delete tokenState.redis[`refresh:${tokenState.refresh.jti}`];
          }
          addAuditLog(`<strong>POST /users/logout → 200 Logged out</strong>：写入 <code>blacklist:${tokenState.access.jti.slice(0, 6)}...</code> (EX=${remaining}s)，并删除对应 Refresh 白名单！`, "warn");
        }
      }

      renderTokenLab();
    });
  });

  resetTokenLab.addEventListener("click", () => {
    tokenState.gen = 0;
    tokenState.access = null;
    tokenState.refresh = null;
    tokenState.oldRefresh = null;
    tokenState.redis = {};
    tokenAuditLog.innerHTML = `<div class="log-entry info">实验室已重置：点击「1. 登录签发双 Token」重新开始。</div>`;
    renderTokenLab();
  });

  renderTokenLab();

  /* ==================== 7. Chapter 04: Stable Pagination Lab & API Matrix ==================== */
  const pgDone = document.getElementById("pgDone");
  const pgSort = document.getElementById("pgSort");
  const pgLimit = document.getElementById("pgLimit");
  const pgLimitVal = document.getElementById("pgLimitVal");
  const pgPrev = document.getElementById("pgPrev");
  const pgNext = document.getElementById("pgNext");
  const pgPageInfo = document.getElementById("pgPageInfo");
  const pgItemsList = document.getElementById("pgItemsList");
  const pgCountMeta = document.getElementById("pgCountMeta");
  const pgSqlPreview = document.getElementById("pgSqlPreview");
  const pgJsonPreview = document.getElementById("pgJsonPreview");
  const pgModeAlert = document.getElementById("pgModeAlert");
  const pgIndexBadge = document.getElementById("pgIndexBadge");

  let pgMode = "stable";
  let pgOffset = 0;

  document.querySelectorAll(".toggle-opt").forEach((btn) => {
    btn.addEventListener("click", () => {
      pgMode = btn.dataset.mode;
      document.querySelectorAll(".toggle-opt").forEach((b) => b.classList.toggle("active", b.dataset.mode === pgMode));
      pgOffset = 0;
      renderPaginationLab();
    });
  });

  function renderPaginationLab() {
    const doneFilter = pgDone.value;
    const sortKey = pgSort.value;
    const limit = Number(pgLimit.value);
    pgLimitVal.textContent = String(limit);

    let list = DATA.sampleTodos.slice();
    if (doneFilter !== "all") {
      const want = doneFilter === "true";
      list = list.filter((t) => t.done === want);
    }

    const total = list.length;
    if (pgOffset >= total) pgOffset = Math.max(0, Math.floor((total - 1) / limit) * limit);

    const desc = sortKey.startsWith("-");
    const field = sortKey.replace(/^-/, "");

    list.sort((a, b) => {
      let cmp = 0;
      if (field === "id") cmp = a.id - b.id;
      else cmp = String(a[field]).localeCompare(String(b[field]));
      if (desc) cmp = -cmp;

      if (cmp !== 0) return cmp;
      if (pgMode === "stable") return a.id - b.id;
      // Simulate unstable DB tie-breaking across pages when created_at collides
      return pgOffset > 0 ? b.id - a.id : a.id - b.id;
    });

    const pageItems = list.slice(pgOffset, pgOffset + limit);

    // Highlight duplicate risk in buggy mode when ties exist on created_at and offset > 0
    const firstPageIds = new Set(
      DATA.sampleTodos
        .filter((t) => (doneFilter === "all" ? true : t.done === (doneFilter === "true")))
        .sort((a, b) => {
          let cmp = field === "id" ? a.id - b.id : String(a[field]).localeCompare(String(b[field]));
          if (desc) cmp = -cmp;
          return cmp !== 0 ? cmp : a.id - b.id;
        })
        .slice(0, limit)
        .map((x) => x.id)
    );

    const hasDup = pgMode === "buggy" && pgOffset > 0 && pageItems.some((x) => firstPageIds.has(x.id));

    if (pgMode === "stable") {
      pgModeAlert.className = "pg-alert stable";
      pgModeAlert.innerHTML = `<strong>✓ 稳定分页模式（app/routers/todos.py）：</strong> 即使 ID 101–104 拥有完全相同的 <code>created_at</code>，附加 <code>ORDER BY ..., todos.id ASC</code> 后翻页结果全局确定、绝不重复或遗漏。`;
    } else {
      pgModeAlert.className = "pg-alert buggy";
      pgModeAlert.innerHTML = hasDup
        ? `<strong>⚠ 检测到分页重复漂移！</strong> 当前页出现了已在第 1 页展示过的同时间戳记录（红色高亮）。原因：仅按 <code>${field}</code> 排序时，数据库对同值行返回顺序不确定。`
        : `<strong>⚠ 不稳定模式：</strong> 请选择 <code>-created_at</code> 或 <code>created_at</code> 并点击「下一页 →」，观察同时间戳记录（101–104 / 106–107）产生的跨页重复现象！`;
    }

    pgCountMeta.textContent = `total: ${total} · limit: ${limit} · offset: ${pgOffset}`;
    pgPageInfo.textContent = `offset=${pgOffset}`;
    pgPrev.disabled = pgOffset === 0;
    pgNext.disabled = pgOffset + limit >= total;

    pgItemsList.innerHTML = pageItems
      .map((t) => {
        const isDup = pgMode === "buggy" && pgOffset > 0 && firstPageIds.has(t.id);
        return `
          <div class="todo-row-card ${isDup ? "duplicate-warn" : ""}">
            <div class="todo-row-main">
              <div class="todo-row-title">#${t.id} · ${t.title}</div>
              <div class="todo-row-meta">created_at: ${t.created_at} ${isDup ? " · ⚠ 与上一页重复" : ""}</div>
            </div>
            <span class="badge-pill ${t.done ? "emerald" : "amber"}">${t.done ? "done" : "todo"}</span>
          </div>
        `;
      })
      .join("");

    const orderDir = desc ? "DESC" : "ASC";
    const secondKey = pgMode === "stable" ? ", todos.id ASC" : "";
    const whereDone = doneFilter === "all" ? "" : `\n  AND todos.done = ${doneFilter}`;
    pgSqlPreview.textContent = `SELECT todos.id, todos.title, todos.done, todos.created_at, todos.updated_at
FROM todos
WHERE todos.owner_id = :current_user_id${whereDone}
ORDER BY todos.${field} ${orderDir}${secondKey}
LIMIT ${limit} OFFSET ${pgOffset};`;

    const hitIndex = field === "created_at";
    pgIndexBadge.textContent = hitIndex
      ? "命中复合索引: ix_todos_owner_created"
      : `按 ${field} 排序（owner_id 过滤后排序）`;
    pgIndexBadge.className = `badge-pill ${hitIndex ? "emerald" : "amber"}`;

    pgJsonPreview.textContent = JSON.stringify(
      {
        items: pageItems.map((x) => ({ id: x.id, title: x.title, done: x.done })),
        total,
        limit,
        offset: pgOffset
      },
      null,
      2
    );
  }

  pgDone.addEventListener("change", () => { pgOffset = 0; renderPaginationLab(); });
  pgSort.addEventListener("change", () => { pgOffset = 0; renderPaginationLab(); });
  pgLimit.addEventListener("input", () => { pgOffset = 0; renderPaginationLab(); });
  pgPrev.addEventListener("click", () => { pgOffset = Math.max(0, pgOffset - Number(pgLimit.value)); renderPaginationLab(); });
  pgNext.addEventListener("click", () => { pgOffset += Number(pgLimit.value); renderPaginationLab(); });
  renderPaginationLab();

  // Render API Table
  const apiTableBody = document.getElementById("apiTableBody");
  const apiGroupFilter = document.getElementById("apiGroupFilter");

  function renderApiTable(group = "all") {
    const rows = group === "all" ? DATA.apiEndpoints : DATA.apiEndpoints.filter((e) => e.group === group);
    apiTableBody.innerHTML = rows
      .map(
        (e) => `
      <tr>
        <td><span class="method-badge method-${e.method}">${e.method}</span></td>
        <td><code>${e.path}</code></td>
        <td>${e.desc}</td>
        <td><span class="mono-xs">${e.auth}</span></td>
        <td><span class="mono-xs">${e.codes}</span></td>
        <td><span class="mono-xs">${e.file}</span></td>
      </tr>`
      )
      .join("");
  }

  apiGroupFilter.querySelectorAll(".filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      apiGroupFilter.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      renderApiTable(btn.dataset.group);
    });
  });
  renderApiTable("all");

  /* ==================== 8. Chapter 05: Tests & CI/CD Delivery ==================== */
  const testSuitesGrid = document.getElementById("testSuitesGrid");
  const testProgressFill = document.getElementById("testProgressFill");
  const runTestsAnimBtn = document.getElementById("runTestsAnimBtn");

  function renderTestSuites(statusList = null) {
    testSuitesGrid.innerHTML = DATA.testSuites
      .map((s, idx) => {
        const st = statusList ? statusList[idx] : "passed";
        const badgeText = st === "running" ? "Running..." : st === "pending" ? "Queued" : `${s.count} passed`;
        const badgeClass = st === "running" ? "amber" : st === "pending" ? "" : "emerald";
        return `
          <div class="test-suite-card ${st}">
            <div class="suite-head">
              <code>${s.file}</code>
              <span class="badge-pill ${badgeClass}">${badgeText}</span>
            </div>
            <div class="muted" style="font-size:0.82rem;">${s.focus}</div>
            <ul class="suite-cases">
              ${s.cases.map((c) => `<li><span class="case-dot">${st === "passed" ? "✓" : "○"}</span><span>${c}</span></li>`).join("")}
            </ul>
          </div>
        `;
      })
      .join("");
  }
  renderTestSuites();

  runTestsAnimBtn.addEventListener("click", async () => {
    runTestsAnimBtn.disabled = true;
    const states = DATA.testSuites.map(() => "pending");
    testProgressFill.style.width = "0%";
    renderTestSuites(states);

    let doneCases = 0;
    for (let i = 0; i < DATA.testSuites.length; i++) {
      states[i] = "running";
      renderTestSuites(states);
      await new Promise((r) => setTimeout(r, 420));
      states[i] = "passed";
      doneCases += DATA.testSuites[i].count;
      testProgressFill.style.width = `${Math.round((doneCases / 22) * 100)}%`;
      renderTestSuites(states);
    }
    runTestsAnimBtn.disabled = false;
  });

  // Pipeline Simulator
  const pipelineStagesEl = document.getElementById("pipelineStages");
  const runPipelineBtn = document.getElementById("runPipelineBtn");

  function renderPipeline(activeIdx = -1, doneUntil = 5) {
    pipelineStagesEl.innerHTML = DATA.pipelineStages
      .map((st, idx) => {
        const cls = idx === activeIdx ? "active" : idx < doneUntil ? "done" : "";
        const label = idx === activeIdx ? "● RUNNING" : idx < doneUntil ? "✓ PASSED" : "○ WAITING";
        return `
          <div class="pipe-stage ${cls}">
            <div class="pipe-status">${label}</div>
            <h4>${st.name}</h4>
            <div class="pipe-cmd">${st.cmd}</div>
            <p>${st.desc}</p>
          </div>
        `;
      })
      .join("");
  }
  renderPipeline(-1, 5);

  runPipelineBtn.addEventListener("click", async () => {
    runPipelineBtn.disabled = true;
    for (let i = 0; i < DATA.pipelineStages.length; i++) {
      renderPipeline(i, i);
      await new Promise((r) => setTimeout(r, 620));
    }
    renderPipeline(-1, DATA.pipelineStages.length);
    runPipelineBtn.disabled = false;
  });

  /* ==================== 9. Chapter 06: Scaling Chart, 100x QPS & Roadmap ==================== */
  const scaleRows = document.getElementById("scaleRows");
  const scaleDepth = document.getElementById("scaleDepth");
  const scaleRowsLabel = document.getElementById("scaleRowsLabel");
  const scaleDepthLabel = document.getElementById("scaleDepthLabel");
  const offsetLatencyEl = document.getElementById("offsetLatency");
  const cursorLatencyEl = document.getElementById("cursorLatency");
  const offsetScanDesc = document.getElementById("offsetScanDesc");
  const speedupBadge = document.getElementById("speedupBadge");
  const chartCanvas = document.getElementById("paginationChart");

  function calcOffsetMs(depth) {
    return 1.8 + (depth / 1000) * 1.68;
  }
  function calcCursorMs(totalRows) {
    return 0.7 + Math.log10(Math.max(10, totalRows)) * 0.16;
  }

  function drawPaginationChart() {
    if (!chartCanvas) return;
    const totalRows = Number(scaleRows.value);
    const maxDepth = Math.min(totalRows, Number(scaleDepth.value));
    if (Number(scaleDepth.value) > totalRows) {
      scaleDepth.value = String(totalRows);
    }
    scaleDepth.max = String(totalRows);

    scaleRowsLabel.textContent = totalRows.toLocaleString("en-US");
    scaleDepthLabel.textContent = maxDepth.toLocaleString("en-US");

    const offMs = calcOffsetMs(maxDepth);
    const curMs = calcCursorMs(totalRows);
    offsetLatencyEl.textContent = `~${offMs.toFixed(1)} ms`;
    cursorLatencyEl.textContent = `~${curMs.toFixed(1)} ms`;
    offsetScanDesc.textContent = `需顺序扫描并丢弃 ${maxDepth.toLocaleString("en-US")} 行后取 20 行（O(N)）`;
    speedupBadge.textContent = `预计深分页提速 ${Math.max(1, Math.round(offMs / curMs))}×`;

    const ctx = chartCanvas.getContext("2d");
    const w = chartCanvas.width;
    const h = chartCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const isDark = htmlEl.getAttribute("data-theme") !== "light";
    const gridColor = isDark ? "rgba(148,163,184,0.16)" : "rgba(15,23,42,0.1)";
    const textColor = isDark ? "#94a3b8" : "#475569";

    const padL = 48;
    const padR = 20;
    const padT = 26;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxY = Math.max(100, calcOffsetMs(totalRows) * 1.05);

    // Grid lines
    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.font = "11px monospace";
    ctx.fillStyle = textColor;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (plotH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      const val = Math.round(maxY * (1 - i / 4));
      ctx.fillText(`${val}ms`, 6, y + 4);
    }

    // OFFSET curve (rose)
    ctx.strokeStyle = "#f43f5e";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const ratio = i / 40;
      const d = totalRows * ratio;
      const ms = calcOffsetMs(d);
      const x = padL + plotW * ratio;
      const y = padT + plotH * (1 - ms / maxY);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Cursor curve (emerald)
    ctx.strokeStyle = "#10b981";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const ratio = i / 40;
      const x = padL + plotW * ratio;
      const y = padT + plotH * (1 - curMs / maxY);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Current depth marker
    const curRatio = maxDepth / totalRows;
    const mx = padL + plotW * curRatio;
    const myOff = padT + plotH * (1 - offMs / maxY);
    const myCur = padT + plotH * (1 - curMs / maxY);

    ctx.strokeStyle = "#38bdf8";
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(mx, padT);
    ctx.lineTo(mx, h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.arc(mx, myOff, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#10b981";
    ctx.beginPath();
    ctx.arc(mx, myCur, 5, 0, Math.PI * 2);
    ctx.fill();

    // Legend & X axis
    ctx.fillStyle = "#f43f5e";
    ctx.fillText("● OFFSET O(N)", padL + 8, 16);
    ctx.fillStyle = "#10b981";
    ctx.fillText("● Cursor O(log N)", padL + 122, 16);
    ctx.fillStyle = textColor;
    ctx.fillText("OFFSET = 0", padL, h - 10);
    ctx.fillText(`OFFSET = ${totalRows.toLocaleString("en-US")}`, w - 135, h - 10);
  }

  scaleRows.addEventListener("input", drawPaginationChart);
  scaleDepth.addEventListener("input", drawPaginationChart);
  drawPaginationChart();

  // 100x QPS Simulator
  const qpsTogglesEl = document.getElementById("qpsToggles");
  const qpsEstimate = document.getElementById("qpsEstimate");
  const qpsBarFill = document.getElementById("qpsBarFill");
  const p99Estimate = document.getElementById("p99Estimate");
  const bottleneckLabel = document.getElementById("bottleneckLabel");
  const selectAllQpsBtn = document.getElementById("selectAllQpsBtn");

  const enabledUpgrades = new Set();

  function renderQpsSimulator() {
    qpsTogglesEl.innerHTML = DATA.qpsUpgrades
      .map((u) => {
        const checked = enabledUpgrades.has(u.id);
        return `
          <label class="qps-toggle-card ${checked ? "checked" : ""}">
            <input type="checkbox" data-id="${u.id}" ${checked ? "checked" : ""} />
            <div>
              <div class="qps-toggle-title">${u.title}</div>
              <div class="qps-toggle-desc">${u.desc}</div>
            </div>
          </label>
        `;
      })
      .join("");

    qpsTogglesEl.querySelectorAll("input[type='checkbox']").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) enabledUpgrades.add(cb.dataset.id);
        else enabledUpgrades.delete(cb.dataset.id);
        renderQpsSimulator();
      });
    });

    let qps = 180;
    let p99 = 210;
    let nextBottleneck = "单 Worker 同步阻塞";

    for (const u of DATA.qpsUpgrades) {
      if (enabledUpgrades.has(u.id)) {
        qps *= u.multiplier;
        p99 *= u.latencyFactor;
      } else if (nextBottleneck === "单 Worker 同步阻塞" || enabledUpgrades.size > 0) {
        // pick first missing bottleneck
      }
    }
    const firstMissing = DATA.qpsUpgrades.find((u) => !enabledUpgrades.has(u.id));
    nextBottleneck = firstMissing ? firstMissing.solves : "已达百倍容量级，可按区/多活演进";

    qps = Math.round(qps);
    p99 = Math.max(12, Math.round(p99));

    qpsEstimate.textContent = `${qps.toLocaleString("en-US")} QPS`;
    p99Estimate.textContent = `${p99} ms`;
    bottleneckLabel.textContent = nextBottleneck;
    const barPct = Math.min(100, Math.max(5, Math.round((Math.log10(qps / 150) / Math.log10(150)) * 100)));
    qpsBarFill.style.width = `${barPct}%`;

    selectAllQpsBtn.textContent = enabledUpgrades.size === DATA.qpsUpgrades.length ? "清空模拟" : "全部启用";
  }

  selectAllQpsBtn.addEventListener("click", () => {
    if (enabledUpgrades.size === DATA.qpsUpgrades.length) {
      enabledUpgrades.clear();
    } else {
      DATA.qpsUpgrades.forEach((u) => enabledUpgrades.add(u.id));
    }
    renderQpsSimulator();
  });
  renderQpsSimulator();

  // Render Roadmap Grid
  const roadmapGrid = document.getElementById("roadmapGrid");
  roadmapGrid.innerHTML = DATA.roadmapColumns
    .map(
      (col) => `
    <div class="roadmap-col">
      <div class="roadmap-col-head">
        <h3>${col.priority}</h3>
        <span class="badge-pill ${col.tone === "cyan" ? "" : col.tone}">${col.badge}</span>
      </div>
      <div class="roadmap-items">
        ${col.items
          .map(
            (it) => `
          <div class="roadmap-item">
            <h4>${it.title}</h4>
            <p>${it.detail}</p>
          </div>`
          )
          .join("")}
      </div>
    </div>`
    )
    .join("");

  /* ==================== 10. Deep-Dive Q&A Interactive Panels ==================== */
  const DD = DATA.deepDives;
  const fmtCode = (text) => String(text).replace(/`([^`]+)`/g, "<code>$1</code>");

  // Q1: Redis Whitelist & Deletion
  const qaRedisEl = document.getElementById("qa-redis-whitelist");
  if (qaRedisEl && DD?.redisWhitelist) {
    const d = DD.redisWhitelist;
    qaRedisEl.innerHTML = `
      <div class="panel-header">
        <div>
          <span class="badge-pill" style="margin-bottom:8px;">${d.badge}</span>
          <h3>${d.title}</h3>
          <p class="muted">${d.summary}</p>
        </div>
      </div>
      <div class="dd-grid-3">
        ${d.roles.map((r) => `<div class="dd-card"><h4>${r.title}</h4><p>${r.desc}</p></div>`).join("")}
      </div>
      <h4 style="margin:20px 0 4px;font-size:0.98rem;">白名单的 3 种删除实现路径</h4>
      <div class="dd-grid-3">
        ${d.deleteModes
          .map(
            (m) => `
          <div class="dd-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:8px;">
              <strong style="font-size:0.86rem;color:var(--accent-cyan);">${m.mode}</strong>
            </div>
            <div class="mono-xs" style="margin-bottom:8px;">${m.file}</div>
            <pre class="sql-preview" style="margin-bottom:8px;font-size:0.74rem;">${m.code}</pre>
            <p>${m.desc}</p>
          </div>`
          )
          .join("")}
      </div>
      <div class="dd-callout">💡 ${d.proTip}</div>
    `;
  }

  // Q3: Username Concurrency Race & Audit
  const qaRaceEl = document.getElementById("qa-username-race");
  if (qaRaceEl && DD?.usernameRace) {
    const d = DD.usernameRace;
    qaRaceEl.innerHTML = `
      <div class="panel-header">
        <div>
          <span class="badge-pill amber" style="margin-bottom:8px;">${d.badge}</span>
          <h3>${d.title}</h3>
          <p class="muted">${d.summary}</p>
        </div>
      </div>
      <div class="race-timeline">
        ${d.raceSteps
          .map(
            (s) => `
          <div class="race-step">
            <div class="race-actor">${s.actor}</div>
            <p>${s.action}</p>
          </div>`
          )
          .join("")}
      </div>
      <div class="code-box">
        <div class="code-box-head">
          <span>历史无约束脏数据排查与在线补索引 SQL（PostgreSQL）</span>
          <span class="mono-xs">GROUP BY / CONCURRENTLY</span>
        </div>
        <pre>${d.auditSql}</pre>
      </div>
    `;
  }

  // Q2: Large-Scale Todo Query & Update Refactor
  const qaTodoEl = document.getElementById("qa-large-todo");
  if (qaTodoEl && DD?.largeScaleTodo) {
    const d = DD.largeScaleTodo;
    let activeTab = d.tabs[0].key;

    function renderLargeTodo() {
      const tab = d.tabs.find((t) => t.key === activeTab) || d.tabs[0];
      qaTodoEl.innerHTML = `
        <div class="panel-header">
          <div>
            <span class="badge-pill emerald" style="margin-bottom:8px;">${d.badge}</span>
            <h3>${d.title}</h3>
            <p class="muted">${tab.problem}</p>
          </div>
          <div class="diff-tabs" role="tablist">
            ${d.tabs
              .map(
                (t) => `<button type="button" class="diff-tab-btn ${t.key === activeTab ? "active" : ""}" data-tab="${t.key}">${t.label}</button>`
              )
              .join("")}
          </div>
        </div>
        <div class="code-compare-grid">
          <div class="code-compare-box">
            <div class="code-compare-head before">改造前（小数据量 / 当前实现）</div>
            <pre class="file-code">${tab.beforeCode}</pre>
          </div>
          <div class="code-compare-box">
            <div class="code-compare-head after">改造后（10 万+ 大数据量生产实现）</div>
            <pre class="file-code">${tab.afterCode}</pre>
          </div>
        </div>
        <div class="code-box">
          <div class="code-box-head">
            <span>配套数据库索引与批量策略</span>
            <span class="mono-xs">PostgreSQL Optimization</span>
          </div>
          <pre>${tab.indexSql}</pre>
        </div>
      `;
      qaTodoEl.querySelectorAll(".diff-tab-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeTab = btn.dataset.tab;
          renderLargeTodo();
        });
      });
    }
    renderLargeTodo();
  }

  // Q4: Slow Query 4-Step Breakdown
  const qaSlowEl = document.getElementById("qa-slow-query");
  if (qaSlowEl && DD?.slowQuerySteps) {
    const d = DD.slowQuerySteps;
    qaSlowEl.innerHTML = `
      <div class="panel-header">
        <div>
          <span class="badge-pill rose" style="margin-bottom:8px;">${d.badge}</span>
          <h3>${d.title}</h3>
          <p class="muted">从「用户喊慢」到「索引精准提速」，每一步解决一个确定性问题，环环相扣</p>
        </div>
      </div>
      <div class="dd-grid-2">
        ${d.steps
          .map(
            (st) => `
          <div class="dd-card">
            <span class="badge-pill" style="margin-bottom:8px;">${st.step}</span>
            <h4>${st.title}</h4>
            <p style="margin-bottom:8px;"><strong>具体是什么：</strong>${fmtCode(st.what)}</p>
            <p><strong>起什么作用：</strong>${fmtCode(st.why)}</p>
          </div>`
          )
          .join("")}
      </div>
      <h4 style="margin:18px 0 4px;font-size:0.96rem;">读懂 EXPLAIN (ANALYZE, BUFFERS) 的 4 个核心信号</h4>
      <div class="explain-grid">
        ${d.explainGlossary
          .map(
            (g) => `
          <div class="explain-chip ${g.tone}">
            <div class="explain-term">${g.term}</div>
            <p>${g.meaning}</p>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  // Q5: Multi-Worker vs Async Data Access + Interactive Concurrency Model Visualizer
  const qaWorkersEl = document.getElementById("qa-workers-async");
  if (qaWorkersEl && DD?.workersAndAsync) {
    const d = DD.workersAndAsync;
    const modes = {
      sync_single: {
        label: "当前：1 Worker 同步阻塞",
        summary: "单进程处理完 Req1 的 DB I/O 等待（红色干等）后才能空出线程；并发一高，40 线程池占满，CPU 多核闲置。",
        lanes: [
          { name: "CPU Core 1", segs: [{ cls: "cpu", w: 15, t: "R1" }, { cls: "wait", w: 35, t: "干等 PG I/O" }, { cls: "cpu", w: 15, t: "R2" }, { cls: "wait", w: 35, t: "干等 PG I/O" }] },
          { name: "CPU Core 2", segs: [{ cls: "idle", w: 100, t: "闲置（受 GIL + 单进程限制）" }] },
          { name: "CPU Core 3-4", segs: [{ cls: "idle", w: 100, t: "闲置（未启用多 Worker）" }] }
        ]
      },
      multi_worker: {
        label: "升级 1：4 Worker 多核并行",
        summary: "Master 拉起 4 个独立 Python 进程吃满 4 核 CPU，Argon2 哈希与 JSON 序列化吞吐翻 4 倍；但单进程内每个请求仍阻塞等待 DB。",
        lanes: [
          { name: "Worker 1 (C1)", segs: [{ cls: "cpu", w: 20, t: "R1" }, { cls: "wait", w: 40, t: "等 DB" }, { cls: "cpu", w: 20, t: "R5" }, { cls: "wait", w: 20, t: "等" }] },
          { name: "Worker 2 (C2)", segs: [{ cls: "cpu", w: 20, t: "R2" }, { cls: "wait", w: 40, t: "等 DB" }, { cls: "cpu", w: 20, t: "R6" }, { cls: "wait", w: 20, t: "等" }] },
          { name: "Worker 3-4", segs: [{ cls: "cpu", w: 22, t: "R3/R4" }, { cls: "wait", w: 38, t: "等 DB" }, { cls: "cpu", w: 22, t: "R7/R8" }, { cls: "wait", w: 18, t: "等" }] }
        ]
      },
      async_multi: {
        label: "终态：4 Worker + Async I/O",
        summary: "遇到 await db.execute() 立刻让出事件循环，单核瞬间并发调度 R1~R8 的网络等待，同时 4 个 Worker 并行吃满多核 CPU！",
        lanes: [
          { name: "Async W1 (C1)", segs: [{ cls: "async-io", w: 16, t: "R1" }, { cls: "async-io", w: 16, t: "R2" }, { cls: "async-io", w: 16, t: "R3" }, { cls: "async-io", w: 16, t: "R4" }, { cls: "async-io", w: 18, t: "R1回" }, { cls: "async-io", w: 18, t: "R2回" }] },
          { name: "Async W2 (C2)", segs: [{ cls: "async-io", w: 16, t: "R5" }, { cls: "async-io", w: 16, t: "R6" }, { cls: "async-io", w: 16, t: "R7" }, { cls: "async-io", w: 16, t: "R8" }, { cls: "async-io", w: 18, t: "R5回" }, { cls: "async-io", w: 18, t: "R6回" }] },
          { name: "Async W3-4", segs: [{ cls: "async-io", w: 100, t: "同理高密度协程并发（千级连接低延迟）" }] }
        ]
      }
    };
    let concMode = "async_multi";

    function renderWorkersPanel() {
      const m = modes[concMode];
      qaWorkersEl.innerHTML = `
        <div class="panel-header">
          <div>
            <span class="badge-pill" style="margin-bottom:8px;">${d.badge}</span>
            <h3>${d.title}</h3>
            <p class="muted">${d.summary}</p>
          </div>
        </div>
        <div class="dd-grid-2">
          ${d.compare
            .map(
              (c) => `
            <div class="dd-card">
              <h4>${c.title}</h4>
              <p style="margin-bottom:7px;"><strong>${fmtCode(c.current)}</strong></p>
              <p style="margin-bottom:7px;">${fmtCode(c.upgrade)}</p>
              <p style="margin-bottom:8px;"><strong>核心收益：</strong>${fmtCode(c.bestFor)}</p>
              <p style="color:var(--accent-amber);">${fmtCode(c.pitfall)}</p>
            </div>`
            )
            .join("")}
        </div>
        <div class="concurrency-sim">
          <div class="concurrency-sim-head">
            <strong style="font-size:0.92rem;">交互演示：3 种并发模型下的 CPU 与 I/O 调度时间轴</strong>
            <div class="diff-tabs">
              ${Object.entries(modes)
                .map(
                  ([k, v]) => `<button type="button" class="diff-tab-btn ${k === concMode ? "active" : ""}" data-cmode="${k}">${v.label}</button>`
                )
                .join("")}
            </div>
          </div>
          <div class="concurrency-lanes">
            ${m.lanes
              .map(
                (lane) => `
              <div class="lane-row">
                <div class="lane-label">${lane.name}</div>
                <div class="lane-track">
                  ${lane.segs.map((s) => `<span class="lane-seg ${s.cls}" style="width:${s.w}%">${s.t}</span>`).join("")}
                </div>
              </div>`
              )
              .join("")}
          </div>
          <div class="concurrency-summary">${m.summary}</div>
        </div>
      `;

      qaWorkersEl.querySelectorAll("button[data-cmode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          concMode = btn.dataset.cmode;
          renderWorkersPanel();
        });
      });
    }
    renderWorkersPanel();
  }

  /* ==================== 11. Code X-Ray Drawer ==================== */
  const codeDrawer = document.getElementById("codeDrawer");
  const codeDrawerBackdrop = document.getElementById("codeDrawerBackdrop");
  const fileTree = document.getElementById("fileTree");
  const viewerFilePath = document.getElementById("viewerFilePath");
  const viewerFileRole = document.getElementById("viewerFileRole");
  const viewerFileSummary = document.getElementById("viewerFileSummary");
  const viewerFileCode = document.getElementById("viewerFileCode");

  function renderCodeFile(idx) {
    const file = DATA.codeFiles[idx];
    if (!file) return;
    fileTree.querySelectorAll(".file-btn").forEach((b, i) => b.classList.toggle("active", i === idx));
    viewerFilePath.textContent = file.path;
    viewerFileRole.textContent = file.role;
    viewerFileSummary.textContent = file.summary;
    viewerFileCode.textContent = file.code;
  }

  fileTree.innerHTML = DATA.codeFiles
    .map((f, i) => `<button type="button" class="file-btn ${i === 0 ? "active" : ""}" data-idx="${i}">${f.path}</button>`)
    .join("");

  fileTree.querySelectorAll(".file-btn").forEach((btn) => {
    btn.addEventListener("click", () => renderCodeFile(Number(btn.dataset.idx)));
  });
  renderCodeFile(0);

  function openDrawer() {
    codeDrawer.hidden = false;
    codeDrawerBackdrop.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeDrawer() {
    codeDrawer.hidden = true;
    codeDrawerBackdrop.hidden = true;
    document.body.style.overflow = "";
  }

  ["openCodeDrawerBtn", "heroOpenXray", "footerOpenXray"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", openDrawer);
  });
  document.getElementById("closeCodeDrawerBtn").addEventListener("click", closeDrawer);
  codeDrawerBackdrop.addEventListener("click", closeDrawer);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !codeDrawer.hidden) closeDrawer();
  });
})();
