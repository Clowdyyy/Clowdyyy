// Draws the profile: every contribution of the last year is a brick, the bricks build the name and a ghost walks on it.
// Run by .github/workflows/ghost.yml every day and whenever somebody picks a hat.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {petSprite} from './sprites.js';

const at = p => new URL(p, import.meta.url);
export const HATS = {crown: 'a crown', wizard: 'a wizard hat', ushanka: 'an ushanka', flower: 'a flower', antlers: 'antlers', tophat: 'a top hat', pumpkin: 'a pumpkin', elf: 'an elf hat'};
const look = JSON.parse(readFileSync(at('look.json')));

// the title of an issue is written by a stranger: only a word from the list above gets through
const asked = /^ghost: ([a-z]+)$/.exec(process.env.TITLE ?? '')?.[1], login = process.env.LOGIN ?? '';
if (asked && Object.hasOwn(HATS, asked)) {
    look.hat = asked;
    look.by = /^[A-Za-z0-9-]{1,39}$/.test(login) ? login : '';
    writeFileSync(at('look.json'), JSON.stringify(look) + '\n');
}

const query = '{user(login:"Clowdyyy"){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount contributionLevel}}}}}}';
const res = await fetch('https://api.github.com/graphql', {method: 'POST', headers: {authorization: `bearer ${process.env.GH_TOKEN}`, 'user-agent': 'profile'}, body: JSON.stringify({query})});
const {data, errors} = await res.json();
if (!data?.user)
    throw new Error(JSON.stringify(errors ?? res.status));
