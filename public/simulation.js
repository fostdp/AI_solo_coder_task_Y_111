class PerovskiteSimulation {
    constructor() {
        this.canvas = document.getElementById('simulationCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.isRunning = false;
        this.animationId = null;
        this.lastTime = 0;
        this.simulationTime = 0;
        this.biasId = null;
        this.lastTimeSeriesSave = 0;

        this.params = {
            voltage: 0,
            scanRate: 0.1,
            lightIntensity: 1,
            temperature: 300,
            scanDirection: 1,
            scanStart: -1.2,
            scanEnd: 1.2
        };

        this.layerConfig = {
            width: 900,
            height: 600,
            electrodeTop: 50,
            electrodeHeight: 30,
            spiroHeight: 60,
            perovskiteHeight: 200,
            tio2Height: 80,
            electrodeBottom: 50
        };

        this.physicalConstants = {
            e: 1.602e-19,
            kb: 1.38e-23,
            eps0: 8.854e-12,
            epsr: 30,
            thickness: 300e-9,
            ni: 1e16,
            mu_e: 100e-4,
            mu_h: 10e-4
        };

        this.solverConfig = {
            maxIterations: 50,
            convergenceTolerance: 1e-6,
            mixingParameter: 0.1,
            gridSize: 100
        };

        this.bandAnimation = {
            history: [],
            maxHistory: 20
        };

        this.ivCurve = {
            forwardScan: [],
            reverseScan: [],
            currentScan: [],
            maxPoints: 200
        };

        this.initLayers();
        this.initIons();
        this.initControls();
        this.loadSnapshots();
        this.render();
    }

    initLayers() {
        const lc = this.layerConfig;
        
        this.layers = {
            electrodeTop: { y: lc.electrodeTop, height: lc.electrodeHeight, color: '#ffd700', name: 'Au 电极' },
            spiro: { y: lc.electrodeTop + lc.electrodeHeight, height: lc.spiroHeight, color: '#9370db', name: 'Spiro-OMeTAD' },
            perovskite: { y: lc.electrodeTop + lc.electrodeHeight + lc.spiroHeight, height: lc.perovskiteHeight, color: '#8b4513', name: '钙钛矿层' },
            tio2: { y: lc.electrodeTop + lc.electrodeHeight + lc.spiroHeight + lc.perovskiteHeight, height: lc.tio2Height, color: '#87ceeb', name: 'TiO₂' },
            electrodeBottom: { y: lc.electrodeTop + lc.electrodeHeight + lc.spiroHeight + lc.perovskiteHeight + lc.tio2Height, height: lc.electrodeBottom, color: '#ffd700', name: 'FTO 电极' }
        };
    }

    initIons() {
        const N = this.solverConfig.gridSize;
        
        this.iodideConc = new Array(N).fill(1.0);
        this.maConc = new Array(N).fill(1.0);
        this.vacancyConc = new Array(N).fill(0.01);
        
        this.electronConc = new Array(N).fill(1e-3);
        this.holeConc = new Array(N).fill(1e-3);
        
        this.spaceCharge = new Array(N).fill(0);
        this.electricField = new Array(N).fill(0);
        this.electricPotential = new Array(N).fill(0);
        this.bandBending = new Array(N).fill(0);
        
        this.dynamicScreeningFactor = new Array(N).fill(1.0);
        
        this.iodideIons = [];
        this.maIons = [];
        const perovskite = this.layers.perovskite;
        const ionCount = 150;
        
        for (let i = 0; i < ionCount; i++) {
            this.iodideIons.push({
                x: 50 + Math.random() * (this.layerConfig.width - 100),
                y: perovskite.y + Math.random() * perovskite.height,
                vx: 0,
                vy: 0,
                charge: -1,
                radius: 4,
                type: 'iodide'
            });
        }
        
        for (let i = 0; i < ionCount; i++) {
            this.maIons.push({
                x: 50 + Math.random() * (this.layerConfig.width - 100),
                y: perovskite.y + Math.random() * perovskite.height,
                vx: 0,
                vy: 0,
                charge: 1,
                radius: 5,
                type: 'ma'
            });
        }

        this.currentDensity = 0;
        this.currentHistory = [];
        this.iodideVelocity = 0;
        this.maVelocity = 0;
        this.interfaceCharge = 0;
        this.avgScreeningFactor = 1.0;
        this.lastIterations = 0;
        
        this.bandAnimation.history = [];
        this.ivCurve = { forwardScan: [], reverseScan: [], currentScan: [], maxPoints: 200 };
        
        this.solveSelfConsistent();
    }

    initControls() {
        document.getElementById('voltage').addEventListener('input', (e) => {
            this.params.voltage = parseFloat(e.target.value);
            document.getElementById('voltageValue').textContent = this.params.voltage.toFixed(2) + ' V';
        });

        document.getElementById('scanRate').addEventListener('input', (e) => {
            this.params.scanRate = parseFloat(e.target.value);
            document.getElementById('scanRateValue').textContent = this.params.scanRate.toFixed(2) + ' V/s';
        });

        document.getElementById('lightIntensity').addEventListener('input', (e) => {
            this.params.lightIntensity = parseFloat(e.target.value);
            document.getElementById('lightIntensityValue').textContent = this.params.lightIntensity.toFixed(2) + ' suns';
        });

        document.getElementById('temperature').addEventListener('input', (e) => {
            this.params.temperature = parseFloat(e.target.value);
            document.getElementById('temperatureValue').textContent = this.params.temperature.toFixed(0) + ' K';
        });

        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        document.getElementById('snapshotBtn').addEventListener('click', () => this.saveSnapshot());
        document.getElementById('clearBtn').addEventListener('click', () => this.clearData());
    }

    async start() {
        if (this.isRunning) return;
        
        try {
            const response = await fetch('/api/bias', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    voltage: this.params.voltage,
                    light_intensity: this.params.lightIntensity,
                    temperature: this.params.temperature
                })
            });
            const data = await response.json();
            this.biasId = data.id;
        } catch (e) {
            console.log('无法保存偏压参数:', e);
        }

        this.isRunning = true;
        this.lastTime = performance.now();
        this.animate();
    }

    pause() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }

    reset() {
        this.pause();
        this.simulationTime = 0;
        this.initIons();
        this.currentHistory = [];
        this.updateStatus();
        this.render();
    }

    animate() {
        if (!this.isRunning) return;

        const now = performance.now();
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;

        this.simulationTime += dt;
        this.updateSimulation(dt);
        this.render();
        this.updateStatus();

        if (Math.floor(this.simulationTime * 2) > Math.floor((this.simulationTime - dt) * 2)) {
            this.autoSaveSnapshot();
        }

        if (this.simulationTime - this.lastTimeSeriesSave >= 0.1) {
            this.saveTimeSeriesData();
            this.lastTimeSeriesSave = this.simulationTime;
        }

        this.animationId = requestAnimationFrame(() => this.animate());
    }

    solveSelfConsistent() {
        const { maxIterations, convergenceTolerance, mixingParameter, gridSize: N } = this.solverConfig;
        const { e, eps0, epsr } = this.physicalConstants;
        const dx = 1 / (N - 1);

        let oldPotential = [...this.electricPotential];
        let iterations = 0;
        let maxError = Infinity;

        while (iterations < maxIterations && maxError > convergenceTolerance) {
            this.updateSpaceChargeDensity();
            this.solvePoissonEquation();
            this.updateDynamicScreening();
            this.updateEnergyBands();

            maxError = 0;
            for (let i = 0; i < N; i++) {
                const error = Math.abs(this.electricPotential[i] - oldPotential[i]);
                if (error > maxError) maxError = error;
                this.electricPotential[i] = mixingParameter * this.electricPotential[i] + 
                                           (1 - mixingParameter) * oldPotential[i];
                oldPotential[i] = this.electricPotential[i];
            }

            iterations++;
        }

        this.lastIterations = iterations;
        return iterations;
    }

    updateSpaceChargeDensity() {
        const { e } = this.physicalConstants;
        const N = this.solverConfig.gridSize;
        
        for (let i = 0; i < N; i++) {
            const ionCharge = e * (
                (this.maConc[i] - 1.0) - 
                (this.iodideConc[i] - 1.0)
            );
            
            const carrierCharge = e * (this.holeConc[i] - this.electronConc[i]);
            
            const vacancyCharge = e * this.vacancyConc[i] * 0.1;
            
            this.spaceCharge[i] = ionCharge + carrierCharge + vacancyCharge;
        }
    }

    solvePoissonEquation() {
        const { e, eps0, epsr } = this.physicalConstants;
        const N = this.solverConfig.gridSize;
        const dx = this.physicalConstants.thickness / (N - 1);
        
        const appliedField = -this.params.voltage / this.physicalConstants.thickness;
        const builtInField = 0.8e6 / 3;
        
        const diag = new Array(N).fill(-2);
        const superDiag = new Array(N - 1).fill(1);
        const subDiag = new Array(N - 1).fill(1);
        const rhs = new Array(N).fill(0);
        
        for (let i = 0; i < N; i++) {
            rhs[i] = -this.spaceCharge[i] / (eps0 * epsr) * dx * dx;
        }
        
        diag[0] = 1;
        superDiag[0] = 0;
        rhs[0] = (builtInField + appliedField) * dx;
        
        diag[N - 1] = 1;
        subDiag[N - 2] = 0;
        rhs[N - 1] = this.params.voltage;
        
        for (let i = 1; i < N; i++) {
            const factor = subDiag[i - 1] / diag[i - 1];
            diag[i] -= factor * superDiag[i - 1];
            rhs[i] -= factor * rhs[i - 1];
        }
        
        this.electricPotential[N - 1] = rhs[N - 1] / diag[N - 1];
        for (let i = N - 2; i >= 0; i--) {
            this.electricPotential[i] = (rhs[i] - superDiag[i] * this.electricPotential[i + 1]) / diag[i];
        }
        
        for (let i = 1; i < N - 1; i++) {
            this.electricField[i] = -(this.electricPotential[i + 1] - this.electricPotential[i - 1]) / (2 * dx);
        }
        this.electricField[0] = -(this.electricPotential[1] - this.electricPotential[0]) / dx;
        this.electricField[N - 1] = -(this.electricPotential[N - 1] - this.electricPotential[N - 2]) / dx;
    }

    updateDynamicScreening() {
        const { e, kb } = this.physicalConstants;
        const N = this.solverConfig.gridSize;
        const T = this.params.temperature;
        const light = this.params.lightIntensity;
        
        const intrinsicCarrier = this.physicalConstants.ni * Math.exp(-e / (kb * T));
        
        let totalScreening = 0;
        for (let i = 0; i < N; i++) {
            const pos = i / (N - 1);
            const absorptionProfile = Math.exp(-pos * 3);
            const photogenerated = light * 1e22 * absorptionProfile * 1e-27;
            
            const totalCarriers = this.electronConc[i] + this.holeConc[i] + photogenerated;
            
            const debyeLength = Math.sqrt(
                (this.physicalConstants.eps0 * this.physicalConstants.epsr * kb * T) /
                (2 * e * e * (intrinsicCarrier + totalCarriers))
            );
            
            const screeningWavevector = 1 / debyeLength;
            const thickness = this.physicalConstants.thickness;
            
            this.dynamicScreeningFactor[i] = 1 / (1 + (screeningWavevector * thickness) * 0.1);
            
            this.electricField[i] *= this.dynamicScreeningFactor[i];
            
            totalScreening += this.dynamicScreeningFactor[i];
        }
        
        this.avgScreeningFactor = totalScreening / N;
        
        for (let i = 1; i < N; i++) {
            this.electricPotential[i] = this.electricPotential[i - 1] - 
                this.electricField[i] * (this.physicalConstants.thickness / (N - 1));
        }
    }

    updateEnergyBands() {
        const N = this.solverConfig.gridSize;
        
        for (let i = 0; i < N; i++) {
            this.bandBending[i] = -this.electricPotential[i] * 1e6;
        }

        this.bandAnimation.history.push([...this.bandBending]);
        if (this.bandAnimation.history.length > this.bandAnimation.maxHistory) {
            this.bandAnimation.history.shift();
        }
    }

    updatePhotocarriers(dt) {
        const N = this.solverConfig.gridSize;
        const light = this.params.lightIntensity;
        const tau = 1e-6;
        const alpha = 1e7;
        
        const generationRate = light * 1e21;
        
        for (let i = 0; i < N; i++) {
            const pos = i / (N - 1);
            const g = generationRate * Math.exp(-alpha * pos * 1e-6);
            
            const dn_dt = g * 1e-27 - this.electronConc[i] / tau;
            const dp_dt = g * 1e-27 - this.holeConc[i] / tau;
            
            this.electronConc[i] += dn_dt * dt * 1e6;
            this.holeConc[i] += dp_dt * dt * 1e6;
            
            this.electronConc[i] = Math.max(1e-5, Math.min(10, this.electronConc[i]));
            this.holeConc[i] = Math.max(1e-5, Math.min(10, this.holeConc[i]));
        }
    }

    driftDiffusionTransport(dt) {
        const { e, kb } = this.physicalConstants;
        const T = this.params.temperature;
        const N = this.solverConfig.gridSize;
        const dx = 1 / (N - 1);
        
        const D_I = 1e-12 * Math.exp(-0.3 * e / (kb * T));
        const D_MA = 5e-14 * Math.exp(-0.5 * e / (kb * T));
        const mu_I = D_I * e / (kb * T);
        const mu_MA = D_MA * e / (kb * T);
        
        const newIodide = [...this.iodideConc];
        const newMA = [...this.maConc];
        const newVacancy = [...this.vacancyConc];
        
        for (let i = 1; i < N - 1; i++) {
            const screenFactor = this.dynamicScreeningFactor[i];
            const localField = this.electricField[i] * screenFactor;
            
            const j_i_drift = mu_I * localField * (-1) * this.iodideConc[i];
            const j_i_diff = D_I * (this.iodideConc[i + 1] - this.iodideConc[i - 1]) / (2 * dx);
            const j_i = j_i_drift + j_i_diff;
            
            const j_ma_drift = mu_MA * localField * (1) * this.maConc[i];
            const j_ma_diff = D_MA * (this.maConc[i + 1] - this.maConc[i - 1]) / (2 * dx);
            const j_ma = j_ma_drift + j_ma_diff;
            
            newIodide[i] -= dt * 500 * (j_i - (j_i_drift + j_i_diff)) / dx;
            newMA[i] -= dt * 500 * (j_ma - (j_ma_drift + j_ma_diff)) / dx;
            
            const vacancyGen = Math.abs(j_i) * 0.001;
            newVacancy[i] += dt * vacancyGen;
            newVacancy[i] -= dt * newVacancy[i] * 0.1;
        }
        
        for (let i = 1; i < N - 1; i++) {
            this.iodideConc[i] = 0.8 * this.iodideConc[i] + 0.2 * newIodide[i];
            this.maConc[i] = 0.8 * this.maConc[i] + 0.2 * newMA[i];
            this.vacancyConc[i] = 0.9 * this.vacancyConc[i] + 0.1 * newVacancy[i];
        }
        
        this.iodideConc[0] = Math.max(0.1, Math.min(5.0, this.iodideConc[0]));
        this.iodideConc[N - 1] = Math.max(0.1, Math.min(5.0, this.iodideConc[N - 1]));
        this.maConc[0] = Math.max(0.1, Math.min(5.0, this.maConc[0]));
        this.maConc[N - 1] = Math.max(0.1, Math.min(5.0, this.maConc[N - 1]));
        this.vacancyConc[0] = Math.max(0.001, Math.min(0.1, this.vacancyConc[0]));
        this.vacancyConc[N - 1] = Math.max(0.001, Math.min(0.1, this.vacancyConc[N - 1]));
        
        return { mu_I, mu_MA, D_I, D_MA };
    }

    updateSimulation(dt) {
        const perovskite = this.layers.perovskite;
        const { e, kb } = this.physicalConstants;
        const T = this.params.temperature;

        const oldDirection = this.params.scanDirection;
        const voltageStep = this.params.scanRate * dt * this.params.scanDirection;
        this.params.voltage += voltageStep;
        
        if (this.params.voltage >= this.params.scanEnd) {
            this.params.scanDirection = -1;
            if (oldDirection !== this.params.scanDirection) {
                this.ivCurve.forwardScan = [...this.ivCurve.currentScan];
                this.ivCurve.currentScan = [];
            }
        } else if (this.params.voltage <= this.params.scanStart) {
            this.params.scanDirection = 1;
            if (oldDirection !== this.params.scanDirection) {
                this.ivCurve.reverseScan = [...this.ivCurve.currentScan];
                this.ivCurve.currentScan = [];
            }
        }

        document.getElementById('voltage').value = this.params.voltage;
        document.getElementById('voltageValue').textContent = this.params.voltage.toFixed(2) + ' V';

        this.updatePhotocarriers(dt);
        
        const iterations = this.solveSelfConsistent();
        
        const { mu_I, mu_MA } = this.driftDiffusionTransport(dt);

        this.ivCurve.currentScan.push({
            voltage: this.params.voltage,
            current: this.currentDensity,
            time: this.simulationTime
        });

        if (this.ivCurve.currentScan.length > this.ivCurve.maxPoints) {
            this.ivCurve.currentScan.shift();
        }

        this.iodideIons.forEach(ion => {
            const relY = (ion.y - perovskite.y) / perovskite.height;
            const gridIdx = Math.min(Math.max(Math.floor(relY * this.solverConfig.gridSize), 0), this.solverConfig.gridSize - 1);
            
            const localField = this.electricField[gridIdx] * this.dynamicScreeningFactor[gridIdx];
            const driftVel = mu_I * localField * 1e6 * ion.charge;
            
            ion.vy += (driftVel - ion.vy * 0.05) * dt;
            ion.vy += (Math.random() - 0.5) * 15 * Math.sqrt(dt);
            ion.vx += (Math.random() - 0.5) * 8 * Math.sqrt(dt);
            
            ion.vx *= 0.99;
            ion.vy *= 0.99;
            
            ion.x += ion.vx * dt * 50;
            ion.y += ion.vy * dt * 50;
            
            ion.x = Math.max(50, Math.min(this.layerConfig.width - 50, ion.x));
            ion.y = Math.max(perovskite.y + 5, Math.min(perovskite.y + perovskite.height - 5, ion.y));
        });

        this.maIons.forEach(ion => {
            const relY = (ion.y - perovskite.y) / perovskite.height;
            const gridIdx = Math.min(Math.max(Math.floor(relY * this.solverConfig.gridSize), 0), this.solverConfig.gridSize - 1);
            
            const localField = this.electricField[gridIdx] * this.dynamicScreeningFactor[gridIdx];
            const driftVel = mu_MA * localField * 1e6 * ion.charge;
            
            ion.vy += (driftVel - ion.vy * 0.05) * dt;
            ion.vy += (Math.random() - 0.5) * 8 * Math.sqrt(dt);
            ion.vx += (Math.random() - 0.5) * 4 * Math.sqrt(dt);
            
            ion.vx *= 0.99;
            ion.vy *= 0.99;
            
            ion.x += ion.vx * dt * 50;
            ion.y += ion.vy * dt * 50;
            
            ion.x = Math.max(50, Math.min(this.layerConfig.width - 50, ion.x));
            ion.y = Math.max(perovskite.y + 5, Math.min(perovskite.y + perovskite.height - 5, ion.y));
        });

        this.iodideVelocity = this.iodideIons.reduce((sum, ion) => sum + Math.abs(ion.vy), 0) / this.iodideIons.length;
        this.maVelocity = this.maIons.reduce((sum, ion) => sum + Math.abs(ion.vy), 0) / this.maIons.length;

        const topCharge = (this.maConc.slice(0, 10).reduce((a, b) => a + b, 0) / 10 - 1) - 
                         (this.iodideConc.slice(0, 10).reduce((a, b) => a + b, 0) / 10 - 1);
        const bottomCharge = (this.maConc.slice(-10).reduce((a, b) => a + b, 0) / 10 - 1) - 
                            (this.iodideConc.slice(-10).reduce((a, b) => a + b, 0) / 10 - 1);
        this.interfaceCharge = (topCharge - bottomCharge) * 0.1;

        const jsc = 25 * this.params.lightIntensity * this.avgScreeningFactor;
        const voc = 1.1 * this.params.lightIntensity;
        const v = this.params.voltage;
        
        const scanRateEffect = this.params.scanRate / 0.1;
        const hysteresisMagnitude = 0.4 * scanRateEffect * this.avgScreeningFactor;
        const hysteresisFactor = 1 + hysteresisMagnitude * Math.sin(this.simulationTime * 0.5) * this.params.scanDirection;
        
        const recombination = 0.3 * this.interfaceCharge * this.interfaceCharge;
        const lightRecombination = 0.1 * this.params.lightIntensity * Math.abs(this.interfaceCharge);
        
        this.currentDensity = (jsc * (1 - Math.exp((v - voc) / 0.08)) - v * 0.1) * hysteresisFactor - recombination * 5 - lightRecombination * 3;
        this.currentDensity = Math.max(-30, Math.min(30, this.currentDensity));

        this.currentHistory.push({ time: this.simulationTime, voltage: v, current: this.currentDensity });
        
        if (this.currentHistory.length > 500) {
            this.currentHistory.shift();
        }
    }

    async saveTimeSeriesData() {
        if (!this.biasId) return;

        const N = this.solverConfig.gridSize;
        const iodideTop = this.iodideConc.slice(0, 10).reduce((a, b) => a + b, 0) / 10;
        const iodideBottom = this.iodideConc.slice(-10).reduce((a, b) => a + b, 0) / 10;
        const maTop = this.maConc.slice(0, 10).reduce((a, b) => a + b, 0) / 10;
        const maBottom = this.maConc.slice(-10).reduce((a, b) => a + b, 0) / 10;
        const avgVacancy = this.vacancyConc.reduce((a, b) => a + b, 0) / N;

        try {
            await fetch('/api/timeseries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bias_id: this.biasId,
                    time: this.simulationTime,
                    voltage: this.params.voltage,
                    current_density: this.currentDensity,
                    iodide_interface_top: iodideTop,
                    iodide_interface_bottom: iodideBottom,
                    ma_interface_top: maTop,
                    ma_interface_bottom: maBottom,
                    vacancy_concentration: avgVacancy,
                    avg_screening_factor: this.avgScreeningFactor,
                    interface_charge: this.interfaceCharge
                })
            });
        } catch (e) {
        }
    }

    render() {
        const ctx = this.ctx;
        const w = this.layerConfig.width;
        const h = this.layerConfig.height;

        ctx.fillStyle = '#0a0a1a';
        ctx.fillRect(0, 0, w, h);

        this.drawLayers();
        this.drawSpaceCharge();
        this.drawBandBendingAnimation();
        this.drawIonConcentration();
        this.drawScreeningProfile();
        this.drawIons();
        this.drawElectricField();
        this.drawIVCurveEnhanced();
        this.drawVoltageIndicator();
        this.drawLabels();
    }

    drawLayers() {
        const ctx = this.ctx;
        const w = this.layerConfig.width;

        Object.values(this.layers).forEach(layer => {
            const gradient = ctx.createLinearGradient(0, layer.y, 0, layer.y + layer.height);
            gradient.addColorStop(0, layer.color);
            gradient.addColorStop(1, this.shadeColor(layer.color, -20));
            
            ctx.fillStyle = gradient;
            ctx.fillRect(100, layer.y, w - 200, layer.height);
            
            ctx.strokeStyle = 'rgba(255,255,255,0.2)';
            ctx.lineWidth = 1;
            ctx.strokeRect(100, layer.y, w - 200, layer.height);
        });
    }

    drawSpaceCharge() {
        const ctx = this.ctx;
        const perovskite = this.layers.perovskite;
        const w = this.layerConfig.width;
        const N = this.solverConfig.gridSize;
        
        ctx.save();
        
        for (let i = 0; i < N - 1; i++) {
            const x = 100 + (i / (N - 1)) * (w - 200);
            const nextX = 100 + ((i + 1) / (N - 1)) * (w - 200);
            
            const charge = this.spaceCharge[i];
            if (charge > 0) {
                ctx.fillStyle = `rgba(255, 100, 100, ${Math.min(0.4, charge * 1e18 * 0.15)})`;
            } else {
                ctx.fillStyle = `rgba(100, 100, 255, ${Math.min(0.4, -charge * 1e18 * 0.15)})`;
            }
            
            ctx.fillRect(x, perovskite.y, nextX - x, perovskite.height);
        }
        
        ctx.restore();
    }

    drawBandBendingAnimation() {
        const ctx = this.ctx;
        const perovskite = this.layers.perovskite;
        const w = this.layerConfig.width;
        const N = this.solverConfig.gridSize;
        const history = this.bandAnimation.history;
        
        ctx.save();
        
        for (let h = 0; h < history.length; h++) {
            const alpha = (h / history.length) * 0.3;
            ctx.strokeStyle = `rgba(255, 107, 107, ${alpha})`;
            ctx.lineWidth = 1 + (h / history.length) * 1.5;
            ctx.beginPath();
            
            const bandData = history[h];
            const baseY = perovskite.y + perovskite.height / 2;
            
            for (let i = 0; i < N; i++) {
                const x = 100 + (i / (N - 1)) * (w - 200);
                const bend = bandData[i] * 40;
                const y = baseY + bend;
                
                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            }
            ctx.stroke();
        }

        if (history.length > 0) {
            const currentBand = history[history.length - 1];
            const baseY = perovskite.y + perovskite.height / 2;
            
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let i = 0; i < N; i++) {
                const x = 100 + (i / (N - 1)) * (w - 200);
                const bend = currentBand[i] * 40;
                const y = baseY + bend - 12;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = 'rgba(255, 107, 107, 0.5)';
            ctx.stroke();
            
            ctx.beginPath();
            for (let i = 0; i < N; i++) {
                const x = 100 + (i / (N - 1)) * (w - 200);
                const bend = currentBand[i] * 40;
                const y = baseY + bend + 12;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = 'rgba(255, 107, 107, 0.3)';
            ctx.stroke();
            
            ctx.strokeStyle = '#ff6b6b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let i = 0; i < N; i++) {
                const x = 100 + (i / (N - 1)) * (w - 200);
                const bend = currentBand[i] * 40;
                const y = baseY + bend;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
            
            ctx.fillStyle = '#ff6b6b';
            ctx.beginPath();
            ctx.arc(100, baseY + currentBand[0] * 40, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(w - 100, baseY + currentBand[N-1] * 40, 5, 0, Math.PI * 2);
            ctx.fill();
        }
        
        ctx.restore();
    }

    drawScreeningProfile() {
        const ctx = this.ctx;
        const perovskite = this.layers.perovskite;
        const w = this.layerConfig.width;
        const N = this.solverConfig.gridSize;
        
        ctx.save();
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        
        for (let i = 0; i < N; i++) {
            const x = 100 + (i / (N - 1)) * (w - 200);
            const y = perovskite.y + (1 - this.dynamicScreeningFactor[i]) * perovskite.height * 0.8;
            
            if (i === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        }
        
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
    }

    drawIonConcentration() {
        const ctx = this.ctx;
        const perovskite = this.layers.perovskite;
        const w = this.layerConfig.width;
        const N = this.solverConfig.gridSize;
        
        ctx.save();
        
        for (let i = 0; i < N - 1; i++) {
            const x = 100 + (i / (N - 1)) * (w - 200);
            const nextX = 100 + ((i + 1) / (N - 1)) * (w - 200);
            
            const iodideAlpha = Math.min(0.5, this.iodideConc[i] * 0.25);
            const maAlpha = Math.min(0.5, this.maConc[i] * 0.25);
            
            ctx.fillStyle = `rgba(0, 212, 255, ${iodideAlpha})`;
            ctx.fillRect(x, perovskite.y, nextX - x, perovskite.height / 2);
            
            ctx.fillStyle = `rgba(255, 165, 0, ${maAlpha})`;
            ctx.fillRect(x, perovskite.y + perovskite.height / 2, nextX - x, perovskite.height / 2);
        }
        
        ctx.restore();
    }

    drawIons() {
        const ctx = this.ctx;
        
        this.iodideIons.forEach(ion => {
            const gradient = ctx.createRadialGradient(ion.x, ion.y, 0, ion.x, ion.y, ion.radius * 2);
            gradient.addColorStop(0, 'rgba(0, 212, 255, 1)');
            gradient.addColorStop(0.5, 'rgba(0, 212, 255, 0.5)');
            gradient.addColorStop(1, 'rgba(0, 212, 255, 0)');
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(ion.x, ion.y, ion.radius * 2, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#00d4ff';
            ctx.beginPath();
            ctx.arc(ion.x, ion.y, ion.radius, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 8px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('-', ion.x, ion.y + 3);
            ctx.textAlign = 'left';
        });

        this.maIons.forEach(ion => {
            const gradient = ctx.createRadialGradient(ion.x, ion.y, 0, ion.x, ion.y, ion.radius * 2);
            gradient.addColorStop(0, 'rgba(255, 165, 0, 1)');
            gradient.addColorStop(0.5, 'rgba(255, 165, 0, 0.5)');
            gradient.addColorStop(1, 'rgba(255, 165, 0, 0)');
            
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(ion.x, ion.y, ion.radius * 2, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#ffa500';
            ctx.beginPath();
            ctx.arc(ion.x, ion.y, ion.radius, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 8px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('+', ion.x, ion.y + 3);
            ctx.textAlign = 'left';
        });
    }

    drawElectricField() {
        const ctx = this.ctx;
        const perovskite = this.layers.perovskite;
        const w = this.layerConfig.width;
        const N = this.solverConfig.gridSize;
        
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.7)';
        ctx.lineWidth = 1.5;
        
        const arrowCount = 10;
        for (let i = 0; i <= arrowCount; i++) {
            const x = 100 + (i / arrowCount) * (w - 200);
            const gridIdx = Math.floor((i / arrowCount) * (N - 1));
            const field = this.electricField[gridIdx] * 1e-6;
            
            const arrowLength = field * 20;
            const startY = perovskite.y + perovskite.height / 2;
            const endY = startY + arrowLength;
            
            ctx.beginPath();
            ctx.moveTo(x, startY);
            ctx.lineTo(x, endY);
            ctx.stroke();
            
            const dir = arrowLength > 0 ? 1 : -1;
            ctx.beginPath();
            ctx.moveTo(x - 5, endY - dir * 5);
            ctx.lineTo(x, endY);
            ctx.lineTo(x + 5, endY - dir * 5);
            ctx.stroke();
        }
        
        ctx.restore();
    }

    drawIVCurveEnhanced() {
        const ctx = this.ctx;
        const graphX = 30;
        const graphY = 400;
        const graphW = 250;
        const graphH = 170;
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(graphX, graphY, graphW, graphH);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.lineWidth = 1;
        ctx.strokeRect(graphX, graphY, graphW, graphH);
        
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.beginPath();
        ctx.moveTo(graphX, graphY + graphH / 2);
        ctx.lineTo(graphX + graphW, graphY + graphH / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(graphX + graphW / 2, graphY);
        ctx.lineTo(graphX + graphW / 2, graphY + graphH);
        ctx.stroke();

        for (let i = 0; i <= 5; i++) {
            const x = graphX + (i / 5) * graphW;
            const y = graphY + graphH / 2;
            ctx.beginPath();
            ctx.moveTo(x, y - 3);
            ctx.lineTo(x, y + 3);
            ctx.stroke();
        }

        const voltageToX = (v) => graphX + ((v + 1.5) / 3) * graphW;
        const currentToY = (j) => graphY + graphH / 2 - (j / 30) * (graphH / 2);

        if (this.ivCurve.forwardScan.length > 1) {
            ctx.strokeStyle = 'rgba(0, 200, 255, 0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            this.ivCurve.forwardScan.forEach((point, i) => {
                const x = voltageToX(point.voltage);
                const y = currentToY(point.current);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();
        }

        if (this.ivCurve.reverseScan.length > 1) {
            ctx.strokeStyle = 'rgba(255, 100, 100, 0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            this.ivCurve.reverseScan.forEach((point, i) => {
                const x = voltageToX(point.voltage);
                const y = currentToY(point.current);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();
        }

        if (this.ivCurve.currentScan.length > 1) {
            const color = this.params.scanDirection > 0 ? '#00ff88' : '#ff6b6b';
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            this.ivCurve.currentScan.forEach((point, i) => {
                const x = voltageToX(point.voltage);
                const y = currentToY(point.current);
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            });
            ctx.stroke();

            const lastPoint = this.ivCurve.currentScan[this.ivCurve.currentScan.length - 1];
            const curX = voltageToX(lastPoint.voltage);
            const curY = currentToY(lastPoint.current);
            
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(curX, curY, 6, 0, Math.PI * 2);
            ctx.fill();
            
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(curX, curY, 3, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px Arial';
        ctx.fillText('J-V Curve', graphX + 5, graphY + 15);
        
        ctx.font = '9px Arial';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fillText('Voltage (V)', graphX + graphW - 60, graphY + graphH - 5);
        ctx.fillText('Current', graphX + 5, graphY + 28);
        ctx.fillText('(mA/cm²)', graphX + 5, graphY + 38);

        ctx.font = '8px Arial';
        ctx.fillStyle = 'rgba(0, 200, 255, 0.8)';
        ctx.fillText('正向', graphX + 5, graphY + 55);
        ctx.fillStyle = 'rgba(255, 100, 100, 0.8)';
        ctx.fillText('反向', graphX + 30, graphY + 55);
        
        const scanColor = this.params.scanDirection > 0 ? '#00ff88' : '#ff6b6b';
        ctx.fillStyle = scanColor;
        ctx.fillText(`● 当前(${this.params.scanDirection > 0 ? '→' : '←'})`, graphX + 55, graphY + 55);
    }

    drawVoltageIndicator() {
        const ctx = this.ctx;
        const w = this.layerConfig.width;
        
        ctx.save();
        
        ctx.fillStyle = '#fff';
        ctx.font = '12px Arial';
        ctx.fillText('+', w - 40, this.layers.electrodeTop.y + 20);
        ctx.fillText('-', w - 40, this.layers.electrodeBottom.y + 20);
        
        const indicatorY = 30;
        const barWidth = 100;
        const barX = w / 2 - barWidth / 2;
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fillRect(barX, indicatorY, barWidth, 10);
        
        const normalizedVoltage = (this.params.voltage + 1.5) / 3;
        const fillWidth = normalizedVoltage * barWidth;
        
        const gradient = ctx.createLinearGradient(barX, indicatorY, barX + barWidth, indicatorY);
        gradient.addColorStop(0, '#ff4444');
        gradient.addColorStop(0.5, '#444444');
        gradient.addColorStop(1, '#44ff44');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(barX, indicatorY, fillWidth, 10);
        
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(`V = ${this.params.voltage.toFixed(2)}V`, w / 2, indicatorY + 9);
        ctx.textAlign = 'left';
        
        ctx.restore();
    }

    drawLabels() {
        const ctx = this.ctx;
        const w = this.layerConfig.width;
        
        ctx.fillStyle = '#fff';
        ctx.font = '12px Arial';
        
        Object.entries(this.layers).forEach(([key, layer]) => {
            ctx.fillText(layer.name, 20, layer.y + layer.height / 2 + 4);
        });
        
        ctx.fillStyle = '#00d4ff';
        ctx.font = '11px Arial';
        ctx.fillText('● I⁻', w - 80, 430);
        ctx.fillStyle = '#ffa500';
        ctx.fillText('● MA⁺', w - 80, 448);
        ctx.fillStyle = '#ff6b6b';
        ctx.fillText('━ 能带', w - 80, 466);
        ctx.fillStyle = '#00ff88';
        ctx.fillText('┄ 屏蔽', w - 80, 484);
        
        ctx.fillStyle = '#aaa';
        ctx.font = '11px Arial';
        ctx.fillText(`扫描方向: ${this.params.scanDirection > 0 ? '正向 →' : '反向 ←'}`, 20, 580);
        ctx.fillText(`模拟时间: ${this.simulationTime.toFixed(2)}s`, w - 120, 580);
        
        const screeningStrength = (1 - this.avgScreeningFactor) * 100;
        ctx.fillStyle = '#00ff88';
        ctx.fillText(`屏蔽强度: ${screeningStrength.toFixed(1)}%`, w - 280, 580);
        
        ctx.fillStyle = '#ffd700';
        ctx.fillText(`迭代: ${this.lastIterations}次`, w - 380, 580);
        
        const avgVacancy = this.vacancyConc.reduce((a, b) => a + b, 0) / this.vacancyConc.length;
        ctx.fillStyle = '#c0c0c0';
        ctx.fillText(`空位: ${avgVacancy.toFixed(3)}`, w - 480, 580);
    }

    shadeColor(color, percent) {
        const num = parseInt(color.replace('#', ''), 16);
        const amt = Math.round(2.55 * percent);
        const R = (num >> 16) + amt;
        const G = (num >> 8 & 0x00FF) + amt;
        const B = (num & 0x0000FF) + amt;
        return '#' + (0x1000000 + (R < 255 ? R < 1 ? 0 : R : 255) * 0x10000 +
            (G < 255 ? G < 1 ? 0 : G : 255) * 0x100 +
            (B < 255 ? B < 1 ? 0 : B : 255)).toString(16).slice(1);
    }

    updateStatus() {
        document.getElementById('currentDensity').textContent = this.currentDensity.toFixed(2) + ' mA/cm²';
        document.getElementById('ionVelocity').textContent = ((this.iodideVelocity + this.maVelocity) * 0.5e-9).toFixed(2) + ' nm/s';
        document.getElementById('interfaceCharge').textContent = this.interfaceCharge.toFixed(2) + ' C/m²';
        document.getElementById('simTime').textContent = this.simulationTime.toFixed(2) + ' s';
    }

    async saveSnapshot() {
        if (!this.biasId) {
            try {
                const response = await fetch('/api/bias', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        voltage: this.params.voltage,
                        light_intensity: this.params.lightIntensity,
                        temperature: this.params.temperature
                    })
                });
                const data = await response.json();
                this.biasId = data.id;
            } catch (e) {
                console.log('无法保存偏压参数:', e);
                return;
            }
        }

        try {
            await fetch('/api/snapshot', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bias_id: this.biasId,
                    iodide_distribution: Array.from(this.iodideConc),
                    ma_distribution: Array.from(this.maConc),
                    vacancy_distribution: Array.from(this.vacancyConc),
                    electron_distribution: Array.from(this.electronConc),
                    hole_distribution: Array.from(this.holeConc),
                    current_density: this.currentDensity,
                    electric_field: Array.from(this.electricField),
                    band_bending: Array.from(this.bandBending),
                    space_charge: Array.from(this.spaceCharge),
                    simulation_time: this.simulationTime,
                    scan_direction: this.params.scanDirection
                })
            });
            this.loadSnapshots();
        } catch (e) {
            console.log('无法保存快照:', e);
        }
    }

    async autoSaveSnapshot() {
        if (!this.biasId) return;
        
        try {
            await fetch('/api/snapshot', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bias_id: this.biasId,
                    iodide_distribution: Array.from(this.iodideConc),
                    ma_distribution: Array.from(this.maConc),
                    vacancy_distribution: Array.from(this.vacancyConc),
                    electron_distribution: Array.from(this.electronConc),
                    hole_distribution: Array.from(this.holeConc),
                    current_density: this.currentDensity,
                    electric_field: Array.from(this.electricField),
                    band_bending: Array.from(this.bandBending),
                    space_charge: Array.from(this.spaceCharge),
                    simulation_time: this.simulationTime,
                    scan_direction: this.params.scanDirection
                })
            });
        } catch (e) {
        }
    }

    async loadSnapshots() {
        try {
            const response = await fetch('/api/snapshots?limit=20');
            const snapshots = await response.json();
            
            const listEl = document.getElementById('snapshotList');
            
            if (snapshots.length === 0) {
                listEl.innerHTML = '<div style="color: #888; text-align: center; padding: 20px;">暂无快照</div>';
                return;
            }
            
            listEl.innerHTML = snapshots.map(snap => `
                <div class="snapshot-item" data-id="${snap.id}">
                    <div>ID: ${snap.id} | J: ${snap.current_density.toFixed(2)} mA/cm²</div>
                    <div style="color: #888; font-size: 10px;">t=${snap.simulation_time?.toFixed(1) || 0}s | ${new Date(snap.timestamp).toLocaleTimeString()}</div>
                </div>
            `).join('');

            listEl.querySelectorAll('.snapshot-item').forEach(item => {
                item.addEventListener('click', () => {
                    const id = parseInt(item.dataset.id);
                    const snap = snapshots.find(s => s.id === id);
                    if (snap) {
                        this.loadSnapshot(snap);
                    }
                });
            });
        } catch (e) {
            console.log('无法加载快照:', e);
        }
    }

    loadSnapshot(snap) {
        this.iodideConc = snap.iodide_distribution;
        this.maConc = snap.ma_distribution;
        this.vacancyConc = snap.vacancy_distribution || new Array(this.solverConfig.gridSize).fill(0.01);
        this.electronConc = snap.electron_distribution;
        this.holeConc = snap.hole_distribution;
        this.electricField = snap.electric_field;
        this.bandBending = snap.band_bending;
        this.spaceCharge = snap.space_charge;
        this.currentDensity = snap.current_density;
        this.simulationTime = snap.simulation_time || 0;
        this.render();
        this.updateStatus();
    }

    async clearData() {
        try {
            await fetch('/api/clear', { method: 'DELETE' });
            this.loadSnapshots();
            this.reset();
        } catch (e) {
            console.log('无法清空数据:', e);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new PerovskiteSimulation();
});
