// Runs on a Bandcamp release page you have opened. The Add to Vinyl button saves that
// page's public details: its address, title, artist, cover address and item id. It never
// reads audio, and nothing happens until you press it.
(() => {
  const content = (selector) => document.querySelector(selector)?.getAttribute('content') ?? '';
  let props = null;
  try {
    props = JSON.parse(content('meta[name="bc-page-properties"]'));
  } catch {
    return;
  }
  if (!props?.item_id) return;

  const [title, first, second] = document.title.split(' | ').map((part) => part.trim());
  if (!title || !first) return;
  // Bandcamp titles read Release | Artist | Label, but a label page can put itself second.
  const swap = second?.includes(' / ') && !/^various/i.test(first);
  const cover = content('meta[property="og:image"]').match(/^(https:\/\/f\d+\.bcbits\.com\/img\/a\d+)_\d+\.jpg/)?.[1];
  const release = {
    url: location.origin + location.pathname,
    id: props.item_id,
    kind: location.pathname.startsWith('/track/') ? 'track' : 'album',
    title,
    artist: swap ? second : first,
    label: swap ? first : second ?? first,
    artworkUrl: cover ? `${cover}_2.jpg` : undefined,
  };

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Add to Vinyl';
  button.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:99999;padding:10px 18px;border:0;border-radius:99px;background:#101010;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer';
  button.addEventListener('click', () => {
    chrome.storage.local.get({ vinylInbox: [] }, ({ vinylInbox }) => {
      chrome.storage.local.set({ vinylInbox: [...vinylInbox, release] });
      button.textContent = 'Added to Vinyl';
      button.disabled = true;
    });
  });
  document.body.append(button);
})();
