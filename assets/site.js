/* 李政霖 · Personal Stack — interactions
   全部为渐进增强：禁用 JS 时内容与导航仍然可用。 */

'use strict';

const root = document.documentElement;
root.classList.add('js');

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const desktop = matchMedia('(min-width: 641px)');
const OWNER_EMAIL = '549435031@qq.com';

/* ---------- 移动端导航 -------------------------------------------------- */

const menuButton = document.querySelector('.menu');
const nav = document.getElementById('nav');

if (menuButton && nav) {
  menuButton.hidden = false;

  function setMenu(open) {
    nav.dataset.open = String(open);
    menuButton.setAttribute('aria-expanded', String(open));
  }

  menuButton.addEventListener('click', () => {
    setMenu(menuButton.getAttribute('aria-expanded') !== 'true');
  });

  nav.addEventListener('click', event => {
    if (event.target.closest('a')) setMenu(false);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
      setMenu(false);
      menuButton.focus();
    }
  });

  desktop.addEventListener('change', event => {
    if (event.matches) setMenu(false);
  });
}

/* ---------- 滚动进度 + 封面视差 ---------------------------------------- */

const readline = document.querySelector('.readline');
const covers = [...document.querySelectorAll('.project-cover[data-cover]')];
let scrollQueued = 0;

function onScroll() {
  scrollQueued = 0;

  const max = root.scrollHeight - innerHeight;
  if (readline) {
    const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    root.style.setProperty('--read', progress.toFixed(4));
  }

  if (reduceMotion.matches || !finePointer.matches) return;

  covers.forEach(cover => {
    const rect = cover.getBoundingClientRect();
    if (rect.bottom < -40 || rect.top > innerHeight + 40) return;
    const ratio = (rect.top + rect.height / 2) / innerHeight - .5;
    const shift = Math.max(-8, Math.min(8, ratio * 16));
    cover.style.setProperty('--shift', shift.toFixed(2) + 'px');
  });
}

function queueScroll() {
  if (!scrollQueued) scrollQueued = requestAnimationFrame(onScroll);
}

addEventListener('scroll', queueScroll, { passive: true });
addEventListener('resize', queueScroll);
reduceMotion.addEventListener('change', () => {
  if (reduceMotion.matches) covers.forEach(cover => cover.style.removeProperty('--shift'));
  queueScroll();
});
queueScroll();

/* ---------- 首屏标题自适应 ---------------------------------------------- */

/* 名字变长时把字号收下来，避免超大标题在窄屏溢出。 */
const heroTitle = document.querySelector('.mast-title');
const heroName = heroTitle ? heroTitle.querySelector('.mast-title-name') : null;

function fitHeroName() {
  if (!heroTitle || !heroName) return;

  heroTitle.style.fontSize = '';
  const available = heroTitle.clientWidth;
  if (!available) return;

  /* 两轮修正，长名字也能一次收敛到可用宽度。 */
  for (let pass = 0; pass < 2; pass++) {
    const measured = heroName.getBoundingClientRect().width;
    if (measured <= available) break;
    const base = parseFloat(getComputedStyle(heroTitle).fontSize);
    const scaled = Math.max(44, Math.floor(base * (available / measured) - 1));
    if (scaled >= base) break;
    heroTitle.style.fontSize = scaled + 'px';
  }
}

let fitTimer = 0;
function queueFit() {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(fitHeroName, 120);
}

if (heroTitle) {
  fitHeroName();
  addEventListener('resize', queueFit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeroName);
}

/* ---------- 首屏光斑 ---------------------------------------------------- */

const hero = document.querySelector('.home-hero');
if (hero) {
  hero.addEventListener('pointermove', event => {
    if (reduceMotion.matches || !finePointer.matches) return;
    const rect = hero.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    hero.style.setProperty('--mx', x.toFixed(1) + '%');
    hero.style.setProperty('--my', y.toFixed(1) + '%');
  }, { passive: true });
}

/* ---------- 逐段淡入 ---------------------------------------------------- */

const revealItems = [...document.querySelectorAll('[data-reveal]')];

if (revealItems.length) {
  /* 首屏内容立即显示，避免观察器延迟或失败时留下空白。 */
  const pending = [];
  revealItems.forEach(item => {
    const rect = item.getBoundingClientRect();
    if (rect.top < innerHeight * .95) item.classList.add('is-in');
    else pending.push(item);
  });

  if ('IntersectionObserver' in window && !reduceMotion.matches) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      });
    }, { threshold: .16, rootMargin: '0px 0px -6% 0px' });
    pending.forEach(item => observer.observe(item));
  } else {
    pending.forEach(item => item.classList.add('is-in'));
  }
}

