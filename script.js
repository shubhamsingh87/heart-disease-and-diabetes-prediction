/* ═══════════════════════════════════════════════════════════
   MedPredict AI — Application Script
   Advanced Clinical Diagnostics with XAI Visualizations
   B.Tech Final Year Project | 2026
   ═══════════════════════════════════════════════════════════ */

'use strict';

/* ── Chart Instances (destroyed before re-render) ─────────── */
let donutChart  = null;
let barChart    = null;
let gaugeChart  = null;
let radarChart  = null;

/* ── Navbar scroll effect ─────────────────────────────────── */
window.addEventListener('scroll', () => {
    const nav = document.getElementById('mainNav');
    if (!nav) return;
    nav.style.background = window.scrollY > 60
        ? 'rgba(2,11,24,0.98)'
        : 'rgba(2,11,24,0.88)';
});

/* ── Mobile menu auto-close ───────────────────────────────── */
document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', () => {
        const collapseEl = document.getElementById('navbarNav');
        if (collapseEl?.classList.contains('show')) {
            bootstrap.Collapse.getInstance(collapseEl)?.hide();
        }
    });
});

/* ── Animated stat counter ────────────────────────────────── */
function animateCounter(el, target, duration = 1200) {
    let start = 0;
    const step = target / (duration / 16);
    const timer = setInterval(() => {
        start = Math.min(start + step, target);
        el.textContent = Math.floor(start);
        if (start >= target) clearInterval(timer);
    }, 16);
}

const statNums = document.querySelectorAll('[data-count]');
if (statNums.length) {
    const obs = new IntersectionObserver(entries => {
        entries.forEach(e => {
            if (e.isIntersecting) {
                animateCounter(e.target, parseInt(e.target.dataset.count));
                obs.unobserve(e.target);
            }
        });
    }, { threshold: 0.5 });
    statNums.forEach(n => obs.observe(n));
}

/* ══════════════════════════════════════════════════════════
   MAIN PREDICTION HANDLER
   ══════════════════════════════════════════════════════════ */
async function generateReport(type) {

    /* 1. Validate session fields */
    const pName = document.getElementById('pName').value.trim();
    const lName = document.getElementById('lName').value.trim();

    if (!pName || !lName) {
        showToast('Please enter Patient Name and Laboratory / Clinic Name before running the analysis.', 'warn');
        document.getElementById('pName').focus();
        return;
    }

    /* 2. Validate biomarker form */
    const formId = type === 'heart' ? 'heartForm' : 'diabetesForm';
    const form   = document.getElementById(formId);
    if (!form) { console.error('Form not found:', formId); return; }

    const inputs = form.querySelectorAll('input[required], select[required]');
    let allFilled = true;

    inputs.forEach(inp => {
        inp.classList.remove('input-error');
        if (inp.value === '' || inp.value === null) {
            inp.classList.add('input-error');
            allFilled = false;
        }
    });

    if (!allFilled) {
        showToast('Please fill in all biomarker fields before running the analysis.', 'warn');
        return;
    }

    /* 3. Open modal — loading state */
    const modal = new bootstrap.Modal(document.getElementById('reportModal'), { backdrop: 'static' });
    modal.show();
    setModalState('loading');

    /* 4. POST to Flask backend */
    const endpoint = type === 'heart' ? '/predict_heart' : '/predict_diabetes';

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            body:   new FormData(form)
        });

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const data = await response.json();
        setModalState('result');

        if (data.status === 'success') {
            populateModal({ name: pName, lab: lName, type, ...data });
        } else {
            showModalError(data.message || 'An unknown server error occurred.');
        }

    } catch (err) {
        setModalState('result');
        console.error('Prediction error:', err);
        showModalError(
            'Could not connect to the Flask prediction server.<br>' +
            'Ensure <code>app.py</code> is running on <strong>localhost:5000</strong>.'
        );
    }
}

/* ══════════════════════════════════════════════════════════
   POPULATE MODAL WITH PREDICTION RESULTS
   ══════════════════════════════════════════════════════════ */
