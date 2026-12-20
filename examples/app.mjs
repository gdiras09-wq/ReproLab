import { createServer } from 'node:http';

export function demoServer(fixed, onSearch) {
  return createServer((req, res) => {
    if (onSearch && req.url.startsWith('/search?')) {
      const q = new URL(req.url, 'http://localhost').searchParams.get('q');
      return onSearch(q, () => {
        res.writeHead(200, {'Content-Type':'application/json'});
        res.end(JSON.stringify({result:q}));
      });
    }
    res.writeHead(200, {'Content-Type':'text/html'});
    res.end(`<!doctype html><title>Search demo</title>
      <button id="theme" onclick="document.body.style.background='#eee'">Theme</button>
      <input id="query"><button id="search">Search</button>
      <button id="help" onclick="this.textContent='Type a query'">Help</button>
      <output id="result"></output>
      <script>
        let latest = 0;
        document.querySelector('#search').onclick = async () => {
          const id = ++latest;
          const q = document.querySelector('#query').value;
          const response = await fetch('/search?q=' + encodeURIComponent(q));
          const data = await response.json();
          if (!${fixed} || id === latest) {
            document.querySelector('#result').textContent = data.result;
          }
          const done = document.createElement('span');
          done.id = 'done-' + q;
          document.body.append(done);
        };
      </script>`);
  });
}
