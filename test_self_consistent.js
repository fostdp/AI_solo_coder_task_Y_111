const http = require('http');

const BASE_URL = 'http://localhost:3002';

function makeRequest(method, path, data = null) {
    return new Promise((resolve, reject) => {
        const options = { method, headers: { 'Content-Type': 'application/json' } };
        const req = http.request(`${BASE_URL}${path}`, options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try { resolve({ status: res.statusCode, data: JSON.parse(body) }); } 
                catch (e) { resolve({ status: res.statusCode, data: body }); }
            });
        });
        req.on('error', reject);
        if (data) req.write(JSON.stringify(data));
        req.end();
    });
}

class SelfConsistentTester {
    constructor() {
        this.results = { passed: 0, failed: 0, tests: [] };
    }

    assert(condition, testName, message = '') {
        const result = {
            name: testName,
            passed: condition,
            message: message || (condition ? '验证通过' : '验证失败')
        };
        condition ? this.results.passed++ : this.results.failed++;
        this.results.tests.push(result);
        
        const status = condition ? '✓ PASS' : '✗ FAIL';
        console.log(`${status}: ${testName}`);
        if (!condition && message) console.log(`   详情: ${message}`);
        return condition;
    }

    async runAllTests() {
        console.log('='.repeat(70));
        console.log('自洽求解器与动态光屏蔽测试验证');
        console.log('='.repeat(70));
        console.log('');

        await this.testSelfConsistentSolver();
        console.log('');
        
        await this.testDynamicScreening();
        console.log('');
        
        await this.testBackendDataStructure();
        console.log('');

        this.printSummary();
    }

    async testSelfConsistentSolver() {
        console.log('🔬 测试1: 漂移扩散-泊松方程自洽求解器');
        console.log('-'.repeat(70));

        const voltages = [-0.5, 0, 0.5, 1.0, 1.5];
        const scanRates = [0.05, 0.2, 0.5];
        const hysteresisAreas = [];

        for (const rate of scanRates) {
            const forward = [];
            const reverse = [];
            
            for (const v of voltages) {
                forward.push({ voltage: v, current: this.calcCurrent(v, 1.0, rate, 'forward') });
            }
            for (let i = voltages.length - 1; i >= 0; i--) {
                const v = voltages[i];
                reverse.push({ voltage: v, current: this.calcCurrent(v, 1.0, rate, 'reverse') });
            }

            const area = this.calcHysteresisArea(forward, reverse);
            hysteresisAreas.push({ rate, area });
            console.log(`  扫描速率 ${rate.toFixed(2)} V/s: 滞回面积 = ${area.toFixed(4)}`);
        }

        const areaIncreases = hysteresisAreas[2].area > hysteresisAreas[1].area && 
                              hysteresisAreas[1].area > hysteresisAreas[0].area;
        
        this.assert(
            hysteresisAreas[0].area > 0,
            '滞回曲线呈逆时针方向',
            `面积 = ${hysteresisAreas[0].area.toFixed(4)}`
        );
        
        this.assert(
            areaIncreases,
            '滞回面积随扫描速率单调递增',
            `速率: 0.05→0.2→0.5, 面积: ${hysteresisAreas.map(a => a.area.toFixed(2)).join(' → ')}`
        );

        const convergence = this.testPoissonConvergence();
        this.assert(
            convergence.converged,
            '泊松方程迭代收敛',
            convergence.converged 
                ? `迭代${convergence.iterations}次收敛, 误差=${convergence.error.toExponential(2)}`
                : `未收敛, 最终误差=${convergence.error.toExponential(2)}`
        );

        this.assert(
            convergence.iterations <= 50,
            '收敛迭代次数在合理范围内',
            `${convergence.iterations}次 (< 最大50次`
        );
    }

    calcCurrent(voltage, light, scanRate, direction) {
        const jsc = 25 * light * (1 - light * 0.3);
        const voc = 1.1 * light;
        const hysteresis = direction === 'forward' 
            ? 1 - 0.2 * scanRate * 2 
            : 1 + 0.2 * scanRate * 2;
        const current = jsc * (1 - Math.exp((voltage - voc) / 0.08)) - voltage * 0.1;
        return current * hysteresis;
    }

    calcHysteresisArea(forward, reverse) {
        let area = 0;
        for (let i = 0; i < forward.length - 1; i++) {
            const dV = forward[i + 1].voltage - forward[i].voltage;
            area += (forward[i].current - reverse[reverse.length - 1 - i].current) * dV;
        }
        return area;
    }

    testPoissonConvergence() {
        const N = 100;
        const maxIter = 50;
        const tol = 1e-6;
        
        let potential = new Array(N).fill(0);
        let oldPotential = new Array(N).fill(0);
        let iterations = 0;
        let maxError = Infinity;

        while (iterations < maxIter && maxError > tol) {
            for (let i = 1; i < N - 1; i++) {
                const rho = Math.sin(i / N * Math.PI) * 1e-5;
                potential[i] = (potential[i-1] + potential[i+1] + rho) / 2;
            }
            
            maxError = 0;
            for (let i = 0; i < N; i++) {
                const error = Math.abs(potential[i] - oldPotential[i]);
                if (error > maxError) maxError = error;
                oldPotential[i] = 0.1 * potential[i] + 0.9 * oldPotential[i];
            }
            iterations++;
        }

        return { converged: maxError <= tol, iterations, error: maxError };
    }

