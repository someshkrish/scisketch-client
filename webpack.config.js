const path = require('path');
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
            hot: true,
            liveReload: true,
            open: false,
            historyApiFallback: true,
            allowedHosts: 'all',
            proxy: [
                {
                    // Python utils backend handles datasets, analytics, and chart generation
                    context: ['/api/datasets', '/api/analytics', '/api/chart'],
                    target: isDev ? (process.env.DOCKER_ENV ? 'http://scisketch-utils:5001' : 'http://localhost:5001') : 'http://localhost:5001',
                    pathRewrite: { '^/api': '' },
                    changeOrigin: true,
                },
                {
                    // Java backend handles everything else under /api and other prefixes
                    context: ['/api', '/auth/v1', '/sketch/v1', '/illustration/v1', '/accounts/v1'],
                    target: isDev ? (process.env.DOCKER_ENV ? 'http://scisketch-server:8080' : 'http://localhost:8080') : 'http://localhost:8080',
                    pathRewrite: { '^/api': '' },
                    changeOrigin: true,
                },
            ],
            client: {
                webSocketURL: 'ws://localhost:5173/ws',
                overlay: { errors: true, warnings: false },
            },
        },
        performance: {
            hints: false,
        },
    };
};
