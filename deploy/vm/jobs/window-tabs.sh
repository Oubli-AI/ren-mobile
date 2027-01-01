# Read only: whether the server's Oubli window can be restarted without Oubli loading a Squad run again (only the Squad page
# lists the runs, and an open run goes on when it is listed): which of Oubli's own pages its tabs hold, its home tab, and
# whether an account is signed in. Asked from inside its own container, which still answers itself when Oubli restarted
# without it. Other tabs are only counted. Prints no tokens.
docker exec -i emrys-browser-1 node --input-type=module - <<'JS'
const pages = await (await fetch('http://127.0.0.1:9222/json')).json();
const ask = (url, expression) => new Promise((resolve, reject) => {
  const socket = new WebSocket(url);
  socket.onerror = () => reject(new Error('no answer'));
  socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
  socket.onmessage = (message) => { socket.close(); resolve(JSON.parse(message.data).result?.result?.value); };
});
const look = `(() => {
  const read = (key) => JSON.parse(localStorage.getItem(key) ?? '{}');
  const tabs = read('tab-storage').state?.tabs ?? [];
  const own = tabs.map((tab) => tab.url).filter((url) => url.startsWith('ron://'));
  const auth = Object.keys(localStorage).filter((key) => /^sb-.*-auth-token$/.test(key));
  return JSON.stringify({ own, others: tabs.length - own.length, navigation: read('ron-navigation').state, accounts: auth.map((key) => read(key).user?.id?.slice(0, 8)) });
})()`;
console.log('pages:', pages.length);
for (const page of pages.filter((item) => item.type === 'page' && /^(file|ron-app):/.test(item.url))) {
  console.log(page.url.split('?')[0].slice(-60), await ask(page.webSocketDebuggerUrl, look));
}
JS
