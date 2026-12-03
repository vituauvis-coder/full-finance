import { AppBrandKey, readBrandStorage, writeBrandStorage } from './appBrand';

const VOLUME = 0.4;
const DELETE_SOUND_URL = '/sounds/delete.mp3';
const SAVE_SOUND_URL = '/sounds/save.mp3';
const CELEBRATE_SOUND_URL = '/sounds/celebrate.mp3';

function prefersReducedMotion() {
    try {
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
        return false;
    }
}

export function isUiSoundEnabled(): boolean {
    try {
        const v = readBrandStorage(AppBrandKey.uiSounds);
        if (v === null || v === '') return true;
        return v === '1';
    } catch {
        return true;
    }
}

export function setUiSoundEnabled(on: boolean) {
    writeBrandStorage(AppBrandKey.uiSounds, on ? '1' : '0');
}

function canPlay() {
    return isUiSoundEnabled() && !prefersReducedMotion();
}

let primed = false;

function primeAudio() {
    if (primed) return;
    primed = true;
    const ctx = getAudioContext();
    if (ctx?.state === 'suspended') void ctx.resume();
}

function playUrl(url: string) {
    primeAudio();
    const a = new Audio(url);
    a.volume = VOLUME;
    return a.play().then(() => undefined);
}

function getAudioContext() {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return Ctx ? new Ctx() : null;
}

function playPingOsc() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, t0);
    osc.frequency.exponentialRampToValueAtTime(523.25, t0 + 0.1);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 0.22);
    setTimeout(() => {
        void ctx.close();
    }, 450);
}

export function playPingSound() {
    if (!canPlay()) return;
    primeAudio();
    playUrl(SAVE_SOUND_URL).catch(() => {
        try {
            playPingOsc();
        } catch {
            /* ignore */
        }
    });
}

type CelebrateNote = { f: number; t: number; d: number; type: OscillatorType; vol?: number };

/** Jingle curto estilo 8-bit (síntese — inspirado em fanfarra de “missão cumprida”). */
function playCelebrateFanfare() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const notes: CelebrateNote[] = [
        { f: 523.25, t: 0, d: 0.07, type: 'square', vol: 0.11 },
        { f: 659.25, t: 0.075, d: 0.07, type: 'square', vol: 0.11 },
        { f: 783.99, t: 0.15, d: 0.07, type: 'square', vol: 0.11 },
        { f: 1046.5, t: 0.225, d: 0.16, type: 'square', vol: 0.12 },
        { f: 392, t: 0.42, d: 0.09, type: 'triangle', vol: 0.1 },
        { f: 523.25, t: 0.52, d: 0.09, type: 'triangle', vol: 0.1 },
        { f: 659.25, t: 0.62, d: 0.09, type: 'triangle', vol: 0.1 },
        { f: 783.99, t: 0.72, d: 0.28, type: 'triangle', vol: 0.11 }
    ];
    const t0 = ctx.currentTime;
    const stopAt = t0 + 1.05;
    for (const n of notes) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = n.type;
        osc.frequency.setValueAtTime(n.f, t0 + n.t);
        const peak = n.vol ?? 0.1;
        g.gain.setValueAtTime(0.0001, t0 + n.t);
        g.gain.exponentialRampToValueAtTime(peak, t0 + n.t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.t + n.d);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0 + n.t);
        osc.stop(t0 + n.t + n.d + 0.02);
    }
    setTimeout(() => {
        void ctx.close();
    }, 1150);
}

export function playCelebrateSound() {
    if (!canPlay()) return;
    primeAudio();
    playUrl(CELEBRATE_SOUND_URL).catch(() => {
        try {
            playCelebrateFanfare();
        } catch {
            /* ignore */
        }
    });
}

/** Pagar saída: fanfarra se a fatura do cartão zerou; senão o ping habitual. */
export function playExpenseMarkPaidSound(opts?: { creditCardInvoiceCleared?: boolean }) {
    if (opts?.creditCardInvoiceCleared) playCelebrateSound();
    else playPingSound();
}

function playTrashNoise() {
    const ctx = getAudioContext();
    if (!ctx) return;
    const dur = 0.14;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const g = ctx.createGain();
    const t0 = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.11, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + dur);
    src.onended = () => {
        void ctx.close();
    };
}

export function playTrashSound() {
    if (!canPlay()) return;
    playUrl(DELETE_SOUND_URL).catch(() => {
        try {
            playTrashNoise();
        } catch {
            /* ignore */
        }
    });
}