  (function () {
    // ── CONFIG · merge site config over engine defaults ──────────
    var DEFAULTS = {
      bg: '#0f0f0f',
      font: "'Helvetica Neue', Helvetica, Arial, sans-serif",
      holdVerify: 900,
      holdDenied: 600,
      holdGranted: 700,
      exitDuration: 550,
      reveal: 'lift',
      labels: {
        en: { verifying: 'Verifying', granted: 'Access granted', denied: 'Try again' },
        fr: { verifying: 'Vérification', granted: 'Accès autorisé', denied: 'Réessayer' }
      }
    };
    var C = (function () {
      var u = window.__gateConfig || {};
      var out = {};
      for (var k in DEFAULTS) out[k] = (u[k] !== undefined) ? u[k] : DEFAULTS[k];
      return out;
    })();

    // ── DEBUG ─────────────────────────────────────────────────────
    var DEBUG = false;
    try { DEBUG = sessionStorage.getItem('gate:debug') === '1'; } catch (e) {}
    function log() {
      if (!DEBUG) return;
      console.log.apply(console, ['[gate]'].concat([].slice.call(arguments)));
    }

    // ── DETECT ────────────────────────────────────────────────────
    var flag = null;
    try { flag = sessionStorage.getItem('gate'); } catch (e) {}
    var gateForm = document.querySelector('form[action*="wf_auth"]');
    var lang = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase();
    var T = C.labels[lang] || C.labels.en;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    log('v1.2 | page:', gateForm ? 'GATE' : 'DESTINATION',
        '| flag:', flag, '| lang:', lang, '| reduced-motion:', reduce);

    // ── ARM — every gate page, including the ?e=1 error reload ───
    function armGate() {
      gateForm.addEventListener('submit', function () {
        try { sessionStorage.setItem('gate', '1'); } catch (e) {}
        if (window.__gatePaint) window.__gatePaint();
        var sv = document.getElementById('gate-s');
        if (sv) sv.textContent = T.verifying;
        log('submit → flag set, overlay painted, POSTing to wf_auth');
      });
      log('submit listener armed');
    }

    // ── BRANCH A · idle gate ─────────────────────────────────────
    if (gateForm && flag !== '1') {
      armGate();
      log('idle gate');
      return;
    }

    // ── No flag, not the gate → normal page, bail ────────────────
    if (flag !== '1') return;

    // ── Fresh unlock/attempt — take ownership of the flag ────────
    try { sessionStorage.removeItem('gate'); } catch (e) {}
    if (window.__gateSafety) clearTimeout(window.__gateSafety);
    var path = gateForm ? 'ERROR' : 'SUCCESS';
    log('flag claimed, safety cleared → path:', path);

    // Error reload is still the gate — re-arm for the retry.
    if (gateForm) armGate();

    // ── SHARED HELPERS ────────────────────────────────────────────
    function removeOverlay() {
      var ov = document.getElementById('gate');
      if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
      log('overlay removed');
    }

    function dispatchRevealed() {
      try {
        document.dispatchEvent(new CustomEvent('gate:revealed', {
          detail: { path: path, reveal: C.reveal }
        }));
        log('gate:revealed dispatched', '(reveal mode: ' + C.reveal + ')');
      } catch (e) {}
    }

    function resetGateForm() {
      if (!gateForm) return;
      var input = gateForm.querySelector('input[type="password"], input[name="pass"]');
      if (input) {
        input.value = '';
        input.focus();
        log('password input cleared + refocused');
      }
    }

    // No-GSAP fallback: CSS-transition fill → swap → hold → fade.
    // Never an instant vanish.
    function fallbackResolve(finalLabel, finalHold, after) {
      log('FALLBACK resolution (no GSAP) — label:', finalLabel);
      var ov = document.getElementById('gate');
      var sv = document.getElementById('gate-s');
      var gr = document.getElementById('gate-g');
      var fl = document.getElementById('gate-fill');
      if (!ov) { after(); return; }
      if (fl) {
        fl.style.transition = 'transform ' + C.holdVerify + 'ms ease-in-out';
        setTimeout(function () { fl.style.transform = 'scaleX(1)'; }, 30);
      }
      setTimeout(function () {
        if (sv) sv.style.opacity = '0';
        if (gr) {
          gr.textContent = finalLabel;
          gr.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
          gr.style.opacity = '1';
          gr.style.transform = 'translateY(0)';
        }
        setTimeout(function () {
          ov.style.transition = 'opacity ' + (C.exitDuration / 1000) + 's ease';
          ov.style.opacity = '0';
          setTimeout(function () { removeOverlay(); after(); }, C.exitDuration + 50);
        }, finalHold);
      }, C.holdVerify);
    }

    // ── RESOLUTIONS ───────────────────────────────────────────────
    function run() {
      var ov = document.getElementById('gate');
      var sv = document.getElementById('gate-s');
      var gr = document.getElementById('gate-g');
      var fl = document.getElementById('gate-fill');
      log('run() — overlay:', !!ov, '| fill:', !!fl, '| gsap:', typeof window.gsap);

      if (!ov) { log('no overlay found — head snippet missing or safety fired'); return; }

      // Font was locked at paint time (head, from config). No runtime
      // font swap here — that reflow was the v1.1 label flicker bug.
      if (sv) sv.textContent = T.verifying;
      var finalLabel = path === 'SUCCESS' ? T.granted : T.denied;
      var finalHold  = path === 'SUCCESS' ? C.holdGranted : C.holdDenied;
      if (gr) gr.textContent = finalLabel;

      function done() {
        if (path === 'ERROR') resetGateForm();
        dispatchRevealed();
      }

      // Reduced motion — resolve immediately, no animation.
      if (reduce) {
        log('prefers-reduced-motion — instant resolve');
        removeOverlay();
        done();
        return;
      }

      // GSAP unavailable — graceful CSS fallback.
      if (!window.gsap) {
        fallbackResolve(finalLabel, finalHold, done);
        return;
      }

      log('timeline start —', path);
      var tl = gsap.timeline({
        onComplete: function () {
          removeOverlay();
          done();
          log('timeline complete');
        }
      });

      // 1. Verify — the fill IS the hold: 0→100% across holdVerify,
      //    completing exactly as the label swaps.
      if (fl) {
        tl.fromTo(fl, { scaleX: 0 },
          { scaleX: 1, duration: C.holdVerify / 1000, ease: 'power1.inOut' });
      } else {
        tl.to({}, { duration: C.holdVerify / 1000 }); // stale head cached — degrade
      }
      // 2. Swap label
      tl.to(sv, { opacity: 0, y: -5, duration: 0.2, ease: 'power2.in' });
      tl.to(gr, { opacity: 1, y: 0, duration: 0.25, ease: 'power2.out' }, '<0.08');
      // 3. Hold on resolution label
      tl.to({}, { duration: finalHold / 1000 });
      // 4. Overlay lifts and fades
      //    No filter:blur() on body — breaks position:fixed on navbars.
      tl.to(ov, {
        autoAlpha: 0,
        y: -10,
        duration: C.exitDuration / 1000,
        ease: 'power2.inOut'
      });
    }

    // ── GSAP LOADER ───────────────────────────────────────────────
    function loadGSAP(cb) {
      if (window.gsap) { log('gsap already present'); cb(); return; }
      log('loading gsap…');
      var s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js';
      s.onload = function () { log('gsap loaded:', typeof window.gsap); cb(); };
      s.onerror = function () { log('gsap FAILED to load — using fallback'); cb(); };
      document.head.appendChild(s);
    }

    function init() { loadGSAP(run); }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  })();