/* ---------- 项目画廊 ---------------------------------------------------- */

const rows = [...document.querySelectorAll('.project-row')];
const frames = [...document.querySelectorAll('.gallery-frame')];
const panels = [...document.querySelectorAll('.detail-panel')];
const stageName = document.getElementById('stage-name');

if (rows.length && frames.length) {
  let current = -1;

  function select(index, options = {}) {
    const { updateHash = true } = options;
    const total = rows.length;
    index = ((index % total) + total) % total;
    const work = rows[index].dataset.work;

    if (index !== current) {
      current = index;
      rows.forEach((row, i) => row.setAttribute('aria-pressed', String(i === index)));
      frames.forEach(frame => frame.classList.toggle('is-current', frame.dataset.frame === work));
      panels.forEach(panel => panel.classList.toggle('is-current', panel.dataset.panel === work));
      const title = rows[index].querySelector('strong');
      if (stageName && title) stageName.textContent = title.textContent.trim();
    }

    if (updateHash && history.replaceState) {
      try {
        history.replaceState(null, '', '#' + work);
      } catch (error) {
        /* 某些浏览器在 file:// 下限制改地址，忽略即可。 */
      }
    }
  }

  rows.forEach((row, index) => {
    row.addEventListener('click', () => select(index));
    row.addEventListener('focus', () => select(index, { updateHash: false }));
    row.addEventListener('pointerenter', () => {
      if (finePointer.matches) select(index, { updateHash: false });
    });
    row.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      rows[(index + step + rows.length) % rows.length].focus();
    });
  });

  document.querySelectorAll('[data-step]').forEach(button => {
    button.addEventListener('click', () => select(current + Number(button.dataset.step)));
  });

  const requested = location.hash.replace('#', '');
  const initial = rows.findIndex(row => row.dataset.work === requested);
  select(initial >= 0 ? initial : 0, { updateHash: initial >= 0 });

  addEventListener('hashchange', () => {
    const work = location.hash.replace('#', '');
    const index = rows.findIndex(row => row.dataset.work === work);
    if (index >= 0) select(index, { updateHash: false });
  });
}

/* ---------- 复制联系方式 ------------------------------------------------ */

const copyStatus = document.getElementById('copy-status');
let statusTimer = 0;

function announce(message) {
  if (!copyStatus) return;
  copyStatus.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { copyStatus.textContent = ''; }, 3200);
}

function legacyCopy(text) {
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.appendChild(field);
  field.select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch (error) { copied = false; }
  field.remove();
  return copied;
}

document.querySelectorAll('[data-copy]').forEach(button => {
  button.addEventListener('click', async () => {
    const value = button.dataset.copy;
    let copied = false;

    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(value);
        copied = true;
      } catch (error) { copied = false; }
    }
    if (!copied) copied = legacyCopy(value);

    if (copied) {
      announce('已复制：' + value);
      const original = button.textContent;
      button.textContent = '已复制';
      setTimeout(() => { button.textContent = original; }, 1800);
    } else {
      announce('复制失败，请手动选择：' + value);
    }
  });
});

/* ---------- 邮件生成器 -------------------------------------------------- */

const composeForm = document.getElementById('compose-form');
const composeStatus = document.getElementById('compose-status');

if (composeForm) {
  composeForm.addEventListener('submit', event => {
    event.preventDefault();

    const name = composeForm.elements.namedItem('name').value.trim();
    const topic = composeForm.elements.namedItem('topic').value;
    const brief = composeForm.elements.namedItem('brief').value.trim();

    if (!name || !brief) {
      composeStatus.textContent = '称呼和一句话说明，填一下就好。';
      return;
    }

    const subject = '[个人站] ' + topic + ' — ' + name;
    const body = name + '，你好：\n\n' + brief + '\n\n——\n想聊的事：' + topic + '\n来自个人网站留言';
    const href = 'mailto:' + OWNER_EMAIL +
      '?subject=' + encodeURIComponent(subject) +
      '&body=' + encodeURIComponent(body);

    composeStatus.textContent = '正在打开邮件客户端……如果没反应，可以直接复制上面的邮箱。';
    window.location.href = href;
  });
}
