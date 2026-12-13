// Delay/Reverb Calculator Module - v0.0.5-v0.0.7

const calculatorModule = {
    bpm: 120,
    currentMode: 'notes',
    currentPreset: 'hall',
    
    divisions: [
        { name: '1/1', value: 1 },
        { name: '1/2', value: 2 },
        { name: '1/4', value: 4 },
        { name: '1/8', value: 8 },
        { name: '1/16', value: 16 },
        { name: '1/32', value: 32 },
        { name: '1/64', value: 64 },
        { name: '1/128', value: 128 }
    ],
    
    reverbPresets: {
        hall: {
            name: 'Large Hall',
            predelayBeats: 1/8,
            decayBeats: 2,
            color: '#00b7ff'
        },
        room: {
            name: 'Medium Room',
            predelayBeats: 1/16,
            decayBeats: 1,
            color: '#00ff88'
        },
        small: {
            name: 'Small Room',
            predelayBeats: 1/32,
            decayBeats: 0.5,
            color: '#ffaa00'
        },
        tight: {
            name: 'Tight Ambience',
            predelayBeats: 1/64,
            decayBeats: 0.25,
            color: '#ff5555'
        }
    },
    
    init() {
        // Load BPM from localStorage if available
        const savedBPM = localStorage.getItem('musixbooth_bpm');
        if (savedBPM) {
            this.bpm = parseInt(savedBPM);
        }
        
        this.setupEventListeners();
        this.calculate();
        
        this.currentMode = 'notes';
        this.applyReverbPreset('hall', false);
        ['note', 'ms', 'hz'].forEach(id => {
            document.getElementById(`conv-${id}`).addEventListener('input', () => this.convert(id));
        });
        this.convert('note');
    },
    
    setupEventListeners() {
        const bpmInput = document.getElementById('calc-bpm');
        if (bpmInput) {
            bpmInput.addEventListener('input', (e) => {
                document.getElementById('sync-dot').style.background = '#4b5563';
                this.bpm = Math.max(parseInt(e.target.value) || 120, 1);
                this.calculate();
                this.applyReverbPreset(this.currentPreset, false);
                this.convert('note');
            });
        }
        
        document.getElementById('app-content').firstElementChild.addEventListener('click', (e) => {
            if (e.target.classList.contains('mode-btn')) {
                this.currentMode = e.target.dataset.mode;
                
                document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                
                this.calculate();
            }
            
            if (e.target.classList.contains('reverb-preset-btn')) {
                const preset = e.target.dataset.preset;
                this.applyReverbPreset(preset);
            }
        });
    },
    
    calculate() {
        const wholeNoteMs = (240 / this.bpm) * 1000;
        
        this.divisions.forEach(division => {
            let ms;
            
            switch(this.currentMode) {
                case 'notes':
                    ms = wholeNoteMs / division.value;
                    break;
                case 'dotted':
                    ms = (wholeNoteMs / division.value) * 1.5;
                    break;
                case 'triplet':
                    ms = (wholeNoteMs / division.value) * (2/3);
                    break;
            }
            
            const hz = 1000 / ms;
            
            const msCell = document.getElementById(`delay-ms-${division.value}`);
            const hzCell = document.getElementById(`delay-hz-${division.value}`);
                        
            if (msCell) msCell.textContent = ms.toFixed(2);
            if (hzCell) hzCell.textContent = hz.toFixed(2);
                    });
    },
    
    noteMs(value) {
        const [division, factor] = value.split(':').map(Number);
        return (240000 / this.bpm / division) * factor;
    },

    // source: the field the user edited ('note', 'ms' or 'hz')
    convert(source) {
        const note = document.getElementById('conv-note');
        const ms = document.getElementById('conv-ms');
        const hz = document.getElementById('conv-hz');
        const info = document.getElementById('conv-info');
        const value = source === 'note' ? this.noteMs(note.value)
            : source === 'hz' ? 1000 / hz.value : Number(ms.value);
        if (!(value > 0 && isFinite(value))) {
            if (source === 'ms') hz.value = '';
            if (source === 'hz') ms.value = '';
            info.textContent = '';
            return;
        }
        if (source !== 'ms') ms.value = value.toFixed(2);
        if (source !== 'hz') hz.value = (1000 / value).toFixed(2);
        if (source === 'note') {
            info.textContent = '';
            return;
        }
        const distance = o => Math.abs(Math.log(this.noteMs(o.value) / value));
        const nearest = [...note.options].reduce((a, b) => distance(b) < distance(a) ? b : a);
        note.value = nearest.value;
        info.textContent = `Nearest note: ${nearest.text} = ${this.noteMs(nearest.value).toFixed(2)} ms`;
    },

    applyReverbPreset(presetKey, notify = true) {
        const preset = this.reverbPresets[presetKey];
        if (!preset) return;
        this.currentPreset = presetKey;
        
        const oneBeatMs = (60 / this.bpm) * 1000;
        
        const predelay = Math.round((oneBeatMs / 4) * preset.predelayBeats);
        const decay = Math.round((oneBeatMs * 4) * preset.decayBeats);
        const total = predelay + decay;
        
        document.getElementById('reverb-preset-name').textContent = preset.name;
        document.getElementById('reverb-predelay').textContent = predelay;
        document.getElementById('reverb-predelay-note').textContent = `1/${16 / preset.predelayBeats} note`;
        document.getElementById('reverb-decay').textContent = decay;
        document.getElementById('reverb-decay-bars').textContent = `${preset.decayBeats} ${preset.decayBeats === 1 ? 'bar' : 'bars'}`;
        document.getElementById('reverb-total').textContent = total;
        
        document.querySelectorAll('.reverb-preset-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-preset="${presetKey}"]`).classList.add('active');
        
        if (notify) this.showNotification(`${preset.name} preset applied!`, 'success');
    },
    
    copyToClipboard(text, message) {
        navigator.clipboard.writeText(text).then(() => {
            this.showNotification(message, 'success');
        }).catch(() => {
            this.showNotification('Failed to copy', 'error');
        });
    },
    
    showNotification(message, type) {
        const notification = document.createElement('div');
        notification.className = `fixed top-4 right-4 px-6 py-3 rounded-lg font-semibold z-50 transition-all ${
            type === 'success' ? 'bg-[#00b7ff] text-[#0e0e11]' : 'bg-red-500 text-white'
        }`;
        notification.textContent = message;
        notification.style.animation = 'fadeIn 0.3s ease-in-out';
        
        document.body.appendChild(notification);
        
        setTimeout(() => {
            notification.style.opacity = '0';
            setTimeout(() => notification.remove(), 300);
        }, 2000);
    }
};

function loadCalculatorModule() {
    const content = document.getElementById('app-content');
    
    const savedBPM = localStorage.getItem('musixbooth_bpm') || '120';
    
    content.innerHTML = `
        <div class="max-w-6xl mx-auto">
            <h2 class="text-4xl font-bold mb-8">Delay / Reverb Calculator</h2>
            
            <!-- BPM Input Section -->
            <div class="card p-6 rounded-lg mb-6">
                <div class="flex items-center gap-4">
                    <div class="flex-1">
                        <label class="block text-sm mb-2 font-medium">BPM (Tempo)</label>
                        <input 
                            type="number" 
                            id="calc-bpm" 
                            class="w-full bg-[#0e0e11] border border-[#2a2a35] rounded px-4 py-3 text-2xl font-bold accent focus:border-[#00b7ff] focus:outline-none transition-colors" 
                            placeholder="120" 
                            value="${savedBPM}"
                            min="1"
                            max="999"
                        >
                    </div>
                    <div class="text-sm text-gray-500 pt-6">
                        <div class="flex items-center gap-2">
                            <span id="sync-dot" class="w-2 h-2 rounded-full" style="background:${localStorage.getItem('musixbooth_bpm') ? '#00b7ff' : '#4b5563'}"></span>
                            Synced from Tapper
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Mode Selection -->
            <div class="card p-6 rounded-lg mb-6">
                <h3 class="text-lg font-semibold mb-4">Calculation Mode</h3>
                <div class="flex gap-3">
                    <button class="mode-btn active flex-1 px-6 py-3 bg-[#2a2a35] rounded hover:bg-[#3a3a45] transition-all font-medium" data-mode="notes">
                        Notes
                    </button>
                    <button class="mode-btn flex-1 px-6 py-3 bg-[#2a2a35] rounded hover:bg-[#3a3a45] transition-all font-medium" data-mode="dotted">
                        Dotted
                    </button>
                    <button class="mode-btn flex-1 px-6 py-3 bg-[#2a2a35] rounded hover:bg-[#3a3a45] transition-all font-medium" data-mode="triplet">
                        Triplet
                    </button>
                </div>
            </div>
            
            <!-- Reverb Presets -->
            <div class="card p-6 rounded-lg mb-6">
                <h3 class="text-lg font-semibold mb-4">Reverb Presets</h3>
                
                <div class="grid grid-cols-4 gap-3 mb-6">
                    <button class="reverb-preset-btn px-4 py-3 bg-[#2a2a35] rounded hover:bg-[#3a3a45] transition-all text-sm font-medium" data-preset="hall">
                        Large Hall
                    </button>
                    <button class="reverb-preset-btn px-4 py-3 bg-[#2a2a35] rounded hover:bg-[#3a3a45] transition-all text-sm font-medium" data-preset="room">
                        Medium Room
                    </button>
                    <button class="reverb-preset-btn px-4 py-3 bg-[#2a2a35] rounded hover:bg-[#3a3a45] transition-all text-sm font-medium" data-preset="small">
                        Small Room
                    </button>
                    <button class="reverb-preset-btn px-4 py-3 bg-[#2a2a35] rounded hover:bg-[#3a3a45] transition-all text-sm font-medium" data-preset="tight">
                        Tight Ambience
                    </button>
                </div>
                
                <div class="bg-[#0e0e11] rounded-lg p-4 border border-[#2a2a35]">
                    <div class="text-sm font-semibold mb-3" id="reverb-preset-name">Select a preset</div>
                    <div class="grid grid-cols-3 gap-4 text-sm">
                        <div>
                            <div class="text-gray-500 text-xs mb-1">Pre-delay</div>
                            <div class="font-mono accent"><span id="reverb-predelay">--</span> ms</div>
                            <div class="text-gray-600 text-xs mt-1" id="reverb-predelay-note">--</div>
                        </div>
                        <div>
                            <div class="text-gray-500 text-xs mb-1">Decay Time</div>
                            <div class="font-mono accent"><span id="reverb-decay">--</span> ms</div>
                            <div class="text-gray-600 text-xs mt-1" id="reverb-decay-bars">--</div>
                        </div>
                        <div>
                            <div class="text-gray-500 text-xs mb-1">Total Time</div>
                            <div class="font-mono accent"><span id="reverb-total">--</span> ms</div>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Delay Times Table -->
            <div class="card p-6 rounded-lg">
                <h3 class="text-lg font-semibold mb-4">Delay Times</h3>
                <div class="overflow-x-auto">
                    <table class="w-full text-sm">
                        <thead>
                            <tr class="border-b border-[#2a2a35]">
                                <th class="text-left py-3 px-4 font-semibold">Note</th>
                                <th class="text-right py-3 px-4 font-semibold">Delay Time (ms)</th>
                                <th class="text-right py-3 px-4 font-semibold">Frequency (Hz)</th>
                                                                <th class="text-right py-3 px-4 font-semibold">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${[1, 2, 4, 8, 16, 32, 64, 128].map(div => `
                                <tr class="border-b border-[#2a2a35] hover:bg-[#1a1a1f] transition-colors">
                                    <td class="py-3 px-4 font-medium">1/${div}</td>
                                    <td class="text-right py-3 px-4 font-mono accent" id="delay-ms-${div}">--</td>
                                    <td class="text-right py-3 px-4 font-mono text-gray-400" id="delay-hz-${div}">--</td>
                                                                        <td class="text-right py-3 px-4">
                                        <button 
                                            class="copy-delay-btn text-xs px-3 py-1 bg-[#00b7ff] text-[#0e0e11] rounded hover:bg-[#00d4ff] transition-all font-medium"
                                            onclick="calculatorModule.copyToClipboard(document.getElementById('delay-ms-${div}').textContent + ' ms', 'Delay time copied!')"
                                        >
                                            Copy
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
            
            <!-- Converter -->
            <div class="card p-6 rounded-lg mt-6">
                <h3 class="text-lg font-semibold mb-4">ms / Note / Hz Converter</h3>
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                    <label>Time (ms)<input type="number" id="conv-ms" min="0" step="any" class="w-full bg-[#0e0e11] border border-[#2a2a35] rounded px-3 py-2 font-mono focus:border-[#00b7ff] focus:outline-none"></label>
                    <label>Note<select id="conv-note" class="w-full bg-[#0e0e11] border border-[#2a2a35] rounded px-3 py-2 font-mono focus:border-[#00b7ff] focus:outline-none">
                        ${[1, 2, 4, 8, 16, 32, 64, 128].map(d => [['', 1], [' dotted', 1.5], [' triplet', 2 / 3]].map(([label, f]) =>
                            `<option value="${d}:${f}" ${d === 4 && f === 1 ? 'selected' : ''}>1/${d}${label}</option>`).join('')).join('')}
                    </select></label>
                    <label>Frequency (Hz)<input type="number" id="conv-hz" min="0" step="any" class="w-full bg-[#0e0e11] border border-[#2a2a35] rounded px-3 py-2 font-mono focus:border-[#00b7ff] focus:outline-none"></label>
                </div>
                <div id="conv-info" class="text-xs text-gray-500 mt-3"></div>
            </div>
            
            <div class="mt-6 text-xs text-gray-600 text-center">
                💡 Tip: Use these values as starting points in your DAW. Trust your ears for final adjustments.
            </div>
        </div>
    `;
    
    const style = document.createElement('style');
    style.textContent = `
        .mode-btn.active {
            background-color: #00b7ff !important;
            color: #0e0e11 !important;
        }
        .reverb-preset-btn.active {
            background-color: #00b7ff !important;
            color: #0e0e11 !important;
        }
    `;
    document.head.appendChild(style);
    
    setTimeout(() => {
        calculatorModule.init();
    }, 0);
}