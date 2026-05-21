/* ==========================================================================
   3D 羽毛球发球动力学仿真系统 - main.js (高精度 3D 渲染与物理引擎)
   ========================================================================== */

// 老师的严谨提醒：这是一个完整的 3D 物理仿真引擎，使用 Euler-Chromer 积分法计算带二次风阻的空气动力学。
// 让我们开始吧，我的好学生！(◕‿◕✿)

// ==========================================================================
// 1. 全局变量与常量定义
// ==========================================================================
let scene, camera, renderer, controls;
let courtMat, netMesh;
let shuttlecock; // 3D 羽毛球模型组
let trajectoryPoints = []; // 3D 轨迹预测点阵数组
const MAX_TRAJECTORY_POINTS = 120; // 预测点阵最大密度

// 仿真物理常数
const G = 9.80665; // 重力加速度 (m/s^2)
const AIR_DENSITY = 1.204; // 空气密度 (kg/m^3, 20°C 常压)
const SHUTTLE_MASS = 0.0050; // 羽毛球标准重量 5.0 克 (BWF 规定 4.74-5.50g)

// 仿真交互状态
let gameMode = 'singles'; // 'singles' (单打) | 'doubles' (双打)
let serveSide = 'right';  // 'right' (右半区发球) | 'left' (左半区发球)
let isAnimating = false;  // 是否正在播放发球飞行物理动画
let animationTrajectory = []; // 存储当前发球的完整物理轨迹数据
let animationStep = 0;    // 动画当前帧步数
let successCount = 0;     // 成功发球次数
let totalCount = 0;       // 总发球次数

// 落点涟漪环与标记
let landingRipple = null;
let landingMarker = null;

// ==========================================================================
// 2. 初始化 3D 场景 (Three.js Setup)
// ==========================================================================
function init3D() {
    const container = document.getElementById('canvas-container');
    const width = container.clientWidth;
    const height = container.clientHeight;

    // A. 创建场景
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0d14); // 暗黑科技感星空灰底色
    scene.fog = new THREE.FogExp2(0x0a0d14, 0.04); // 极佳的线性雾效，增加深度感

    // B. 创建相机
    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 50);
    
    // C. 创建渲染器
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // 优化移动端和视网膜屏性能
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 柔和阴影，观感极佳
    container.appendChild(renderer.domElement);

    // D. 轨道视角控制器
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; // 开启物理阻尼感，拖拽时极其丝滑
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.02; // 防止相机穿透地表
    controls.minDistance = 2.0;
    controls.maxDistance = 25.0;

    // E. 引入光照系统
    // 环境光：微弱的暗蓝色填充，模仿体育馆顶部漫反射
    const ambientLight = new THREE.AmbientLight(0x1a2233, 0.6);
    scene.add(ambientLight);

    // 聚光灯：照亮发球区，产生锐利的主阴影，增强立体空间感
    const spotLight = new THREE.SpotLight(0xffffff, 1.2);
    spotLight.position.set(0, 8, -4);
    spotLight.angle = Math.PI / 3;
    spotLight.penumbra = 0.8;
    spotLight.castShadow = true;
    spotLight.shadow.mapSize.width = 2048; // 高分辨率阴影贴图
    spotLight.shadow.mapSize.height = 2048;
    spotLight.shadow.camera.near = 1.0;
    spotLight.shadow.camera.far = 15.0;
    spotLight.shadow.bias = -0.001;
    scene.add(spotLight);

    // 辅助环境光源，照亮接发球区
    const fillLight = new THREE.DirectionalLight(0x00f0ff, 0.3); // 荧光蓝侧光
    fillLight.position.set(-5, 3, 2);
    scene.add(fillLight);

    // F. 绘制场地和网
    buildBadmintonCourt();
    buildNet();

    // G. 创建 3D 羽毛球模型
    buildShuttlecock();

    // H. 初始化轨迹预测点阵
    initTrajectoryPoints();

    // I. 默认视角定位
    resetCamera('server');

    // 监听窗口尺寸变化
    window.addEventListener('resize', onWindowResize);

    // 禁止触摸时页面滚动/缩放，确保 3D 操控体验流畅
    renderer.domElement.addEventListener('touchstart', (e) => {
        if (e.touches.length > 1) {
            e.preventDefault(); // 禁止多指默认行为（如页面缩放）
        }
    }, { passive: false });
    renderer.domElement.addEventListener('touchmove', (e) => {
        if (e.touches.length > 1) {
            e.preventDefault();
        }
    }, { passive: false });

    // 初始化触摸手势支持
    initTouchGestures();
}

// ==========================================================================
// 3. 绘制标准 BWF 羽毛球场地
// ==========================================================================
function buildBadmintonCourt() {
    // A. 绘制深色地胶垫面
    const courtGeo = new THREE.PlaneGeometry(7.0, 14.5);
    const courtMat = new THREE.MeshStandardMaterial({
        color: 0x111622, // 极富质感的石墨灰地垫
        roughness: 0.85,
        metalness: 0.1
    });
    const courtPlane = new THREE.Mesh(courtGeo, courtMat);
    courtPlane.rotation.x = -Math.PI / 2;
    courtPlane.position.y = 0.001; // 微抬，防止与背景地面发生 Z-fighting 闪烁
    courtPlane.receiveShadow = true;
    scene.add(courtPlane);

    // 绘制稍微宽一点的浅色边缘，作为地胶外延
    const groundGeo = new THREE.PlaneGeometry(100, 100);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.9 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.0;
    ground.receiveShadow = true;
    scene.add(ground);

    // B. 严谨绘制 BWF 官方白色划线 (厚度 0.04 米，即 4厘米)
    const LW = 0.04; // 划线宽度

    // 绘制划线辅助函数
    function drawLineSegment(x1, z1, x2, z2, color = 0xffffff) {
        const dx = x2 - x1;
        const dz = z2 - z1;
        const length = Math.sqrt(dx * dx + dz * dz);
        const angle = Math.atan2(dx, dz);

        const lineGeo = new THREE.PlaneGeometry(LW, length);
        const lineMat = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide });
        const line = new THREE.Mesh(lineGeo, lineMat);
        line.rotation.x = -Math.PI / 2;
        line.rotation.z = angle;
        // 微抬 y 轴，完美压在地垫上方
        line.position.set((x1 + x2) / 2, 0.003, (z1 + z2) / 2);
        scene.add(line);
    }

    // 绘制 BWF 标准边界网格
    // 1. 双打外侧边线 (X = ±3.05m)
    drawLineSegment(-3.05, -6.70, -3.05, 6.70);
    drawLineSegment(3.05, -6.70, 3.05, 6.70);

    // 2. 单打内侧边线 (X = ±2.59m)
    drawLineSegment(-2.59, -6.70, -2.59, 6.70);
    drawLineSegment(2.59, -6.70, 2.59, 6.70);

    // 3. 两端底线/双打单打后边界线 (Z = ±6.70m)
    drawLineSegment(-3.05, -6.70, 3.05, -6.70);
    drawLineSegment(-3.05, 6.70, 3.05, 6.70);

    // 4. 前发球线 (Z = ±1.98m)
    drawLineSegment(-3.05, -1.98, 3.05, -1.98);
    drawLineSegment(-3.05, 1.98, 3.05, 1.98);

    // 5. 双打后发球线 (Z = ±5.94m)
    drawLineSegment(-3.05, -5.94, 3.05, -5.94);
    drawLineSegment(-3.05, 5.94, 3.05, 5.94);

    // 6. 中线 (X = 0, 从前发球线延伸到底线)
    drawLineSegment(0, -6.70, 0, -1.98);
    drawLineSegment(0, 1.98, 0, 6.70);

    // 7. 球网中心分界线 (Z = 0, 仅画一条极其细微的辅助虚线，表现球网正投影)
    drawLineSegment(-3.05, 0, 3.05, 0, 0x334155);

    // C. 创建实时发球半区高亮提示面
    buildHighlighters();
}