const {totalContributions: total, weeks} = data.user.contributionsCollection.contributionCalendar;
const LEVEL = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
const THEMES = {light: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'], dark: ['#1c2129', '#196c2e', '#23863a', '#2ea043', '#56d364']};

// one brick for every contribution, in the order they were made, with the colour of its day
const bricks = weeks.flatMap(w => w.contributionDays).flatMap(d => Array(d.contributionCount).fill(LEVEL.indexOf(d.contributionLevel)));

const LETTERS = {
    c: ['', '', '', '.####.', '######', '##....', '##....', '##....', '######', '.####.'],
    l: Array(10).fill('##'),
    o: ['', '', '', '.####.', '######', '##..##', '##..##', '##..##', '######', '.####.'],
    w: ['', '', '', '##....##', '##....##', '##....##', '##.##.##', '##.##.##', '########', '.##..##.'],
    d: ['....##', '....##', '....##', '.#####', '######', '##..##', '##..##', '##..##', '######', '.#####'],
    y: ['', '', '', '##..##', '##..##', '##..##', '##..##', '##..##', '######', '.#####', '....##', '######', '#####.'],
};
const slots = [], tall = [], ROWS = 13;
let wide = 0;
for (const ch of 'clowdy') {
    const rows = LETTERS[ch], w = Math.max(...rows.map(r => r.length));
    for (let x = 0; x < w; x++) {
        for (let y = rows.length - 1; y >= 0; y--)
            if (rows[y][x] === '#')
                slots.push([wide + x, y]);
        tall[wide + x] = ROWS - rows.findIndex(r => r[x] === '#');
    }
    wide += w + 2;
}
wide -= 2;
const name = slots.length;
for (const y of [11, 12]) // what is left over becomes a line under the name
    for (let x = 0; x < wide - 8; x++)
        slots.push([x, y]);

const CELL = 19, SIZE = 16, K = 3, N = 24, TOP = 78, FLOOR = TOP + ROWS * CELL, W = wide * CELL - 3, H = FLOOR;

function sprite(frame) {
    const s = petSprite({skin: 'classic', shape: 'ghost', eyes: 'classic', face: 'none', neck: look.hat === 'ushanka' ? 'scarf' : 'none', hat: look.hat}, frame);
    let out = '';
    for (let y = 0; y < s.h; y++)
        for (let x = 0; x < s.w;) {
            const get = i => s.data.subarray((y * s.w + i) * 4, (y * s.w + i) * 4 + 4).join(), p = get(x);
            let n = 1;
            while (x + n < s.w && get(x + n) === p)
                n++;
            const [r, g, b, a] = p.split(',').map(Number);
            if (a)
                out += `<path fill="#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}" d="M${x} ${y}h${n}v1h-${n}z"/>`;
            x += n;
        }
    return out;
}

// ---------- his walk over the letters ----------
const ground = c => Math.max(0, ...[c - 1, c, c + 1].map(i => tall[i] ?? 0));
const first = 1, end = wide - 2, peak = 8, quiet = 13; // he is proud of the l and sleeps on the o
const path = [], STEP = 0.36;
let time = 0;
const stay = (c, frame, secs, lift = 0) => { path.push({t: time, c, y: ground(c), frame, lift}); time += secs; };
for (let c = first; c <= end; c++) {
    stay(c, 'look_r', STEP);
    if (c === peak) for (let i = 0; i < 4; i++) { stay(c, 'happy', 0.22, 12); stay(c, 'happy', 0.22); }
}
stay(end, 'idle', 1.2);
for (let c = end; c >= first; c--) {
    stay(c, 'look_l', STEP);
    if (c === quiet) { stay(c, 'sleepy', 0.8); stay(c, 'sleep', 5); stay(c, 'idle', 0.8); }
}
stay(first, 'idle', 1.2);
const pc = t => +(t / time * 100).toFixed(3), START = 4.2;
const x = p => p.c * CELL + SIZE / 2 - N * K / 2, y = p => FLOOR - p.y * CELL - (N - 0) * K + 3 - p.lift;
let css = `@keyframes go{${path.map((p, i) => {
    const before = path[i - 1], hop = before && before.c !== p.c ? `${pc(p.t - STEP * 0.5)}%{transform:translate(${(x(before) + x(p)) / 2}px,${Math.min(y(before), y(p)) - 7}px)}` : '';
    return `${hop}${pc(p.t)}%{transform:translate(${x(p)}px,${y(p)}px)}`;
}).join('')}100%{transform:translate(${x(path[0])}px,${y(path[0])}px)}}`;
const frames = [...new Set(path.map(p => p.frame))];
for (const f of frames) {
    let on = null, keys = '';
    for (const p of path)
        if ((p.frame === f) !== on) {
            on = p.frame === f;
            keys += `${pc(p.t)}%{opacity:${+on}}`;
        }
    css += `@keyframes ${f}{${keys}}.${f}{opacity:0;animation:${f} ${time.toFixed(1)}s step-end ${START}s infinite}`;
}
const rest = path.find(p => p.frame === 'look_r');
css += `.ghost{transform:translate(${x(rest)}px,${y(rest)}px);animation:go ${time.toFixed(1)}s linear ${START}s infinite}.in{animation:in .5s steps(4) 3.5s both}@keyframes in{from{opacity:0;transform:translateY(-30px)}}`;
css += '.d{animation:fall .5s cubic-bezier(.5,0,.9,.6) both}@keyframes fall{from{transform:translateY(var(--y));opacity:0}30%{opacity:1}}';
css += '@media(prefers-reduced-motion:reduce){*{animation:none!important}.look_r{opacity:1}}';

mkdirSync(at('../img'), {recursive: true});
for (const [theme, cells] of Object.entries(THEMES)) {
    const body = slots.map(([x, y], i) => i >= bricks.length && i >= name ? '' // not earned yet: an empty square inside the name, nothing in the line
        : `<rect x="${x * CELL}" y="${TOP + y * CELL}" width="${SIZE}" height="${SIZE}" rx="2.5" fill="${cells[bricks[i] ?? 0]}" class="d" style="--y:-${TOP + y * CELL}px;animation-delay:${(0.2 + i / Math.max(name, bricks.length) * 2.6).toFixed(2)}s"/>`).join('');
    const ghost = `<g class="in"><g class="ghost"><g transform="scale(${K})">${frames.map(f => `<g class="${f}" shape-rendering="crispEdges">${sprite(f)}</g>`).join('')}</g></g></g>`;
    writeFileSync(at(`../img/name-${theme}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><style>${css}</style>${body}${ghost}</svg>`);
}

// ---------- the wardrobe ----------
for (const hat of Object.keys(HATS)) {
    const now = look.hat;
    look.hat = hat;
    writeFileSync(at(`../img/hat-${hat}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="72" height="72" shape-rendering="crispEdges">${sprite('idle')}</svg>`);
    look.hat = now;
}
const pick = Object.entries(HATS).map(([hat, name]) => `<a href="https://github.com/Clowdyyy/Clowdyyy/issues/new?title=ghost%3A+${hat}&body=Press+the+green+button+and+the+ghost+will+put+on+${name.replaceAll(' ', '+')}+in+about+a+minute."><img src="img/hat-${hat}.svg" width="72" alt="${name}"></a>`).join('\n');
const who = look.by ? `[${look.by}](https://github.com/${look.by}) gave him ${HATS[look.hat]}.` : `Today he is wearing ${HATS[look.hat]}.`;
const fill = {YEAR: `Every brick is something I did on GitHub in the last year, ${total} so far. ${who} Want to change his hat? Pick one:`, HATS: pick};
let page = readFileSync(at('../README.md'), 'utf8');
for (const [key, value] of Object.entries(fill))
    page = page.replace(new RegExp(`(<!-- ${key} -->)[^]*?(<!-- /${key} -->)`), (_, a, b) => `${a}\n${value}\n${b}`);
writeFileSync(at('../README.md'), page);
console.log(total, 'contributions', bricks.length, 'bricks', name, 'for the name, walk', time.toFixed(1), 's, hat', look.hat, look.by);
