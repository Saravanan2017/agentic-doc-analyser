/**
 * Reports Page Controller
 */
(function (window, document) {
  'use strict';

  let reports = [];
  let activeModalReportId = null;

  document.addEventListener('DOMContentLoaded', async () => {
    await loadReports();

    document.getElementById('modalDownloadBtn')?.addEventListener('click', () => {
      if (activeModalReportId) downloadReport(activeModalReportId);
    });
  });

  async function loadReports() {
    const res = await window.ADIA_API.reports.list();
    reports = res.reports || [];
    renderReports();
  }

  function renderReports() {
    const tbody = document.getElementById('reportsTableBody');
    const { escapeHtml } = window.ADIA_UI;

    if (!reports.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="4" class="text-center py-5 text-muted-custom">
            No reports generated yet. Open <a href="analyzer.html" class="fw-600">Document Analyzer</a> to create one.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = reports
      .map(
        (rep) => `
      <tr>
        <td>
          <div class="d-flex align-items-center gap-2">
            <i data-lucide="file-bar-chart" class="text-primary" style="width:17px;height:17px;"></i>
            <span class="fw-600">${escapeHtml(rep.name)}</span>
          </div>
        </td>
        <td class="text-muted-custom">${escapeHtml(rep.documentName)}</td>
        <td class="text-muted-custom">${escapeHtml(rep.generatedDate)}</td>
        <td class="text-end">
          <div class="d-inline-flex gap-2">
            <button type="button" class="btn btn-outline-subtle btn-sm view-rep-btn" data-id="${escapeHtml(rep.id)}">View</button>
            <button type="button" class="btn btn-soft btn-sm download-rep-btn" data-id="${escapeHtml(rep.id)}">Download PDF</button>
            <button type="button" class="btn btn-outline-danger btn-sm delete-rep-btn" data-id="${escapeHtml(rep.id)}">Delete</button>
          </div>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.view-rep-btn').forEach((btn) => {
      btn.addEventListener('click', () => openReportModal(btn.dataset.id));
    });
    tbody.querySelectorAll('.download-rep-btn').forEach((btn) => {
      btn.addEventListener('click', () => downloadReport(btn.dataset.id));
    });
    tbody.querySelectorAll('.delete-rep-btn').forEach((btn) => {
      btn.addEventListener('click', () => deleteReport(btn.dataset.id));
    });

    window.ADIA_UI.refreshIcons();
  }

  function openReportModal(id) {
    const rep = reports.find((r) => r.id === id);
    if (!rep) return;
    activeModalReportId = id;
    document.getElementById('viewReportModalTitle').textContent = rep.name;
    document.getElementById('modalReportDoc').textContent = rep.documentName;
    document.getElementById('modalReportDate').textContent = rep.generatedDate;
    document.getElementById('modalReportSummary').textContent = rep.summary;
    const modal = new window.bootstrap.Modal(document.getElementById('viewReportModal'));
    modal.show();
  }

  async function downloadReport(id) {
    try {
      await window.ADIA_API.reports.download(id);
      window.ADIA_UI.showToast('Report download started.', 'success');
    } catch {
      window.ADIA_UI.showToast('Could not download report.', 'error');
    }
  }

  async function deleteReport(id) {
    await window.ADIA_API.reports.remove(id);
    window.ADIA_UI.showToast('Report deleted.', 'info');
    await loadReports();
  }
})(window, document);

