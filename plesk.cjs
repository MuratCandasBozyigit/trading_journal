// Plesk IIS entry point. No credentials under the document root.
const path = require('node:path');
const app = path.join(__dirname, 'App_Data', 'tradeolog');
const { pathToFileURL } = require('node:url');
import(pathToFileURL(path.join(app, 'backend', 'plesk.mjs')).href)
    .then(m => m.start())
    .catch(() => { console.error('Tradeolog startup failed. Run the Plesk preflight.'); process.exitCode=1; });
