// Apply the archive dial before first paint, even if storage is unavailable.
(() => {
  let mode = 'plain';
  try {
    const saved = localStorage.getItem('numinia-narrative');
    if (saved === 'bridge' || saved === 'numinia') mode = saved;
  } catch {
    // Private browsing may disable storage.
  }
  document.documentElement.dataset.narrative = mode;
})();
