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

    reservationForm.dataset.reservationReady = 'true';
    reservationForm.addEventListener('submit', function (event) {
      event.preventDefault();

      const data = new FormData(reservationForm);
      const name = (data.get('name') || '').trim();
      const phone = (data.get('phone') || '').trim();
      const date = (data.get('date') || '').trim();
      const time = (data.get('time') || '').trim();
      const guests = (data.get('guests') || '').trim();
      const message = (data.get('message') || '').trim();

      if (!reservationForm.reportValidity()) return;

      // Replace with the restaurant's real WhatsApp mobile number in international format.
      // Example Netherlands: 31612345678
      const restaurantWhatsAppNumber = '31600000000';

      const text = [
        'Nieuwe reserveringsaanvraag - La Griglia',
        '',
        `Naam: ${name}`,
        `Telefoon: ${phone}`,
        `Datum: ${date}`,
        `Tijd: ${time}`,
        `Aantal personen: ${guests}`,
        message ? `Opmerking: ${message}` : ''
      ].filter(Boolean).join('\n');

      if (window.plausible) {
        window.plausible('WhatsApp Reservation Submit');
      }

      const url = `https://wa.me/${restaurantWhatsAppNumber}?text=${encodeURIComponent(text)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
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
