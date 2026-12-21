/**
 * AI Chat Assistant Page Controller (Agentic RAG with Page Citations, Retries & Abstention)
 */
(function (window, document) {
  'use strict';

  let sessions = [];
  let activeSessionId = null;

  document.addEventListener('DOMContentLoaded', async () => {
    const docsRes = await window.ADIA_API.documents.list();
    const docs = docsRes.documents || [];
    const docSelect = document.getElementById('chatDocSelect');
    const { escapeHtml } = window.ADIA_UI;

    const multiOption = `<option value="ALL">All Uploaded Documents (${docs.length})</option>`;
    const docOptions = docs
      .map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`)
      .join('');
    docSelect.innerHTML = docs.length ? multiOption + docOptions : '<option value="">No documents uploaded</option>';

    const db = window.ADIA_API.getMockDB();
    sessions = db.chatSessions || [];
    if (!sessions.length) {
      sessions.push({
        id: 'chat_' + Date.now(),
        title: 'New Document Chat',
        docId: 'ALL',
        updatedAt: 'Just now',
        messages: []
      });
    }
    activeSessionId = sessions[0].id;
    docSelect.value = sessions[0].docId || 'ALL';

    renderHistorySidebar();
    renderMessages();

    document.getElementById('chatForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('chatInput');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      sendUserMessage(text);
    });

    document.querySelectorAll('.suggested-q').forEach((btn) => {
      btn.addEventListener('click', () => sendUserMessage(btn.textContent.trim()));
    });

    document.getElementById('newChatBtn')?.addEventListener('click', () => {
      const newSess = {
        id: 'chat_' + Date.now(),
        title: 'New Conversation',
        docId: docSelect.value || 'ALL',
        updatedAt: 'Just now',
        messages: []
      };
      sessions.unshift(newSess);
      activeSessionId = newSess.id;
      persistSessions();
      renderHistorySidebar();
      renderMessages();
    });

    document.getElementById('clearChatBtn')?.addEventListener('click', () => {
      const sess = getActiveSession();
      if (!sess) return;
      sess.messages = [];
      persistSessions();
      renderMessages();
      window.ADIA_UI.showToast('Conversation cleared.', 'info');
    });

    docSelect.addEventListener('change', () => {
      const sess = getActiveSession();
      if (sess) {
        sess.docId = docSelect.value;
        persistSessions();
      }
    });
  });

  function getActiveSession() {
    return sessions.find((s) => s.id === activeSessionId);
  }

  function persistSessions() {
    const db = window.ADIA_API.getMockDB();
    db.chatSessions = sessions;
    window.ADIA_API.saveMockDB(db);
  }

  function renderHistorySidebar() {
    const container = document.getElementById('chatHistoryList');
    const { escapeHtml } = window.ADIA_UI;
    container.innerHTML = sessions
      .map(
        (s) => `
      <button type="button" class="btn text-start p-2 rounded-3 border ${s.id === activeSessionId ? 'bg-white border-primary shadow-xs' : 'bg-transparent border-transparent'}" data-chat-id="${escapeHtml(s.id)}">
        <div class="fw-600 text-truncate small text-navy">${escapeHtml(s.title)}</div>
        <div class="text-muted-custom" style="font-size:0.74rem;">${escapeHtml(s.updatedAt)}</div>
      </button>`
      )
      .join('');

    container.querySelectorAll('[data-chat-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSessionId = btn.dataset.chatId;
        const sess = getActiveSession();
        if (sess?.docId) document.getElementById('chatDocSelect').value = sess.docId;
        renderHistorySidebar();
        renderMessages();
      });
    });
  }

  function renderMessages() {
    const container = document.getElementById('chatMessages');
    const sess = getActiveSession();
    const { escapeHtml } = window.ADIA_UI;

    if (!sess || !sess.messages.length) {
      container.innerHTML = `
        <div class="empty-state my-auto">
          <div class="empty-state-icon"><i data-lucide="message-square-text" style="width:26px;height:26px;"></i></div>
          <h3 class="h6 fw-700 text-navy">Ask Vijayan's Agentic Document Assistant</h3>
          <p class="small text-muted-custom mb-0">Searches across your PDFs with page citations, automatic retries, and honest abstention when evidence is missing.</p>
        </div>`;
      window.ADIA_UI.refreshIcons();
      return;
    }

    container.innerHTML = sess.messages
      .map((m) => {
        if (m.role === 'user') {
          return `
            <div class="chat-bubble-row user">
              <div class="chat-bubble">${escapeHtml(m.text).replace(/\n/g, '<br>')}</div>
            </div>`;
        }

        const traceHtml = m.trace
          ? `<div class="mb-2"><span class="badge-soft ${m.abstained ? 'badge-soft-warning' : 'badge-soft-primary'}" style="font-size:0.7rem;">${escapeHtml(m.trace)}</span></div>`
          : '';

        const citationsHtml =
          m.citations && m.citations.length
            ? `<div class="mt-2 pt-2 border-top d-flex flex-column gap-1">
                 <div class="fw-600 text-muted-custom" style="font-size:0.72rem;">PAGE CITATIONS</div>
                 ${m.citations
                   .map(
                     (c) => `
                   <div class="p-2 rounded-2 bg-white border" style="font-size:0.78rem;">
                     <span class="fw-600 text-primary">${escapeHtml(c.docName)} &bull; Page ${escapeHtml(c.page)}</span>
                     <div class="text-muted-custom mt-1">"${escapeHtml(c.snippet)}"</div>
                   </div>`
                   )
                   .join('')}
               </div>`
            : '';

        return `
          <div class="chat-bubble-row ai">
            <div class="chat-bubble">
              ${traceHtml}
              <div>${escapeHtml(m.text).replace(/\n/g, '<br>')}</div>
              ${citationsHtml}
            </div>
          </div>`;
      })
      .join('');
    container.scrollTop = container.scrollHeight;
  }

  async function sendUserMessage(text) {
    const sess = getActiveSession();
    if (!sess) return;
    const docId = document.getElementById('chatDocSelect').value || 'ALL';

    if (!sess.messages.length) {
      sess.title = text.slice(0, 34) + (text.length > 34 ? '...' : '');
    }
    sess.messages.push({ role: 'user', text, time: 'Now' });
    sess.updatedAt = 'Just now';
    renderHistorySidebar();
    renderMessages();

    const container = document.getElementById('chatMessages');
    const typingEl = document.createElement('div');
    typingEl.className = 'chat-bubble-row ai';
    typingEl.innerHTML = '<div class="chat-bubble text-muted-custom">Searching pages &amp; verifying evidence...</div>';
    container.appendChild(typingEl);
    container.scrollTop = container.scrollHeight;

    try {
      const res = await window.ADIA_API.chat.send(docId, text, sess.messages);
      typingEl.remove();
      sess.messages.push({
        role: 'ai',
        text: res.reply,
        citations: res.citations || [],
        trace: res.trace || '',
        abstained: !!res.abstained,
        time: 'Now'
      });
      persistSessions();
      renderMessages();
    } catch (err) {
      typingEl.remove();
      window.ADIA_UI.showToast('Failed to get AI response.', 'error');
    }
  }
})(window, document);
