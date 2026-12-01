// =========================================================================
// MINIJUEGO: BACKROOMS DEL GATITO - 9 SALAS & GENERADORES (static/js/game.js)
// =========================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// --- 9 FONDOS DE ESCENARIOS ---
const RUTAS_FONDOS = {
  fondo1: 'static/images/backrooms/Fondo1.jpg',
  fondo2: 'static/images/backrooms/Fondo2.jpg',
  fondo3: 'static/images/backrooms/Fondo3.jpg',
  fondo4: 'static/images/backrooms/Fondo4.jpg',
  fondo5: 'static/images/backrooms/Fondo5.jpg',
  fondo6: 'static/images/backrooms/Fondo6.jpg',
  fondo7: 'static/images/backrooms/Fondo7.jpg',
  fondo8: 'static/images/backrooms/Fondo8.jpg',
  fondo9: 'static/images/backrooms/Fondo9.jpg'
};

const imagenesFondos = {};
Object.entries(RUTAS_FONDOS).forEach(([clave, src]) => {
  const img = new Image();
  img.src = src;
  imagenesFondos[clave] = img;
});

// --- SPRITES DEL GATITO (8 FRAMES IDLE + FRAMES WALK) ---
const RUTAS_IDLE = [
  'static/images/gato/00_rusio-iddle.png',
  'static/images/gato/01_rusio-iddle.png',
  'static/images/gato/02_rusio-iddle.png',
  'static/images/gato/03_rusio-iddle.png',
  'static/images/gato/04_rusio-iddle.png',
  'static/images/gato/05_rusio-iddle.png',
  'static/images/gato/06_rusio-iddle.png',
  'static/images/gato/07_rusio-iddle.png'
];

const RUTAS_WALK = [
  'static/images/gato/00_rusio-walkpng.png',
  'static/images/gato/01_rusio-walkpng.png',
  'static/images/gato/02_rusio-walkpng.png',
  'static/images/gato/03_rusio-walkpng.png',
  'static/images/gato/04_rusio-walkpng.png',
  'static/images/gato/05_rusio-walkpng.png',
  'static/images/gato/06_rusio-walkpng.png',
  'static/images/gato/07_rusio-walkpng.png'
];

const spritesGato = {
  idle: [],
  walk: [],
  fpsIdle: 8,
  fpsWalk: 12,
  altoBase: 54
};

function calcularRecorteInferior(img) {
  try {
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = img.naturalWidth;
    tempCanvas.height = img.naturalHeight;
    const tCtx = tempCanvas.getContext('2d');
    tCtx.drawImage(img, 0, 0);

    const data = tCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height).data;
    for (let y = tempCanvas.height - 1; y >= 0; y--) {
      for (let x = 0; x < tempCanvas.width; x++) {
        const alpha = data[(y * tempCanvas.width + x) * 4 + 3];
        if (alpha > 25) {
          img.margenInferiorPct = (tempCanvas.height - 1 - y) / tempCanvas.height;
          return;
        }
      }
    }
  } catch (e) {
    // Respaldo si se abre sin servidor
  }
  img.margenInferiorPct = 0.19;
}

function cargarSpritesGato(rutas, destino) {
  rutas.forEach(src => {
    const img = new Image();
    img.margenInferiorPct = 0.19;
    img.onload = () => calcularRecorteInferior(img);
    img.src = src;
    destino.push(img);
  });
}

cargarSpritesGato(RUTAS_IDLE, spritesGato.idle);
cargarSpritesGato(RUTAS_WALK, spritesGato.walk);

// --- LÍMITES DE PROFUNDIDAD DEL PISO ---
const PISO_MIN_Y = 216;
const PISO_MAX_Y = 330;
const VELOCIDAD_X = 190;
const VELOCIDAD_Y = 115;
const DURACION_ONDAS = 6.0;

let estadoJuego = 'espera';
let tiempoGlobal = 0;
let ultimoFrame = 0;
let animFrameId = null;
let timeoutPremioId = null;

// --- JUGADOR (GATITO) ---
const gato = {
  x: 150,
  y: 280,
  dir: 1,
  caminando: false,
  escondidoEn: null,
  ondasActivas: false,
  contadorOndas: 0,
  invulnerableTimer: 0
};

// --- MONSTRUO DE LOS BACKROOMS ---
const monstruo = {
  activo: false,
  sala: 0,
  x: -80,
  y: 270,
  dir: 1,
  fase: 'entrando',
  timerFase: 0,
  miradaDir: 1,
  proximoAtaque: 13
};

// --- CÓDIGO DE SALIDA Y PROGRESO ---
let codigoSecreto = ['0', '0', '0', '0'];
let digitosDescubiertos = [null, null, null, null];
let entradaKeypad = '';
let salaActual = 0;
let salas = [];
let objetoCercano = null;
let mensajeFlotante = { texto: '', timer: 0, color: '#f3e5ab' };
let particulas = [];

// --- ESTADO DEL MINIJUEGO DE CABLES ---
const COLORES_CABLES = [
  { id: 'rojo', hex: '#ff595e', borde: '#ff999c' },
  { id: 'azul', hex: '#3a86ff', borde: '#8ecae6' },
  { id: 'amarillo', hex: '#ffca3a', borde: '#ffe89e' },
  { id: 'verde', hex: '#52b788', borde: '#95d5b2' }
];

let estadoCables = {
  generadorActivo: null,
  ordenIzq: [],
  ordenDer: [],
  seleccionIzq: null,
  conexiones: {} // { colorId: indexDerecha }
};

// --- CONTROLES EXCLUSIVOS CON W, A, S, D ---
const teclas = { w: false, a: false, s: false, d: false };

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'w') teclas.w = true;
  if (k === 'a') teclas.a = true;
  if (k === 's') teclas.s = true;
  if (k === 'd') teclas.d = true;

  if ((k === 'e' || e.key === 'Enter') && estadoJuego === 'jugando') {
    if (hayModalAbierto()) return;
    ejecutarAccionCercana();
  }
  if (e.key === 'Escape') {
    cerrarKeypad();
    cerrarMinijuegoCables();
  }
});

window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  if (k === 'w') teclas.w = false;
  if (k === 'a') teclas.a = false;
  if (k === 's') teclas.s = false;
  if (k === 'd') teclas.d = false;
});

window.addEventListener('blur', () => {
  teclas.w = teclas.a = teclas.s = teclas.d = false;
});

function hayModalAbierto() {
  const keypad = document.getElementById('br-keypad');
  const wires = document.getElementById('br-wires-modal');
  return (keypad && keypad.style.display === 'block') || (wires && wires.style.display === 'block');
}

// Clic directo en el canvas
canvas.addEventListener('click', e => {
  if (estadoJuego !== 'jugando' || hayModalAbierto()) return;

  const rect = canvas.getBoundingClientRect();
  const clickX = (e.clientX - rect.left) * (canvas.width / rect.width);
  const clickY = (e.clientY - rect.top) * (canvas.height / rect.height);

  if (gato.escondidoEn) {
    salirDeEscondite();
    return;
  }

  const sala = salas[salaActual];
  for (const obj of sala.objetos) {
    const esc = obtenerEscalaProfundidad(obj.y);
    const w = obj.w * esc;
    const h = obj.h * esc;
    const topY = obj.anclaY ? obj.anclaY - h / 2 : obj.y - h;
    const botY = obj.anclaY ? obj.anclaY + h / 2 : obj.y;

    if (
      clickX >= obj.x - w / 2 - 14 &&
      clickX <= obj.x + w / 2 + 14 &&
      clickY >= topY - 18 &&
      clickY <= botY + 12
    ) {
      if (estaCerca(gato.x, gato.y, obj.x, obj.y, 75)) {
        interactuarConObjeto(obj);
      } else {
        mostrarAviso('Acércate un poco más con WASD', '#d8c89e');
      }
      return;
    }
  }

  for (const puerta of sala.puertas) {
    const esc = obtenerEscalaProfundidad(puerta.y);
    const h = 105 * esc;
    if (Math.abs(clickX - puerta.x) <= 44 && clickY >= puerta.y - h && clickY <= puerta.y + 15) {
      if (estaCerca(gato.x, gato.y, puerta.x, puerta.y, 78)) {
        usarPuerta(puerta);
      } else {
        mostrarAviso('Camina hasta el pasillo primero', '#d8c89e');
      }
      return;
    }
  }
});

