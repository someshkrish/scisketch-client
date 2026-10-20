// Bundles the lean export renderer (src/lean/leanRenderer.js) into the platform, which serves it as a static page.
//   npm run build:lean
// Output: ../scisketch-platform/app/static/lean/lean.bundle.js (+ index.html there is hand-written and committed).
const path = require('path');

module.exports = (env, argv) => ({
    entry: './src/lean/leanRenderer.js',
    target: 'web',
    mode: argv.mode || 'production',
    devtool: false,
    output: {
        path: path.resolve(__dirname, '../scisketch-platform/app/static/lean'),
        filename: 'lean.bundle.js',
        clean: false,
    },
    resolve: {
        extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'],
        alias: { '@': path.resolve(__dirname, 'src') },
        fallback: { path: false, fs: false, crypto: false },
    },
    module: {
        rules: [
            {
                test: /\.[jt]sx?$/,
                exclude: /node_modules/,
                use: { loader: 'babel-loader', options: { presets: [['@babel/preset-env', { targets: { chrome: '110' } }]] } },
            },
        ],
    },
    performance: { hints: false },
});