// 建立发球高亮图层
let serveZoneHighlight, targetZoneHighlight;
function buildHighlighters() {
    // 发球区高亮材质 (荧光蓝)
    const serveHighlightMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide
    });

    // 接发球区高亮材质 (荧光绿)
    const targetHighlightMat = new THREE.MeshBasicMaterial({
        color: 0x39ff14,
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide
    });

    // 创建平面几何体并加入场景
    const geom = new THREE.PlaneGeometry(1, 1);
    
    serveZoneHighlight = new THREE.Mesh(geom, serveHighlightMat);
    serveZoneHighlight.rotation.x = -Math.PI / 2;
    serveZoneHighlight.position.y = 0.002;
    scene.add(serveZoneHighlight);

    targetZoneHighlight = new THREE.Mesh(geom, targetHighlightMat);
    targetZoneHighlight.rotation.x = -Math.PI / 2;
    targetZoneHighlight.position.y = 0.002;
    scene.add(targetZoneHighlight);

    // 刷新显示区域
    updateZoneHighlights();
}

// 依据当前模式和左/右半区切换，实时更新渲染高亮高亮区
function updateZoneHighlights() {
    if (!serveZoneHighlight || !targetZoneHighlight) return;

    const isSingles = gameMode === 'singles';
    const isRight = serveSide === 'right';

    // 1. 发球方高亮范围计算 (Z < 0)
    // 宽幅：单打 X 范围为 [0, 2.59] 或 [-2.59, 0]；双打为 [0, 3.05] 或 [-3.05, 0]
    const width = isSingles ? 2.59 : 3.05;
    // 长度：发球区均为底线到前发球线 [-6.70, -1.98]
    const length = 6.70 - 1.98; // 4.72m
    
    // 设置发球区尺寸与位置
    serveZoneHighlight.scale.set(width, length, 1);
    const sx = (width / 2) * (isRight ? -1 : 1);
    const sz = -1.98 - (length / 2);
    serveZoneHighlight.position.set(sx, 0.002, sz);

    // 2. 接发球方 (对角线) 高亮范围计算 (Z > 0)
    // 宽幅：同上，但是方向相反
    const targetWidth = width;
    // 长度：单打为 [1.98, 6.70]；双打后发球线较短，为 [1.98, 5.94]
    const targetLength = isSingles ? (6.70 - 1.98) : (5.94 - 1.98);

    targetZoneHighlight.scale.set(targetWidth, targetLength, 1);
    const tx = (targetWidth / 2) * (isRight ? 1 : -1); // 对角线
    const tz = 1.98 + (targetLength / 2);
    targetZoneHighlight.position.set(tx, 0.002, tz);
}

// ==========================================================================
// 4. 绘制 3D 悬挂式球网与网柱
// ==========================================================================
function buildNet() {
    // 1. 左右两端的金属球网立柱 (直径 8cm，高 1.55m，位置 X = ±3.05m, Z = 0)
    const postGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.55, 16);
    const postMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8, // 亮银金属质感
        metalness: 0.8,
        roughness: 0.2
    });

    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-3.05, 1.55 / 2, 0);
    leftPost.castShadow = true;
    leftPost.receiveShadow = true;
    scene.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(3.05, 1.55 / 2, 0);
    rightPost.castShadow = true;
    rightPost.receiveShadow = true;
    scene.add(rightPost);

    // 2. 绘制球网网格面 (高 0.76米，挂在立柱上方 Y 轴 [0.79, 1.55] 之间)
    // 创建一个半透明网格格纹理，表现网眼
    const netHeight = 0.76;
    const netGeo = new THREE.PlaneGeometry(6.10, netHeight, 1, 1);
    
    // Canvas 动态生成细小棋盘格，作为网眼贴图，完美兼顾质感与运行效率
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    ctx.strokeStyle = '#553311'; // 深红褐色编织绳
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, 16, 16);
    const netTexture = new THREE.CanvasTexture(canvas);
    netTexture.wrapS = THREE.RepeatWrapping;
    netTexture.wrapT = THREE.RepeatWrapping;
    netTexture.repeat.set(120, 15); // 网孔细密排布

    const netMat = new THREE.MeshStandardMaterial({
        map: netTexture,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        roughness: 0.9
    });

    netMesh = new THREE.Mesh(netGeo, netMat);
    // 网顶端在立柱上挂载高度为 1.55米。为了模拟轻微下垂，中心高 1.524m。这里采用均匀悬挂高度 1.537m 表现
    netMesh.position.set(0, 0.79 + (netHeight / 2), 0);
    scene.add(netMesh);

    // 3. 绘制球网顶部的白布条 (宽 7.5厘米，即 Y 方向 0.075m)
    const tapeGeo = new THREE.PlaneGeometry(6.10, 0.075);
    const tapeMat = new THREE.MeshBasicMaterial({
        color: 0xffffff, // 鲜明纯白色白布边
        side: THREE.DoubleSide
    });
    const topTape = new THREE.Mesh(tapeGeo, tapeMat);
    topTape.position.set(0, 1.55 - 0.0375, 0); // 贴在球网顶部边缘
    scene.add(topTape);
}

// ==========================================================================
// 5. 组装精美的 3D 羽毛球模型
// ==========================================================================
function buildShuttlecock() {
    shuttlecock = new THREE.Group();

    // A. 软木塞球头：精细白木质感半球体 (半径 2.5cm)
    const headGeo = new THREE.SphereGeometry(0.025, 20, 20);
    const headMat = new THREE.MeshStandardMaterial({
        color: 0xf3efe3, // 稍偏微黄的天然软木木皮色
        roughness: 0.85,
        metalness: 0.05
    });
    const head = new THREE.Mesh(headGeo, headMat);
    // 我们将羽毛球对齐：局部 Y 轴正向代表“羽毛球尾部羽裙朝向”，Y轴负向代表“软木球头朝向”
    head.position.y = -0.02; 
    shuttlecock.add(head);

    // B. 中间红色胶皮包裹环
    const bandGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.006, 20);
    const bandMat = new THREE.MeshStandardMaterial({
        color: 0xd90429, // 艳丽的红圈胶带
        roughness: 0.4
    });
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.y = -0.01;
    shuttlecock.add(band);

    // C. 16根羽毛构成的复合羽裙
    // 使用无顶盖的圆台几何体表现 (下口径2.5cm，上口径3.4cm，长 7cm)
    const skirtGeo = new THREE.CylinderGeometry(0.034, 0.025, 0.07, 18, 1, true);
    
    // 渲染白羽毛质感，透光透风
    const skirtMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        roughness: 0.7
    });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.y = 0.028;
    shuttlecock.add(skirt);

    // D. 细密精美的羽毛网状肋线 (Wireframe 贴合，体现精细羽枝编织)
    const skirtWireMat = new THREE.MeshBasicMaterial({
        color: 0xdddddd,
        wireframe: true,
        transparent: true,
        opacity: 0.45
    });
    const skirtWire = new THREE.Mesh(skirtGeo, skirtWireMat);
    skirtWire.position.y = 0.028;
    shuttlecock.add(skirtWire);

    // E. 启用阴影
    shuttlecock.traverse(child => {
        if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
        }
    });

    scene.add(shuttlecock);
}

