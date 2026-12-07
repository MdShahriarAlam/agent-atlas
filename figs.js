// Figures inside lesson text. A step writes
//   <figure class="fig" data-fig="bars" data-d="Paris:92|Lyon:3" data-unit="%" data-hi="0"><figcaption>…</figcaption></figure>
// and drawFigs() turns it into a chart. Types:
//   bars   data-d "label:value|…"           horizontal bars; data-hi = index drawn in the accent, data-max optional
//   range  data-d "label:low:mid:high|…"    a value with its interval (0–100)
//   stack  data-d "label:value|…"           one bar split into parts, with a legend
//   line   data-d "name:v,v,v|name:v,v,v"   data-x "1,2,3" x labels, data-max optional; the first series is the accent
//   flow   data-d "Title;detail>Title>…"    boxes joined by arrows; data-loop "label" adds a return arrow
// One accent per figure: the thing that matters gets it, everything else stays neutral.
(() => {
const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmt = v => Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : +(+v).toFixed(2) + '';
const rows = d => d.split('|').map(r => r.split(':').map(x => x.trim()));

const draw = {
  bars(el) {
    const R = rows(el.dataset.d), unit = el.dataset.unit || '', hi = +(el.dataset.hi ?? -1), max = +el.dataset.max || Math.max(...R.map(r => +r[1]));
    return `<div class="fbars">${R.map(([k, v], i) => `<div class="frow${i === hi ? ' hi' : ''}"><span>${e(k)}</span><i><b style="width:${Math.max(0.5, v / max * 100)}%"></b></i><em>${fmt(v)}${e(unit)}</em></div>`).join('')}</div>`;
  },
  range(el) {
    const R = rows(el.dataset.d), hi = +(el.dataset.hi ?? -1);
    return `<div class="fbars">${R.map(([k, lo, mid, up], i) => `<div class="frow${i === hi ? ' hi' : ''}"><span>${e(k)}</span><i class="frange"><b style="left:${lo}%;width:${up - lo}%"></b><u style="left:${mid}%"></u></i><em>${fmt(mid)}%</em></div>`).join('')}<div class="faxis"><span></span><i><s>0</s><s>50</s><s>100%</s></i><em></em></div></div>`;
  },
  stack(el) {
    const R = rows(el.dataset.d), unit = el.dataset.unit || '', hi = +(el.dataset.hi ?? -1), sum = R.reduce((a, r) => a + +r[1], 0);
    const shade = i => i === hi ? '' : ` style="opacity:${Math.max(0.25, 0.85 - 0.2 * (i - (hi >= 0 && i > hi ? 1 : 0)))}"`;
    return `<div class="fstack">${R.map(([, v], i) => `<b class="${i === hi ? 'hi' : ''}"${shade(i)} style="flex:${v}"></b>`).join('').replace(/style="opacity:([\d.]+)" style="flex:(\d+)"/g, 'style="opacity:$1;flex:$2"')}</div>
      <ul class="flegend">${R.map(([k, v], i) => `<li class="${i === hi ? 'hi' : ''}"><b${shade(i)}></b><span>${e(k)}</span><em>${fmt(v)}${e(unit)} · ${Math.round(v / sum * 100)}%</em></li>`).join('')}</ul>`;
  },
  line(el) {
    const S = el.dataset.d.split('|').map(s => { const [name, vs] = s.split(':'); return [name.trim(), vs.split(',').map(Number)]; });
    const xs = (el.dataset.x || '').split(',').map(s => s.trim()), n = S[0][1].length, max = +el.dataset.max || Math.max(...S.flatMap(s => s[1]));
    const W = 320, H = 150, L = 34, R = 92, T = 8, B = 22, X = i => L + i / (n - 1) * (W - L - R), Y = v => T + (1 - v / max) * (H - T - B);
    const unit = el.dataset.unit || '';
    let out = `<svg class="fline" viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(S.map(s => s[0]).join(' and '))}">`;
    for (const g of [0, 0.5, 1]) out += `<line class="fgrid" x1="${L}" x2="${W - R}" y1="${Y(max * g)}" y2="${Y(max * g)}"/><text class="ftick" x="${L - 6}" y="${Y(max * g) + 3}" text-anchor="end">${fmt(max * g)}${e(unit)}</text>`;
    // up to three x labels: first, middle and last point
    [0, Math.floor((n - 1) / 2), n - 1].forEach((i, k) => { if (xs[k]) out += `<text class="ftick" x="${X(i)}" y="${H - 6}" text-anchor="${k === 0 ? 'start' : k === 2 ? 'end' : 'middle'}">${e(xs[k])}</text>`; });
    S.forEach(([name, vs], k) => {
      out += `<polyline class="fser${k ? '' : ' hi'}" points="${vs.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/>` +
        `<circle class="fdot${k ? '' : ' hi'}" cx="${X(n - 1)}" cy="${Y(vs[n - 1])}" r="3"/><text class="fname${k ? '' : ' hi'}" x="${X(n - 1) + 8}" y="${Y(vs[n - 1]) + 4}">${e(name)}</text>`;
    });
    return out + '</svg>';
  },
  flow(el) {
    const boxes = el.dataset.d.split('>').map(b => b.split(';').map(x => x.trim())), hi = +(el.dataset.hi ?? -1);
    return `<div class="fflow${boxes.length > 3 ? ' col' : ''}">${boxes.map(([t, sub], i) => `${i ? '<span class="farrow" aria-hidden="true"></span>' : ''}<div class="fbox${i === hi ? ' hi' : ''}"><b>${e(t)}</b>${sub ? `<small>${e(sub)}</small>` : ''}</div>`).join('')}</div>` +
      (el.dataset.loop ? `<div class="floop"><span>${e(el.dataset.loop)}</span></div>` : '');
  },
};

window.drawFigs = root => {
  for (const el of root.querySelectorAll('figure.fig[data-fig]:not([data-drawn])')) {
    const fn = draw[el.dataset.fig];
    if (!fn) continue;
    el.dataset.drawn = '1';
    el.insertAdjacentHTML('afterbegin', fn(el));
  }
};
})();
