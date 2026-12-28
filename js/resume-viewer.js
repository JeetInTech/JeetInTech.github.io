/**
 * resume-viewer.js — High-DPI, 60–120+ FPS PDF Viewer
 * Powered by PDF.js 3.11.174 with native fallback, selectable text layer,
 * clickable PDF hyperlinks, crisp Retina/iOS-safe canvas budget, and zoom.
 */
(function () {
    'use strict';

    const PDFJS_WORKER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const MAX_CANVAS_PIXELS = 12_000_000; // Safe below iOS Safari 16.7M cap
    const MAX_DPR = 2.5;
    const MIN_ZOOM = 0.6;
    const MAX_ZOOM = 2.2;
    const ZOOM_STEP = 0.15;
    const MAX_FIT_WIDTH = 920; // Comfortable crisp reading width on desktop

    const config = window.RESUME_VIEWER_CONFIG || {};
    const catalog = window.RESUME_CATALOG || [];
    const siteOrigin = window.RESUME_SITE_ORIGIN || 'https://jeetintech.github.io';

    const entry = catalog.find((item) => item.slug === config.slug) || {
        slug: config.slug || 'cv',
        title: config.title || 'Resume',
        shortTitle: config.title || 'Resume',
        role: config.role || '',
        pdfFile: config.pdfFile,
        downloadName: config.downloadName || config.pdfFile,
        pages: config.pages || 1
    };

    const pdfUrl = config.pdfUrl || (`../resumes/${entry.pdfFile}`);
    const shareUrl = `${siteOrigin}/${entry.slug}`;

    // DOM refs
    const els = {
        switcher: document.getElementById('rvSwitcher'),
        switcherBtn: document.getElementById('rvSwitcherBtn'),
        switcherMenu: document.getElementById('rvSwitcherMenu'),
        switcherLabel: document.getElementById('rvSwitcherLabel'),
        pageStatus: document.getElementById('rvPageStatus'),
        zoomOut: document.getElementById('rvZoomOut'),
        zoomReset: document.getElementById('rvZoomReset'),
        zoomIn: document.getElementById('rvZoomIn'),
        copyLink: document.getElementById('rvCopyLink'),
        copyLinkBottom: document.getElementById('rvCopyLinkBottom'),
        openRaw: document.getElementById('rvOpenRaw'),
        printBtn: document.getElementById('rvPrintBtn'),
        downloadBtn: document.getElementById('rvDownloadBtn'),
        downloadBottom: document.getElementById('rvDownloadBottom'),
        directUrl: document.getElementById('rvDirectUrl'),
        docTitle: document.getElementById('rvDocTitle'),
        docSub: document.getElementById('rvDocSub'),
        pages: document.getElementById('rvPages'),
        toast: document.getElementById('rvToast')
    };

    // State
    let pdfDoc = null;
    let totalPages = 0;
    let zoomFactor = 1.0; // 1.0 = Fit Width (capped at MAX_FIT_WIDTH on desktop)
    let isRendering = false;
    let pendingRender = false;
    let pageTops = [];
    let currentVisiblePage = 1;
    let lastContainerWidth = 0;
    let toastTimer = null;

    function showToast(msg) {
        if (!els.toast) return;
        els.toast.textContent = msg;
        els.toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
    }

    function copyShareUrl() {
        const text = shareUrl;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(
                () => showToast(`Copied ${text.replace(/^https?:\/\//, '')}`),
                () => legacyCopy(text)
            );
        } else {
            legacyCopy(text);
        }
    }

    function legacyCopy(text) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
            document.execCommand('copy');
            showToast('Direct link copied');
        } catch (err) {
            showToast('Could not copy link');
        }
        document.body.removeChild(ta);
    }

    function populateChrome() {
        if (els.switcherLabel) els.switcherLabel.textContent = entry.title;
        if (els.docTitle) els.docTitle.textContent = entry.title;
        if (els.docSub) {
            const pgText = entry.pages === 1 ? '1 page' : `${entry.pages} pages`;
            els.docSub.textContent = entry.role ? `${entry.role} · ${pgText}` : pgText;
        }
        if (els.directUrl) els.directUrl.textContent = shareUrl;
        if (els.openRaw) els.openRaw.href = pdfUrl;
        if (els.downloadBtn) {
            els.downloadBtn.href = pdfUrl;
            els.downloadBtn.download = entry.downloadName;
        }
        if (els.downloadBottom) {
            els.downloadBottom.href = pdfUrl;
            els.downloadBottom.download = entry.downloadName;
        }

        if (els.switcherMenu && catalog.length) {
            const itemsHtml = catalog.map((item) => {
                const active = item.slug === entry.slug ? ' active' : '';
                const pg = item.pages === 1 ? '1 page' : `${item.pages} pages`;
                return (
                    `<a class="rv-switcher-item${active}" href="../${item.slug}/">` +
                    `<i class="bx ${item.icon}"></i>` +
                    `<span class="rv-switcher-item-text">` +
                    `<span class="rv-switcher-item-title">${item.title}</span>` +
                    `<span class="rv-switcher-item-meta">/${item.slug} · ${pg}</span>` +
                    `</span></a>`
                );
            }).join('');

            els.switcherMenu.innerHTML =
                itemsHtml +
                `<div class="rv-switcher-divider"></div>` +
                `<a class="rv-switcher-item" href="../resumes/">` +
                `<i class="bx bx-grid-alt"></i>` +
                `<span class="rv-switcher-item-text">` +
                `<span class="rv-switcher-item-title">All Resumes Hub</span>` +
                `<span class="rv-switcher-item-meta">/resumes · compare &amp; share all ${catalog.length}</span>` +
                `</span></a>`;
        }
    }

    function wireControls() {
        if (els.switcherBtn && els.switcher) {
            els.switcherBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const open = els.switcher.classList.toggle('open');
                els.switcherBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            });
            document.addEventListener('click', (e) => {
                if (!els.switcher.contains(e.target)) {
                    els.switcher.classList.remove('open');
                    els.switcherBtn.setAttribute('aria-expanded', 'false');
                }
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    els.switcher.classList.remove('open');
                    els.switcherBtn.setAttribute('aria-expanded', 'false');
                }
            });
        }

        if (els.copyLink) els.copyLink.addEventListener('click', copyShareUrl);
        if (els.copyLinkBottom) els.copyLinkBottom.addEventListener('click', copyShareUrl);

        if (els.zoomOut) {
            els.zoomOut.addEventListener('click', () => setZoom(zoomFactor - ZOOM_STEP));
        }
        if (els.zoomIn) {
            els.zoomIn.addEventListener('click', () => setZoom(zoomFactor + ZOOM_STEP));
        }
        if (els.zoomReset) {
            els.zoomReset.addEventListener('click', () => setZoom(1.0));
        }

        if (els.printBtn) {
            els.printBtn.addEventListener('click', printPdf);
        }

        document.addEventListener('keydown', (e) => {
            if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
            if ((e.ctrlKey || e.metaKey) && (e.key === '=' || e.key === '+')) {
                e.preventDefault();
                setZoom(zoomFactor + ZOOM_STEP);
            } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
                e.preventDefault();
                setZoom(zoomFactor - ZOOM_STEP);
            } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
                e.preventDefault();
                setZoom(1.0);
            }
        });
    }

    function printPdf() {
        // Prefer printing the native vector PDF via hidden same-origin iframe
        try {
            const existing = document.getElementById('rv-print-frame');
            if (existing) existing.remove();
            const iframe = document.createElement('iframe');
            iframe.id = 'rv-print-frame';
            iframe.src = pdfUrl;
            iframe.style.position = 'fixed';
            iframe.style.width = '0';
            iframe.style.height = '0';
            iframe.style.border = '0';
            iframe.style.opacity = '0';
            iframe.onload = () => {
                try {
                    iframe.contentWindow.focus();
                    iframe.contentWindow.print();
                } catch (err) {
                    window.print();
                }
            };
            document.body.appendChild(iframe);
        } catch (err) {
            window.print();
        }
    }

    function setZoom(next) {
        const clamped = Math.round(Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next)) * 100) / 100;
        if (clamped === zoomFactor) return;
        zoomFactor = clamped;
        updateZoomUI();
        if (pdfDoc) renderAllPages();
    }

    function updateZoomUI() {
        if (els.zoomReset) {
            els.zoomReset.textContent = Math.abs(zoomFactor - 1.0) < 0.01 ? 'Fit' : `${Math.round(zoomFactor * 100)}%`;
        }
        if (els.zoomOut) els.zoomOut.disabled = zoomFactor <= MIN_ZOOM + 0.001;
        if (els.zoomIn) els.zoomIn.disabled = zoomFactor >= MAX_ZOOM - 0.001;
    }

    function getFitWidth() {
        const vw = document.documentElement.clientWidth || window.innerWidth;
        const sidePad = vw <= 600 ? 16 : 56;
        return Math.max(280, Math.min(MAX_FIT_WIDTH, vw - sidePad));
    }

    function isSafeUrl(raw) {
        if (!raw || typeof raw !== 'string') return false;
        const trimmed = raw.trim();
        return /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed);
    }

    async function renderSinglePage(pageNum, fitWidth) {
        const page = await pdfDoc.getPage(pageNum);
        const baseViewport = page.getViewport({ scale: 1 });
        const cssWidth = Math.round(fitWidth * zoomFactor);
        const cssScale = cssWidth / baseViewport.width;
        const viewport = page.getViewport({ scale: cssScale });
        const cssHeight = Math.round(viewport.height);

        // Compute sharp HiDPI backing scale clamped safely under mobile GPU limits
        let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const rawPixels = (viewport.width * dpr) * (viewport.height * dpr);
        if (rawPixels > MAX_CANVAS_PIXELS) {
            dpr = Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height));
        }

        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const wrap = document.createElement('div');
        wrap.className = 'rv-page-wrap';
        wrap.dataset.page = String(pageNum);

        const sheet = document.createElement('div');
        sheet.className = 'rv-page';
        sheet.style.width = `${cssWidth}px`;
        sheet.style.height = `${cssHeight}px`;

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', `${entry.title} — page ${pageNum} of ${totalPages}`);
        sheet.appendChild(canvas);

        const ctx = canvas.getContext('2d', { alpha: false });
        // White paper backdrop before rasterizing
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
            canvasContext: ctx,
            viewport: renderViewport
        }).promise;

        // Selectable text layer
        try {
            const textContent = await page.getTextContent();
            const textLayerDiv = document.createElement('div');
            textLayerDiv.className = 'textLayer';
            textLayerDiv.style.width = `${cssWidth}px`;
            textLayerDiv.style.height = `${cssHeight}px`;
            textLayerDiv.style.setProperty('--scale-factor', String(viewport.scale));
            sheet.appendChild(textLayerDiv);

            if (typeof window.pdfjsLib.renderTextLayer === 'function') {
                await window.pdfjsLib.renderTextLayer({
                    textContentSource: textContent,
                    container: textLayerDiv,
                    viewport,
                    textDivs: []
                }).promise;
            }
        } catch (err) {
            // Non-fatal: canvas & links remain fully usable
            console.warn('[resume-viewer] textLayer skipped:', err);
        }

        // Clickable hyperlink annotation overlay (percentage positioned for crisp alignment)
        try {
            const annotations = await page.getAnnotations({ intent: 'display' });
            const linkLayer = document.createElement('div');
            linkLayer.className = 'rv-link-layer';

            annotations.forEach((ann) => {
                if (ann.subtype !== 'Link') return;
                const url = ann.url || ann.unsafeUrl;
                if (!isSafeUrl(url) || !ann.rect) return;

                const rect = window.pdfjsLib.Util.normalizeRect(
                    viewport.convertToViewportRectangle(ann.rect)
                );
                const x1 = Math.max(0, rect[0]);
                const y1 = Math.max(0, rect[1]);
                const x2 = Math.min(viewport.width, rect[2]);
                const y2 = Math.min(viewport.height, rect[3]);
                if (x2 <= x1 || y2 <= y1) return;

                const a = document.createElement('a');
                a.className = 'rv-pdf-link';
                a.href = url.trim();
                if (/^https?:/i.test(url.trim())) {
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                }
                a.title = url.trim();
                a.setAttribute('aria-label', url.trim());
                a.style.left = `${(x1 / viewport.width) * 100}%`;
                a.style.top = `${(y1 / viewport.height) * 100}%`;
                a.style.width = `${((x2 - x1) / viewport.width) * 100}%`;
                a.style.height = `${((y2 - y1) / viewport.height) * 100}%`;
                linkLayer.appendChild(a);
            });

            if (linkLayer.childElementCount > 0) {
                sheet.appendChild(linkLayer);
            }
        } catch (err) {
            console.warn('[resume-viewer] annotation layer skipped:', err);
        }

        wrap.appendChild(sheet);

        if (totalPages > 1) {
            const badge = document.createElement('div');
            badge.className = 'rv-page-badge';
            badge.textContent = `Page ${pageNum} of ${totalPages}`;
            wrap.appendChild(badge);
        }

        return wrap;
    }

    async function renderAllPages() {
        if (!pdfDoc || !els.pages) return;
        if (isRendering) {
            pendingRender = true;
            return;
        }
        isRendering = true;
        const fitWidth = getFitWidth();
        lastContainerWidth = fitWidth;

        try {
            const frag = document.createDocumentFragment();
            for (let i = 1; i <= totalPages; i++) {
                const pageEl = await renderSinglePage(i, fitWidth);
                frag.appendChild(pageEl);
            }
            els.pages.innerHTML = '';
            els.pages.appendChild(frag);
            measurePageTops();
            updateVisiblePage();
        } catch (err) {
            console.error('[resume-viewer] render failed:', err);
            showFallback();
        } finally {
            isRendering = false;
            if (pendingRender) {
                pendingRender = false;
                renderAllPages();
            }
        }
    }

    function measurePageTops() {
        if (!els.pages) return;
        const wraps = els.pages.querySelectorAll('.rv-page-wrap');
        pageTops = Array.from(wraps).map((el) => {
            const r = el.getBoundingClientRect();
            return r.top + window.scrollY;
        });
    }

    function updateVisiblePage() {
        if (!totalPages || !els.pageStatus) return;
        if (totalPages === 1) {
            els.pageStatus.textContent = '1 / 1';
            return;
        }
        const probeY = window.scrollY + (window.innerHeight * 0.35);
        let active = 1;
        for (let i = 0; i < pageTops.length; i++) {
            if (probeY >= pageTops[i]) active = i + 1;
        }
        if (active !== currentVisiblePage || els.pageStatus.textContent === 'Loading…') {
            currentVisiblePage = active;
            els.pageStatus.textContent = `${active} / ${totalPages}`;
        }
    }

    function attachScrollTracker() {
        let ticking = false;
        let lastY = window.scrollY || 0;
        let barsHidden = false;
        const HIDE_AFTER = 80;
        const SHOW_TOP = 40;
        const DELTA = 6;

        function setBarsHidden(hide) {
            if (hide === barsHidden) return;
            barsHidden = hide;
            document.body.classList.toggle('rv-bars-hidden', hide);
        }

        window.addEventListener('scroll', () => {
            if (ticking) return;
            ticking = true;
            window.requestAnimationFrame(() => {
                const y = Math.max(0, window.scrollY || 0);
                const dy = y - lastY;

                const switcherOpen = els.switcher && els.switcher.classList.contains('open');
                if (switcherOpen || y <= SHOW_TOP) {
                    setBarsHidden(false);
                } else if (dy > DELTA && y > HIDE_AFTER) {
                    setBarsHidden(true);
                } else if (dy < -DELTA) {
                    setBarsHidden(false);
                }

                lastY = y;
                if (totalPages > 1) updateVisiblePage();
                ticking = false;
            });
        }, { passive: true });
    }

    function attachResizeHandler() {
        let timer = null;
        window.addEventListener('resize', () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const nextWidth = getFitWidth();
                if (Math.abs(nextWidth - lastContainerWidth) >= 24 && pdfDoc) {
                    renderAllPages();
                } else {
                    measurePageTops();
                }
            }, 180);
        }, { passive: true });
    }

    function showFallback(reason) {
        if (!els.pages) return;
        if (els.pageStatus) els.pageStatus.textContent = entry.pages === 1 ? '1 page' : `${entry.pages} pages`;
        els.pages.innerHTML =
            `<div class="rv-fallback">` +
            `<div class="rv-fallback-bar">` +
            `<span>${reason || 'Showing browser native PDF viewer.'}</span>` +
            `<div class="rv-fallback-actions">` +
            `<a class="rv-btn-ghost" href="${pdfUrl}" target="_blank" rel="noopener">Open PDF</a>` +
            `<a class="rv-btn-primary" href="${pdfUrl}" download="${entry.downloadName}">Download PDF</a>` +
            `</div></div>` +
            `<iframe class="rv-fallback-frame" src="${pdfUrl}#view=FitH" title="${entry.title}"></iframe>` +
            `</div>`;
    }

    async function loadPdf() {
        if (!window.pdfjsLib) {
            showFallback('Fast PDF canvas renderer unavailable — switched to native viewer.');
            return;
        }
        try {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
            const loadingTask = window.pdfjsLib.getDocument({
                url: pdfUrl,
                disableAutoFetch: false,
                disableStream: false
            });
            pdfDoc = await loadingTask.promise;
            totalPages = pdfDoc.numPages;

            if (els.docSub) {
                const pgText = totalPages === 1 ? '1 page' : `${totalPages} pages`;
                els.docSub.textContent = entry.role ? `${entry.role} · ${pgText}` : pgText;
            }
            if (els.pageStatus) {
                els.pageStatus.textContent = `1 / ${totalPages}`;
            }

            await renderAllPages();
        } catch (err) {
            console.error('[resume-viewer] PDF load error:', err);
            showFallback('Could not render interactive preview — use the native viewer or download directly.');
        }
    }

    // Boot
    populateChrome();
    wireControls();
    updateZoomUI();
    attachScrollTracker();
    attachResizeHandler();
    loadPdf();
})();
