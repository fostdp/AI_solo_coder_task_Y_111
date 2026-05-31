# 钙钛矿太阳能电池离子迁移模拟系统

[![Docker](https://img.shields.io/badge/docker-ready-blue.svg)](https://www.docker.com/)
[![Node.js](https://img.shields.io/badge/node.js-20+-green.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-MIT-yellow.svg)](LICENSE)

基于漂移扩散-泊松方程自洽求解的钙钛矿太阳能电池离子迁移数值模拟平台。

## 🌟 核心特性

### 🧪 物理模型
- **自洽求解器**: 漂移扩散方程与泊松方程迭代收敛
- **双离子体系**: 碘离子(I⁻) + 甲铵离子(MA⁺) + 空位浓度
- **动态光屏蔽**: 光生载流子对静电场的实时屏蔽效应
- **能带结构**: 导带/价带弯曲实时可视化

### 📊 数据存储
- **SQLite数据库**: 偏压参数、离子分布快照、时间序列数据
- **时间序列**: 每0.1秒自动记录界面离子浓度变化
- **RESTful API**: 完整的HTTP接口支持数据导出

### 🎨 可视化功能
- **能带弯曲动画**: 历史轨迹渐变显示
- **J-V滞回曲线**: 正反向扫描实时区分
- **空间电荷分布**: 红蓝热图展示电荷积累
- **离子粒子动画**: 300个粒子实时漂移运动

---

## 🚀 快速开始

### 方式一: Docker Compose 部署 (推荐)

```bash
# 克隆项目
git clone <repository-url>
cd Y_111

# 启动服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

访问: http://localhost:3002

### 方式二: 本地运行

```bash
# 安装依赖
npm install

# 启动服务器
npm start

# 开发模式
node server.js
```

访问: http://localhost:3002

---

## 📁 项目结构

```
Y_111/
├── 🐳 Dockerfile              # Docker镜像配置
├── 🐳 docker-compose.yml      # Compose编排文件
├── 📦 .dockerignore           # Docker忽略文件
├── 📄 package.json            # 项目依赖
├── 🚀 server.js              # Node.js后端服务器
├── 📊 simulation.db          # SQLite数据库(自动创建)
├── 📖 README.md              # 本文档
└── 📁 public/
    ├── 🎨 index.html          # 前端界面
    └── ⚡ simulation.js       # 核心模拟逻辑
```

---

## 🔬 钙钛矿太阳能电池表征指南

### 1. J-V曲线测试 (Current-Voltage)

#### 测试参数设置
| 参数 | 推荐值 | 说明 |
|------|--------|------|
| 扫描范围 | -1.2V ~ 1.2V | 覆盖正反向区间 |
| 扫描速率 | 0.05 ~ 0.5 V/s | 速率越快快滞回越明显 |
| 光照强度 | 1 sun (AM1.5G) | 标准测试条件 |
| 温度 | 25°C (298K) | 室温条件 |

#### 滞回效应分析

**现象观察:**
- ✅ **逆时针滞回**: 正常钙钛矿器件特征
- ⚠️ **开口过大**: 离子迁移严重，需界面工程优化
- 📊 **面积定量**: 滞回面积 = ∫(J_forward - J_reverse) dV

**优化策略:**
1. **降低扫描速率**: 0.01 V/s 接近稳态
2. **界面钝化**: PEAI、MACl等处理
3. **组分工程**: 混合阳离子(FA/MA/Cs)

---

### 2. 离子迁移表征

#### 关键离子种类

| 离子 | 迁移率 | 激活能 | 迁移方向 |
|------|--------|--------|----------|
| **I⁻ (碘离子)** | ~10⁻¹² cm²/Vs | 0.3 eV | 向阳极 (+) 漂移 |
| **MA⁺ (甲铵)** | ~10⁻¹⁴ cm²/Vs | 0.5 eV | 向阴极 (-) 漂移 |
| **空位** | 与I⁻耦合 | - | 辅助离子迁移 |

#### 界面浓度监测

**关键指标:**
- 顶部界面(I⁻/MA⁺) 浓度比
- 底部界面(I⁻/MA⁺) 浓度比
- 界面积累随时间的演化

**实验对应技术:**
- TOF-SIMS (飞行时间二次离子质谱)
-  Kelvin探针力显微镜 (KPFM)
-  阻抗谱 (EIS)

---

### 3. 光生载流子屏蔽效应

#### 物理机制

```
光注入 → e⁻-h⁺对产生 → 自由载流子浓度增加 
         ↓
    德拜长度减小 → 电场屏蔽增强
         ↓
    离子迁移驱动力减弱 → 滞回减小
```

#### 定量描述

**德拜长度:**
```
λ_D = sqrt(ε·kT / (2e²·n_total))
```

**屏蔽因子:**
```
S = 1 / (1 + (L/λ_D) * α)
```

**观测方法:**
1. 改变光照强度 (0 ~ 1 sun)
2. 监测滞回面积变化
3. 提取屏蔽强度参数

---

### 4. 能带弯曲分析

#### 能带图解读

| 特征 | 物理意义 |
|------|----------|
| **弯曲程度** | 内建电场 + 偏置电场强度 |
| **弯曲方向** | 电场方向 (上弯/下弯) |
| **界面梯度** | 界面电荷积累程度 |

#### 带隙与能级位置

典型钙钛矿能级:
- **导带底 (CBM)**: ~-3.9 eV
- **价带顶 (VBM)**: ~-5.4 eV
- **带隙 (E_g)**: ~1.55 eV

---

### 5. 标准测试流程

#### 📋 稳态效率测试

```markdown
步骤1: 暗态平衡 (30秒)
步骤2: 开启光照 (1 sun)
步骤3: 正扫: -1.2V → 1.2V (0.1 V/s)
步骤4: 反扫: 1.2V → -1.2V (0.1 V/s)
步骤5: 记录正反扫效率差异
```

#### 📋 离子迁移动力学

```markdown
步骤1: 施加恒定偏压 (0.8V)
步骤2: 连续记录J-t曲线
步骤3: 观测电流衰减时间常数
步骤4: 提取离子迁移特征时间
```

#### 📋 温度依赖测试

```markdown
温度范围: 250K ~ 350K
每50K测试一次J-V
提取Arrhenius关系: μ ∝ exp(-Eₐ/kT)
计算离子激活能Eₐ
```

---

## 📡 API 接口文档

### 偏压参数

| 方法 | 端点 | 说明 |
|------|------|------|
| POST | `/api/bias` | 创建新偏压记录 |
| GET | `/api/bias` | 获取历史偏压列表 |

**请求体 (POST):**
```json
{
  "voltage": 0.8,
  "light_intensity": 1.0,
  "temperature": 300
}
```

### 快照管理

| 方法 | 端点 | 说明 |
|------|------|------|
| POST | `/api/snapshot` | 保存离子分布快照 |
| GET | `/api/snapshots` | 获取快照列表 |
| GET | `/api/snapshots/:biasId` | 获取指定偏压的快照 |

### 时间序列数据

| 方法 | 端点 | 说明 |
|------|------|------|
| POST | `/api/timeseries` | 保存时间序列点 |
| GET | `/api/timeseries/:biasId` | 获取完整时间序列 |

**响应字段:**
- `iodide_interface_top/bottom`: 碘离子界面浓度
- `ma_interface_top/bottom`: MA⁺界面浓度
- `vacancy_concentration`: 平均空位浓度
- `avg_screening_factor`: 平均屏蔽因子
- `interface_charge`: 界面电荷积累

---

## 🔧 配置参数

### 物理常数 (可修改)

```javascript
// simulation.js:32-42
physicalConstants: {
    e: 1.602e-19,      // 元电荷
    kb: 1.38e-23,       // 玻尔兹曼常数
    epsr: 30,           // 相对介电常数
    thickness: 300e-9,  // 活性层厚度
    ni: 1e16            // 本征载流子浓度
}
```

### 求解器配置

```javascript
solverConfig: {
    maxIterations: 50,       // 最大迭代次数
    convergenceTolerance: 1e-6,  // 收敛判据
    mixingParameter: 0.1,    // 欠松弛因子
    gridSize: 100            // 空间网格数
}
```

---

## 🐳 Docker 部署详解

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `NODE_ENV` | production | 运行环境 |
| `PORT` | 3002 | 服务端口 |

### 数据持久化

```yaml
volumes:
  - ./data:/app/data      # 数据库存储
  - ./public:/app/public:ro  # 静态文件(只读)
```

### 健康检查

- **端点**: `http://localhost:3002/`
- **间隔**: 30秒
- **超时**: 10秒
- **重试**: 3次

---

## 📈 性能优化建议

1. **网格精度**: 平衡速度与精度 (默认100点)
2. **收敛阈值**: 1e-6 足够，过严影响性能
3. **混合参数**: 0.1 保证数值稳定性
4. **浏览器**: Chrome/Edge 性能最佳

---

## 🧪 验证测试

```bash
# 运行自洽求解器验证
node test_self_consistent.js

# 运行物理模型验证
node test_verification.js
```

---

## 📚 参考文献

1. **Ion migration in perovskite solar cells**, Nature Energy, 2016
2. **Hysteresis in perovskite solar cells**, Science, 2014
3. **Screening effect in metal halide perovskites**, Adv. Mater., 2018
4. **Drift-diffusion modeling of perovskite devices**, IEEE Trans. Electron Dev., 2020

---

## 🤝 贡献

欢迎提交Issue和Pull Request！

---

## 📄 许可证

MIT License

---

## 📞 技术支持

如有问题，请查看:
1. 本文档的表征指南部分
2. API接口文档
3. Docker部署说明
4. 物理模型代码注释

---

**祝您科研顺利！🔬**
