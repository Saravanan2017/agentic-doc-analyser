/**
 * Centralized API Service for Agentic Document Intelligence System (Vijayan)
 * - Separates live Flask REST API calls from real in-browser document parsing & agentic RAG fallback.
 */
(function (window) {
  'use strict';

  const API_CONFIG = {
    BASE_URL: window.ADIA_API_BASE_URL || 'http://localhost:5000',
    USE_MOCK_FALLBACK: true,
    TIMEOUT_MS: 8000
  };

  const STORAGE_KEY = 'adia_mock_db_v2';
  const AUTH_STORAGE_KEY = 'adia_auth_session_v2';

  /* ------------------------------------------------------------------------
     STOPWORDS & NLP HELPERS (Real in-browser analysis when backend is offline)
     ------------------------------------------------------------------------ */
  const STOPWORDS = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were', 'will', 'have',
    'has', 'had', 'not', 'but', 'can', 'all', 'its', 'into', 'than', 'then', 'their', 'there',
    'these', 'those', 'such', 'which', 'when', 'where', 'who', 'what', 'how', 'why', 'also',
    'been', 'being', 'between', 'both', 'each', 'more', 'most', 'other', 'some', 'only', 'very',
    'about', 'after', 'before', 'could', 'should', 'would', 'may', 'might', 'must', 'shall',
    'document', 'section', 'page', 'using', 'used', 'based', 'across', 'within', 'through'
  ]);

  const POSITIVE_WORDS = new Set([
    'improve', 'improved', 'growth', 'success', 'effective', 'efficient', 'strong', 'secure',
    'reliable', 'transparent', 'recommend', 'benefit', 'achieve', 'aligned', 'certified',
    'positive', 'innovation', 'accurate', 'fast', 'clear', 'compliant', 'robust', 'best'
  ]);

  const NEGATIVE_WORDS = new Set([
    'risk', 'error', 'fail', 'failure', 'delay', 'violation', 'breach', 'downtime', 'issue',
    'problem', 'warning', 'critical', 'missing', 'invalid', 'penalty', 'termination', 'loss',
    'insufficient', 'vulnerable', 'corrupt', 'incomplete', 'unclear'
  ]);

  function extractRealInsights(name, type, size, pages) {
    const fullText = pages.map((p) => p.text || '').join('\n\n').trim();
    const words = fullText.split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const diagnostics = [];

    if (wordCount === 0) {
      diagnostics.push({
        level: 'error',
        code: 'NO_EXTRACTABLE_TEXT',
        message: 'No readable text found. If this is a scanned PDF, OCR preprocessing is required.'
      });
    } else if (wordCount < 25) {
      diagnostics.push({
        level: 'warning',
        code: 'LOW_TEXT_DENSITY',
        message: `Only ${wordCount} words extracted. Analysis confidence may be limited.`
      });
    }

    const emptyPages = pages.filter((p) => !(p.text || '').trim()).map((p) => p.pageNumber);
    if (emptyPages.length > 0 && wordCount > 0) {
      diagnostics.push({
        level: 'warning',
        code: 'BLANK_OR_IMAGE_PAGES',
        message: `Pages ${emptyPages.join(', ')} contain no extractable text (possibly images or blank pages).`
      });
    }

    if (/\uFFFD/.test(fullText)) {
      diagnostics.push({
        level: 'warning',
        code: 'ENCODING_ARTIFACTS',
        message: 'Detected replacement characters, indicating minor font or encoding issues.'
      });
    }

    const sentences = fullText
      .replace(/\s+/g, ' ')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 20);

    const freq = {};
    for (const raw of words) {
      const clean = raw.toLowerCase().replace(/[^a-z0-9-]/g, '');
      if (clean.length >= 4 && !STOPWORDS.has(clean) && !/^\d+$/.test(clean)) {
        freq[clean] = (freq[clean] || 0) + 1;
      }
    }

    const keywords = Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([w]) => w.charAt(0).toUpperCase() + w.slice(1));

    const scoredSentences = sentences.map((s, idx) => {
      const sWords = s.toLowerCase().split(/\s+/);
      let score = idx < 3 ? 1.5 : 0;
      for (const w of sWords) {
        const clean = w.replace(/[^a-z0-9-]/g, '');
        if (freq[clean]) score += freq[clean];
      }
      return { text: s, score, idx };
    });

    const topSummary = scoredSentences
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .sort((a, b) => a.idx - b.idx)
      .map((s) => s.text)
      .join(' ');

    const keyPoints = scoredSentences
      .slice()
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((s) => s.text);

    const entities = [];
    const seenEnt = new Set();
    const addEntity = (val, entType) => {
      const key = `${entType}:${val}`;
      if (!seenEnt.has(key) && entities.length < 10) {
        seenEnt.add(key);
        entities.push({ name: val, type: entType });
      }
    };

    const dateMatches = fullText.match(
      /\b(?:\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{1,2}\/\d{1,2}\/\d{2,4}|Q[1-4]\s+\d{4})\b/gi
    ) || [];
    dateMatches.forEach((d) => addEntity(d, 'Date'));

    const emailMatches = fullText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b/gi) || [];
    emailMatches.forEach((em) => addEntity(em, 'Email'));

    const moneyOrPct = fullText.match(/(?:\$\d[\d,.]*|\b\d+(?:\.\d+)?%)/g) || [];
    moneyOrPct.forEach((m) => addEntity(m, 'Metric'));

    const properNouns = fullText.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}\b/g) || [];
    properNouns.forEach((pn) => {
      if (!STOPWORDS.has(pn.toLowerCase())) addEntity(pn, 'Entity');
    });

    if (entities.length === 0) {
      diagnostics.push({
        level: 'info',
        code: 'NO_DATES_OR_ENTITIES',
        message: 'No explicit dates, emails, or named entities were detected in the text.'
      });
    }

    let posCount = 0;
    let negCount = 0;
    for (const raw of words) {
      const c = raw.toLowerCase().replace(/[^a-z]/g, '');
      if (POSITIVE_WORDS.has(c)) posCount++;
      if (NEGATIVE_WORDS.has(c)) negCount++;
    }
    const totalSent = posCount + negCount;
    const score = totalSent === 0 ? 0.55 : Math.min(0.96, Math.max(0.15, (posCount + 1) / (totalSent + 2)));
    const sentimentLabel =
      score >= 0.65 ? 'Positive / Constructive' : score <= 0.4 ? 'Cautionary / Risk-Focused' : 'Neutral / Informative';

    const lowerAll = fullText.toLowerCase();
    let classification = 'General Document';
    if (/(agreement|clause|liability|termination|sla|party|parties|confidential)/.test(lowerAll)) {
      classification = 'Legal / Contract';
    } else if (/(abstract|methodology|experiment|hypothesis|dataset|citation|university)/.test(lowerAll)) {
      classification = 'Academic / Research Paper';
    } else if (/(revenue|quarter|qoq|budget|invoice|financial|forecast|profit)/.test(lowerAll)) {
      classification = 'Financial / Business Report';
    } else if (/(governance|policy|compliance|audit|iso|framework|security)/.test(lowerAll)) {
      classification = 'Policy & Governance';
    } else if (/(architecture|api|endpoint|database|latency|pipeline|server)/.test(lowerAll)) {
      classification = 'Technical Specification';
    }

    return {
      wordCount,
      pageCount: pages.length,
      classification,
      sentiment: { label: sentimentLabel, score: Number(score.toFixed(2)) },
      diagnostics,
      analysis: {
        summary:
          topSummary ||
          (fullText ? fullText.slice(0, 320) + (fullText.length > 320 ? '...' : '') : 'No text available to summarize.'),
        keyPoints: keyPoints.length
          ? keyPoints
          : sentences.slice(0, 3).length
            ? sentences.slice(0, 3)
            : ['Document contains minimal sentence structure; review raw preview.'],
        keywords: keywords.length ? keywords : [type, 'Document'],
        entities
      }
    };
  }

  /* ------------------------------------------------------------------------
     CLIENT-SIDE REAL FILE PARSERS (PDF.js, Mammoth.js, TXT)
     ------------------------------------------------------------------------ */
  async function extractPagesFromFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (!file || file.size === 0) {
      throw new Error('The file is empty (0 bytes) and cannot be analyzed.');
    }

    if (ext === 'txt') {
      const text = await file.text();
      if (!text.trim()) {
        throw new Error('TXT file contains only whitespace and no readable text.');
      }
      const chunkSize = 1800;
      const pages = [];
      for (let i = 0; i < text.length; i += chunkSize) {
        pages.push({ pageNumber: pages.length + 1, text: text.slice(i, i + chunkSize).trim() });
      }
      return pages;
    }

    if (ext === 'pdf') {
      if (!window.pdfjsLib) {
        throw new Error('PDF parser library failed to load. Please check your internet connection or connect the Flask backend.');
      }
      const buffer = await file.arrayBuffer();
      let pdfDoc;
      try {
        pdfDoc = await window.pdfjsLib.getDocument({ data: buffer }).promise;
      } catch (err) {
        if (err && (err.name === 'PasswordException' || /password/i.test(err.message))) {
          throw new Error('PDF is password-protected / encrypted. Please unlock it before uploading.');
        }
        throw new Error('Invalid or corrupted PDF file. Unable to parse PDF structure.');
      }

      const pages = [];
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const page = await pdfDoc.getPage(p);
        const content = await page.getTextContent();
        const pageText = content.items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim();
        pages.push({ pageNumber: p, text: pageText });
      }
      return pages;
    }

    if (ext === 'docx') {
      if (!window.mammoth) {
        throw new Error('DOCX parser library failed to load. Please check your internet connection or connect the Flask backend.');
      }
      const buffer = await file.arrayBuffer();
      try {
        const result = await window.mammoth.extractRawText({ arrayBuffer: buffer });
        const text = (result.value || '').trim();
        const chunkSize = 1800;
        const pages = [];
        for (let i = 0; i < text.length; i += chunkSize) {
          pages.push({ pageNumber: pages.length + 1, text: text.slice(i, i + chunkSize).trim() });
        }
        return pages.length ? pages : [{ pageNumber: 1, text: '' }];
      } catch {
        throw new Error('Corrupted or invalid DOCX file. Could not extract document XML.');
      }
    }

    throw new Error(`Unsupported file extension ".${ext}". Please upload PDF, DOCX, or TXT files.`);
  }

  /* ------------------------------------------------------------------------
     MOCK DATA STORE (Humanized for Vijayan)
     ------------------------------------------------------------------------ */
  const DEFAULT_MOCK_DB = {
    user: {
      id: 'usr_vijayan',
      name: 'Vijayan',
      email: 'vijayan@docintel.ai',
      role: 'Lead AI Researcher',
      notifications: { emailSummary: true, analysisAlerts: true, weeklyDigest: false },
      preferences: { compactMode: false, autoAnalyze: true }
    },
    documents: [
      {
        id: 'doc_1',
        name: 'AI_Governance_Framework_2026.pdf',
        type: 'PDF',
        size: '2.4 MB',
        uploadDate: '2026-12-18',
        status: 'Analyzed',
        wordCount: 168,
        pageCount: 3,
        classification: 'Policy & Governance',
        sentiment: { label: 'Positive / Constructive', score: 0.82 },
        diagnostics: [],
        pages: [
          {
            pageNumber: 1,
            text: 'EXECUTIVE SUMMARY: This framework establishes enterprise standards for deploying agentic AI systems across regulated workflows. Key pillars include transparency, human-in-the-loop oversight, auditability of model decisions, and continuous bias monitoring.'
          },
          {
            pageNumber: 2,
            text: 'SECTION 2: COMPLIANCE TIMELINE. Q1 2026 marks the initial risk classification and model registry launch. On June 15, 2026, a mandatory red-teaming audit is required for high-impact agents. By November 30, 2026, organizations must achieve full ISO/IEC 42001 alignment certification.'
          },
          {
            pageNumber: 3,
            text: 'SECTION 3: RECOMMENDATIONS. Organizations should establish an AI Review Board, enforce strict data lineage tracking, and maintain automated fallback controls when evidence confidence is low.'
          }
        ],
        preview:
          '[Page 1] EXECUTIVE SUMMARY: This framework establishes enterprise standards for deploying agentic AI systems across regulated workflows. Key pillars include transparency, human-in-the-loop oversight, auditability of model decisions, and continuous bias monitoring.\n\n[Page 2] SECTION 2: COMPLIANCE TIMELINE. Q1 2026 marks the initial risk classification and model registry launch. On June 15, 2026, a mandatory red-teaming audit is required for high-impact agents. By November 30, 2026, organizations must achieve full ISO/IEC 42001 alignment certification.\n\n[Page 3] SECTION 3: RECOMMENDATIONS. Organizations should establish an AI Review Board, enforce strict data lineage tracking, and maintain automated fallback controls when evidence confidence is low.',
        analysis: {
          summary:
            'A comprehensive enterprise governance blueprint detailing risk-tiered deployment, mandatory auditability, and phased compliance milestones for autonomous AI agents through late 2026.',
          keyPoints: [
            'Establishes transparency, human-in-the-loop oversight, and auditability for agentic AI.',
            'June 15, 2026: Mandatory red-teaming audit for high-impact agents.',
            'November 30, 2026: Full ISO/IEC 42001 alignment certification.',
            'Recommends establishing an AI Review Board and automated fallback controls.'
          ],
          keywords: ['Governance', 'Human-in-the-loop', 'Auditability', 'Red-teaming', 'Lineage', 'Certification'],
          entities: [
            { name: 'AI Review Board', type: 'Entity' },
            { name: 'Q1 2026', type: 'Date' },
            { name: 'June 15, 2026', type: 'Date' },
            { name: 'November 30, 2026', type: 'Date' }
          ]
        }
      },
      {
        id: 'doc_2',
        name: 'Cloud_SaaS_Service_Agreement.pdf',
        type: 'PDF',
        size: '840 KB',
        uploadDate: '2026-12-19',
        status: 'Analyzed',
        wordCount: 142,
        pageCount: 2,
        classification: 'Legal / Contract',
        sentiment: { label: 'Neutral / Informative', score: 0.56 },
        diagnostics: [],
        pages: [
          {
            pageNumber: 1,
            text: 'MASTER CLOUD SERVICES AGREEMENT. Effective Date: January 1, 2026. Parties: Vertex Cloud Systems Inc. and Horizon Analytics Ltd. Provider guarantees 99.95% monthly uptime. Service credits apply for downtime exceeding 22 minutes per calendar month.'
          },
          {
            pageNumber: 2,
            text: 'DATA PRIVACY & TERMINATION. All customer documents are encrypted at rest (AES-256) and in transit (TLS 1.3). Data residency is pinned to EU-Central. Either party may terminate with 60 days written notice prior to December 31, 2026.'
          }
        ],
        preview:
          '[Page 1] MASTER CLOUD SERVICES AGREEMENT. Effective Date: January 1, 2026. Parties: Vertex Cloud Systems Inc. and Horizon Analytics Ltd. Provider guarantees 99.95% monthly uptime. Service credits apply for downtime exceeding 22 minutes per calendar month.\n\n[Page 2] DATA PRIVACY & TERMINATION. All customer documents are encrypted at rest (AES-256) and in transit (TLS 1.3). Data residency is pinned to EU-Central. Either party may terminate with 60 days written notice prior to December 31, 2026.',
        analysis: {
          summary:
            'B2B Master Cloud Services Agreement specifying a 99.95% uptime SLA, AES-256 & TLS 1.3 encryption, EU-Central data residency, and a 60-day termination notice.',
          keyPoints: [
            '99.95% monthly uptime SLA; credits apply after 22 minutes of downtime.',
            'AES-256 encryption at rest and TLS 1.3 in transit.',
            'Data residency pinned to EU-Central.',
            '60 days written notice required prior to December 31, 2026.'
          ],
          keywords: ['Uptime', 'Encryption', 'Residency', 'Termination', 'Agreement', 'Credits'],
          entities: [
            { name: 'Vertex Cloud Systems', type: 'Entity' },
            { name: 'Horizon Analytics', type: 'Entity' },
            { name: 'January 1, 2026', type: 'Date' },
            { name: 'December 31, 2026', type: 'Date' },
            { name: '99.95%', type: 'Metric' }
          ]
        }
      }
    ],
    reports: [
      {
        id: 'rep_1',
        name: 'AI Governance Executive Brief',
        documentId: 'doc_1',
        documentName: 'AI_Governance_Framework_2026.pdf',
        generatedDate: '2026-12-18',
        pages: 3,
        summary: 'Executive summary, compliance timeline, and risk mitigation checklist.'
      }
    ],
    chatSessions: [
      {
        id: 'chat_1',
        title: 'Governance Dates & Audit',
        docId: 'ALL',
        updatedAt: 'Today, 10:15 AM',
        messages: [
          { role: 'user', text: 'What are the mandatory compliance dates?', time: '10:14 AM' },
          {
            role: 'ai',
            text: 'Here is what I found in your documents:\n• Q1 2026 marks the initial risk classification and model registry launch, followed by a mandatory red-teaming audit on June 15, 2026, and full ISO/IEC 42001 certification by November 30, 2026.',
            citations: [
              { docName: 'AI_Governance_Framework_2026.pdf', page: 2, snippet: 'On June 15, 2026, a mandatory red-teaming audit is required for high-impact agents. By November 30, 2026...' }
            ],
            trace: 'Searched 2 documents • Found strong evidence on Attempt 1',
            time: '10:14 AM'
          }
        ]
      }
    ],
    stats: {
      aiQueries: 32,
      activitySeries: [8, 14, 12, 21, 18, 28, 34]
    }
  };

  function getMockDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn('Could not read mock DB', e);
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_MOCK_DB));
    return JSON.parse(JSON.stringify(DEFAULT_MOCK_DB));
  }

  function saveMockDB(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      console.warn('Could not save mock DB', e);
    }
  }

  function getAuthToken() {
    try {
      const session = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || 'null');
      return session ? session.token : null;
    } catch {
      return null;
    }
  }

  async function request(endpoint, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT_MS);
    const token = getAuthToken();

    const headers = Object.assign({}, options.headers || {});
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const response = await fetch(`${API_CONFIG.BASE_URL}${endpoint}`, {
        ...options,
        headers,
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.message || `HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      clearTimeout(timer);
      throw error;
    }
  }

  /* ------------------------------------------------------------------------
     AGENTIC RETRIEVAL WITH RETRY & ABSTENTION
     ------------------------------------------------------------------------ */
  const SYNONYM_MAP = {
    summary: ['overview', 'executive', 'pillars', 'main', 'about'],
    summarize: ['summary', 'overview', 'executive', 'pillars'],
    date: ['timeline', 'q1', '2026', 'january', 'june', 'november', 'december', 'deadline', 'effective'],
    dates: ['timeline', '2026', 'deadline', 'effective', 'notice'],
    finding: ['result', 'metric', 'uptime', 'audit', 'encryption', 'recommend'],
    findings: ['results', 'metrics', 'uptime', 'audit', 'encryption'],
    recommend: ['recommendation', 'recommendations', 'should', 'board', 'controls'],
    recommendations: ['recommend', 'should', 'board', 'controls'],
    security: ['encryption', 'aes-256', 'tls', 'privacy', 'audit'],
    cost: ['price', 'pricing', 'fee', 'payment', 'dollar', 'budget'],
    uptime: ['sla', 'downtime', '99.95%', 'credits']
  };

  function searchDocumentPages(docs, queryTerms) {
    const hits = [];
    for (const doc of docs) {
      const pages = doc.pages && doc.pages.length ? doc.pages : [{ pageNumber: 1, text: doc.preview || '' }];
      for (const page of pages) {
        const text = page.text || '';
        if (!text.trim()) continue;
        const lower = text.toLowerCase();
        let matchCount = 0;
        for (const term of queryTerms) {
          if (lower.includes(term)) matchCount++;
        }
        if (matchCount > 0) {
          const sentences = text.split(/(?<=[.!?])\s+/);
          let bestSentence = sentences[0] || text.slice(0, 180);
          let bestScore = -1;
          for (const s of sentences) {
            const sl = s.toLowerCase();
            let sc = 0;
            for (const t of queryTerms) if (sl.includes(t)) sc++;
            if (sc > bestScore) {
              bestScore = sc;
              bestSentence = s;
            }
          }
          hits.push({
            docId: doc.id,
            docName: doc.name,
            page: page.pageNumber,
            score: matchCount,
            snippet: bestSentence.trim().slice(0, 240)
          });
        }
      }
    }
    return hits.sort((a, b) => b.score - a.score);
  }

  /* ------------------------------------------------------------------------
     PUBLIC API
     ------------------------------------------------------------------------ */
  const api = {
    config: API_CONFIG,
    getSession() {
      try {
        return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || 'null');
      } catch {
        return null;
      }
    },
    setSession(session) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    },
    clearSession() {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    },
    getMockDB,
    saveMockDB,

    auth: {
      async login(credentials) {
        try {
          return await request('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          const db = getMockDB();
          const user = { id: db.user.id, name: db.user.name, email: credentials.email || db.user.email, role: db.user.role };
          const session = { token: 'mock-jwt-' + Date.now(), user, mock: true };
          api.setSession(session);
          return session;
        }
      },
      async register(payload) {
        try {
          return await request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          const db = getMockDB();
          db.user.name = payload.name;
          db.user.email = payload.email;
          saveMockDB(db);
          const session = {
            token: 'mock-jwt-' + Date.now(),
            user: { id: db.user.id, name: payload.name, email: payload.email, role: 'Researcher' },
            mock: true
          };
          api.setSession(session);
          return session;
        }
      }
    },

    documents: {
      async list() {
        try {
          return await request('/api/documents', { method: 'GET' });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          return { documents: getMockDB().documents, mock: true };
        }
      },

      async upload(file, onProgress) {
        const formData = new FormData();
        formData.append('file', file);

        try {
          return await request('/api/documents/upload', { method: 'POST', body: formData });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          if (typeof onProgress === 'function') onProgress(25);

          const pages = await extractPagesFromFile(file);
          if (typeof onProgress === 'function') onProgress(65);

          const ext = (file.name.split('.').pop() || 'TXT').toUpperCase();
          const sizeKB = Math.max(1, Math.round(file.size / 1024));
          const formattedSize = sizeKB > 1024 ? `${(sizeKB / 1024).toFixed(2)} MB` : `${sizeKB} KB`;

          const insights = extractRealInsights(file.name, ext, formattedSize, pages);
          if (typeof onProgress === 'function') onProgress(100);

          const preview = pages
            .map((p) => `[Page ${p.pageNumber}]\n${p.text || '(No extractable text on this page)'}`)
            .join('\n\n')
            .slice(0, 12000);

          const newDoc = {
            id: 'doc_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            name: file.name,
            type: ext,
            size: formattedSize,
            uploadDate: new Date().toISOString().slice(0, 10),
            status: insights.wordCount > 0 ? 'Analyzed' : 'Warning',
            wordCount: insights.wordCount,
            pageCount: insights.pageCount,
            classification: insights.classification,
            sentiment: insights.sentiment,
            diagnostics: insights.diagnostics,
            pages,
            preview,
            analysis: insights.analysis
          };

          const db = getMockDB();
          db.documents.unshift(newDoc);
          db.stats.aiQueries += 1;
          saveMockDB(db);
          return { document: newDoc, mock: true };
        }
      },

      async analyze(docId) {
        try {
          return await request('/api/documents/analyze', { method: 'POST', body: JSON.stringify({ document_id: docId }) });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          await new Promise((r) => setTimeout(r, 350));
          const db = getMockDB();
          const doc = db.documents.find((d) => d.id === docId);
          if (!doc) throw new Error('Document not found');

          const pages = doc.pages && doc.pages.length ? doc.pages : [{ pageNumber: 1, text: doc.preview || '' }];
          const insights = extractRealInsights(doc.name, doc.type, doc.size, pages);

          doc.wordCount = insights.wordCount;
          doc.pageCount = insights.pageCount;
          doc.classification = insights.classification;
          doc.sentiment = insights.sentiment;
          doc.diagnostics = insights.diagnostics;
          doc.analysis = insights.analysis;
          doc.status = insights.wordCount > 0 ? 'Analyzed' : 'Warning';

          db.stats.aiQueries += 1;
          saveMockDB(db);
          return { document: doc, mock: true };
        }
      },

      async compare(docId1, docId2) {
        try {
          return await request('/api/documents/compare', { method: 'POST', body: JSON.stringify({ doc_id_1: docId1, doc_id_2: docId2 }) });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          await new Promise((r) => setTimeout(r, 450));
          const db = getMockDB();
          const d1 = db.documents.find((d) => d.id === docId1);
          const d2 = db.documents.find((d) => d.id === docId2);
          if (!d1 || !d2) throw new Error('Both documents are required for comparison.');

          const kw1 = new Set((d1.analysis?.keywords || []).map((k) => k.toLowerCase()));
          const kw2 = new Set((d2.analysis?.keywords || []).map((k) => k.toLowerCase()));
          const shared = [...kw1].filter((k) => kw2.has(k));
          const union = new Set([...kw1, ...kw2]);
          const simScore = union.size ? Math.max(15, Math.round((shared.length / union.size) * 100)) : 25;

          db.stats.aiQueries += 1;
          saveMockDB(db);

          return {
            mock: true,
            comparison: {
              doc1: d1,
              doc2: d2,
              similarityScore: simScore,
              similarities: shared.length
                ? [`Shared core concepts: ${shared.join(', ')}.`, `Both documents are stored in ${d1.type === d2.type ? d1.type : 'compatible'} formats.`]
                : ['Both documents follow structured text formatting suitable for AI extraction.'],
              differences: [
                `${d1.name} (${d1.pageCount || 1} pages, ${d1.wordCount || 0} words) is classified as ${d1.classification}, whereas ${d2.name} (${d2.pageCount || 1} pages, ${d2.wordCount || 0} words) is ${d2.classification}.`,
                `Tone comparison: ${d1.sentiment?.label || 'Neutral'} vs. ${d2.sentiment?.label || 'Neutral'}.`
              ],
              keyChanges: [
                `Unique focus in ${d1.name}: ${(d1.analysis?.keywords || []).slice(0, 4).join(', ')}.`,
                `Unique focus in ${d2.name}: ${(d2.analysis?.keywords || []).slice(0, 4).join(', ')}.`
              ],
              summary: `Comparison between "${d1.name}" and "${d2.name}" shows ${simScore}% keyword overlap. Primary divergence lies in domain (${d1.classification} vs. ${d2.classification}).`
            }
          };
        }
      },

      async remove(docId) {
        const db = getMockDB();
        db.documents = db.documents.filter((d) => d.id !== docId);
        saveMockDB(db);
        return { deleted: true, mock: true };
      }
    },

    chat: {
      async send(docId, message, history = []) {
        try {
          return await request('/api/chat', { method: 'POST', body: JSON.stringify({ document_id: docId, message, history }) });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          await new Promise((r) => setTimeout(r, 450));
          const db = getMockDB();
          const targetDocs = docId && docId !== 'ALL' ? db.documents.filter((d) => d.id === docId) : db.documents;

          if (!targetDocs.length) {
            return {
              reply: 'No documents are currently uploaded. Please upload at least one PDF, DOCX, or TXT document first.',
              citations: [],
              trace: 'Abstained • No documents available',
              abstained: true,
              mock: true
            };
          }

          db.stats.aiQueries += 1;
          saveMockDB(db);

          const rawTerms = message
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .split(/\s+/)
            .filter((w) => w.length >= 3 && !STOPWORDS.has(w));

          let hits = searchDocumentPages(targetDocs, rawTerms);
          let trace = `Searched ${targetDocs.length} document(s) • Attempt 1`;

          const lowerMsg = message.toLowerCase();
          if (/summar|overview|explain.*simple/.test(lowerMsg) && targetDocs.length) {
            const citations = targetDocs.slice(0, 3).map((d) => ({
              docName: d.name,
              page: 1,
              snippet: d.analysis?.summary || (d.preview || '').slice(0, 180)
            }));
            const combined = targetDocs
              .slice(0, 3)
              .map((d) => `• ${d.name}: ${d.analysis?.summary || 'Analyzed content ready.'}`)
              .join('\n');
            return {
              reply: `Here is a grounded summary from your uploaded document(s):\n${combined}`,
              citations,
              trace: `Searched ${targetDocs.length} document(s) • Direct Summary Synthesis`,
              abstained: false,
              mock: true
            };
          }

          if (hits.length === 0) {
            const expanded = new Set(rawTerms);
            for (const t of rawTerms) {
              if (SYNONYM_MAP[t]) SYNONYM_MAP[t].forEach((syn) => expanded.add(syn));
            }
            hits = searchDocumentPages(targetDocs, [...expanded]);
            trace = `Searched ${targetDocs.length} document(s) • Attempt 1 insufficient → Retried with expanded query`;
          }

          if (hits.length === 0) {
            return {
              reply: `I don't have enough evidence in your uploaded document(s) to answer "${message}". To avoid guessing, I am abstaining rather than making up an answer. Try uploading a relevant PDF or rephrasing your question.`,
              citations: [],
              trace: `${trace} → Insufficient evidence (Abstained)`,
              abstained: true,
              mock: true
            };
          }

          const topHits = hits.slice(0, 3);
          const answerLines = topHits.map(
            (h) => `• ${h.snippet} [${h.docName}, Page ${h.page}]`
          );

          return {
            reply: `Based on the evidence found in your document(s):\n${answerLines.join('\n')}`,
            citations: topHits.map((h) => ({ docName: h.docName, page: h.page, snippet: h.snippet })),
            trace: `${trace} → Verified ${topHits.length} citation(s)`,
            abstained: false,
            mock: true
          };
        }
      }
    },

    reports: {
      async list() {
        try {
          return await request('/api/reports', { method: 'GET' });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          return { reports: getMockDB().reports, mock: true };
        }
      },
      async createFromDoc(docId) {
        const db = getMockDB();
        const doc = db.documents.find((d) => d.id === docId);
        if (!doc) throw new Error('Document not found');
        const newReport = {
          id: 'rep_' + Date.now(),
          name: `${doc.name.replace(/\.[^.]+$/, '')} - AI Report`,
          documentId: doc.id,
          documentName: doc.name,
          generatedDate: new Date().toISOString().slice(0, 10),
          pages: doc.pageCount || 1,
          summary: doc.analysis?.summary || 'AI-generated intelligence summary and entity report.'
        };
        db.reports.unshift(newReport);
        saveMockDB(db);
        return { report: newReport, mock: true };
      },
      async download(reportId) {
        try {
          const response = await fetch(`${API_CONFIG.BASE_URL}/api/reports/${reportId}/download`);
          if (!response.ok) throw new Error('Download failed');
          const blob = await response.blob();
          triggerDownload(blob, `report_${reportId}.pdf`);
          return { downloaded: true };
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          const db = getMockDB();
          const rep = db.reports.find((r) => r.id === reportId);
          const doc = rep ? db.documents.find((d) => d.id === rep.documentId) : null;
          const content = [
            'VIJAYAN - AGENTIC DOCUMENT INTELLIGENCE SYSTEM',
            '===============================================',
            `Report Title: ${rep ? rep.name : 'AI Analysis Report'}`,
            `Source Document: ${rep ? rep.documentName : 'N/A'}`,
            `Generated Date: ${rep ? rep.generatedDate : new Date().toISOString().slice(0, 10)}`,
            '',
            'EXECUTIVE SUMMARY',
            rep ? rep.summary : 'N/A',
            '',
            'KEY POINTS',
            ...(doc?.analysis?.keyPoints?.map((k) => `- ${k}`) || ['- Full analysis available in workspace.']),
            '',
            'DIAGNOSTICS',
            ...(doc?.diagnostics?.length
              ? doc.diagnostics.map((d) => `[${d.level.toUpperCase()}] ${d.code}: ${d.message}`)
              : ['No document errors or warnings detected.'])
          ].join('\n');
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          triggerDownload(blob, `${(rep?.name || 'AI_Report').replace(/\s+/g, '_')}.txt`);
          return { downloaded: true, mock: true };
        }
      },
      async remove(reportId) {
        const db = getMockDB();
        db.reports = db.reports.filter((r) => r.id !== reportId);
        saveMockDB(db);
        return { deleted: true, mock: true };
      }
    },

    history: {
      async list(filters = {}) {
        try {
          const params = new URLSearchParams(filters).toString();
          return await request(`/api/history${params ? '?' + params : ''}`, { method: 'GET' });
        } catch (err) {
          if (!API_CONFIG.USE_MOCK_FALLBACK) throw err;
          let docs = getMockDB().documents;
          if (filters.search) {
            const q = filters.search.toLowerCase();
            docs = docs.filter((d) => d.name.toLowerCase().includes(q) || d.classification.toLowerCase().includes(q));
          }
          if (filters.type && filters.type !== 'ALL') docs = docs.filter((d) => d.type === filters.type);
          if (filters.date) docs = docs.filter((d) => d.uploadDate === filters.date);
          return { history: docs, mock: true };
        }
      }
    }
  };

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.ADIA_API = api;
})(window);
