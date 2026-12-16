/**
 * life-gallery.js — Interactive Journey of Life Archive
 * Enhances static SEO-rendered <figure> elements with:
 * - Sticky header & mobile nav
 * - Timeline spine scroll progress & intersection reveals
 * - 3D pointer-tracked tilt & specular spotlight
 * - Chapter filtering & 3-mode view switcher (Timeline, 3D Drift, Contact Sheet)
 * - Auto-gliding kinetic drift stream with drag-to-scroll & hover pause
 * - Theater lightbox with keyboard, swipe, thumbnail scrubber & hash deep-linking
 */

document.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const header = document.querySelector('.header');
    const menuIcon = document.querySelector('#menu-icon');
    const navbar = document.querySelector('.navbar');
    const stage = document.getElementById('lifeStage');
    const spineProgress = document.getElementById('lifeSpineProgress');
    const visibleCountEl = document.getElementById('lifeVisibleCount');

    const chapters = Array.from(document.querySelectorAll('.life-chapter'));
    const cards = Array.from(document.querySelectorAll('.life-card'));
    const filterPills = Array.from(document.querySelectorAll('.life-pill'));
    const modeButtons = Array.from(document.querySelectorAll('.life-mode-btn'));

    /* --------------------------------------------------------
       1. HEADER & MOBILE MENU
       -------------------------------------------------------- */
    if (menuIcon && navbar) {
        menuIcon.addEventListener('click', () => {
            menuIcon.classList.toggle('bx-x');
            navbar.classList.toggle('active');
        });
    }

    const onScroll = () => {
        if (header) header.classList.toggle('sticky', window.scrollY > 40);
        if (spineProgress && stage && stage.dataset.mode === 'timeline') {
            const rect = stage.getBoundingClientRect();
            const total = Math.max(1, stage.offsetHeight - window.innerHeight * 0.55);
            const passed = Math.min(total, Math.max(0, -rect.top + window.innerHeight * 0.25));
            spineProgress.style.height = `${Math.round((passed / total) * 100)}%`;
        }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    /* --------------------------------------------------------
       2. PROGRESSIVE INTERSECTION REVEAL
       -------------------------------------------------------- */
    const revealCards = () => {
        if (!('IntersectionObserver' in window)) return;
        cards.forEach((card, i) => {
            const rect = card.getBoundingClientRect();
            if (rect.top > window.innerHeight * 1.05) {
                card.classList.add('will-reveal');
                card.style.transitionDelay = `${(i % 4) * 45}ms`;
            }
        });

        const io = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('in-view');
                        io.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
        );

        cards.forEach((card) => {
            if (card.classList.contains('will-reveal')) io.observe(card);
        });
    };
    revealCards();

    /* --------------------------------------------------------
       3. 3D POINTER TILT & SPECULAR GLOW
       -------------------------------------------------------- */
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) {
        cards.forEach((card) => {
            card.addEventListener('pointermove', (e) => {
                if (stage && stage.dataset.mode !== 'timeline') return;
                const rect = card.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const px = x / rect.width;
                const py = y / rect.height;
                card.style.setProperty('--mx', `${px * 100}%`);
                card.style.setProperty('--my', `${py * 100}%`);
                const rx = (0.5 - py) * 7;
                const ry = (px - 0.5) * 7;
                card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;
            });

            card.addEventListener('pointerleave', () => {
                if (stage && stage.dataset.mode === 'timeline') {
                    card.style.transform = '';
                }
            });
        });
    }

    /* --------------------------------------------------------
       4. CHAPTER FILTERING
       -------------------------------------------------------- */
    let activeChapter = 'all';

    const applyFilter = (chapId) => {
        activeChapter = chapId;
        let visibleCount = 0;
        chapters.forEach((sec) => {
            const match = chapId === 'all' || sec.dataset.chapter === chapId;
            sec.classList.toggle('is-hidden', !match);
            if (match) {
                visibleCount += sec.querySelectorAll('.life-card').length;
            }
        });
        if (visibleCountEl) visibleCountEl.textContent = String(visibleCount);
        filterPills.forEach((btn) => {
            const isActive = btn.dataset.chapter === chapId;
            btn.classList.toggle('active', isActive);
            btn.setAttribute('aria-selected', String(isActive));
        });
        onScroll();
    };

    filterPills.forEach((btn) => {
        btn.addEventListener('click', () => applyFilter(btn.dataset.chapter || 'all'));
    });

    /* --------------------------------------------------------
       5. 3-MODE VIEW SWITCHER + KINETIC DRIFT LOOP
       -------------------------------------------------------- */
    let driftRaf = null;
    const grids = Array.from(document.querySelectorAll('.life-grid'));
    const pausedGrids = new WeakSet();

    grids.forEach((grid, idx) => {
        grid.addEventListener('mouseenter', () => pausedGrids.add(grid));
        grid.addEventListener('mouseleave', () => pausedGrids.delete(grid));
        grid.addEventListener('touchstart', () => pausedGrids.add(grid), { passive: true });
        grid.addEventListener('touchend', () => pausedGrids.delete(grid), { passive: true });

        // Drag to scrub in Drift mode
        let dragging = false;
        let startX = 0;
        let startScroll = 0;
        grid.addEventListener('pointerdown', (e) => {
            if (!stage || stage.dataset.mode !== 'drift') return;
            dragging = true;
            startX = e.clientX;
            startScroll = grid.scrollLeft;
        });
        window.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            grid.scrollLeft = startScroll - (e.clientX - startX);
        });
        window.addEventListener('pointerup', () => {
            dragging = false;
        });
        grid.dataset.dir = idx % 2 === 0 ? '1' : '-1';
    });

    const stepDrift = () => {
        if (!stage || stage.dataset.mode !== 'drift') {
            driftRaf = null;
            return;
        }
        grids.forEach((grid) => {
            const parentChap = grid.closest('.life-chapter');
            if ((parentChap && parentChap.classList.contains('is-hidden')) || pausedGrids.has(grid)) {
                return;
            }
            const maxScroll = grid.scrollWidth - grid.clientWidth;
            if (maxScroll <= 4) return;
            const dir = Number(grid.dataset.dir || '1');
            grid.scrollLeft += dir * 0.75;
            if (grid.scrollLeft >= maxScroll - 1) grid.dataset.dir = '-1';
            else if (grid.scrollLeft <= 1) grid.dataset.dir = '1';
        });
        driftRaf = requestAnimationFrame(stepDrift);
    };

    const setMode = (mode) => {
        if (!stage) return;
        stage.dataset.mode = mode;
        cards.forEach((c) => {
            c.style.transform = '';
            c.classList.remove('will-reveal');
            c.classList.add('in-view');
        });
        modeButtons.forEach((btn) => {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });
        if (mode === 'drift' && !prefersReducedMotion) {
            if (!driftRaf) driftRaf = requestAnimationFrame(stepDrift);
        } else if (driftRaf) {
            cancelAnimationFrame(driftRaf);
            driftRaf = null;
        }
        onScroll();
    };

    modeButtons.forEach((btn) => {
        btn.addEventListener('click', () => setMode(btn.dataset.mode || 'timeline'));
    });

    /* --------------------------------------------------------
       6. THEATER LIGHTBOX & DEEP-LINKING
       -------------------------------------------------------- */
    const lightbox = document.getElementById('lifeLightbox');
    const lbBackdrop = document.getElementById('lifeLbBackdrop');
    const lbClose = document.getElementById('lifeLbClose');
    const lbPrev = document.getElementById('lifeLbPrev');
    const lbNext = document.getElementById('lifeLbNext');
    const lbImg = document.getElementById('lifeLbImg');
    const lbIndex = document.getElementById('lifeLbIndex');
    const lbChapter = document.getElementById('lifeLbChapter');
    const lbDate = document.getElementById('lifeLbDate');
    const lbTitle = document.getElementById('lifeLbTitle');
    const lbCaption = document.getElementById('lifeLbCaption');
    const lbStrip = document.getElementById('lifeLbStrip');

    const chapterLabels = {
        'portraits': '01 · Portraits & Studio',
        'college': '02 · College Life & Graduation',
        'friends': '03 · Friends & Squad',
        'festivals': '04 · Festivals & Traditions',
        'personal': '05 · Personal Life & Travel',
    };

    let currentIdx = -1;
    let stripBuilt = false;

    const buildStrip = () => {
        if (!lbStrip || stripBuilt) return;
        stripBuilt = true;
        const frag = document.createDocumentFragment();
        cards.forEach((card, i) => {
            const imgEl = card.querySelector('img');
            const thumb = document.createElement('button');
            thumb.type = 'button';
            thumb.className = 'life-lb-thumb';
            thumb.ariaLabel = card.dataset.title || `Frame ${i + 1}`;
            const tImg = document.createElement('img');
            tImg.src = imgEl ? imgEl.getAttribute('src') : '';
            tImg.alt = '';
            tImg.loading = 'lazy';
            thumb.appendChild(tImg);
            thumb.addEventListener('click', () => openLightbox(i));
            frag.appendChild(thumb);
        });
        lbStrip.appendChild(frag);
    };

    const getVisibleIndices = () => {
        return cards
            .map((c, idx) => (activeChapter === 'all' || c.dataset.chapter === activeChapter ? idx : -1))
            .filter((idx) => idx !== -1);
    };

    const openLightbox = (idx) => {
        if (!lightbox || idx < 0 || idx >= cards.length) return;
        buildStrip();
        currentIdx = idx;
        const card = cards[idx];
        const imgEl = card.querySelector('img');
        if (lbImg && imgEl) {
            lbImg.src = imgEl.getAttribute('src') || '';
            lbImg.alt = imgEl.getAttribute('alt') || '';
        }
        if (lbIndex) lbIndex.textContent = `#${String(idx + 1).padStart(2, '0')} / ${cards.length}`;
        if (lbChapter) lbChapter.textContent = chapterLabels[card.dataset.chapter] || card.dataset.chapter;
        if (lbDate) lbDate.textContent = card.dataset.date || '';
        if (lbTitle) lbTitle.textContent = card.dataset.title || '';
        if (lbCaption) lbCaption.textContent = card.dataset.caption || '';

        if (lbStrip) {
            const thumbs = lbStrip.querySelectorAll('.life-lb-thumb');
            thumbs.forEach((t, i) => t.classList.toggle('active', i === idx));
            const activeThumb = thumbs[idx];
            if (activeThumb) {
                activeThumb.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        }

        lightbox.classList.add('open');
        lightbox.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';

        if (card.id && history.replaceState) {
            history.replaceState(null, '', `#${card.id}`);
        }
    };

    const closeLightbox = () => {
        if (!lightbox) return;
        lightbox.classList.remove('open');
        lightbox.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        if (history.replaceState && location.hash) {
            history.replaceState(null, '', location.pathname + location.search);
        }
    };

    const stepLightbox = (delta) => {
        const list = getVisibleIndices();
        if (!list.length) return;
        const pos = list.indexOf(currentIdx);
        const nextPos = pos === -1 ? 0 : (pos + delta + list.length) % list.length;
        openLightbox(list[nextPos]);
    };

    cards.forEach((card, idx) => {
        const link = card.querySelector('.life-card-link');
        if (link) {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                openLightbox(idx);
            });
        }
    });

    if (lbClose) lbClose.addEventListener('click', closeLightbox);
    if (lbBackdrop) lbBackdrop.addEventListener('click', closeLightbox);
    if (lbPrev) lbPrev.addEventListener('click', () => stepLightbox(-1));
    if (lbNext) lbNext.addEventListener('click', () => stepLightbox(1));

    document.addEventListener('keydown', (e) => {
        if (!lightbox || !lightbox.classList.contains('open')) return;
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft') stepLightbox(-1);
        else if (e.key === 'ArrowRight') stepLightbox(1);
    });

    // Touch swipe in Lightbox
    let touchStartX = 0;
    if (lightbox) {
        lightbox.addEventListener('touchstart', (e) => {
            touchStartX = e.changedTouches[0].clientX;
        }, { passive: true });
        lightbox.addEventListener('touchend', (e) => {
            const dx = e.changedTouches[0].clientX - touchStartX;
            if (Math.abs(dx) > 48) stepLightbox(dx < 0 ? 1 : -1);
        }, { passive: true });
    }

    // Open direct #frame-XX hash on load
    if (location.hash && location.hash.startsWith('#frame-')) {
        const target = document.getElementById(location.hash.slice(1));
        const idx = target ? cards.indexOf(target) : -1;
        if (idx !== -1) {
            setTimeout(() => openLightbox(idx), 120);
        }
    }
});
