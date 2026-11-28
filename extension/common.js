globalThis.CFPro = (() => {
  const requestedLocale = new URL(location.href).searchParams.get("locale");
  const locale = requestedLocale || document.documentElement.lang || "en";
  const extension = globalThis.browser ?? globalThis.chrome;

  function tr(ru, en) {
    return /^ru\b/i.test(locale) ? ru : en;
  }

  function element(tag, className = "", text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text) {
    const node = element("button", "cfpro-button", text);
    node.type = "button";
    return node;
  }

  function disclosure(title) {
    const details = element("details", "cfpro-panel");
    const summary = element("summary", "cfpro-panel-title");
    const arrow = element("span", "", "→ ");
    arrow.setAttribute("aria-hidden", "true");
    summary.append(arrow, title);
    const body = element("div", "cfpro-panel-body");
    details.append(summary, body);
    return { details, body };
  }

  function status() {
    const node = element("p", "cfpro-status");
    node.setAttribute("role", "status");
    return node;
  }

  function setStatus(node, text, error = false) {
    node.classList.toggle("cfpro-error", error);
    node.textContent = text;
  }

  function problemPage(path) {
    const standard = path.match(/^\/(?:problemset\/problem\/(\d+)|((?:edu\/course\/\d+\/lesson\/\d+\/\d+\/practice\/contest|group\/[\w-]+\/contest|contest|gym)\/(\d+))\/problem)\/([a-z0-9]+)\/?$/i);
    if (standard) {
      const [, archiveId, contestPath, contestId, index] = standard;
      const id = archiveId || contestId;
      return {
        id: `contest:${id}:${index.toUpperCase()}`,
        index: index.toUpperCase(),
        code: id + index.toUpperCase(),
        roundPath: contestPath ? `/${contestPath}` : `/contest/${id}`,
        submitPath: contestPath ? `/${contestPath}/submit` : "/problemset/submit"
      };
    }

    const custom = path.match(/^\/problemsets\/([\w-]+)\/problem\/(?:(\d+)\/)?([a-z0-9]+)\/?$/i);
    if (!custom) return null;
    const [, set, section, rawIndex] = custom;
    const index = rawIndex.toUpperCase();
    return {
      id: `problemset:${set}:${section || ""}:${index}`,
      index,
      code: (section || "") + index,
      roundPath: `/problemsets/${set}`,
      submitPath: `/problemsets/${set}/submit`
    };
  }

  function parsePage(html) {
    return new DOMParser().parseFromString(html, "text/html");
  }

  function siteUrl(path) {
    const target = new URL(path, location.href);
    const source = new URLSearchParams(location.search);
    for (const preference of ["locale", "mobile"]) {
      const value = source.get(preference);
      if (value && !target.searchParams.has(preference)) target.searchParams.set(preference, value);
    }
    return target;
  }

  function problemListRow(code, name, path, rating) {
    const row = element("li");
    const label = name ? code + " — " + name : code;
    if (path) {
      const link = element("a", "", label);
      link.href = siteUrl(path).href;
      row.append(link);
    } else row.append(label);
    if (Number.isInteger(rating)) row.append(element("small", "", "★ " + rating));
    return row;
  }

  return { tr, element, button, disclosure, status, setStatus, problemPage, problemListRow, parsePage, siteUrl, extension };
})();
