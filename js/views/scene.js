// The map beside a question or a ticket. It plays the ticket's animation steps, one at a time.
import { $, $$, esc } from '../ui.js';
import { Canvas } from '../canvas.js';
import { VIEW } from '../topology-map.js';
import { mapNodes, mapLinks } from './map.js';
const path = s => s[1].split('>');
export class Scene {
  constructor(host, ctx, label) {
    this.host = host; host.innerHTML = '<div class="cv"></div><div class="step"><p class="cap" aria-live="polite"></p><div class="btns"></div></div>';
    this.cv = new Canvas($(host, '.cv'), { view: VIEW, nodes: mapNodes(ctx, { badges: false }), links: mapLinks(), label });
  }
  text(t, soft = false) { const c = $(this.host, '.cap'); c.textContent = t; c.classList.toggle('soft', soft); }
  tools(html) { $(this.host, '.step .btns').innerHTML = html; }
  play(c, i) { this.cv.focus([...new Set(c.steps.flatMap(path))]); const s = c.steps[i]; this.text(s[0]); this.cv.send(path(s), s[2], s[3]); }
  // Walks through all steps of a ticket. onStep(last) tells the page when the final step is showing.
  walk(c, onStep) {
    let k = 0; const go = i => { k = i; this.play(c, k); const last = k === c.steps.length - 1; this.tools(`${c.steps.map((_, j) => `<button class="dot ${j === k ? 'on' : j < k ? 'was' : ''}" data-j="${j}" aria-label="第 ${j + 1} 步">${j + 1}</button>`).join('')}<button class="btn sm" data-j="${k}">重播</button>${last ? '' : `<button class="btn sm pri" data-j="${k + 1}" data-enter>下一步</button>`}`); onStep?.(last); };
    $(this.host, '.step .btns').onclick = e => { const b = e.target.closest('[data-j]'); if (b) go(+b.dataset.j); }; go(0);
    return { move: d => { if (c.steps[k + d]) go(k + d); } };
  }
  // Before an answer the map stays neutral, so that it gives nothing away.
  wait(c) { this.cv.clear(); this.cv.focus(c ? [...new Set(c.steps.flatMap(path))] : null); this.text('作答後，這裡會播放這題對應的觀念。', true); this.tools(''); }
  // After an answer: the step this question is about.
  answer(q, c) {
    if (!c || q.step === undefined) { this.text(c ? `這題屬於「${c.name}」，重點在右邊的解說。` : '這題不在現行考綱內，屬於選讀。', true); this.tools(''); return; }
    this.play(c, q.step); this.tools('<button class="btn sm" data-re>重播</button>'); $(this.host, '.step .btns').onclick = e => { if (e.target.closest('[data-re]')) this.play(c, q.step); };
  }
  clear() { this.cv.clear(); }
}