// ==========================================================================
// 6. 初始化发光轨迹预测点阵
// ==========================================================================
function initTrajectoryPoints() {
    const pointGeo = new THREE.SphereGeometry(0.018, 8, 8); // 小球颗粒
    
    // 自发光荧光材质，观感极其科幻惊艳
    const pointMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.65
    });

    for (let i = 0; i < MAX_TRAJECTORY_POINTS; i++) {
        const point = new THREE.Mesh(pointGeo, pointMat);
        point.visible = false; // 初始隐藏，动态展示
        scene.add(point);
        trajectoryPoints.push(point);
    }
}

// ==========================================================================
// 7. 三维空气动力学物理计算引擎 (Core Aerodynamics Engine)
// ==========================================================================
// 计算在重力和 v^2 阻力影响下的 3D 轨迹曲线。Euler-Chromer 数值求解
function calculatePhysicsTrajectory(x0, y0, z0, v0, pitch, yaw, dragCoeff, gravity) {
    let trajectory = [];
    let x = x0, y = y0, z = z0;

    // 角度弧度制转换
    const pitchRad = pitch * Math.PI / 180;
    const yawRad = yaw * Math.PI / 180;

    // 击球初速度矢量三维分解 (朝向 Z 轴正方向发球，发球人正面视角下，右偏为 -X 方向)
    let vx = -v0 * Math.cos(pitchRad) * Math.sin(yawRad);
    let vy = v0 * Math.sin(pitchRad);
    let vz = v0 * Math.cos(pitchRad) * Math.cos(yawRad);

    const dt = 0.004; // 精细仿真步长：4毫秒
    const maxSteps = 1500; // 防止无限死循环

    // 将质量项整合入风阻系数中：a_drag = - (Cd * rho * A / 2m) * v^2 * dir = - k * v * vec_v
    // 这里用户控制的 dragCoeff 即代表整合后的加速度风阻因子
    const k = dragCoeff; 

    trajectory.push({ x, y, z, vx, vy, vz, t: 0, status: 'FLIGHT' });

    let netHitChecked = false;

    for (let step = 1; step < maxSteps; step++) {
        const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
        
        // 1. 计算空气阻力加速度分量
        const ax_drag = -k * speed * vx;
        const ay_drag = -k * speed * vy;
        const az_drag = -k * speed * vz;

        // 2. 总加速度求解 (重力 g 加速度沿 Y 轴负向)
        const ax = ax_drag;
        const ay = -gravity + ay_drag;
        const az = az_drag;

        // 3. 积分更新速度 (Euler-Chromer 稳定性极佳)
        vx += ax * dt;
        vy += ay * dt;
        vz += az * dt;

        // 4. 积分更新位置
        x += vx * dt;
        y += vy * dt;
        z += vz * dt;

        const currentT = step * dt;

        // A. 球网碰撞判定
        // 当球正好穿过球网平面 (Z = 0) 时
        const lastPoint = trajectory[trajectory.length - 1];
        if (!netHitChecked && ((lastPoint.z < 0 && z >= 0) || (lastPoint.z > 0 && z <= 0))) {
            netHitChecked = true;
            // 线性插值，计算刚好到达 Z = 0 时球的精确 X 和 Y 坐标
            const ratio = -lastPoint.z / (z - lastPoint.z);
            const xCross = lastPoint.x + ratio * (x - lastPoint.x);
            const yCross = lastPoint.y + ratio * (y - lastPoint.y);

            // BWF 球网高度模型：两端高 1.55m，中间高 1.524m。采用线性插值建模
            const netHeightAtX = 1.524 + (0.026 * (Math.min(Math.abs(xCross), 3.05) / 3.05));

            // 判断球体是否处于球网阻挡区域 (网柱外也视作界外，这里仅计算是否挂网)
            if (Math.abs(xCross) <= 3.05 && yCross <= netHeightAtX) {
                // 触网！物理运动改变，球失去动能垂直下落
                x = xCross;
                y = yCross;
                z = 0;
                vx = 0;
                vy = -0.5; // 轻微重力垂直滑落
                vz = 0;
                trajectory.push({ x, y, z, vx, vy, vz, t: currentT, status: 'NET_COLLISION' });
                
                // 模拟沿球网滑落到底面
                while (y > 0) {
                    y += vy * 0.05; // 快速落地
                    if (y < 0) y = 0;
                    trajectory.push({ x, y, z, vx, vy, vz, t: currentT + 0.1, status: 'NET_COLLISION' });
                }
                break;
            }
        }

        // B. 落地碰撞判定
        if (y <= 0) {
            y = 0;
            trajectory.push({ x, y, z, vx, vy, vz, t: currentT, status: 'GROUNDED' });
            break;
        }

        // C. 飞离场区太远判定 (防数值爆炸溢出)
        if (Math.abs(x) > 20 || Math.abs(z) > 30 || y > 15) {
            trajectory.push({ x, y, z, vx, vy, vz, t: currentT, status: 'OUT_OF_BOUNDS' });
            break;
        }

        trajectory.push({ x, y, z, vx, vy, vz, t: currentT, status: 'FLIGHT' });
    }

    return trajectory;
}

