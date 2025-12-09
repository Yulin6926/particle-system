// =========================================================
// app.js - 完美终极版 (悬停烟花 + 隐藏UI按钮)
// =========================================================

// --- 1. 全局变量 ---
let scene, camera, renderer, particles, geometry, material;
// 保持高粒子数以获得细腻质感
const PARTICLE_COUNT = 25000; 

// 数据数组
let positions;          // 位置
let colors;             // 颜色 
let sizes;              // 大小 
let originalPositions;  // 目标位置
let velocities;         // 速度 (物理计算)

let currentTemplate = 'universe'; 

// 交互变量
let hand1Pos = new THREE.Vector3(-1000, -1000, 0); 
let hand2Pos = new THREE.Vector3(-1000, -1000, 0); 
let scaleFactor = 1.0; 

// 物理/动画变量
const clock = new THREE.Clock();
let isExploding = false;
let explosionTime = 0;
let time = 0;

const videoElement = document.getElementById('webcam-video'); 

// --- UI 设置 ---
const settings = {
    // 视觉
    baseColor: '#00d2ff', 
    opacity: 0.95,        
    sizeMultiplier: 1.2,  
    template: 'universe',
    
    // 物理
    repulsionStrength: 2.5, 
    returnSpeed: 0.04,      
    
    // 系统
    fullscreen: () => { document.documentElement.requestFullscreen(); },
    reset: () => { updateParticleTemplate(settings.template); },
    toggleUI: () => { toggleGUI(); } // 显隐UI功能
};

// =========================================================
// --- 2. 高级着色器 ---
// =========================================================

const vertexShaderCode = `
    uniform float time;
    uniform float sizeMultiplier;
    
    attribute float aSize;   
    attribute vec3 customColor; 
    
    varying vec3 vColor;
    
    void main() {
        vColor = customColor; 
        
        vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
        
        // 银河特有的闪烁逻辑
        float twinkleSpeed = 2.0 + (length(position.xy) * 0.1);
        float twinkle = sin(time * twinkleSpeed + position.x) * 0.2 + 0.8;
        
        // 大小随距离衰减
        gl_PointSize = (aSize * sizeMultiplier * twinkle) * ( 400.0 / -mvPosition.z );
        
        gl_Position = projectionMatrix * mvPosition;
    }
`;

const fragmentShaderCode = `
    uniform float opacity;
    varying vec3 vColor;
    
    void main() {
        float d = length(gl_PointCoord - vec2(0.5, 0.5));
        if (d > 0.5) discard;
        
        // 高级光晕
        float innerGlow = 1.0 - smoothstep(0.0, 0.1, d);
        float outerGlow = 1.0 - smoothstep(0.0, 0.5, d);
        float strength = outerGlow * 0.6 + innerGlow * 0.4;
        strength = pow(strength, 1.5); 
        
        gl_FragColor = vec4( vColor, opacity * strength ); 
    }
`;

// =========================================================
// --- 3. 初始化 Three.js ---
// =========================================================

function initThree() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.z = 35; 

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); 
    document.body.appendChild(renderer.domElement);

    updateParticleTemplate(settings.template); 

    window.addEventListener('resize', onWindowResize, false);
    
    // 创建显隐按钮
    createHideButton();
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}

// =========================================================
// --- 4. 粒子生成核心 ---
// =========================================================

function generateGalaxy(posArray, colorArray, sizeArray) {
    const branches = 3;       
    const spin = 1.2;         
    const radius = 18;        
    const randomness = 0.8;   
    
    const colorInside = new THREE.Color('#ffddaa'); 
    const colorMiddle = new THREE.Color('#ff4060'); 
    const colorOutside = new THREE.Color('#1b3984'); 

    for(let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const r = Math.pow(Math.random(), 1.5) * radius;
        const spinAngle = r * spin;
        const branchAngle = (i % branches) / branches * Math.PI * 2;
        
        const randomX = Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1) * randomness * r;
        const randomY = Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1) * randomness * r;
        const randomZ = Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1) * randomness * r;
        const verticalScale = Math.max(0.1, (1 - r/radius) * 2.0); 
        const yOffset = randomY * verticalScale;

        posArray[i3]     = Math.cos(branchAngle + spinAngle) * r + randomX;
        posArray[i3 + 1] = yOffset; 
        posArray[i3 + 2] = Math.sin(branchAngle + spinAngle) * r + randomZ;

        const mixedColor = colorInside.clone();
        if (r < radius * 0.4) {
            mixedColor.lerp(colorMiddle, r / (radius * 0.4));
        } else {
            mixedColor.copy(colorMiddle);
            mixedColor.lerp(colorOutside, (r - radius * 0.4) / (radius * 0.6));
        }
        
        colorArray[i3]     = mixedColor.r;
        colorArray[i3 + 1] = mixedColor.g;
        colorArray[i3 + 2] = mixedColor.b;
        
        const baseSize = Math.random();
        sizeArray[i] = baseSize * (r < 2 ? 0.5 : 1.2); 
    }
}

