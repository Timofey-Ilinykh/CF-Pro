CFPro.startProblemShortcuts = (problem, sidebar) => {
  const { parsePage, problemPage, siteUrl } = CFPro;
  const fromArchive = problem.submitPath === "/problemset/submit";
  const customSet = problem.roundPath.startsWith("/problemsets/");
  let destinations = [];
  let shortcutsEnabled = false;
  let pending = false;

  async function load() {
    if (!shortcutsEnabled || pending || destinations.length || document.hidden) return;
    pending = true;
    try {
      const response = await fetch(siteUrl(problem.roundPath), { cache: "no-store", signal: AbortSignal.timeout(12000) });
      if (!response.ok || new URL(response.url).origin !== location.origin) return;
      const page = parsePage(await response.text());
      destinations = readProblems(page, response.url);
    } catch {
      // The other shortcuts still work if the round page is unavailable.
    } finally {
      pending = false;
    }
  }

  function readProblems(page, responseUrl) {
    const rows = page.querySelectorAll("table.problems tr, #pageContent table tr");
    const list = new Map();
    for (const row of rows) {
      for (const anchor of row.querySelectorAll('a[href*="/problem/"]')) {
        const target = new URL(anchor.getAttribute("href"), responseUrl);
        if (target.origin !== location.origin) continue;
        const match = problemPage(target.pathname);
        if (match?.roundPath !== problem.roundPath || list.has(match.index)) continue;
        const path = fromArchive ? `/problemset/problem/${match.code.slice(0, -match.index.length)}/${match.index}` : target.pathname;
        list.set(match.index, siteUrl(path));
        break;
      }
      if (list.size === 9) break;
    }
    return [...list];
  }

  function submissionsUrl() {
    if (!fromArchive && !customSet) return siteUrl(`${problem.roundPath}/my`);
    const profile = document.querySelector('#header a[href*="/profile/"]');
    const path = profile ? new URL(profile.href).pathname.match(/^\/profile\/([\w.-]+)\/?$/) : null;
    if (path) return siteUrl(`/submissions/${path[1]}`);
    return siteUrl(`${customSet ? problem.roundPath : "/problemset"}/status?my=on`);
  }

  document.addEventListener("keydown", event => {
    if (!shortcutsEnabled || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.isComposing || event.defaultPrevented) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, select, textarea, [role="textbox"]'))) return;

    const digit = event.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1] || (/^[1-9]$/.test(event.key) ? event.key : null);
    if (digit) {
      const destination = destinations[Number(digit) - 1];
      if (!destination) return;
      const [index, url] = destination;
      event.preventDefault();
      if (index !== problem.index) location.assign(url.href);
    } else if (event.code === "KeyS" || event.key.toLowerCase() === "s") {
      event.preventDefault();
      if (sidebar) {
        const field = sidebar.editor.disabled || !sidebar.editor.getClientRects().length
          ? sidebar.file : sidebar.editor;
        field.focus();
      } else location.assign(siteUrl(problem.submitPath).href);
    } else if (event.code === "KeyM" || event.key.toLowerCase() === "m") {
      event.preventDefault();
      location.assign(submissionsUrl().href);
    }
  });

  document.addEventListener("visibilitychange", load);
  CFProSettings.observeToggle("shortcuts", enabled => {
    shortcutsEnabled = enabled;
    if (shortcutsEnabled) sidebar?.editor.setAttribute("aria-keyshortcuts", "Alt+S");
    else sidebar?.editor.removeAttribute("aria-keyshortcuts");

    load();
  });
};