// ==========================================================================
// 8. 实时轨迹预测线渲染器 (Trajectory Predictor)
// ==========================================================================
function updateTrajectoryPrediction() {
    if (isAnimating) return; // 正在进行动态发球时不渲染预测线

    // A. 读取控制滑块数值
    const x0 = getSliderVal('server-x');
    const z0 = getSliderVal('server-z');
    const y0 = getSliderVal('server-y');
    const yaw = getSliderVal('angle-yaw');
    const pitch = getSliderVal('angle-pitch');
    const v0 = getSliderVal('serve-v0');
    const dragCoeff = getSliderVal('drag-coeff');

    // B. 更新 3D 场景中羽毛球的初始预览站位
    shuttlecock.position.set(x0, y0, z0);
    // 初始静止时，羽毛球羽裙朝后瞄准
    const pitchRad = pitch * Math.PI / 180;
    const yawRad = yaw * Math.PI / 180;
    const vx_aim = Math.cos(pitchRad) * Math.sin(yawRad);
    const vy_aim = Math.sin(pitchRad);
    const vz_aim = Math.cos(pitchRad) * Math.cos(yawRad);
    alignShuttlecockRotation(vx_aim, vy_aim, vz_aim);

    // C. 运行动力学计算
    const path = calculatePhysicsTrajectory(x0, y0, z0, v0, pitch, yaw, dragCoeff, G);

    // D. 绘制预测点阵
    // 步长筛选，利用线性比例均匀取样，使 MAX_TRAJECTORY_POINTS 个小球完美平分整条物理轨迹 (保证首尾全覆盖，直至落地)
    const totalDots = MAX_TRAJECTORY_POINTS;
    let pointIdx = 0;
    
    if (path.length > 0) {
        for (let k = 0; k < totalDots; k++) {
            // 计算当前小球对应的物理轨迹索引，四舍五入取整
            const pathIdx = Math.min(path.length - 1, Math.round(k * (path.length - 1) / (totalDots - 1)));
            const pt = path[pathIdx];
            const dot = trajectoryPoints[pointIdx];
            
            dot.position.set(pt.x, pt.y, pt.z);
            dot.visible = true;

            // 特效：如果是高度违例发球，轨迹前段变红色以警告！
            if (y0 > 1.15) {
                dot.material.color.setHex(0xff0055);
            } else {
                // 正常时，展现亮眼的荧光蓝色
                dot.material.color.setHex(0x00f0ff);
            }

            pointIdx++;
        }
    }

    // 隐藏剩余未用到的多余点阵 (防御性代码)
    for (let i = pointIdx; i < MAX_TRAJECTORY_POINTS; i++) {
        trajectoryPoints[i].visible = false;
    }
}

// 隐藏整条预测线
function hideTrajectoryPrediction() {
    for (let i = 0; i < MAX_TRAJECTORY_POINTS; i++) {
        trajectoryPoints[i].visible = false;
    }
}

// ==========================================================================
// 9. 判定判定系统与裁判裁决 (BWF Referee & Rules Decider)
// ==========================================================================
function judgeServe(startHeight, endState) {
    // 1. 优先判定高度违例 (BWF 9.1.6 官方硬限制 1.15m)
    if (startHeight > 1.15) {
        return { success: false, code: 'HEIGHT_FAULT', cn: '高度违例 HEIGHT FAULT' };
    }

    // 2. 判定挂网/未过网
    if (endState.status === 'NET_COLLISION') {
        return { success: false, code: 'NET_FAULT', cn: '未过网 NET FAULT' };
    }

    // 3. 飞离外层宇宙
    if (endState.status === 'OUT_OF_BOUNDS') {
        return { success: false, code: 'OUT_OF_BOUNDS', cn: '界外球 OUT' };
    }

    // 4. 解析落点坐标
    const lx = endState.x;
    const lz = endState.z;
    const isSingles = gameMode === 'singles';
    const isRight = serveSide === 'right';

    // 如果球落回发球方半区 (Z < 0)，直接判定为未过网
    if (lz <= 0) {
        return { success: false, code: 'NET_FAULT', cn: '未过网 SHORT' };
    }

    // A. 判定落区对角错误 (Wrong Court)
    // 右半区发球 (站在 X < 0)：必须落在接发球方的右半区 (即发球人视角下的左半区 X >= 0)
    // 左半区发球 (站在 X > 0)：必须落在接发球方的左半区 (即发球人视角下的右半区 X <= 0)
    if (isRight && lx < -0.02) { // 给予 2cm 滚珠误差线宽缓冲
        return { success: false, code: 'WRONG_COURT', cn: '落区错误 WRONG COURT' };
    }
    if (!isRight && lx > 0.02) {
        return { success: false, code: 'WRONG_COURT', cn: '落区错误 WRONG COURT' };
    }

    // B. 判定前发球线违例 (短球 Short Out)
    // 接发球前发球线距离网 1.98m (即 Z 必须 >= 1.98)
    if (lz < 1.98 - 0.02) {
        return { success: false, code: 'SHORT_OUT', cn: '短球 SHORT OUT' };
    }

    // C. 判定后发球线违例 (长球 Long Out)
    // 单打后边界限为 Z = 6.70m
    // 双打后发球线为 Z = 5.94m
    const maxZ = isSingles ? 6.70 : 5.94;
    if (lz > maxZ + 0.02) {
        return { success: false, code: 'LONG_OUT', cn: '长球 LONG OUT' };
    }

    // D. 判定侧边线违例 (宽球 Wide Out)
    // 单打侧边线为 X = ±2.59m
    // 双打侧边线为 X = ±3.05m
    const maxX = isSingles ? 2.59 : 3.05;
    if (Math.abs(lx) > maxX + 0.02) {
        return { success: false, code: 'WIDE_OUT', cn: '出边线 WIDE OUT' };
    }

    // E. 恭喜！判定为有效好球！(IN)
    return { success: true, code: 'IN', cn: '界内 IN!' };
}

// ==========================================================================
// 10. 交互控制器事件绑定 (User Interface Binding)
// ==========================================================================
function getSliderVal(id) {
    return parseFloat(document.getElementById(`slider-${id}`).value);
}

function setSliderVal(id, val) {
    document.getElementById(`slider-${id}`).value = val;
    triggerSliderUpdate(id);
}

function triggerSliderUpdate(id) {
    const val = getSliderVal(id);
    let displayVal = val;
    let format = val.toFixed(2);

    // 格式化输出
    if (id === 'angle-yaw' || id === 'angle-pitch') {
        format = val.toFixed(1) + '°';
    } else if (id === 'serve-v0') {
        format = val.toFixed(1) + ' m/s';
    } else if (id === 'drag-coeff') {
        format = val.toFixed(3);
    } else {
        format = val.toFixed(2) + ' m';
    }

    document.getElementById(`val-${id}`).innerText = format;

    // 针对发球高度 (slider-server-y) 进行 BWF 限高 1.15m 特殊红光警告逻辑
    if (id === 'server-y') {
        const heightIndicator = document.getElementById('height-status-indicator');
        const heightValDisplay = document.getElementById('val-server-y');
        const heightGroup = document.getElementById('height-group');
        const warningMsg = document.getElementById('height-warning-msg');

        heightIndicator.innerText = val.toFixed(2) + ' m';

        if (val > 1.15) {
            // 超出 1.15m 触发警报
            heightIndicator.className = 'value text-glow-red';
            heightValDisplay.className = 'val-display value-alert-red';
            heightGroup.className = 'control-group warning-glow-border';
            warningMsg.className = 'warning-text-visible';
        } else {
            // 安全高度
            heightIndicator.className = 'value text-glow-green';
            heightValDisplay.className = 'val-display value-alert-green';
            heightGroup.className = 'control-group';
            warningMsg.className = 'warning-text-hidden';
        }
    }

    // 针对阻力系数 (drag-coeff) 进行球速单选框状态反向同步 (上海低海拔标定)
    if (id === 'drag-coeff') {
        const speed77 = document.querySelector('input[name="shuttle-speed"][value="77"]');
        const speed76 = document.querySelector('input[name="shuttle-speed"][value="76"]');
        if (speed77 && speed76) {
            if (Math.abs(val - 0.160) < 0.0001) {
                speed77.checked = true;
            } else if (Math.abs(val - 0.172) < 0.0001) {
                speed76.checked = true;
            } else {
                // 如果是自定义阻力，把单选框都取消选中
                speed77.checked = false;
                speed76.checked = false;
            }
        }
    }

    // 实时更新 3D 轨迹预测线
    updateTrajectoryPrediction();
}

