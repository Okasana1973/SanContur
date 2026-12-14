(() => {
  'use strict';

  const config = window.SANKONTUR_CONFIG || {};
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.getElementById('header');
  const menuToggle = document.querySelector('.menu-toggle');
  const mobileNav = document.getElementById('mobile-nav');
  const form = document.getElementById('inquiry-form');

  function setText(selector, value) {
    if (!value) return;
    document.querySelectorAll(selector).forEach(element => { element.textContent = value; });
  }

  setText('[data-year]', new Date().getFullYear());
  setText('[data-legal-name]', config.legalName);
  setText('[data-inn]', config.inn ? `ИНН ${config.inn}` : '');
  setText('[data-registration]', config.registrationNumber ? `ОГРН / ОГРНИП ${config.registrationNumber}` : '');
  if (config.legalAddress) {
    document.querySelectorAll('[data-address]').forEach(element => {
      element.textContent = config.legalAddress;
      element.hidden = false;
    });
  }
  if (config.phone && /^\+?[\d\s()\-]+$/.test(config.phone)) {
    document.querySelectorAll('[data-phone]').forEach(element => {
      element.textContent = config.phoneDisplay || config.phone;
      element.hidden = false;
    });
  }
  if (config.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.email)) {
    document.querySelectorAll('[data-email]').forEach(element => {
      element.href = `mailto:${config.email}`;
      element.textContent = config.email;
      element.hidden = false;
    });
    document.querySelectorAll('.privacy-contact-placeholder').forEach(element => { element.hidden = true; });
  }

  /* Только реальные отзывы, предоставленные владельцем и согласованные с клиентами. */
  const reviewsList = document.getElementById('reviews-list');
  const reviewsPlaceholder = document.getElementById('reviews-placeholder');
  const reviews = Array.isArray(config.reviews)
    ? config.reviews.filter(review => review && typeof review.text === 'string' && review.text.trim() && typeof review.author === 'string' && review.author.trim())
    : [];
  if (reviewsList && reviews.length) {
    reviews.slice(0, 6).forEach(review => {
      const card = document.createElement('figure');
      card.className = 'review-card';
      const quote = document.createElement('blockquote');
      quote.textContent = review.text;
      const author = document.createElement('figcaption');
      author.textContent = review.author + (typeof review.city === 'string' && review.city.trim() ? ` · ${review.city}` : '');
      card.append(quote, author);
      reviewsList.append(card);
    });
    reviewsList.hidden = false;
    if (reviewsPlaceholder) reviewsPlaceholder.hidden = true;
  }

  function setMenu(open, restoreFocus = false) {
    if (!menuToggle || !mobileNav) return;
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    mobileNav.hidden = !open;
    document.body.classList.toggle('menu-open', open);
    if (open) mobileNav.querySelector('a')?.focus({ preventScroll: true });
    if (!open && restoreFocus) menuToggle.focus({ preventScroll: true });
  }

  menuToggle?.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
  mobileNav?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', event => {
    if (menuToggle?.getAttribute('aria-expanded') !== 'true') return;
    if (event.key === 'Escape') { setMenu(false, true); return; }
    if (event.key !== 'Tab') return;
    const controls = [menuToggle, ...mobileNav.querySelectorAll('a')];
    const current = controls.indexOf(document.activeElement);
    if (event.shiftKey && current <= 0) {
      event.preventDefault(); controls.at(-1).focus();
    } else if (!event.shiftKey && current === controls.length - 1) {
      event.preventDefault(); menuToggle.focus();
    }
  });

  document.querySelectorAll('[data-service], [data-object]').forEach(link => {
    link.addEventListener('click', () => {
      if (!form) return;
      if (link.dataset.service) form.elements.service.value = link.dataset.service;
      if (link.dataset.object) {
        form.elements.object.value = link.dataset.object;
        clearError('object');
      }
    });
  });
  document.querySelectorAll('[data-open-faq]').forEach(link => {
    link.addEventListener('click', () => {
      const item = document.getElementById(link.dataset.openFaq);
      if (item instanceof HTMLDetailsElement) item.open = true;
    });
  });

  /* Контент остаётся виден без JavaScript и при отсутствии IntersectionObserver. */
  if ('IntersectionObserver' in window && !reducedMotion.matches) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    document.querySelectorAll('.step[data-reveal]').forEach((step, index) => {
      step.style.setProperty('--reveal-delay', `${(index % 4) * 40}ms`);
    });
    document.querySelectorAll('[data-reveal]').forEach(element => revealObserver.observe(element));
    root.classList.add('motion-ready');
  }

  const progressBar = document.querySelector('.reading-progress');
  const hero = document.querySelector('.hero');
  const heroImage = document.querySelector('.hero-image');
  const story = document.querySelector('.story');
  const homeScene = document.querySelector('.story-scene-home');
  const gardenScene = document.querySelector('.story-scene-garden');
  const storyTrack = document.querySelector('.story-track > span');
  const storyPosition = document.querySelector('.story-position');
  const homePhoto = homeScene?.querySelector('img');
  const gardenPhoto = gardenScene?.querySelector('img');
  const homeContent = homeScene?.querySelector('.scene-content');
  const gardenContent = gardenScene?.querySelector('.scene-content');
  const homeCaption = homeScene?.querySelector('.scene-caption');
  const gardenCaption = gardenScene?.querySelector('.scene-caption');
  let storyEnabled = false;
  let scheduled = false;
  let activeScene = null;

  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const ease = value => value * value * (3 - 2 * value);

  function setActiveScene(index) {
    if (activeScene === index) return;
    activeScene = index;
    [homeScene, gardenScene].forEach((scene, sceneIndex) => {
      if (!scene) return;
      const active = index === null || index === sceneIndex;
      scene.classList.toggle('is-active', active);
      scene.inert = !active;
      scene.setAttribute('aria-hidden', String(!active));
    });
    if (storyPosition) storyPosition.textContent = index === 1 ? '03 / 03' : '02 / 03';
  }

  function configureMotion() {
    storyEnabled = Boolean(story && !reducedMotion.matches && window.innerHeight >= 500 && CSS.supports('position', 'sticky'));
    root.classList.toggle('scroll-story', storyEnabled);
    if (!storyEnabled) {
      [homeScene, gardenScene, homePhoto, gardenPhoto, homeContent, gardenContent, homeCaption, gardenCaption, heroImage].forEach(element => {
        if (element) { element.style.opacity = ''; element.style.transform = ''; element.style.visibility = ''; }
      });
      setActiveScene(null);
    }
    if (reducedMotion.matches) root.classList.remove('motion-ready');
    requestFrame();
  }

  function renderScroll() {
    scheduled = false;
    const scrollY = window.scrollY;
    const viewport = window.innerHeight;
    const total = document.documentElement.scrollHeight - viewport;
    if (progressBar) progressBar.style.transform = `scaleX(${total > 0 ? clamp(scrollY / total) : 0})`;
    header?.classList.toggle('is-scrolled', scrollY > 32);
    if (!reducedMotion.matches && hero && heroImage && scrollY < hero.offsetHeight + viewport) {
      const amount = clamp(scrollY / hero.offsetHeight);
      heroImage.style.transform = `translate3d(0, ${amount * 45}px, 0) scale(${1.025 + amount * 0.025})`;
    }
    if (!storyEnabled || !story || !homeScene || !gardenScene) return;
    const bounds = story.getBoundingClientRect();
    if (bounds.bottom < -viewport || bounds.top > viewport * 2) return;
    const amount = clamp(-bounds.top / Math.max(1, story.offsetHeight - viewport));
    const mix = ease(clamp((amount - 0.34) / 0.3));
    gardenScene.style.opacity = String(mix);
    gardenScene.style.visibility = mix > 0 ? 'visible' : 'hidden';
    const outgoing = 1 - clamp(mix * 2);
    const incoming = clamp((mix - 0.5) * 2);
    if (homeContent) {
      homeContent.style.opacity = String(outgoing);
      homeContent.style.transform = `translate3d(0, ${-25 * (1 - outgoing)}px, 0)`;
    }
    if (gardenContent) {
      gardenContent.style.opacity = String(incoming);
      gardenContent.style.transform = `translate3d(0, ${25 * (1 - incoming)}px, 0)`;
    }
    if (homeCaption) homeCaption.style.opacity = String(outgoing);
    if (gardenCaption) gardenCaption.style.opacity = String(incoming);
    if (homePhoto) homePhoto.style.transform = `scale(${1.025 + amount * 0.055})`;
    if (gardenPhoto) gardenPhoto.style.transform = `scale(${1.07 - amount * 0.045})`;
    if (storyTrack) storyTrack.style.transform = `scaleX(${amount})`;
    setActiveScene(mix >= 0.5 ? 1 : 0);
  }

  function requestFrame() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(renderScroll); }
  }
  window.addEventListener('scroll', requestFrame, { passive: true });
  window.addEventListener('resize', () => {
    if (window.innerWidth > 960 && menuToggle?.getAttribute('aria-expanded') === 'true') setMenu(false);
    configureMotion();
  }, { passive: true });
  window.addEventListener('pageshow', requestFrame);
  reducedMotion.addEventListener('change', configureMotion);
  configureMotion();

  if (!form) return;
  const status = document.getElementById('form-status');
  const submit = form.querySelector('[type="submit"]');
  const submitLabel = form.querySelector('.submit-label');
  const previewNote = document.getElementById('preview-note');
  let submitting = false;

  function endpointURL(value) {
    if (!value || typeof value !== 'string') return null;
    try {
      const url = new URL(value, window.location.href);
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
      if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null;
      if (url.username || url.password) return null;
      return url.href;
    } catch { return null; }
  }
  const endpoint = endpointURL(config.inquiryEndpoint);
  if (endpoint && previewNote) previewNote.hidden = true;

  function normalisePhone(value) {
    if (!/^[+\d\s()\-–]+$/.test(value.trim())) return null;
    const digits = value.replace(/\D/g, '');
    if (digits.length === 10) return `+7${digits}`;
    if (digits.length === 11 && /^[78]/.test(digits)) return `+7${digits.slice(1)}`;
    return null;
  }

  function clearError(name) {
    const field = form.elements[name];
    field?.removeAttribute('aria-invalid');
    const message = document.getElementById(`${name}-error`);
    if (message) { message.hidden = true; message.textContent = ''; }
  }

  function showError(name, message) {
    const field = form.elements[name];
    field?.setAttribute('aria-invalid', 'true');
    const element = document.getElementById(`${name}-error`);
    if (element) { element.textContent = message; element.hidden = false; }
  }

  function showStatus(message, type) {
    status.textContent = message;
    status.className = `form-status is-${type}`;
  }

  ['phone', 'city', 'object', 'consent'].forEach(name => {
    form.elements[name].addEventListener(['object', 'consent'].includes(name) ? 'change' : 'input', () => clearError(name));
  });

  form.elements.phone.addEventListener('blur', () => {
    const number = normalisePhone(form.elements.phone.value);
    if (!number) return;
    const digits = number.slice(2);
    form.elements.phone.value = `+7 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`;
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitting) return;
    ['phone', 'city', 'object', 'consent'].forEach(clearError);
    status.textContent = '';
    const phone = normalisePhone(form.elements.phone.value);
    let firstInvalid = null;
    if (!phone) {
      showError('phone', 'Укажите телефон: 10 цифр или номер с +7 / 8.');
      firstInvalid = form.elements.phone;
    }
    const city = form.elements.city.value.trim();
    if (city.length < 2) {
      showError('city', 'Укажите город или населённый пункт.');
      firstInvalid ||= form.elements.city;
    }
    const object = form.elements.object.value;
    if (!['Квартира', 'Частный дом', 'Участок / сад', 'Другой объект'].includes(object)) {
      showError('object', 'Выберите, где нужна обработка: квартира, дом, участок или другой объект.');
      firstInvalid ||= form.elements.object;
    }
    if (!form.elements.consent.checked) {
      showError('consent', 'Для отправки требуется ваше согласие на обработку данных.');
      firstInvalid ||= form.elements.consent;
    }
    if (firstInvalid) { firstInvalid.focus(); return; }
    if (form.elements.website.value) {
      showStatus('Не удалось отправить форму. Обновите страницу и попробуйте ещё раз.', 'error');
      return;
    }
    if (!endpoint) {
      showStatus('Поля заполнены верно. Это предварительная версия сайта: заявка не отправлена, приём обращений ещё не подключён.', 'preview');
      status.focus({ preventScroll: true });
      return;
    }

    const payload = {
      name: form.elements.name.value.trim(), phone, city,
      object,
      service: form.elements.service.value,
      message: form.elements.message.value.trim(),
      consent: true,
      consentVersion: '2026-12-14',
      website: ''
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    submitting = true;
    submit.disabled = true;
    submit.classList.add('is-loading');
    submitLabel.textContent = 'Отправляем…';
    form.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload), signal: controller.signal,
        credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin'
      });
      let result;
      try { result = await response.json(); } catch { throw new Error('UNCONFIRMED'); }
      if (!response.ok || result?.ok !== true) throw new Error(response.status === 429 ? 'RATE_LIMIT' : 'UNCONFIRMED');
      form.reset();
      showStatus('Заявка принята. Свяжемся с вами по указанному телефону и обсудим задачу.', 'success');
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'Не получили подтверждение приёма. Данные остались в форме. Попробуйте отправить заявку позже.'
        : error.message === 'RATE_LIMIT'
          ? 'Слишком много попыток отправки. Подождите немного и попробуйте снова.'
          : 'Не удалось подтвердить приём заявки. Данные остались в форме. Попробуйте отправить заявку ещё раз.';
      showStatus(message, 'error');
    } finally {
      clearTimeout(timer);
      submitting = false;
      submit.disabled = false;
      submit.classList.remove('is-loading');
      submitLabel.textContent = 'Оставить заявку';
      form.removeAttribute('aria-busy');
      status.focus({ preventScroll: true });
    }
  });
})();
