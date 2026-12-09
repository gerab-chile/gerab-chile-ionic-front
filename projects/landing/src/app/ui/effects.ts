import { CHIP_STATES } from './classes';

/**
 * Movimiento e interacción de la landing (solo en el navegador, después del prerender): entrada del hero, reloj de
 * Santiago, navegación, títulos palabra por palabra, apariciones al bajar, brasas, la consola que simula una
 * emergencia, el antes y después, el relato de «Cómo funciona», las claves radiales y la capacidad real.
 * Todo respeta «movimiento reducido». Devuelve una función que detiene los intervalos y los observadores.
 */
export function startLandingEffects(doc: Document): () => void {
  const win = doc.defaultView!;
  const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = doc) => r.querySelector(s) as T;
  const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = doc) =>
    Array.from(r.querySelectorAll(s)) as T[];
  const reduce = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = win.matchMedia('(pointer: fine)').matches;
  const cleanups: (() => void)[] = [];
  const interval = (fn: () => void, ms: number) => {
    const id = win.setInterval(fn, ms);
    cleanups.push(() => win.clearInterval(id));
    return id;
  };
  const listen = (target: EventTarget, type: string, fn: EventListener, options?: AddEventListenerOptions) => {
    target.addEventListener(type, fn, options);
    cleanups.push(() => target.removeEventListener(type, fn, options));
  };
  const observer = (cb: IntersectionObserverCallback, options?: IntersectionObserverInit) => {
    const io = new IntersectionObserver(cb, options);
    cleanups.push(() => io.disconnect());
    return io;
  };

  /* ---------- Hero: entrada ---------- */
  win.requestAnimationFrame(() => win.setTimeout(() => $('#inicio')?.classList.add('ready'), 60));

  /* ---------- Hero: la frase que se escribe, se borra y se vuelve a escribir ---------- */
  const typed = $('#hero-typed');
  if (typed && !reduce) {
    const phrases = JSON.parse(typed.dataset['phrases'] ?? '[]') as string[];
    let phrase = 0;
    let shown = phrases[0]?.length ?? 0;
    let erasing = true;
    let timer = 0;
    const step = () => {
      const text = phrases[phrase] ?? '';
      if (erasing) {
        shown--;
        if (shown <= 0) {
          erasing = false;
          phrase = (phrase + 1) % phrases.length;
          timer = win.setTimeout(step, 350);
        } else timer = win.setTimeout(step, 35);
      } else {
        shown++;
        if (shown >= text.length) {
          erasing = true;
          // Se queda escrita un rato antes de borrarse.
          timer = win.setTimeout(step, 2600);
        } else timer = win.setTimeout(step, 75);
      }
      typed.textContent = (phrases[phrase] ?? '').slice(0, Math.max(0, shown));
    };
    // La primera ya está escrita (viene del prerender): se lee y después empieza el ciclo.
    timer = win.setTimeout(step, 3200);
    cleanups.push(() => win.clearTimeout(timer));
  }

  /* ---------- Reloj de Santiago ---------- */
  const clock = $('#clock');
  const fmt = new Intl.DateTimeFormat('es-CL', {
    timeZone: 'America/Santiago',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const tick = () => (clock.textContent = fmt.format(new Date()));
  tick();
  interval(tick, 1000);
  const hhmm = () => fmt.format(new Date()).slice(0, 5);

  /* ---------- Navegación ---------- */
  const nav = $('#nav');
  const bar = $('#progress');
  let lastY = 0;
  const onScroll = () => {
    const y = win.scrollY;
    const h = doc.documentElement.scrollHeight - win.innerHeight;
    bar.style.transform = `scaleX(${h > 0 ? y / h : 0})`;
    nav.toggleAttribute('data-scrolled', y > 40);
    if (!nav.hasAttribute('data-open')) nav.toggleAttribute('data-hidden', y > lastY && y > 600);
    lastY = y;
  };
  listen(win, 'scroll', onScroll, { passive: true });
  onScroll();

  const toggle = $('#navToggle');
  const closeMenu = () => {
    nav.removeAttribute('data-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Abrir menú');
  };
  listen(toggle, 'click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    nav.toggleAttribute('data-open', open);
  });
  $$('#navLinks a').forEach((a) => listen(a, 'click', closeMenu));

  // Enlace activo según la sección visible
  const links = $$<HTMLAnchorElement>('#navLinks a[href^="#"]');
  const spy = observer(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => a.toggleAttribute('data-active', a.getAttribute('href') === '#' + e.target.id));
      }),
    { rootMargin: '-45% 0px -50% 0px' },
  );
  links.forEach((a) => {
    const section = $(a.getAttribute('href')!);
    if (section) spy.observe(section);
  });

  /* ---------- Títulos palabra por palabra ---------- */
  $$('[data-split]').forEach((el) => {
    const walk = (node: Node) => {
      Array.from(node.childNodes).forEach((n) => {
        if (n.nodeType === 3) {
          const frag = doc.createDocumentFragment();
          (n.textContent ?? '').split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) return frag.append(part);
            const w = doc.createElement('span');
            w.className = 'split-word';
            const i = doc.createElement('span');
            i.textContent = part;
            w.append(i);
            frag.append(w);
          });
          (n as ChildNode).replaceWith(frag);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
    $$('.split-word > span', el).forEach((s, i) => s.style.setProperty('--i', String(i)));
    el.setAttribute('data-reveal-split', '');
  });

  /* ---------- Aparición al bajar ---------- */
  const countUp = (el: HTMLElement) => {
    const end = Number(el.dataset['count']);
    if (reduce || end <= 1) return void (el.textContent = String(end));
    const t0 = performance.now();
    const dur = 1400;
    el.textContent = '0';
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 4))));
      if (p < 1) win.requestAnimationFrame(step);
    };
    win.requestAnimationFrame(step);
  };
  const io = observer(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const target = e.target as HTMLElement;
        target.classList.add('in');
        io.unobserve(target);
        $$('[data-count]', target).forEach(countUp);
        if (target.dataset['pct']) {
          const fill = $('[data-bar]', target);
          if (fill) fill.style.width = target.dataset['pct'] + '%';
        }
      }),
    { threshold: 0.18, rootMargin: '0px 0px -6% 0px' },
  );
  $$('[data-reveal], [data-reveal-split]').forEach((el) => io.observe(el));
  $$('[data-stagger]').forEach((g) =>
    $$('[data-reveal]', g).forEach((c, i) => c.style.setProperty('--d', (i % 3) * 0.09 + 's')),
  );

  embers();
  consoleTilt();
  consoleScript();
  compare();
  story();
  tilt();
  magnets();
  radioCodes();
  capacity();
  originMark();

  return () => cleanups.forEach((fn) => fn());

  /* ---------- Brasas interactivas en el hero ---------- */
  function embers() {
    const cv = $<HTMLCanvasElement>('#embers');
    const ctx = cv.getContext('2d');
    const hero = $('#inicio');
    if (!ctx) return;
    const lowEnd = (navigator.hardwareConcurrency || 4) <= 4 || win.innerWidth < 760;
    const COLORS = ['242,183,5', '179,22,27', '255,245,220', '215,38,44'];
    // Un brillo por color, dibujado una sola vez (mucho más barato que shadowBlur en cada cuadro)
    const SPR = 32;
    const sprites = COLORS.map((c) => {
      const o = doc.createElement('canvas');
      o.width = o.height = SPR;
      const g = o.getContext('2d')!;
      const gr = g.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
      gr.addColorStop(0, `rgba(${c},1)`);
      gr.addColorStop(0.25, `rgba(${c},.75)`);
      gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, SPR, SPR);
      return o;
    });
    interface Part {
      x: number;
      y: number;
      r: number;
      vy: number;
      vx: number;
      life: number;
      max: number;
      s: number;
      ph: number;
      burst?: boolean;
    }
    let w = 0;
    let h = 0;
    let parts: Part[] = [];
    let running = true;
    let looping = false;
    let last = 0;
    const mouse = { x: -999, y: -999 };
    const frameMs = lowEnd ? 33 : 16;
    const count = () => Math.round(Math.min(lowEnd ? 35 : 70, (w * h) / 18000));
    const spawn = (anyY = false): Part => ({
      x: Math.random() * w,
      y: anyY ? Math.random() * h : h + 10,
      r: Math.random() * 2 + 0.6,
      vy: -(Math.random() * 0.7 + 0.25),
      vx: (Math.random() - 0.5) * 0.3,
      life: 0,
      max: Math.random() * 400 + 260,
      s: (Math.random() * COLORS.length) | 0,
      ph: Math.random() * 6.28,
    });
    const size = () => {
      const dpr = Math.min(lowEnd ? 1 : 1.5, win.devicePixelRatio || 1);
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      parts = Array.from({ length: count() }, () => spawn(true));
    };
    size();
    let rt = 0;
    listen(win, 'resize', () => {
      win.clearTimeout(rt);
      rt = win.setTimeout(size, 150);
    });
    listen(
      hero,
      'pointermove',
      ((e: PointerEvent) => {
        const r = cv.getBoundingClientRect();
        mouse.x = e.clientX - r.left;
        mouse.y = e.clientY - r.top;
      }) as EventListener,
      { passive: true },
    );
    listen(hero, 'pointerleave', () => (mouse.x = mouse.y = -999));
    listen(hero, 'click', ((e: MouseEvent) => {
      if ((e.target as Element).closest('a,button,.console')) return;
      const r = cv.getBoundingClientRect();
      for (let i = 0; i < 18; i++) {
        const p = spawn();
        p.x = e.clientX - r.left;
        p.y = e.clientY - r.top;
        const a = Math.random() * 6.28;
        const sp = Math.random() * 3 + 1;
        p.vx = Math.cos(a) * sp;
        p.vy = Math.sin(a) * sp - 1;
        p.max = 110 + Math.random() * 80;
        p.burst = true;
        parts.push(p);
      }
      start();
    }) as EventListener);
    const start = () => {
      if (looping || !running) return;
      looping = true;
      win.requestAnimationFrame(loop);
    };
    observer(([e]) => {
      running = e.isIntersecting;
      start();
    }).observe(hero);
    listen(doc, 'visibilitychange', () => {
      running = !doc.hidden;
      start();
    });
    cleanups.push(() => (running = false));
    function loop(t: number) {
      if (!running) return void (looping = false);
      if (t - last < frameMs) return void win.requestAnimationFrame(loop);
      last = t;
      ctx!.clearRect(0, 0, w, h);
      ctx!.globalCompositeOperation = 'lighter';
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life++;
        p.ph += 0.05;
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 19600) {
          const d = Math.sqrt(d2) || 1;
          const f = (140 - d) / 140;
          p.vx += (dx / d) * f * 0.35;
          p.vy += (dy / d) * f * 0.35;
        }
        if (p.burst) {
          p.vx *= 0.96;
          p.vy = p.vy * 0.96 - 0.03;
        } else {
          p.vx = p.vx * 0.97 + Math.sin(p.ph) * 0.02;
          p.vy = p.vy * 0.98 - 0.012;
        }
        p.x += p.vx;
        p.y += p.vy;
        const a = Math.sin(Math.PI * Math.min(1, p.life / p.max)) * (0.55 + 0.45 * Math.sin(p.ph * 3));
        if (a > 0.02) {
          const z = p.r * 6;
          ctx!.globalAlpha = a;
          ctx!.drawImage(sprites[p.s], p.x - z / 2, p.y - z / 2, z, z);
        }
        if (p.life > p.max || p.y < -20) {
          if (p.burst) parts.splice(i, 1);
          else parts[i] = spawn();
        }
      }
      ctx!.globalAlpha = 1;
      ctx!.globalCompositeOperation = 'source-over';
      if (reduce) return void (looping = false);
      win.requestAnimationFrame(loop);
    }
    start();
  }

  /* ---------- Consola: inclinación con el puntero ---------- */
  function consoleTilt() {
    const cons = $('#console');
    if (!finePointer || reduce) return;
    let tiltRaf = 0;
    let ex = 0;
    let ey = 0;
    let box: DOMRect | null = null;
    listen(win, 'resize', () => (box = null));
    listen(win, 'scroll', () => (box = null), { passive: true });
    listen(
      $('#inicio'),
      'pointermove',
      ((e: PointerEvent) => {
        if (win.innerWidth < 1020) return;
        ex = e.clientX;
        ey = e.clientY;
        if (tiltRaf) return;
        tiltRaf = win.requestAnimationFrame(() => {
          tiltRaf = 0;
          box = box || cons.getBoundingClientRect();
          const x = (ex - (box.left + box.width / 2)) / win.innerWidth;
          const y = (ey - (box.top + box.height / 2)) / win.innerHeight;
          cons.style.setProperty('--ry', (-8 + x * 14).toFixed(2) + 'deg');
          cons.style.setProperty('--rx', (4 - y * 10).toFixed(2) + 'deg');
        });
      }) as EventListener,
      { passive: true },
    );
  }

  /* ---------- Consola: emergencia simulada ---------- */
  function consoleScript() {
    const cons = $('#console');
    const log = $('#log');
    const route = $<SVGPathElement>('#route');
    const truck = $('#truck');
    const length = route.getTotalLength();
    const chip = (id: string, txt: string, state: keyof typeof CHIP_STATES = 'base') => {
      const c = $(id);
      c.textContent = txt;
      c.className = CHIP_STATES[state];
    };
    const put = (t: number) => {
      const p = route.getPointAtLength(length * t);
      truck.setAttribute('transform', `translate(${p.x} ${p.y})`);
    };
    const script: [number, string, (() => void)?][] = [
      [
        0,
        'Llamado recibido. Humo visible, personas adentro.',
        () => {
          put(0);
          chip('#cB3', 'B-3 · disponible');
          chip('#cR1', 'R-1 · disponible');
          chip('#cPrio', 'Riesgo vital');
        },
      ],
      [1600, '<b>10-0-1-2</b> sugerida. Sin duplicados a 150 m.'],
      [
        3200,
        'Despacho a B-3 y R-1.',
        () => {
          chip('#cB3', 'B-3 · alertado', 'yellow');
          chip('#cR1', 'R-1 · alertado', 'yellow');
        },
      ],
      [4800, '9 voluntarios: voy al cuartel.'],
      [
        6200,
        'B-3 sale con maquinista habilitado.',
        () => {
          chip('#cB3', 'B-3 · en ruta', 'yellow');
          drive();
        },
      ],
      [
        10400,
        'B-3 en <b>6-3</b>.',
        () => {
          chip('#cB3', 'B-3 · 6-3', 'green');
          chip('#cR1', 'R-1 · en ruta', 'yellow');
        },
      ],
      [12400, '<b>7-0</b> Puesto de mando. Tte. 1° a cargo.'],
      [
        14600,
        '<b>6-7</b> Situación controlada.',
        () => {
          chip('#cPrio', 'Controlada', 'green');
          chip('#cR1', 'R-1 · 6-3', 'green');
        },
      ],
    ];
    let timers: number[] = [];
    let started = false;
    let raf = 0;
    const stop = () => {
      timers.forEach((t) => win.clearTimeout(t));
      win.cancelAnimationFrame(raf);
    };
    cleanups.push(stop);
    function drive() {
      if (reduce) return put(1);
      const t0 = performance.now();
      const dur = 4000;
      const f = (t: number) => {
        const p = Math.min(1, (t - t0) / dur);
        put(p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
        if (p < 1) raf = win.requestAnimationFrame(f);
      };
      raf = win.requestAnimationFrame(f);
    }
    // Los textos son fijos (de este archivo), no vienen de afuera.
    function add(html: string) {
      const li = doc.createElement('li');
      li.className = 'bg-paper/5 animate-log-in flex gap-2 rounded-lg px-2 py-1.5';
      li.innerHTML = `<time class="text-alarm w-11 shrink-0">${hhmm()}</time><span>${html}</span>`;
      li.querySelectorAll('b').forEach((b) => (b.className = 'bg-primary/55 text-paper rounded px-1 font-normal'));
      log.prepend(li);
      while (log.children.length > 6) log.lastChild?.remove();
    }
    function run() {
      stop();
      log.replaceChildren();
      timers = script.map(([t, txt, fn]) =>
        win.setTimeout(() => {
          add(txt);
          fn?.();
        }, t),
      );
      timers.push(win.setTimeout(run, 19500));
    }
    observer(
      ([e]) => {
        if (e.isIntersecting && !started) {
          started = true;
          run();
        } else if (!e.isIntersecting && started) {
          started = false;
          stop();
        }
      },
      { threshold: 0.2 },
    ).observe(cons);
  }

  /* ---------- Antes y después ---------- */
  function compare() {
    const cmp = $('#compare');
    const rng = $<HTMLInputElement>('#compareRange');
    const setPos = (v: number | string) => cmp.style.setProperty('--pos', v + '%');
    listen(rng, 'input', () => setPos(rng.value));
    // Pista animada la primera vez que aparece
    const hint = observer(
      ([e]) => {
        if (!e.isIntersecting || reduce) return;
        hint.disconnect();
        const seq = [50, 22, 78, 50];
        let i = 0;
        const go = () => {
          if (i >= seq.length - 1 || cmp.dataset['touched']) return;
          const a = seq[i];
          const b = seq[++i];
          const t0 = performance.now();
          const f = (t: number) => {
            if (cmp.dataset['touched']) return;
            const p = Math.min(1, (t - t0) / 900);
            const e2 = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
            const v = a + (b - a) * e2;
            setPos(v);
            rng.value = String(v);
            if (p < 1) win.requestAnimationFrame(f);
            else win.setTimeout(go, 150);
          };
          win.requestAnimationFrame(f);
        };
        win.setTimeout(go, 500);
      },
      { threshold: 0.5 },
    );
    hint.observe(cmp);
    listen(rng, 'pointerdown', () => (cmp.dataset['touched'] = '1'));
    listen(rng, 'keydown', () => (cmp.dataset['touched'] = '1'));
  }

  /* ---------- Cómo funciona: relato con scroll ---------- */
  function story() {
    const steps = $$('[data-step]');
    const device = $('#device');
    const label = $('#deviceLabel');
    const screens = $$('[data-scr]');
    const rail = $('#rail');
    const storySteps = $('.story-steps');
    const texts = steps.map((s) => s.querySelector('h3')!);
    let current = -1;
    let typed = false;
    let ticking = false;
    const typeIn = (el: HTMLElement) => {
      if (typed) return;
      typed = true;
      const txt = el.dataset['type'] ?? '';
      if (reduce) {
        el.textContent = txt;
        el.classList.remove('lnd-typing');
        return;
      }
      let i = 0;
      const t = interval(() => {
        el.textContent = txt.slice(0, ++i);
        if (i >= txt.length) win.clearInterval(t);
      }, 45);
    };
    const activate = (i: number) => {
      if (i === current) return;
      current = i;
      steps.forEach((s, k) => s.toggleAttribute('data-active', k === i));
      screens.forEach((s) => s.toggleAttribute('data-on', Number(s.dataset['scr']) === i));
      device.dataset['form'] = steps[i].dataset['form'];
      label.textContent = steps[i].dataset['label'] ?? '';
      if (i === 0) typeIn($('[data-type]'));
    };
    // El paso activo es el último cuyo texto ya cruzó la línea de lectura: el centro de la pantalla en escritorio;
    // en el celular el equipo queda fijo arriba, así que la línea va más abajo, en el espacio libre.
    const update = () => {
      ticking = false;
      // Bajo lg el equipo queda fijo arriba (ver how-it-works.ts).
      const stacked = win.innerWidth < 1024;
      const line = win.innerHeight * (stacked ? 0.74 : 0.55);
      let idx = 0;
      texts.forEach((t, k) => {
        const r = t.getBoundingClientRect();
        if (r.top + r.height / 2 <= line) idx = k;
      });
      activate(idx);
      const r = storySteps.getBoundingClientRect();
      rail.style.transform = `scaleY(${Math.min(1, Math.max(0, (line - r.top) / r.height))})`;
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      win.requestAnimationFrame(update);
    };
    listen(win, 'scroll', onScroll, { passive: true });
    listen(win, 'resize', onScroll);
    activate(0);
    update();
  }

  /* ---------- Módulos: inclinación y luz ---------- */
  function tilt() {
    if (!finePointer || reduce) return;
    $$('[data-tilt]').forEach((card) => {
      listen(card, 'pointermove', ((e: PointerEvent) => {
        const r = card.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        card.style.setProperty('--mx', x + 'px');
        card.style.setProperty('--my', y + 'px');
        card.style.transform = `perspective(900px) rotateX(${(y / r.height - 0.5) * -7}deg) rotateY(${
          (x / r.width - 0.5) * 7
        }deg) translateY(-4px)`;
      }) as EventListener);
      listen(card, 'pointerleave', () => (card.style.transform = ''));
    });
  }

  /* ---------- Botones magnéticos ---------- */
  function magnets() {
    if (!finePointer || reduce) return;
    $$('.magnet').forEach((b) => {
      listen(b, 'pointermove', ((e: PointerEvent) => {
        const r = b.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        b.style.setProperty('--mx', x + 'px');
        b.style.setProperty('--my', y + 'px');
        b.style.transform = `translate(${(x - r.width / 2) * 0.18}px, ${(y - r.height / 2) * 0.28}px)`;
      }) as EventListener);
      listen(b, 'pointerleave', () => (b.style.transform = ''));
    });
  }

  /* ---------- Claves radiales ---------- */
  function radioCodes() {
    const KEY =
      'group border-night-line bg-night-2 text-paper hover:border-alarm aria-pressed:bg-alarm aria-pressed:border-alarm aria-pressed:text-night grid min-h-18.5 cursor-pointer place-items-center gap-0.5 rounded-2xl border p-2 text-center transition duration-200 hover:-translate-y-0.75 active:scale-96';
    const TAB =
      'border-night-line text-night-muted aria-selected:bg-paper aria-selected:border-paper aria-selected:text-night font-mono min-h-9.5 cursor-pointer rounded-full border bg-transparent px-3.5 text-caption transition-colors';
    const GROUPS: Record<string, [string, string, string][]> = {
      '6-x · Material mayor': [
        [
          '6-3',
          'Material mayor en el lugar',
          'Registra la llegada del carro con hora y ubicación, y el tiempo de respuesta queda listo para el parte.',
        ],
        ['6-7', 'Situación controlada', 'Cambia el estado de la emergencia a controlada y avisa a la central.'],
        ['6-9', 'Material mayor se retira', 'Marca el retiro del carro y empieza a contar el regreso.'],
        [
          '6-10',
          'Material mayor en su cuartel',
          'Deja el carro disponible otra vez y pide kilómetros y novedades para cerrar la bitácora.',
        ],
        [
          '6-11',
          'Material mayor en panne',
          'Saca el carro de servicio y crea una orden de mantención en su hoja de vida.',
        ],
        ['6-16', 'Falsa alarma', 'Cierra la emergencia como falsa alarma, con su clasificación para las estadísticas.'],
      ],
      '1-x · Instituciones': [
        ['1-0', 'Se solicita Carabineros', 'Registra el aviso a Carabineros con la hora en que se pidió.'],
        ['1-2', 'Se solicita ambulancia', 'Registra el aviso a SAMU o a la ambulancia del cuerpo.'],
        ['1-5', 'Se solicita CONAF', 'Registra la coordinación con CONAF para incendios forestales.'],
      ],
      '0-x · Servicio': [
        [
          '0-9',
          'En servicio',
          'El voluntario queda disponible y cuenta para la capacidad de respuesta de su compañía.',
        ],
        ['0-8', 'Fuera de servicio', 'El voluntario deja de contar para despachos, con el motivo que indique.'],
        ['7-0', 'Se establece puesto de mando', 'Registra el puesto de mando y quién es el oficial a cargo.'],
      ],
      '10-x · Emergencias': [
        [
          '10-0',
          'Fuego en estructura',
          'Propone el material de la clave y la prioridad. La subclave se confirma en terreno.',
        ],
        ['10-3', 'Rescate de personas', 'Sugiere carro de rescate y las instrucciones al llamante.'],
        ['10-4', 'Rescate vehicular', 'Sugiere rescate y bomba, y avisa a Carabineros y SAMU.'],
      ],
    };
    const tabs = $('#keypadTabs');
    const pad = $('#keypad');
    const scr = $('#radioScreen');
    const code = $('#radioCode');
    const name = $('#radioName');
    const does = $('#radioDoes');
    let typer = 0;
    let auto = 0;
    let userTouched = false;
    cleanups.push(() => {
      win.clearInterval(typer);
      win.clearInterval(auto);
    });
    const show = ([c, n, d]: [string, string, string], btn: HTMLElement) => {
      $$('[data-key]', pad).forEach((k) => k.setAttribute('aria-pressed', String(k === btn)));
      code.textContent = c;
      scr.classList.add('tx');
      win.clearInterval(typer);
      name.textContent = '';
      does.textContent = d;
      if (reduce) {
        name.textContent = n;
        scr.classList.remove('tx');
        return;
      }
      let i = 0;
      typer = win.setInterval(() => {
        name.textContent = n.slice(0, ++i);
        if (i >= n.length) {
          win.clearInterval(typer);
          win.setTimeout(() => scr.classList.remove('tx'), 400);
        }
      }, 28);
      code.animate(
        [
          { opacity: 0, transform: 'translateY(10px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' },
      );
    };
    const renderGroup = (group: string) => {
      $$('button', tabs).forEach((b) => b.setAttribute('aria-selected', String(b.dataset['g'] === group)));
      pad.replaceChildren(
        ...GROUPS[group].map((item) => {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = KEY;
          b.dataset['key'] = item[0];
          b.setAttribute('aria-pressed', 'false');
          const strong = doc.createElement('b');
          strong.className = 'font-display text-3xl leading-none font-bold';
          strong.textContent = item[0];
          const span = doc.createElement('span');
          span.className = 'text-micro text-night-muted group-aria-pressed:text-night leading-tight';
          span.textContent = item[1];
          b.append(strong, span);
          b.addEventListener('click', () => {
            userTouched = true;
            win.clearInterval(auto);
            show(item, b);
          });
          return b;
        }),
      );
    };
    Object.keys(GROUPS).forEach((group) => {
      const b = doc.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset['g'] = group;
      b.className = TAB;
      b.textContent = group;
      b.addEventListener('click', () => {
        userTouched = true;
        win.clearInterval(auto);
        renderGroup(group);
      });
      tabs.append(b);
    });
    renderGroup(Object.keys(GROUPS)[0]);
    // Demostración automática hasta que la persona toque una clave
    let k = 0;
    observer(
      ([e]) => {
        win.clearInterval(auto);
        if (!e.isIntersecting || userTouched || reduce) return;
        const keys = () => $$('[data-key]', pad);
        auto = win.setInterval(() => {
          const ks = keys();
          k = (k + 1) % ks.length;
          ks[k].click();
          userTouched = false;
        }, 3600);
        const first = keys()[0];
        if (first && first.getAttribute('aria-pressed') !== 'true') {
          first.click();
          userTouched = false;
        }
      },
      { threshold: 0.4 },
    ).observe(scr);
  }

  /* ---------- Capacidad real (datos de ejemplo de una compañía ficticia) ---------- */
  function capacity() {
    interface Person {
      id: string;
      name: string;
      role: string;
      drive: string[];
      on: boolean;
      el?: HTMLButtonElement;
    }
    interface Truck {
      t: string;
      kind: string;
      min: number;
      el?: HTMLDivElement;
    }
    const CREW: Person[] = [
      { id: 'cv', name: 'C. Vidal', role: 'Maquinista B-3', drive: ['B-3'], on: true },
      { id: 'ps', name: 'P. Soto', role: 'Teniente 1°', drive: [], on: true },
      { id: 'mr', name: 'M. Rojas', role: 'Maquinista R-1 y B-3', drive: ['R-1', 'B-3'], on: false },
      { id: 'jl', name: 'J. Lagos', role: 'Voluntario', drive: [], on: true },
      { id: 'an', name: 'A. Núñez', role: 'Voluntaria', drive: [], on: true },
      { id: 'df', name: 'D. Fuentes', role: 'Voluntario', drive: [], on: true },
      { id: 'ka', name: 'K. Araya', role: 'Voluntaria', drive: [], on: false },
      { id: 'ib', name: 'I. Bravo', role: 'Voluntario', drive: [], on: false },
    ];
    const TRUCKS: Truck[] = [
      { t: 'B-3', kind: 'Bomba', min: 5 },
      { t: 'R-1', kind: 'Rescate', min: 4 },
    ];
    const el = (tag: string, cls: string, text = '') => {
      const node = doc.createElement(tag);
      node.className = cls;
      node.textContent = text;
      return node;
    };
    $('#crew').replaceChildren(
      ...CREW.map((p) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className =
          'group bg-card border-border aria-pressed:border-success flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition duration-200 hover:-translate-y-0.5';
        const who = el('span', 'min-w-0 flex-1');
        who.append(el('b', 'block text-body', p.name), el('small', 'text-muted-foreground text-caption', p.role));
        const initials = p.name
          .replace('.', '')
          .split(' ')
          .map((s) => s[0])
          .join('');
        const state = el(
          'span',
          'bg-paper text-muted-foreground group-aria-pressed:bg-success group-aria-pressed:text-primary-foreground font-mono text-micro shrink-0 rounded-md px-2 py-1',
        );
        state.dataset['state'] = '';
        b.append(
          el(
            'span',
            'bg-paper group-aria-pressed:bg-success-muted font-mono text-caption grid size-9.5 shrink-0 place-items-center rounded-full',
            initials,
          ),
          who,
          state,
        );
        b.addEventListener('click', () => {
          p.on = !p.on;
          draw();
        });
        p.el = b;
        return b;
      }),
    );
    $('#trucks').replaceChildren(
      ...TRUCKS.map((t) => {
        const d = doc.createElement('div');
        d.className =
          'group bg-night text-paper data-ok:ring-success flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-2xl p-5 transition-shadow duration-300 data-ok:ring-2';
        const meter = el('span', 'bg-night-3 h-1.5 basis-full overflow-hidden rounded');
        meter.append(el('i', 'bg-alarm group-data-ok:bg-signal block h-full w-0 transition-all duration-500'));
        const need = el('span', 'text-caption text-night-muted min-w-0 flex-1');
        need.dataset['need'] = '';
        const state = el(
          'span',
          'bg-night-3 text-night-muted group-data-ok:bg-success group-data-ok:text-primary-foreground font-mono text-micro rounded-lg px-2.5 py-1.5 transition-colors',
        );
        state.dataset['state'] = '';
        d.append(el('span', 'font-display text-5xl leading-none', t.t), need, state, meter);
        t.el = d;
        return d;
      }),
    );
    const sum = $('#capSummary');
    function draw() {
      CREW.forEach((p) => {
        p.el!.setAttribute('aria-pressed', String(p.on));
        $('[data-state]', p.el!).textContent = p.on ? '0-9' : '0-8';
      });
      const pool = CREW.filter((p) => p.on);
      const used = new Set<string>();
      let ready = 0;
      TRUCKS.forEach((t) => {
        const driver = pool.find((p) => p.drive.includes(t.t) && !used.has(p.id));
        const others = pool.filter((p) => !used.has(p.id) && p !== driver).length;
        const crewCount = (driver ? 1 : 0) + others;
        const ok = !!driver && crewCount >= t.min;
        if (ok) {
          used.add(driver!.id);
          pool
            .filter((p) => !used.has(p.id))
            .slice(0, t.min - 1)
            .forEach((p) => used.add(p.id));
          ready++;
        }
        t.el!.toggleAttribute('data-ok', ok);
        $('[data-need]', t.el!).textContent = `${t.kind} · ${
          driver ? 'maquinista ' + driver.name : 'sin maquinista habilitado'
        } · mínimo ${t.min}`;
        $('[data-state]', t.el!).textContent = ok ? 'PUEDE SALIR' : 'NO SALE';
        $('i', t.el!).style.width = Math.min(100, (Math.min(crewCount, t.min) / t.min) * (driver ? 100 : 60)) + '%';
      });
      sum.textContent = `${CREW.filter((p) => p.on).length} de ${CREW.length} en 0-9 · ${ready} de ${
        TRUCKS.length
      } carros pueden salir`;
    }
    draw();
  }

  /* ---------- Origen: la llama respira con el scroll ---------- */
  function originMark() {
    const mark = $('#originMark');
    if (!mark || reduce) return;
    listen(
      win,
      'scroll',
      () => {
        const r = mark.getBoundingClientRect();
        if (r.bottom < 0 || r.top > win.innerHeight) return;
        const p = (win.innerHeight - r.top) / (win.innerHeight + r.height);
        mark.style.transform = `scale(${0.92 + Math.sin(p * Math.PI) * 0.12}) rotate(${(p - 0.5) * 6}deg)`;
      },
      { passive: true },
    );
  }
}
