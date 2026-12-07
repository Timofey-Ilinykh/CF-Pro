CFPro.createNotes = problem => {
  const { tr, element, button, status, setStatus, extension } = CFPro;
  const { sync, onChanged } = extension.storage;
  const key = `note:${problem.id}`;
  const panel = element("section", "cfpro-notes");
  const heading = element("h2", "cfpro-panel-title", tr("Личные заметки", "Personal notes"));
  heading.id = "cfpro-notes-title";
  panel.setAttribute("aria-labelledby", heading.id);

  if (!document.getElementById("cfpro-katex-css")) {
    // Load the stylesheet by its extension URL so Chromium also resolves the bundled fonts there.
    const stylesheet = element("link");
    stylesheet.id = "cfpro-katex-css";
    stylesheet.rel = "stylesheet";
    stylesheet.href = extension.runtime.getURL("vendor/katex/katex.min.css");
    document.head.append(stylesheet);
  }

  const form = element("form", "cfpro-form cfpro-notes-form");
  const input = element("textarea", "cfpro-input");
  input.id = "cfpro-note";
  input.rows = 5;
  input.disabled = true;
  input.hidden = true;
  input.setAttribute("aria-label", tr("Текст заметки (Markdown)", "Note text (Markdown)"));
  input.placeholder = tr("Запишите идею или план решения", "Write an idea or outline a solution");

  const preview = element("div", "cfpro-preview");
  preview.id = "cfpro-note-preview";
  const toggle = button(tr("Редактировать", "Edit"));
  toggle.disabled = true;
  toggle.setAttribute("aria-controls", preview.id);
  toggle.setAttribute("aria-expanded", "true");
  const save = element("input", "submit cfpro-native-submit");
  save.value = tr("Сохранить", "Save");
  save.type = "submit";
  save.disabled = true;
  const download = element("input", "submit cfpro-native-submit");
  download.type = "button";
  download.value = tr("Скачать .md", "Download .md");
  download.disabled = true;
  const importButton = element("input", "submit cfpro-native-submit");
  importButton.type = "button";
  importButton.value = tr("Загрузить .md", "Import .md");
  importButton.disabled = true;
  const markdownFile = element("input");
  markdownFile.type = "file";
  markdownFile.accept = ".md";
  markdownFile.hidden = true;
  const formats = element("div", "cfpro-actions cfpro-note-formats");
  formats.hidden = true;
  formats.setAttribute("role", "group");
  formats.setAttribute("aria-label", tr("Форматирование Markdown", "Markdown formatting"));
  const commands = [
    ["B", tr("Жирный", "Bold"), "**", "**", "strong"],
    ["I", tr("Курсив", "Italic"), "*", "*", "em"],
    ["S", tr("Зачёркнутый", "Strikethrough"), "~~", "~~", "s"],
    ["H", tr("Заголовок", "Heading"), "## "],
    ["•", tr("Маркированный список", "Bulleted list"), "- "],
    ["</>", tr("Блок кода", "Code block"), "\x60\x60\x60\n", "\n\x60\x60\x60", "code", true],
    ["$…$", tr("Формула в строке", "Inline math"), "$", "$"],
    ["$$…$$", tr("Формула отдельным блоком", "Display math"), "$$\n", "\n$$", null, true],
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
  formats.querySelectorAll("button").forEach(control => { control.disabled = true; });
  const tools = element("div", "cfpro-note-tools");
  tools.append(formats, toggle);
  const editor = element("div", "cfpro-note-editor");
  editor.append(tools, input, preview);
  const actions = element("div", "cfpro-actions cfpro-note-actions");
  actions.append(save, download, importButton);
  const message = status();
  const retry = button(tr("Загрузить снова", "Try again"));
  retry.hidden = true;
  const footer = element("div", "cfpro-form-footer");
  footer.append(actions, message, retry);
  form.append(editor, footer, markdownFile);
  panel.append(heading, form);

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
    if (loaded || loading) return;
    loading = true;
    retry.disabled = true;
    setStatus(message, tr("Загрузка заметки…", "Loading note…"));
    try {
      const data = await sync.get(key);
      saved = typeof data[key] === "string" ? data[key] : "";
      input.value = saved;
      renderPreview();
      input.disabled = false;
      toggle.disabled = false;
      loaded = true;
      if (document.activeElement === retry) toggle.focus({ preventScroll: true });
      retry.hidden = true;
      formats.querySelectorAll("button").forEach(control => { control.disabled = false; });
      importButton.disabled = false;
      updateSaveButton();
      setStatus(message, "");
    } catch {
      setStatus(message, tr("Не удалось загрузить заметку.", "Could not load the note."), true);
      retry.hidden = false;
    } finally {
      loading = false;
      retry.disabled = false;
    }
  }

  retry.addEventListener("click", load);
  load();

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

  importButton.addEventListener("click", () => markdownFile.click());
  markdownFile.addEventListener("change", async () => {
    const file = markdownFile.files[0];
    markdownFile.value = "";
    if (!file) return;
    if (!/\.md$/i.test(file.name)) {
      setStatus(message, tr("Выберите файл .md.", "Choose a .md file."), true);
      return;
    }

    importButton.disabled = true;
    try {
      const text = await file.text();
      if (input.value !== saved && !window.confirm(tr(
        "Заменить несохранённый текст содержимым файла?",
        "Replace the unsaved text with the file contents?"
      ))) return;
      input.value = text;
      updateSaveButton();
      if (!preview.hidden) renderPreview();
      const statusText = input.value === saved
        ? tr("Этот текст уже сохранён.", "This text is already saved.")
        : tr("Файл загружен. Нажмите «Сохранить», чтобы сохранить заметку.", "File loaded. Select Save to save the note.");
      setStatus(message, statusText);
    } catch {
      setStatus(message, tr("Не удалось прочитать файл .md.", "Could not read the .md file."), true);
    } finally {
      importButton.disabled = false;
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

  return panel;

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
    const formulas = [];
    // Keep formula sources out of the HTML. Render them after copying the allowed Markdown nodes.
    function mathPlaceholder(token) {
      const index = formulas.push(token) - 1;
      return `<span data-cfpro-math="${index}"></span>`;
    }

    const markdown = new marked.Marked({ renderer, extensions: [
      {
        name: "inlineMath",
        level: "inline",
        start: source => source.match(/(?<![\\$])\$(?![$\s])/)?.index,
        tokenizer(source) {
          const match = /^\$(?![$\s])((?:\\[^\n]|[^\\$\n])+?)(?<!\s)\$(?![$\d])/.exec(source);
          if (match) return { type: "inlineMath", raw: match[0], text: match[1] };
        },
        renderer: mathPlaceholder
      },
      {
        name: "displayMath",
        level: "block",
        start: source => source.match(/(?:^|\n)(?= {0,3}\$\$(?!\$))/)?.index,
        tokenizer(source) {
          const match = /^ {0,3}\$\$[ \t]*\n([\s\S]*?)\n {0,3}\$\$[ \t]*(?:\n|$)/.exec(source)
            || /^ {0,3}\$\$((?:\\[^\n]|[^\\$\n])+)\$\$[ \t]*(?:\n|$)/.exec(source);
          if (match?.[1].trim()) return { type: "displayMath", raw: match[0], text: match[1].trim() };
        },
        renderer: mathPlaceholder
      }
    ] });
    const parsed = CFPro.parsePage(markdown.parse(source));
    const allowed = new Set("p br hr h1 h2 h3 h4 h5 h6 strong em del a pre code blockquote ul ol li table thead tbody tr th td input".split(" "));
    const fragment = document.createDocumentFragment();
    const macros = Object.create(null);
    function appendChildren(parent, target) {
      for (const node of parent.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          target.append(node.textContent);
          continue;
        }
        if (node.localName === "span" && node.hasAttribute("data-cfpro-math")) {
          const formula = formulas[Number(node.getAttribute("data-cfpro-math"))];
          if (!formula) continue;
          const displayMode = formula.type === "displayMath";
          const math = displayMode ? element("div", "cfpro-note-math-block") : element("span");
          katex.render(formula.text, math, { displayMode, macros, throwOnError: false, trust: false, maxSize: 25 });
          target.append(math);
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
