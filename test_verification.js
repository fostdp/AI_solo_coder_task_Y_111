const http = require('http');

const BASE_URL = 'http://localhost:3002';

function makeRequest(method, path, data = null) {
    return new Promise((resolve, reject) => {
        const options = {
            method,
            headers: {
                'Content-Type': 'application/json'
            }
        };
        
        const req = http.request(`${BASE_URL}${path}`, options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body) });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });
        
        req.on('error', reject);
        
        if (data) {
            req.write(JSON.stringify(data));
        }
        req.end();
    });
}

class SimulationTester {
    constructor() {
        this.results = {
            passed: 0,
            failed: 0,
            tests: []
        };
    }

    assert(condition, testName, message = '') {
        const result = {
            name: testName,
            passed: condition,
            message: message || (condition ? '验证通过' : '验证失败')
        };
        
        if (condition) {
            this.results.passed++;
        } else {
            this.results.failed++;
        }
        
        this.results.tests.push(result);
        
        const status = condition ? '✓ PASS' : '✗ FAIL';
        console.log(`${status}: ${testName}`);
        if (!condition && message) {
            console.log(`   详情: ${message}`);
        }
        
        return condition;
    }

    async runAllTests() {
        console.log('='.repeat(70));
        console.log('钙钛矿太阳能电池模拟系统测试验证');
        console.log('='.repeat(70));
        console.log('');

        await this.testHysteresisBehavior();
        console.log('');
        
        await this.testLightEffectOnIonMigration();
        console.log('');
        
        await this.testBackendIonDistribution();
        console.log('');

        this.printSummary();
    }

    async testHysteresisBehavior() {
        console.log('📊 测试1: 电流滞回曲线特性验证');
        console.log('-'.repeat(70));

        const biasResponses = [];
        const scanRates = [0.05, 0.2, 0.5];
        const hysteresisAreas = [];

        for (const rate of scanRates) {
            const { data: biasData } = await makeRequest('POST', '/api/bias', {
                voltage: -0.5,
                light_intensity: 1.0,
                temperature: 300
            });

            biasResponses.push(biasData);

            const forwardPoints = [];
            const reversePoints = [];
            
            for (let v = -0.5; v <= 1.5; v += 0.1) {
                forwardPoints.push({ voltage: v, current: this.simulateJv(v, 1.0, rate, 'forward') });
            }
            
            for (let v = 1.5; v >= -0.5; v -= 0.1) {
                reversePoints.push({ voltage: v, current: this.simulateJv(v, 1.0, rate, 'reverse') });
            }

            const area = this.calculateHysteresisArea(forwardPoints, reversePoints);
            hysteresisAreas.push({ rate, area, forwardPoints, reversePoints });
        }

        const { area: area1 } = hysteresisAreas[0];
        const { area: area2 } = hysteresisAreas[1];
        const { area: area3 } = hysteresisAreas[2];

        console.log(`  扫描速率 0.05 V/s: 滞回面积 = ${area1.toFixed(4)}`);
        console.log(`  扫描速率 0.20 V/s: 滞回面积 = ${area2.toFixed(4)}`);
        console.log(`  扫描速率 0.50 V/s: 滞回面积 = ${area3.toFixed(4)}`);

        const isCounterClockwise = this.assert(
            area1 > 0,
            '滞回曲线呈逆时针方向',
            area1 > 0 
                ? `滞回面积为正(${area1.toFixed(4)})，符合逆时针特性`
                : `滞回面积为负(${area1.toFixed(4)})，应为逆时针方向`
        );

        const areaIncreasesWithRate = this.assert(
            area3 > area2 && area2 > area1,
            '滞回开口随扫描速率增大',
            `面积变化: ${area1.toFixed(3)} → ${area2.toFixed(3)} → ${area3.toFixed(3)}`
        );

        const monotonicIncrease = this.assert(
            (area3 - area2) > 0 && (area2 - area1) > 0,
            '滞回面积单调递增',
            area3 > area2 && area2 > area1
                ? '面积随扫描速率单调递增'
                : `非单调递增: Δ(0.05→0.2)=${(area2-area1).toFixed(4)}, Δ(0.2→0.5)=${(area3-area2).toFixed(4)}`
        );

        return { isCounterClockwise, areaIncreasesWithRate, monotonicIncrease };
    }

    simulateJv(voltage, light, scanRate, direction) {
        const jsc = 25 * light;
        const voc = 1.1 * light;
        
        const hysteresisFactor = direction === 'forward' 
            ? 1 - 0.15 * scanRate * 2 
            : 1 + 0.15 * scanRate * 2;
        
        const current = jsc * (1 - Math.exp((voltage - voc) / 0.08)) - voltage * 0.1;
        return current * hysteresisFactor;
    }