function generateStandardTemplate(templateName, posArray, colorArray, sizeArray) {
    const scale = 12; 
    const baseColor = new THREE.Color(settings.baseColor);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        
        if (templateName === 'heart') {
            const t = THREE.MathUtils.randFloatSpread(2 * Math.PI);
            const x = 16 * Math.sin(t) ** 3;
            const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
            posArray[i3] = x * scale * 0.08; 
            posArray[i3 + 1] = y * scale * 0.08;
            posArray[i3 + 2] = THREE.MathUtils.randFloatSpread(2); 
        } 
        else if (templateName === 'flower') {
             const u = Math.random() * 20; 
             const v = Math.random() * Math.PI * 2;
             const r = u * 0.5;
             posArray[i3] = r * Math.cos(v);
             posArray[i3 + 1] = r * Math.sin(v);
             posArray[i3 + 2] = Math.sin(u) * 2;
        }
        else if (templateName === 'firework') {
            // 烟花初始聚集
            const initialSpread = 0.5; 
            posArray[i3] = THREE.MathUtils.randFloatSpread(initialSpread); 
            posArray[i3 + 1] = THREE.MathUtils.randFloatSpread(initialSpread);
            posArray[i3 + 2] = THREE.MathUtils.randFloatSpread(initialSpread);
        }
        else { 
            const r = Math.random() * scale * 0.8;
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            posArray[i3] = r * Math.sin(phi) * Math.cos(theta);
            posArray[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
            posArray[i3 + 2] = r * Math.cos(phi);
        }

        const intensity = 0.5 + Math.random() * 0.8;
        colorArray[i3]     = baseColor.r * intensity;
        colorArray[i3 + 1] = baseColor.g * intensity;
        colorArray[i3 + 2] = baseColor.b * intensity;

        sizeArray[i] = Math.random();
    }
}

function updateParticleTemplate(templateName) {
    currentTemplate = templateName;
    if (particles) scene.remove(particles);
    
    positions = new Float32Array(PARTICLE_COUNT * 3);
    colors = new Float32Array(PARTICLE_COUNT * 3);
    sizes = new Float32Array(PARTICLE_COUNT);
    velocities = new Float32Array(PARTICLE_COUNT * 3);

    if (templateName === 'universe') {
        generateGalaxy(positions, colors, sizes);
    } else {
        generateStandardTemplate(templateName, positions, colors, sizes);
    }
    
    originalPositions = new Float32Array(positions);

    geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('customColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    isExploding = false;
    
    material = new THREE.ShaderMaterial({
        uniforms: {
            opacity: { value: settings.opacity },
            time: { value: 0.0 },
            sizeMultiplier: { value: settings.sizeMultiplier * (window.innerHeight / 1000) } 
        },
        vertexShader: vertexShaderCode,   
        fragmentShader: fragmentShaderCode, 
        blending: THREE.AdditiveBlending, 
        depthTest: false,
        transparent: true
    });

    particles = new THREE.Points(geometry, material);
    scene.add(particles);
    
    if (templateName === 'firework') {
        const cAttr = geometry.attributes.customColor.array;
        for(let i=0; i<PARTICLE_COUNT; i++) {
            const hue = Math.random(); 
            const color = new THREE.Color().setHSL(hue, 1.0, 0.6);
            cAttr[i*3] = color.r;
            cAttr[i*3+1] = color.g;
            cAttr[i*3+2] = color.b;
        }
        geometry.attributes.customColor.needsUpdate = true;
        startExplosion();
    }
}

function startExplosion() {
    if (!geometry) return;
    const power = 1.0; 
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = Math.random() * power; 
        
        velocities[i3]     = speed * Math.sin(phi) * Math.cos(theta);
        velocities[i3 + 1] = speed * Math.sin(phi) * Math.sin(theta);
        velocities[i3 + 2] = speed * Math.cos(phi);
    }
    isExploding = true;
    explosionTime = 0;
}

