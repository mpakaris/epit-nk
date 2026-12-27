const LANGUAGES = [['hu', 'Magyar'], ['de', 'Deutsch'], ['en', 'English']];

export default function footer({ locale, cookieLabel }) {
  const page = (href, label) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  return `<footer><div class="wrap">
  <nav aria-label="Legal">${page('/about', 'About')}${page('/impressum', 'Imprint')}${page('/adatkezeles', 'Privacy')}${page('/aszf', 'Terms')}${cookieLabel ? `<button type="button" data-cookies>${cookieLabel}</button>` : ''}</nav>
  <nav aria-label="Language">${LANGUAGES.map(([code, name]) => `<button type="button" data-lang="${code}" lang="${code}" aria-current="${code === locale}">${name}</button>`).join('')}</nav>
  <span>© ${new Date().getFullYear()} MPPM Consulting Kft.</span>
</div></footer>`;
}
