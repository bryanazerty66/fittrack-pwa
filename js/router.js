const Router = {
  currentPage: 'home',
  onNavigate: null,

  init(callback) {
    this.onNavigate = callback;

    window.addEventListener('hashchange', () => {
      this.currentPage = location.hash.slice(1) || 'home';
      this.onNavigate(this.currentPage);
    });

    this.currentPage = location.hash.slice(1) || 'home';
    this.onNavigate(this.currentPage);
  },

  navigate(page) {
    location.hash = page;
  },
};

window.Router = Router;