// 绑定各类交互滑块
function setupUIListeners() {
    const sliders = ['server-x', 'server-z', 'server-y', 'angle-yaw', 'angle-pitch', 'serve-v0', 'drag-coeff'];
    sliders.forEach(id => {
        const el = document.getElementById(`slider-${id}`);
        // 拖拽滑块时实时响应
        el.addEventListener('input', () => triggerSliderUpdate(id));
        // 初始化显示值
        triggerSliderUpdate(id);
    });

    // 监听单双打游戏模式切换
    const modeRadio = document.getElementsByName('game-mode');
    modeRadio.forEach(radio => {
        radio.addEventListener('change', (e) => {
            gameMode = e.target.value;
            // 模式切换时自动校准左右站位的移动滑块边界
            calibratePositionSliders();
            // 更新高亮边界
            updateZoneHighlights();
            updateTrajectoryPrediction();
        });
    });

    // 监听左/右半区发球切换
    const sideRadio = document.getElementsByName('serve-court');
    sideRadio.forEach(radio => {
        radio.addEventListener('change', (e) => {
            serveSide = e.target.value;
            // 自动校正发球位置，使其符合发球半区规则（比如右发球区 X > 0，左发球区 X < 0）
            calibratePositionSliders();
            updateZoneHighlights();
            updateTrajectoryPrediction();
        });
    });

    // 监听球速型号切换 (77速 vs 76速) - 针对上海低海拔界定值
    const speedRadio = document.getElementsByName('shuttle-speed');
    speedRadio.forEach(radio => {
        radio.addEventListener('change', (e) => {
            const speed = e.target.value;
            const sliderDrag = document.getElementById('slider-drag-coeff');
            if (speed === '77') {
                // 上海低海拔地区标准 77速球 (春秋)：阻力系数 Cd = 0.160
                sliderDrag.value = 0.160;
            } else if (speed === '76') {
                // 上海低海拔地区标准 76速球 (炎热夏季)：阻力系数 Cd = 0.172
                sliderDrag.value = 0.172;
            }
            triggerSliderUpdate('drag-coeff');
        });
    });

    // 自动发球定位校准
    calibratePositionSliders();

    // 发球按钮
    document.getElementById('btn-serve').addEventListener('click', startServeAnimation);
    // 重置按钮
    document.getElementById('btn-reset').addEventListener('click', resetSimulation);
    // 清空历史记录
    document.getElementById('btn-clear-stats').addEventListener('click', clearHistory);

    // 绑定视角预设按钮
    document.getElementById('cam-server').addEventListener('click', (e) => selectCameraView('server', e.target));
    document.getElementById('cam-umpire').addEventListener('click', (e) => selectCameraView('umpire', e.target));
    document.getElementById('cam-top').addEventListener('click', (e) => selectCameraView('top', e.target));
    document.getElementById('cam-receiver').addEventListener('click', (e) => selectCameraView('receiver', e.target));

    // 绑定移动端抽屉控制面板折叠按钮
    const toggleCtrlBtn = document.getElementById('btn-toggle-ctrl');
    const toggleStatsBtn = document.getElementById('btn-toggle-stats');
    const toggleCamBtn = document.getElementById('btn-toggle-cam');
    const ctrlPanel = document.getElementById('control-panel');
    const statsPanel = document.getElementById('stats-panel');
    const mobileCamPanel = document.getElementById('mobile-camera-panel');

    if (toggleCtrlBtn) {
        toggleCtrlBtn.addEventListener('click', () => {
            const isShow = ctrlPanel.classList.toggle('show');
            toggleCtrlBtn.classList.toggle('active', isShow);
            if (isShow) {
                statsPanel.classList.remove('show');
                mobileCamPanel.classList.remove('show');
                if (toggleStatsBtn) toggleStatsBtn.classList.remove('active');
                if (toggleCamBtn) toggleCamBtn.classList.remove('active');
            }
        });
    }

    if (toggleStatsBtn) {
        toggleStatsBtn.addEventListener('click', () => {
            const isShow = statsPanel.classList.toggle('show');
            toggleStatsBtn.classList.toggle('active', isShow);
            if (isShow) {
                ctrlPanel.classList.remove('show');
                mobileCamPanel.classList.remove('show');
                if (toggleCtrlBtn) toggleCtrlBtn.classList.remove('active');
                if (toggleCamBtn) toggleCamBtn.classList.remove('active');
            }
        });
    }

    if (toggleCamBtn) {
        toggleCamBtn.addEventListener('click', () => {
            const isShow = mobileCamPanel.classList.toggle('show');
            toggleCamBtn.classList.toggle('active', isShow);
            if (isShow) {
                ctrlPanel.classList.remove('show');
                statsPanel.classList.remove('show');
                if (toggleCtrlBtn) toggleCtrlBtn.classList.remove('active');
                if (toggleStatsBtn) toggleStatsBtn.classList.remove('active');
            }
        });
    }

    // 绑定微调按钮事件 (触控设备精确调节)
    setupFineTuneButtons();

    // 绑定移动端视角切换按钮
    setupMobileCameraButtons();

    // 绑定触摸手势提示关闭按钮
    const dismissHintBtn = document.getElementById('btn-dismiss-hint');
    if (dismissHintBtn) {
        dismissHintBtn.addEventListener('click', () => {
            document.getElementById('touch-hint-overlay').classList.remove('show');
            localStorage.setItem('touchHintDismissed', 'true');
        });
    }
}

// 自动限制和设定发球 X/Z 站位滑块的极值，避免非合规站位
function calibratePositionSliders() {
    const sliderX = document.getElementById('slider-server-x');
    const sliderZ = document.getElementById('slider-server-z');
    const isRight = serveSide === 'right';

    if (isRight) {
        // 右半区站位：以发球人正面视角为基准，右半区 X 必须为负 [-2.8, -0.1]
        sliderX.min = -2.8;
        sliderX.max = -0.1;
        if (parseFloat(sliderX.value) >= 0) {
            sliderX.value = -1.0;
        }
    } else {
        // 左半区站位：以发球人正面视角为基准，左半区 X 必须为正 [0.1, 2.8]
        sliderX.min = 0.1;
        sliderX.max = 2.8;
        if (parseFloat(sliderX.value) <= 0) {
            sliderX.value = 1.0;
        }
    }

    triggerSliderUpdate('server-x');
}