// --- FUNCIONES DE PERSPECTIVA ---
function obtenerEscalaProfundidad(y) {
  const t = Math.max(0, Math.min(1, (y - PISO_MIN_Y) / (PISO_MAX_Y - PISO_MIN_Y)));
  return 0.62 + t * 0.50;
}

function estaCerca(x1, y1, x2, y2, radio = 64) {
  const dx = x1 - x2;
  const dy = (y1 - y2) * 1.35;
  return Math.hypot(dx, dy) <= radio;
}

// --- SINTETIZADOR DE AUDIO ---
let audioCtx = null;
function reproducirSonido(freq, duracion = 0.09, tipo = 'sine', vol = 0.04, freqFin = null) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freqFin || freq * 1.1, audioCtx.currentTime + duracion);

    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duracion);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duracion);
  } catch (err) {
    // Silencioso si el navegador bloquea audio
  }
}

// --- CONSTRUCCIÓN DE LAS 9 HABITACIONES Y 4 GENERADORES ---
function construirEscenarios() {
  codigoSecreto = Array.from({ length: 4 }, () => String(Math.floor(Math.random() * 10)));
  digitosDescubiertos = [null, null, null, null];

  salas = [
    // SALA 0 (Fondo1: columnas laterales y recoveco a la derecha)
    {
      id: 0,
      nombre: '1. Pasillo Inicial',
      fondo: 'fondo1',
      tinte: null,
      decoracionExtra: [
        { tipo: 'reloj_sin_agujas', x: 315, y: 76 }
      ],
      puertas: [
        { x: 645, y: 262, destino: 1, spawnX: 90, spawnY: 265, etiqueta: 'Sala 2 →' }
      ],
      objetos: [
        { id: 'taq_0', tipo: 'taquilla', nombre: 'Taquilla metálica', x: 245, y: 222, w: 46, h: 96, escondite: true, revisado: false },
        { id: 'cua_0', tipo: 'cuadro_ojo', nombre: 'Cuadro vigilante', x: 355, y: 222, anclaY: 120, w: 50, h: 40, escondite: false, revisado: false },
        { id: 'caj_0', tipo: 'caja', nombre: 'Caja de archivo', x: 525, y: 238, w: 46, h: 44, escondite: true, revisado: false }
      ]
    },

    // SALA 1 (Fondo2: nicho izquierdo y gran pared derecha)
    {
      id: 1,
      nombre: '2. Sala de las Sillas',
      fondo: 'fondo2',
      tinte: 'rgba(18, 14, 4, 0.08)',
      decoracionExtra: [
        { tipo: 'silla_techo', x: 515, y: 12 },
        { tipo: 'silla_fondo', x: 455, y: 248 },
        { tipo: 'silla_fondo', x: 510, y: 248 },
        { tipo: 'silla_fondo', x: 565, y: 248 }
      ],
      puertas: [
        { x: 75, y: 256, destino: 0, spawnX: 605, spawnY: 265, etiqueta: '← Sala 1' },
        { x: 655, y: 256, destino: 2, spawnX: 90, spawnY: 265, etiqueta: 'Sala 3 →' }
      ],
      objetos: [
        { id: 'taq_1', tipo: 'taquilla', nombre: 'Armario del nicho', x: 270, y: 222, w: 46, h: 96, escondite: true, revisado: false },
        { id: 'silla_1', tipo: 'silla_interactiva', nombre: 'Silla #4 (Idéntica)', x: 400, y: 252, w: 40, h: 56, escondite: false, revisado: false }
      ]
    },

    // SALA 2 (Fondo3: pared izquierda amplia y pasillo doble a la derecha)
    {
      id: 2,
      nombre: '3. Galería de Maniquíes',
      fondo: 'fondo3',
      tinte: 'rgba(25, 18, 5, 0.12)',
      decoracionExtra: [
        { tipo: 'espejo_roto', x: 245, y: 118 },
        { tipo: 'maniqui_techo', x: 335, y: 8 }
      ],
      puertas: [
        { x: 68, y: 256, destino: 1, spawnX: 615, spawnY: 265, etiqueta: '← Sala 2' },
        { x: 645, y: 256, destino: 3, spawnX: 90, spawnY: 265, etiqueta: 'Sala 4 →' }
      ],
      objetos: [
        { id: 'man_2a', tipo: 'maniqui', nombre: 'Maniquí de madera', x: 205, y: 226, w: 42, h: 96, escondite: true, revisado: false },
        { id: 'man_2b', tipo: 'maniqui_inclinado', nombre: 'Maniquí torcido', x: 335, y: 226, w: 42, h: 96, escondite: false, revisado: false },
        { id: 'mesa_2', tipo: 'mesa', nombre: 'Mesa de sastre', x: 265, y: 286, w: 80, h: 46, escondite: true, revisado: false }
      ]
    },

    // SALA 3 (Fondo4: corredor en perspectiva profunda y nicho derecho)
    {
      id: 3,
      nombre: '4. Corredor Profundo',
      fondo: 'fondo4',
      tinte: 'rgba(20, 15, 5, 0.14)',
      decoracionExtra: [
        { tipo: 'reloj_sin_agujas', x: 285, y: 74 },
        { tipo: 'lampara_techo', x: 545, y: 10 }
      ],
      puertas: [
        { x: 72, y: 270, destino: 2, spawnX: 605, spawnY: 265, etiqueta: '← Sala 3' },
        { x: 655, y: 268, destino: 4, spawnX: 90, spawnY: 265, etiqueta: 'Sala 5 →' }
      ],
      objetos: [
        { id: 'taq_3', tipo: 'taquilla', nombre: 'Cabina de metal', x: 275, y: 220, w: 46, h: 96, escondite: true, revisado: false },
        { id: 'caj_3', tipo: 'caja', nombre: 'Caja abandonada', x: 540, y: 245, w: 48, h: 46, escondite: true, revisado: false }
      ]
    },

    // SALA 4 (Fondo5: tres arcos/pasillos simétricos)
    {
      id: 4,
      nombre: '5. Tres Pasajes',
      fondo: 'fondo5',
      tinte: 'rgba(15, 12, 4, 0.10)',
      decoracionExtra: [
        { tipo: 'silla_techo', x: 360, y: 10 }
      ],
      puertas: [
        { x: 70, y: 256, destino: 3, spawnX: 615, spawnY: 265, etiqueta: '← Sala 4' },
        { x: 650, y: 256, destino: 5, spawnX: 90, spawnY: 265, etiqueta: 'Sala 6 →' }
      ],
      objetos: [
        { id: 'man_4', tipo: 'maniqui', nombre: 'Maniquí central', x: 435, y: 258, w: 42, h: 94, escondite: true, revisado: false },
        { id: 'caj_4', tipo: 'caja', nombre: 'Caja entre columnas', x: 250, y: 262, w: 46, h: 44, escondite: true, revisado: false }
      ]
    },

    // SALA 5 (Fondo6: arquitectura imposible con bloques suspendidos)
    {
      id: 5,
      nombre: '6. Arquitectura Imposible',
      fondo: 'fondo6',
      tinte: 'rgba(28, 20, 6, 0.16)',
      decoracionExtra: [
        { tipo: 'mesa_techo', x: 185, y: 8 },
        { tipo: 'puerta_pared', x: 315, y: 55 }
      ],
      puertas: [
        { x: 72, y: 258, destino: 4, spawnX: 610, spawnY: 265, etiqueta: '← Sala 5' },
        { x: 650, y: 258, destino: 6, spawnX: 90, spawnY: 265, etiqueta: 'Sala 7 →' }
      ],
      objetos: [
        { id: 'taq_5', tipo: 'taquilla', nombre: 'Casillero oxidado', x: 315, y: 226, w: 46, h: 96, escondite: true, revisado: false },
        { id: 'mesa_5', tipo: 'mesa', nombre: 'Mesa bajo el bloque', x: 445, y: 262, w: 78, h: 46, escondite: true, revisado: false }
      ]
    },

    // SALA 6 (Fondo7: dos grandes accesos laterales y muro central amplio)
    {
      id: 6,
      nombre: '7. Muro Central',
      fondo: 'fondo7',
      tinte: 'rgba(18, 14, 5, 0.10)',
      decoracionExtra: [
        { tipo: 'cuadro_pared', x: 360, y: 112 },
        { tipo: 'reloj_sin_agujas', x: 445, y: 78 }
      ],
      puertas: [
        { x: 120, y: 245, destino: 5, spawnX: 610, spawnY: 265, etiqueta: '← Sala 6' },
        { x: 585, y: 245, destino: 7, spawnX: 90, spawnY: 265, etiqueta: 'Sala 8 →' }
      ],
      objetos: [
        { id: 'mon_6', tipo: 'monitor', nombre: 'Monitor con estática', x: 310, y: 256, w: 48, h: 48, escondite: false, revisado: false },
        { id: 'taq_6', tipo: 'taquilla', nombre: 'Taquilla central', x: 425, y: 256, w: 46, h: 96, escondite: true, revisado: false }
      ]
    },

    // SALA 7 (Fondo8: gran pared izquierda y columna divisoria a la derecha)
    {
      id: 7,
      nombre: '8. Almacén Lateral',
      fondo: 'fondo8',
      tinte: 'rgba(24, 18, 6, 0.14)',
      decoracionExtra: [
        { tipo: 'torre_cajas', x: 145, y: 248 },
        { tipo: 'torre_cajas', x: 385, y: 248 }
      ],
      puertas: [
        { x: 70, y: 256, destino: 6, spawnX: 550, spawnY: 265, etiqueta: '← Sala 7' },
        { x: 660, y: 256, destino: 8, spawnX: 90, spawnY: 265, etiqueta: 'Salida →' }
      ],
      objetos: [
        { id: 'caj_7', tipo: 'caja', nombre: 'Caja de suministros', x: 245, y: 254, w: 48, h: 46, escondite: true, revisado: false },
        { id: 'man_7', tipo: 'maniqui_inclinado', nombre: 'Maniquí de esquina', x: 585, y: 252, w: 42, h: 94, escondite: false, revisado: false }
      ]
    },

    // SALA 8 (Fondo9: muro izquierdo y pasillo de salida a la derecha)
    {
      id: 8,
      nombre: '9. Sala de Salida',
      fondo: 'fondo9',
      tinte: 'rgba(20, 12, 6, 0.12)',
      decoracionExtra: [
        { tipo: 'silla_techo', x: 240, y: 12 },
        { tipo: 'reloj_sin_agujas', x: 350, y: 76 }
      ],
      puertas: [
        { x: 68, y: 256, destino: 7, spawnX: 610, spawnY: 265, etiqueta: '← Sala 8' },
        { x: 575, y: 242, destino: 'SALIDA', spawnX: 0, spawnY: 0, etiqueta: 'PUERTA EXIT' }
      ],
      objetos: [
        { id: 'mesa_8', tipo: 'mesa', nombre: 'Escritorio de control', x: 195, y: 262, w: 80, h: 46, escondite: true, revisado: false },
        { id: 'taq_8', tipo: 'taquilla', nombre: 'Cabina de seguridad', x: 325, y: 254, w: 48, h: 96, escondite: true, revisado: false }
      ]
    }
  ];

  // --- COLOCAR 4 GENERADORES EN 4 SALAS DISTINTAS ---
  // Posiciones ideales sobre paredes sólidas de 4 salas distintas
  const ubicacionesGeneradores = [
    { salaIdx: 1, x: 565, y: 252 }, // En Sala 2 (pared derecha de Fondo2)
    { salaIdx: 3, x: 385, y: 222 }, // En Sala 4 (pared central de Fondo4)
    { salaIdx: 5, x: 165, y: 254 }, // En Sala 6 (pared izquierda de Fondo6)
    { salaIdx: 7, x: 305, y: 252 }  // En Sala 8 (pared amplia de Fondo8)
  ];

  ubicacionesGeneradores.forEach((loc, idx) => {
    salas[loc.salaIdx].objetos.push({
      id: `gen_${idx}`,
      tipo: 'generador',
      nombre: `Generador #${idx + 1}`,
      x: loc.x,
      y: loc.y,
      w: 54,
      h: 64,
      escondite: false,
      revisado: false,
      reparado: false,
      indiceDigito: idx,
      digitoAsignado: codigoSecreto[idx]
    });
  });
}

