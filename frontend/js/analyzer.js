/**
 * Document Analyzer Page Controller
 */
(function (window, document) {
  'use strict';

  let documents = [];
  let activeDoc = null;

  document.addEventListener('DOMContentLoaded', async () => {
    const res = await window.ADIA_API.documents.list();
    documents = res.documents || [];

    const select = document.getElementById('analyzerDocSelect');
    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get('docId');

    if (!documents.length) {
      document.getElementById('analyzerDocName').textContent = 'No documents available';
      return;
    }

    select.innerHTML = documents
      .map((d) => `<option value="${window.ADIA_UI.escapeHtml(d.id)}">${window.ADIA_UI.escapeHtml(d.name)}</option>`)
      .join('');

    activeDoc = documents.find((d) => d.id === requestedId) || documents[0];
    select.value = activeDoc.id;

    renderDocument(activeDoc);

    select.addEventListener('change', (e) => {
      activeDoc = documents.find((d) => d.id === e.target.value);
      if (activeDoc) renderDocument(activeDoc);
    });

    document.getElementById('runAnalysisBtn')?.addEventListener('click', async () => {
      if (!activeDoc) return;
      const btn = document.getElementById('runAnalysisBtn');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Analyzing...';
      try {
        const analyzed = await window.ADIA_API.documents.analyze(activeDoc.id);
        activeDoc = analyzed.document;
        const idx = documents.findIndex((d) => d.id === activeDoc.id);
        if (idx >= 0) documents[idx] = activeDoc;
        renderDocument(activeDoc);
        window.ADIA_UI.showToast('AI analysis completed.', 'success');
      } catch (err) {
        window.ADIA_UI.showToast(err.message || 'Analysis failed.', 'error');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="refresh-cw" style="width:16px;height:16px;"></i> Analyze';
        window.ADIA_UI.refreshIcons();
      }
    });

    document.getElementById('generateReportBtn')?.addEventListener('click', async () => {
      if (!activeDoc) return;
      try {
        const rep = await window.ADIA_API.reports.createFromDoc(activeDoc.id);
        window.ADIA_UI.showToast(`Report "${rep.report.name}" generated!`, 'success');
      } catch (err) {
        window.ADIA_UI.showToast('Could not generate report.', 'error');
      }
    });
  });

  function renderDocument(doc) {
    const { escapeHtml } = window.ADIA_UI;
    document.getElementById('analyzerDocName').textContent = doc.name;
    const pageInfo = doc.pageCount ? ` • ${doc.pageCount} page(s)` : '';
    const wordInfo = typeof doc.wordCount === 'number' ? ` • ${doc.wordCount} words` : '';
    document.getElementById('analyzerDocMeta').textContent = `${doc.type} • ${doc.size}${pageInfo}${wordInfo}`;
    document.getElementById('docPreviewPanel').textContent = doc.preview || 'No preview available.';
    document.getElementById('docClassification').textContent = doc.classification || 'Unclassified';

    const sentimentLabel = doc.sentiment?.label || 'Neutral';
    const sentimentScore = doc.sentiment?.score ? `Confidence: ${Math.round(doc.sentiment.score * 100)}%` : '';
    document.getElementById('docSentimentBadge').textContent = sentimentLabel;
    document.getElementById('docSentimentScore').textContent = sentimentScore;

    // Render Document Health & Error Diagnostics
    const diagList = document.getElementById('docDiagnosticsList');
    const healthBadge = document.getElementById('docHealthBadge');
    const diags = doc.diagnostics || [];
    if (diagList && healthBadge) {
      if (!diags.length) {
        healthBadge.className = 'badge-soft badge-soft-success';
        healthBadge.textContent = 'No Errors Found';
        diagList.innerHTML = '<div class="small text-success fw-500">All integrity, encoding, and text-extraction checks passed.</div>';
      } else {
        const hasError = diags.some((d) => d.level === 'error');
        healthBadge.className = `badge-soft ${hasError ? 'badge-soft-danger' : 'badge-soft-warning'}`;
        healthBadge.textContent = `${diags.length} Issue(s) Detected`;
        diagList.innerHTML = diags
          .map((d) => {
            const cls = d.level === 'error' ? 'alert-danger' : d.level === 'warning' ? 'alert-warning' : 'alert-info';
            return `<div class="alert ${cls} py-2 px-3 small mb-0"><strong>[${escapeHtml(d.code)}]</strong> ${escapeHtml(d.message)}</div>`;
          })
          .join('');
      }
    }

    if (!doc.analysis) {
      document.getElementById('docSummary').textContent = 'This document has not been analyzed yet. Click "Analyze" above to extract AI insights.';
      document.getElementById('docKeyPoints').innerHTML = '<li class="text-muted-custom">Pending analysis...</li>';
      document.getElementById('docKeywords').innerHTML = '<span class="text-muted-custom small">Pending analysis...</span>';
      document.getElementById('docEntities').innerHTML = '<span class="text-muted-custom small">Pending analysis...</span>';
      return;
    }

    document.getElementById('docSummary').textContent = doc.analysis.summary;
    document.getElementById('docKeyPoints').innerHTML = (doc.analysis.keyPoints || [])
      .map((pt) => `<li>${escapeHtml(pt)}</li>`)
      .join('');

    document.getElementById('docKeywords').innerHTML = (doc.analysis.keywords || [])
      .map((kw) => `<span class="keyword-chip">${escapeHtml(kw)}</span>`)
      .join('');

    document.getElementById('docEntities').innerHTML = (doc.analysis.entities || [])
      .map(
        (ent) => `
      <div class="d-flex justify-content-between align-items-center py-1 border-bottom">
        <span class="fw-600 small">${escapeHtml(ent.name)}</span>
        <span class="badge-soft badge-soft-violet">${escapeHtml(ent.type)}</span>
      </div>`
      )
      .join('');
  }
})(window, document);

