/*
 * Oubli's voice screen: the orb, what is being said right now, a card when there is something to decide, and at the foot a
 * drawer that keeps the transcript out of the way until somebody wants it. When Oubli phones someone the orb makes room and
 * they stand beside it, and when there is an answer they step into the card that asks for yours. It is 360 wide in its own
 * pixels and as tall as it is told to be: the film pins it to the glass of the phone, and on a phone it is where the page ends.
 */
import { createPersona } from './persona.js'
import { clamp, mix, settle, smooth } from './choreo.js'

const svg = (d, more = '') => `<svg viewBox="0 0 24 24" ${more}>${d}</svg>`
const BODY = '<path d="M12 14.2a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5.200a3 3 0 0 0 3 3Z" fill="currentColor"/><path d="M18 11.2a6 6 0 0 1-12 0M12 17.200V20.500"/>'
const ICON = {
  keyboard: svg('<rect x="3" y="6" width="18" height="12.5" rx="2.6"/><path d="M7 10h.01M10.3 10h.01M13.7 10h.01M17 10h.01M8.5 14.5h7"/>'),
  mic: svg(BODY),
  off: svg(`${BODY}<path d="M5 4.500 19 19.500" stroke="var(--cut)" stroke-width="5"/><path d="M5 4.500 19 19.500"/>`),
  stop: svg('<rect x="6.300" y="6.300" width="11.400" height="11.400" rx="2.800" fill="currentColor" stroke="none"/>'),
  end: svg('<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>'),
  hang: svg('<path d="M12 9.300c3.700 0 6.900 1 8.800 2.700.8.700.9 1.700.5 2.600l-.5 1.100c-.3.700-1 1-1.700.8l-2.800-.8c-.7-.2-1.100-.8-1.100-1.500v-1.300a11 11 0 0 0-6.400 0v1.300c0 .7-.4 1.300-1.100 1.500l-2.800.8c-.7.200-1.400-.1-1.700-.8l-.5-1.100c-.4-.9-.3-1.900.5-2.600C5.100 10.300 8.300 9.300 12 9.300Z" fill="currentColor" stroke="none"/>'),
  chevron: svg('<path d="m7 14.500 5-5 5 5"/>'),
  check: svg('<path d="m5.500 12.500 4.200 4.200 8.800-9.200"/>'),
  screen: svg('<rect x="3.500" y="5" width="17" height="11.500" rx="2.400"/><path d="M9 20h6"/>'),
  camera: svg('<rect x="3" y="6.500" width="12.500" height="11" rx="2.600"/><path d="m15.500 11 4.700-2.700v7.400L15.500 13"/>'),
  page: svg('<path d="M7 3.800h6.500L18 8.300v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-12.500a2 2 0 0 1 2-2Z"/><path d="M13.300 4v4.500H18"/>'),
  voice: svg('<path d="M4 10.500v3M8 7.500v9M12 4.500v15M16 8v8M20 10.500v3"/>'),
  send: svg('<path d="M12 19V5.500M6 11.300l6-6 6 6"/>'),
  signal: '<svg viewBox="0 0 48 14" class="panel-bars"><path d="M1 13V9.500h2.400V13zM5 13V7h2.400v6zM9 13V4.200h2.400V13zM13 13V1.400h2.400V13z"/><path d="M27.600 13 21.300 5.300a9.800 9.800 0 0 1 12.600 0z"/><rect x="38.200" y="2" width="8.600" height="11.400" rx="2.200"/><rect x="40.800" y=".6" width="3.400" height="2" rx=".8"/></svg>',
}
const NAMES = { you: 'You', oubli: 'Oubli', maya: 'Maya' }

