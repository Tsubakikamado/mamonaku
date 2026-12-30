// Station sounds, played note by note. The tunes were written for this project.
(function (root) {
  'use strict';
  let ctx = null;
  const wake = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  function bell(note, at, length, level) {
    for (const [times, share] of [[1, 1], [2, 0.32], [3.01, 0.12], [5.4, 0.04]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = hz(note) * times;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(level * share, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + length / Math.sqrt(times));
      o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + length);
    }
  }
  const play = (tune, beat) => { wake(); let t = ctx.currentTime + 0.05; for (const [notes, beats] of tune) { for (const n of [].concat(notes)) bell(n, t, 1.6, 0.13); t += beats * beat; } return (t - ctx.currentTime + 0.6) * 1000; };
  root.Sound = {
    wake,
    chime: () => play([[79, 1], [74, 1], [[67, 71], 2]], 0.34),
    melody: () => play([[[60, 76], 1], [79, 1], [81, 1], [[57, 84], 2], [81, 1], [[53, 77], 1], [81, 1], [79, 1], [[55, 74], 2], [76, 1], [[60, 72, 76], 3]], 0.24),
    say(text, lang) { if (!window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(text), voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)); u.lang = voice?.lang || lang; if (voice) u.voice = voice; u.rate = 0.95; speechSynthesis.cancel(); speechSynthesis.speak(u); },
  };
})(window);
