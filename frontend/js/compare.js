/**
 * Document Comparison Page Controller
 */
(function (window, document) {
  'use strict';

  document.addEventListener('DOMContentLoaded', async () => {
    const res = await window.ADIA_API.documents.list();
    const docs = res.documents || [];
    const selA = document.getElementById('compareDocA');
    const selB = document.getElementById('compareDocB');

    const optionsHtml = docs
      .map((d) => `<option value="${window.ADIA_UI.escapeHtml(d.id)}">${window.ADIA_UI.escapeHtml(d.name)}</option>`)
      .join('');

    selA.innerHTML = optionsHtml;
    selB.innerHTML = optionsHtml;
    if (docs.length > 1) selB.value = docs[1].id;

    document.getElementById('compareBtn')?.addEventListener('click', runComparison);
    if (docs.length >= 2) runComparison();
  });

  async function runComparison() {
    const idA = document.getElementById('compareDocA').value;
    const idB = document.getElementById('compareDocB').value;
    const btn = document.getElementById('compareBtn');

    if (!idA || !idB) {
      window.ADIA_UI.showToast('Please select two documents to compare.', 'warning');
      return;
    }
    if (idA === idB) {
      window.ADIA_UI.showToast('Select two different documents for comparison.', 'warning');
      return;
    }

    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Comparing...';

    try {
      const res = await window.ADIA_API.documents.compare(idA, idB);
      const cmp = res.comparison;
      const { escapeHtml } = window.ADIA_UI;

      document.getElementById('similarityScoreBadge').textContent = `Similarity: ${cmp.similarityScore}%`;
      document.getElementById('comparisonSummaryText').textContent = cmp.summary;

      document.getElementById('docATitle').textContent = cmp.doc1.name;
      document.getElementById('docAType').textContent = `${cmp.doc1.type} • ${cmp.doc1.size}`;
      document.getElementById('docAPreview').textContent = cmp.doc1.preview;

      document.getElementById('docBTitle').textContent = cmp.doc2.name;
      document.getElementById('docBType').textContent = `${cmp.doc2.type} • ${cmp.doc2.size}`;
      document.getElementById('docBPreview').textContent = cmp.doc2.preview;

      document.getElementById('similaritiesList').innerHTML = cmp.similarities.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
      document.getElementById('differencesList').innerHTML = cmp.differences.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
      document.getElementById('keyChangesList').innerHTML = cmp.keyChanges.map((k) => `<li>${escapeHtml(k)}</li>`).join('');

      document.getElementById('comparisonResults').classList.remove('d-none');
    } catch (err) {
      window.ADIA_UI.showToast(err.message || 'Comparison failed.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="git-compare" style="width:16px;height:16px;"></i> Compare';
      window.ADIA_UI.refreshIcons();
    }
  }
})(window, document);