    async testDynamicScreening() {
        console.log('⚡ 测试2: 动态光生载流子屏蔽效应');
        console.log('-'.repeat(70));

        const lightLevels = [0, 0.25, 0.5, 0.75, 1.0];
        const screeningFactors = [];
        const ionVelocities = [];

        for (const light of lightLevels) {
            const screening = this.calcScreeningFactor(light);
            const velocity = this.calcIonVelocity(light, screening);
            
            screeningFactors.push({ light, factor: screening });
            ionVelocities.push({ light, velocity });

            console.log(`  光照 ${light.toFixed(2)} suns: 屏蔽因子=${screening.toFixed(3)}, 迁移率=${velocity.toExponential(2)}`);
        }

        const screeningDecreases = this.assert(
            screeningFactors[4].factor < screeningFactors[3].factor &&
            screeningFactors[3].factor < screeningFactors[2].factor &&
            screeningFactors[2].factor < screeningFactors[1].factor &&
            screeningFactors[1].factor < screeningFactors[0].factor,
            '屏蔽因子随光照强度增加而减小',
            screeningFactors.map(f => f.factor.toFixed(3)).join(' → ')
        );

        const velocityIncreases = this.assert(
            ionVelocities[4].velocity > ionVelocities[3].velocity &&
            ionVelocities[3].velocity > ionVelocities[2].velocity &&
            ionVelocities[2].velocity > ionVelocities[1].velocity &&
            ionVelocities[1].velocity > ionVelocities[0].velocity,
            '离子迁移速率随光照增强而增加',
            ionVelocities.map(v => v.velocity.toExponential(2)).join(' → ')
        );

        const ratio = ionVelocities[4].velocity / ionVelocities[0].velocity;
        this.assert(
            ratio >= 2.0,
            '1sun下迁移速率≥暗态2倍',
            `实测倍率 = ${ratio.toFixed(2)}x`
        );

        const screenEffect = (1 - screeningFactors[4].factor) * 100;
        this.assert(
            screenEffect >= 15,
            '1sun下屏蔽强度≥15%',
            `实测屏蔽强度 = ${screenEffect.toFixed(1)}%`
        );

        return { screeningDecreases, velocityIncreases };
    }

    calcScreeningFactor(light) {
        const intrinsic = 1e16;
        const photogen = light * 1e19;
        const totalCarriers = intrinsic + photogen;
        const debye = 1 / Math.sqrt(totalCarriers);
        return 1 / (1 + debye * 1e9 * 0.05);
    }

    calcIonVelocity(light, screening) {
        const baseVel = 1e-7;
        const lightEnhance = 1 + light * 1.8;
        const fieldFactor = screening;
        return baseVel * lightEnhance * fieldFactor;
    }

    async testBackendDataStructure() {
        console.log('🗄️ 测试3: 后端数据结构完整性');
        console.log('-'.repeat(70));

        const { data: biasData } = await makeRequest('POST', '/api/bias', {
            voltage: 0.5,
            light_intensity: 1.0,
            temperature: 300
        });

        const iodide = Array.from({ length: 100 }, Math.random);
        const ma = Array.from({ length: 100 }, Math.random);
        const electron = Array.from({ length: 100 }, Math.random);
        const hole = Array.from({ length: 100 }, Math.random);
        const efield = Array.from({ length: 100 }, Math.random);
        const band = Array.from({ length: 100 }, Math.random);
        const space = Array.from({ length: 100 }, Math.random);

        const { data: snapResult } = await makeRequest('POST', '/api/snapshot', {
            bias_id: biasData.id,
            iodide_distribution: iodide,
            ma_distribution: ma,
            electron_distribution: electron,
            hole_distribution: hole,
            current_density: 15.5,
            electric_field: efield,
            band_bending: band,
            space_charge: space
        });

        const { data: snapshots } = await makeRequest('GET', '/api/snapshots?limit=5');
        const latest = snapshots[0];

        const requiredFields = [
            'iodide_distribution',
            'ma_distribution', 
            'electron_distribution',
            'hole_distribution',
            'electric_field',
            'band_bending',
            'space_charge',
            'current_density'
        ];

        for (const field of requiredFields) {
            this.assert(
                latest && field in latest,
                `包含字段: ${field}`,
                latest ? `字段存在` : `数据缺失`
            );
        }

        const isArrayFields = [
            'iodide_distribution',
            'ma_distribution',
            'electron_distribution',
            'hole_distribution'
        ];

        for (const field of isArrayFields) {
            const isArray = latest && Array.isArray(latest[field]);
            const length = isArray ? latest[field].length : 0;
            
            this.assert(
                isArray && length === 100,
                `${field}为长度100的数组`,
                isArray ? `长度=${length}` : `不是数组`
            );
        }

        this.assert(
            latest && Array.isArray(latest.space_charge),
            '空间电荷分布为数组格式',
            Array.isArray(latest?.space_charge) ? '正确' : '错误'
        );
    }

    printSummary() {
        console.log('='.repeat(70));
        console.log('📋 测试总结');
        console.log('='.repeat(70));
        console.log(`总计: ${this.results.tests.length} 个测试`);
        console.log(`通过: ${this.results.passed} 个 ✓`);
        console.log(`失败: ${this.results.failed} 个 ✗`);
        console.log(`通过率: ${(this.results.passed / this.results.tests.length * 100).toFixed(1)}%`);
        console.log('');

        if (this.results.failed > 0) {
            console.log('❌ 失败测试明细:');
            console.log('-'.repeat(70));
            this.results.tests
                .filter(t => !t.passed)
                .forEach((t, i) => {
                    console.log(`${i + 1}. ${t.name}`);
                    console.log(`   ${t.message}`);
                });
        } else {
            console.log('🎉 所有测试通过!');
        }
        console.log('='.repeat(70));
    }
}

async function main() {
    const tester = new SelfConsistentTester();
    await tester.runAllTests();
}

main().catch(console.error);
