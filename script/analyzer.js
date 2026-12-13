// BPM / Key Analyzer: all processing happens locally in the browser

// Self-contained on purpose: its source is also used to build the Web Worker
function analyzeSignal(x, rate) {
    function spectrum(start, size) {
        const re = new Float32Array(size), im = new Float32Array(size);
        for (let i = 0, j = 0; i < size; i++) {
            re[j] = x[start + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / size));
            let bit = size >> 1;
            for (; j & bit; bit >>= 1) j ^= bit;
            j |= bit;
        }
        for (let len = 2; len <= size; len <<= 1) {
            for (let k = 0; k < len / 2; k++) {
                const wr = Math.cos(-2 * Math.PI * k / len), wi = Math.sin(-2 * Math.PI * k / len);
                for (let a = k; a < size; a += len) {
                    const b = a + len / 2;
                    const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - tr; im[b] = im[a] - ti;
                    re[a] += tr; im[a] += ti;
                }
            }
        }
        const mag = new Float32Array(size / 2);
        for (let i = 0; i < size / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
        return mag;
    }

    // Tempo: autocorrelation of the onset strength (spectral flux)
    const hop = 128, fps = rate / hop, flux = [];
    let prev = new Float32Array(512);
    for (let s = 0; s + 1024 <= x.length; s += hop) {
        const mag = spectrum(s, 1024).map(v => Math.log1p(10 * v));
        // bins below about 200 Hz are skipped so that sliding 808s do not blur the beat
        flux.push(mag.reduce((sum, v, i) => sum + (i < 19 ? 0 : Math.max(0, v - prev[i])), 0));
        prev = mag;
    }
    const env = flux.map((v, i) => {
        const near = flux.slice(Math.max(0, i - 20), i + 21);
        return Math.max(0, v - near.reduce((a, b) => a + b, 0) / near.length);
    });
    const ac = [];
    for (let lag = 0; lag < Math.min(800, env.length >> 1); lag++) {
        let sum = 0;
        for (let i = lag; i < env.length; i++) sum += env[i] * env[i - lag];
        ac.push(sum / (env.length - lag));
    }
    const at = l => Math.max(ac[l - 1] || 0, ac[l] || 0, ac[l + 1] || 0);
    let best = 0, bestScore = 0;
    for (let lag = Math.floor(fps * 60 / 200); lag <= Math.ceil(fps * 60 / 60); lag++) {
        if (!(ac[lag] >= ac[lag - 1] && ac[lag] >= ac[lag + 1])) continue;
        const octaves = Math.log2(60 * fps / lag / 120);
        const score = (2 * ac[lag] + 0.5 * at(2 * lag) + 0.25 * at(4 * lag)) * Math.exp(-0.5 * (octaves / 0.9) ** 2);
        if (score > bestScore) { bestScore = score; best = lag; }
    }
    if (!best) return null;

    // A pick at 1.5 beats is a common error: prefer the shorter lag if it repeats just as strongly
    const short = Math.round(best * 2 / 3);
    for (let l = short - 2; l <= short + 2; l++) {
        if (l >= fps * 60 / 200 && ac[l] >= ac[l - 1] && ac[l] >= ac[l + 1] && ac[l] > 0.95 * ac[best]) {
            best = l;
            break;
        }
    }

    // Check related tempos (2/3, 3/4, 4/3, 3/2) by how well they repeat over one and two bars
    const barScore = l => [4, 8].reduce((sum, m) => {
        const p = Math.round(l * m), r = Math.ceil(m / 2);
        return sum + Math.max(0, ...ac.slice(p - r, p + r + 1));
    }, 0);
    const related = [2 / 3, 3 / 4, 4 / 3, 3 / 2]
        .map(k => best * k)
        .filter(l => l >= fps * 60 / 200 && l <= fps * 60 / 60)
        .map(l => {
            let p = Math.round(l);
            for (let i = p - 2, c = p; i <= c + 2; i++) if (ac[i] > ac[p]) p = i;
            return { lag: p, score: barScore(p) };
        })
        .sort((a, b) => b.score - a.score)[0];
    let rival = 0;
    if (related) {
        const current = barScore(best), strong = ac[related.lag] > 0.5 * ac[best];
        if (strong && related.score > 1.08 * current) {
            rival = best;
            best = related.lag;
        } else if (related.score > 0.85 * current) {
            rival = related.lag;
        }
    }

    // Refine using longer lags (2, 4 and 8 beats)
    let period = best;
    for (const m of [1, 2, 4, 8]) {
        let p = Math.round(period * m);
        if (p + 3 >= ac.length) break;
        for (let l = p - 2, c = p; l <= c + 2; l++) if (ac[l] > ac[p]) p = l;
        const d = ac[p - 1] - 2 * ac[p] + ac[p + 1];
        period = (p + (d ? 0.5 * (ac[p - 1] - ac[p + 1]) / d : 0)) / m;
    }
    let bpm = 60 * fps / period;
    bpm = Math.abs(bpm - Math.round(bpm)) < 0.25 ? Math.round(bpm) : Math.round(bpm * 10) / 10;

    // Key: chroma from spectral peaks, matched against Krumhansl-Kessler profiles
    const peaks = [], bass = new Array(12).fill(0);
    let tx = 0, ty = 0;
    for (let s = 0; s + 8192 <= x.length; s += 4096) {
        const mag = spectrum(s, 8192), found = [];
        const max = mag.reduce((m, v) => Math.max(m, v), 0);
        for (let i = 22; i < 1486; i++) { // about 30 Hz to 2 kHz
            if (mag[i] < Math.max(2, max * 0.02) || mag[i] <= mag[i - 1] || mag[i] < mag[i + 1]) continue;
            const shift = 0.5 * (mag[i - 1] - mag[i + 1]) / (mag[i - 1] - 2 * mag[i] + mag[i + 1]);
            found.push({ f: (i + shift) * rate / 8192, mag: mag[i] });
        }
        // the lowest strong peak is usually the 808 fundamental
        const low = found.find(p => p.f < 130 && p.mag > max * 0.3);
        found.forEach(p => {
            // distortion adds overtones: turn down peaks that are multiples of a strong lower one
            const overtone = found.some(q => {
                const h = Math.round(p.f / q.f);
                return h >= 2 && h <= 9 && q.mag > p.mag * 0.5 && Math.abs(p.f / q.f / h - 1) < 0.015;
            });
            const midi = 69 + 12 * Math.log2(p.f / 440);
            const weight = Math.sqrt(p.mag) * (overtone ? 0.2 : 1);
            if (p.f >= 80) peaks.push([midi, weight]); // deeper peaks only count as bass
            if (p === low) bass[((Math.round(midi) % 12) + 12) % 12] += weight;
            tx += weight * Math.cos(2 * Math.PI * midi);
            ty += weight * Math.sin(2 * Math.PI * midi);
        }); 
    }
    const tuning = Math.atan2(ty, tx) / (2 * Math.PI);
    const chroma = new Array(12).fill(0);
    peaks.forEach(([midi, w]) => chroma[((Math.round(midi - tuning) % 12) + 12) % 12] += w);

    const profiles = {
        Major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
        Minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
    };
    const bassTotal = bass.reduce((a, b) => a + b, 0) || 1;
    const center = a => { const mean = a.reduce((s, v) => s + v, 0) / a.length; return a.map(v => v - mean); };
    const c = center(chroma), keys = [];
    for (const [mode, profile] of Object.entries(profiles)) {
        const p = center(profile);
        for (let root = 0; root < 12; root++) {
            const dot = c.reduce((s, v, i) => s + v * p[(i - root + 12) % 12], 0);
            const norm = Math.hypot(...c) * Math.hypot(...p);
            // a frequent bass note is a hint for the tonic
            keys.push({ root, mode, score: (norm ? dot / norm : 0) + 0.25 * bass[root] / bassTotal });
        }
    }
    keys.sort((a, b) => b.score - a.score);

    return { bpm, bpmAlt: rival ? Math.round(60 * fps / rival) : 0, bpmStrength: ac[best] / ac[0], keys: keys.slice(0, 3) };
}

