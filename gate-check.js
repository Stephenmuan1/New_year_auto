(() => {
  if (window.location.pathname.toLowerCase().endsWith("prepare.html")) return;
  try {
    const settings = JSON.parse(localStorage.getItem("midnight-keepsake-settings") || "{}");
    const target = settings.momentTime
      ? new Date(settings.momentTime).getTime()
      : new Date(new Date().getFullYear() + 1, 0, 1, 0, 0).getTime();
    if (Number.isFinite(target) && Date.now() < target) document.documentElement.classList.add("pre-midnight");
  } catch {
    // Let the page load normally if browser storage is unavailable.
  }
})();