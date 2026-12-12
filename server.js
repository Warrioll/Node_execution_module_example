// node v24.18.0
const http = require('node:http');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { Worker } = require('node:worker_threads');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.txt');
const FIB_DEFAULT = 42;


function fib(n) {
  return n < 2 ? n : fib(n - 1) + fib(n - 2);
}

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

// --- Handlery -------------------------------------------------------------

function handleFast(req, res) {
  const start = Date.now();
  send(res, 200, { durationInS: (Date.now() - start)/1000 });
}


function handleAsync(req, res) {
  const delay = 3000;
  const start = Date.now();
  setTimeout(() => {
    send(res, 200, {durationInS: (Date.now() - start)/1000, delay:delay });
  }, delay);
}


function handleBlocking(req, res, url) {
  const start = Date.now();
  fib(FIB_DEFAULT); 
  send(res, 200, {
    durationInS: (Date.now() - start)/1000
  });
}


async function handleFile(req, res) {
  const start = Date.now();
  try {
    await fsp.readFile(DATA_FILE);
    send(res, 200, {
      durationInS: (Date.now() - start)/1000
    });
  } catch (err) {
    send(res, 500, { error: err.message });
  }
}


function handleWorker(req, res, url) {
  const start = Date.now();
  const worker = new Worker(path.join(__dirname, 'worker.js'), { workerData: { n: FIB_DEFAULT } });
  worker.once('message', (result) => {
    send(res, 200, {
      durationInS: (Date.now() - start)/1000,
    });
  });
  worker.once('error', (err) => send(res, 500, { error: err.message }));
}

// --- Server --------------------------------------------------------------

const routes = {
  '/fast': handleFast,
  '/async': handleAsync,
  '/blocking': handleBlocking,
  '/file': handleFile,
  '/worker': handleWorker,
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const t0 = Date.now();


  const stamp = () => new Date().toISOString().slice(11, 23);
  console.log(`[${stamp()}] -> ${req.method} ${url.pathname} (start obsługi)`);
  res.on('finish', () => {
    console.log(`[${stamp()}] <- ${req.method} ${url.pathname} (obsługa: ${Date.now() - t0} ms)`);
  });

  const handler = routes[url.pathname];
  if (req.method !== 'GET' || !handler) {
    return send(res, 404, { error: 'Not found', endpoints: Object.keys(routes) });
  }
  handler(req, res, url);
});

server.listen(PORT, () => {
  console.log(`Serwer działa: http://localhost:${PORT}`);
  console.log('Endpointy: ' + Object.keys(routes).join(', '));
});