// =========================================================
// --- 5. 手势识别 ---
// =========================================================

function setupWebcam() {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
            videoElement.srcObject = stream;
            videoElement.addEventListener('loadeddata', () => startHandTracking());
            videoElement.play();
        });
    }
}

function startHandTracking() {
    const hands = new Hands({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}` });
    hands.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: 0.5 });
    hands.onResults(onResults);
    
    const cameraLoop = new Camera(videoElement, {
        onFrame: async () => { await hands.send({ image: videoElement }); },
        width: 640, height: 480
    });
    cameraLoop.start();
}

function onResults(results) {
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        const hand1 = results.multiHandLandmarks[0];
        hand1Pos.set((1 - hand1[9].x) * 30 - 15, (1 - hand1[9].y) * -20 + 10, 0);

        if (results.multiHandLandmarks.length === 2) {
            const hand2 = results.multiHandLandmarks[1];
            hand2Pos.set((1 - hand2[9].x) * 30 - 15, (1 - hand2[9].y) * -20 + 10, 0);
            
            const dist = hand1Pos.distanceTo(hand2Pos); 
            const dNorm = THREE.MathUtils.clamp((dist - 2) / 10, 0, 1);
            scaleFactor = THREE.MathUtils.lerp(1.0, 4.0, dNorm);
            
            const leftHand = hand1Pos.x < hand2Pos.x ? hand1Pos : hand2Pos;
            const rightHand = hand1Pos.x < hand2Pos.x ? hand2Pos : hand1Pos;
            const rotationSpeed = (leftHand.y - rightHand.y) * 0.005;
            if (particles) particles.rotation.z += rotationSpeed;

        } else {
            hand2Pos.set(-1000, -1000, 0);
        }
    } else {
        hand1Pos.set(-1000, -1000, 0);
        hand2Pos.set(-1000, -1000, 0);
        scaleFactor = THREE.MathUtils.lerp(scaleFactor, 1.0, 0.05);
    }
}

// =========================================================
// --- 6. 高级 UI 和 显隐控制 ---
// =========================================================

// 创建一个独立的隐藏按钮
function createHideButton() {
    const btn = document.createElement('button');
    btn.innerText = '👁️ 隐藏面板';
    btn.style.position = 'absolute';
    btn.style.top = '10px';
    btn.style.left = '10px';
    btn.style.zIndex = '10000';
    btn.style.padding = '8px 15px';
    btn.style.background = 'rgba(20, 20, 20, 0.6)';
    btn.style.color = '#fff';
    btn.style.border = '1px solid rgba(255,255,255,0.2)';
    btn.style.borderRadius = '20px';
    btn.style.cursor = 'pointer';
    btn.style.backdropFilter = 'blur(10px)';
    btn.style.fontFamily = 'Microsoft YaHei, sans-serif';
    
    btn.addEventListener('mouseenter', () => btn.style.background = 'rgba(255,255,255,0.2)');
    btn.addEventListener('mouseleave', () => btn.style.background = 'rgba(20, 20, 20, 0.6)');
    
    btn.onclick = () => {
        const guiContainer = document.querySelector('.dg.ac');
        if (guiContainer) {
            if (guiContainer.style.display === 'none') {
                guiContainer.style.display = 'block';
                btn.innerText = '👁️ 隐藏面板';
            } else {
                guiContainer.style.display = 'none';
                btn.innerText = '⚙️ 显示面板';
            }
        }
    };
    
    document.body.appendChild(btn);
}

function initGUI() {
    const gui = new dat.GUI();
    const fVisual = gui.addFolder('🎨 视觉 (Visuals)');
    
    fVisual.addColor(settings, 'baseColor').name('基础颜色').onChange(() => {
        if (currentTemplate !== 'universe' && currentTemplate !== 'firework') 
            updateParticleTemplate(currentTemplate);
    });
    
    fVisual.add(settings, 'opacity', 0.1, 1.0).name('透明度').onChange((value) => {
        if (material) material.uniforms.opacity.value = value;
    });
    
    fVisual.add(settings, 'sizeMultiplier', 0.1, 3.0).name('粒子大小').onChange((value) => {
        if (material) material.uniforms.sizeMultiplier.value = value * (window.innerHeight / 1000);
    });
    fVisual.open(); 

    const fPhysics = gui.addFolder('⚛️ 物理 (Physics)');
    
    fPhysics.add(settings, 'template', ['universe', 'heart', 'flower', 'saturn', 'firework'])
            .name('形状模板')
            .onChange((value) => updateParticleTemplate(value));
            
    fPhysics.add(settings, 'repulsionStrength', 0, 5).name('推力强度');
    fPhysics.add(settings, 'returnSpeed', 0.01, 0.2).name('回弹弹性');
    fPhysics.open();

    const fSystem = gui.addFolder('🕹️ 系统 (System)');
    fSystem.add(settings, 'fullscreen').name('全屏模式');
    fSystem.add(settings, 'reset').name('重置粒子');
}

// =========================================================
// --- 7. 动画循环 (悬停物理引擎) ---
// =========================================================

function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();
    time += delta;

    if (particles) {
        if (material.uniforms) material.uniforms.time.value = time;
        
        // 银河缓慢自转
        if (currentTemplate === 'universe') {
            particles.rotation.y += 0.0003;
        }
        
        particles.scale.setScalar(THREE.MathUtils.lerp(particles.scale.x, scaleFactor, 0.1));
        
        const pos = geometry.attributes.position.array;
        
        // --- 🎆 烟花物理 (Firework 3.0 - 悬停版) ---
        if (isExploding && currentTemplate === 'firework') {
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                const i3 = i * 3;
                
                // 1. 强力空气阻力：让粒子迅速减速，最终接近静止
                velocities[i3]     *= 0.95; 
                velocities[i3 + 1] *= 0.95;
                velocities[i3 + 2] *= 0.95;

                // 2. 动态重力：速度越慢，重力影响越小 (模拟漂浮感)
                // 当速度很大时（刚炸开），重力正常
                // 当速度接近0时，重力也消失，粒子就悬停在空中了
                let speed = Math.sqrt(velocities[i3]**2 + velocities[i3+1]**2 + velocities[i3+2]**2);
                let dynamicGravity = Math.min(0.003, speed * 0.05); 
                
                velocities[i3 + 1] -= dynamicGravity; 
                
                // 3. 更新位置
                pos[i3]     += velocities[i3];
                pos[i3 + 1] += velocities[i3 + 1];
                pos[i3 + 2] += velocities[i3 + 2];
            }
            explosionTime += delta;
            
            // ⚠️ 关键修改：移除了 explosionTime > 8 的重置逻辑
            // 现在烟花会永远保持在当前状态（悬停），直到切换其他模板
        } 
        
        // --- 通用物理场 ---
        else if (currentTemplate !== 'firework') {
            for (let i = 0; i < PARTICLE_COUNT; i++) {
                const i3 = i * 3;
                
                let px = pos[i3], py = pos[i3+1], pz = pos[i3+2];
                const tx = originalPositions[i3], ty = originalPositions[i3+1], tz = originalPositions[i3+2];
                
                let vx = (tx - px) * settings.returnSpeed;
                let vy = (ty - py) * settings.returnSpeed;
                let vz = (tz - pz) * settings.returnSpeed;
                
                const checkHand = (handPos) => {
                    const dx = px - handPos.x;
                    const dy = py - handPos.y;
                    const dist = Math.sqrt(dx*dx + dy*dy);
                    if (dist < 4.0) {
                        const force = (4.0 - dist) * settings.repulsionStrength;
                        vx += (dx / dist) * force * 0.5;
                        vy += (dy / dist) * force * 0.5;
                        vz += Math.random() * force * 0.2;
                    }
                };
                
                checkHand(hand1Pos);
                checkHand(hand2Pos);
                
                pos[i3] += vx;
                pos[i3+1] += vy;
                pos[i3+2] += vz;
            }
        }
        
        geometry.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);
}

initThree();
initGUI();
setupWebcam();
animate();