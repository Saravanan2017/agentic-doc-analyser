/**
 * Dashboard Page Controller
 */
(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async () => {
    const db = window.ADIA_API.getMockDB();
    const session = window.ADIA_API.getSession();
    const userName = session?.user?.name || db.user.name;

    const welcomeEl = document.getElementById('welcomeHeading');
    if (welcomeEl) welcomeEl.textContent = `Welcome back, ${userName}`;

    const docsRes = await window.ADIA_API.documents.list();
    const reportsRes = await window.ADIA_API.reports.list();
    const docs = docsRes.documents || [];
    const reports = reportsRes.reports || [];

    document.getElementById('statTotalDocs').textContent = docs.length;
    document.getElementById('statAnalyzedDocs').textContent = docs.filter((d) => d.status === 'Analyzed').length;
    document.getElementById('statTotalReports').textContent = reports.length;
    document.getElementById('statAiQueries').textContent = db.stats?.aiQueries || 0;

    renderRecentDocs(docs.slice(0, 5));
    renderRecentActivity(docs, reports);
    renderActivityChart(db.stats?.activitySeries || [12, 19, 15, 27, 22, 34, 41]);
    window.ADIA_UI.refreshIcons();
  });

  function renderRecentDocs(docs) {
    const tbody = document.getElementById('recentDocsTableBody');
    if (!tbody) return;

    if (!docs.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-4 text-muted-custom">
            No documents uploaded yet. <a href="upload.html" class="fw-600">Upload your first document</a>.
          </td>
        </tr>`;
      return;
    }

    const { escapeHtml } = window.ADIA_UI;
    tbody.innerHTML = docs
      .map(
        (doc) => `
      <tr>
        <td>
          <div class="d-flex align-items-center gap-2">
            <i data-lucide="file-text" class="text-primary" style="width:17px;height:17px;"></i>
            <span class="fw-600">${escapeHtml(doc.name)}</span>
          </div>
        </td>
        <td><span class="badge-soft badge-soft-neutral">${escapeHtml(doc.type)}</span></td>
        <td class="text-muted-custom">${escapeHtml(doc.size)}</td>
        <td class="text-muted-custom">${escapeHtml(doc.uploadDate)}</td>
        <td>
          <span class="badge-soft ${doc.status === 'Analyzed' ? 'badge-soft-success' : 'badge-soft-warning'}">
            ${escapeHtml(doc.status)}
          </span>
        </td>
        <td class="text-end">
          <a href="analyzer.html?docId=${encodeURIComponent(doc.id)}" class="btn btn-soft btn-sm">
            Analyze
          </a>
        </td>
      </tr>`
      )
      .join('');
  }

  function renderRecentActivity(docs, reports) {
    const container = document.getElementById('recentActivityList');
    if (!container) return;

    const events = [
      ...docs.slice(0, 3).map((d) => ({
        icon: 'file-check',
        badge: 'badge-soft-primary',
        title: `${d.status === 'Analyzed' ? 'Analyzed' : 'Uploaded'} ${d.name}`,
        meta: `${d.classification} • ${d.uploadDate}`
      })),
      ...reports.slice(0, 2).map((r) => ({
        icon: 'file-bar-chart',
        badge: 'badge-soft-violet',
        title: `Generated "${r.name}"`,
        meta: `Report • ${r.generatedDate}`
      }))
    ].slice(0, 4);

    const { escapeHtml } = window.ADIA_UI;
    container.innerHTML = events
      .map(
        (ev) => `
      <div class="d-flex align-items-start gap-3">
        <div class="stat-icon ${ev.badge}" style="width:36px;height:36px;border-radius:10px;">
          <i data-lucide="${ev.icon}" style="width:17px;height:17px;"></i>
        </div>
        <div class="min-w-0">
          <div class="fw-600 text-truncate" style="font-size:0.86rem;">${escapeHtml(ev.title)}</div>
          <div class="text-muted-custom" style="font-size:0.78rem;">${escapeHtml(ev.meta)}</div>
        </div>
      </div>`
      )
      .join('');
  }

  function renderActivityChart(series) {
    const canvas = document.getElementById('activityChart');
    if (!canvas || !window.Chart) return;

    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 260);
    gradient.addColorStop(0, 'rgba(79, 70, 229, 0.25)');
    gradient.addColorStop(1, 'rgba(79, 70, 229, 0.01)');

    new window.Chart(ctx, {
      type: 'line',
      data: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [
          {
            label: 'AI Operations',
            data: series,
            borderColor: '#4F46E5',
            backgroundColor: gradient,
            borderWidth: 2.5,
            tension: 0.38,
            fill: true,
            pointBackgroundColor: '#7C3AED',
            pointBorderColor: '#FFFFFF',
            pointBorderWidth: 2,
            pointRadius: 4
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: '#64748B', font: { size: 12 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: '#E2E8F0', drawBorder: false },
            ticks: { color: '#64748B', font: { size: 12 } }
          }
        }
      }
    });
  }
})(window, document);