/** The cards: what Oubli puts in front of you, and the answer it waits for. The face in the corner is whoever was on the phone. */
const CARDS = {
  maya: `<div class="panel-who"><i></i><p>Maya Chen<small>Just spoke · 3:06</small></p></div>
    <p class="panel-quote">“Five works. Tell Alex to go.”</p>
    <div class="panel-event"><p>The pitch<small>With Northwind</small></p><p class="panel-times"><s>4:00</s><b>5:00</b> PM</p></div>
    <div class="panel-answer"><span class="panel-yes">Approve</span><span class="panel-no">Not now</span><span class="panel-done" data-for="yes">${ICON.check}Moved to 5:00 PM</span><span class="panel-done" data-for="no">Kept at 4:00 PM</span></div>`,
  away: `<div class="panel-who"><i></i><p>Maya Chen<small>No answer · 3:06</small></p></div>
    <div class="panel-answer"><span class="panel-yes">Call again</span><span class="panel-no">Text her</span></div>`,
  // Anything else that needs a yes: what it is called, what it will do in its own words, and the three answers.
  text: `<p class="panel-quote panel-act">Send text</p><p class="panel-prose">To Sam: “Running ten minutes late. Save me a seat in row three.”</p>
    <div class="panel-answer"><span class="panel-yes">Approve</span><span class="panel-no">Not now</span><span class="panel-done" data-for="yes">${ICON.check}Sent to Sam</span><span class="panel-done" data-for="no">Not sent</span></div><p class="panel-always">Always allow</p>`,
}
/** Who can be on the other end: a photo when there is one, or else their initials. */
const PEOPLE = { maya: ['img/big-maya.webp'], dental: ['', 'BD'] }
const KEYS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const typing = `<div class="panel-field"><p></p><b>${ICON.send}</b></div>
  <div class="panel-board">${KEYS.map((row, i) => `<p>${i === 2 ? '<u data-wide>⇧</u>' : ''}${[...row].map((k) => `<u>${k}</u>`).join('')}${i === 2 ? '<u data-wide>⌫</u>' : ''}</p>`).join('')}<p><u data-wide>123</u><u data-space></u><u data-wide>.</u></p></div><i class="panel-home"></i>`

