(function () {
  function val(form, name) {
    var el = form.elements[name];
    return el ? (el.value || '').trim() : '';
  }

  function selectedText(form, name) {
    var el = form.elements[name];
    if (!el || !el.selectedOptions || !el.selectedOptions[0]) return '';
    return el.selectedOptions[0].text;
  }

  function showErrors(errorsEl, list) {
    errorsEl.innerHTML = '';
    list.forEach(function (msg) {
      var li = document.createElement('li');
      li.textContent = msg;
      errorsEl.appendChild(li);
    });
    errorsEl.hidden = false;
    errorsEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function init(form) {
    if (form.dataset.fcfBound) return;
    form.dataset.fcfBound = '1';

    var successEl = form.querySelector('.fcf-success');
    var errorsEl = form.querySelector('.fcf-errors');
    var submitBtn = form.querySelector('.fcf-submit');
    var fieldsEl = form.querySelector('.fcf-fields');

    function complete() {
      fieldsEl.hidden = true;
      submitBtn.hidden = true;
      successEl.hidden = false;
      successEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      errorsEl.hidden = true;

      // Honeypot: silently succeed for bots
      if (val(form, 'website')) {
        complete();
        return;
      }

      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      var d = form.dataset;
      var name = val(form, 'name');
      var orderNumber = val(form, 'order_number');

      var body =
        'Reason for contact: ' + selectedText(form, 'reason') + '\n' +
        'Name: ' + (name || '(not provided)') + '\n' +
        'Email: ' + val(form, 'email') + '\n' +
        'Order Number: ' + orderNumber + '\n\n' +
        'Message:\n' + val(form, 'message');

      var customFields = [
        { id: Number(d.fidReason), value: val(form, 'reason') },
        { id: Number(d.fidName), value: name },
        { id: Number(d.fidEmail), value: val(form, 'email') },
        { id: Number(d.fidOrderNumber), value: orderNumber }
      ];

      var requester = { email: val(form, 'email') };
      if (name) requester.name = name;

      var payload = {
        request: {
          subject: 'Contact form: ' + selectedText(form, 'reason'),
          comment: { body: body },
          requester: requester,
          ticket_form_id: Number(d.ticketFormId),
          custom_fields: customFields
        }
      };

      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending…';

      fetch(d.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })
        .then(function (res) {
          if (!res.ok) { throw new Error('Request failed (' + res.status + ')'); }
          return res.json();
        })
        .then(complete)
        .catch(function () {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Submit';
          showErrors(errorsEl, [
            'Something went wrong sending your message. Please try again, or email hello@nodpod.com directly.'
          ]);
        });
    });
  }

  function boot() {
    document.querySelectorAll('form[data-fcf]').forEach(init);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

/*
 * Smooth scroll to the contact form: /pages/faq#faq-contact (+ legacy #contact-form, #help-center).
 * The section has no matching id on purpose, so the browser does not jump instantly on page load;
 * we animate the scroll ourselves, both when arriving from another page and on same-page clicks.
 */
(function () {
  var CANONICAL_HASH = '#faq-contact';
  var HASHES = ['#faq-contact', '#contact-form', '#help-center'];
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var animId = null;
  var userInterrupted = false;

  function getTarget() {
    return document.querySelector('[data-fcf-anchor="faq-contact"]');
  }

  function isContactHash(hash) {
    return HASHES.indexOf(hash) !== -1;
  }

  function headerOffset() {
    var header =
      document.querySelector('.shopify-section-header-sticky') ||
      document.querySelector('.header-wrapper') ||
      document.querySelector('sticky-header');
    return ((header && header.getBoundingClientRect().height) || 80) + 10;
  }

  function targetTop() {
    var target = getTarget();
    if (!target) return null;
    var maxTop = document.documentElement.scrollHeight - window.innerHeight;
    var top = target.getBoundingClientRect().top + window.pageYOffset - headerOffset();
    return Math.max(0, Math.min(top, maxTop));
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function stopAnimation() {
    if (animId) cancelAnimationFrame(animId);
    animId = null;
  }

  // One continuous scroll. The end point is re-measured every frame, so images or
  // fonts loading above the form do not make it stop short.
  function scrollToForm() {
    var end = targetTop();
    if (end === null) return;
    stopAnimation();
    userInterrupted = false;

    var start = window.pageYOffset;
    var distance = Math.abs(end - start);
    if (reduceMotion || distance < 2) {
      window.scrollTo(0, end);
      return;
    }

    var duration = Math.min(1200, Math.max(600, distance / 3));
    var startTime = null;

    function step(now) {
      if (userInterrupted) return stopAnimation();
      if (startTime === null) startTime = now;
      var progress = Math.min((now - startTime) / duration, 1);
      var current = targetTop();
      if (current === null) return stopAnimation();
      window.scrollTo(0, start + (current - start) * easeInOutCubic(progress));
      animId = progress < 1 ? requestAnimationFrame(step) : null;
    }
    animId = requestAnimationFrame(step);
  }

  // Let the visitor take over (wheel / touch / keys) instead of fighting them
  ['wheel', 'touchstart', 'keydown'].forEach(function (type) {
    window.addEventListener(
      type,
      function () {
        userInterrupted = true;
      },
      { passive: true }
    );
  });

  function isSamePageContactLink(link) {
    if (!link || !isContactHash(link.hash)) return false;
    var linkPath = link.pathname.replace(/\/+$/, '');
    var currentPath = window.location.pathname.replace(/\/+$/, '');
    return link.origin === window.location.origin && linkPath === currentPath;
  }

  function closeHeaderDrawer(link, event) {
    var drawer = link.closest('header-drawer');
    if (!drawer || !drawer.mainDetailsToggle || !drawer.mainDetailsToggle.hasAttribute('open')) return;
    var summary = drawer.mainDetailsToggle.querySelector('summary');
    if (typeof drawer.closeMenuDrawer === 'function') drawer.closeMenuDrawer(event, summary);
  }

  // Same-page clicks (footer "Contact Us", mobile menu "Support", links in FAQ answers…)
  document.addEventListener('click', function (event) {
    var link = event.target.closest && event.target.closest('a[href*="#"]');
    if (!isSamePageContactLink(link) || !getTarget()) return;

    event.preventDefault();
    closeHeaderDrawer(link, event);
    history.replaceState(null, '', CANONICAL_HASH);
    // Wait a frame so the drawer releases the body scroll lock first
    requestAnimationFrame(scrollToForm);
  });

  // Hash typed in / changed by other code
  window.addEventListener('hashchange', function () {
    if (isContactHash(window.location.hash)) scrollToForm();
  });

  // Arriving from another page: show the top of the FAQ briefly, then glide down to the form
  if (isContactHash(window.location.hash)) {
    if (window.location.hash !== CANONICAL_HASH) history.replaceState(null, '', CANONICAL_HASH);

    var startArrival = function () {
      setTimeout(scrollToForm, 300);
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startArrival);
    } else {
      startArrival();
    }

    // Final correction if late content shifted the layout after the animation ended
    window.addEventListener('load', function () {
      setTimeout(function () {
        if (animId || userInterrupted) return;
        var end = targetTop();
        if (end !== null && Math.abs(end - window.pageYOffset) > 5) scrollToForm();
      }, 100);
    });
  }
})();
