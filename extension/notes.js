CFPro.createNotes = problem => {
  const { tr, element, button, disclosure, status, setStatus, extension } = CFPro;
  const { sync, onChanged } = extension.storage;
  const key = `note:${problem.id}`;
  const { details, body } = disclosure(tr("Личные заметки", "Personal notes"));

  const form = element("form", "cfpro-form cfpro-notes-form");
  const label = element("label", "cfpro-label", tr("Текст заметки (Markdown)", "Note text (Markdown)"));
  const input = element("textarea", "cfpro-input");
  input.id = "cfpro-note";
  input.rows = 6;
  input.disabled = true;
  label.htmlFor = input.id;

  const preview = element("div", "cfpro-preview");
  preview.id = "cfpro-note-preview";
  preview.hidden = true;
  const toggle = button(tr("Предпросмотр", "Preview"));
  toggle.disabled = true;
  toggle.setAttribute("aria-controls", preview.id);
  toggle.setAttribute("aria-expanded", "false");
  const save = element("input", "submit cfpro-native-submit");
  save.value = tr("Сохранить", "Save");
  save.type = "submit";
  save.disabled = true;
  const download = button(tr("Скачать .md", "Download .md"));
  download.disabled = true;
  const formats = element("div", "cfpro-actions cfpro-note-formats");
  formats.setAttribute("role", "group");
  formats.setAttribute("aria-label", tr("Форматирование Markdown", "Markdown formatting"));
  const commands = [
    ["B", tr("Жирный", "Bold"), "**", "**", "strong"],
    ["I", tr("Курсив", "Italic"), "*", "*", "em"],
    ["S", tr("Зачёркнутый", "Strikethrough"), "~~", "~~", "s"],
    ["H", tr("Заголовок", "Heading"), "## "],
    ["•", tr("Маркированный список", "Bulleted list"), "- "],
    ["</>", tr("Блок кода", "Code block"), "\x60\x60\x60\n", "\n\x60\x60\x60", "code", true],
    ["↗", tr("Ссылка", "Link"), "[", "](https://)"]
  ];
  for (const [symbol, name, before, after, tag, ownLines] of commands) {
    const control = button(symbol);
    control.title = name;
    control.setAttribute("aria-label", name);
    if (tag) control.replaceChildren(element(tag, "", symbol));
    control.addEventListener("click", () => {
      let start = input.selectionStart;
      const end = input.selectionEnd;
      let prefix = before;
      let suffix = after || "";
      if (!after) start = input.value.slice(0, start).lastIndexOf("\n") + 1;
      if (ownLines) {
        if (start > 0 && input.value[start - 1] !== "\n") prefix = "\n" + prefix;
        if (end < input.value.length && input.value[end] !== "\n") suffix += "\n";
      }
      const selection = input.value.slice(start, end);
      const selected = after ? selection : selection.replaceAll("\n", "\n" + before);
      input.setRangeText(prefix + selected + suffix, start, end);
      input.focus();
      input.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
      input.dispatchEvent(new Event("input"));
    });
    formats.append(control);
  }
  formats.hidden = true;
  const tools = element("div", "cfpro-note-tools");
  tools.append(formats, toggle);
  const editor = element("div", "cfpro-note-editor");
  editor.append(tools, input, preview);
  const actions = element("div", "cfpro-actions");
  actions.append(save, download);
  const message = status();
  const files = CFPro.createNoteFiles(problem, message);
  files.panel.hidden = true;
  const footer = element("div", "cfpro-form-footer");
  footer.append(actions, message);
  form.append(label, editor, footer, files.panel);
  body.append(form);

  let saved = "";
  let loading = false;
  let loaded = false;
  let saving = false;

  function updateSaveButton() {
    save.disabled = !loaded || saving || input.value === saved;
    download.disabled = !loaded || !input.value.trim();
  }

  function renderPreview() {
    preview.replaceChildren();
    if (input.value.trim()) preview.append(renderMarkdown(input.value));
    if (!preview.childNodes.length) preview.textContent = tr("Заметка пуста.", "The note is empty.");
  }

  async function load() {
    if (!details.open || loaded || loading) return;
    loading = true;
    setStatus(message, tr("Загрузка заметки…", "Loading note…"));
    try {
      const data = await sync.get(key);
      saved = typeof data[key] === "string" ? data[key] : "";
      input.value = saved;
      input.disabled = false;
      toggle.disabled = false;
      loaded = true;
      formats.hidden = files.panel.hidden = false;
      files.load();
      updateSaveButton();
      setStatus(message, "");
    } catch {
      setStatus(message, tr("Заметка недоступна. Сверните и снова откройте блок.", "Could not load the note. Close and reopen this section to retry."), true);
    } finally {
      loading = false;
    }
  }

  details.addEventListener("toggle", load);

  onChanged.addListener((changes, area) => {
    if (!loaded || area !== "sync" || !changes[key] || saving) return;
    const incoming = changes[key].newValue || "";
    if (input.value === saved) {
      input.value = incoming;
      if (!preview.hidden) renderPreview();
      setStatus(message, tr("Заметка обновлена.", "Note updated."));
    } else if (incoming !== saved) {
      setStatus(message, tr("Заметка изменилась в другом окне. Сохранение заменит ту версию.", "The note changed elsewhere. Saving will replace that version."));
    }
    saved = incoming;
    updateSaveButton();
  });

  input.addEventListener("input", () => {
    updateSaveButton();
    if (!saving) setStatus(message, "");
  });

  download.addEventListener("click", async () => {
    const filename = problem.id.replace(/[^\w-]+/g, "-") + ".md";
    try {
      if (!await extension.runtime.sendMessage({ type: "downloadNote", filename, text: input.value })) throw new Error();
      setStatus(message, tr("Загрузка Markdown началась.", "Markdown download started."));
    } catch {
      setStatus(message, tr("Не удалось скачать заметку. Проверьте папку в настройках CF Pro.", "Could not download note. Check the folder in CF Pro settings."), true);
    }
  });

  toggle.addEventListener("click", () => {
    const show = preview.hidden;
    if (show) renderPreview();
    preview.hidden = !show;
    formats.hidden = input.hidden = show;
    toggle.setAttribute("aria-expanded", String(show));
    toggle.textContent = show ? tr("Редактировать", "Edit") : tr("Предпросмотр", "Preview");
    if (!show) input.focus();
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (save.disabled) return;
    const text = input.value;
    const bytes = new TextEncoder().encode(key + JSON.stringify(text)).length;
    if (bytes > 8192) {
      setStatus(message, tr("Заметка превышает лимит синхронизации (8 КБ). Сократите текст.", "This note exceeds the 8 KB sync limit. Shorten the text."), true);
      return;
    }

    saving = true;
    updateSaveButton();
    setStatus(message, tr("Сохранение…", "Saving…"));
    try {
      if (text) await sync.set({ [key]: text });
      else await sync.remove(key);
      saved = text;
      setStatus(message, tr("Заметка сохранена.", "Note saved."));
    } catch {
      setStatus(message, tr("Сохранить заметку не удалось. Проверьте свободное место в хранилище браузера и повторите попытку.", "Could not save. Check available browser storage and try again."), true);
    } finally {
      saving = false;
      updateSaveButton();
    }
  });

  return details;

  function renderMarkdown(source) {
    const escape = text => text.replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);

    const renderer = new marked.Renderer();
    renderer.html = ({ text }) => escape(text);
    renderer.image = ({ text }) => escape(text);
    renderer.link = function ({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      if (!/^https?:\/\//i.test(href)) return label;
      return `<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    };
    const parsed = CFPro.parsePage(marked.parse(source, { renderer, async: false }));
    const allowed = new Set("p br hr h1 h2 h3 h4 h5 h6 strong em del a pre code blockquote ul ol li table thead tbody tr th td input".split(" "));
    const fragment = document.createDocumentFragment();
    function appendChildren(parent, target) {
      for (const node of parent.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          target.append(node.textContent);
          continue;
        }
        if (!allowed.has(node.localName)) continue;
        const child = document.createElement(node.localName);
        if (node.localName === "a" && /^https?:\/\//i.test(node.getAttribute("href") || "")) {
          child.href = node.href;
          child.target = "_blank";
          child.rel = "noopener noreferrer";
        } else if (node.localName === "input") {
          if (node.type !== "checkbox") continue;
          child.type = "checkbox";
          child.disabled = true;
          child.checked = node.checked;
        } else if (node.localName === "ol") child.start = node.start;
        else if (["th", "td"].includes(node.localName) && ["left", "center", "right"].includes(node.align)) {
          child.style.textAlign = node.align;
        }
        appendChildren(node, child);
        target.append(child);
      }
    }
    appendChildren(parsed.body, fragment);
    return fragment;
  }
};
