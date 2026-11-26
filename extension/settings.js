globalThis.CFProSettings = (() => {
  const { local, onChanged } = (globalThis.browser ?? globalThis.chrome).storage;

  function observeShortcuts(apply) {
    const defaults = { shortcuts: true };
    let revision = 0;
    async function refresh() {
      const version = ++revision;
      const { shortcuts } = await local.get(defaults).catch(() => defaults);
      if (version === revision) apply(shortcuts);
    }

    onChanged.addListener((changes, area) => {
      if (area === "local" && "shortcuts" in changes) refresh();
    });
    refresh();
  }

  return { observeShortcuts, setShortcuts: shortcuts => local.set({ shortcuts }) };
})();
