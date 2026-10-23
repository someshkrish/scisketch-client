const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const ReactRefreshWebpackPlugin = require('@pmmmwh/react-refresh-webpack-plugin');
const CopyPlugin = require('copy-webpack-plugin');

module.exports = (env, argv) => {
    const isDev = argv.mode === 'development';

    return {
        entry: './src/main.jsx',
        output: {
            path: path.resolve(__dirname, 'dist'),
            filename: isDev ? '[name].js' : '[name].[contenthash].js',
            publicPath: '/',
        },
        devtool: isDev ? 'eval-cheap-module-source-map' : false,
        resolve: {
            extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'],
            alias: {
                '@': path.resolve(__dirname, 'src'),
            },
            fallback: {
                path: false,
                fs: false,
                crypto: false,
            },
        },
        module: {
            rules: [
                {
                    test: /\.[jt]sx?$/,
                    exclude: /node_modules/,
                    use: {
                        loader: 'babel-loader',
                        options: {
                            presets: [
                                '@babel/preset-env',
                                ['@babel/preset-react', { runtime: 'automatic' }],
                                '@babel/preset-typescript',
                            ],
                            plugins: isDev ? [require.resolve('react-refresh/babel')] : [],
                        },
                    },
                },
                {
                    test: /\.css$/,
                    use: [
                        isDev ? 'style-loader' : MiniCssExtractPlugin.loader,
                        'css-loader',
                        'postcss-loader',
                    ],
                },
                {
                    test: /\.scss$/,
                    use: [
                        isDev ? 'style-loader' : MiniCssExtractPlugin.loader,
                        'css-loader',
                        'postcss-loader',
                        'sass-loader',
                    ],
                },
                {
                    test: /\.(png|jpe?g|gif|svg|webp|ico)$/i,
                    type: 'asset/resource',
                },
                {
                    test: /\.(woff2?|eot|ttf|otf)$/i,
                    type: 'asset/resource',
                },
            ],
        },
        plugins: [
            // Empty = use the same-origin /api proxy (Vercel/nginx/dev server). See src/utils/apiBase.js.
            new webpack.DefinePlugin({
                'process.env.API_BASE_URL': JSON.stringify(process.env.API_BASE_URL || ''),
            }),
            new HtmlWebpackPlugin({
                template: './index.html',
                favicon: './public/symbol.png',
            }),
            ...(isDev
                ? [new ReactRefreshWebpackPlugin()]
                : [new MiniCssExtractPlugin({ filename: '[name].[contenthash].css' })]),
            new CopyPlugin({
                patterns: [
                    {
                        from: 'public',
                        to: '.',
                        globOptions: { ignore: ['**/index.html'] },
                    },
                ],
            }),
        ],
        devServer: {
            static: path.resolve(__dirname, 'public'),
            port: 5173,
            // HMR's hot-update check 404s on essentially every WS (re)connect in
            // this Docker bind-mount setup, even with zero source changes -- both
            // `hot: true` and `hot: 'only'` fall back to window.location.reload()
            // (or just retrigger another failing check) on that 404, producing an
            // infinite reload loop that was kicking users back to /login mid-use.
            // Disabling hot/liveReload at the devServer level stops WDS from ever
            // dispatching that check; ReactRefreshWebpackPlugin's module.hot API
            // still exists (it applies HotModuleReplacementPlugin itself), it just
            // never gets triggered. Trade-off: no fast refresh on edits -- reload
            // the browser manually after saving. Revisit if a real fix is found.
            hot: false,
            liveReload: false,
            open: false,
            historyApiFallback: true,
            allowedHosts: 'all',
            proxy: [
                {
                    // Java backend handles everything under /api and other prefixes
                    context: ['/api', '/auth/v1', '/sketch/v1', '/illustration/v1', '/accounts/v1'],
                    target: isDev ? (process.env.DOCKER_ENV ? 'http://scisketch-server:8080' : 'http://localhost:8080') : 'http://localhost:8080',
                    pathRewrite: { '^/api': '' },
                    changeOrigin: true,
                },
            ],
            client: {
                overlay: { errors: true, warnings: false },
            },
        },
        performance: {
            hints: false,
        },
    };
};