// ==========================================================================
// 11. 3D 动画与运动渲染循环 (Physics Animation Loop)
// ==========================================================================
// 根据三维速度向量 align 调整羽毛球的俯仰角和偏航角，确保球头朝前飞行
function alignShuttlecockRotation(vx, vy, vz) {
    // 我们的羽毛球模型，Y轴负向是球头。
    // 我们需要把羽毛球模型局部的 (0, -1, 0) 对齐到飞行速度向量 (vx, vy, vz)
    const velocityVec = new THREE.Vector3(vx, vy, vz).normalize();
    const localHeadDirection = new THREE.Vector3(0, -1, 0);

    // 利用四元数将球体旋转对齐到速度矢量
    const quaternion = new THREE.Quaternion();
    quaternion.setFromUnitVectors(localHeadDirection, velocityVec);
    shuttlecock.setRotationFromQuaternion(quaternion);
}

// 点击发球，触发 3D 动态飞行轨迹动画
function startServeAnimation() {
    if (isAnimating) return;

    // 如果是移动端，发球时自动收回滑动面板，让出最广阔的 3D 全景视野以观察飞行
    if (window.innerWidth <= 768) {
        const ctrlPanel = document.getElementById('control-panel');
        const statsPanel = document.getElementById('stats-panel');
        const toggleCtrlBtn = document.getElementById('btn-toggle-ctrl');
        const toggleStatsBtn = document.getElementById('btn-toggle-stats');
        
        if (ctrlPanel) ctrlPanel.classList.remove('show');
        if (statsPanel) statsPanel.classList.remove('show');
        if (toggleCtrlBtn) toggleCtrlBtn.classList.remove('active');
        if (toggleStatsBtn) toggleStatsBtn.classList.remove('active');
    }

    // A. 读取最新参数，预先计算轨迹数组
    const x0 = getSliderVal('server-x');
    const z0 = getSliderVal('server-z');
    const y0 = getSliderVal('server-y');
    const yaw = getSliderVal('angle-yaw');
    const pitch = getSliderVal('angle-pitch');
    const v0 = getSliderVal('serve-v0');
    const dragCoeff = getSliderVal('drag-coeff');

    animationTrajectory = calculatePhysicsTrajectory(x0, y0, z0, v0, pitch, yaw, dragCoeff, G);
    
    if (animationTrajectory.length === 0) return;

    // B. 进入发球中状态，冻结参数修改
    isAnimating = true;
    animationStep = 0;
    hideTrajectoryPrediction();
    disableControls(true);

    // 清除上一次的涟漪和落点标识
    clearLandingVisuals();

    // 更新顶部裁判HUD为“飞行中”
    const hud = document.getElementById('referee-judgment');
    hud.innerText = "飞行中 FLYING...";
    hud.className = "value text-glow-yellow";

    // 触发粒子喷射动效
    spawnImpactParticles(x0, y0, z0);
}

// 动画每帧物理更新
function animateShuttlecockFlight() {
    if (!isAnimating || animationTrajectory.length === 0) return;

    if (animationStep < animationTrajectory.length) {
        const frameData = animationTrajectory[animationStep];
        
        // 更新 3D 坐标
        shuttlecock.position.set(frameData.x, frameData.y, frameData.z);
        
        // 动态调整羽毛球姿态旋转
        alignShuttlecockRotation(frameData.vx, frameData.vy, frameData.vz);

        // 动态数据报表更新
        updateLiveStatsHUD(frameData);

        animationStep += 2; // 每帧向前递增 2 步，优化动画速度，使其看起来真实流畅
    } else {
        // 物理动画结束，到达落地或挂网状态！
        finishServeAnimation();
    }
}

// 实时数据显示面板更新
function updateLiveStatsHUD(frame) {
    document.getElementById('metric-flight-time').innerText = frame.t.toFixed(2) + ' s';
    
    // 计算并展示当前轨迹中的最高飞行高度
    let peak = 0;
    const currentStep = Math.min(animationStep, animationTrajectory.length - 1);
    for (let i = 0; i <= currentStep; i++) {
        if (animationTrajectory[i].y > peak) peak = animationTrajectory[i].y;
    }
    document.getElementById('metric-peak-height').innerText = peak.toFixed(2) + ' m';
    
    // 实时速度大小
    const speed = Math.sqrt(frame.vx*frame.vx + frame.vy*frame.vy + frame.vz*frame.vz);
    document.getElementById('metric-landing-speed').innerText = speed.toFixed(1) + ' m/s';
    
    // 飞行的 Z 轴距离 (落地时为有效落地点)
    const dist = Math.abs(frame.z - getSliderVal('server-z'));
    document.getElementById('metric-landing-dist').innerText = dist.toFixed(2) + ' m';
}

// 发球结束，展示结果判定与特效
function finishServeAnimation() {
    isAnimating = false;
    const finalFrame = animationTrajectory[animationTrajectory.length - 1];
    
    // 强制将球贴地或网柱高度
    shuttlecock.position.set(finalFrame.x, finalFrame.y, finalFrame.z);

    // 运行裁判判定系统
    const y0 = getSliderVal('server-y');
    const judgment = judgeServe(y0, finalFrame);

    // 展示最终落地统计指标
    document.getElementById('metric-flight-time').innerText = finalFrame.t.toFixed(2) + ' s';
    
    let maxH = 0;
    animationTrajectory.forEach(pt => { if (pt.y > maxH) maxH = pt.y; });
    document.getElementById('metric-peak-height').innerText = maxH.toFixed(2) + ' m';

    const endSpeed = Math.sqrt(finalFrame.vx*finalFrame.vx + finalFrame.vy*finalFrame.vy + finalFrame.vz*finalFrame.vz);
    document.getElementById('metric-landing-speed').innerText = endSpeed.toFixed(1) + ' m/s';

    const finalDist = Math.abs(finalFrame.z - getSliderVal('server-z'));
    document.getElementById('metric-landing-dist').innerText = finalDist.toFixed(2) + ' m';

    // A. 顶部裁判 HUD 闪烁展示红/绿结果
    const hud = document.getElementById('referee-judgment');
    hud.innerText = judgment.cn;
    hud.className = `value ${judgment.success ? 'text-glow-green' : 'text-glow-red'}`;

    // B. 地面生成视觉反馈 (绿圈/红圈 + 落点标记)
    spawnLandingVisuals(finalFrame.x, finalFrame.z, judgment.success);

    // C. 写入历史表格记录并重置胜率
    addHistoryRecord(judgment, y0, getSliderVal('serve-v0'), getSliderVal('angle-pitch'));

    // D. 启用控制器
    disableControls(false);
}

// 控制器锁定切换
function disableControls(disable) {
    const controlsList = [
        'slider-server-x', 'slider-server-z', 'slider-server-y',
        'slider-angle-yaw', 'slider-angle-pitch', 'slider-serve-v0', 'slider-drag-coeff',
        'btn-serve'
    ];
    controlsList.forEach(id => {
        document.getElementById(id).disabled = disable;
    });

    const radios = document.querySelectorAll('input[type=radio]');
    radios.forEach(r => r.disabled = disable);

    const serveBtn = document.getElementById('btn-serve');
    if (disable) {
        serveBtn.classList.remove('animate-pulse');
        serveBtn.style.opacity = 0.5;
        serveBtn.style.cursor = 'not-allowed';
    } else {
        serveBtn.classList.add('animate-pulse');
        serveBtn.style.opacity = 1.0;
        serveBtn.style.cursor = 'pointer';
    }
}

