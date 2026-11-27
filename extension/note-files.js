CFPro.createNoteFiles = (problem, message) => {
  const { tr, element, button, setStatus, extension } = CFPro;
  const { local, onChanged } = extension.storage;
  const prefix = `note-file:${problem.id}:`;
  const limit = 1024 * 1024;
  const panel = element("div", "cfpro-note-files");
  const label = element("p", "", tr("Вложения", "Attachments"));
  const list = element("ul");
  const input = element("input");
  input.type = "file";
  input.hidden = true;
  const add = button(tr("Прикрепить файл", "Attach file"));
  const header = element("div", "cfpro-note-files-header");
  header.append(label, add);
  panel.append(header, list, input);

  let active = false;
  let revision = 0;
  async function refresh() {
    const request = ++revision;
    try {
      const keys = local.getKeys ? await local.getKeys() : Object.keys(await local.get(null));
      const items = await local.get(keys.filter(key => key.startsWith(prefix)));
      if (request !== revision) return;
      list.replaceChildren(...Object.entries(items).map(([key, file]) => {
        const row = element("li");
        const download = button(tr("Скачать", "Download"));
        const remove = button(tr("Удалить", "Remove"));
        download.setAttribute("aria-label", tr(`Скачать ${file.name}`, `Download ${file.name}`));
        remove.setAttribute("aria-label", tr(`Удалить ${file.name}`, `Remove ${file.name}`));
        download.addEventListener("click", async () => {
          try {
            if (!await extension.runtime.sendMessage({ type: "downloadAttachment", key })) throw new Error();
          } catch {
            setStatus(message, tr("Не удалось скачать вложение.", "Could not download attachment."), true);
          }
        });
        remove.addEventListener("click", async () => {
          try {
            await local.remove(key);
            add.focus();
          } catch {
            setStatus(message, tr("Не удалось удалить вложение.", "Could not remove attachment."), true);
          }
        });
        const actions = element("div", "cfpro-actions");
        actions.append(download, remove);
        row.append(element("span", "", file.name), actions);
        return row;
      }));
    } catch {
      setStatus(message, tr("Не удалось загрузить список вложений.", "Could not load attachments."), true);
    }
  }

  add.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    if (file.size > limit) {
      setStatus(message, tr("Максимальный размер вложения — 1 МБ.", "Maximum attachment size is 1 MB."), true);
      return;
    }
    add.disabled = true;
    try {
      const reader = new FileReader();
      const data = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      await local.set({ [prefix + crypto.randomUUID()]: { name: file.name, data } });
      setStatus(message, tr("Файл прикреплён.", "File attached."));
    } catch {
      setStatus(message, tr("Не удалось прикрепить файл. Проверьте место в хранилище расширения.", "Could not attach file. Check available extension storage."), true);
    } finally {
      add.disabled = false;
    }
  });
  onChanged.addListener((changes, area) => {
    if (active && area === "local" && Object.keys(changes).some(key => key.startsWith(prefix))) refresh();
  });
  return {
    panel,
    load() {
      active = true;
      refresh();
    }
  };
};
