/**
 * Multi-Document Upload & Real Validation Controller
 */
(function (window, document) {
  'use strict';

  const ALLOWED_EXTS = ['pdf', 'docx', 'txt'];
  const MAX_BYTES = 25 * 1024 * 1024;
  let fileQueue = []; // { id, file, ext, sizeText, valid, error, status, docId }

  document.addEventListener('DOMContentLoaded', () => {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    const browseBtn = document.getElementById('browseFilesBtn');
    const clearAllBtn = document.getElementById('clearAllBtn');
    const uploadOnlyBtn = document.getElementById('uploadOnlyBtn');
    const analyzeNowBtn = document.getElementById('analyzeNowBtn');

    browseBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput?.click();
    });

    dropzone?.addEventListener('click', () => fileInput?.click());
    dropzone?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput?.click();
      }
    });

    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('drag-over');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      if (e.dataTransfer?.files?.length) addFilesToQueue(e.dataTransfer.files);
    });

    fileInput?.addEventListener('change', (e) => {
      if (e.target.files?.length) addFilesToQueue(e.target.files);
      fileInput.value = '';
    });

    clearAllBtn?.addEventListener('click', resetQueue);
    uploadOnlyBtn?.addEventListener('click', () => processQueue(false));
    analyzeNowBtn?.addEventListener('click', () => processQueue(true));
  });

  function addFilesToQueue(fileList) {
    const existingNames = new Set(fileQueue.map((item) => item.file.name));
    for (const file of Array.from(fileList)) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const kb = Math.round(file.size / 1024);
      const sizeText = file.size === 0 ? '0 bytes' : kb > 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${Math.max(1, kb)} KB`;

      let error = null;
      if (!ALLOWED_EXTS.includes(ext)) {
        error = `Unsupported format ".${ext || 'unknown'}". Only PDF, DOCX, and TXT are allowed.`;
      } else if (file.size === 0) {
        error = 'Empty file (0 bytes). Cannot extract text.';
      } else if (file.size > MAX_BYTES) {
        error = 'Exceeds 25 MB maximum file size limit.';
      } else if (existingNames.has(file.name)) {
        error = 'Duplicate file already in queue.';
      }

      existingNames.add(file.name);
      fileQueue.push({
        id: 'q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        file,
        ext: ext.toUpperCase() || 'FILE',
        sizeText,
        valid: !error,
        error,
        status: error ? 'Error' : 'Ready',
        docId: null
      });
    }

    renderQueue();
  }

  function renderQueue() {
    const wrap = document.getElementById('fileQueueWrap');
    const list = document.getElementById('fileQueueList');
    const summary = document.getElementById('queueSummaryLabel');
    const uploadBtn = document.getElementById('uploadOnlyBtn');
    const analyzeBtn = document.getElementById('analyzeNowBtn');
    const { escapeHtml } = window.ADIA_UI;

    if (!fileQueue.length) {
      wrap.classList.add('d-none');
      uploadBtn.disabled = true;
      analyzeBtn.disabled = true;
      return;
    }

    wrap.classList.remove('d-none');
    const validCount = fileQueue.filter((q) => q.valid && q.status !== 'Uploaded').length;
    const errorCount = fileQueue.filter((q) => !q.valid || q.status === 'Error').length;
    summary.textContent = `${fileQueue.length} file(s) queued (${validCount} ready, ${errorCount} error(s))`;

    uploadBtn.disabled = validCount === 0;
    analyzeBtn.disabled = validCount === 0;

    list.innerHTML = fileQueue
      .map((item) => {
        const badgeClass =
          item.status === 'Uploaded'
            ? 'badge-soft-success'
            : item.status === 'Warning'
              ? 'badge-soft-warning'
              : item.error
                ? 'badge-soft-danger'
                : 'badge-soft-primary';
        return `
          <div class="p-3 rounded-3" style="background:#F8FAFC;border:1px solid ${item.error ? '#FCA5A5' : 'var(--border-color)'};">
            <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div class="d-flex align-items-center gap-3 min-w-0">
                <div class="stat-icon ${item.error ? 'badge-soft-danger' : 'badge-soft-primary'}" style="width:38px;height:38px;">
                  <i data-lucide="${item.error ? 'alert-triangle' : 'file-text'}" style="width:18px;height:18px;"></i>
                </div>
                <div class="min-w-0">
                  <div class="fw-600 text-navy text-truncate">${escapeHtml(item.file.name)}</div>
                  <div class="text-muted-custom small">${escapeHtml(item.ext)} &bull; ${escapeHtml(item.sizeText)}</div>
                </div>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span class="badge-soft ${badgeClass}">${escapeHtml(item.status)}</span>
                <button type="button" class="btn btn-outline-subtle btn-sm remove-q-btn" data-qid="${escapeHtml(item.id)}">Remove</button>
              </div>
            </div>
            ${item.error ? `<div class="text-danger small mt-2 fw-500">${escapeHtml(item.error)}</div>` : ''}
          </div>`;
      })
      .join('');

    list.querySelectorAll('.remove-q-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        fileQueue = fileQueue.filter((q) => q.id !== btn.dataset.qid);
        renderQueue();
      });
    });

    window.ADIA_UI.refreshIcons();
  }

  function resetQueue() {
    fileQueue = [];
    document.getElementById('uploadProgressWrap').classList.add('d-none');
    document.getElementById('uploadAlertBox').classList.add('d-none');
    renderQueue();
  }

  async function processQueue(redirectToAnalyzer) {
    const validItems = fileQueue.filter((q) => q.valid && q.status !== 'Uploaded');
    if (!validItems.length) return;

    const progressWrap = document.getElementById('uploadProgressWrap');
    const progressBar = document.getElementById('uploadProgressBar');
    const percentLabel = document.getElementById('uploadPercentLabel');
    const statusLabel = document.getElementById('uploadStatusLabel');
    const uploadBtn = document.getElementById('uploadOnlyBtn');
    const analyzeBtn = document.getElementById('analyzeNowBtn');

    progressWrap.classList.remove('d-none');
    uploadBtn.disabled = true;
    analyzeBtn.disabled = true;

    let succeeded = [];
    let failed = [];

    for (let i = 0; i < validItems.length; i++) {
      const item = validItems[i];
      statusLabel.textContent = `Parsing & analyzing (${i + 1}/${validItems.length}): ${item.file.name}`;
      try {
        const res = await window.ADIA_API.documents.upload(item.file, (pct) => {
          const overall = Math.round(((i + pct / 100) / validItems.length) * 100);
          progressBar.style.width = `${overall}%`;
          percentLabel.textContent = `${overall}%`;
        });
        const doc = res.document;
        item.docId = doc.id;
        if (doc.diagnostics && doc.diagnostics.some((d) => d.level === 'error')) {
          item.status = 'Warning';
          item.error = doc.diagnostics.map((d) => d.message).join(' ');
        } else {
          item.status = 'Uploaded';
        }
        succeeded.push(doc);
      } catch (err) {
        item.status = 'Error';
        item.valid = false;
        item.error = err.message || 'Failed to parse document.';
        failed.push(item);
      }
      renderQueue();
    }

    progressBar.style.width = '100%';
    percentLabel.textContent = '100%';
    statusLabel.textContent = 'Processing finished';

    if (succeeded.length && !failed.length) {
      showAlert(`Successfully parsed and indexed ${succeeded.length} document(s).`, 'success');
      window.ADIA_UI.showToast(`${succeeded.length} document(s) ready for AI Q&A!`, 'success');
      if (redirectToAnalyzer) {
        window.location.href = `analyzer.html?docId=${encodeURIComponent(succeeded[0].id)}`;
      }
    } else if (succeeded.length && failed.length) {
      showAlert(`${succeeded.length} document(s) succeeded, ${failed.length} failed. Check the error messages above.`, 'warning');
      window.ADIA_UI.showToast(`Completed with ${failed.length} error(s).`, 'warning');
    } else {
      showAlert(`All ${failed.length} document(s) failed validation or parsing. Review the errors above.`, 'danger');
      window.ADIA_UI.showToast('Document parsing failed.', 'error');
    }
  }

  function showAlert(msg, variant) {
    const box = document.getElementById('uploadAlertBox');
    if (!box) return;
    box.className = `mt-3 alert alert-${variant} py-2 px-3 small mb-0`;
    box.textContent = msg;
    box.classList.remove('d-none');
  }
})(window, document);