const analyzerModule = {
    worker: null,
    bpm: 0,

    init() {
        const zone = document.getElementById('drop-zone');
        const input = document.getElementById('audio-file');
        input.addEventListener('change', () => this.load(input.files[0]));
        zone.addEventListener('dragover', e => e.preventDefault());
        zone.addEventListener('drop', e => {
            e.preventDefault();
            this.load(e.dataTransfer.files[0]);
        });
        document.getElementById('bpm-half').addEventListener('click', () => this.setBpm(this.bpm / 2));
        document.getElementById('bpm-double').addEventListener('click', () => this.setBpm(this.bpm * 2));
        document.getElementById('bpm-use').addEventListener('click', () => {
            localStorage.setItem('musixbooth_bpm', Math.round(this.bpm));
            router.navigate('calculator');
        });
    },

    cleanup() {
        if (this.worker) this.worker.terminate();
        this.worker = null;
        this.job = null;
    },

    status(text) {
        document.getElementById('analyzer-status').textContent = text;
    },

    setBpm(bpm) {
        this.bpm = bpm;
        document.getElementById('result-bpm').textContent = Math.round(bpm * 10) / 10;
    },

    async load(file) {
        if (!file) return;
        this.cleanup();
        const job = this.job = {};
        document.getElementById('analyzer-results').classList.add('hidden');
        this.status(`Analyzing ${file.name}…`);
        try {
            const decoder = new AudioContext();
            const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
            decoder.close();

            // up to 2 minutes from the middle of the track, mono, 11025 Hz
            const length = Math.min(buffer.duration, 120);
            const offline = new OfflineAudioContext(1, Math.ceil(length * 11025), 11025);
            const source = offline.createBufferSource();
            source.buffer = buffer;
            source.connect(offline.destination);
            source.start(0, (buffer.duration - length) / 2);
            const samples = (await offline.startRendering()).getChannelData(0);
            if (this.job !== job) return;

            const code = `${analyzeSignal}; onmessage = e => postMessage(analyzeSignal(e.data, 11025));`;
            const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
            this.worker = new Worker(url);
            URL.revokeObjectURL(url);
            this.worker.onmessage = e => this.show(e.data, file.name);
            this.worker.onerror = () => this.status('Analysis failed.');
            this.worker.postMessage(samples);
        } catch (error) {
            if (this.job === job) this.status('This file could not be read. Try an MP3 or WAV file.');
        }
    },

    show(result, name) {
        if (!result) return this.status('No clear rhythm found in this file.');
        const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const label = k => `${names[k.root]} ${k.mode}`;
        const [first, second, third] = result.keys;
        const level = (v, high, mid) => v > high ? 'High' : v > mid ? 'Medium' : 'Low';

        this.setBpm(result.bpm);
        document.getElementById('bpm-confidence').textContent = result.bpmAlt
            ? `Confidence: Medium. Also possible: ${result.bpmAlt} BPM`
            : `Confidence: ${level(result.bpmStrength, 0.4, 0.2)}`;
        document.getElementById('result-key').textContent = label(first);
        document.getElementById('key-confidence').textContent =
            `Confidence: ${first.score < 0.5 ? 'Low' : level(first.score - second.score, 0.12, 0.05)}`;
        document.getElementById('key-alternatives').textContent = `Also possible: ${label(second)}, ${label(third)}`;
        document.getElementById('analyzer-results').classList.remove('hidden');
        this.status(name);
    }
};

