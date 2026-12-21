/**
 * Document History Page Controller
 */
(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', () => {
    const searchEl = document.getElementById('historySearch');
    const typeEl = document.getElementById('historyTypeFilter');
    const dateEl = document.getElementById('historyDateFilter');
    const resetBtn = document.getElementById('resetFiltersBtn');

    const applyFilters = () =>
      loadHistory({
        search: searchEl.value.trim(),
        type: typeEl.value,
        date: dateEl.value
      });

    searchEl?.addEventListener('input', applyFilters);
    typeEl?.addEventListener('change', applyFilters);
    dateEl?.addEventListener('change', applyFilters);
    resetBtn?.addEventListener('click', () => {
      searchEl.value = '';
      typeEl.value = 'ALL';
      dateEl.value = '';
      applyFilters();
    });

    applyFilters();
  });

  async function loadHistory(filters) {
    const res = await window.ADIA_API.history.list(filters);
    const docs = res.history || [];
    const tbody = document.getElementById('historyTableBody');
    const countBadge = document.getElementById('historyCountBadge');
    const { escapeHtml } = window.ADIA_UI;

    countBadge.textContent = `${docs.length} document${docs.length === 1 ? '' : 's'}`;

    if (!docs.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-5 text-muted-custom">
            No matching documents found.
          </td>
        </tr>`;
      return;
    }

    tbody.innerHTML = docs
      .map(
        (doc) => `
      <tr>
        <td>
          <div class="d-flex align-items-center gap-2">
            <i data-lucide="file-text" class="text-primary" style="width:17px;height:17px;"></i>
            <div>
              <div class="fw-600">${escapeHtml(doc.name)}</div>
              <div class="text-muted-custom small">${escapeHtml(doc.classification)}</div>
            </div>
          </div>
        </td>
        <td><span class="badge-soft badge-soft-neutral">${escapeHtml(doc.type)}</span></td>
        <td class="text-muted-custom">${escapeHtml(doc.uploadDate)}</td>
        <td>
          <span class="badge-soft ${doc.status === 'Analyzed' ? 'badge-soft-success' : 'badge-soft-warning'}">
            ${escapeHtml(doc.status)}
          </span>
        </td>
        <td class="text-end">
          <div class="d-inline-flex gap-2">
            <a href="analyzer.html?docId=${encodeURIComponent(doc.id)}" class="btn btn-soft btn-sm">View</a>
            <button type="button" class="btn btn-outline-danger btn-sm delete-doc-btn" data-id="${escapeHtml(doc.id)}">Delete</button>
          </div>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.delete-doc-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await window.ADIA_API.documents.remove(btn.dataset.id);
        window.ADIA_UI.showToast('Document removed from history.', 'info');
        loadHistory(filters);
      });
    });

    window.ADIA_UI.refreshIcons();
  }
})(window, document);