export function createPanel({ calm = false } = {}) {
  const el = document.createElement('section')
  el.className = 'panel'; el.setAttribute('aria-label', 'Oubli')
  el.innerHTML = `
    <div class="panel-glow"></div>
    <header class="panel-bar"><time></time>${ICON.signal}</header>
    <p class="panel-name">Oubli</p>
    <p class="panel-line"><b></b><span></span></p>
    <div class="panel-rings"><i></i><i></i><i></i></div>
    <p class="panel-state" aria-live="polite"></p>
    <div class="panel-say"></div>
    <p class="panel-note"></p>
    <div class="panel-card"></div>
    <div class="panel-peer"><img alt=""><b></b></div>
    <p class="panel-share"><span></span><b>Stop</b></p>
    <span class="panel-ask"></span>
    <div class="panel-sheet">
      <button class="panel-row" type="button" aria-expanded="false">Transcript${ICON.chevron}</button>
      <div class="panel-tools"><p>${ICON.screen}Screen</p><p>${ICON.camera}Camera</p><p>${ICON.page}This page</p><p>${ICON.voice}Voice</p></div>
      <div class="panel-lines"><ol></ol></div>
      <div class="panel-keys"><button type="button" aria-label="Type instead">${ICON.keyboard}</button><button type="button" class="panel-mic" aria-label="Microphone">${ICON.mic}${ICON.off}${ICON.stop}</button><button type="button" class="panel-end" aria-label="End">${ICON.end}${ICON.hang}</button></div>
      <i class="panel-home"></i>
    </div>
    <div class="panel-typing">${typing}</div>`
  const $ = (s) => el.querySelector(s), orb = createPersona({ calm })
  el.insertBefore(orb.el, $('.panel-state'))
  const time = $('time'), state = $('.panel-state'), say = $('.panel-say'), card = $('.panel-card'), lined = $('.panel-lines'), list = $('ol'), row = $('.panel-row')
  const line = $('.panel-line b'), timer = $('.panel-line span'), peer = $('.panel-peer'), portrait = $('.panel-peer img'), initials = $('.panel-peer b'), share = $('.panel-share span'), rings = [...el.querySelectorAll('.panel-rings i')], note = $('.panel-note'), ask = $('.panel-ask'), field = $('.panel-field p')

  // Only what has changed touches the page.
  const last = new Map()
  const once = (key, value, write) => { if (last.get(key) !== value) { last.set(key, value); write(value) } }
  const put = (name, value) => once(name, Math.round(value * 1e4) / 1e4, (v) => el.style.setProperty(name, v))

  /** Each thing said is laid out once, a word to a span, and only ever shown and hidden after that. */
  const said = new Map()
  function phrase({ who, text, small }) {
    const key = `${who}|${text}|${small ? 1 : 0}`
    if (!said.has(key)) {
      const p = document.createElement('p'); p.dataset.who = who; if (small) p.dataset.small = ''
      text.split(/ |(?=\n)/).forEach((word, i) => { if (word.startsWith('\n')) p.append(document.createElement('br')); word = word.trim(); const s = document.createElement('span'); s.textContent = word; if (i) p.append(' '); p.append(s) })
      say.append(p); said.set(key, { p, words: [...p.children] })
    }
    return said.get(key)
  }

  /**
   * One moment of it.
   * `says` is [{ who, text, small, at, each, until }] and `now` the clock they share; `lines` is the transcript so far.
   * `open`, `show` and `type` say how far the drawer, the card and the keyboard have come out.
   * `call` is how far the orb has made room for whoever it is phoning, `ring` whether their phone is still ringing, `turn` who is
   * talking (-1 Oubli, 1 the other end) and `voice` how loud. `mic` is on, ready, stop, quiet or off.
   */
  function draw({ clock = '3:05', look = 'idle', word = '', now = 0, says = [], lines = [], open = 0, card: which = '', show = 0, press = 0, done = 0, answer = 'yes', height = 780,
    call = 0, with: other = 'maya', head = '', length = '', ring = 0, turn = 0, voice = 0, mic = 'on', aside = '', beside = 0, offer = '', offered = 0, type = 0, typed = '', sharing = '', shared = 0, over = 0 }) {
    if (which) once('card', which, (v) => { card.innerHTML = CARDS[v]; last.delete('tall') })
    const big = Math.min(1, height / 780), tight = clamp((780 - height) / 180), docked = Math.max(open, show, type), snug = 1 - 0.3 * open
    // The orb alone, high and large, or small at the top when something else needs the room; and the orb with somebody beside it.
    let x = 180, y = mix(height * (0.342 - 0.028 * tight), 146 - 10 * tight, docked), z = big * mix(1, 0.44, docked)
    const y2 = mix(height * 0.332, 152, open), z2 = 0.577 * big * snug
    x = mix(x, 180 - 57 * big * snug, call); y = mix(y, y2, call); z = mix(z, z2, call) * (1 - 0.06 * turn * call)
    // Whoever is on the phone comes out from behind the orb, and leaves for the corner of the card.
    if (show > 0) once('tall', which, () => { last.set('high', card.offsetHeight) })
    const away = CARDS[which]?.includes('panel-who') ? show : 0, top = height - 172 - (last.get('high') ?? 262) + 40 + (1 - show) * 36, wide = 128 * big * snug * (1 + 0.06 * turn)
    const px = mix(mix(180, 180 + 57 * big * snug, call), 56, away), py = mix(mix(y, y2, call), top, away * away * (3 - 2 * away)), pd = mix(mix(wide * 0.8, wide, call), 44, away)
    for (const [name, value] of Object.entries({ '--h': height, '--o': open, '--c': show, '--p': press, '--done': done, '--tight': tight, '--x': x, '--y': y, '--z': z, '--k': call, '--t': type, '--a': offered, '--share': shared, '--b': beside,
      '--px': px, '--py': py, '--pd': pd, '--seen': Math.max(smooth(clamp(call * 1.5)), away), '--mx': x - (px - pd / 2), '--my': y - (py - pd / 2), '--mr': (114 * z + 5) * clamp(1 - 2.4 * away),
      '--lit': call * Math.max(0, -turn) * (0.55 + 0.45 * voice), '--dim': 1 - call * (1 - away) * Math.max(0.24 * ring, -0.3 * turn, 0.5 * over), '--v': voice, '--loud': call * Math.max(0, turn) * voice })) put(name, value)
    rings.forEach((r, i) => { const p = (now * 0.46 + i / 3) % 1; once(r, ring * call > 0.01 ? p : -1, () => { r.style.opacity = p < 0 ? 0 : (ring * call * 0.5 * Math.pow(1 - p, 1.6) * clamp(p * 9)).toFixed(3); r.style.transform = `scale(${(1 + 0.6 * (1 - Math.pow(1 - p, 1.8))).toFixed(4)})` }) })
    once('clock', clock, (v) => { time.textContent = v }); once('word', word, (v) => { state.textContent = v }); once('aside', aside, (v) => { if (v) note.textContent = v }); once('offer', offer, (v) => { if (v) ask.textContent = v })
    once('head', head, (v) => { if (v) line.textContent = v }); once('length', length, (v) => { timer.textContent = v }); once('typed', typed, (v) => { field.textContent = v }); once('with', other, (v) => { const [src, letters = ''] = PEOPLE[v]; if (src) portrait.src = src; portrait.hidden = !src; initials.textContent = letters }); once('sharing', sharing, (v) => { if (v) share.textContent = v })
    orb.look(look === 'asleep' ? 'idle' : look); once('look', look, (v) => { el.dataset.look = v }); once('mic', mic, (v) => { el.dataset.mic = v }); once('answer', answer, (v) => { el.dataset.answer = v }); once('calling', call > 0.5 && over < 0.9, (v) => { el.toggleAttribute('data-call', v) })
    const up = new Set()
    for (const s of says) {
      if (now < s.at - 0.05 || now > (s.until ?? Infinity) + 0.45) continue
      const { p, words } = phrase(s), out = settle((now - (s.until ?? Infinity)) / 0.45), person = s.who !== 'oubli'; up.add(p)
      once(p, (1 - out).toFixed(3), (v) => { p.style.opacity = v; p.style.visibility = 'visible'; p.style.transform = out ? `translateY(${(-10 * out).toFixed(2)}px)` : '' })
      words.forEach((w, i) => { const age = now - s.at - i * s.each, k = clamp(age / 0.42), dim = person ? 1 - 0.36 * smooth(clamp((age - 0.5) / 1.1)) : 1; once(w, `${k.toFixed(3)} ${dim.toFixed(2)}`, () => { const e = settle(k); w.style.opacity = (e * dim).toFixed(3); w.style.transform = k < 1 ? `translateY(${((1 - e) * 9).toFixed(2)}px)` : ''; w.style.filter = k < 1 ? `blur(${((1 - e) * 5).toFixed(2)}px)` : '' }) })
    }
    for (const { p } of said.values()) if (!up.has(p)) once(p, 'off', () => { p.style.visibility = 'hidden' })
    once('lines', lines.map((l) => l.join('|')).join('\n'), () => {
      list.innerHTML = ''
      for (const [who, at, text] of lines) { const li = document.createElement('li'); li.dataset.who = who; if (text) { const small = document.createElement('small'); small.textContent = `${NAMES[who]} · ${at}`; li.append(small, text) } else li.textContent = at; list.append(li) }
      lined.scrollTop = 1e5
    })
    once('open', open > 0.5, (v) => { row.setAttribute('aria-expanded', v); if (v) lined.scrollTop = 1e5 })
  }
  return { el, orb, row, draw, wake: orb.wake }
}
