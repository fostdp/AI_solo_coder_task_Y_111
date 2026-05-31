const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database('./simulation.db', (err) => {
    if (err) {
        console.error('数据库连接失败:', err.message);
    } else {
        console.log('已连接到SQLite数据库');
        initDatabase();
    }
});

function initDatabase() {
    db.run(`CREATE TABLE IF NOT EXISTS bias_params (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        voltage REAL NOT NULL,
        light_intensity REAL NOT NULL,
        temperature REAL NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS ion_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bias_id INTEGER,
        iodide_distribution TEXT NOT NULL,
        ma_distribution TEXT NOT NULL,
        vacancy_distribution TEXT NOT NULL,
        electron_distribution TEXT NOT NULL,
        hole_distribution TEXT NOT NULL,
        current_density REAL NOT NULL,
        electric_field TEXT NOT NULL,
        band_bending TEXT NOT NULL,
        space_charge TEXT NOT NULL,
        simulation_time REAL NOT NULL DEFAULT 0,
        scan_direction INTEGER NOT NULL DEFAULT 1,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (bias_id) REFERENCES bias_params(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS time_series (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bias_id INTEGER,
        time REAL NOT NULL,
        voltage REAL NOT NULL,
        current_density REAL NOT NULL,
        iodide_interface_top REAL NOT NULL,
        iodide_interface_bottom REAL NOT NULL,
        ma_interface_top REAL NOT NULL,
        ma_interface_bottom REAL NOT NULL,
        vacancy_concentration REAL NOT NULL,
        avg_screening_factor REAL NOT NULL,
        interface_charge REAL NOT NULL,
        FOREIGN KEY (bias_id) REFERENCES bias_params(id)
    )`);

    console.log('数据库表初始化完成');
}

app.post('/api/bias', (req, res) => {
    const { voltage, light_intensity, temperature } = req.body;
    const stmt = db.prepare('INSERT INTO bias_params (voltage, light_intensity, temperature) VALUES (?, ?, ?)');
    stmt.run(voltage, light_intensity, temperature, function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id: this.lastID, voltage, light_intensity, temperature });
    });
    stmt.finalize();
});

app.get('/api/bias', (req, res) => {
    db.all('SELECT * FROM bias_params ORDER BY timestamp DESC LIMIT 50', [], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.post('/api/snapshot', (req, res) => {
    const { bias_id, iodide_distribution, ma_distribution, vacancy_distribution, electron_distribution, hole_distribution, current_density, electric_field, band_bending, space_charge, simulation_time, scan_direction } = req.body;
    const stmt = db.prepare('INSERT INTO ion_snapshots (bias_id, iodide_distribution, ma_distribution, vacancy_distribution, electron_distribution, hole_distribution, current_density, electric_field, band_bending, space_charge, simulation_time, scan_direction) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    stmt.run(bias_id, JSON.stringify(iodide_distribution), JSON.stringify(ma_distribution), JSON.stringify(vacancy_distribution), JSON.stringify(electron_distribution), JSON.stringify(hole_distribution), current_density, JSON.stringify(electric_field), JSON.stringify(band_bending), JSON.stringify(space_charge), simulation_time || 0, scan_direction || 1, function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id: this.lastID });
    });
    stmt.finalize();
});

app.post('/api/timeseries', (req, res) => {
    const { bias_id, time, voltage, current_density, iodide_interface_top, iodide_interface_bottom, ma_interface_top, ma_interface_bottom, vacancy_concentration, avg_screening_factor, interface_charge } = req.body;
    const stmt = db.prepare('INSERT INTO time_series (bias_id, time, voltage, current_density, iodide_interface_top, iodide_interface_bottom, ma_interface_top, ma_interface_bottom, vacancy_concentration, avg_screening_factor, interface_charge) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    stmt.run(bias_id, time, voltage, current_density, iodide_interface_top, iodide_interface_bottom, ma_interface_top, ma_interface_bottom, vacancy_concentration, avg_screening_factor, interface_charge, function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ id: this.lastID });
    });
    stmt.finalize();
});

app.get('/api/timeseries/:biasId', (req, res) => {
    db.all('SELECT * FROM time_series WHERE bias_id = ? ORDER BY time', [req.params.biasId], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.get('/api/snapshots', (req, res) => {
    const limit = req.query.limit || 100;
    db.all('SELECT * FROM ion_snapshots ORDER BY timestamp DESC LIMIT ?', [limit], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        const result = rows.map(row => ({
            ...row,
            iodide_distribution: JSON.parse(row.iodide_distribution),
            ma_distribution: JSON.parse(row.ma_distribution),
            vacancy_distribution: JSON.parse(row.vacancy_distribution),
            electron_distribution: JSON.parse(row.electron_distribution),
            hole_distribution: JSON.parse(row.hole_distribution),
            electric_field: JSON.parse(row.electric_field),
            band_bending: JSON.parse(row.band_bending),
            space_charge: JSON.parse(row.space_charge)
        }));
        res.json(result);
    });
});

app.get('/api/snapshots/:biasId', (req, res) => {
    db.all('SELECT * FROM ion_snapshots WHERE bias_id = ? ORDER BY timestamp', [req.params.biasId], (err, rows) => {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        const result = rows.map(row => ({
            ...row,
            iodide_distribution: JSON.parse(row.iodide_distribution),
            ma_distribution: JSON.parse(row.ma_distribution),
            vacancy_distribution: JSON.parse(row.vacancy_distribution),
            electron_distribution: JSON.parse(row.electron_distribution),
            hole_distribution: JSON.parse(row.hole_distribution),
            electric_field: JSON.parse(row.electric_field),
            band_bending: JSON.parse(row.band_bending),
            space_charge: JSON.parse(row.space_charge)
        }));
        res.json(result);
    });
});

app.delete('/api/clear', (req, res) => {
    db.run('DELETE FROM time_series');
    db.run('DELETE FROM ion_snapshots');
    db.run('DELETE FROM bias_params', [], function(err) {
        if (err) {
            res.status(500).json({ error: err.message });
            return;
        }
        res.json({ message: '数据已清空' });
    });
});

app.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
});