// 重置模拟系统，恢复发球前就绪态
function resetSimulation() {
    isAnimating = false;
    animationTrajectory = [];
    animationStep = 0;
    
    clearLandingVisuals();
    disableControls(false);

    const hud = document.getElementById('referee-judgment');
    hud.innerText = "就绪 READY";
    hud.className = "value text-glow-green";

    // 重新计算并展示实时发车轨迹线
    updateTrajectoryPrediction();
}

// ==========================================================================
// 12. 落点涟漪与标记视觉特效 (Visual Effects)
// ==========================================================================
// 在落地处生成绚丽的扩大光圈 (Ripple) 以及一个发光的小定位大头针 (Marker)
function spawnLandingVisuals(x, z, success) {
    const color = success ? 0x39ff14 : 0xff0055; // 绿好红坏

    // 1. 创建发光大头针 Marker (一个小圆锥)
    const markerGeo = new THREE.CylinderGeometry(0.0, 0.05, 0.25, 8);
    const markerMat = new THREE.MeshBasicMaterial({ color: color });
    landingMarker = new THREE.Mesh(markerGeo, markerMat);
    landingMarker.position.set(x, 0.125, z); // 刚好立在地面上
    scene.add(landingMarker);

    // 2. 创建用于涟漪扩散的环面
    const ringGeo = new THREE.RingGeometry(0.01, 0.3, 30);
    const ringMat = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide
    });
    landingRipple = new THREE.Mesh(ringGeo, ringMat);
    landingRipple.rotation.x = -Math.PI / 2;
    landingRipple.position.set(x, 0.005, z);
    scene.add(landingRipple);
}

// 动画主循环中实时将涟漪扩大并淡出
function updateLandingRippleAnimation() {
    if (landingRipple) {
        landingRipple.scale.x += 0.08;
        landingRipple.scale.y += 0.08;
        landingRipple.material.opacity -= 0.025;
        
        // 完全淡出后销毁涟漪平面
        if (landingRipple.material.opacity <= 0) {
            scene.remove(landingRipple);
            landingRipple = null;
        }
    }
}

// 击球瞬间的粒子发射爆炸动效
function spawnImpactParticles(x, y, z) {
    const particleCount = 15;
    const pGroup = new THREE.Group();
    
    const pGeo = new THREE.SphereGeometry(0.015, 6, 6);
    const pMat = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.9
    });

    const particles = [];
    for (let i = 0; i < particleCount; i++) {
        const p = new THREE.Mesh(pGeo, pMat);
        p.position.set(x, y, z);
        
        // 随机爆炸方向
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI;
        const speed = 0.5 + Math.random() * 1.5;

        p.userData = {
            vx: speed * Math.sin(phi) * Math.cos(theta),
            vy: speed * Math.cos(phi),
            vz: speed * Math.sin(phi) * Math.sin(theta),
            life: 1.0
        };

        pGroup.add(p);
        particles.push(p);
    }

    scene.add(pGroup);

    // 简单的自主帧更新函数，让粒子散开并消失
    function animateParticles() {
        let alive = false;
        particles.forEach(p => {
            if (p.userData.life > 0) {
                p.position.x += p.userData.vx * 0.016;
                p.position.y += p.userData.vy * 0.016;
                p.position.z += p.userData.vz * 0.016;
                p.userData.life -= 0.04;
                p.material.opacity = p.userData.life;
                alive = true;
            }
        });

        if (alive) {
            requestAnimationFrame(animateParticles);
        } else {
            scene.remove(pGroup);
        }
    }

    animateParticles();
}

function clearLandingVisuals() {
    if (landingMarker) {
        scene.remove(landingMarker);
        landingMarker = null;
    }
    if (landingRipple) {
        scene.remove(landingRipple);
        landingRipple = null;
    }
}

// ==========================================================================
// 13. 历史记录与成绩单数据管理器
// ==========================================================================
function addHistoryRecord(judgment, height, speed, angle) {
    totalCount++;
    if (judgment.success) successCount++;

    // A. 重新计算成功率
    const rate = Math.round((successCount / totalCount) * 100);
    document.getElementById('stats-success-rate').innerText = rate + '%';
    
    // 如果发球失败，胜率显示亮红，如果成功则亮绿
    const statsIndicator = document.getElementById('stats-success-rate');
    if (rate >= 80) statsIndicator.className = "value text-glow-green";
    else if (rate >= 50) statsIndicator.className = "value text-glow-yellow";
    else statsIndicator.className = "value text-glow-red";

    // B. 获取表体，插入新纪录行
    const tbody = document.getElementById('history-tbody');
    
    // 移除空白占位行
    const placeholder = tbody.querySelector('.placeholder-row');
    if (placeholder) {
        tbody.removeChild(placeholder);
    }

    const row = document.createElement('tr');
    
    const modeLabel = gameMode === 'singles' ? '单打' : '双打';
    const sideLabel = serveSide === 'right' ? '右发' : '左发';
    const resClass = judgment.success ? 'res-in' : (judgment.code === 'HEIGHT_FAULT' ? 'res-warning' : 'res-out');

    row.innerHTML = `
        <td>#${totalCount}</td>
        <td>${modeLabel}(${sideLabel})</td>
        <td>${speed.toFixed(1)}m/s</td>
        <td>${angle.toFixed(1)}°</td>
        <td>${height.toFixed(2)}m</td>
        <td>${shuttlecock.position.z.toFixed(2)}m</td>
        <td class="${resClass}">${judgment.cn.split(' ')[0]}</td>
    `;

    // 始终将最新发球纪录插入在表格顶部，方便观看
    tbody.insertBefore(row, tbody.firstChild);
}

function clearHistory() {
    totalCount = 0;
    successCount = 0;
    document.getElementById('stats-success-rate').innerText = '100%';
    document.getElementById('stats-success-rate').className = 'value text-glow-blue';

    const tbody = document.getElementById('history-tbody');
    tbody.innerHTML = `
        <tr class="placeholder-row">
            <td colspan="7">暂无发球记录，调节左侧滑块并点击发球吧！</td>
        </tr>
    `;
    resetSimulation();
}

// ==========================================================================
// 14A. 触控微调按钮控制器
// ==========================================================================
function setupFineTuneButtons() {
    const groups = document.querySelectorAll('.fine-tune-group');
    groups.forEach(group => {
        const targetId = group.dataset.target;
        const step = parseFloat(group.dataset.step);
        const slider = document.getElementById(targetId);
        if (!slider) return;

        const btns = group.querySelectorAll('.fine-tune-btn');
        btns.forEach(btn => {
            // 同时支持 click 和 touchstart，避免触摸延迟
            btn.addEventListener('touchstart', (e) => {
                e.preventDefault();
                e.stopPropagation();
                adjustSlider(slider, step, parseInt(btn.dataset.dir));
            }, { passive: false });
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                adjustSlider(slider, step, parseInt(btn.dataset.dir));
            });
        });
    });
}

