(() => {
  const isRussian = /^ru\b/i.test(navigator.language);
  document.documentElement.lang = isRussian ? "ru" : "en";
  document.getElementById("version").textContent = "v" + (globalThis.browser ?? globalThis.chrome).runtime.getManifest().version;
  const tr = (ru, en) => isRussian ? ru : en;
  document.getElementById("settings-title").textContent = tr("Настройки", "Settings");
  const message = document.getElementById("message");
  for (const [key, label, help] of [
    ["shortcuts", tr("Горячие клавиши", "Keyboard shortcuts"),
      tr("Навигация и отправка на странице задачи", "Navigation and submission on problem pages")],
    ["showNotes", tr("Личные заметки", "Personal notes"),
      tr("Показывать редактор под условием", "Show the editor below the problem statement")]
  ]) {
    const input = document.getElementById(key);
    document.getElementById(key + "-label").textContent = label;
    document.getElementById(key + "-help").textContent = help;
    let current;
    input.addEventListener("change", async () => {
      input.disabled = true;
      message.textContent = "";
      try {
        await CFProSettings.setToggle(key, input.checked);
        current = input.checked;
      } catch {
        input.checked = current;
        message.textContent = tr("Не удалось сохранить настройку.", "Could not save the setting.");
      } finally {
        input.disabled = false;
      }
    });
    CFProSettings.observeToggle(key, enabled => {
      current = input.checked = enabled;
      input.disabled = false;
    });
  }

  const { local } = (globalThis.browser ?? globalThis.chrome).storage;
  const form = document.getElementById("note-folder");
  const folder = document.getElementById("folder");
  const folderSave = document.getElementById("folder-save");
  const folderStatus = document.getElementById("folder-status");
  document.getElementById("folder-label").textContent = tr("Папка для заметок", "Notes download folder");
  document.getElementById("folder-help").textContent = tr(
    "Путь внутри папки загрузок браузера. Оставьте поле пустым, чтобы сохранять прямо в неё.",
    "Path inside the browser’s downloads folder. Leave it empty to save directly there."
  );
  folderSave.value = tr("Сохранить", "Save");

  local.get({ noteFolder: "CF Pro" }).then(({ noteFolder }) => {
    folder.value = noteFolder;
    folder.disabled = folderSave.disabled = false;
  }).catch(() => {
    folderStatus.textContent = tr("Не удалось загрузить настройку.", "Could not load the setting.");
  });
  folder.addEventListener("input", () => {
    folder.removeAttribute("aria-invalid");
    folderStatus.textContent = "";
    folderStatus.classList.remove("is-error");
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const path = folder.value.trim().replaceAll("\\", "/");
    if (path && path.split("/").some(part => !part || /^[. ]|[. ]$|[<>:"|?*\p{Cc}]/u.test(part)
      || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
      folder.setAttribute("aria-invalid", "true");
      folderStatus.classList.add("is-error");
      folderStatus.textContent = tr("Укажите относительный путь, например CF Pro/Заметки.", "Enter a relative path, e.g. CF Pro/Notes.");
      return;
    }
    folder.disabled = folderSave.disabled = true;
    try {
      await local.set({ noteFolder: path });
      folder.value = path;
      folderStatus.classList.remove("is-error");
      folderStatus.textContent = tr("Папка сохранена.", "Folder saved.");
    } catch {
      folderStatus.classList.add("is-error");
      folderStatus.textContent = tr("Не удалось сохранить папку.", "Could not save the folder.");
    } finally {
      folder.disabled = folderSave.disabled = false;
    }
  });
})();
