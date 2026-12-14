import {
  EXPERT_HZ,
  HIT_GRACE,
  SEQUENCE,
  TARGET_RADIUS,
  TARGETS,
  protocolCounts,
} from "../config";
import { assignGroup } from "../study/assignment";
import { isValidCode, normalizeCode, randomCode } from "../study/code";
import { downloadText, sessionPayload, sessionsToCsv, ssqToCsv, trialsToCsv } from "../study/export";
import { nearestTarget, scoreMovement } from "../study/measures";
import { parseFlags, parseRoute } from "../study/query";
import { emptySsq, scoreSsq, SSQ_ITEMS, SSQ_SCALE, type SsqItem } from "../study/ssq";
import {
  allSessionsList,
  getSession,
  loadAssignmentState,
  loadExpert,
  saveAssignmentState,
  saveExpert,
  saveSession,
} from "../study/storage";
import { fetchSession, supabaseConfig, uploadSession } from "../study/supabase";
import type {
  ExpertRecording,
  Group,
  InputMode,
  Route,
  Sample,
  SessionDay,
  SessionRecord,
  SsqAnswers,
  TrialRow,
  Vec3,
} from "../types";
import { makeSyntheticExpert } from "../xr/expert";
import { XrScene } from "../xr/scene";

type Screen =
  | "consent"
  | "code"
  | "instructions"
  | "day1-code"
  | "ssq"
  | "done"
  | "researcher"
  | "data"
  | "error";

export function boot() {
  const app = new App();
  app.start();
}

class App {
  route: Route = "/";
  flags = parseFlags();
  scene!: XrScene;
  session: SessionRecord | null = null;
  screen: Screen = "consent";
  awaitingReady = false;
  readyFor: "training" | "test" | null = null;
  xrSessionActive = false;
  inputMode: InputMode = "desktop";
  day: SessionDay = "day0";
  expert: ExpertRecording = makeSyntheticExpert();
  ssq: SsqAnswers = emptySsq();
  error = "";
  note = "";

  rep = 0;
  step = 0;
  repsTotal = 0;
  cued = true;
  trialActive = false;
  startPos: Vec3 = { x: 0, y: 0, z: 0 };
  startT = 0;
  startSamples: Sample[] = [];
  restLeft = 0;
  restTimer: number | null = null;
  currentPhase: "training" | "test" = "test";

