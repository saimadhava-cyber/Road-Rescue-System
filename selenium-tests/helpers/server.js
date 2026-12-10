const http = require('http');
const { handleRequest } = require('../../scratch/serve.js');
const config = require('../config');

let serverInstance = null;

async function startServer() {
  if (serverInstance) return config.baseUrl;
  // If BASE_URL is explicitly provided externally (e.g. CI), don't bind local server
  if (process.env.BASE_URL && process.env.START_LOCAL_SERVER === 'false') {
    return process.env.BASE_URL;
  }

  process.env.ENABLE_TEST_FIXTURES = 'true';
  serverInstance = http.createServer(handleRequest);
  await new Promise((resolve, reject) => {
    serverInstance.on('error', reject);
    serverInstance.listen(config.port, '127.0.0.1', () => resolve());
  });
  return config.baseUrl;
}

async function stopServer() {
  if (!serverInstance) return;
  await new Promise((resolve) => {
    serverInstance.close(() => {
      serverInstance = null;
      resolve();
    });
  });
}

module.exports = { startServer, stopServer };
