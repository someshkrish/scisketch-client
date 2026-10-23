// Zoho Catalyst Slate looks for the production output in `build/` by default,
// while webpack (and Vercel/Docker/nginx) use `dist/`. Mirror it after `npm run build`.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const build = path.join(root, 'build');

if (!fs.existsSync(dist)) {
    console.error('copy-dist-to-build: dist/ not found, nothing to copy');
    process.exit(1);
}
fs.rmSync(build, { recursive: true, force: true });
fs.cpSync(dist, build, { recursive: true });
console.log('copy-dist-to-build: dist/ -> build/');