  start() {
    this.route = parseRoute(location.pathname);
    this.flags = parseFlags();
    const stored = loadExpert();
    if (stored?.frames?.length) this.expert = stored;
    this.scene = new XrScene({
      onSelect: () => this.onSelect(),
      onFps: (fps) => this.showFps(fps),
    });
    this.scene.mount(document.getElementById("canvas-host")!);
    this.scene.renderer.xr.addEventListener("sessionstart", () => {
      this.xrSessionActive = true;
      this.inputMode = "webxr";
      if (this.session) this.session.inputMode = "webxr";
      this.afterEnter();
    });
    this.scene.renderer.xr.addEventListener("sessionend", () => {
      this.xrSessionActive = false;
    });

    document.getElementById("btn-enter-vr")!.onclick = () => void this.enterVr();
    document.getElementById("btn-ready")!.onclick = () => this.confirmReady();
    document.getElementById("btn-stop-record")!.onclick = () => this.stopRecord();
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && panelHidden()) {
        e.preventDefault();
        this.onSelect();
      }
    });
    window.addEventListener("popstate", () => {
      this.route = parseRoute(location.pathname);
      this.routeBoot();
    });

    if (this.flags.fps) {
      document.getElementById("fps")!.classList.remove("hidden");
    }
    (window as unknown as { __ao: object }).__ao = {
      code: () => this.session?.participant_code ?? "",
      group: () => this.session?.group ?? "",
      trials: () => this.session?.trials.length ?? 0,
      screen: () => this.screen,
      targetClient: (i: number) => this.projectTarget(i),
    };
    this.routeBoot();
  }

  projectTarget(i: number): { x: number; y: number } | null {
    const mesh = this.scene.targets[i];
    if (!mesh || !mesh.visible) return null;
    const vec = mesh.getWorldPosition(this.scene.cursor.position.clone());
    vec.project(this.scene.camera);
    const canvas = this.scene.renderer.domElement;
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (vec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-vec.y * 0.5 + 0.5) * rect.height,
    };
  }

  routeBoot() {
    this.awaitingReady = false;
    this.readyFor = null;
    this.trialActive = false;
    this.scene.setMode("idle");
    this.scene.hidePlate();
    showPanel(true);
    hideVrButtons();
    if (this.route === "/researcher") {
      this.screen = "researcher";
    } else if (this.route === "/data") {
      this.screen = "data";
    } else if (this.route === "/day1") {
      this.day = "day1";
      this.screen = "day1-code";
    } else {
      this.day = "day0";
      this.screen = "consent";
    }
    this.render();
  }

  render() {
    const view = document.getElementById("view")!;
    view.innerHTML = this.html();
    this.bind();
  }

  html(): string {
    switch (this.screen) {
      case "consent":
        return `
          <h1>Estudio de movimiento en VR</h1>
          <p>Vas a ver o tocar una secuencia de 8 esferas. Toma unos minutos. Puedes parar cuando quieras, sobre todo si te mareas.</p>
          <p class="muted">Solo medimos lo que haces, con un código anónimo. Nada de nombres. Nada de EEG.</p>
          <fieldset>
            <legend>Consentimiento</legend>
            <label class="row"><input id="c1" type="checkbox" /> Tengo 18 años o más y acepto participar.</label>
            <label class="row"><input id="c2" type="checkbox" /> Ahora mismo no tengo náuseas ni malestar que me impida usar un visor.</label>
          </fieldset>
          <button id="go" type="button">Empezar</button>
          <p class="foot"><a href="/day1">Día 1</a><a href="/researcher">Investigación</a><a href="/data">Datos</a></p>
        `;
      case "code":
        return `
          <h1>Tu código</h1>
          <p>Guárdalo. Lo vas a necesitar mañana.</p>
          <p class="code" id="shown-code">${this.session?.participant_code ?? ""}</p>
          <p class="muted">${taskBlurb(this.session?.group ?? "practice")}</p>
          <button id="go" type="button">Instrucciones</button>
        `;
      case "day1-code":
        return `
          <h1>Día 1</h1>
          <p>Escribe el código de ayer.</p>
          <label>Código
            <input id="code" type="text" maxlength="12" autocomplete="off" autocapitalize="characters" />
          </label>
          <p class="err" id="err">${this.error}</p>
          <button id="go" type="button">Continuar</button>
          <p class="foot"><a href="/">Día 0</a></p>
        `;
      case "instructions":
        return `
          <h1>Instrucciones</h1>
          ${instructionsHtml(this.session?.group ?? "practice", this.day)}
          <div class="actions">
            <button id="go-vr" type="button">Entrar a VR</button>
            <button id="go-desk" class="secondary" type="button">Continuar en la pantalla</button>
          </div>
          <p class="muted">En VR la tarea no empieza hasta que el visor esté activo y confirmes que estás lista.</p>
        `;
      case "ssq":
        return `
          <h1>Cómo te sientes</h1>
          <p class="muted">Nada, leve, moderado o fuerte.</p>
          ${SSQ_ITEMS.map((item) => ssqRow(item, this.ssq[item.id] ?? 0)).join("")}
          <button id="go" type="button">Terminar</button>
        `;
      case "done":
        return `
          <h1>Gracias</h1>
          <p>Tu código es <span class="code">${this.session?.participant_code ?? ""}</span></p>
          <p class="muted">${this.day === "day0" ? "Mañana entra a /day1 con el mismo código." : "Listo. Ya no hace falta volver."}</p>
          <p id="status" class="muted">${this.note}</p>
          <div class="actions">
            <button id="csv" type="button">Descargar CSV</button>
            <button id="json" class="secondary" type="button">Descargar JSON</button>
          </div>
        `;
      case "researcher":
        return this.researcherHtml();
      case "data":
        return this.dataHtml();
      case "error":
        return `<h1>No se pudo continuar</h1><p class="err">${this.error}</p><p class="foot"><a href="/">Volver</a></p>`;
      default:
        return "";
    }
  }

  researcherHtml(): string {
    const n = this.expert.frames.length;
    const src = this.expert.source === "synthetic" ? "Sintético (no es una persona)" : "Grabado en este aparato";
    return `
      <h1>Investigación</h1>
      <p>Graba la trayectoria experta: posición y rotación por fotograma, en primera persona. Luego se reproduce como mano fantasma.</p>
      <p class="muted">${src}. ${n} fotogramas, ${(this.expert.durationMs / 1000).toFixed(1)} s.</p>
      <div class="actions">
        <button id="rec-desk" type="button">Grabar en la pantalla</button>
        <button id="rec-vr" class="secondary" type="button">Grabar en VR</button>
      </div>
      <div class="actions">
        <button id="replay" class="secondary" type="button">Reproducir</button>
        <button id="stop" class="secondary" type="button">Parar y guardar</button>
        <button id="dl" class="secondary" type="button">Descargar JSON</button>
        <button id="reset" class="secondary" type="button">Volver al sintético</button>
      </div>
      <label>Importar JSON
        <input id="file" type="file" accept="application/json" />
      </label>
      <p id="status" class="muted">${this.note}</p>
          <p class="foot"><a href="/">Estudio</a><a href="/data">Datos</a></p>
    `;
  }

  dataHtml(): string {
    const rows = allSessionsList();
    const body = rows.length
      ? rows
          .map(
            (s) => `<tr>
              <td>${s.participant_code}</td>
              <td>${s.group}</td>
              <td>${s.trials.length}</td>
              <td>${s.day0?.finishedAt ? "día 0" : "—"} ${s.day1?.finishedAt ? "día 1" : ""}</td>
            </tr>`
          )
          .join("")
      : `<tr><td colspan="4">Todavía no hay sesiones en este aparato.</td></tr>`;
    return `
      <h1>Datos</h1>
      <div class="actions">
        <button id="csv" type="button">Descargar CSV</button>
        <button id="json" class="secondary" type="button">Descargar JSON</button>
        <button id="ssq" class="secondary" type="button">CSV del SSQ</button>
      </div>
      <table>
        <thead><tr><th>Código</th><th>Grupo</th><th>Ensayos</th><th>Días</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
      <label>Buscar en Supabase (si hay env)
        <input id="lookup" type="text" maxlength="12" autocomplete="off" />
      </label>
      <button id="pull" class="secondary" type="button">Traer</button>
      <label>Importar JSON
        <input id="file" type="file" accept="application/json" />
      </label>
      <p id="status" class="muted">${this.note}${supabaseConfig() ? " Supabase listo." : " Sin Supabase: todo queda aquí y en las descargas."}</p>
      <p class="foot"><a href="/">Estudio</a><a href="/researcher">Investigación</a></p>
    `;
  }

  bind() {
    const go = document.getElementById("go");
    if (this.screen === "consent") {
      go?.addEventListener("click", () => {
        const c1 = (document.getElementById("c1") as HTMLInputElement).checked;
        const c2 = (document.getElementById("c2") as HTMLInputElement).checked;
        if (!c1 || !c2) {
          alert("Para seguir, marca las dos casillas.");
          return;
        }
        this.createSession();
        this.screen = "code";
        this.render();
      });
    } else if (this.screen === "code") {
      go?.addEventListener("click", () => {
        this.screen = "instructions";
        this.render();
      });
    } else if (this.screen === "day1-code") {
      go?.addEventListener("click", () => void this.loadDay1());
    } else if (this.screen === "ssq") {
      for (const item of SSQ_ITEMS) {
        document.querySelectorAll(`input[name="ssq-${item.id}"]`).forEach((el) => {
          el.addEventListener("change", () => {
            const v = Number((el as HTMLInputElement).value) as 0 | 1 | 2 | 3;
            this.ssq[item.id] = v;
          });
        });
      }
      go?.addEventListener("click", () => void this.finishSsq());
    } else if (this.screen === "done") {
      document.getElementById("csv")?.addEventListener("click", () => {
        if (!this.session) return;
        downloadText(
          `ao_${this.session.participant_code}.csv`,
          trialsToCsv(this.session.trials),
          "text/csv"
        );
      });
      document.getElementById("json")?.addEventListener("click", () => {
        if (!this.session) return;
        downloadText(
          `ao_${this.session.participant_code}.json`,
          JSON.stringify(sessionPayload(this.session), null, 2),
          "application/json"
        );
      });
    } else if (this.screen === "researcher") {
      this.bindResearcher();
    } else if (this.screen === "data") {
      this.bindData();
    }

    document.getElementById("go-vr")?.addEventListener("click", () => {
      this.readyFor = this.day === "day1" ? "test" : "training";
      void this.enterVr();
    });
    document.getElementById("go-desk")?.addEventListener("click", () => {
      this.inputMode = "desktop";
      this.readyFor = this.day === "day1" ? "test" : "training";
      this.beginReady();
    });
  }

  bindResearcher() {
    document.getElementById("rec-vr")?.addEventListener("click", () => {
      this.readyFor = null;
      void this.enterVr();
    });
    document.getElementById("rec-desk")?.addEventListener("click", () => {
      this.beginRecord();
    });
    document.getElementById("stop")?.addEventListener("click", () => this.stopRecord());
    document.getElementById("replay")?.addEventListener("click", () => this.replayExpert());
    document.getElementById("dl")?.addEventListener("click", () => {
      downloadText("expert-trajectory.json", JSON.stringify(this.expert, null, 2), "application/json");
    });
    document.getElementById("reset")?.addEventListener("click", () => {
      this.expert = makeSyntheticExpert();
      saveExpert(this.expert);
      this.note = "Volviste al experto sintético.";
      this.render();
    });
    document.getElementById("file")?.addEventListener("change", (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      void f.text().then((t) => {
        this.expert = JSON.parse(t) as ExpertRecording;
        saveExpert(this.expert);
        this.note = "Trayectoria importada.";
        this.render();
      });
    });
  }

  bindData() {
    const sessions = allSessionsList();
    document.getElementById("csv")?.addEventListener("click", () => {
      downloadText("ao_trials.csv", sessionsToCsv(sessions), "text/csv");
    });
    document.getElementById("json")?.addEventListener("click", () => {
      downloadText("ao_sessions.json", JSON.stringify(sessions, null, 2), "application/json");
    });
    document.getElementById("ssq")?.addEventListener("click", () => {
      downloadText("ao_ssq.csv", ssqToCsv(sessions), "text/csv");
    });
    document.getElementById("pull")?.addEventListener("click", () => void this.pullRemote());
    document.getElementById("file")?.addEventListener("change", (e) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      void f.text().then((t) => {
        const parsed = JSON.parse(t) as SessionRecord | SessionRecord[];
        const list = Array.isArray(parsed) ? parsed : [parsed];
        for (const s of list) if (s.participant_code) saveSession(s);
        this.note = `Importadas ${list.length}.`;
        this.render();
      });
    });
  }

  createSession() {
    const code = randomCode();
    const assign = loadAssignmentState();
    const forced = this.flags.group;
    let group: Group;
    let counter = assign.counter;
    let existing = assign.existing;
    if (forced) {
      group = forced;
      existing = { ...existing, [code]: group };
    } else {
      const next = assignGroup(code, existing, counter);
      group = next.group;
      counter = next.counter;
      existing = next.existing;
    }
    saveAssignmentState(counter, existing);
    const counts = protocolCounts(this.flags.demo);
    this.session = {
      participant_code: code,
      group,
      consentAt: new Date().toISOString(),
      inputMode: this.inputMode,
      demo: this.flags.demo,
      day0: {
        startedAt: new Date().toISOString(),
        trainingReps: counts.trainingReps,
        testReps: counts.testReps,
      },
      trials: [],
    };
    saveSession(this.session);
  }

  async loadDay1() {
    const code = normalizeCode((document.getElementById("code") as HTMLInputElement).value);
    if (!isValidCode(code)) {
      this.error = "Ese código no vale. Son 6 letras o números.";
      this.render();
      return;
    }
    let session = getSession(code) ?? null;
    if (!session) session = await fetchSession(code);
    if (!session || !session.day0?.finishedAt) {
      this.error = "No encontramos el día 0 de ese código en este aparato.";
      this.screen = "error";
      this.render();
      return;
    }
    if (session.day1?.finishedAt) {
      this.error = "Ese código ya hizo el día 1.";
      this.screen = "error";
      this.render();
      return;
    }
    const counts = protocolCounts(session.demo);
    session.day1 = {
      startedAt: new Date().toISOString(),
      testReps: counts.testReps,
    };
    this.session = session;
    saveSession(session);
    this.day = "day1";
    this.screen = "instructions";
    this.error = "";
    this.render();
  }

  async enterVr() {
    showPanel(false);
    document.getElementById("btn-enter-vr")!.classList.add("hidden");
    try {
      await this.scene.enterXr();
    } catch (err) {
      showPanel(true);
      alert(
        `No se pudo entrar a VR: ${(err as Error).message}. En Quest, abre esta página por HTTPS.`
      );
      this.render();
    }
  }

  afterEnter() {
    if (this.route === "/researcher" && !this.readyFor) {
      this.beginRecord();
      return;
    }
    this.beginReady();
  }

  beginReady() {
    showPanel(false);
    this.awaitingReady = true;
    this.scene.setMode("ready");
    this.scene.showPlate(
      ["Cuando estés lista, pulsa el gatillo.", "En la pantalla, el botón de abajo."],
      "center"
    );
    const readyBtn = document.getElementById("btn-ready")!;
    readyBtn.classList.remove("hidden");
    setHud("Confirma que estás lista");
  }

  confirmReady() {
    if (!this.awaitingReady) return;
    if (this.inputMode === "webxr" && !this.xrSessionActive) return;
    this.awaitingReady = false;
    document.getElementById("btn-ready")!.classList.add("hidden");
    this.scene.hidePlate();
    if (this.readyFor === "training") this.startTraining();
    else this.startTest();
  }

  onSelect() {
    if (this.awaitingReady) {
      this.confirmReady();
      return;
    }
    if (!this.trialActive) return;
    this.endStep();
  }

  startTraining() {
    if (!this.session) return;
    const group = this.session.group;
    const reps = this.session.day0?.trainingReps ?? protocolCounts(this.flags.demo).trainingReps;
    if (group === "observe") {
      this.scene.setMode("observe");
      setHud("Mira la mano. No toques.");
      this.scene.showPlate(["Mira la mano.", "No toques."]);
      window.setTimeout(() => this.scene.hidePlate(), 1200);
      this.scene.playGhost(this.expert, reps, () => this.afterTraining());
    } else if (group === "control") {
      const ms = this.expert.durationMs * reps;
      this.restLeft = Math.ceil(ms / 1000);
      this.scene.setMode("rest");
      this.tickRest();
      this.scene.startRest(ms, () => this.afterTraining());
    } else {
      this.beginSequence("training", reps, true);
    }
  }

  tickRest() {
    this.scene.showPlate(["Descansa.", `Quedan ${this.restLeft} s.`, "No toques las esferas."], "center");
    setHud(`Descanso ${this.restLeft} s`);
    this.restTimer = window.setTimeout(() => {
      this.restLeft -= 1;
      if (this.restLeft >= 0) this.tickRest();
    }, 1000);
  }

  afterTraining() {
    if (this.restTimer) window.clearTimeout(this.restTimer);
    this.readyFor = "test";
    this.scene.stopGhost();
    this.beginReady();
    this.scene.showPlate(
      ["Ahora toca las 8 esferas en el orden que recuerdes.", "Sin ayuda. Gatillo cuando estés lista."],
      "center"
    );
  }

  startTest() {
    if (!this.session) return;
    const reps =
      this.day === "day1"
        ? (this.session.day1?.testReps ?? protocolCounts(this.session.demo).testReps)
        : (this.session.day0?.testReps ?? protocolCounts(this.session.demo).testReps);
    this.beginSequence("test", reps, false);
  }

  beginSequence(phase: "training" | "test", reps: number, cued: boolean) {
    this.currentPhase = phase;
    this.rep = 0;
    this.step = 0;
    this.repsTotal = reps;
    this.cued = cued;
    this.scene.setMode(phase === "training" ? "practice" : "test");
    this.scene.hidePlate();
    this.openStep();
  }

  openStep() {
    const expected = SEQUENCE[this.step]!;
    this.scene.setHighlight(this.cued ? expected : -1);
    this.startPos = this.scene.cursorWorld();
    this.startT = performance.now();
    this.scene.beginSampling();
    this.startSamples = [];
    this.trialActive = true;
    const phase = this.cued ? "práctica" : "prueba";
    setHud(`${phase}: secuencia ${this.rep + 1} / ${this.repsTotal}, esfera ${this.step + 1} / 8`);
  }

  endStep() {
    if (!this.trialActive || !this.session) return;
    this.trialActive = false;
    const end = this.scene.cursorWorld();
    const samples = this.scene.samples.slice();
    const selected = nearestTarget(
      end,
      this.scene.targets.map((_, i) => this.scene.targetWorld(i)),
      TARGET_RADIUS * HIT_GRACE
    );
    const expected = SEQUENCE[this.step]!;
    const target = this.scene.targetWorld(expected);
    const scored = scoreMovement({
      start: this.startPos,
      end,
      target,
      samples,
      startedAt: this.startT,
      endedAt: performance.now(),
      expectedTarget: expected,
      selectedTarget: selected,
      targetRadius: TARGET_RADIUS,
    });
    if (selected >= 0) this.scene.flash(selected, selected === expected);
    const row: TrialRow = {
      participant_code: this.session.participant_code,
      group: this.session.group,
      day: this.day,
      phase: this.cued ? "training" : "test",
      sequence_rep: this.rep + 1,
      step: this.step + 1,
      expected_target: expected,
      selected_target: selected,
      ...scored,
      start_x: round4(this.startPos.x),
      start_y: round4(this.startPos.y),
      start_z: round4(this.startPos.z),
      end_x: round4(end.x),
      end_y: round4(end.y),
      end_z: round4(end.z),
      target_x: round4(target.x),
      target_y: round4(target.y),
      target_z: round4(target.z),
      input_mode: this.session.inputMode,
      timestamp: new Date().toISOString(),
    };
    this.session.trials.push(row);
    saveSession(this.session);
    this.step += 1;
    if (this.step >= SEQUENCE.length) {
      this.step = 0;
      this.rep += 1;
      if (this.rep >= this.repsTotal) {
        this.afterSequence();
        return;
      }
    }
    window.setTimeout(() => this.openStep(), 220);
  }

  afterSequence() {
    if (this.currentPhase === "training") {
      this.afterTraining();
      return;
    }
    void this.scene.endXr();
    this.ssq = emptySsq();
    this.screen = "ssq";
    showPanel(true);
    hideVrButtons();
    setHud("");
    this.render();
  }

  async finishSsq() {
    if (!this.session) return;
    const scores = scoreSsq(this.ssq);
    if (this.day === "day0" && this.session.day0) {
      this.session.day0.ssq = this.ssq;
      this.session.day0.ssqScores = scores;
      this.session.day0.finishedAt = new Date().toISOString();
    }
    if (this.day === "day1" && this.session.day1) {
      this.session.day1.ssq = this.ssq;
      this.session.day1.ssqScores = scores;
      this.session.day1.finishedAt = new Date().toISOString();
    }
    saveSession(this.session);
    this.note = "Guardado en este aparato.";
    try {
      await uploadSession(this.session);
      if (supabaseConfig()) this.note = "Guardado aquí y en Supabase.";
    } catch (err) {
      this.note = `Guardado aquí. Supabase no respondió (${(err as Error).message}).`;
    }
    this.screen = "done";
    this.render();
  }

  beginRecord() {
    showPanel(false);
    this.scene.setHighlight(0);
    this.scene.startRecording();
    this.scene.showPlate(["Graba la secuencia de 8.", "El botón de abajo guarda."]);
    window.setTimeout(() => this.scene.hidePlate(), 2000);
    setHud("Grabando");
    this.note = "Grabando…";
    document.getElementById("btn-stop-record")!.classList.remove("hidden");
  }

  stopRecord() {
    const frames = this.scene.stopRecording();
    if (frames.length < 8) {
      this.note = "Grabación demasiado corta.";
      showPanel(true);
      this.render();
      return;
    }
    const t0 = frames[0]!.t;
    const normalized = frames.map((f) => ({ ...f, t: f.t - t0 }));
    this.expert = {
      version: 1,
      source: "researcher",
      hz: EXPERT_HZ,
      recordedAt: new Date().toISOString(),
      sequence: [...SEQUENCE],
      targets: TARGETS.map((p) => ({ ...p })),
      frames: normalized,
      durationMs: normalized[normalized.length - 1]!.t,
    };
    saveExpert(this.expert);
    this.scene.setMode("idle");
    document.getElementById("btn-stop-record")!.classList.add("hidden");
    showPanel(true);
    this.note = `Guardada: ${normalized.length} fotogramas.`;
    this.screen = "researcher";
    this.render();
  }

  replayExpert() {
    showPanel(false);
    this.scene.setMode("replay");
    this.scene.playGhost(this.expert, 1, () => {
      showPanel(true);
      this.note = "Reproducción lista.";
      this.render();
    });
    setHud("Reproducción");
  }

  async pullRemote() {
    const code = normalizeCode((document.getElementById("lookup") as HTMLInputElement).value);
    try {
      const remote = await fetchSession(code);
      if (!remote) {
        this.note = "No hay fila para ese código.";
      } else {
        saveSession(remote);
        this.note = `Traído ${code}.`;
      }
    } catch (err) {
      this.note = (err as Error).message;
    }
    this.render();
  }

  showFps(fps: number) {
    const el = document.getElementById("fps");
    if (!el || el.classList.contains("hidden")) return;
    el.textContent = `${fps.toFixed(0)} fps`;
    const slow = this.scene.presenting && fps < 71;
    el.style.color = slow ? "#e05a5a" : "#9aa3b0";
  }
}

