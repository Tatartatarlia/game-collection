const MELODY = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 74, 0]
const BASS = [48, 53, 45, 43]
const hz = (m) => 440 * 2 ** ((m - 69) / 12)

export function createAudio() {
  let ctx = null
  let noise = null
  let timer = null
  let beat = 0
  let lastCut = 0
  const state = { sfx: true, music: true, playing: false }

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return null
      ctx = new AC()
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  }

  function tone(freq, dur, { type = 'sine', vol = 0.08, to = freq, delay = 0 } = {}) {
    const t = ctx.currentTime + delay
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + dur)
  }

  function chop() {
    const t = ctx.currentTime
    const s = ctx.createBufferSource()
    const f = ctx.createBiquadFilter()
    const g = ctx.createGain()
    s.buffer = noise
    f.type = 'bandpass'
    f.frequency.value = 2200 + Math.random() * 1200
    g.gain.setValueAtTime(0.25, t)
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07)
    s.connect(f).connect(g).connect(ctx.destination)
    s.start(t)
    s.stop(t + 0.08)
  }

  function syncMusic() {
    const on = state.music && state.playing && ctx
    if (on && !timer) {
      timer = setInterval(() => {
        const m = MELODY[beat % 16]
        if (m) tone(hz(m), 0.22, { type: 'triangle', vol: 0.035 })
        if (beat % 2 === 0) tone(hz(BASS[Math.floor(beat / 4) % 4]), 0.3, { vol: 0.06 })
        beat++
      }, 260)
    } else if (!on && timer) {
      clearInterval(timer)
      timer = null
    }
  }

  return {
    unlock() { ensure(); syncMusic() },
    set(next) { Object.assign(state, next); syncMusic() },
    play(e) {
      if (!state.sfx || !ctx) return
      if (e.type === 'cut') {
        if (ctx.currentTime - lastCut < 0.035) return
        lastCut = ctx.currentTime
        chop()
        tone(hz(72 + [0, 2, 4, 7, 9][e.combo % 5] + Math.min(12, Math.floor(e.combo / 5) * 5)), 0.08, { type: 'triangle', vol: 0.05 })
      } else if (e.type === 'jump') tone(300 + e.n * 80, 0.12, { to: 520 + e.n * 100, vol: 0.06 })
      else if (e.type === 'slam') tone(700, 0.12, { to: 150, type: 'triangle', vol: 0.07 })
      else if (e.type === 'land' && e.slam) tone(140, 0.1, { to: 60, vol: 0.12 })
      else if (e.type === 'fail') tone(400, 0.4, { to: 90, type: 'sawtooth', vol: 0.05 })
      else if (e.type === 'segment') { tone(660, 0.1, { vol: 0.05 }); tone(990, 0.15, { vol: 0.05, delay: 0.08 }) }
    },
    dispose() {
      state.playing = false
      syncMusic()
      if (ctx) ctx.close()
      ctx = null
    },
  }
}
