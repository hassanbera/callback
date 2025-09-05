// ==============================
// 🔧 Yardımcı kısayollar
// ==============================
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

// Basit log fonksiyonu: üstten eklenecek şekilde mesaj yazdırır
function log(msg) {
  const p = document.createElement('p');
  p.textContent = msg;
  $('#log').prepend(p);
}

// ==============================
// 🎯 Oyun Tahtasını Oluştur (3x3)
// ==============================
const board = $('#board');
const cells = Array.from({ length: 9 }).map(() => {
  // Hücre
  const cell = document.createElement('div');
  cell.className = 'cell';

  // Köstebek container
  const mole = document.createElement('div');
  mole.className = 'mole';

  // Tıklanabilir buton (hedef)
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = 'VUR!';

  mole.appendChild(b);
  cell.appendChild(mole);
  board.appendChild(cell);

  return { cell, mole, button: b };
});

// ==============================
// 🧠 Oyun Motoru (Callback Tabanlı)
// ==============================
// - onSpawn: yeni hedef göründüğünde
// - onHit: oyuncu doğru hedefe tıkladığında
// - onMiss: süresi dolup hedef kaybolduğunda
// - onEnd: oyun bittiğinde
function createGame({ rounds = 20, difficulty = 'med', onSpawn, onHit, onMiss, onEnd }) {
  let current = -1;        // aktif hücre indeksi (yoksa -1)
  let left = rounds;       // kalan tur
  let score = 0;           // skor
  let misses = 0;          // kaçırılan
  let activeTimer = null;  // sıradaki spawn için bekleme
  let despawnTimer = null; // hedef sahnede kalma süresi
  let startMs = 0;         // tepki süresi ölçümü için başlangıç

  // Zorluklara göre min-max bekleme aralıkları (ms)
  const speeds = { 
    easy: [600, 1200], 
    med: [450, 900], 
    hard: [300, 700] 
  };

  // --------------------------------
  // 👆 Event Callback: Tıklama İşleyici
  // --------------------------------
  // handleHit(idx) -> tıklandığında çalışacak fonksiyon döner (closure)
  const handleHit = (idx) => () => {
    // Yanlış hücreye tıklandıysa sayma
    if (idx !== current) return;

    // Süreyi durdur ve hedefi kaldır
    clearTimeout(despawnTimer);
    cells[idx].mole.classList.remove('active');
    current = -1;

    // Tepki süresi = şimdi - spawn zamanı
    const delta = performance.now() - startMs;

    // Skoru artır ve dışarı bildir
    score++;
    onHit && onHit({ score, delta });

    // Bir sonraki turu planla
    scheduleNext();
  };

  // --------------------------------
  // ⏱️ Timer Callback: Sıradaki turu planla
  // --------------------------------
  function scheduleNext() {
    // Turlar bitti ise oyunu bitir
    if (left-- <= 0) return end();

    const [min, max] = speeds[difficulty] || speeds.med;
    const waitMs = Math.floor(min + Math.random() * (max - min));

    // Belirli bir süre sonra spawn çalışsın
    activeTimer = setTimeout(spawn, waitMs); // <-- timer callback
  }

  // --------------------------------
  // 📍 Spawn: Yeni hedefi göster
  // --------------------------------
  function spawn() {
    // Önceki hedef varsa kaldır
    if (current !== -1) cells[current].mole.classList.remove('active');

    // Rastgele bir hücre seç
    current = Math.floor(Math.random() * cells.length);
    const m = cells[current].mole;

    // Görünür yap ve zamanı kaydet
    m.classList.add('active');
    startMs = performance.now();

    // Dışarı bildir (callback)
    onSpawn && onSpawn({ index: current });

    // Belirli bir süre içinde tıklanmazsa kaçırılmış say
    despawnTimer = setTimeout(() => {        // <-- başka bir timer callback
      if (current !== -1) {
        m.classList.remove('active');
        current = -1;
        misses++;
        onMiss && onMiss({ misses });
        scheduleNext();
      }
    }, Math.max(350, speeds[difficulty][0] * 1.2));
  }

  // --------------------------------
  // 🏁 Oyun Bitişi
  // --------------------------------
  function end() {
    clearTimeout(activeTimer);
    clearTimeout(despawnTimer);

    // Tüm butonlardaki event listener'ları hızlıca resetle
    cells.forEach(({ button }) => button.replaceWith(button.cloneNode(true)));

    // Bitişi dışarı bildir
    onEnd && onEnd({ score, misses });
  }

  // --------------------------------
  // 🎯 Butonlara event callback bağla
  // --------------------------------
  cells.forEach(({ button }, idx) => {
    button.addEventListener('click', handleHit(idx)); // <-- event callback
  });

  // Dışarıya basit bir kontrol arayüzü ver
  return {
    start() { scheduleNext(); },
    stop() { end(); },
  };
}

// ==============================
// 🔗 UI Bağlantıları ve Oyun Akışı
// ==============================
const scoreEl = $('#score');
const roundEl = $('#round');
const missEl  = $('#miss');
const lastEl  = $('#last');

let controller = null;

// Butonları bağla ve oyunu başlat/durdur
function bindUI() {
  $('#start').addEventListener('click', () => {
    // UI durumlarını hazırla
    $('#start').disabled = true; 
    $('#stop').disabled  = false; 
    $('#log').innerHTML  = '';

    // Seçimleri oku
    const rounds = +$('#rounds').value;
    const difficulty = $('#difficulty').value;

    // Göstergeleri sıfırla
    scoreEl.textContent = '0'; 
    roundEl.textContent = '0'; 
    missEl.textContent  = '0'; 
    lastEl.textContent  = '-';

    // Oyun motorunu oluştur (callback'leri ver)
    controller = createGame({
      rounds,
      difficulty,
      onSpawn({ index }) { 
        // Yeni hedef çıktığında tur sayısını artır
        roundEl.textContent = String(+roundEl.textContent + 1);
        log(`Yeni hedef (#${index + 1}) çıktı.`);
      },
      onHit({ score, delta }) { 
        // Vuruşta skor ve tepki süresini güncelle
        scoreEl.textContent = String(score); 
        lastEl.textContent = String(Math.round(delta)); 
        log(`İsabet! Tepki: ${Math.round(delta)}ms`);
      },
      onMiss({ misses }) { 
        // Kaçırınca sayaç artar
        missEl.textContent = String(misses); 
        log('Kaçırdın :('); 
      },
      onEnd({ score, misses }) { 
        // Oyun bittiğinde sonuçları yaz ve butonları eski haline getir
        log(`Oyun bitti → Skor: ${score}, Kaçan: ${misses}`); 
        $('#start').disabled = false; 
        $('#stop').disabled  = true; 
      },
    });

    // Oyunu başlat
    controller.start();
  });

  $('#stop').addEventListener('click', () => {
    // Güvenli durdurma
    controller?.stop();
    $('#start').disabled = false; 
    $('#stop').disabled  = true;
  });
}

// Uygulamayı başlat
bindUI();
