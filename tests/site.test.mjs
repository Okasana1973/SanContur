import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile, stat } from 'node:fs/promises';

const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

/* Проверяем состояния реального app.js без внешней сети и реальных заявок.
   Эта небольшая модель DOM не проверяет CSS и не заменяет проверку браузером. */
function fixture({ endpoint = '', fetchImpl } = {}) {
  const listeners = new Map();
  let focused = null;
  let requests = 0;
  let resets = 0;
  const classList = () => {
    const values = new Set();
    return {
      add: value => values.add(value), remove: value => values.delete(value),
      toggle: (value, force) => force ? values.add(value) : values.delete(value),
      contains: value => values.has(value)
    };
  };
  const makeElement = id => ({
    id, value: '', checked: false, hidden: true, textContent: '', className: '',
    classList: classList(), style: { setProperty() {} }, attributes: new Map(),
    addEventListener(type, callback) { listeners.set(`${id}:${type}`, callback); },
    setAttribute(name, value) { this.attributes.set(name, value); },
    removeAttribute(name) { this.attributes.delete(name); },
    focus() { focused = id; }
  });
  const fields = Object.fromEntries(['name', 'phone', 'city', 'object', 'service', 'message', 'consent', 'website'].map(id => [id, makeElement(id)]));
  fields.phone.value = '8 (900) 000-00-00';
  fields.city.value = 'Орск';
  fields.object.value = 'Квартира';
  fields.consent.checked = true;
  fields.name.value = 'Тест';
  const elements = Object.fromEntries(['form-status', 'preview-note', 'phone-error', 'city-error', 'object-error', 'consent-error', 'submit', 'submit-label'].map(id => [id, makeElement(id)]));
  elements['preview-note'].hidden = false;
  const form = makeElement('inquiry-form');
  form.elements = fields;
  form.querySelector = selector => selector === '[type="submit"]' ? elements.submit : elements['submit-label'];
  form.reset = () => { resets++; Object.values(fields).forEach(field => { field.value = ''; field.checked = false; }); };
  const root = { classList: classList(), scrollHeight: 900 };
  const document = {
    documentElement: root, body: { classList: classList() },
    getElementById: id => id === 'inquiry-form' ? form : elements[id] || null,
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}
  };
  const window = {
    SANKONTUR_CONFIG: { inquiryEndpoint: endpoint },
    location: { href: 'https://sankontur.example/site/' },
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    innerWidth: 1280, innerHeight: 900, scrollY: 0, addEventListener() {}
  };
  const context = vm.createContext({
    document, window, URL, Date, AbortController, setTimeout, clearTimeout,
    requestAnimationFrame: callback => callback(), CSS: { supports: () => true },
    HTMLDetailsElement: class {},
    fetch: async (...args) => { requests++; return fetchImpl ? fetchImpl(...args) : { ok: true, json: async () => ({ ok: true }) }; }
  });
  vm.runInContext(source, context, { timeout: 1500 });
  return {
    fields, elements, form,
    submit: () => listeners.get('inquiry-form:submit')({ preventDefault() {} }),
    input: name => listeners.get(`${name}:${['object', 'consent'].includes(name) ? 'change' : 'input'}`)?.(),
    blurPhone: () => listeners.get('phone:blur')(),
    get requests() { return requests; }, get resets() { return resets; }, get focused() { return focused; }
  };
}

test('без получателя форма не выполняет запрос и не сообщает об успехе', async () => {
  const f = fixture(); await f.submit();
  assert.equal(f.requests, 0);
  assert.match(f.elements['form-status'].textContent, /заявка не отправлена/);
  assert.equal(f.resets, 0);
});

test('пустые обязательные поля останавливают отправку и получают ошибки', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry' });
  f.fields.phone.value = ''; f.fields.city.value = ' '; f.fields.object.value = ''; f.fields.consent.checked = false;
  await f.submit();
  assert.equal(f.requests, 0); assert.equal(f.focused, 'phone');
  for (const name of ['phone', 'city', 'object', 'consent']) assert.equal(f.elements[`${name}-error`].hidden, false);
});

test('без места обработки запрос блокируется и фокус переходит к выбору объекта', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry' });
  f.fields.object.value = ''; await f.submit();
  assert.equal(f.requests, 0); assert.equal(f.focused, 'object');
  assert.equal(f.elements['object-error'].hidden, false);
  f.fields.object.value = 'Участок / сад'; f.input('object');
  assert.equal(f.elements['object-error'].hidden, true);
  await f.submit(); assert.equal(f.requests, 1);
});

test('каждый допустимый тип объекта передаётся в заявку без подмены', async () => {
  for (const object of ['Квартира', 'Частный дом', 'Участок / сад', 'Другой объект']) {
    let payload;
    const f = fixture({ endpoint: 'https://receiver.example/inquiry', fetchImpl: async (url, options) => {
      payload = JSON.parse(options.body); return { ok: true, json: async () => ({ ok: true }) };
    } });
    f.fields.object.value = object; await f.submit();
    assert.equal(f.requests, 1); assert.equal(payload.object, object);
  }
});

