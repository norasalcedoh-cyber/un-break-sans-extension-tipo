/* Popup: lee y guarda los dos interruptores */
const demo = document.getElementById("demo");
const panel = document.getElementById("panel");

chrome.storage.local.get("ub_config").then(({ ub_config = {} }) => {
  demo.checked = ub_config.demo ?? AJUSTES.DEMO_INICIAL;
  panel.checked = ub_config.panel ?? AJUSTES.PANEL_INICIAL;
});

const guardar = () => chrome.storage.local.set({ ub_config: { demo: demo.checked, panel: panel.checked } });
demo.addEventListener("change", guardar);
panel.addEventListener("change", guardar);

/* la infografía solo se abre desde aquí */
document.getElementById("uso").addEventListener("click", () =>
  chrome.tabs.create({ url: chrome.runtime.getURL("infografia.html") }));
