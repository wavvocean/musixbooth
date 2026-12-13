// Web Audio synth: metronome click and piano-like tone (no samples)
const audio = {
    ctx: null,

    get() {
        if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
    },

    voice(freq, type, time, peak, length) {
        const ctx = this.get();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(peak, time + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
        osc.connect(gain).connect(ctx.destination);
        osc.start(time);
        osc.stop(time + length);
        return osc;
    },

    click(delay = 0) {
        return this.voice(1500, 'square', this.get().currentTime + delay, 0.15, 0.04);
    },

    note(semitone) {
        const freq = 261.63 * Math.pow(2, semitone / 12); // 0 = C4
        const now = this.get().currentTime;
        this.voice(freq, 'triangle', now, 0.3, 1.2);
        this.voice(freq * 2, 'sine', now, 0.08, 0.7);
        this.voice(freq * 3, 'sine', now, 0.03, 0.4);
    }
};