function taskBlurb(group: Group): string {
  if (group === "observe") return "Vas a mirar una mano hacer la secuencia. Después la harás tú, sin ayuda.";
  if (group === "control") return "Primero descansas. Después tocas las esferas, sin ayuda.";
  return "Vas a tocar las 8 esferas varias veces. Después otra vez, sin marcas.";
}

function instructionsHtml(group: Group, day: SessionDay): string {
  if (day === "day1") {
    return `<ol>
      <li>Las 8 esferas están en el mismo sitio que ayer.</li>
      <li>Tócalas en el orden que recuerdes. Pon la punta del control (o el cursor) dentro y pulsa.</li>
      <li>Si te mareas, quítate el visor.</li>
    </ol>`;
  }
  if (group === "observe") {
    return `<ol>
      <li>Vas a ver una mano semitransparente hacer 8 esferas, siempre en el mismo orden.</li>
      <li>Mírala. No la sigas con tu mano.</li>
      <li>Después las tocas tú, sin que se marquen.</li>
    </ol>`;
  }
  if (group === "control") {
    return `<ol>
      <li>Primero descansas el mismo rato, sin tocar nada.</li>
      <li>Después tocas 8 esferas en el orden que creas.</li>
      <li>Punta del control o cursor dentro de la esfera, y pulsa.</li>
    </ol>`;
  }
  return `<ol>
    <li>La esfera clara es la siguiente. Pon la punta dentro y pulsa.</li>
    <li>Siempre el mismo orden, varias veces.</li>
    <li>Al final las tocas otra vez, ya sin que se marquen.</li>
  </ol>`;
}

function ssqRow(item: SsqItem, value: number): string {
  const opts = SSQ_SCALE.map(
    (s) => `<label><input type="radio" name="ssq-${item.id}" value="${s.value}" ${value === s.value ? "checked" : ""} /> ${s.label}</label>`
  ).join("");
  return `<div class="ssq-item"><span>${item.label}</span><div class="ssq-scale">${opts}</div></div>`;
}

function showPanel(on: boolean) {
  document.getElementById("panel")!.classList.toggle("hidden", !on);
}

function hideVrButtons() {
  document.getElementById("btn-enter-vr")!.classList.add("hidden");
  document.getElementById("btn-ready")!.classList.add("hidden");
  document.getElementById("btn-stop-record")!.classList.add("hidden");
}

function panelHidden() {
  return document.getElementById("panel")!.classList.contains("hidden");
}

function setHud(text: string) {
  const hud = document.getElementById("task-hud")!;
  const line = document.getElementById("hud-line")!;
  line.textContent = text;
  hud.classList.toggle("hidden", !text);
}

function round4(n: number) {
  return Math.round(n * 1e4) / 1e4;
}

