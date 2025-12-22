import http from 'http';
import app from '../src/app.js';

(async function runTests(){
  // start app on ephemeral port
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    const data = await res.json();
    if (data?.status !== 'ok') {
      console.error('Health check failed', data);
      process.exitCode = 1;
    } else {
      console.log('All tests passed.');
    }
  } catch (err) {
    console.error('Test error', err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
})();
