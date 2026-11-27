const extension = globalThis.browser ?? globalThis.chrome;

extension.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== extension.runtime.id) return;
  if (message?.type !== "downloadNote" && message?.type !== "downloadAttachment") return;
  download(message).then(() => reply(true), () => reply(false));
  return true;
});

async function download(message) {
  if (message.type === "downloadNote") {
    if (!/^[\w-]+\.md$/.test(message.filename) || typeof message.text !== "string") throw new Error("Invalid note");
    const { noteFolder } = await extension.storage.local.get({ noteFolder: "CF Pro" });
    const filename = noteFolder ? `${noteFolder}/${message.filename}` : message.filename;
    return saveDownload("text/markdown;charset=utf-8", message.text.toWellFormed(), filename, false);
  }

  const key = message.key;
  if (typeof key !== "string" || !key.startsWith("note-file:")) throw new Error("Invalid attachment");
  const file = (await extension.storage.local.get(key))[key];
  if (!file) throw new Error("Missing attachment");
  const name = file.name.replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").replace(/^[. ]+|[. ]+$/g, "");
  return saveDownload("application/octet-stream", file.data, name || "attachment", true, true);
}

async function saveDownload(type, data, filename, saveAs, base64 = false) {
  const blobUrl = typeof URL.createObjectURL === "function";
  const url = blobUrl
    ? URL.createObjectURL(new Blob([base64 ? Uint8Array.from(atob(data), char => char.charCodeAt(0)) : data], { type }))
    : base64 ? `data:${type};base64,${data}` : `data:${type},${encodeURIComponent(data)}`;
  try {
    const id = await extension.downloads.download({ url, filename, conflictAction: "uniquify", saveAs });
    if (!blobUrl) return;
    const release = () => {
      extension.downloads.onChanged.removeListener(finish);
      URL.revokeObjectURL(url);
    };
    const finish = change => {
      if (change.id === id && change.state?.current !== undefined && change.state.current !== "in_progress") release();
    };
    extension.downloads.onChanged.addListener(finish);
    const [item] = await extension.downloads.search({ id });
    if (item?.state !== "in_progress") release();
  } catch (error) {
    if (blobUrl) URL.revokeObjectURL(url);
    throw error;
  }
}
