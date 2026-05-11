(function () {
  function loadComponent(selector, url) {
    const target = document.querySelector(selector);
    if (!target) return Promise.resolve();

    return fetch(url)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Unable to load ${url}: ${response.status}`);
        }
        return response.text();
      })
      .then((html) => {
        target.innerHTML = html;
      });
  }

  Promise.allSettled([
    loadComponent('#site-header', '/assets/components/header.html'),
    loadComponent('#site-footer', '/assets/components/footer.html')
  ]).then((results) => {
    results.forEach((result) => {
      if (result.status === 'rejected') {
        console.error(result.reason);
      }
    });
    document.dispatchEvent(new Event('layout:loaded'));
  });
})();
