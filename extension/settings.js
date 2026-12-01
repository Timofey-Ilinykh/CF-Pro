globalThis.CFProSettings = (() => {
  const { local, onChanged } = (globalThis.browser ?? globalThis.chrome).storage;

  function observeToggle(key, apply) {
    const defaults = { [key]: true };
    let revision = 0;
    async function refresh() {
      const version = ++revision;
      const settings = await local.get(defaults).catch(() => defaults);
      if (version === revision) apply(settings[key]);
    }

    onChanged.addListener((changes, area) => {
      if (area === "local" && key in changes) refresh();
    });
    refresh();
  }

  return { observeToggle, setToggle: (key, enabled) => local.set({ [key]: enabled }) };
})();