// --- INICIO Y FIN DE PARTIDA ---
function iniciarJuego() {
  if (animFrameId) cancelAnimationFrame(animFrameId);
  if (timeoutPremioId) clearTimeout(timeoutPremioId);

  cerrarKeypad();
  cerrarMinijuegoCables();
  construirEscenarios();

  const btnPlay = document.getElementById('btn-play-game');
  if (btnPlay) btnPlay.textContent = 'Reiniciar';

  const premioEl = document.getElementById('premio');
  if (premioEl) {
    premioEl.style.display = 'none';
    premioEl.textContent = '';
  }

  salaActual = 0;
  gato.x = 145;
  gato.y = 285;
  gato.dir = 1;
  gato.escondidoEn = null;
  gato.ondasActivas = false;
  gato.contadorOndas = 0;
  gato.invulnerableTimer = 2.5;

  monstruo.activo = false;
  monstruo.proximoAtaque = 11 + Math.random() * 5;

  particulas = [];
  estadoJuego = 'jugando';
  ultimoFrame = performance.now();

  actualizarHUD();
  mostrarAviso('Encuentra y repara los 4 generadores para obtener el código', '#f3e5ab');
  reproducirSonido(520, 0.12, 'triangle', 0.04);

  animFrameId = requestAnimationFrame(buclePrincipal);
}

function ganarJuego() {
  estadoJuego = 'victoria';
  cerrarKeypad();
  cerrarMinijuegoCables();
  gato.ondasActivas = false;
  monstruo.activo = false;
  actualizarHUD();

  reproducirSonido(523, 0.12, 'sine', 0.05);
  setTimeout(() => reproducirSonido(659, 0.12, 'sine', 0.05), 110);
  setTimeout(() => reproducirSonido(784, 0.24, 'sine', 0.06), 220);

  const premioEl = document.getElementById('premio');
  if (premioEl) {
    premioEl.style.display = 'block';
    premioEl.textContent = '¿eSEPRABAS UN PREMio? Pues parece que llegara el algun momento  21.XX.202X';

    timeoutPremioId = setTimeout(() => {
      premioEl.textContent = 'Gracias por jugar la demo';
    }, 4500);
  }
}

function perderJuego() {
  estadoJuego = 'derrota';
  cerrarKeypad();
  cerrarMinijuegoCables();
  reproducirSonido(150, 0.35, 'sawtooth', 0.05, 75);

  const premioEl = document.getElementById('premio');
  if (premioEl) {
    premioEl.style.display = 'block';
    premioEl.textContent = 'La entidad te encontró en los Backrooms... Pulsa Reiniciar para intentarlo de nuevo.';
  }
  actualizarHUD();
}

