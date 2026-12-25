import { createElement, formatText } from '../../Shared/Utils/DomUtils.js';
import { createIcon } from '../../Shared/Icons/Icons.js';
import { attachCustomScrollbar } from '../../Shared/CustomScrollbar/CustomScrollbar.js';

/**
 * Creates the "What's New" overlay shown once after an app update.
 *
 * @param {object}   options
 * @param {object}   options.strings    – I18n strings (chat namespace)
 * @param {string}   options.version    – App version to display
 * @param {string}   options.imagePath  – URL for the portrait image on the right
 * @param {string[]} options.entries    – Changelog bullet points for this version
 * @param {Function} options.onDismiss  – () => void
 * @returns {HTMLDialogElement}
 */
export function createWhatsNewOverlay({
  strings,
  version,
  imagePath,
  entries,
  onDismiss,
  greeting,
}) {
  const overlay = createElement('dialog', 'whats-new-overlay');
  if (greeting) overlay.classList.add('holiday-overlay');

  const backdrop = createElement('div', 'whats-new-overlay__backdrop');
  backdrop.addEventListener('click', dismiss);

  const card = createElement('div', 'whats-new-overlay__card');

  // ── Close button ──────────────────────────────────────────────────────
  const closeBtn = createElement('button', 'whats-new-overlay__close');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', strings.whatsNew.close);
  closeBtn.append(createIcon('close', 'whats-new-overlay__close-icon'));
  closeBtn.addEventListener('click', dismiss);
  card.append(closeBtn);

  // ── Left content section ──────────────────────────────────────────────
  const leftWrapper = createElement('div', 'whats-new-overlay__left-wrapper');
  const left = createElement('div', 'whats-new-overlay__left');

  if (!greeting) {
    left.append(createElement('span', 'whats-new-overlay__badge', strings.whatsNew.badge));
  }

  const heading = createElement(
    'h2',
    'whats-new-overlay__heading',
    greeting?.heading ?? strings.whatsNew.heading,
  );
  heading.id = 'whats-new-heading';
  overlay.setAttribute('aria-labelledby', heading.id);
  left.append(heading);

  if (greeting) {
    left.append(
      createElement('p', 'holiday-overlay__message', greeting.message),
      createElement('p', 'holiday-overlay__message', greeting.wish),
      createElement('p', 'holiday-overlay__signature', greeting.signature),
    );
  } else {
    left.append(createElement('p', 'whats-new-overlay__version', `v${version}`));
  }

  // ── Changelog entries ─────────────────────────────────────────────────
  if (Array.isArray(entries) && entries.length > 0) {
    const list = createElement('ul', 'whats-new-overlay__entries');
    for (const entry of entries) {
      const li = document.createElement('li');
      li.className = 'whats-new-overlay__entry';
      li.textContent = entry;
      list.append(li);
    }
    left.append(list);
  }

  leftWrapper.append(left);

  // ── Custom Scrollbar ──────────────────────────────────────────────────
  const scrollbar = attachCustomScrollbar(leftWrapper, left, {
    top: 36,
    bottom: 32,
    right: 8,
    minThumb: 40,
  });

  // ── Right image section ───────────────────────────────────────────────
  const right = createElement('div', 'whats-new-overlay__right');

  if (imagePath) {
    const img = document.createElement('img');
    img.className = 'whats-new-overlay__image';
    img.src = imagePath;
    img.alt = '';
    img.draggable = false;
    right.append(img);
  }

  card.append(leftWrapper, right);
  overlay.append(backdrop, card);

  // ── Animate in ────────────────────────────────────────────────────────
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      overlay.classList.add('whats-new-overlay--visible');
    });
  });

  // ── Escape key to close ───────────────────────────────────────────────
  overlay.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });

  let closing = false;
  function dismiss() {
    if (closing) return;
    closing = true;
    scrollbar.dispose();
    overlay.classList.remove('whats-new-overlay--visible');
    const finish = () => {
      if (!overlay.open) return;
      overlay.close();
      overlay.remove();
    };
    overlay.addEventListener('transitionend', finish, { once: true });
    setTimeout(finish, 400);
    onDismiss?.();
  }

  return overlay;
}

export async function showHolidayGreeting(strings, { firstName, isBirthday }, today = new Date()) {
  const year = String(today.getFullYear());
  const isNewYear = today.getMonth() === 0 && today.getDate() === 1;
  const isChristmas = today.getMonth() === 11 && today.getDate() === 25;
  if (!isNewYear && !isChristmas) return;

  const seenKey = isNewYear ? 'joanium.newYearSeen' : 'joanium.christmasYear';
  if (localStorage.getItem(seenKey) === year) return;

  const card = isNewYear ? strings.newYear : strings.christmas;
  const image = isNewYear ? 'NewYear' : 'ChristmasTree';
  const greeting = createWhatsNewOverlay({
    strings,
    greeting: {
      ...card,
      message: formatText(card.message, { year }),
      heading: firstName ? formatText(card.namedHeading, { name: firstName }) : card.heading,
      wish: isBirthday ? card.birthdayWish : card.wish,
    },
    imagePath: new URL(`../../../Assets/App/${image}.webp`, import.meta.url).href,
  });
  document.body.append(greeting);
  greeting.showModal();
  await new Promise((resolve) => greeting.addEventListener('close', resolve, { once: true }));
  localStorage.setItem(seenKey, year);
}