function populateModal({ name, lab, type, result, confidence, xai, scores, risk_factors, recommendation }) {

    const isHigh = /high|suspected/i.test(result);
    const color  = isHigh ? '#f43f5e' : '#10b981';
    const pctNum = parseFloat(confidence) || 0;

    /* ── Patient info ── */
    document.getElementById('outName').textContent  = name;
    document.getElementById('outLab').textContent   = lab;
    document.getElementById('outDate').textContent  = formatDate();
    document.getElementById('outModel').textContent = type === 'heart'
        ? 'Cardiac RF Model'
        : 'Diabetes RF Model';

    /* ── Status badge ── */
    const badge = document.getElementById('reportStatusBadge');
    badge.textContent = isHigh ? (type === 'heart' ? '⚠ High Cardiac Risk' : '⚠ Diabetes Suspected') : '✓ Low Risk Detected';
    badge.className = `report-status-badge ${isHigh ? 'high' : 'low'}`;

    /* ── Result alert ── */
    const alertEl = document.getElementById('resultAlert');
    const iconEl  = document.getElementById('outIcon');
    alertEl.className = `result-alert mb-4 ${isHigh ? 'high-risk' : 'low-risk'}`;

    iconEl.innerHTML = type === 'heart'
        ? `<i class="bi bi-heart-pulse-fill"></i>`
        : `<i class="bi bi-droplet-fill"></i>`;

    document.getElementById('outResult').textContent  = result;
    document.getElementById('outSubtext').textContent = `Powered by Random Forest Classifier · ${pctNum}% model confidence`;

    /* ── Confidence ring animation ── */
    const circumference = 2 * Math.PI * 25;
    const offset = circumference - (pctNum / 100) * circumference;
    const circle = document.getElementById('confCircle');
    if (circle) {
        circle.style.stroke = color;
        circle.style.strokeDasharray  = circumference;
        circle.style.strokeDashoffset = circumference;
        setTimeout(() => { circle.style.strokeDashoffset = offset; }, 120);
    }
    document.getElementById('outConfidenceText').textContent = `${pctNum}%`;

    /* ── XAI text ── */
    document.getElementById('outXAI').textContent = xai || '—';

    /* ── Risk factor pills ── */
    const rfsSection = document.getElementById('riskFactorSection');
    const rfsPills   = document.getElementById('riskFactorPills');
    if (risk_factors && risk_factors.length > 0) {
        rfsSection.style.display = 'block';
        rfsPills.innerHTML = risk_factors.map(f =>
            `<span class="rfs-pill"><i class="bi bi-exclamation-circle-fill"></i>${f}</span>`
        ).join('');
    } else {
        rfsSection.style.display = 'none';
    }

    /* ── Recommendation ── */
    const recBox = document.getElementById('recommendationBox');
    const recEl  = document.getElementById('outRecommendation');
    recEl.style.padding = '14px 18px';
    if (recommendation) {
        recEl.textContent = recommendation;
        recBox.style.display = 'block';
    } else {
        recBox.style.display = 'none';
    }

    /* ── Render charts ── */
    setTimeout(() => {
        renderDonutChart(pctNum, color);
        renderBarChart(scores, color);
        renderGaugeChart(pctNum, color);
        renderRadarChart(scores, color);
    }, 200);
}

/* ══════════════════════════════════════════════════════════
   CHART RENDERERS
   ══════════════════════════════════════════════════════════ */

function chartDefaults() {
    return {
        plugins: {
            legend: { display: false },
            tooltip: {
                backgroundColor: '#071e38',
                borderColor: '#0e2d50',
                borderWidth: 1,
                titleColor: '#e2eaf5',
                bodyColor: '#6b8aad',
                padding: 10,
                cornerRadius: 8
            }
        }
    };
}

function destroyChart(instance) {
    if (instance) { try { instance.destroy(); } catch(e) {} }
}

