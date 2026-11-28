(() => {
  const { element, tr, extension, problemPage, siteUrl, status, setStatus } = CFPro;
  const storage = extension.storage.local;
  const prefix = "bookmark:";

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
          const record = { name, path: location.pathname, savedAt: Date.now() };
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
    const list = element("ul", "cfpro-problem-list");
    const message = status();
    body.append(list, message);
    panel.append(heading, body);
    content.prepend(panel);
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
        for (const [, { name, path }] of entries) {
          const row = element("li");
          const code = problemPage(path).code;
          const problemLink = element("a", "", name || code);
          problemLink.href = siteUrl(path).href;
          row.append(problemLink);
          list.append(row);
        }
        setStatus(message, "");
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