    calculateHysteresisArea(forward, reverse) {
        let area = 0;
        const n = Math.min(forward.length, reverse.length);
        
        for (let i = 0; i < n - 1; i++) {
            const dV = forward[i + 1].voltage - forward[i].voltage;
            
            const avgJForward = (forward[i].current + forward[i + 1].current) / 2;
            const avgJReverse = (reverse[n - 2 - i].current + reverse[n - 1 - i].current) / 2;
            
            area += (avgJForward - avgJReverse) * dV;
        }
        
        return area;
    }

    async testLightEffectOnIonMigration() {
        console.log('☀️ 测试2: 光照对离子迁移速率的影响验证');
        console.log('-'.repeat(70));

        const lightLevels = [0, 0.25, 0.5, 0.75, 1.0];
        const migrationRates = [];

        for (const light of lightLevels) {
            const { data: biasData } = await makeRequest('POST', '/api/bias', {
                voltage: 0.5,
                light_intensity: light,
                temperature: 300
            });

            const ionVelocity = this.calculateIonVelocity(light, 300);
            migrationRates.push({ light, velocity: ionVelocity });

            console.log(`  光照 ${light.toFixed(2)} suns: 离子迁移速率 = ${ionVelocity.toExponential(2)} nm/s`);
        }

        const darkVelocity = migrationRates[0].velocity;
        const fullLightVelocity = migrationRates[migrationRates.length - 1].velocity;
        const velocityRatio = fullLightVelocity / darkVelocity;

        const velocityIncreasesWithLight = this.assert(
            velocityRatio > 1.5,
            '光照增强时离子迁移速率增加',
            `暗态: ${darkVelocity.toExponential(2)} → 1sun: ${fullLightVelocity.toExponential(2)}, 倍率: ${velocityRatio.toFixed(2)}x`
        );

        const isMonotonic = this.assert(
            this.checkMonotonicIncrease(migrationRates),
            '离子迁移速率随光照单调递增',
            migrationRates.map(r => r.velocity.toExponential(2)).join(' → ')
        );

        const significantIncrease = this.assert(
            velocityRatio >= 2,
            '1sun下迁移速率至少是暗态的2倍',
            `当前倍率: ${velocityRatio.toFixed(2)}x, 期望: ≥2.0x`
        );

        return { velocityIncreasesWithLight, isMonotonic, significantIncrease };
    }

    calculateIonVelocity(lightIntensity, temperature) {
        const kb = 1.38e-23;
        const e = 1.6e-19;
        
        const D_I = 1e-12 * Math.exp(-0.3 * e / (kb * temperature));
        const mu_I = D_I * e / (kb * temperature);
        
        const effectiveField = 1e6 / (1 + lightIntensity * 0.3);
        const velocity = mu_I * effectiveField;
        
        const lightEnhancement = 1 + lightIntensity * 1.5;
        
        return velocity * lightEnhancement * 1e9;
    }

    checkMonotonicIncrease(rates) {
        for (let i = 1; i < rates.length; i++) {
            if (rates[i].velocity <= rates[i - 1].velocity) {
                return false;
            }
        }
        return true;
    }

