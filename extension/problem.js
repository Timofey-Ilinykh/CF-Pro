(() => {
  const { element, problemPage, createNotes, setupSidebarSubmit } = CFPro;

  const captions = document.querySelectorAll("#sidebar .sidebox > .caption.titled");
  let referenceCaption;
  for (const caption of captions) {
    const panel = caption.parentElement;
    const title = caption.textContent.trim().replace(/^→\s*/, "").trim();
    if (/^(Последние посылки|Last submissions)$/i.test(title)) referenceCaption = caption;
    if (!panel.querySelector(".tag-box") && !/^(Теги задачи|Problem tags)$/i.test(title)) continue;
    referenceCaption ??= caption;
    panel.classList.add("cfpro-tags-panel");
    const toggle = element("button", "cfpro-tag-toggle", caption.firstChild.textContent.trim());
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    caption.firstChild.replaceWith(toggle);
    toggle.addEventListener("click", () => {
      const open = panel.classList.toggle("cfpro-tags-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  const problem = problemPage(location.pathname);
  const statement = document.querySelector("#pageContent .problem-statement:not(.rendered-preview), .problemindexholder .problem-statement");
  if (!statement || !problem) return;
  const title = statement.querySelector(".header > .title");
  if (title) CFPro.addBookmarkButton(problem, title);

  const tools = element("div", "cfpro cfpro-problem-tools");
  if (referenceCaption) {
    const style = getComputedStyle(referenceCaption);
    tools.style.setProperty("--cfpro-caption-size", style.fontSize);
    tools.style.setProperty("--cfpro-caption-weight", style.fontWeight);
    tools.style.setProperty("--cfpro-caption-family", style.fontFamily);
  }
  tools.hidden = true;
  statement.after(tools);
  CFProSettings.observeToggle("showNotes", enabled => {
    if (enabled && !tools.firstElementChild) tools.append(createNotes(problem));
    tools.hidden = !enabled;
  });
  CFPro.startProblemShortcuts(problem, setupSidebarSubmit(problem));
})();