function loadAnalyzerModule() {
    const button = 'px-4 py-2 bg-[#2a2a35] rounded hover:bg-[#3a3a45] text-sm font-medium';
    document.getElementById('app-content').innerHTML = `
        <div class="max-w-3xl mx-auto">
            <h2 class="text-4xl font-bold mb-4">BPM / Key Analyzer</h2>
            <p class="text-sm text-gray-400 mb-6">🔒 Your file is processed locally in your browser and is never uploaded to any server.</p>
            <label id="drop-zone" class="card block p-10 rounded-lg text-center cursor-pointer border-dashed">
                <span class="font-semibold">Drop an audio file here or click to browse</span>
                <input type="file" id="audio-file" accept="audio/*" class="hidden">
            </label>
            <p id="analyzer-status" class="text-sm text-gray-400 my-4 text-center"></p>
            <div id="analyzer-results" class="hidden">
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div class="card p-6 rounded-lg text-center">
                        <div class="text-sm text-gray-400">BPM</div>
                        <div id="result-bpm" class="text-5xl font-bold accent my-2"></div>
                        <div id="bpm-confidence" class="text-xs text-gray-500 mb-4"></div>
                        <div class="flex gap-2 justify-center">
                            <button id="bpm-half" class="${button}">÷2</button>
                            <button id="bpm-double" class="${button}">×2</button>
                            <button id="bpm-use" class="${button}">Use in calculator</button>
                        </div>
                    </div>
                    <div class="card p-6 rounded-lg text-center">
                        <div class="text-sm text-gray-400">Key</div>
                        <div id="result-key" class="text-5xl font-bold accent my-2"></div>
                        <div id="key-confidence" class="text-xs text-gray-500 mb-4"></div>
                        <div id="key-alternatives" class="text-sm text-gray-400"></div>
                    </div>
                </div>
                <p class="text-xs text-gray-600 text-center mt-4">Results are estimates. Verify them by ear before relying on them.</p>
            </div>
        </div>
    `;
    analyzerModule.init();
}