/* 1. Donut — Risk vs Safety */
function renderDonutChart(pct, color) {
    destroyChart(donutChart);
    const ctx = document.getElementById('riskDonutChart');
    if (!ctx) return;
    document.getElementById('legendRisk').style.color = color;

    donutChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Risk', 'Healthy'],
            datasets: [{
                data: [pct, 100 - pct],
                backgroundColor: [color, '#0e2d50'],
                borderWidth: 0,
                hoverOffset: 6
            }]
        },
        options: {
            ...chartDefaults(),
            cutout: '72%',
            animation: { duration: 900, easing: 'easeInOutQuart' },
            plugins: {
                ...chartDefaults().plugins,
                legend: { display: false },
                tooltip: {
                    ...chartDefaults().plugins.tooltip,
                    callbacks: {
                        label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(1)}%`
                    }
                }
            }
        }
    });
}

/* 2. Bar — Biomarker Influence */
function renderBarChart(scores, color) {
    destroyChart(barChart);
    const ctx = document.getElementById('factorBarChart');
    if (!ctx || !scores) return;

    const labels = Object.keys(scores);
    const values = Object.values(scores).map(v => +(v * 100).toFixed(1));
    const colors = values.map(v => v > 65 ? '#f43f5e' : v > 40 ? '#f59e0b' : '#10b981');

    barChart = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label: 'Impact %',
                data: values,
                backgroundColor: colors,
                borderRadius: 5,
                borderSkipped: false
            }]
        },
        options: {
            ...chartDefaults(),
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 900 },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    grid: { color: 'rgba(14,45,80,0.6)' },
                    ticks: { color: '#6b8aad', font: { size: 10 }, callback: v => v + '%' }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: '#6b8aad', font: { size: 10 } }
                }
            }
        }
    });
}

/* 3. Gauge-style — Risk Level using Doughnut */
function renderGaugeChart(pct, color) {
    destroyChart(gaugeChart);
    const ctx = document.getElementById('riskGaugeChart');
    if (!ctx) return;

    const needle = pct;
    gaugeChart = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Low', 'Moderate', 'High', 'Empty'],
            datasets: [{
                data: [33, 33, 34, 100],
                backgroundColor: ['#10b981', '#f59e0b', '#f43f5e', 'transparent'],
                borderWidth: 0,
                circumference: 180,
                rotation: -90,
                hoverOffset: 0
            }]
        },
        options: {
            ...chartDefaults(),
            cutout: '65%',
            animation: { duration: 800 },
            plugins: {
                ...chartDefaults().plugins,
                tooltip: { enabled: false },
                legend: { display: false }
            }
        },
        plugins: [{
            id: 'gaugeNeedle',
            afterDraw(chart) {
                const { ctx: c, chartArea: { top, left, right, bottom } } = chart;
                const cx = (left + right) / 2;
                const cy = (top + bottom) / 2 + (bottom - top) * 0.05;
                const r  = Math.min(right - cx, cy - top) * 0.75;
                const angle = Math.PI + (needle / 100) * Math.PI;

                c.save();
                c.beginPath();
                c.moveTo(cx, cy);
                const nx = cx + r * Math.cos(angle);
                const ny = cy + r * Math.sin(angle);
                c.lineTo(nx, ny);
                c.strokeStyle = color;
                c.lineWidth = 2.5;
                c.lineCap = 'round';
                c.stroke();

                c.beginPath();
                c.arc(cx, cy, 5, 0, 2 * Math.PI);
                c.fillStyle = color;
                c.fill();
                c.restore();

                c.save();
                c.font = `bold 11px 'Space Mono', monospace`;
                c.fillStyle = '#e2eaf5';
                c.textAlign = 'center';
                c.fillText(`${needle.toFixed(0)}%`, cx, cy + 20);
                c.restore();
            }
        }]
    });
}

/* 4. Radar — Biomarker profile */
function renderRadarChart(scores, color) {
    destroyChart(radarChart);
    const ctx = document.getElementById('radarChart');
    if (!ctx || !scores) return;

    const labels = Object.keys(scores);
    const values = Object.values(scores).map(v => +(v * 100).toFixed(1));

    radarChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels,
            datasets: [{
                label: 'Biomarker Profile',
                data: values,
                backgroundColor: `${color}22`,
                borderColor: color,
                pointBackgroundColor: color,
                pointRadius: 4,
                borderWidth: 1.5
            }]
        },
        options: {
            ...chartDefaults(),
            animation: { duration: 900 },
            scales: {
                r: {
                    min: 0, max: 100,
                    grid:      { color: 'rgba(14,45,80,0.7)' },
                    angleLines: { color: 'rgba(14,45,80,0.7)' },
                    pointLabels: { color: '#6b8aad', font: { size: 10 } },
                    ticks: { display: false }
                }
            }
        }
    });
}

/* ══════════════════════════════════════════════════════════
   UI HELPERS
   ══════════════════════════════════════════════════════════ */

function setModalState(state) {
    const loading = document.getElementById('modalLoading');
    const result  = document.getElementById('modalResult');
    loading.style.display = state === 'loading' ? 'block' : 'none';
    result.style.display  = state === 'result'  ? 'block' : 'none';
}

function showModalError(msg) {
    setModalState('result');
    const alertEl = document.getElementById('resultAlert');
    alertEl.className = 'result-alert mb-4 high-risk';
    document.getElementById('outIcon').innerHTML     = `<i class="bi bi-wifi-off"></i>`;
    document.getElementById('outResult').textContent = 'Connection Error';
    document.getElementById('outSubtext').textContent = 'Flask backend not reachable';
    document.getElementById('outXAI').innerHTML =
        `<span style="color:#fbbf24">${msg}</span>`;
    document.getElementById('outName').textContent  = '—';
    document.getElementById('outLab').textContent   = '—';
    document.getElementById('outDate').textContent  = formatDate();
    document.getElementById('outModel').textContent = '—';

    const circle = document.getElementById('confCircle');
    if (circle) circle.style.strokeDashoffset = 157;
    document.getElementById('outConfidenceText').textContent = '—';
    document.getElementById('riskFactorSection').style.display = 'none';
    document.getElementById('recommendationBox').style.display = 'none';
}

function showToast(msg, type = 'info') {
    let toast = document.getElementById('medToast');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'medToast';
        toast.style.cssText = `
            position:fixed; bottom:28px; left:50%; transform:translateX(-50%);
            background:#041428; border:1px solid rgba(14,165,233,0.35);
            color:#e2eaf5; padding:14px 22px; border-radius:12px;
            font-size:0.86rem; max-width:400px; text-align:center;
            box-shadow:0 8px 32px rgba(0,0,0,0.55);
            z-index:9999; opacity:0; transition:opacity 0.3s ease;
            display:flex; align-items:center; gap:10px;
        `;
        document.body.appendChild(toast);
    }
    const icon = type === 'warn' ? '⚠️' : 'ℹ️';
    toast.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
    toast.style.opacity = '1';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 3800);
}

function formatDate() {
    return new Date().toLocaleDateString('en-IN', {
        day: '2-digit', month: 'short', year: 'numeric'
    });
}

/* ── Remove error highlight on input ─────────────────────── */
document.addEventListener('input',  e => { if (e.target.classList.contains('form-control-custom')) e.target.classList.remove('input-error'); });
document.addEventListener('change', e => { if (e.target.classList.contains('form-control-custom')) e.target.classList.remove('input-error'); });

/* ── Export summary as text ──────────────────────────────── */
function downloadReport() {
    const name   = document.getElementById('outName').textContent;
    const lab    = document.getElementById('outLab').textContent;
    const date   = document.getElementById('outDate').textContent;
    const model  = document.getElementById('outModel').textContent;
    const result = document.getElementById('outResult').textContent;
    const conf   = document.getElementById('outConfidenceText').textContent;
    const xai    = document.getElementById('outXAI').textContent;
    const rec    = document.getElementById('outRecommendation').textContent;

    const content = [
        '═══════════════════════════════════════',
        '   MEDPREDICT AI — DIAGNOSTIC REPORT',
        '═══════════════════════════════════════',
        `Patient     : ${name}`,
        `Laboratory  : ${lab}`,
        `Date        : ${date}`,
        `AI Model    : ${model}`,
        '',
        '─── RESULT ─────────────────────────────',
        `Assessment  : ${result}`,
        `Confidence  : ${conf}`,
        '',
        '─── XAI EXPLANATION ────────────────────',
        xai,
        '',
        '─── RECOMMENDATION ─────────────────────',
        rec,
        '',
        '─── DISCLAIMER ─────────────────────────',
        'This AI output is a decision-support tool only.',
        'Consult a licensed healthcare professional.',
        '═══════════════════════════════════════',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `MedPredict_Report_${name.replace(/\s+/g,'_')}_${date}.txt`;
    a.click();
    URL.revokeObjectURL(url);
}
