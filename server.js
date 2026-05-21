/**
 * 3D 羽毛球发球仿真系统 - 局域网服务器
 * 使用原生 Node.js http 模块，无需额外依赖
 *
 * 启动方式:
 *   node server.js          (默认端口 3000)
 *   node server.js 8080     (指定端口)
 *
 * 同一局域网内的其他设备可通过以下地址访问:
 *   http://<本机IP>:<端口>
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.argv[2] || 3000;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
};

function getLocalIPAddresses() {
    const interfaces = os.networkInterfaces();
    const addresses = [];
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                addresses.push(iface.address);
            }
        }
    }
    return addresses;
}

const server = http.createServer((req, res) => {
    // 安全处理路径，防止目录遍历攻击
    let filePath = path.normalize(req.url);
    if (filePath === '/' || filePath === '\\') {
        filePath = '/index.html';
    }
    filePath = path.join(__dirname, filePath);

    // 确保请求的文件在项目目录内
    if (!filePath.startsWith(__dirname)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 Forbidden');
        return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(filePath, (err, data) => {
        if (err) {
            if (err.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('404 Not Found');
            } else {
                res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('500 Internal Server Error');
            }
            return;
        }

        res.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'no-cache',
        });
        res.end(data);
    });
});

server.listen(PORT, '0.0.0.0', () => {
    const ips = getLocalIPAddresses();
    console.log('\n========================================');
    console.log('  3D 羽毛球发球仿真系统 服务器已启动');
    console.log('========================================\n');
    console.log(`  本机访问: http://localhost:${PORT}`);
    ips.forEach(ip => {
        console.log(`  局域网访问: http://${ip}:${PORT}`);
    });
    console.log('\n  按 Ctrl+C 停止服务器');
    console.log('========================================\n');
});
