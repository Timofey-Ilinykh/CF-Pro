(() => {
  const { element, tr, extension, problemPage, siteUrl, status, setStatus } = CFPro;
  const storage = extension.storage.local;
  const prefix = "bookmark:";

  function readRating(page) {
    for (const tag of page.querySelectorAll("#sidebar .tag-box")) {
      const match = tag.textContent.trim().match(/^\*\s*(\d+)$/);
      if (match) return Number(match[1]);
    }
    return null;
  }

  CFPro.addBookmarkButton = (problem, title) => {
    const control = element("button", "cfpro-bookmark");
    control.type = "button";
    control.disabled = true;
    const key = prefix + problem.id;
    const icon = element("img");
    icon.alt = "";
    icon.width = icon.height = 18;
    const stylesheet = [...document.querySelectorAll('link[rel="stylesheet"]')]
      .map(link => link.href).find(href => /\/s\/\d+\/css\//.test(href));
    const assets = stylesheet ? stylesheet.replace(/\/css\/.*$/, "/images/icons/") :
      "/codeforces.org/s/16656/images/icons/";
    control.append(icon);
    let saved = false;
    function update(value) {
      saved = Boolean(value);
      icon.src = assets + (saved ? "star_yellow_24.png" : "star_gray_24.png");
      control.setAttribute("aria-pressed", String(saved));
      control.setAttribute("aria-label", tr("Сохранить задачу", "Save problem"));
      control.title = saved ? tr("Удалить из сохранённых", "Remove from saved")
        : tr("Сохранить задачу", "Save problem");
    }
    const message = status();
    message.classList.add("cfpro-bookmark-message");
    update(false);
    title.parentElement.classList.add("cfpro-bookmark-header");
    title.after(control);
    title.after(message);
    const showError = () => setStatus(message, tr("Не удалось обновить сохранённые задачи.", "Could not update saved problems."), true);
    storage.get(key).then(data => {
      update(data[key]);
      control.disabled = false;
    }, showError);
    extension.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[key]) update(changes[key].newValue);
    });
    control.addEventListener("click", async () => {
      control.disabled = true;
      try {
        if (saved) {
          await storage.remove(key);
          update(false);
        } else {
          const name = title.textContent.trim();
          const record = { name, path: location.pathname, savedAt: Date.now(), rating: readRating(document) };
          await storage.set({ [key]: record });
          update(record);
        }
        setStatus(message, "");
      } catch {
        showError();
      } finally {
        control.disabled = false;
      }
    });
  };

  CFPro.addSavedProblemsTab = (content, handle) => {
    const menus = [...document.querySelectorAll(".second-level-menu-list")];
    const profileLink = menus.flatMap(menu => [...menu.querySelectorAll("a[href]")])
      .find(link => link.origin === location.origin && /^\/profile\/[\w.-]+\/?$/.test(link.pathname));
    if (!handle && !profileLink) return;
    const menu = profileLink?.closest(".second-level-menu-list") || menus[0];
    const hash = "#cfpro-saved";
    const title = tr("Сохранённые задачи", "Saved problems");
    const link = element("a", "", title);
    const target = siteUrl(handle ? location.pathname : profileLink.pathname);
    target.hash = hash;
    link.href = target.href;
    const item = element("li", "cfpro-bookmarks-tab");
    item.append(link);
    if (menu) menu.append(item);
    else content.before(link);
    if (!handle) return;

    const logout = document.querySelector('#header a[href$="/logout"]');
    const account = logout?.parentElement.querySelector('a[href*="/profile/"]');
    const ownProfile = account?.pathname.replace(/\/$/, "").toLowerCase() === "/profile/" + handle.toLowerCase();

    const panel = element("section", "cfpro cfpro-panel cfpro-profile");
    const heading = element("h2", "cfpro-panel-title", title);
    const body = element("div", "cfpro-panel-body");
    const list = element("ol", "cfpro-problem-list");
    const message = status();
    body.append(list, message);
    panel.append(heading, body);
    content.prepend(panel);
    const lookups = new Map();
    async function lookupRating(path) {
      const response = await fetch(siteUrl(path), { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw new Error("Unavailable problem");
      const page = CFPro.parsePage(await response.text());
      if (!page.querySelector(".problem-statement")) throw new Error("Missing statement");
      return readRating(page);
    }
    async function render() {
      try {
        const data = await storage.get(null);
        const entries = Object.entries(data).filter(([key, value]) =>
          key.startsWith(prefix) && typeof value?.path === "string" && problemPage(value.path));
        entries.sort(([, a], [, b]) => b.savedAt - a.savedAt);
        list.replaceChildren();
        if (!entries.length) {
          setStatus(message, tr("Нажмите звезду в правом верхнем углу условия, чтобы сохранить задачу здесь.", "Click the star in the upper-right corner of a problem to save it here."));
          return;
        }
        const missing = [];
        for (const [, { name, path, rating }] of entries) {
          const { code, index } = problemPage(path);
          const cleanName = (name || "").replace(new RegExp("^" + index + "\\s*[.．]\\s*", "i"), "").trim();
          const cacheKey = "problem-rating:" + problemPage(path).id;
          const cached = data[cacheKey];
          const known = Number.isInteger(rating) ? rating : cached?.rating;
          const row = CFPro.problemListRow(code, cleanName, path, known);
          list.append(row);
          if (known == null && (!cached || Date.now() - cached.time > 86400000)) {
            missing.push({ row, path, cacheKey, code, cleanName });
          }
        }
        setStatus(message, "");
        for (const { row, path, cacheKey, code, cleanName } of missing) {
          if (!row.isConnected) break;
          try {
            if (!lookups.has(path)) lookups.set(path, lookupRating(path));
            const rating = await lookups.get(path);
            if (rating !== null) row.replaceWith(CFPro.problemListRow(code, cleanName, path, rating));
            await storage.set({ [cacheKey]: { rating, time: Date.now() } });
          } catch {
            lookups.delete(path);
          }
        }
      } catch {
        list.replaceChildren();
        setStatus(message, tr("Не удалось загрузить сохранённые задачи.", "Could not load saved problems."), true);
      }
    }
    function selectTab() {
      const active = location.hash === hash;
      panel.hidden = !active && !ownProfile;
      content.classList.toggle("cfpro-saved-view", active);
      if (active) {
        link.setAttribute("aria-current", "page");
      } else link.removeAttribute("aria-current");
      if (!panel.hidden) render();
    }
    content.classList.add("cfpro-profile-with-bookmarks");
    panel.classList.add("cfpro-saved-panel");
    window.addEventListener("hashchange", selectTab);
    extension.storage.onChanged.addListener((changes, area) => {
      if (!panel.hidden && area === "local" && Object.keys(changes).some(key => key.startsWith(prefix))) render();
    });
    selectTab();
    return ownProfile ? panel : null;
  };
})();