test('неизвестный тип объекта не проходит проверку', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry' });
  f.fields.object.value = 'неизвестное значение'; await f.submit();
  assert.equal(f.requests, 0); assert.equal(f.focused, 'object');
});

test('ошибка поля снимается после изменения', async () => {
  const f = fixture(); f.fields.phone.value = '123'; await f.submit();
  assert.equal(f.fields.phone.attributes.get('aria-invalid'), 'true');
  f.fields.phone.value = '+7 900 000 00 00'; f.input('phone');
  assert.equal(f.elements['phone-error'].hidden, true);
  assert.equal(f.fields.phone.attributes.has('aria-invalid'), false);
});

test('буквы в номере не принимаются даже при десяти цифрах', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry' });
  f.fields.phone.value = 'телефон 9000000000'; await f.submit();
  assert.equal(f.requests, 0); assert.equal(f.focused, 'phone');
});

test('телефон форматируется после ухода из поля', () => {
  const f = fixture(); f.fields.phone.value = '89000000000'; f.blurPhone();
  assert.equal(f.fields.phone.value, '+7 (900) 000-00-00');
});

test('без согласия запрос не отправляется', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry' });
  f.fields.consent.checked = false; await f.submit();
  assert.equal(f.requests, 0); assert.equal(f.focused, 'consent');
});

test('небезопасный HTTP-адрес не используется для отправки', async () => {
  const f = fixture({ endpoint: 'http://receiver.example/inquiry' }); await f.submit();
  assert.equal(f.requests, 0); assert.match(f.elements['form-status'].textContent, /не отправлена/);
});

test('заполненное spam-поле блокирует запрос', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry' });
  f.fields.website.value = 'spam'; await f.submit();
  assert.equal(f.requests, 0); assert.equal(f.elements['form-status'].className, 'form-status is-error');
});

test('успех требует явного подтверждения обработчика и передаёт нормализованный телефон', async () => {
  let request;
  const f = fixture({ endpoint: 'https://receiver.example/inquiry', fetchImpl: async (url, options) => {
    request = { url, options }; return { ok: true, json: async () => ({ ok: true }) };
  } });
  await f.submit();
  const payload = JSON.parse(request.options.body);
  assert.equal(payload.phone, '+79000000000'); assert.equal(payload.consent, true);
  assert.equal(request.options.credentials, 'omit');
  assert.equal(f.resets, 1); assert.equal(f.elements['form-status'].className, 'form-status is-success');
  assert.equal(f.elements.submit.disabled, false);
});

test('HTTP 200 без ok:true не выдаётся за принятую заявку', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry', fetchImpl: async () => ({ ok: true, json: async () => ({}) }) });
  await f.submit();
  assert.equal(f.resets, 0); assert.equal(f.fields.city.value, 'Орск');
  assert.equal(f.elements['form-status'].className, 'form-status is-error');
});

test('ошибка сети оставляет данные в форме и снимает блокировку кнопки', async () => {
  const f = fixture({ endpoint: 'https://receiver.example/inquiry', fetchImpl: async () => { throw new Error('offline'); } });
  await f.submit();
  assert.equal(f.resets, 0); assert.equal(f.fields.city.value, 'Орск');
  assert.equal(f.elements.submit.disabled, false); assert.equal(f.form.attributes.has('aria-busy'), false);
});

test('повторное нажатие во время запроса не создаёт вторую заявку', async () => {
  let resolve;
  const f = fixture({ endpoint: 'https://receiver.example/inquiry', fetchImpl: () => new Promise(done => { resolve = done; }) });
  const first = f.submit(); await f.submit();
  assert.equal(f.requests, 1); assert.equal(f.elements.submit.disabled, true);
  resolve({ ok: true, json: async () => ({ ok: true }) }); await first;
  assert.equal(f.resets, 1);
});

test('локальные ресурсы и цели якорных ссылок существуют', async () => {
  const files = new Set([...html.matchAll(/(?:src|href)="([^"#]+)"/g)].map(match => match[1].split('#')[0]));
  for (const file of files) {
    if (/^(?:https?:|mailto:|tel:|data:)/.test(file)) continue;
    assert.equal((await stat(new URL(`../${file}`, import.meta.url))).isFile(), true, file);
  }
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size, 'повторяющиеся ID');
  for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(anchor), anchor);
});

test('услуги из прайса и карточек соответствуют вариантам в форме', () => {
  const select = html.match(/<select id="service"[\s\S]*?<\/select>/)[0];
  const options = [...select.matchAll(/<option[^>]*>([^<]+)<\/option>/g)].map(match => match[1]);
  for (const [, value] of html.matchAll(/data-service="([^"]+)"/g)) assert.ok(options.includes(value), value);
});
