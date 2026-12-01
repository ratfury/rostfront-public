"use strict";

const gameAudio = (() => {
  const button = document.getElementById("sound");
  const preference = "rostfront.sound";
  const durations = { step: .25, shot: .29, guardShot: .23, explosion: 1.65, debris: .14 };
  const volumes = { step: .24, shot: .64, guardShot: .51, explosion: .9, debris: .22 };
  const playing = new Set();
  const radio = document.createElement("audio");
  const radioQueue = [];
  let radioUnlocked = false;
  let activeCall = null;
  radio.preload = "auto";
  radio.volume = .7;
  let context;
  let master;
  let compressor;
  let resuming = false;
  let lastDebris = -Infinity;
  let muted = false;

  try {
    muted = localStorage.getItem(preference) === "off";
  } catch {
    // Sound also works when browser storage is unavailable.
  }

  const buffers = new Map();
  const tau = 2 * Math.PI;
  const decay = (t, rate) => Math.exp(-t * rate);

  function sweep(t, start, end, rate) {
    return Math.sin(tau * (end * t + (start - end) * (1 - decay(t, rate)) / rate));
  }

  function makeBuffer(kind) {
    const rate = context.sampleRate;
    const duration = durations[kind];
    const buffer = context.createBuffer(1, Math.ceil(rate * duration), rate);
    const wave = buffer.getChannelData(0);
    let bass = 0;
    let mid = 0;
    const lowFollow = 1 - decay(1 / rate, 520);
    const noiseFollow = { step: 2400, debris: 1450 }[kind] ?? 5300;
    const midFollow = 1 - decay(1 / rate, noiseFollow);

    for (let i = 0; i < wave.length; i++) {
      const t = i / rate;
      const noise = Math.random() * 2 - 1;
      bass += (noise - bass) * lowFollow;
      mid += (noise - mid) * midFollow;
      const grit = mid - bass;
      const edge = noise - mid;
      let sample = 0;

      switch (kind) {
        case "step": {
          const drag = Math.max(0, t - .018);
          const scuff = (1 - decay(drag, 60)) * decay(drag, 17);
          sample = (.54 * sweep(t, 82, 43, 38) + bass * .4) * decay(t, 30)
            + grit * .92 * scuff;
          break;
        }
        case "shot":
        case "guardShot": {
          const heavy = kind === "shot";
          sample = .43 * sweep(t, heavy ? 960 : 1300, heavy ? 106 : 185, 29) * decay(t, 24)
            + .33 * sweep(t, heavy ? 138 : 192, heavy ? 62 : 100, 34) * decay(t, 24)
            + (.52 * grit + .38 * edge) * decay(t, 38)
            + mid * .22 * decay(t, 11);
          break;
        }
        case "explosion":
          sample = .58 * sweep(t, 100, 30, 8) * decay(t, 4)
            + bass * 2.15 * decay(t, 3.8) + grit * .52 * decay(t, 8)
            + edge * (.6 * decay(t, 36) + .36 * Math.max(0, Math.sin(t * 61)) ** 3 * decay(t, 5));
          break;
        case "debris":
          sample = (.57 * sweep(t, 123, 53, 55) + bass * .61) * decay(t, 47)
            + grit * .42 * decay(t, 32);
          break;
      }
      const envelope = Math.min(1, t / .004, (duration - t) / .025);
      wave[i] = Math.tanh(sample) * envelope;
    }
    return buffer;
  }

  function activate() {
    if (muted) return;
    radioUnlocked = true;
    playNextCall();
    if (resuming) return;
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      try {
        context = new Audio();
      } catch {
        return;
      }
      master = context.createGain();
      master.gain.value = .63;
      compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.ratio.value = 6;
      compressor.attack.value = .003;
      compressor.release.value = .18;
      compressor.connect(master);
      master.connect(context.destination);
    }
    if (context.state !== "running") {
      resuming = true;
      context.resume().catch(() => {}).finally(() => { resuming = false; });
    }
  }

  function playNextCall() {
    if (muted || !radioUnlocked || activeCall || !radioQueue.length) return;
    const call = radioQueue.shift();
    activeCall = call;
    radio.src = call.src;
    radio.play().catch((error) => {
      if (activeCall !== call) return;
      activeCall = null;
      if (error.name === "NotAllowedError") {
        radioQueue.unshift(call);
        radioUnlocked = false;
      } else {
        playNextCall();
      }
    });
  }

  function ready(type, { priority = false, ambient = false } = {}) {
    if (muted || (ambient && (!radioUnlocked || activeCall || radioQueue.length))) return;
    const lang = document.documentElement.lang;
    const locale = ["de", "en", "es", "fr", "zh-Hans"].includes(lang) ? lang : "en";
    const call = { src: "assets/radio/" + locale + "-" + type + ".mp3", ambient };
    if (priority) {
      if (activeCall?.ambient) {
        activeCall = null;
        radio.pause();
      }
      radioQueue.unshift(call);
    } else radioQueue.push(call);
    playNextCall();
  }

  radio.addEventListener("ended", () => {
    activeCall = null;
    playNextCall();
  });

  function play(kind, origin, listener) {
    if (muted || context?.state !== "running") return;
    const dx = origin.x - listener.x;
    const dy = origin.y - listener.y;
    const range = kind === "explosion" ? 415 : kind === "step" ? 225 : 310;
    const strength = Math.max(0, 1 - Math.hypot(dx, dy) / range);
    if (strength < .04) return;
    if (kind === "debris") {
      if (context.currentTime - lastDebris < .065) return;
      lastDebris = context.currentTime;
    }
    if (!buffers.has(kind)) buffers.set(kind, makeBuffer(kind));
    const source = context.createBufferSource();
    source.buffer = buffers.get(kind);
    source.playbackRate.value = .91 + Math.random() * .18;
    const level = context.createGain();
    level.gain.value = volumes[kind] * strength ** 1.35;
    source.connect(level);
    const output = context.createStereoPanner ? context.createStereoPanner() : null;
    if (output) {
      output.pan.value = Math.max(-.75, Math.min(.75, dx / 230));
      level.connect(output);
      output.connect(compressor);
    } else {
      level.connect(compressor);
    }
    playing.add(source);
    source.onended = () => {
      playing.delete(source);
      source.disconnect();
      level.disconnect();
      if (output) output.disconnect();
    };
    source.start();
  }

  function stop() {
    activeCall = null;
    radioQueue.length = 0;
    radio.pause();
    for (const source of playing) source.stop();
    playing.clear();
    lastDebris = -Infinity;
  }

  function updateButton() {
    button.textContent = i18n.t(muted ? "soundOff" : "soundOn");
    button.setAttribute("aria-pressed", String(!muted));
  }

  button.addEventListener("click", () => {
    muted = !muted;
    try {
      localStorage.setItem(preference, muted ? "off" : "on");
    } catch {
      // The switch stays active for the current page.
    }
    if (master) master.gain.setTargetAtTime(muted ? 0 : .63, context.currentTime, .02);
    if (muted) stop();
    else activate();
    updateButton();
  });
  i18n.onChange(updateButton);
  updateButton();
  return { activate, play, ready, stop };
})();