// --- INTERACCIONES, GENERADORES Y ESCONDITES ---
function ejecutarAccionCercana() {
  if (estadoJuego !== 'jugando') return;

  if (gato.escondidoEn) {
    salirDeEscondite();
    return;
  }

  const sala = salas[salaActual];
  for (const obj of sala.objetos) {
    if (estaCerca(gato.x, gato.y, obj.x, obj.y, 66)) {
      interactuarConObjeto(obj);
      return;
    }
  }

  for (const puerta of sala.puertas) {
    if (estaCerca(gato.x, gato.y, puerta.x, puerta.y, 70)) {
      usarPuerta(puerta);
      return;
    }
  }

  mostrarAviso('No hay nada cerca para interactuar', '#cbb8a6');
}

function interactuarConObjeto(obj) {
  if (obj.tipo === 'generador') {
    if (obj.reparado) {
      mostrarAviso(`Generador #${obj.indiceDigito + 1} activo · Dígito: [ ${obj.digitoAsignado} ]`, '#a8e6cf');
      return;
    }
    abrirMinijuegoCables(obj);
    return;
  }

  obj.revisado = true;

  if (obj.escondite) {
    entrarEnEscondite(obj);
  } else if (obj.tipo === 'maniqui_inclinado' || obj.tipo === 'maniqui') {
    reproducirSonido(280, 0.08, 'sine', 0.03);
    mostrarAviso('El maniquí parece haber girado la cabeza...', '#d8c89e');
  } else {
    reproducirSonido(320, 0.06, 'sine', 0.03);
    mostrarAviso(`${obj.nombre}: solo polvo y humedad`, '#d8c89e');
  }
}

function entrarEnEscondite(obj) {
  gato.escondidoEn = obj;
  gato.x = obj.x;
  gato.y = obj.y;
  reproducirSonido(260, 0.08, 'sine', 0.04, 190);
  mostrarAviso(`Escondido tras ${obj.nombre} (Pulsa E para salir)`, '#a8e6cf');
  actualizarHUD();
}

function salirDeEscondite() {
  if (monstruo.activo && monstruo.sala === salaActual) {
    mostrarAviso('¡Shhh! Espera a que la entidad se vaya', '#ff7b7b');
    return;
  }
  gato.escondidoEn = null;
  reproducirSonido(340, 0.07, 'sine', 0.035);
  actualizarHUD();
}

function usarPuerta(puerta) {
  if (monstruo.activo && monstruo.sala === salaActual) {
    mostrarAviso('¡La entidad bloquea la sala! Escóndete', '#ff7b7b');
    return;
  }

  if (puerta.destino === 'SALIDA') {
    abrirKeypad();
    return;
  }

  salaActual = puerta.destino;
  gato.x = puerta.spawnX;
  gato.y = puerta.spawnY || 268;
  gato.escondidoEn = null;
  reproducirSonido(410, 0.08, 'triangle', 0.035);
  actualizarHUD();
}

// =========================================================================
// MINIJUEGO DE UNIR CABLES (GENERADOR ELÉCTRICO)
// =========================================================================
function abrirMinijuegoCables(generadorObj) {
  teclas.w = teclas.a = teclas.s = teclas.d = false;
  estadoCables.generadorActivo = generadorObj;
  estadoCables.seleccionIzq = null;
  estadoCables.conexiones = {};

  // Mezclar orden izquierdo y derecho
  estadoCables.ordenIzq = [...COLORES_CABLES].sort(() => Math.random() - 0.5);
  estadoCables.ordenDer = [...COLORES_CABLES].sort(() => Math.random() - 0.5);

  const titleEl = document.getElementById('br-wires-title');
  if (titleEl) {
    titleEl.textContent = `GENERADOR #${generadorObj.indiceDigito + 1} · UNE LOS CABLES`;
  }

  renderizarTableroCables();
  const modal = document.getElementById('br-wires-modal');
  if (modal) modal.style.display = 'block';
  reproducirSonido(440, 0.08, 'triangle', 0.04);
}

function cerrarMinijuegoCables() {
  const modal = document.getElementById('br-wires-modal');
  if (modal) modal.style.display = 'none';
  estadoCables.generadorActivo = null;
  estadoCables.seleccionIzq = null;
}

function renderizarTableroCables() {
  const colIzq = document.getElementById('br-wires-left');
  const colDer = document.getElementById('br-wires-right');
  const svg = document.getElementById('br-wires-svg');
  if (!colIzq || !colDer || !svg) return;

  colIzq.innerHTML = '';
  colDer.innerHTML = '';
  svg.innerHTML = '';

  // Nodos izquierdos
  estadoCables.ordenIzq.forEach((cable, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'br-wire-node left';
    if (estadoCables.seleccionIzq === cable.id) btn.classList.add('selected');
    if (estadoCables.conexiones[cable.id] !== undefined) btn.classList.add('connected');
    btn.style.backgroundColor = cable.hex;
    btn.style.borderColor = cable.borde;
    btn.onclick = () => seleccionarCableIzq(cable.id);
    colIzq.appendChild(btn);
  });

  // Nodos derechos
  estadoCables.ordenDer.forEach((cable, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'br-wire-node right';
    const yaConectado = Object.values(estadoCables.conexiones).includes(idx);
    if (yaConectado) btn.classList.add('connected');
    btn.style.backgroundColor = cable.hex;
    btn.style.borderColor = cable.borde;
    btn.onclick = () => conectarCableDer(idx);
    colDer.appendChild(btn);
  });

  // Dibujar líneas SVG de los cables conectados
  Object.entries(estadoCables.conexiones).forEach(([colorId, idxDer]) => {
    const idxIzq = estadoCables.ordenIzq.findIndex(c => c.id === colorId);
    const cableObj = COLORES_CABLES.find(c => c.id === colorId);
    if (idxIzq === -1 || !cableObj) return;

    const y1 = 22 + idxIzq * 44;
    const y2 = 22 + idxDer * 44;

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M 24 ${y1} C 110 ${y1}, 150 ${y2}, 236 ${y2}`);
    path.setAttribute('stroke', cableObj.hex);
    path.setAttribute('stroke-width', '7');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('fill', 'none');
    svg.appendChild(path);
  });
}

function seleccionarCableIzq(colorId) {
  if (estadoCables.conexiones[colorId] !== undefined) return;
  estadoCables.seleccionIzq = colorId;
  reproducirSonido(560, 0.05, 'sine', 0.035);
  renderizarTableroCables();
}

function conectarCableDer(idxDer) {
  const colorSel = estadoCables.seleccionIzq;
  if (!colorSel) {
    reproducirSonido(240, 0.06, 'sine', 0.03);
    return;
  }

  const cableDer = estadoCables.ordenDer[idxDer];
  if (cableDer && cableDer.id === colorSel) {
    estadoCables.conexiones[colorSel] = idxDer;
    estadoCables.seleccionIzq = null;
    reproducirSonido(720, 0.09, 'triangle', 0.045, 860);
    renderizarTableroCables();

    // Comprobar si los 4 cables están unidos
    if (Object.keys(estadoCables.conexiones).length === COLORES_CABLES.length) {
      completarGenerador();
    }
  } else {
    // Error de color (chispazo suave)
    estadoCables.seleccionIzq = null;
    reproducirSonido(170, 0.16, 'sawtooth', 0.04, 110);
    renderizarTableroCables();
  }
}

function completarGenerador() {
  const gen = estadoCables.generadorActivo;
  if (!gen) return;

  gen.reparado = true;
  gen.revisado = true;
  digitosDescubiertos[gen.indiceDigito] = gen.digitoAsignado;

  const esc = obtenerEscalaProfundidad(gen.y);
  crearParticulas(gen.x, gen.y - (gen.h * esc) / 2, '#95d5b2', 18);
  reproducirSonido(587, 0.1, 'triangle', 0.05);
  setTimeout(() => reproducirSonido(880, 0.18, 'triangle', 0.05), 100);

  setTimeout(() => {
    cerrarMinijuegoCables();
    actualizarHUD();
    mostrarAviso(
      `¡Generador #${gen.indiceDigito + 1} reparado! Dígito #${gen.indiceDigito + 1}: [ ${gen.digitoAsignado} ]`,
      '#ffe28a'
    );
  }, 350);
}

