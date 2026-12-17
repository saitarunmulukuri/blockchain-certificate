const fs = require('fs');
const path = require('path');
const http = require('http');

const deploymentFile = path.resolve(__dirname, '../deployments/localhost.json');

if (!fs.existsSync(deploymentFile)) {
  console.log('[check-deployment] No deployment artifact found at blockchain/deployments/localhost.json');
  process.exit(1);
}

let deployment;
try {
  deployment = JSON.parse(fs.readFileSync(deploymentFile, 'utf8'));
} catch (err) {
  console.log('[check-deployment] Failed to parse deployment artifact:', err.message);
  process.exit(1);
}

if (!deployment.address) {
  console.log('[check-deployment] Deployment artifact has no contract address');
  process.exit(1);
}

const postData = JSON.stringify({
  jsonrpc: '2.0',
  method: 'eth_getCode',
  params: [deployment.address, 'latest'],
  id: 1
});

const req = http.request({
  hostname: '127.0.0.1',
  port: 8545,
  path: '/',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData)
  },
  timeout: 3000
}, (res) => {
  let body = '';
  res.on('data', chunk => { body += chunk; });
  res.on('end', () => {
    try {
      const response = JSON.parse(body);
      const code = response.result;
      if (typeof code === 'string' && code.length > 4 && code !== '0x' && code !== '0x0') {
        console.log(`[check-deployment] Valid contract bytecode exists at ${deployment.address}`);
        process.exit(0);
      } else {
        console.log(`[check-deployment] Stale deployment: no bytecode at ${deployment.address} on current chain`);
        process.exit(1);
      }
    } catch (e) {
      console.log('[check-deployment] Invalid JSON-RPC response:', e.message);
      process.exit(1);
    }
  });
});

req.on('timeout', () => {
  req.destroy();
  console.log('[check-deployment] Request timed out connecting to JSON-RPC');
  process.exit(1);
});

req.on('error', (err) => {
  console.log('[check-deployment] Error connecting to JSON-RPC:', err.message);
  process.exit(1);
});

req.write(postData);
req.end();