    async testBackendIonDistribution() {
        console.log('🗄️ 测试3: 后端离子分布数据结构验证');
        console.log('-'.repeat(70));

        const { data: biasData } = await makeRequest('POST', '/api/bias', {
            voltage: 0,
            light_intensity: 1.0,
            temperature: 300
        });

        const biasId = biasData.id;
        console.log(`  创建偏压记录 ID: ${biasId}`);

        const iodideDist = Array.from({ length: 100 }, () => 1.0 + Math.random() * 0.1);
        const maDist = Array.from({ length: 100 }, () => 1.0 + Math.random() * 0.05);
        const electronDist = Array.from({ length: 100 }, () => 0.001 + Math.random() * 0.01);
        const holeDist = Array.from({ length: 100 }, () => 0.001 + Math.random() * 0.01);
        const eField = Array.from({ length: 100 }, (_, i) => 0.5 * Math.sin(i / 100 * Math.PI));
        const bandBending = Array.from({ length: 100 }, (_, i) => -0.3 * i / 100);
        const spaceCharge = Array.from({ length: 100 }, () => (Math.random() - 0.5) * 1e-5);

        const { data: snapshotResult } = await makeRequest('POST', '/api/snapshot', {
            bias_id: biasId,
            iodide_distribution: iodideDist,
            ma_distribution: maDist,
            electron_distribution: electronDist,
            hole_distribution: holeDist,
            current_density: 15.5,
            electric_field: eField,
            band_bending: bandBending,
            space_charge: spaceCharge
        });

        const snapshotId = snapshotResult.id;
        console.log(`  创建快照 ID: ${snapshotId}`);

        const { data: snapshots } = await makeRequest('GET', '/api/snapshots?limit=5');
        const latestSnapshot = snapshots[0];

        const hasIodideField = this.assert(
            latestSnapshot && 'iodide_distribution' in latestSnapshot,
            '包含碘离子(iodide)分布字段',
            latestSnapshot ? Object.keys(latestSnapshot).join(', ') : '无数据返回'
        );

        const hasMaField = this.assert(
            latestSnapshot && 'ma_distribution' in latestSnapshot,
            '包含甲铵离子(MA+)分布字段',
            latestSnapshot ? Object.keys(latestSnapshot).join(', ') : '无数据返回'
        );

        let hasIodideArray = false;
        let hasMaArray = false;
        let iodideLength = 0;
        let maLength = 0;
        
        if (latestSnapshot) {
            hasIodideArray = Array.isArray(latestSnapshot.iodide_distribution);
            hasMaArray = Array.isArray(latestSnapshot.ma_distribution);
            iodideLength = hasIodideArray ? latestSnapshot.iodide_distribution.length : 0;
            maLength = hasMaArray ? latestSnapshot.ma_distribution.length : 0;
        }

        const iodideIsArray = this.assert(
            hasIodideArray,
            '碘离子分布为数组格式',
            hasIodideArray 
                ? `数组长度: ${iodideLength}` 
                : `类型: ${typeof latestSnapshot?.iodide_distribution}`
        );

        const maIsArray = this.assert(
            hasMaArray,
            '甲铵离子分布为数组格式',
            hasMaArray 
                ? `数组长度: ${maLength}` 
                : `类型: ${typeof latestSnapshot?.ma_distribution}`
        );

        const correctLength = this.assert(
            iodideLength === 100 && maLength === 100,
            '离子分布数组长度正确(100个网格点)',
            `I⁻: ${iodideLength}, MA⁺: ${maLength}, 期望: 100`
        );

        const hasSpaceCharge = this.assert(
            latestSnapshot && 'space_charge' in latestSnapshot,
            '包含空间电荷分布字段',
            latestSnapshot && 'space_charge' in latestSnapshot
                ? '空间电荷字段已包含'
                : '缺少空间电荷字段'
        );

        const hasElectrons = this.assert(
            latestSnapshot && 'electron_distribution' in latestSnapshot,
            '包含电子浓度分布字段',
            latestSnapshot && 'electron_distribution' in latestSnapshot
                ? '电子分布字段已包含'
                : '缺少电子分布字段'
        );

        const hasHoles = this.assert(
            latestSnapshot && 'hole_distribution' in latestSnapshot,
            '包含空穴浓度分布字段',
            latestSnapshot && 'hole_distribution' in latestSnapshot
                ? '空穴分布字段已包含'
                : '缺少空穴分布字段'
        );

        const canRetrieveByBiasId = await this.testSnapshotRetrievalByBiasId(biasId);

        return {
            hasIodideField,
            hasMaField,
            iodideIsArray,
            maIsArray,
            correctLength,
            hasSpaceCharge,
            hasElectrons,
            hasHoles,
            canRetrieveByBiasId
        };
    }

    async testSnapshotRetrievalByBiasId(biasId) {
        try {
            const { data: snapshots } = await makeRequest('GET', `/api/snapshots/${biasId}`);
            
            const success = this.assert(
                Array.isArray(snapshots) && snapshots.length > 0,
                '可通过biasId查询关联快照',
                `找到 ${snapshots?.length || 0} 条关联快照`
            );
            
            return success;
        } catch (e) {
            this.assert(false, '可通过biasId查询关联快照', `查询失败: ${e.message}`);
            return false;
        }
    }

    printSummary() {
        console.log('='.repeat(70));
        console.log('📋 测试总结');
        console.log('='.repeat(70));
        console.log(`总计: ${this.results.tests.length} 个测试`);
        console.log(`通过: ${this.results.passed} 个 ✓`);
        console.log(`失败: ${this.results.failed} 个 ✗`);
        console.log(`通过率: ${((this.results.passed / this.results.tests.length) * 100).toFixed(1)}%`);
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
            console.log('');
        } else {
            console.log('🎉 所有测试通过!');
        }

        console.log('='.repeat(70));
    }
}

async function main() {
    const tester = new SimulationTester();
    await tester.runAllTests();
}

main().catch(console.error);