// --- KEYPAD DE LA PUERTA DE SALIDA ---
function abrirKeypad() {
  teclas.w = teclas.a = teclas.s = teclas.d = false;
  entradaKeypad = '';
  actualizarDisplayKeypad();
  const keypad = document.getElementById('br-keypad');
  if (keypad) keypad.style.display = 'block';
}

function cerrarKeypad() {
  const keypad = document.getElementById('br-keypad');
  if (keypad) keypad.style.display = 'none';
}

function ingresarDigito(num) {
  if (entradaKeypad.length >= 4) return;
  entradaKeypad += num;
  reproducirSonido(620, 0.05, 'sine', 0.04);
  actualizarDisplayKeypad();
}

function limpiarKeypad() {
  entradaKeypad = '';
  reproducirSonido(300, 0.06, 'sine', 0.03);
  actualizarDisplayKeypad();
}

function actualizarDisplayKeypad() {
  const disp = document.getElementById('br-keypad-display');
  if (!disp) return;
  const chars = entradaKeypad.padEnd(4, '_').split('');
  disp.textContent = chars.join(' ');
}

function verificarCodigo() {
  const esperado = codigoSecreto.join('');
  if (entradaKeypad === esperado) {
    ganarJuego();
  } else {
    reproducirSonido(180, 0.18, 'sawtooth', 0.04, 120);
    mostrarAviso('Código incorrecto', '#ff7b7b');
    limpiarKeypad();
  }
}

// --- ACTUALIZACIÓN DE HUD Y AVISOS ---
function actualizarHUD() {
  const roomEl = document.getElementById('br-room');
  const digitsEl = document.getElementById('br-digits');
  const statusEl = document.getElementById('br-status');

  if (roomEl && salas[salaActual]) {
    roomEl.textContent = salas[salaActual].nombre;
  }

  if (digitsEl) {
    digitsEl.textContent = digitosDescubiertos.map(d => (d !== null ? d : '_')).join(' ');
  }

  if (statusEl) {
    if (estadoJuego === 'victoria') {
      statusEl.textContent = '¡Escapaste!';
      statusEl.style.color = '#9be5aa';
    } else if (estadoJuego === 'derrota') {
      statusEl.textContent = 'Atrapado';
      statusEl.style.color = '#ff6b6b';
    } else if (monstruo.activo && monstruo.sala === salaActual) {
      statusEl.textContent = gato.escondidoEn ? 'Escondido (Silencio)' : '¡PELIGRO!';
      statusEl.style.color = gato.escondidoEn ? '#ffd166' : '#ff4d4d';
    } else if (gato.ondasActivas) {
      statusEl.textContent = `¡ONDAS! ${gato.contadorOndas.toFixed(1)}s`;
      statusEl.style.color = '#ff595e';
    } else if (gato.escondidoEn) {
      statusEl.textContent = 'Escondido';
      statusEl.style.color = '#a8e6cf';
    } else {
      statusEl.textContent = 'Seguro';
      statusEl.style.color = 'var(--gold)';
    }
  }
}

function mostrarAviso(texto, color = '#f3e5ab') {
  mensajeFlotante = { texto, timer: 2.8, color };
}

function crearParticulas(x, y, color, cantidad = 10) {
  for (let i = 0; i < cantidad; i++) {
    const ang = (Math.PI * 2 * i) / cantidad + Math.random() * 0.4;
    const vel = 0.7 + Math.random() * 2.0;
    particulas.push({
      x,
      y,
      vx: Math.cos(ang) * vel,
      vy: Math.sin(ang) * vel,
      vida: 1,
      color,
      radio: 2 + Math.random() * 2.2
    });
  }
}

// --- LÓGICA DEL MONSTRUO Y ONDAS ROJAS ---
function actualizarAmenaza(dt) {
  if (gato.invulnerableTimer > 0) {
    gato.invulnerableTimer -= dt;
    return;
  }

  if (!gato.ondasActivas && !monstruo.activo) {
    monstruo.proximoAtaque -= dt;
    if (monstruo.proximoAtaque <= 0) {
      gato.ondasActivas = true;
      gato.contadorOndas = DURACION_ONDAS;
      reproducirSonido(220, 0.22, 'sawtooth', 0.04, 180);
      mostrarAviso('¡Ondas rojas! Algo se acerca... ¡Escóndete en 6s!', '#ff6b6b');
      actualizarHUD();
    }
    return;
  }

  if (gato.ondasActivas) {
    const segAnterior = Math.ceil(gato.contadorOndas);
    gato.contadorOndas -= dt;
    const segActual = Math.ceil(gato.contadorOndas);

    if (segActual < segAnterior && segActual > 0) {
      reproducirSonido(480 + (6 - segActual) * 65, 0.08, 'sine', 0.035);
    }

    actualizarHUD();

    if (gato.contadorOndas <= 0) {
      gato.ondasActivas = false;
      cerrarMinijuegoCables();
      cerrarKeypad();
      iniciarEntradaMonstruo();
    }
    return;
  }

  if (monstruo.activo) {
    if (monstruo.fase === 'entrando') {
      monstruo.x += monstruo.dir * 135 * dt;
      const objetivoCentro = canvas.width * 0.5;
      if ((monstruo.dir === 1 && monstruo.x >= objetivoCentro) || (monstruo.dir === -1 && monstruo.x <= objetivoCentro)) {
        monstruo.x = objetivoCentro;
        monstruo.fase = 'buscando';
        monstruo.timerFase = 3.4;
        monstruo.miradaDir = -1;
        reproducirSonido(110, 0.25, 'sawtooth', 0.04, 85);
      }
    } else if (monstruo.fase === 'buscando') {
      monstruo.timerFase -= dt;
      monstruo.miradaDir = Math.sin(monstruo.timerFase * 4.2) >= 0 ? 1 : -1;

      if (monstruo.timerFase <= 0) {
        monstruo.fase = 'saliendo';
      }
    } else if (monstruo.fase === 'saliendo') {
      monstruo.x += monstruo.dir * 165 * dt;
      if (monstruo.x < -90 || monstruo.x > canvas.width + 90) {
        monstruo.activo = false;
        monstruo.proximoAtaque = 14 + Math.random() * 6;
        gato.invulnerableTimer = 2.0;
        mostrarAviso('La entidad se marchó a otro escenario...', '#a8e6cf');
        actualizarHUD();
      }
    }

    if (!gato.escondidoEn && monstruo.sala === salaActual) {
      const dist = Math.abs(monstruo.x - gato.x);
      if (dist < 240 || monstruo.fase === 'buscando') {
        perderJuego();
      }
    }

    actualizarHUD();
  }
}

function iniciarEntradaMonstruo() {
  monstruo.activo = true;
  monstruo.sala = salaActual;
  monstruo.y = 272;
  const entraPorIzquierda = gato.x > canvas.width / 2;
  monstruo.x = entraPorIzquierda ? -55 : canvas.width + 55;
  monstruo.dir = entraPorIzquierda ? 1 : -1;
  monstruo.fase = 'entrando';
  monstruo.timerFase = 0;
  reproducirSonido(130, 0.3, 'sawtooth', 0.045, 70);
}

