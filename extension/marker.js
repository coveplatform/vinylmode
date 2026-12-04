// Tells the Vinyl app that the add-on is installed, and hands over releases saved on Bandcamp.
document.documentElement.dataset.vinylBridge = '3';

let appReady = false;
const deliver = () => {
  if (!appReady) return;
  chrome.storage.local.get({ vinylInbox: [] }, ({ vinylInbox }) => {
    if (!vinylInbox.length) return;
    chrome.storage.local.set({ vinylInbox: [] });
    window.postMessage({ vinyl: 'inbox', releases: vinylInbox }, location.origin);
  });
};

window.addEventListener('message', (event) => {
  if (event.source !== window || event.data?.vinyl !== 'inbox-ready') return;
  appReady = true;
  deliver();
});
chrome.storage.onChanged.addListener((changes) => {
  if (changes.vinylInbox?.newValue?.length) deliver();
});
