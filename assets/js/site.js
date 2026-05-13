(function () {
  document.documentElement.classList.add('js');

  function setLang(lang) {
    if (lang !== 'nl' && lang !== 'en') lang = 'nl';
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach((el) => {
      el.classList.toggle('hidden-lang', el.getAttribute('data-lang') !== lang);
    });
    document.querySelectorAll('[data-lang-placeholder-nl][data-lang-placeholder-en]').forEach((el) => {
      el.setAttribute('placeholder', el.getAttribute(`data-lang-placeholder-${lang}`));
    });
    document.querySelectorAll('[data-lang-label-nl][data-lang-label-en]').forEach((el) => {
      el.textContent = el.getAttribute(`data-lang-label-${lang}`);
    });
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-lang-btn') === lang);
    });
    try { localStorage.setItem('laGrigliaLang', lang); } catch (e) {}
  }

  function getSavedLang() {
    try { return localStorage.getItem('laGrigliaLang') || 'nl'; } catch (e) {}
    return 'nl';
  }

  function initMobileMenu() {
    const menuBtn = document.querySelector('[data-mobile-menu]');
    const nav = document.querySelector('[data-nav]');
    if (!menuBtn || !nav || menuBtn.dataset.mobileMenuReady === 'true') return;

    menuBtn.dataset.mobileMenuReady = 'true';
    menuBtn.addEventListener('click', () => {
      nav.classList.toggle('open');
    });
  }

  function initLanguageSwitch() {
    document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
      if (btn.dataset.langReady !== 'true') {
        btn.dataset.langReady = 'true';
        btn.addEventListener('click', () => setLang(btn.getAttribute('data-lang-btn')));
      }
    });
    setLang(getSavedLang());
  }

  function initRevealAnimations() {
    const revealItems = document.querySelectorAll('.reveal:not([data-reveal-ready])');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!revealItems.length) return;

    revealItems.forEach((el) => {
      el.dataset.revealReady = 'true';
    });

    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealItems.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.14, rootMargin: '0px 0px -40px 0px' });

    revealItems.forEach((el) => revealObserver.observe(el));
  }

  function initReservationForm() {
    const reservationForm = document.querySelector('[data-reservation-form]');
    if (!reservationForm || reservationForm.dataset.reservationReady === 'true') return;

    const statusMessage = reservationForm.querySelector('[data-reservation-status]');
    const submitButton = reservationForm.querySelector('button[type="submit"]');
    const fallbackWhatsAppNumber = '38345233388';

    function normalizeWhatsAppNumber(value) {
      return String(value || '').replace(/\D/g, '');
    }

    function setReservationStatus(message) {
      if (statusMessage) statusMessage.textContent = message;
    }

    function buildWhatsAppText(fields, reservationId) {
      return [
        'Nieuwe reserveringsaanvraag - La Griglia',
        '',
        `Reservering ID: ${reservationId || 'niet beschikbaar'}`,
        `Naam: ${fields.name}`,
        `Telefoon: ${fields.phone}`,
        `Datum: ${fields.date}`,
        `Tijd: ${fields.time}`,
        `Aantal personen: ${fields.guests}`,
        `Opmerking: ${fields.message || '-'}`
      ].join('\n');
    }

    function openWhatsApp(number, text, reservedWindow) {
      const safeNumber = normalizeWhatsAppNumber(number) || fallbackWhatsAppNumber;
      const url = `https://wa.me/${safeNumber}?text=${encodeURIComponent(text)}`;

      if (reservedWindow) {
        reservedWindow.location.href = url;
        return true;
      }

      return Boolean(window.open(url, '_blank', 'noopener,noreferrer'));
    }

    async function getWhatsAppNumber() {
      try {
        const response = await fetch('/api/config', { headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error(`Config request failed: ${response.status}`);
        const config = await response.json();
        return normalizeWhatsAppNumber(config.whatsappNumber) || fallbackWhatsAppNumber;
      } catch (error) {
        console.warn('Using fallback WhatsApp number because config could not be loaded.', error);
        return fallbackWhatsAppNumber;
      }
    }

    reservationForm.dataset.reservationReady = 'true';
    reservationForm.addEventListener('submit', async function (event) {
      event.preventDefault();

      const data = new FormData(reservationForm);
      const fields = {
        name: (data.get('name') || '').trim(),
        phone: (data.get('phone') || '').trim(),
        date: (data.get('date') || '').trim(),
        time: (data.get('time') || '').trim(),
        guests: (data.get('guests') || '').trim(),
        message: (data.get('message') || '').trim()
      };

      if (!reservationForm.reportValidity()) return;

      const reservedWhatsAppWindow = window.open('about:blank', '_blank');
      if (reservedWhatsAppWindow) reservedWhatsAppWindow.opener = null;
      let reservationId = '';
      let saved = false;

      if (submitButton) submitButton.disabled = true;
      setReservationStatus('Reservering wordt opgeslagen...');

      try {
        const response = await fetch('/api/reservations', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(fields)
        });
        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.success) {
          throw new Error(result.error || `Reservation request failed: ${response.status}`);
        }

        reservationId = result.reservationId;
        saved = true;
        setReservationStatus(`Reservering opgeslagen. WhatsApp opent nu met aanvraag #${reservationId}.`);
      } catch (error) {
        console.error('Reservation API failed. Opening WhatsApp fallback without database confirmation.', error);
        setReservationStatus('Opslaan is niet gelukt. WhatsApp opent alsnog zodat u de aanvraag kunt versturen.');
      } finally {
        if (submitButton) submitButton.disabled = false;
      }

      const restaurantWhatsAppNumber = await getWhatsAppNumber();
      const text = buildWhatsAppText(fields, reservationId);

      if (window.plausible) {
        window.plausible(saved ? 'Reservation Saved WhatsApp Submit' : 'Reservation Fallback WhatsApp Submit');
      }

      const opened = openWhatsApp(restaurantWhatsAppNumber, text, reservedWhatsAppWindow);
      if (!opened) {
        console.error('WhatsApp popup was blocked by the browser.');
        setReservationStatus('WhatsApp kon niet automatisch openen. Controleer uw popup-instellingen en probeer opnieuw.');
      }
    });
  }

  function initSite() {
    initMobileMenu();
    initLanguageSwitch();
    initRevealAnimations();
    initReservationForm();
  }

  document.addEventListener('layout:loaded', initSite, { once: true });
})();