// --- BUCLE PRINCIPAL ---
function buclePrincipal(ahora) {
  const dt = Math.min(0.05, (ahora - ultimoFrame) / 1000);
  ultimoFrame = ahora;
  tiempoGlobal += dt;

  if (estadoJuego === 'jugando') {
    if (!gato.escondidoEn && !hayModalAbierto()) {
      let movX = 0;
      let movY = 0;
      if (teclas.a) movX -= 1;
      if (teclas.d) movX += 1;
      if (teclas.w) movY -= 1;
      if (teclas.s) movY += 1;

      if (movX !== 0 || movY !== 0) {
        const mag = Math.hypot(movX, movY);
        const nx = movX / mag;
        const ny = movY / mag;

        if (movX !== 0) gato.dir = movX > 0 ? 1 : -1;
        gato.caminando = true;

        const esc = obtenerEscalaProfundidad(gato.y);
        gato.x = Math.max(46, Math.min(canvas.width - 46, gato.x + nx * VELOCIDAD_X * esc * dt));
        gato.y = Math.max(PISO_MIN_Y, Math.min(PISO_MAX_Y, gato.y + ny * VELOCIDAD_Y * dt));
      } else {
        gato.caminando = false;
      }
    } else {
      gato.caminando = false;
    }

    actualizarObjetoCercano();
    actualizarAmenaza(dt);
  }

  if (mensajeFlotante.timer > 0) {
    mensajeFlotante.timer -= dt;
  }

  renderizarEscena(dt);
  animFrameId = requestAnimationFrame(buclePrincipal);
}

function actualizarObjetoCercano() {
  objetoCercano = null;
  if (gato.escondidoEn || hayModalAbierto()) return;

  const sala = salas[salaActual];
  for (const obj of sala.objetos) {
    if (estaCerca(gato.x, gato.y, obj.x, obj.y, 66)) {
      const esc = obtenerEscalaProfundidad(obj.y);
      const promptY = obj.anclaY ? obj.anclaY - (obj.h * esc) / 2 - 14 : obj.y - (obj.h * esc) - 14;

      let textoPrompt = `[E] Revisar ${obj.nombre}`;
      if (obj.tipo === 'generador') {
        textoPrompt = obj.reparado
          ? `[E] ${obj.nombre} (Activo: ${obj.digitoAsignado})`
          : `[E] Reparar ${obj.nombre}`;
      } else if (obj.escondite) {
        textoPrompt = `[E] Esconderse (${obj.nombre})`;
      }

      objetoCercano = {
        x: obj.x,
        y: promptY,
        etiqueta: textoPrompt
      };
      return;
    }
  }

  for (const puerta of sala.puertas) {
    if (estaCerca(gato.x, gato.y, puerta.x, puerta.y, 70)) {
      const esc = obtenerEscalaProfundidad(puerta.y);
      objetoCercano = {
        x: puerta.x,
        y: puerta.y - 115 * esc,
        etiqueta: puerta.destino === 'SALIDA' ? '[E] Introducir Código' : `[E] ${puerta.etiqueta}`
      };
      return;
    }
  }
}

