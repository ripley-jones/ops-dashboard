const fs = require('fs');
const { loadApp, APP_PATH, HTML_PATH } = require('./setup/loadApp');

const CSS_PATH = HTML_PATH.replace(/index\.html$/, 'style.css');

function click(document, id) {
  document.getElementById(id).dispatchEvent(new window.Event('click', { bubbles: true }));
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('theme toggle (AC-1)', () => {
  test('clicking the toggle switches <html data-theme> from dark to light and back', async () => {
    const { document } = await loadApp();
    const html = document.documentElement;
    expect(html.getAttribute('data-theme')).toBe('dark');
    click(document, 'theme-toggle');
    expect(html.getAttribute('data-theme')).toBe('light');
    click(document, 'theme-toggle');
    expect(html.getAttribute('data-theme')).toBe('dark');
  });

  test('the label names the theme you will get when you click', async () => {
    const { document } = await loadApp();
    const button = document.getElementById('theme-toggle');
    expect(button.textContent).toBe('Switch to light theme');
    click(document, 'theme-toggle');
    expect(button.textContent).toBe('Switch to dark theme');
  });
});

describe('default theme (AC-4)', () => {
  test('starts dark when nothing is stored, even if the OS prefers light', async () => {
    window.matchMedia = (query) => ({
      matches: query === '(prefers-color-scheme: light)',
      media: query,
      addEventListener() {},
      removeEventListener() {}
    });
    const { document } = await loadApp();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem('ops-theme')).toBeNull();
  });
});

describe('persistence (AC-3)', () => {
  test('clicking the toggle stores the choice', async () => {
    const { document } = await loadApp();
    click(document, 'theme-toggle');
    expect(window.localStorage.getItem('ops-theme')).toBe('light');
    click(document, 'theme-toggle');
    expect(window.localStorage.getItem('ops-theme')).toBe('dark');
  });

  test('a stored light theme is restored on load', async () => {
    window.localStorage.setItem('ops-theme', 'light');
    const { document } = await loadApp();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.getElementById('theme-toggle').textContent).toBe('Switch to dark theme');
  });

  test('a stored dark theme is restored on load', async () => {
    window.localStorage.setItem('ops-theme', 'dark');
    const { document } = await loadApp();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  test.each(['blue', '<script>alert(1)</script>', '', 'LIGHT'])(
    'an invalid stored value (%j) is ignored and the default applies',
    async (value) => {
      window.localStorage.setItem('ops-theme', value);
      const { document } = await loadApp();
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    }
  );

  test('unavailable storage does not break the page and the toggle still works', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const { document } = await loadApp();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    click(document, 'theme-toggle');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });
});

describe('colours live in CSS variables (AC-2)', () => {
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const darkBlock = css.match(/:root,\s*:root\[data-theme="dark"\]\s*\{([^}]*)\}/);
  const lightBlock = css.match(/:root\[data-theme="light"\]\s*\{([^}]*)\}/);

  function variableNames(block) {
    return (block[1].match(/--[a-z-]+(?=\s*:)/g) || []).sort();
  }

  test('app.js contains no colour literals', () => {
    const source = fs.readFileSync(APP_PATH, 'utf8');
    expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  test('style.css has a dark and a light theme block defining the same variables', () => {
    expect(darkBlock).not.toBeNull();
    expect(lightBlock).not.toBeNull();
    expect(variableNames(darkBlock).length).toBeGreaterThan(0);
    expect(variableNames(darkBlock)).toEqual(variableNames(lightBlock));
  });

  test('style.css has no colour literals outside the theme blocks', () => {
    const outside = css.replace(darkBlock[0], '').replace(lightBlock[0], '');
    expect(outside).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });

  test('every variable the stylesheet uses is defined by the theme blocks', () => {
    const defined = new Set(variableNames(darkBlock));
    const used = (css.match(/var\((--[a-z-]+)\)/g) || []).map((v) => v.slice(4, -1));
    expect(used.length).toBeGreaterThan(0);
    used.forEach((name) => expect(defined.has(name)).toBe(true));
  });
});
