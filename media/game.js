/**
 * ============================================================================
 * BRIXOR - Main game logic
 * ============================================================================
 * Classic brick breaker arcade game with retro colors and style.
 * Features: paddle, ball, colored brick rows, lives system, level progression.
 * ============================================================================
 */
(function () {

    // =========================================================================
    // CONFIGURATION
    // =========================================================================
    const CONFIG = {
        // -- Brick grid --
        brickRows: 8,
        brickCols: 14,
        brickPadding: 2,
        brickTopOffset: 0.15,       // fraction of canvas height for top margin

        // -- Brick row colors (top to bottom) - classic arcade palette --
        brickColors: [
            '#FF0000', '#FF0000',   // Red (rows 1-2, top)
            '#FF8C00', '#FF8C00',   // Orange (rows 3-4)
            '#FFD700', '#FFD700',   // Yellow (rows 5-6)
            '#00CC00', '#00CC00',   // Green (rows 7-8, bottom)
        ],

        // -- Points per row (top = highest value) --
        brickPoints: [7, 7, 5, 5, 3, 3, 1, 1],

        // -- Paddle --
        paddleColor: '#4444FF',
        paddleHeightRatio: 0.025,   // fraction of canvas height
        paddleWidthRatio: 0.20,     // fraction of canvas width
        paddleBottomMargin: 0.04,   // fraction of canvas height

        // -- Ball --
        ballColor: '#FFFFFF',
        ballRadiusRatio: 0.012,     // fraction of canvas width

        // -- Speed --
        gameSpeed: 5,               // speed level 1-10 (default 5)
        speedBoostOnOrange: 1.15,   // speed multiplier after hitting orange row
        speedBoostOnRed: 1.25,      // speed multiplier after hitting red row

        // -- Lives --
        startLives: 3,

        // -- Colors --
        colors: {
            bg: '#000000',
            text: '#FFFFFF',
            gameOver: '#FF0000',
            levelClear: '#FFD700',
        },

        maxCanvasHeight: 380,
    };

    // Base ball speed per level (pixels per 16ms frame, scaled to canvas)
    const SPEED_LEVELS = [1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0];

    // =========================================================================
    // POWER-UP SYSTEM
    // =========================================================================

    // Power-up types
    const POWERUP_TYPES = {
        EXTRA_LIFE: { id: 'extraLife', color: '#FF69B4', icon: '♥', rarity: 0.03 },
        EXPAND: { id: 'expand', color: '#00FFFF', icon: '⬌', duration: 12000, rarity: 0.07 },
        MULTI_BALL: { id: 'multiBall', color: '#FFFF00', icon: '◉', rarity: 0.08 },
        STICKY: { id: 'sticky', color: '#FF8C00', icon: '⬛', rarity: 0.12 },
        PIERCE: { id: 'pierce', color: '#FF0000', icon: '⚡', duration: 3000, rarity: 0.01 },
    };

    // Power-up spawn chance per destroyed brick (overall)
    const POWERUP_SPAWN_CHANCE = 0.12;

    // =========================================================================
    // i18n
    // =========================================================================

    let currentLang = 'it';

    function t(key) {
        if (typeof I18N !== 'undefined' && I18N[currentLang] && I18N[currentLang][key]) {
            return I18N[currentLang][key];
        }
        return key;
    }

    // =========================================================================
    // INITIALIZATION - VS Code API and DOM references
    // =========================================================================

    const vscode = acquireVsCodeApi();

    const canvasWrapper = document.getElementById('canvas-wrapper');
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas ? canvas.getContext('2d') : null;
    const backgroundCanvas = document.getElementById('backgroundCanvas');
    const bgCtx = backgroundCanvas ? backgroundCanvas.getContext('2d') : null;

    const scoreText = document.getElementById('score-text');
    const livesText = document.getElementById('lives-text');
    const startBtn = document.getElementById('startBtn');
    const stopBtn = document.getElementById('stopBtn');
    const leaderboardBtn = document.getElementById('leaderboardBtn');
    const leaderboardDiv = document.getElementById('leaderboard');
    const leaderboardBody = document.querySelector('#leaderboard-table tbody');
    const backBtn = document.getElementById('backBtn');

    const nameOverlay = document.getElementById('name-overlay');
    const nameOverlayTitle = document.getElementById('name-overlay-title');
    const nameOverlayScore = document.getElementById('name-overlay-score');
    const nameInput = document.getElementById('nameInput');
    const nameSaveBtn = document.getElementById('nameSaveBtn');

    const settingsBtn = document.getElementById('settingsBtn');
    const settingsPage = document.getElementById('settings-page');
    const settingsTitle = document.getElementById('settings-title');
    const settingsLangLabel = document.getElementById('settings-lang-label');
    const settingsSpeedLabel = document.getElementById('settings-speed-label');
    const langSelect = document.getElementById('langSelect');
    const speedRange = document.getElementById('speedRange');
    const speedValue = document.getElementById('speedValue');
    const settingsBackBtn = document.getElementById('settingsBackBtn');

    const pauseOverlay = document.getElementById('pause-overlay');
    const pauseOverlayTitle = document.getElementById('pause-overlay-title');
    const pauseOverlayMessage = document.getElementById('pause-overlay-message');

    // =========================================================================
    // GAME STATE
    // =========================================================================

    let canvasW = 0, canvasH = 0;

    // Paddle
    let paddle = { x: 0, y: 0, w: 0, h: 0 };

    // Ball
    let ball = { x: 0, y: 0, dx: 0, dy: 0, r: 0 };

    // Bricks: 2D array of { alive, color, points, x, y, w, h }
    let bricks = [];

    // Game state
    let score = 0;
    let lives = CONFIG.startLives;
    let level = 1;
    let gameRunning = false;
    let gamePaused = false;
    let ballLaunched = false;
    let hasPlayed = false;
    let pendingScore = 0;
    let hitOrange = false;
    let hitRed = false;
    let currentSpeedMultiplier = 1.0;

    let showingLeaderboard = false;
    let showingSettings = false;

    // Input
    const keysDown = {};

    // RAF
    let lastFrameTime = 0;
    let animationFrameId = null;

    // Power-ups
    let powerups = [];  // Falling power-ups: { type, x, y, vy, w, h }
    let activePowerups = [];  // Active effects: { type, endTime }
    let extraBalls = [];  // Additional balls from multi-ball: { x, y, dx, dy, r }
    let stickyBall = false;  // True when ball is stuck to paddle
    let originalPaddleW = 0;  // Store original paddle width for expand effect

    // =========================================================================
    // UTILITY
    // =========================================================================

    function getBaseSpeed() {
        return SPEED_LEVELS[CONFIG.gameSpeed - 1];
    }

    // =========================================================================
    // CANVAS MANAGEMENT
    // =========================================================================

    function resizeCanvas() {
        if (!canvas || !backgroundCanvas) return;

        const containerWidth = document.body.clientWidth - 8;
        canvasW = Math.max(200, containerWidth);

        // Aspect ratio ~4:3 for classic arcade feel, capped by max height
        canvasH = Math.min(Math.floor(canvasW * 0.85), CONFIG.maxCanvasHeight);

        canvas.width = canvasW;
        canvas.height = canvasH;
        backgroundCanvas.width = canvasW;
        backgroundCanvas.height = canvasH;

        // Recalculate paddle/ball dimensions
        paddle.w = Math.floor(canvasW * CONFIG.paddleWidthRatio);
        paddle.h = Math.max(6, Math.floor(canvasH * CONFIG.paddleHeightRatio));
        paddle.y = canvasH - paddle.h - Math.floor(canvasH * CONFIG.paddleBottomMargin);
        if (!gameRunning) {
            paddle.x = (canvasW - paddle.w) / 2;
        }

        ball.r = Math.max(3, Math.floor(canvasW * CONFIG.ballRadiusRatio));

        if (gameRunning) {
            recalcBrickPositions();
            drawBackground();
            draw();
        } else {
            drawBackground();
            drawIdle();
        }
    }

    // =========================================================================
    // BRICK MANAGEMENT
    // =========================================================================

    function createBricks() {
        bricks = [];
        const topOffset = Math.floor(canvasH * CONFIG.brickTopOffset);
        const totalBrickWidth = canvasW - CONFIG.brickPadding * 2;
        const brickW = Math.floor((totalBrickWidth - (CONFIG.brickCols - 1) * CONFIG.brickPadding) / CONFIG.brickCols);
        const brickH = Math.max(6, Math.floor(canvasH * 0.028));

        for (let r = 0; r < CONFIG.brickRows; r++) {
            bricks[r] = [];
            for (let c = 0; c < CONFIG.brickCols; c++) {
                const x = CONFIG.brickPadding + c * (brickW + CONFIG.brickPadding);
                const y = topOffset + r * (brickH + CONFIG.brickPadding);
                bricks[r][c] = {
                    alive: true,
                    color: CONFIG.brickColors[r],
                    points: CONFIG.brickPoints[r],
                    x: x, y: y, w: brickW, h: brickH,
                };
            }
        }
    }

    function recalcBrickPositions() {
        const topOffset = Math.floor(canvasH * CONFIG.brickTopOffset);
        const totalBrickWidth = canvasW - CONFIG.brickPadding * 2;
        const brickW = Math.floor((totalBrickWidth - (CONFIG.brickCols - 1) * CONFIG.brickPadding) / CONFIG.brickCols);
        const brickH = Math.max(6, Math.floor(canvasH * 0.028));

        for (let r = 0; r < CONFIG.brickRows; r++) {
            for (let c = 0; c < CONFIG.brickCols; c++) {
                if (bricks[r] && bricks[r][c]) {
                    bricks[r][c].x = CONFIG.brickPadding + c * (brickW + CONFIG.brickPadding);
                    bricks[r][c].y = topOffset + r * (brickH + CONFIG.brickPadding);
                    bricks[r][c].w = brickW;
                    bricks[r][c].h = brickH;
                }
            }
        }
    }

    function allBricksCleared() {
        for (let r = 0; r < bricks.length; r++) {
            for (let c = 0; c < bricks[r].length; c++) {
                if (bricks[r][c].alive) return false;
            }
        }
        return true;
    }

    // =========================================================================
    // RENDERING
    // =========================================================================

    function drawBackground() {
        if (!bgCtx || !backgroundCanvas) return;

        bgCtx.fillStyle = CONFIG.colors.bg;
        bgCtx.fillRect(0, 0, backgroundCanvas.width, backgroundCanvas.height);

        // Draw alive bricks on background canvas
        for (let r = 0; r < bricks.length; r++) {
            for (let c = 0; c < bricks[r].length; c++) {
                const brick = bricks[r][c];
                if (brick.alive) {
                    bgCtx.fillStyle = brick.color;
                    bgCtx.fillRect(brick.x, brick.y, brick.w, brick.h);

                    // Subtle highlight on top edge for 3D look
                    bgCtx.fillStyle = 'rgba(255,255,255,0.2)';
                    bgCtx.fillRect(brick.x, brick.y, brick.w, 1);
                }
            }
        }
    }

    function drawIdle() {
        if (!ctx || !canvas) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw "BRIXOR" title with per-letter brick colors
        const title = 'BRIXOR';
        // One color per letter matching the brick row palette
        const letterColors = [
            '#FF0000', '#FF0000',   // B, R = Red
            '#FF8C00', '#FF8C00',   // I, X = Orange
            '#FFD700', '#00CC00',   // O, R = Yellow, Green
        ];
        const fontSize = Math.floor(canvasW * 0.08);
        ctx.font = 'bold ' + fontSize + 'px "Courier New", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';

        // Measure total width to center the word
        const totalWidth = ctx.measureText(title).width;
        let curX = (canvasW - totalWidth) / 2;
        const titleY = canvasH / 2 - 14;

        for (let i = 0; i < title.length; i++) {
            ctx.fillStyle = letterColors[i];
            ctx.fillText(title[i], curX, titleY);
            curX += ctx.measureText(title[i]).width;
        }

        // Decorative line under the title (paddle-colored accent)
        const lineW = totalWidth * 0.8;
        ctx.fillStyle = CONFIG.paddleColor;
        ctx.fillRect((canvasW - lineW) / 2, titleY + fontSize / 2 + 6, lineW, 3);

        // Subtitle
        ctx.fillStyle = '#888888';
        ctx.font = Math.floor(canvasW * 0.035) + 'px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(t('pressStart'), canvasW / 2, titleY + fontSize / 2 + 28);
    }

    function draw() {
        if (!ctx || !canvas) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Draw power-ups
        for (const p of powerups) {
            // Power-up capsule background
            ctx.fillStyle = p.type.color;
            ctx.fillRect(p.x, p.y, p.w, p.h);
            
            // Border
            ctx.strokeStyle = 'rgba(255,255,255,0.5)';
            ctx.lineWidth = 1;
            ctx.strokeRect(p.x, p.y, p.w, p.h);
            
            // Icon
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold ' + Math.floor(p.h * 0.6) + 'px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.type.icon, p.x + p.w / 2, p.y + p.h / 2);
        }

        // Draw paddle
        ctx.fillStyle = CONFIG.paddleColor;
        ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h);
        // Paddle highlight
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(paddle.x, paddle.y, paddle.w, 2);

        // Draw main ball
        ctx.fillStyle = CONFIG.ballColor;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        ctx.fill();

        // Draw extra balls
        for (const b of extraBalls) {
            ctx.fillStyle = '#FFFF88';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Draw active power-up indicators (subtle overlay)
        if (isPierceActive()) {
            ctx.fillStyle = 'rgba(255, 0, 0, 0.1)';
            ctx.fillRect(0, 0, canvasW, canvasH);
        }
    }

    // =========================================================================
    // GAME INIT
    // =========================================================================

    function initGame() {
        createBricks();
        score = 0;
        lives = CONFIG.startLives;
        level = 1;
        hitOrange = false;
        hitRed = false;
        currentSpeedMultiplier = 1.0;
        powerups = [];
        activePowerups = [];
        extraBalls = [];
        stickyBall = false;
        originalPaddleW = Math.floor(canvasW * CONFIG.paddleWidthRatio);
        resetBall();
        updateScoreDisplay();
        updateLivesDisplay();
    }

    function resetBall() {
        ballLaunched = false;
        stickyBall = false;
        paddle.x = (canvasW - paddle.w) / 2;
        ball.r = Math.max(3, Math.floor(canvasW * CONFIG.ballRadiusRatio));
        ball.x = paddle.x + paddle.w / 2;
        ball.y = paddle.y - ball.r - 1;
        ball.dx = 0;
        ball.dy = 0;
    }

    function launchBall() {
        if (ballLaunched && !stickyBall) return;
        ballLaunched = true;
        stickyBall = false;
        const speed = getBaseSpeed() * currentSpeedMultiplier;
        // Random angle between 30° and 150° upward
        const angle = (Math.random() * 0.6 + 0.2) * Math.PI; // 36° to 144°
        ball.dx = speed * Math.cos(angle) * (Math.random() < 0.5 ? 1 : -1);
        ball.dy = -Math.abs(speed * Math.sin(angle));
    }

    function nextLevel() {
        level++;
        currentSpeedMultiplier = Math.min(2.5, 1.0 + (level - 1) * 0.15);
        hitOrange = false;
        hitRed = false;
        createBricks();
        resetBall();
        drawBackground();
    }

    // =========================================================================
    // POWER-UP LOGIC
    // =========================================================================

    function spawnPowerup(brick) {
        if (Math.random() > POWERUP_SPAWN_CHANCE) return;

        // Select random power-up based on rarity
        const types = Object.values(POWERUP_TYPES);
        const totalRarity = types.reduce((sum, t) => sum + t.rarity, 0);
        let rand = Math.random() * totalRarity;
        let selectedType = types[0];

        for (const type of types) {
            rand -= type.rarity;
            if (rand <= 0) {
                selectedType = type;
                break;
            }
        }

        const size = Math.max(12, Math.floor(canvasW * 0.04));
        powerups.push({
            type: selectedType,
            x: brick.x + brick.w / 2 - size / 2,
            y: brick.y,
            vy: canvasH * 0.003,  // Fall speed
            w: size,
            h: size,
        });
    }

    function collectPowerup(powerup) {
        const type = powerup.type.id;

        switch (type) {
            case 'extraLife':
                lives++;
                updateLivesDisplay();
                break;

            case 'expand':
                // Remove existing expand effect first
                activePowerups = activePowerups.filter(p => p.type !== 'expand');
                paddle.w = originalPaddleW * 1.3;
                activePowerups.push({ type: 'expand', endTime: Date.now() + powerup.type.duration });
                break;

            case 'multiBall': {
                // Fall back to base speed when the main ball is stopped (e.g. held by sticky),
                // otherwise extras would spawn with zero velocity and stay frozen forever.
                const mainSpeed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
                const spawnSpeed = mainSpeed > 0 ? mainSpeed : getBaseSpeed() * currentSpeedMultiplier;
                for (let i = 0; i < 2; i++) {
                    const angle = (Math.random() * 0.6 + 0.2) * Math.PI;
                    extraBalls.push({
                        x: ball.x,
                        y: ball.y,
                        dx: spawnSpeed * Math.cos(angle) * (Math.random() < 0.5 ? 1 : -1),
                        dy: -Math.abs(spawnSpeed * Math.sin(angle)),
                        r: ball.r,
                    });
                }
                break;
            }

            case 'sticky':
                // Don't clear stickyBall here: if the main ball is currently held on
                // the paddle, clearing the flag without restoring velocity would leave
                // it frozen (ballLaunched=true, stickyBall=false, dx=dy=0) and the
                // Space/click launch condition would no longer fire.
                activePowerups = activePowerups.filter(p => p.type !== 'sticky');
                activePowerups.push({ type: 'sticky', endTime: null });  // Single use
                break;

            case 'pierce':
                activePowerups = activePowerups.filter(p => p.type !== 'pierce');
                activePowerups.push({ type: 'pierce', endTime: Date.now() + powerup.type.duration });
                break;
        }
    }

    function updatePowerups(dt) {
        const dtFactor = dt / 16;
        const now = Date.now();

        // Update falling power-ups
        for (let i = powerups.length - 1; i >= 0; i--) {
            const p = powerups[i];
            p.y += p.vy * dtFactor;

            // Check paddle collision
            if (p.y + p.h >= paddle.y &&
                p.y <= paddle.y + paddle.h &&
                p.x + p.w >= paddle.x &&
                p.x <= paddle.x + paddle.w) {
                collectPowerup(p);
                powerups.splice(i, 1);
                continue;
            }

            // Remove if fell off screen
            if (p.y > canvasH) {
                powerups.splice(i, 1);
            }
        }

        // Update active power-up effects
        for (let i = activePowerups.length - 1; i >= 0; i--) {
            const effect = activePowerups[i];
            if (effect.endTime !== null && now >= effect.endTime) {
                // Effect expired
                if (effect.type === 'expand') {
                    paddle.w = originalPaddleW;
                }
                activePowerups.splice(i, 1);
            }
        }
    }

    function isPierceActive() {
        return activePowerups.some(p => p.type === 'pierce');
    }

    function isStickyActive() {
        return activePowerups.some(p => p.type === 'sticky');
    }

    function updateExtraBalls(dtFactor) {
        const pierce = isPierceActive();

        for (let i = extraBalls.length - 1; i >= 0; i--) {
            const b = extraBalls[i];

            // Move ball
            b.x += b.dx * dtFactor;
            b.y += b.dy * dtFactor;

            // Wall collisions
            if (b.x - b.r <= 0) {
                b.x = b.r;
                b.dx = Math.abs(b.dx);
            }
            if (b.x + b.r >= canvasW) {
                b.x = canvasW - b.r;
                b.dx = -Math.abs(b.dx);
            }
            if (b.y - b.r <= 0) {
                b.y = b.r;
                b.dy = Math.abs(b.dy);
            }

            // Paddle collision
            if (b.dy > 0 &&
                b.y + b.r >= paddle.y &&
                b.y + b.r <= paddle.y + paddle.h + 4 &&
                b.x >= paddle.x &&
                b.x <= paddle.x + paddle.w) {
                
                const hitPos = (b.x - paddle.x) / paddle.w;
                const angle = (1 - hitPos) * (Math.PI * 5/6 - Math.PI / 6) + Math.PI / 6;
                const speed = Math.sqrt(b.dx * b.dx + b.dy * b.dy);
                b.dx = speed * Math.cos(angle);
                b.dy = -Math.abs(speed * Math.sin(angle));
                b.y = paddle.y - b.r - 1;

                if (Math.abs(b.dy) < speed * 0.3) {
                    b.dy = -speed * 0.3;
                    const sign = b.dx >= 0 ? 1 : -1;
                    b.dx = sign * Math.sqrt(speed * speed - b.dy * b.dy);
                }
            }

            // Bottom edge - remove ball
            if (b.y - b.r > canvasH) {
                extraBalls.splice(i, 1);
                continue;
            }

            // Brick collisions
            let brickHit = false;
            for (let r = 0; r < bricks.length && !brickHit; r++) {
                for (let c = 0; c < bricks[r].length && !brickHit; c++) {
                    const brick = bricks[r][c];
                    if (!brick.alive) continue;

                    const closestX = Math.max(brick.x, Math.min(b.x, brick.x + brick.w));
                    const closestY = Math.max(brick.y, Math.min(b.y, brick.y + brick.h));
                    const distX = b.x - closestX;
                    const distY = b.y - closestY;

                    if ((distX * distX + distY * distY) < (b.r * b.r)) {
                        brick.alive = false;
                        score += brick.points;
                        updateScoreDisplay();
                        spawnPowerup(brick);
                        
                        if (!pierce) {
                            brickHit = true;
                            resolveBrickBounce(b, brick, dtFactor);
                        }

                        drawBackground();

                        if (allBricksCleared()) {
                            nextLevel();
                        }
                    }
                }
            }
        }
    }

    // =========================================================================
    // GAME LOOP
    // =========================================================================

    function gameLoopRAF(currentTime) {
        if (!gameRunning) return;

        if (gamePaused) {
            animationFrameId = requestAnimationFrame(gameLoopRAF);
            return;
        }

        if (lastFrameTime === 0) lastFrameTime = currentTime;
        const dt = Math.min(currentTime - lastFrameTime, 50); // cap delta at 50ms
        lastFrameTime = currentTime;

        update(dt);
        draw();

        animationFrameId = requestAnimationFrame(gameLoopRAF);
    }

    function startGameLoop() {
        lastFrameTime = 0;
        cancelAnimationFrame(animationFrameId);
        animationFrameId = requestAnimationFrame(gameLoopRAF);
    }

    function stopGameLoop() {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
        lastFrameTime = 0;
    }

    // =========================================================================
    // GAME UPDATE
    // =========================================================================

    function update(dt) {
        const dtFactor = dt / 16; // normalize to ~60fps

        // Update power-ups
        updatePowerups(dt);

        // Paddle movement via keyboard
        const paddleSpeed = canvasW * 0.012 * dtFactor;
        if (keysDown['ArrowLeft'] || keysDown['a'] || keysDown['A']) {
            paddle.x = Math.max(0, paddle.x - paddleSpeed);
        }
        if (keysDown['ArrowRight'] || keysDown['d'] || keysDown['D']) {
            paddle.x = Math.min(canvasW - paddle.w, paddle.x + paddleSpeed);
        }

        // Ball sits on paddle before launch (or when sticky)
        if (!ballLaunched || stickyBall) {
            ball.x = paddle.x + paddle.w / 2;
            ball.y = paddle.y - ball.r - 1;
            ball.dx = 0;
            ball.dy = 0;
            return;  // Don't move ball when it's not launched or stuck
        }

        // Move ball
        ball.x += ball.dx * dtFactor;
        ball.y += ball.dy * dtFactor;

        // Wall collisions
        // Left wall
        if (ball.x - ball.r <= 0) {
            ball.x = ball.r;
            ball.dx = Math.abs(ball.dx);
        }
        // Right wall
        if (ball.x + ball.r >= canvasW) {
            ball.x = canvasW - ball.r;
            ball.dx = -Math.abs(ball.dx);
        }
        // Top wall
        if (ball.y - ball.r <= 0) {
            ball.y = ball.r;
            ball.dy = Math.abs(ball.dy);
        }

        // Paddle collision
        if (ball.dy > 0 &&
            ball.y + ball.r >= paddle.y &&
            ball.y + ball.r <= paddle.y + paddle.h + 4 &&
            ball.x >= paddle.x &&
            ball.x <= paddle.x + paddle.w) {

            // Check if sticky is active
            if (isStickyActive()) {
                stickyBall = true;
                ballLaunched = true;
                ball.y = paddle.y - ball.r - 1;
                ball.dx = 0;
                ball.dy = 0;
                // Remove sticky effect after use
                activePowerups = activePowerups.filter(p => p.type !== 'sticky');
                // Don't return - let extra balls continue to update
            } else {
                // Normal bounce (only if not sticky)
                // Calculate hit position (0 = left edge, 1 = right edge)
                const hitPos = (ball.x - paddle.x) / paddle.w;
                // Angle: from ~150° (left) to ~30° (right), upward
                const angle = (1 - hitPos) * (Math.PI * 5/6 - Math.PI / 6) + Math.PI / 6;
                const speed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
                ball.dx = speed * Math.cos(angle);
                ball.dy = -Math.abs(speed * Math.sin(angle));
                ball.y = paddle.y - ball.r - 1;

                // Ensure minimum vertical speed
                if (Math.abs(ball.dy) < speed * 0.3) {
                    ball.dy = -speed * 0.3;
                    const sign = ball.dx >= 0 ? 1 : -1;
                    ball.dx = sign * Math.sqrt(speed * speed - ball.dy * ball.dy);
                }
            }
        }

        // Bottom edge - lose life
        if (ball.y - ball.r > canvasH) {
            lives--;
            updateLivesDisplay();
            if (lives <= 0) {
                finishGame(t('gameOver'));
                return;
            }
            resetBall();
            drawBackground();
            return;
        }

        // Brick collisions (skip if ball is stuck)
        if (!stickyBall) {
            const pierce = isPierceActive();
            let brickHit = pierce ? false : false;  // Pierce allows multiple hits
            for (let r = 0; r < bricks.length && !brickHit; r++) {
            for (let c = 0; c < bricks[r].length && !brickHit; c++) {
                const brick = bricks[r][c];
                if (!brick.alive) continue;

                if (ballIntersectsBrick(brick)) {
                    brick.alive = false;
                    score += brick.points;
                    updateScoreDisplay();
                    
                    // Spawn power-up
                    spawnPowerup(brick);
                    
                    if (!pierce) {
                        brickHit = true;
                    }

                    // Speed boosts for hitting orange/red rows (classic arcade behavior)
                    if (r <= 1 && !hitRed) {
                        hitRed = true;
                        boostBallSpeed(CONFIG.speedBoostOnRed);
                    } else if (r <= 3 && !hitOrange) {
                        hitOrange = true;
                        boostBallSpeed(CONFIG.speedBoostOnOrange);
                    }

                    // Bounce direction (skip if pierce active)
                    if (!pierce) {
                        resolveBrickBounce(ball, brick, dtFactor);
                    }

                    // Redraw bricks on background
                    drawBackground();

                    // Check win condition
                    if (allBricksCleared()) {
                        nextLevel();
                    }
                }
            }
        }
        }  // End if (!stickyBall) for brick collisions

        // Update extra balls
        updateExtraBalls(dtFactor);
    }

    function ballIntersectsBrick(brick) {
        // AABB vs circle collision
        const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.w));
        const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.h));
        const distX = ball.x - closestX;
        const distY = ball.y - closestY;
        return (distX * distX + distY * distY) < (ball.r * ball.r);
    }

    // Decide bounce axis by asking which side the ball came from (prev position),
    // not just which overlap is smaller. Otherwise a ball travelling through the
    // seam between two neighbouring bricks sees a tiny horizontal overlap with
    // each one and flips dx (≈0 when going straight), then drills through the
    // whole column. Also snaps the ball out of the brick so the next frame does
    // not re-trigger on the neighbour.
    function resolveBrickBounce(obj, brick, dtFactor) {
        const prevX = obj.x - obj.dx * dtFactor;
        const prevY = obj.y - obj.dy * dtFactor;
        const wasLeft = prevX + obj.r <= brick.x;
        const wasRight = prevX - obj.r >= brick.x + brick.w;
        const wasAbove = prevY + obj.r <= brick.y;
        const wasBelow = prevY - obj.r >= brick.y + brick.h;
        const hEntered = wasLeft || wasRight;
        const vEntered = wasAbove || wasBelow;

        if (vEntered && !hEntered) {
            obj.dy = -obj.dy;
            obj.y = wasAbove ? brick.y - obj.r : brick.y + brick.h + obj.r;
        } else if (hEntered && !vEntered) {
            obj.dx = -obj.dx;
            obj.x = wasLeft ? brick.x - obj.r : brick.x + brick.w + obj.r;
        } else {
            // Corner hit or the ball was already inside on both axes: fall back
            // to the overlap heuristic.
            const brickCenterX = brick.x + brick.w / 2;
            const brickCenterY = brick.y + brick.h / 2;
            const overlapX = (brick.w / 2 + obj.r) - Math.abs(obj.x - brickCenterX);
            const overlapY = (brick.h / 2 + obj.r) - Math.abs(obj.y - brickCenterY);
            if (overlapX < overlapY) {
                obj.dx = -obj.dx;
                obj.x = obj.x < brickCenterX ? brick.x - obj.r : brick.x + brick.w + obj.r;
            } else {
                obj.dy = -obj.dy;
                obj.y = obj.y < brickCenterY ? brick.y - obj.r : brick.y + brick.h + obj.r;
            }
        }
    }

    function boostBallSpeed(multiplier) {
        ball.dx *= multiplier;
        ball.dy *= multiplier;
        // Persist the boost so that a sticky catch or any other re-launch from
        // base speed keeps the boosted magnitude instead of snapping back.
        currentSpeedMultiplier *= multiplier;
    }

    // =========================================================================
    // SCORING & LIVES
    // =========================================================================

    function updateScoreDisplay() {
        if (scoreText) scoreText.textContent = t('score') + ': ' + score;
    }

    function updateLivesDisplay() {
        if (livesText) livesText.textContent = t('lives') + ': ' + lives;
    }

    // =========================================================================
    // GAME OVER
    // =========================================================================

    function finishGame(title) {
        gameRunning = false;
        gamePaused = false;
        stopGameLoop();
        pauseOverlay.style.display = 'none';
        stopBtn.style.display = 'none';

        // Dark overlay on canvas
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Title
        ctx.fillStyle = CONFIG.colors.gameOver;
        ctx.font = 'bold ' + Math.floor(canvasW * 0.06) + 'px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, canvasW / 2, canvasH / 2 - 15);

        // Score
        ctx.fillStyle = CONFIG.colors.text;
        ctx.font = Math.floor(canvasW * 0.04) + 'px "Courier New", monospace';
        ctx.fillText(t('points') + ': ' + score, canvasW / 2, canvasH / 2 + 15);

        pendingScore = score;
        setTimeout(() => {
            nameOverlayTitle.textContent = title;
            nameOverlayScore.textContent = t('points') + ': ' + pendingScore;
            nameInput.value = '';
            nameOverlay.style.display = 'flex';
            nameInput.focus();
        }, 1200);
    }

    function saveScoreWithName() {
        const name = nameInput.value.trim().substring(0, 6) || '???';
        vscode.postMessage({ type: 'saveScore', score: pendingScore, name: name });
        nameOverlay.style.display = 'none';
        hasPlayed = true;
        startBtn.textContent = t('replay');
    }

    // =========================================================================
    // GAME START / STOP
    // =========================================================================

    function startGame() {
        if (showingLeaderboard) toggleLeaderboard(false);
        if (showingSettings) toggleSettings(false);
        nameOverlay.style.display = 'none';
        resizeCanvas();
        initGame();
        gameRunning = true;
        hasPlayed = true;
        startBtn.textContent = t('replay');
        stopBtn.style.display = 'inline-block';
        drawBackground();
        startGameLoop();
        draw();
        if (canvas) canvas.focus();
    }

    function stopGame() {
        if (!gameRunning) return;
        finishGame(t('gameInterrupted'));
    }

    function pauseGame() {
        if (!gameRunning || gamePaused) return;
        if (showingLeaderboard || showingSettings) return;
        gamePaused = true;
        stopGameLoop();
        pauseOverlayTitle.textContent = t('paused');
        pauseOverlayMessage.textContent = t('pausedMessage');
        pauseOverlay.style.display = 'flex';
    }

    function resumeGame() {
        if (!gamePaused) return;
        gamePaused = false;
        pauseOverlay.style.display = 'none';
        startGameLoop();
        if (canvas) canvas.focus();
    }

    // =========================================================================
    // LEADERBOARD
    // =========================================================================

    function toggleLeaderboard(show) {
        showingLeaderboard = show;
        if (show) {
            if (showingSettings) toggleSettings(false);
            canvasWrapper.style.display = 'none';
            document.getElementById('score-display').style.display = 'none';
            nameOverlay.style.display = 'none';
            pauseOverlay.style.display = 'none';
            leaderboardDiv.style.display = 'block';
            stopBtn.style.display = 'none';

            if (gameRunning || gamePaused) {
                gameRunning = false;
                gamePaused = false;
                stopGameLoop();
            }

            vscode.postMessage({ type: 'getLeaderboard' });
        } else {
            canvasWrapper.style.display = 'inline-block';
            document.getElementById('score-display').style.display = 'flex';
            leaderboardDiv.style.display = 'none';
        }
    }

    // =========================================================================
    // SETTINGS
    // =========================================================================

    function toggleSettings(show) {
        showingSettings = show;
        if (show) {
            if (showingLeaderboard) toggleLeaderboard(false);
            canvasWrapper.style.display = 'none';
            document.getElementById('score-display').style.display = 'none';
            nameOverlay.style.display = 'none';
            pauseOverlay.style.display = 'none';
            settingsPage.style.display = 'block';
            stopBtn.style.display = 'none';

            if (gameRunning || gamePaused) {
                gameRunning = false;
                gamePaused = false;
                stopGameLoop();
            }

            // Populate language select
            langSelect.innerHTML = '';
            SUPPORTED_LANGUAGES.forEach(function (lang) {
                const option = document.createElement('option');
                option.value = lang.code;
                option.textContent = lang.label;
                if (lang.code === currentLang) option.selected = true;
                langSelect.appendChild(option);
            });

            speedRange.value = CONFIG.gameSpeed;
            speedValue.textContent = CONFIG.gameSpeed;
        } else {
            canvasWrapper.style.display = 'inline-block';
            document.getElementById('score-display').style.display = 'flex';
            settingsPage.style.display = 'none';
        }
    }

    function applyTranslations() {
        startBtn.textContent = hasPlayed ? t('replay') : t('startGame');
        stopBtn.textContent = t('stop');
        leaderboardBtn.textContent = t('leaderboard');
        settingsBtn.textContent = t('settings');
        updateScoreDisplay();
        updateLivesDisplay();
        nameInput.placeholder = t('namePlaceholder');
        nameSaveBtn.textContent = t('save');
        backBtn.textContent = t('back');

        // Leaderboard headers
        const headers = document.querySelectorAll('#leaderboard-table thead th');
        if (headers.length === 4) {
            headers[0].textContent = t('rank');
            headers[1].textContent = t('name');
            headers[2].textContent = t('pointsHeader');
            headers[3].textContent = t('date');
        }

        const leaderboardTitle = document.querySelector('#leaderboard h3');
        if (leaderboardTitle) leaderboardTitle.textContent = t('leaderboard');

        if (settingsTitle) settingsTitle.textContent = t('settings');
        if (settingsLangLabel) settingsLangLabel.textContent = t('language');
        if (settingsSpeedLabel) settingsSpeedLabel.textContent = t('speed');
        if (settingsBackBtn) settingsBackBtn.textContent = t('back');

        if (pauseOverlayTitle) pauseOverlayTitle.textContent = t('paused');
        if (pauseOverlayMessage) pauseOverlayMessage.textContent = t('pausedMessage');

        if (!gameRunning && !showingLeaderboard && !showingSettings) {
            drawIdle();
        }
    }

    function saveCurrentSettings() {
        vscode.postMessage({
            type: 'saveSettings',
            settings: { language: currentLang, speed: CONFIG.gameSpeed },
        });
    }

    // =========================================================================
    // EVENT LISTENERS
    // =========================================================================

    startBtn.addEventListener('click', startGame);
    stopBtn.addEventListener('click', stopGame);
    leaderboardBtn.addEventListener('click', () => toggleLeaderboard(true));

    backBtn.addEventListener('click', () => {
        toggleLeaderboard(false);
        if (!gameRunning) drawIdle();
    });

    settingsBtn.addEventListener('click', () => toggleSettings(true));

    settingsBackBtn.addEventListener('click', () => {
        toggleSettings(false);
        if (!gameRunning) drawIdle();
    });

    langSelect.addEventListener('change', () => {
        currentLang = langSelect.value;
        applyTranslations();
        saveCurrentSettings();
    });

    speedRange.addEventListener('input', () => {
        CONFIG.gameSpeed = parseInt(speedRange.value, 10);
        speedValue.textContent = CONFIG.gameSpeed;
        saveCurrentSettings();
    });

    nameSaveBtn.addEventListener('click', saveScoreWithName);

    nameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveScoreWithName();
        e.stopPropagation();
    });

    // Keyboard: continuous movement (no key-repeat suppression for paddle)
    document.addEventListener('keydown', (e) => {
        keysDown[e.key] = true;

        // Space or up arrow to launch ball
        if ((e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') &&
            gameRunning && !gamePaused && (!ballLaunched || stickyBall)) {
            launchBall();
            e.preventDefault();
        }

        if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D', ' '].includes(e.key)) {
            e.preventDefault();
        }
    });

    document.addEventListener('keyup', (e) => {
        delete keysDown[e.key];
    });

    // Mouse control for paddle
    canvasWrapper.addEventListener('mousemove', (e) => {
        if (!gameRunning || gamePaused) return;
        const rect = canvasWrapper.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        paddle.x = Math.max(0, Math.min(canvasW - paddle.w, mouseX - paddle.w / 2));
        if (!ballLaunched) {
            ball.x = paddle.x + paddle.w / 2;
        }
    });

    // Click to launch ball
    canvasWrapper.addEventListener('click', () => {
        if (gameRunning && !gamePaused && (!ballLaunched || stickyBall)) {
            launchBall();
        }
    });

    // Pause on blur / resume on focus
    window.addEventListener('blur', () => pauseGame());
    window.addEventListener('focus', () => resumeGame());
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pauseGame();
        else resumeGame();
    });
    pauseOverlay.addEventListener('click', () => resumeGame());

    // =========================================================================
    // MESSAGES FROM HOST
    // =========================================================================

    window.addEventListener('message', (event) => {
        const message = event.data;
        switch (message.type) {
            case 'leaderboardData':
                renderLeaderboard(message.entries);
                break;
            case 'scoreSaved':
                break;
            case 'settingsData':
                currentLang = message.settings.language;
                if (message.settings.speed) CONFIG.gameSpeed = message.settings.speed;
                applyTranslations();
                break;
        }
    });

    function renderLeaderboard(entries) {
        leaderboardBody.innerHTML = '';

        if (entries.length === 0) {
            const row = document.createElement('tr');
            row.innerHTML = '<td colspan="4">' + t('noScores') + '</td>';
            leaderboardBody.appendChild(row);
            return;
        }

        entries.forEach((entry, index) => {
            const row = document.createElement('tr');
            const date = new Date(entry.date);
            const dateStr = date.toLocaleDateString(t('dateLocale'), {
                day: '2-digit', month: '2-digit', year: 'numeric',
            }) + ' ' + date.toLocaleTimeString(t('dateLocale'), {
                hour: '2-digit', minute: '2-digit',
            });
            const name = entry.name || '???';
            row.innerHTML = '<td>' + (index + 1) + '</td><td>' + name + '</td><td>' + entry.score + '</td><td>' + dateStr + '</td>';
            leaderboardBody.appendChild(row);
        });
    }

    // =========================================================================
    // RESIZE
    // =========================================================================

    window.addEventListener('resize', () => {
        resizeCanvas();
        if (gameRunning) draw();
    });

    // =========================================================================
    // INITIAL SETUP
    // =========================================================================

    resizeCanvas();
    drawIdle();
    vscode.postMessage({ type: 'getSettings' });
    if (canvas) canvas.setAttribute('tabindex', '0');

})();