// --- RENDERIZADO DE ESCENA ---
function renderizarEscena(dt) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const sala = salas[salaActual] || {
    fondo: 'fondo1',
    tinte: null,
    decoracionExtra: [],
    puertas: [],
    objetos: []
  };

  // 1. Fondo del escenario
  const imgFondo = imagenesFondos[sala.fondo];
  if (imgFondo && imgFondo.complete && imgFondo.naturalWidth > 0) {
    ctx.drawImage(imgFondo, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = '#b59f4d';
    ctx.fillRect(0, 0, canvas.width, 225);
    ctx.fillStyle = '#735e29';
    ctx.fillRect(0, 225, canvas.width, canvas.height - 225);
  }

  if (sala.tinte) {
    ctx.fillStyle = sala.tinte;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const parpadeo = Math.sin(tiempoGlobal * 27) > 0.95 ? 0.14 : 0;
  if (parpadeo > 0) {
    ctx.fillStyle = `rgba(15, 12, 4, ${parpadeo})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // 2. Decoración liminal
  if (sala.decoracionExtra) {
    sala.decoracionExtra.forEach(dec => dibujarDecoracionLiminal(dec));
  }

  // 3. Puertas
  sala.puertas.forEach(p => dibujarPuerta(p));

  // 4. Ordenar por coordenada Y objetos, gato y monstruo
  const entidadesDibujo = [];

  sala.objetos.forEach(obj => {
    entidadesDibujo.push({
      y: obj.y,
      dibujar: () => dibujarObjeto(obj)
    });
  });

  entidadesDibujo.push({
    y: gato.escondidoEn ? gato.escondidoEn.y + 1 : gato.y,
    dibujar: () => {
      if (!gato.escondidoEn) {
        dibujarGatitoBackrooms(gato.x, gato.y, gato.dir, gato.caminando);
      } else {
        const esc = obtenerEscalaProfundidad(gato.escondidoEn.y);
        dibujarOjosEscondidos(gato.escondidoEn.x, gato.escondidoEn.y - 22 * esc, esc);
      }
    }
  });

  if (monstruo.activo && monstruo.sala === salaActual) {
    entidadesDibujo.push({
      y: monstruo.y,
      dibujar: () => dibujarMonstruoBackrooms(monstruo)
    });
  }

  entidadesDibujo.sort((a, b) => a.y - b.y);
  entidadesDibujo.forEach(ent => ent.dibujar());

  // 5. Ondas rojas sobre el gato (6 segundos)
  if (gato.ondasActivas && estadoJuego === 'jugando') {
    const refY = gato.escondidoEn ? gato.escondidoEn.y : gato.y;
    const esc = obtenerEscalaProfundidad(refY);
    const anclaX = gato.escondidoEn ? gato.escondidoEn.x : gato.x;
    const anclaY = gato.escondidoEn
      ? gato.escondidoEn.y - gato.escondidoEn.h * esc - 10
      : gato.y - (spritesGato.altoBase * esc) * 0.78;
    dibujarOndasRojas(anclaX, anclaY, gato.contadorOndas);
  }

  // 6. Viñeta oscura
  const viñeta = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    160,
    canvas.width / 2,
    canvas.height / 2,
    430
  );
  viñeta.addColorStop(0, 'rgba(0, 0, 0, 0)');
  viñeta.addColorStop(1, gato.ondasActivas || monstruo.activo ? 'rgba(35, 0, 0, 0.55)' : 'rgba(15, 12, 5, 0.42)');
  ctx.fillStyle = viñeta;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 7. Partículas, prompt y avisos
  actualizarYRenderizarParticulas(dt);

  if (objetoCercano && estadoJuego === 'jugando') {
    dibujarPromptInteraccion(objetoCercano.x, objetoCercano.y, objetoCercano.etiqueta);
  }

  if (mensajeFlotante.timer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, mensajeFlotante.timer);
    ctx.fillStyle = 'rgba(20, 15, 8, 0.84)';
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 230, 18, 460, 30, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 190, 141, 0.4)';
    ctx.stroke();

    ctx.fillStyle = mensajeFlotante.color;
    ctx.font = 'bold 13px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mensajeFlotante.texto, canvas.width / 2, 38);
    ctx.restore();
  }

  // Pantalla de inicio
  if (estadoJuego === 'espera') {
    ctx.fillStyle = 'rgba(18, 14, 7, 0.76)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#f3e5ab';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Pulsa "Jugar" para entrar a los Backrooms', canvas.width / 2, canvas.height / 2 - 12);

    ctx.fillStyle = '#cbb8a6';
    ctx.font = '13px Trebuchet MS, sans-serif';
    ctx.fillText('9 salas · Repara los 4 generadores · Escóndete al ver ondas rojas', canvas.width / 2, canvas.height / 2 + 16);
  }
}

// --- DIBUJO DE ELEMENTOS LIMINALES Y OBJETOS ---
function dibujarDecoracionLiminal(dec) {
  ctx.save();
  if (dec.tipo === 'silla_techo') {
    ctx.translate(dec.x, dec.y + 38);
    ctx.scale(0.9, -0.9);
    dibujarSiluetaSilla(0, 0, '#4d3720');
  } else if (dec.tipo === 'silla_fondo') {
    const esc = obtenerEscalaProfundidad(dec.y || 248);
    ctx.translate(dec.x, dec.y || 248);
    ctx.scale(esc, esc);
    ctx.globalAlpha = 0.85;
    dibujarSiluetaSilla(0, -52, '#573f26');
  } else if (dec.tipo === 'mesa_techo') {
    ctx.translate(dec.x, dec.y + 42);
    ctx.scale(0.9, -0.9);
    ctx.fillStyle = '#4a351e';
    ctx.fillRect(-38, 0, 76, 9);
    ctx.fillRect(-32, 9, 7, 35);
    ctx.fillRect(25, 9, 7, 35);
  } else if (dec.tipo === 'lampara_techo') {
    ctx.translate(dec.x, dec.y + 62);
    ctx.scale(0.9, -0.9);
    ctx.fillStyle = '#3d2d1a';
    ctx.fillRect(-12, 62, 24, 6);
    ctx.fillRect(-2, 16, 4, 46);
    ctx.fillStyle = '#e8d79c';
    ctx.beginPath();
    ctx.moveTo(-14, 18);
    ctx.lineTo(14, 18);
    ctx.lineTo(9, 0);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();
  } else if (dec.tipo === 'maniqui_techo') {
    ctx.translate(dec.x, dec.y + 76);
    ctx.scale(0.85, -0.85);
    dibujarSiluetaManiqui(0, 84, false);
  } else if (dec.tipo === 'puerta_pared') {
    ctx.fillStyle = '#3d2f18';
    ctx.fillRect(dec.x - 20, dec.y, 40, 78);
    ctx.fillStyle = '#574222';
    ctx.fillRect(dec.x - 16, dec.y + 4, 32, 74);
    ctx.fillStyle = '#cbb8a6';
    ctx.beginPath();
    ctx.arc(dec.x + 10, dec.y + 42, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (dec.tipo === 'cuadro_pared') {
    ctx.fillStyle = '#3d2f18';
    ctx.fillRect(dec.x - 26, dec.y - 18, 52, 36);
    ctx.fillStyle = '#634f2c';
    ctx.fillRect(dec.x - 22, dec.y - 14, 44, 28);
  } else if (dec.tipo === 'reloj_sin_agujas') {
    ctx.fillStyle = '#ece6d5';
    ctx.beginPath();
    ctx.arc(dec.x, dec.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b2e1e';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (dec.tipo === 'espejo_roto') {
    ctx.fillStyle = '#2b3336';
    ctx.fillRect(dec.x - 20, dec.y - 30, 40, 60);
    ctx.strokeStyle = '#5c4628';
    ctx.lineWidth = 3;
    ctx.strokeRect(dec.x - 20, dec.y - 30, 40, 60);
    ctx.strokeStyle = 'rgba(220, 235, 240, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(dec.x - 9, dec.y - 18);
    ctx.lineTo(dec.x + 4, dec.y + 2);
    ctx.lineTo(dec.x - 5, dec.y + 22);
    ctx.moveTo(dec.x + 4, dec.y + 2);
    ctx.lineTo(dec.x + 14, dec.y - 7);
    ctx.stroke();
  } else if (dec.tipo === 'torre_cajas') {
    const baseY = dec.y || 248;
    for (let cy = baseY - 34; cy > -20; cy -= 34) {
      ctx.fillStyle = '#7d613d';
      ctx.fillRect(dec.x - 20, cy, 40, 34);
      ctx.strokeStyle = '#473620';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(dec.x - 20, cy, 40, 34);
    }
  }
  ctx.restore();
}

function dibujarSiluetaSilla(x, topY, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 14, topY, 5, 32);
  ctx.fillRect(x - 14, topY + 4, 24, 5);
  ctx.fillRect(x - 14, topY + 14, 24, 5);
  ctx.fillRect(x - 14, topY + 28, 28, 5);
  ctx.fillRect(x - 14, topY + 33, 5, 19);
  ctx.fillRect(x + 9, topY + 33, 5, 19);
}

function dibujarSiluetaManiqui(x, baseY, inclinado = false) {
  ctx.save();
  ctx.translate(x, baseY);
  if (inclinado) ctx.rotate(0.14);

  ctx.fillStyle = '#3b332b';
  ctx.fillRect(-16, -6, 32, 6);

  ctx.fillStyle = '#6e685f';
  ctx.fillRect(-2, -36, 4, 30);

  ctx.fillStyle = '#d9cbb8';
  ctx.beginPath();
  ctx.ellipse(0, -54, 11, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#c4b49f';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-11, -68);
  ctx.lineTo(-18, -42);
  ctx.moveTo(11, -68);
  ctx.lineTo(17, -45);
  ctx.stroke();

  ctx.fillStyle = '#d9cbb8';
  ctx.fillRect(-3, -78, 6, 6);
  ctx.beginPath();
  ctx.ellipse(0, -86, 8, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function dibujarPuerta(p) {
  const esc = obtenerEscalaProfundidad(p.y);
  const esSalida = p.destino === 'SALIDA';
  const w = 48 * esc;
  const h = 104 * esc;
  const x = p.x - w / 2;
  const y = p.y - h;

  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.fillRect(x - 2, p.y - 2, w + 4, 5);

  ctx.fillStyle = esSalida ? '#3b1d1d' : '#3d2f18';
  ctx.fillRect(x - 3, y - 3, w + 6, h + 3);

  ctx.fillStyle = esSalida ? '#592828' : '#5c4624';
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = esSalida ? '#ff6b6b' : '#e2be8d';
  ctx.beginPath();
  ctx.arc(p.x + 14 * esc, y + h / 2, 3 * esc, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = esSalida ? '#9e2a2b' : 'rgba(24, 18, 9, 0.84)';
  ctx.fillRect(p.x - 30, y - 22, 60, 16);
  ctx.fillStyle = esSalida ? '#ffe3e3' : '#e2be8d';
  ctx.font = 'bold 9.5px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.etiqueta, p.x, y - 11);
  ctx.restore();
}

function dibujarObjeto(obj) {
  const esc = obtenerEscalaProfundidad(obj.y);
  const w = obj.w * esc;
  const h = obj.h * esc;
  const x = obj.x - w / 2;
  const y = obj.anclaY ? obj.anclaY - h / 2 : obj.y - h;

  ctx.save();
  if (!obj.anclaY) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(obj.x, obj.y, w * 0.55, 4 * esc, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (obj.tipo === 'generador') {
    // Carcasa industrial del generador
    ctx.fillStyle = '#33393b';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#1b1f20';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);

    // Bobinas superiores
    ctx.fillStyle = '#5c6669';
    ctx.fillRect(x + 6 * esc, y - 6 * esc, 10 * esc, 6 * esc);
    ctx.fillRect(x + w - 16 * esc, y - 6 * esc, 10 * esc, 6 * esc);

    // Rejilla frontal
    ctx.fillStyle = '#1e2224';
    ctx.fillRect(x + 7 * esc, y + 24 * esc, w - 14 * esc, h - 30 * esc);

    // Luz de estado (roja parpadeante si falta reparar, verde fija si ya funciona)
    const pulso = 0.55 + Math.sin(tiempoGlobal * 7) * 0.45;
    ctx.fillStyle = obj.reparado ? '#52b788' : `rgba(255, 77, 77, ${pulso})`;
    ctx.shadowColor = obj.reparado ? '#52b788' : '#ff4d4d';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(obj.x, y + 12 * esc, 4.5 * esc, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Etiqueta del número de generador
    ctx.fillStyle = '#e2be8d';
    ctx.font = `bold ${Math.max(8, Math.round(9 * esc))}px Courier New, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(`G-${obj.indiceDigito + 1}`, obj.x, y + 38 * esc);
  } else if (obj.tipo === 'taquilla') {
    ctx.fillStyle = '#4e5452';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#2c302e';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#232625';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(x + 8 * esc, y + (12 + i * 7) * esc, w - 16 * esc, 2.5 * esc);
    }
    ctx.fillStyle = '#cbb8a6';
    ctx.fillRect(x + w - 10 * esc, y + h / 2 - 5 * esc, 3.5 * esc, 10 * esc);
  } else if (obj.tipo === 'mesa') {
    ctx.fillStyle = '#5c4328';
    ctx.fillRect(x, y, w, 9 * esc);
    ctx.fillRect(x + 5 * esc, y + 9 * esc, 7 * esc, h - 9 * esc);
    ctx.fillRect(x + w - 12 * esc, y + 9 * esc, 7 * esc, h - 9 * esc);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.fillRect(x + 12 * esc, y + 9 * esc, w - 24 * esc, h - 9 * esc);
  } else if (obj.tipo === 'caja') {
    ctx.fillStyle = '#8c6d46';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#4d3a22';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
  } else if (obj.tipo === 'silla_interactiva') {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.scale(esc, esc);
    dibujarSiluetaSilla(0, -obj.h, '#6b4d2e');
    ctx.restore();
  } else if (obj.tipo === 'maniqui' || obj.tipo === 'maniqui_inclinado') {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.scale(esc, esc);
    dibujarSiluetaManiqui(0, 0, obj.tipo === 'maniqui_inclinado');
    ctx.restore();
  } else if (obj.tipo === 'cuadro_ojo') {
    ctx.save();
    ctx.translate(obj.x, obj.anclaY);
    ctx.rotate(-0.07);
    ctx.fillStyle = '#2b2116';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = '#5c4328';
    ctx.lineWidth = 3;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    const miradaX = Math.max(-5, Math.min(5, (gato.x - obj.x) * 0.03));
    ctx.fillStyle = '#ede4d3';
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c140d';
    ctx.beginPath();
    ctx.arc(miradaX, 0, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (obj.tipo === 'monitor') {
    ctx.fillStyle = '#4a3b2c';
    ctx.fillRect(x + 4 * esc, y + 24 * esc, w - 8 * esc, 24 * esc);
    ctx.fillStyle = '#b8b2a2';
    ctx.fillRect(x + 8 * esc, y, w - 16 * esc, 24 * esc);
    ctx.fillStyle = '#263832';
    ctx.fillRect(x + 12 * esc, y + 4 * esc, w - 24 * esc, 15 * esc);
  }

  // Indicador luminoso sobre generadores sin reparar
  if (obj.tipo === 'generador' && !obj.reparado && estadoJuego === 'jugando') {
    const brillo = 0.55 + Math.sin(tiempoGlobal * 6) * 0.4;
    ctx.fillStyle = `rgba(255, 110, 110, ${brillo})`;
    ctx.beginPath();
    ctx.arc(obj.x, y - 14, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- RENDERIZADO DEL GATITO CON ESCALA POR PROFUNDIDAD ---
function dibujarGatitoBackrooms(x, y, dir, caminando) {
  ctx.save();
  const esc = obtenerEscalaProfundidad(y);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x, y - 1, 16 * esc, 4.2 * esc, 0, 0, Math.PI * 2);
  ctx.fill();

  const usarWalk = caminando && spritesGato.walk.length > 0;
  const listaFrames = usarWalk ? spritesGato.walk : spritesGato.idle;
  const fps = usarWalk ? spritesGato.fpsWalk : spritesGato.fpsIdle;

  const indiceFrame = listaFrames.length > 0
    ? Math.floor(tiempoGlobal * fps) % listaFrames.length
    : 0;
  const frameActual = listaFrames[indiceFrame];

  if (frameActual && frameActual.complete && frameActual.naturalWidth > 0) {
    const altoDibujo = spritesGato.altoBase * esc;
    const escalaImg = altoDibujo / frameActual.naturalHeight;
    const anchoDibujo = frameActual.naturalWidth * escalaImg;
    const margenAbajoPx = altoDibujo * (frameActual.margenInferiorPct ?? 0.19);

    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      frameActual,
      -anchoDibujo / 2,
      -altoDibujo + margenAbajoPx,
      anchoDibujo,
      altoDibujo
    );
    ctx.restore();
    return;
  }

  const rebote = caminando ? Math.abs(Math.sin(tiempoGlobal * 14)) * 3 : Math.sin(tiempoGlobal * 3) * 1;
  ctx.translate(x, y - (22 + rebote) * esc);
  ctx.scale(dir * esc, esc);

  ctx.fillStyle = '#e2be8d';
  ctx.beginPath();
  ctx.ellipse(-2, 8, 14, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(6, -5, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, -14); ctx.lineTo(-1, -26); ctx.lineTo(5, -17); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(8, -17); ctx.lineTo(14, -26); ctx.lineTo(17, -14); ctx.fill();

  ctx.fillStyle = '#1c120c';
  ctx.beginPath();
  ctx.arc(3, -6, 2.2, 0, Math.PI * 2);
  ctx.arc(13, -6, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function dibujarOjosEscondidos(x, y, esc = 1) {
  ctx.save();
  ctx.fillStyle = '#ffe28a';
  ctx.beginPath();
  ctx.arc(x - 4.5 * esc, y, 2.2 * esc, 0, Math.PI * 2);
  ctx.arc(x + 4.5 * esc, y, 2.2 * esc, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function dibujarOndasRojas(x, y, segundosRestantes) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const fase = (tiempoGlobal * 2.4 + i * 0.33) % 1;
    const radio = 10 + fase * 24;
    const alpha = (1 - fase) * 0.85;

    ctx.strokeStyle = `rgba(255, 55, 55, ${alpha})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(x, y, radio, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  ctx.fillStyle = '#ff4d4d';
  ctx.font = 'bold 14px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.max(0, segundosRestantes).toFixed(1)}s`, x, y - 22);
  ctx.restore();
}

function dibujarMonstruoBackrooms(m) {
  ctx.save();
  const esc = obtenerEscalaProfundidad(m.y);
  const balanceo = Math.sin(tiempoGlobal * 8) * 3;
  ctx.translate(m.x, m.y + balanceo);

  const orientacion = m.fase === 'buscando' ? m.miradaDir : m.dir;
  ctx.scale(orientacion * esc, esc);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, -balanceo, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#14110f';
  ctx.fillStyle = '#14110f';
  ctx.lineCap = 'round';

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-6, -65);
  ctx.lineTo(-14, -32);
  ctx.lineTo(-10, 0);
  ctx.moveTo(6, -65);
  ctx.lineTo(14, -32);
  ctx.lineTo(10, 0);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, -95, 13, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-11, -118);
  ctx.quadraticCurveTo(-24, -75, -18, -36);
  ctx.moveTo(11, -118);
  ctx.quadraticCurveTo(26, -75, 20, -36);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(4, -138, 12, 15, 0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ff3b3b';
  ctx.shadowColor = '#ff3b3b';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(9, -139, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function dibujarPromptInteraccion(x, y, texto) {
  ctx.save();
  ctx.font = 'bold 11px Trebuchet MS, sans-serif';
  const ancho = ctx.measureText(texto).width + 18;
  ctx.fillStyle = 'rgba(20, 15, 8, 0.85)';
  ctx.beginPath();
  ctx.roundRect(x - ancho / 2, y - 16, ancho, 20, 6);
  ctx.fill();

  ctx.strokeStyle = 'rgba(226, 190, 141, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#f3e5ab';
  ctx.textAlign = 'center';
  ctx.fillText(texto, x, y - 2);
  ctx.restore();
}

function actualizarYRenderizarParticulas(dt) {
  for (let i = particulas.length - 1; i >= 0; i--) {
    const p = particulas[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vida -= dt * 2.1;
    if (p.vida <= 0) {
      particulas.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = p.vida;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radio, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

construirEscenarios();
renderizarEscena(0);