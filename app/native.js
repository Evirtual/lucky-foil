// Only in the Android app: room for the phone's bars, and its back button. Everything else is the web game as it is.
// Loaded in the head, so the sizes are known before the game lays itself out.
(() => {
  const cap = window.Capacitor, root = document.documentElement;
  if (!cap?.isNativePlatform?.()) return;
  root.classList.add('native');
  // MainActivity calls this again whenever the bars change, for example when the phone is turned
  window.appBars = () => {
    const [top, right, bottom, left] = (window.AndroidBars?.sizes() || '0,0,0,0').split(',');
    for (const [side, v] of Object.entries({ top, right, bottom, left })) root.style.setProperty('--safe-area-inset-' + side, v + 'px');
    dispatchEvent(new Event('resize'));
  };
  window.appBars();
  // Back goes one step back, as in the page (js/app.js, syncBack, which leaves it to this in the app): it closes the Menu or a big win,
  // then presses the header's arrow on a ticket, and leaves the app from the shop. A ticket in play stays: the arrow says why.
  window.appBack = () => {
    const dlg = document.querySelector('dialog[open]');
    if (dlg) { if (dlg.dispatchEvent(new Event('cancel', { cancelable: true }))) dlg.close(); return 'closed'; }
    const cel = document.getElementById('cel');
    if (cel && !cel.hidden) { cel.dispatchEvent(new Event('cancel')); return 'celebration'; }
    const arrow = document.getElementById('back');
    if (arrow?.offsetParent) { arrow.click(); return 'arrow'; }
    cap.nativePromise('App', 'minimizeApp', {}); return 'left';
  };
  cap.addListener('App', 'backButton', () => window.appBack());
})();