function adjustSlider(slider, step, direction) {
    let val = parseFloat(slider.value);
    const min = parseFloat(slider.min);
    const max = parseFloat(slider.max);
    val += step * direction;
    val = Math.max(min, Math.min(max, val));
    // 根据 step 精度格式化
    const stepStr = step.toString();
    const decimals = stepStr.includes('.') ? stepStr.split('.')[1].length : 0;
    slider.value = val.toFixed(decimals);
    // 触发 input 事件，让现有逻辑响应
    slider.dispatchEvent(new Event('input'));
}

// ==========================================================================
// 14B. 移动端视角切换按钮绑定
// ==========================================================================
function setupMobileCameraButtons() {
    const views = [
        { id: 'cam-server-mobile', view: 'server' },
        { id: 'cam-umpire-mobile', view: 'umpire' },
        { id: 'cam-top-mobile', view: 'top' },
        { id: 'cam-receiver-mobile', view: 'receiver' },
    ];

    views.forEach(item => {
        const btn = document.getElementById(item.id);
        if (btn) {
            btn.addEventListener('click', () => {
                // 更新移动端按钮高亮
                document.querySelectorAll('#mobile-camera-panel .btn-cam').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                // 同时更新桌面端按钮高亮状态（保持同步）
                document.querySelectorAll('#camera-panel .btn-cam').forEach(b => b.classList.remove('active'));
                const desktopBtn = document.getElementById('cam-' + item.view);
                if (desktopBtn) desktopBtn.classList.add('active');
                // 切换视角
                resetCamera(item.view);
            });
        }
    });
}

// ==========================================================================
// 14C. 触摸滑动手势 (滑动关闭抽屉面板)
// ==========================================================================
function initTouchGestures() {
    // 触摸手势提示：首次访问时显示（触控设备）
    const hintOverlay = document.getElementById('touch-hint-overlay');
    if (hintOverlay && 'ontouchstart' in window) {
        const dismissed = localStorage.getItem('touchHintDismissed');
        if (!dismissed) {
            // 延迟 800ms 显示，避免页面刚加载时的突兀
            setTimeout(() => {
                hintOverlay.classList.add('show');
            }, 800);
        }
    }

    // 为控制面板和数据面板添加滑动关闭手势
    setupSwipeToClose('control-panel', 'left');
    setupSwipeToClose('stats-panel', 'right');
    setupSwipeToClose('mobile-camera-panel', 'right');
}

function setupSwipeToClose(panelId, edge) {
    const panel = document.getElementById(panelId);
    if (!panel) return;

    let startX = 0;
    let startY = 0;
    let isSwiping = false;

    panel.addEventListener('touchstart', (e) => {
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        isSwiping = true;
    }, { passive: true });

    panel.addEventListener('touchmove', (e) => {
        if (!isSwiping) return;
        const touch = e.touches[0];
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;

        // 水平滑动超过 40px 且垂直偏移较小，判定为关闭手势
        if (Math.abs(dx) > 40 && Math.abs(dy) < Math.abs(dx) * 0.6) {
            if (edge === 'left' && dx < 0) {
                // 左侧面板，向左滑动关闭
                closePanel(panelId);
                isSwiping = false;
            } else if (edge === 'right' && dx > 0) {
                // 右侧面板，向右滑动关闭
                closePanel(panelId);
                isSwiping = false;
            }
        }
    }, { passive: true });

    panel.addEventListener('touchend', () => {
        isSwiping = false;
    }, { passive: true });
}

function closePanel(panelId) {
    const panel = document.getElementById(panelId);
    if (!panel || !panel.classList.contains('show')) return;

    panel.classList.remove('show');

    // 同步更新对应的切换按钮状态
    const map = {
        'control-panel': 'btn-toggle-ctrl',
        'stats-panel': 'btn-toggle-stats',
        'mobile-camera-panel': 'btn-toggle-cam',
    };
    const btnId = map[panelId];
    if (btnId) {
        const btn = document.getElementById(btnId);
        if (btn) btn.classList.remove('active');
    }
}

// ==========================================================================
// 14. 视角平滑转换控制器 (Camera view presets)
// ==========================================================================
function resetCamera(view) {
    if (!camera || !controls) return;

    // 默认恢复平移原点
    controls.target.set(0, 0.8, 0);

    const x0 = getSliderVal('server-x');
    const z0 = getSliderVal('server-z');
    const y0 = getSliderVal('server-y');

    if (view === 'server') {
        // A. 发球者背后视角 (后上方向前看)
        camera.position.set(x0 * 1.2, y0 + 1.2, z0 - 1.8);
        controls.target.set(0, 1.0, 3.0); // 瞄准球网中心对过
    } else if (view === 'umpire') {
        // B. 裁判席视线 (侧方网柱高处俯瞰)
        camera.position.set(5.5, 2.6, 0);
        controls.target.set(0, 0.6, 0.8);
    } else if (view === 'top') {
        // C. 上帝高空俯视 (直上直下)
        camera.position.set(0, 10.5, 0.01); // 0.01 微偏，避免万向节锁死
        controls.target.set(0, 0, 0);
    } else if (view === 'receiver') {
        // D. 接发球者防守视角 (隔网反向观察发球飞行)
        // 发球人在右半区 (X < 0)，接发球人在斜对角的右半区 (X > 0)
        const rx = serveSide === 'right' ? 1.2 : -1.2; // 对角侧站立
        camera.position.set(rx, 1.6, 5.5);
        controls.target.set(x0, y0, z0); // 直接盯着发球人
    }

    controls.update();
}

// 选定预设视角并高亮按钮
function selectCameraView(view, btnElement) {
    // 移除桌面端原有高亮
    document.querySelectorAll('#camera-panel .btn-cam').forEach(btn => {
        btn.classList.remove('active');
    });
    // 激活当前桌面端按钮
    btnElement.classList.add('active');

    // 同步移动端按钮高亮状态
    document.querySelectorAll('#mobile-camera-panel .btn-cam').forEach(btn => {
        btn.classList.remove('active');
    });
    const mobileBtn = document.getElementById('cam-' + view + '-mobile');
    if (mobileBtn) mobileBtn.classList.add('active');

    // 重置视角
    resetCamera(view);
}

// ==========================================================================
// 15. 系统核心循环 (Core Rendering Framework)
// ==========================================================================
function onWindowResize() {
    const container = document.getElementById('canvas-container');
    const width = container.clientWidth;
    const height = container.clientHeight;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
}

// 核心渲染循环函数 (60 FPS)
function animate() {
    requestAnimationFrame(animate);

    // 1. 每帧轨道视角控制器阻尼感平滑更新
    controls.update();

    // 2. 物理飞行轨迹更新
    animateShuttlecockFlight();

    // 3. 落点涟漪波纹扩展淡出更新
    updateLandingRippleAnimation();

    // 4. 重绘 WebGL
    renderer.render(scene, camera);
}

// ==========================================================================
// 16. 开机初始化 (Application Bootstrap)
// ==========================================================================
window.onload = () => {
    // 初始化 3D WebGL
    init3D();
    // 初始化 UI 绑定
    setupUIListeners();
    // 首次计算展示预测线
    updateTrajectoryPrediction();
    // 启动系统循环
    animate();
};
